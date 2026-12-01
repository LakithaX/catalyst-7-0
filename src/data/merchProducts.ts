import { TEE_SIZES, makeFitSizeVariant } from './sizeCharts';
import { PACKS, EARLY_BIRD_ACTIVE } from './merchPacks';

export type ProductCategory = 'ALL' | 'MERCH PACKS' | 'APPAREL' | 'ACCESSORIES' | 'COLLECTIBLES' | 'SPECIAL SERIES';

export interface ProductOptions {
  sizes?: string[];
  colors?: string[];
}

export interface MerchProduct {
  id: string;
  name: string;
  variant: string;
  category: Exclude<ProductCategory, 'ALL'>;
  images: string[];
  description: string;
  options?: ProductOptions;
  /** Per-variant LKR prices (keyed by variant `size`, e.g. 'Regular - M' -> 2100) */
  variantPrices?: Record<string, number>;
  /** Optional non-early-bird LKR prices per variant (when an early-bird bundle discount is active) */
  variantStandardPrices?: Record<string, number>;
  hasSizeChart?: boolean;
  sortOrder?: number;
  // Authentic metadata with editable flags for missing commercial info
  tag?: string;
  claimStatus: string;
  claimEligibility: string;
  pickupLocation: string;
  materialDetails?: string[];
  careInstructions?: string[];
  priceLkr: number;
  priceDisplay: string;
  isAvailable: boolean;
}

const TEE_ALL_VARIANTS = [
  ...TEE_SIZES.map((sz) => makeFitSizeVariant('regular', sz)),
  ...TEE_SIZES.map((sz) => makeFitSizeVariant('oversized', sz)),
];

function buildFitVariantPrices(regularPrice: number, oversizedPrice: number): Record<string, number> {
  const map: Record<string, number> = {};
  for (const sz of TEE_SIZES) {
    map[makeFitSizeVariant('regular', sz)] = regularPrice;
    map[makeFitSizeVariant('oversized', sz)] = oversizedPrice;
  }
  return map;
}

const PACK_META: Record<string, { name: string; variant: string; description: string; materialDetails: string[] }> = {
  'pack-full': {
    name: 'FULL MERCH PACK',
    variant: 'COMPLETE KIT',
    description:
      'The complete Catalyst 7.0 bundle including the Catalyst 7.0 T-shirt (Regular or Oversized fit), woven wristband, collector sticker pack, and Tokyo Edition bucket hat at bundle savings.',
    materialDetails: [
      '1× Catalyst 7.0 Official T-shirt (Regular or Oversized · XS–3XL)',
      '1× Woven Delegate Wristband (worth LKR 350)',
      '1× Collector Sticker Pack (worth LKR 200)',
      '1× Catalyst Bucket Hat (worth LKR 1,200)',
    ],
  },
  'pack-starter': {
    name: 'STARTER MERCH PACK',
    variant: 'ESSENTIALS KIT',
    description:
      'Everything you need for the seminar in one bundle: the Catalyst 7.0 T-shirt (Regular or Oversized fit), woven wristband, and collector sticker pack.',
    materialDetails: [
      '1× Catalyst 7.0 Official T-shirt (Regular or Oversized · XS–3XL)',
      '1× Woven Delegate Wristband (worth LKR 350)',
      '1× Collector Sticker Pack (worth LKR 200)',
    ],
  },
  'pack-tee-hat': {
    name: 'TEE + BUCKET HAT PACK',
    variant: 'DUO BUNDLE',
    description:
      'Pair the official Catalyst 7.0 T-shirt (Regular or Oversized fit) with the Tokyo Edition canvas bucket hat for an instant event-day fit.',
    materialDetails: [
      '1× Catalyst 7.0 Official T-shirt (Regular or Oversized · XS–3XL)',
      '1× Catalyst Bucket Hat (worth LKR 1,200)',
    ],
  },
  'pack-mini': {
    name: 'MINI MERCH PACK',
    variant: 'ACCESSORIES KIT',
    description:
      'Accessory trio bundle featuring the Catalyst Tokyo Edition bucket hat, woven delegate wristband, and collector sticker pack.',
    materialDetails: [
      '1× Catalyst Bucket Hat (worth LKR 1,200)',
      '1× Woven Delegate Wristband (worth LKR 350)',
      '1× Collector Sticker Pack (worth LKR 200)',
    ],
  },
};

