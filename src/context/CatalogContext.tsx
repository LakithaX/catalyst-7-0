import React, { createContext, useContext, useEffect, useState } from 'react';
import { MERCH_PRODUCTS, sortProductsByOrder, type MerchProduct } from '../data/merchProducts';
import { DEFAULT_EARLY_BIRD_END, EARLY_BIRD_ACTIVE } from '../data/merchPacks';
import { parseFitSizeVariant, TEE_SIZES } from '../data/sizeCharts';
import { supabase, errorMessage } from '../lib/supabase';

interface CatalogContextValue {
  products: MerchProduct[];
  comingSoon: boolean;
  merchPacksActive: boolean;
  earlyBirdActive: boolean;
  earlyBirdEndsAt: string;
  earlyBirdLive: boolean;
  /** Admin switch: Christmas bundle prices + site theme */
  christmasActive: boolean;
  registrationOpen: boolean;
  registrationClosesAt: string | null;
  registrationLive: boolean;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue>({
  products: [],
  comingSoon: false,
  merchPacksActive: true,
  earlyBirdActive: EARLY_BIRD_ACTIVE,
  earlyBirdEndsAt: DEFAULT_EARLY_BIRD_END,
  earlyBirdLive: EARLY_BIRD_ACTIVE,
  christmasActive: false,
  registrationOpen: true,
  registrationClosesAt: null,
  registrationLive: false,
  loading: true,
  error: '',
  refresh: async () => {},
});

type DbVariant = {
  size: string;
  price_minor: number;
  early_bird_price_minor?: number | null;
  standard_price_minor?: number | null;
};

const LEGACY_TEE_FRONT_URLS = new Set([
  '/assets/catalyst-merch/del-black-front.webp',
  '/assets/catalyst-merch/del-black-front.png',
  '/assets/catalyst-merch/del-white-front.webp',
  '/assets/catalyst-merch/del-white-front.png',
]);

const LEGACY_VARIANT_RENAMES: Record<string, { legacy: string; current: string }> = {
  'delegate-tee-black': { legacy: 'OBSIDIAN BLACK', current: 'CRIMSON DUSK' },
  'delegate-tee-white': { legacy: 'PURE IVORY', current: 'CRIMSON DAWN' },
  'wristband-beige': { legacy: 'SANDSTONE BEIGE', current: 'STARLIT SAKURA' },
  'wristband-purple': { legacy: 'IMPERIAL PURPLE', current: 'MIDNIGHT SAKURA' },
};

function resolveVariantLabel(id: string, rawLabel: string): string {
  const entry = LEGACY_VARIANT_RENAMES[id];
  if (entry && rawLabel.trim().toUpperCase() === entry.legacy) {
    return entry.current;
  }
  return rawLabel;
}

/** Prefer back-print catalog defaults over legacy front-only seeded URLs while honoring admin uploads. */
function resolveProductImages(dbImageUrl: string, fallbackImages?: string[]): string[] {
  if (!fallbackImages?.length) return dbImageUrl ? [dbImageUrl] : [];
  if (!dbImageUrl || LEGACY_TEE_FRONT_URLS.has(dbImageUrl)) return fallbackImages;
  return [dbImageUrl, ...fallbackImages.filter((src) => src !== dbImageUrl)];
}

function sortSizes(sizes: string[]): string[] {
  const rank = new Map<string, number>();
  let idx = 0;
  for (const fit of ['regular', 'oversized'] as const) {
    for (const s of TEE_SIZES) {
      rank.set(`${fit}:${s}`, idx++);
    }
  }
  return [...sizes].sort((a, b) => {
    const pa = parseFitSizeVariant(a);
    const pb = parseFitSizeVariant(b);
    const ra = pa ? rank.get(`${pa.fit}:${pa.size}`) ?? 999 : 999;
    const rb = pb ? rank.get(`${pb.fit}:${pb.size}`) ?? 999 : 999;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
}

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<MerchProduct[]>([]);
  const [comingSoon, setComingSoon] = useState(false);
  const [merchPacksActive, setMerchPacksActive] = useState(true);
  const [earlyBirdActive, setEarlyBirdActive] = useState<boolean>(EARLY_BIRD_ACTIVE);
  const [earlyBirdEndsAt, setEarlyBirdEndsAt] = useState<string>(DEFAULT_EARLY_BIRD_END);
  const [christmasActive, setChristmasActive] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState<boolean>(true);
  const [registrationClosesAt, setRegistrationClosesAt] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function refresh() {
    if (!supabase) {
      // Local dev preview without .env Supabase keys: render catalog showcase from local data
      setProducts(MERCH_PRODUCTS);
      setComingSoon(false);
      setMerchPacksActive(true);
      setEarlyBirdActive(EARLY_BIRD_ACTIVE);
      setEarlyBirdEndsAt(DEFAULT_EARLY_BIRD_END);
      setChristmasActive(false);
      setRegistrationOpen(true);
      setRegistrationClosesAt(null);
      setNowMs(Date.now());
      setError('');
      setLoading(false);
      return;
    }
    try {
      const settings = await supabase
        .from('shop_settings')
        .select('*')
        .eq('id', true)
        .single();
      if (settings.error) throw settings.error;
      const data = settings.data as Record<string, any>;
      const paused =
        Boolean(data.coming_soon) ||
        !String(data.bank_name || '').trim() ||
        !String(data.account_name || '').trim() ||
        !String(data.account_number || '').trim();
      setComingSoon(paused);
      setMerchPacksActive(data.merch_packs_active ?? true);

      const ebActive = data.early_bird_active ?? EARLY_BIRD_ACTIVE;
      const ebEnds = data.early_bird_ends_at || DEFAULT_EARLY_BIRD_END;
      setEarlyBirdActive(ebActive);
      setEarlyBirdEndsAt(ebEnds);
      const christmas = Boolean(data.christmas_active);
      setChristmasActive(christmas);

      setRegistrationOpen(data.registration_open ?? true);
      setRegistrationClosesAt(data.registration_closes_at ?? null);
      setNowMs(Date.now());

      const endMs = Date.parse(ebEnds);
      const ebLive = Boolean(ebActive) && (!Number.isFinite(endMs) || Date.now() < endMs);
      // Christmas uses the same discounted prices as the early-bird offer
      const offerLive = christmas || ebLive;

      if (paused) {
        setProducts([]);
        setError('');
        return;
      }

      const catalog = await supabase
        .from('products')
        .select('*,product_variants(*)')
        .eq('is_active', true)
        .order('name');
      if (catalog.error) throw catalog.error;

      const mapped = catalog.data.map((p) => {
        const original = MERCH_PRODUCTS.find((v) => v.id === p.id);
        const variants = (p.product_variants || []) as DbVariant[];
        const variantPrices: Record<string, number> = {};
        const variantStandardPrices: Record<string, number> = {};
        const effectivePrices: number[] = [];

        for (const v of variants) {
          const effMinor =
            offerLive && v.early_bird_price_minor != null
              ? v.early_bird_price_minor
              : !offerLive && v.standard_price_minor != null
                ? v.standard_price_minor
                : v.price_minor;
          const effLkr = effMinor / 100;
          effectivePrices.push(effLkr);
          variantPrices[v.size || ''] = effLkr;
          if (v.standard_price_minor != null) {
            variantStandardPrices[v.size || ''] = v.standard_price_minor / 100;
          }
        }

        const price = effectivePrices.length ? Math.min(...effectivePrices) : 0;
        const rawSizes = variants.map((v) => v.size).filter(Boolean);
        const orderedSizes = sortSizes(rawSizes);
        const hasSizeChart =
          original?.hasSizeChart ?? orderedSizes.some((sz) => parseFitSizeVariant(sz) !== null);

        return {
          ...original,
          id: p.id,
          name: p.name,
          variant: resolveVariantLabel(p.id, p.variant_label),
          category: p.category,
          description: p.description,
          images: resolveProductImages(p.image_url, original?.images),
          options: { sizes: orderedSizes },
          variantPrices,
          variantStandardPrices: Object.keys(variantStandardPrices).length ? variantStandardPrices : original?.variantStandardPrices,
          hasSizeChart,
          sortOrder: typeof (p as Record<string, any>).sort_order === 'number' ? (p as Record<string, any>).sort_order : undefined,
          priceLkr: price,
          priceDisplay: `LKR ${price.toLocaleString('en-LK')}`,
          isAvailable: variants.some((v) => v.price_minor > 0),
          claimStatus: p.category === 'MERCH PACKS'
            ? (christmas ? 'CHRISTMAS OFFER BUNDLE' : ebLive ? '12.12 OFFER BUNDLE' : 'OFFICIAL BUNDLE')
            : original?.claimStatus || 'OFFICIAL PRE-ORDER',
          claimEligibility: original?.claimEligibility || 'Registered Catalyst delegates',
          pickupLocation: original?.pickupLocation || 'Catalyst merchandise desk',
        } as MerchProduct;
      });

      const ordered = sortProductsByOrder(mapped);
      setProducts((current) => (JSON.stringify(current) === JSON.stringify(ordered) ? current : ordered));
      setError('');
    } catch (e) {
      setError(errorMessage(e));
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    const focus = () => void refresh();
    window.addEventListener('focus', focus);
    const timer = window.setInterval(focus, 10000);
    return () => {
      window.removeEventListener('focus', focus);
      window.clearInterval(timer);
    };
  }, []);

  const regCloseMs = registrationClosesAt ? Date.parse(registrationClosesAt) : NaN;
  // Temporary hard close (2026-12-18): registrations are closed regardless of DB settings.
  // Set to false to hand control back to the admin registration toggle.
  const REGISTRATION_FORCE_CLOSED = true;
  const registrationLive =
    !REGISTRATION_FORCE_CLOSED && Boolean(registrationOpen) && (!Number.isFinite(regCloseMs) || nowMs < regCloseMs);

  useEffect(() => {
    if (!registrationOpen || !Number.isFinite(regCloseMs)) return;
    const remaining = regCloseMs - Date.now();
    if (remaining <= 0) {
      setNowMs(Date.now());
      return;
    }
    // Schedule an exact flip when the registration deadline arrives (capped below 2^31-1 ms).
    const delay = Math.min(remaining + 250, 2147483000);
    const id = window.setTimeout(() => setNowMs(Date.now()), delay);
    return () => window.clearTimeout(id);
  }, [registrationOpen, regCloseMs]);

  const endMs = Date.parse(earlyBirdEndsAt);
  const earlyBirdLive = earlyBirdActive && (!Number.isFinite(endMs) || Date.now() < endMs);

  return (
    <CatalogContext.Provider
      value={{
        products,
        comingSoon,
        merchPacksActive,
        earlyBirdActive,
        earlyBirdEndsAt,
        earlyBirdLive,
        christmasActive,
        registrationOpen,
        registrationClosesAt,
        registrationLive,
        loading,
        error,
        refresh,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export const useCatalog = () => useContext(CatalogContext);
