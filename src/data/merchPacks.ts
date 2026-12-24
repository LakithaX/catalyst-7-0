// ============================================================================
// MERCH PACK DATA: edit prices here and BOTH the home-page section, /merch page,
// and the popup update. All prices are in LKR.
// ============================================================================
export type Size = 'regular' | 'oversized';
export type ItemKey = 'tee' | 'wristband' | 'stickers' | 'hat';
export type TeeColorId = 'black' | 'white';
export type WristbandColorId = 'purple' | 'beige';

export interface ColorChoice<Id extends string> {
  id: Id;
  name: string;
  shortName: string;
  subtitle?: string;
  swatch: string;
  image: string;
}

export const TEE_COLORS: ColorChoice<TeeColorId>[] = [
  {
    id: 'black',
    name: 'Crimson Dusk (Black)',
    shortName: 'Crimson Dusk',
    subtitle: 'Black · 深紅の黄昏',
    swatch: '#1B1918',
    image: '/assets/catalyst-merch/del-black-back.webp',
  },
  {
    id: 'white',
    name: 'Crimson Dawn (White)',
    shortName: 'Crimson Dawn',
    subtitle: 'White · 深紅の夜明け',
    swatch: '#FAF6EE',
    image: '/assets/catalyst-merch/del-white-back.webp',
  },
];

export const WRISTBAND_COLORS: ColorChoice<WristbandColorId>[] = [
  {
    id: 'purple',
    name: 'Midnight Sakura (Purple)',
    shortName: 'Midnight Sakura',
    subtitle: 'Purple · 真夜中の桜',
    swatch: '#492B3D',
    image: '/assets/catalyst-merch/wristband-purple.webp',
  },
  {
    id: 'beige',
    name: 'Starlit Sakura (Beige)',
    shortName: 'Starlit Sakura',
    subtitle: 'Beige · 星明かりの桜',
    swatch: '#D6C9B4',
    image: '/assets/catalyst-merch/wristband-beige.webp',
  },
];

const LEGACY_TEE_NAMES: Record<TeeColorId, string[]> = {
  black: ['black', 'obsidian black', 'black tee', 'crimson dusk', 'crimson dusk (black)'],
  white: ['white', 'pure ivory', 'white tee', 'crimson dawn', 'crimson dawn (white)'],
};

const LEGACY_WRISTBAND_NAMES: Record<WristbandColorId, string[]> = {
  purple: ['purple', 'midnight purple', 'purple wristband', 'midnight sakura', 'midnight sakura (purple)'],
  beige: ['beige', 'sandstone beige', 'beige wristband', 'starlit sakura', 'starlit sakura (beige)'],
};

/** Formats selected pack colors into a compact customer & admin readable summary. */
export function formatPackColorSelection(
  items: ItemKey[],
  teeColor?: TeeColorId,
  wristbandColor?: WristbandColorId
): string {
  const parts: string[] = [];
  if (items.includes('tee') && teeColor) {
    const t = TEE_COLORS.find((c) => c.id === teeColor);
    if (t) parts.push(`${t.shortName} Tee`);
  }
  if (items.includes('wristband') && wristbandColor) {
    const w = WRISTBAND_COLORS.find((c) => c.id === wristbandColor);
    if (w) parts.push(`${w.shortName} Wristband`);
  }
  return parts.join(' · ');
}

/** Parses a formatted pack color summary back into TeeColorId / WristbandColorId values. */
export function parsePackColorSelection(
  items: ItemKey[],
  customColor?: string
): { teeColor?: TeeColorId; wristbandColor?: WristbandColorId } {
  const parts = (customColor || '')
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);

  let teeColor: TeeColorId | undefined;
  let wristbandColor: WristbandColorId | undefined;

  for (const part of parts) {
    const normalized = part.toLowerCase();
    if (items.includes('tee') && !teeColor) {
      const teeMatch = TEE_COLORS.find(
        (c) =>
          normalized === `${c.shortName.toLowerCase()} tee` ||
          normalized === c.name.toLowerCase() ||
          LEGACY_TEE_NAMES[c.id].includes(normalized)
      );
      if (teeMatch) {
        teeColor = teeMatch.id;
        continue;
      }
    }
    if (items.includes('wristband') && !wristbandColor) {
      const bandMatch = WRISTBAND_COLORS.find(
        (c) =>
          normalized === `${c.shortName.toLowerCase()} wristband` ||
          normalized === c.name.toLowerCase() ||
          LEGACY_WRISTBAND_NAMES[c.id].includes(normalized)
      );
      if (bandMatch) {
        wristbandColor = bandMatch.id;
      }
    }
  }

  return { teeColor, wristbandColor };
}

/** Returns true when all selectable colour items in a pack have a chosen colour. */
export function isPackColorComplete(items: ItemKey[], customColor?: string): boolean {
  const { teeColor, wristbandColor } = parsePackColorSelection(items, customColor);
  if (items.includes('tee') && !teeColor) return false;
  if (items.includes('wristband') && !wristbandColor) return false;
  return true;
}

/** Fallback Early Bird flag & 10-day deadline (ISO 8601 +05:30). Overridden by Supabase shop_settings when available. */
export const EARLY_BIRD_ACTIVE = true;
export const DEFAULT_EARLY_BIRD_END = '2026-12-12T23:59:59+05:30';