export const PACK_PRODUCTS: MerchProduct[] = PACKS.map((pack) => {
  const meta = PACK_META[pack.productId];
  const regPrice = EARLY_BIRD_ACTIVE ? pack.price.regular.earlyBird : pack.price.regular.standard;
  const overPrice = EARLY_BIRD_ACTIVE ? pack.price.oversized.earlyBird : pack.price.oversized.standard;

  return {
    id: pack.productId,
    name: meta.name,
    variant: meta.variant,
    category: 'MERCH PACKS',
    images: [pack.cutout],
    description: meta.description,
    options: {
      sizes: pack.hasFit ? TEE_ALL_VARIANTS : ['ONE SIZE'],
    },
    variantPrices: pack.hasFit ? buildFitVariantPrices(regPrice, overPrice) : { 'ONE SIZE': regPrice },
    variantStandardPrices: pack.hasFit
      ? buildFitVariantPrices(pack.price.regular.standard, pack.price.oversized.standard)
      : { 'ONE SIZE': pack.price.regular.standard },
    hasSizeChart: pack.hasFit,
    tag: pack.featured ? '#BestValue' : '#BundleOffer',
    claimStatus: EARLY_BIRD_ACTIVE ? 'EARLY BIRD BUNDLE' : 'OFFICIAL BUNDLE',
    claimEligibility: 'Registered Catalyst 7.0 Delegates',
    pickupLocation: 'Catalyst Registration Hall · SLIIT Campus',
    materialDetails: meta.materialDetails,
    priceLkr: regPrice,
    priceDisplay: `LKR ${regPrice.toLocaleString('en-LK')}`,
    isAvailable: true,
  };
});

