// ============================================================================
// MERCH PACK DATA: edit prices here and BOTH the home-page section and the
// popup update. All prices are in LKR.
// ============================================================================
export type Size = 'regular' | 'oversized';
export type ItemKey = 'tee' | 'wristband' | 'stickers' | 'hat';

/** true = show the early-bird prices (and strike through the standard ones). Set false when the offer ends. */
export const EARLY_BIRD_ACTIVE = true;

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
  id: 'full' | 'starter';
  name: string;
  tagline: string;
  items: ItemKey[];
  /** Pack photo (black background), served from /public/assets/merch-packs/ */
  image: string;
  /** Transparent cut-out of the same photo (no background), used by the popup */
  cutout: string;
  price: Record<Size, { standard: number; earlyBird: number }>;
  featured?: boolean;
}

export const PACKS: MerchPack[] = [
  {
    id: 'full',
    name: 'Full Pack',
    tagline: 'The complete Catalyst 7.0 kit',
    items: ['tee', 'wristband', 'stickers', 'hat'],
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
    name: 'Starter Pack',
    tagline: 'Tee, wristband and stickers',
    items: ['tee', 'wristband', 'stickers'],
    image: '/assets/merch-packs/starter-pack.webp',
    cutout: '/assets/merch-packs/starter-pack-cutout.webp',
    price: {
      regular: { standard: 2450, earlyBird: 2290 },
      oversized: { standard: 2550, earlyBird: 2390 },
    },
  },
];

export const lkr = (n: number) => `LKR ${n.toLocaleString('en-LK')}`;

/** What the same items cost if bought one by one */
export const separateTotal = (pack: MerchPack, size: Size) =>
  pack.items.reduce((sum, k) => sum + ITEM_PRICES[k][size], 0);

export const packPrice = (pack: MerchPack, size: Size) =>
  EARLY_BIRD_ACTIVE ? pack.price[size].earlyBird : pack.price[size].standard;

export const packSaving = (pack: MerchPack, size: Size) => separateTotal(pack, size) - packPrice(pack, size);

/** Cheapest price of a pack (regular fit), for "from LKR ..." labels */
export const fromPrice = (pack: MerchPack) => packPrice(pack, 'regular');