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
  swatch: string;
  image: string;
}

export const TEE_COLORS: ColorChoice<TeeColorId>[] = [
  {
    id: 'black',
    name: 'Obsidian Black',
    shortName: 'Black',
    swatch: '#1B1918',
    image: '/assets/catalyst-merch/del-black-back.webp',
  },
  {
    id: 'white',
    name: 'Pure Ivory',
    shortName: 'White',
    swatch: '#FAF6EE',
    image: '/assets/catalyst-merch/del-white-back.webp',
  },
];

export const WRISTBAND_COLORS: ColorChoice<WristbandColorId>[] = [
  {
    id: 'purple',
    name: 'Midnight Purple',
    shortName: 'Purple',
    swatch: '#492B3D',
    image: '/assets/catalyst-merch/wristband-purple.webp',
  },
  {
    id: 'beige',
    name: 'Sandstone Beige',
    shortName: 'Beige',
    swatch: '#D6C9B4',
    image: '/assets/catalyst-merch/wristband-beige.webp',
  },
];

/** Formats selected pack colors into a compact customer & admin readable summary. */
export function formatPackColorSelection(
  items: ItemKey[],
  teeColor: TeeColorId,
  wristbandColor: WristbandColorId
): string {
  const parts: string[] = [];
  if (items.includes('tee')) {
    const t = TEE_COLORS.find((c) => c.id === teeColor) || TEE_COLORS[0];
    parts.push(`${t.shortName} Tee`);
  }
  if (items.includes('wristband')) {
    const w = WRISTBAND_COLORS.find((c) => c.id === wristbandColor) || WRISTBAND_COLORS[0];
    parts.push(`${w.shortName} Wristband`);
  }
  return parts.join(' · ');
}

/** Fallback Early Bird flag & 10-day deadline (ISO 8601 +05:30). Overridden by Supabase shop_settings when available. */
export const EARLY_BIRD_ACTIVE = true;
export const DEFAULT_EARLY_BIRD_END = '2026-12-06T15:30:00+05:30';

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