export const MERCH_PRODUCTS: MerchProduct[] = [
  {
    id: 'delegate-tee-black',
    name: 'DELEGATE TEE',
    variant: 'OBSIDIAN BLACK',
    category: 'APPAREL',
    images: [
      '/assets/catalyst-merch/del-black-back.webp',
      '/assets/catalyst-merch/del-black-front.webp',
    ],
    description:
      'Crafted from ultra-heavyweight Japanese combed cotton, available in Regular (LKR 2,100) and Oversized (LKR 2,200) silhouettes across XS to 3XL. Features the Catalyst 7.0 crest on the chest and Bushido warrior artwork across the back.',
    options: {
      sizes: TEE_ALL_VARIANTS,
    },
    variantPrices: buildFitVariantPrices(2100, 2200),
    hasSizeChart: true,
    tag: '#SignatureDrop',
    claimStatus: 'OFFICIAL DELEGATE DROP',
    claimEligibility: 'Catalyst 7.0 Delegate Pass Holders',
    pickupLocation: 'Catalyst Registration Hall · SLIIT Campus',
    materialDetails: [
      'Available in Regular Fit (LKR 2,100) & Oversized Fit (LKR 2,200)',
      'Sizes XS through 3XL (see size chart for exact inch measurements)',
      'Reinforced double-stitched ribbed collar',
      'High-density discharge screenprint back graphic',
    ],
    careInstructions: [
      'Machine wash cold inside out with like colors',
      'Do not iron directly over back calligraphy artwork',
      'Hang dry in shade to preserve cotton structure',
    ],
    priceLkr: 2100,
    priceDisplay: 'LKR 2,100',
    isAvailable: true,
  },
  {
    id: 'bucket-hat-tokyo',
    name: 'CATALYST BUCKET HAT',
    variant: 'TOKYO EDITION',
    category: 'ACCESSORIES',
    images: ['/assets/catalyst-merch/del-bucket-hat.webp'],
    description:
      'Structured all-weather canvas bucket hat inspired by Tokyo street culture. Features high-density 3D tonal embroidery of the Catalyst emblem with reinforced brim stitching.',
    options: {
      sizes: ['ONE SIZE (58cm)'],
    },
    variantPrices: { 'ONE SIZE (58cm)': 1200 },
    tag: '#Streetwear',
    claimStatus: 'OFFICIAL PRE-ORDER',
    claimEligibility: 'Open to All Registered Participants',
    pickupLocation: 'Merch Desk · Catalyst Venue',
    materialDetails: [
      '100% Water-repellent Cotton Duck Canvas',
      'Interior sweatband with anti-microbial lining',
      'Precision 3D puffed tonal embroidery',
      'Brass ventilation eyelets',
    ],
    careInstructions: [
      'Spot clean with mild damp cloth',
      'Do not tumble dry or bleach',
    ],
    priceLkr: 1200,
    priceDisplay: 'LKR 1,200',
    isAvailable: true,
  },
  {
    id: 'delegate-tee-white',
    name: 'DELEGATE TEE',
    variant: 'PURE IVORY',
    category: 'APPAREL',
    images: [
      '/assets/catalyst-merch/del-white-back.webp',
      '/assets/catalyst-merch/del-white-front.webp',
    ],
    description:
      'Minimalist off-white edition tailored in premium combed cotton, available in Regular (LKR 2,100) and Oversized (LKR 2,200) silhouettes across XS to 3XL. Features the understated Catalyst seal in crimson and ink on the chest.',
    options: {
      sizes: TEE_ALL_VARIANTS,
    },
    variantPrices: buildFitVariantPrices(2100, 2200),
    hasSizeChart: true,
    tag: '#LimitedEdition',
    claimStatus: 'OFFICIAL DELEGATE DROP',
    claimEligibility: 'Catalyst 7.0 Delegates & OC',
    pickupLocation: 'Catalyst Registration Hall · SLIIT Campus',
    materialDetails: [
      'Available in Regular Fit (LKR 2,100) & Oversized Fit (LKR 2,200)',
      'Sizes XS through 3XL (see size chart for exact inch measurements)',
      'Soft-wash finish for everyday comfort',
      'Subtle crimson chest seal & sleeve details',
    ],
    careInstructions: [
      'Gentle machine wash at 30°C',
      'Wash inside out',
      'Medium iron on reverse',
    ],
    priceLkr: 2100,
    priceDisplay: 'LKR 2,100',
    isAvailable: true,
  },
  {
    id: 'stickers-bushido',
    name: 'STICKER PACK',
    variant: 'BUSHIDO SET',
    category: 'COLLECTIBLES',
    images: ['/assets/catalyst-merch/stickers-pack-1.webp'],
    description:
      'Curated collector sheet of weatherproof die-cut vinyl stickers with matte laminate finish, highlighting traditional ukiyo-e motifs, Catalyst samurai emblems, and Japanese typography.',
    variantPrices: { '': 200 },
    tag: '#CollectorPack',
    claimStatus: 'IN STOCK',
    claimEligibility: 'All Catalyst Seminar Attendees',
    pickupLocation: 'Welcome Kit Handout',
    materialDetails: [
      'Premium Die-Cut Vinyl Decals',
      'Matte UV-resistant laminate coating',
      'Waterproof & scratch-proof adhesive',
      'Residue-free clean peel backing',
    ],
    priceLkr: 200,
    priceDisplay: 'LKR 200',
    isAvailable: true,
  },
  {
    id: 'stickers-shinobi',
    name: 'STICKER PACK',
    variant: 'SHINOBI SET',
    category: 'COLLECTIBLES',
    images: ['/assets/catalyst-merch/stickers-pack-2.webp'],
    description:
      'Custom holographic & matte vinyl decal set designed for laptops, notebooks, and bottles. Scratch-resistant, UV-proof, and precision laser-cut.',
    variantPrices: { '': 200 },
    tag: '#CollectorPack',
    claimStatus: 'IN STOCK',
    claimEligibility: 'All Catalyst Seminar Attendees',
    pickupLocation: 'Welcome Kit Handout',
    materialDetails: [
      'Matte & precision die-cut vinyl elements',
      'High-tack outdoor grade adhesive',
      'Fade-resistant Japanese ink printing',
    ],
    priceLkr: 200,
    priceDisplay: 'LKR 200',
    isAvailable: true,
  },
  {
    id: 'wristband-beige',
    name: 'WOVEN WRISTBAND',
    variant: 'SANDSTONE BEIGE',
    category: 'ACCESSORIES',
    images: ['/assets/catalyst-merch/wristband-beige.webp'],
    description:
      'Commemorative Sandstone Beige silicone & woven seminar band embossed with Catalyst 7.0 & Dare Beyond Definition motifs.',
    variantPrices: { '': 350 },
    tag: '#Accessory',
    claimStatus: 'BADGE ESSENTIAL',
    claimEligibility: 'Official Event Accreditation Required',
    pickupLocation: 'Check-in Desk · Entrance Gates',
    materialDetails: [
      'Durable comfortable everyday band',
      'Precision printed Catalyst 7.0 typography',
      'Water-resistant finish',
    ],
    priceLkr: 350,
    priceDisplay: 'LKR 350',
    isAvailable: true,
  },
  {
    id: 'wristband-purple',
    name: 'WOVEN WRISTBAND',
    variant: 'IMPERIAL PURPLE',
    category: 'ACCESSORIES',
    images: ['/assets/catalyst-merch/wristband-purple.webp'],
    description:
      'Commemorative Imperial Purple edition honoring the delegate spirit of AIESEC in SLIIT.',
    variantPrices: { '': 350 },
    tag: '#Accessory',
    claimStatus: 'OFFICIAL PRE-ORDER',
    claimEligibility: 'Catalyst 7.0 Delegates',
    pickupLocation: 'Merch Desk · Catalyst Venue',
    materialDetails: [
      'Deep purple band with crisp print detailing',
      'Water-resistant and durable across multi-day wear',
    ],
    priceLkr: 350,
    priceDisplay: 'LKR 350',
    isAvailable: true,
  },
  {
    id: 'special-series-1',
    name: 'SPECIAL SERIES',
    variant: 'EDITION I',
    category: 'SPECIAL SERIES',
    images: ['/assets/catalyst-merch/S1.webp'],
    description:
      'Exclusive commemorative release crafted specifically for Catalyst 7.0 delegates. Features bespoke insignia and numbered authenticity seal.',
    tag: '#ExclusiveDrop',
    claimStatus: 'ARCHIVAL RUN',
    claimEligibility: 'AIESEC in SLIIT Catalyst 7.0 Members',
    pickupLocation: 'Catalyst Souvenir Pavilion',
    materialDetails: [
      'Archival-grade collector edition packaging',
      'Numbered certificate of authenticity',
      'Custom commemorative branding',
    ],
    priceLkr: 3450,
    priceDisplay: 'LKR 3,450',
    isAvailable: true,
  },
  {
    id: 'special-series-2',
    name: 'SPECIAL SERIES',
    variant: 'EDITION II',
    category: 'SPECIAL SERIES',
    images: ['/assets/catalyst-merch/S2.webp'],
    description:
      'Limited archival release celebrating leadership through connection. A signature souvenir of the two-day Catalyst experience.',
    tag: '#ExclusiveDrop',
    claimStatus: 'ARCHIVAL RUN',
    claimEligibility: 'AIESEC in SLIIT Catalyst 7.0 Members',
    pickupLocation: 'Catalyst Souvenir Pavilion',
    materialDetails: [
      'Curated festival showcase collectible',
      'Special Edition 7.0 iconography',
      'Commemorative packaging',
    ],
    priceLkr: 3650,
    priceDisplay: 'LKR 3,650',
    isAvailable: true,
  },
  ...PACK_PRODUCTS,
];