/** Customer-facing name of the bundle discount (the "early bird" pricing, relaunched as a one-day 12.12 offer). */
export const OFFER_LABEL = '12.12 Offer';
/** Shown instead while the admin Christmas switch is on. Same discounted prices. */
export const CHRISTMAS_OFFER_LABEL = 'Christmas Offer';

/** The loud, bright colour used for every "Early bird" label on the site (popup + home-page section) */
export const EARLY_BIRD_BG = 'linear-gradient(135deg, #E5131B 0%, #FF4D1C 55%, #FF8A00 100%)';

/** Single-item prices (used for the "worth X bought separately" maths) */
export const ITEM_PRICES: Record<ItemKey, Record<Size, number>> = {
  tee: { regular: 2100, oversized: 2200 },
  wristband: { regular: 350, oversized: 350 },
  stickers: { regular: 200, oversized: 200 },
  hat: { regular: 1200, oversized: 1200 },
};

export const itemLabel = (k: ItemKey, size: Size) =>
  ({
    tee: size === 'oversized' ? 'Oversized T-shirt' : 'Regular T-shirt',
    wristband: 'Wristband',
    stickers: 'Sticker pack',
    hat: 'Bucket hat',
  })[k];

export interface MerchPack {
  id: 'full' | 'starter' | 'tee-hat' | 'mini';
  /** Matching product ID in Supabase `products` & `merchProducts.ts` */
  productId: string;
  name: string;
  tagline: string;
  items: ItemKey[];
  hasFit: boolean;
  /** Shown on Home Page MerchPackSection & MerchPackPopup */
  homeFeatured?: boolean;
  /** Pack photo, served from /public/assets/merch-packs/ */
  image: string;
  /** Transparent cut-out of the pack, used by cards and the popup */
  cutout: string;
  price: Record<Size, { standard: number; earlyBird: number }>;
  featured?: boolean;
}

export const PACKS: MerchPack[] = [
  {
    id: 'full',
    productId: 'pack-full',
    name: 'Full Pack',
    tagline: 'The complete Catalyst 7.0 kit',
    items: ['tee', 'wristband', 'stickers', 'hat'],
    hasFit: true,
    homeFeatured: true,
    image: '/assets/merch-packs/full-pack.webp',
    cutout: '/assets/merch-packs/full-pack-cutout.webp',
    price: {
      regular: { standard: 3650, earlyBird: 3490 },
      oversized: { standard: 3750, earlyBird: 3590 },
    },
    featured: true,
  },
  {
    id: 'starter',
    productId: 'pack-starter',
    name: 'Starter Pack',
    tagline: 'T-shirt, wristband and stickers',
    items: ['tee', 'wristband', 'stickers'],
    hasFit: true,
    homeFeatured: true,
    image: '/assets/merch-packs/starter-pack.webp',
    cutout: '/assets/merch-packs/starter-pack-cutout.webp',
    price: {
      regular: { standard: 2450, earlyBird: 2290 },
      oversized: { standard: 2550, earlyBird: 2390 },
    },
  },
  {
    id: 'tee-hat',
    productId: 'pack-tee-hat',
    name: 'Tee + Hat Pack',
    tagline: 'T-shirt and bucket hat bundle',
    items: ['tee', 'hat'],
    hasFit: true,
    homeFeatured: false,
    image: '/assets/merch-packs/tee-hat-pack-cutout.webp',
    cutout: '/assets/merch-packs/tee-hat-pack-cutout.webp',
    price: {
      regular: { standard: 3300, earlyBird: 3150 },
      oversized: { standard: 3400, earlyBird: 3250 },
    },
  },
  {
    id: 'mini',
    productId: 'pack-mini',
    name: 'Mini Pack',
    tagline: 'Bucket hat, wristband and stickers',
    items: ['hat', 'wristband', 'stickers'],
    hasFit: false,
    homeFeatured: false,
    image: '/assets/merch-packs/mini-pack-cutout.webp',
    cutout: '/assets/merch-packs/mini-pack-cutout.webp',
    price: {
      regular: { standard: 1750, earlyBird: 1590 },
      oversized: { standard: 1750, earlyBird: 1590 },
    },
  },
];

/** The 2 featured packs shown in HomePage MerchPackSection and MerchPackPopup */
export const HOME_PACKS: MerchPack[] = PACKS.filter((p) => p.homeFeatured);

// non-breaking space so "LKR" and the amount never split across two lines on phones
export const lkr = (n: number) => `LKR\u00A0${n.toLocaleString('en-LK')}`;

/** What the same items cost if bought one by one */
export const separateTotal = (pack: MerchPack, size: Size) =>
  pack.items.reduce((sum, k) => sum + ITEM_PRICES[k][size], 0);

export const packPrice = (pack: MerchPack, size: Size, earlyBirdLive: boolean = EARLY_BIRD_ACTIVE) =>
  earlyBirdLive ? pack.price[size].earlyBird : pack.price[size].standard;

export const packSaving = (pack: MerchPack, size: Size, earlyBirdLive: boolean = EARLY_BIRD_ACTIVE) =>
  separateTotal(pack, size) - packPrice(pack, size, earlyBirdLive);

/** Cheapest price of a pack (regular fit), for "from LKR ..." labels */
export const fromPrice = (pack: MerchPack, earlyBirdLive: boolean = EARLY_BIRD_ACTIVE) =>
  packPrice(pack, 'regular', earlyBirdLive);