export const CATEGORIES: ProductCategory[] = [
  'ALL',
  'MERCH PACKS',
  'APPAREL',
  'ACCESSORIES',
  'COLLECTIBLES',
  'SPECIAL SERIES',
];

export function sortProductsByOrder<
  T extends { id: string; name: string; sortOrder?: number | null; sort_order?: number | null }
>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const oa = a.sortOrder ?? a.sort_order ?? 999999;
    const ob = b.sortOrder ?? b.sort_order ?? 999999;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  });
}

export function resolveVariantPrice(product: MerchProduct, size?: string): number {
  if (size && product.variantPrices && size in product.variantPrices) {
    return product.variantPrices[size];
  }
  return product.priceLkr;
}

export function getProductById(id: string): MerchProduct | undefined {
  return MERCH_PRODUCTS.find((p) => p.id === id);
}

export function getRelatedProducts(currentId: string, limit: number = 3): MerchProduct[] {
  const current = getProductById(currentId);
  if (!current) return MERCH_PRODUCTS.slice(0, limit);

  const sameCategory = MERCH_PRODUCTS.filter(
    (p) => p.id !== currentId && p.category === current.category
  );
  const otherCategories = MERCH_PRODUCTS.filter(
    (p) => p.id !== currentId && p.category !== current.category
  );

  return [...sameCategory, ...otherCategories].slice(0, limit);
}
