import type { CartItem } from '../context/MerchContext';
import type { MerchProduct } from '../data/merchProducts';
import { PACKS, isPackColorComplete, type MerchPack } from '../data/merchPacks';
import { parseFitSizeVariant, type TeeFit, type TeeSizeCode } from '../data/sizeCharts';

export interface FitVariantEntry {
  raw: string;
  parsed: { fit: TeeFit; size: TeeSizeCode };
}

export interface CartItemOptionState {
  product?: MerchProduct;
  packMeta?: MerchPack;
  allSizes: string[];
  fitVariants: FitVariantEntry[];
  hasFitSelection: boolean;
  hasMultiSizeSelection: boolean;
  hasSizeSelection: boolean;
  hasColorSelection: boolean;
  needsSize: boolean;
  needsColor: boolean;
  needsConfiguration: boolean;
}

/** Inspects whether a cart item still needs fit, size, or pack colour choices before checkout payment. */
export function inspectCartItemOptions(item: CartItem, products: MerchProduct[]): CartItemOptionState {
  const product = products.find((p) => p.id === item.productId);
  const packMeta = PACKS.find((p) => p.productId === item.productId);
  const allSizes = product?.options?.sizes || [];
  const fitVariants = allSizes
    .map((sz) => ({ raw: sz, parsed: parseFitSizeVariant(sz) }))
    .filter((entry): entry is FitVariantEntry => entry.parsed !== null);

  const hasFitSelection = fitVariants.length > 0;
  const hasMultiSizeSelection = !hasFitSelection && allSizes.length > 1;
  const hasSizeSelection = hasFitSelection || hasMultiSizeSelection;
  const hasColorSelection = Boolean(packMeta && (packMeta.items.includes('tee') || packMeta.items.includes('wristband')));

  const needsSize = hasSizeSelection && (!item.size || !allSizes.includes(item.size));
  const needsColor = Boolean(packMeta && hasColorSelection && !isPackColorComplete(packMeta.items, item.customColor));

  return {
    product,
    packMeta,
    allSizes,
    fitVariants,
    hasFitSelection,
    hasMultiSizeSelection,
    hasSizeSelection,
    hasColorSelection,
    needsSize,
    needsColor,
    needsConfiguration: needsSize || needsColor,
  };
}

/** Short label shown in CartDrawer / CartPage when an item's options are deferred to checkout. */
export function getPendingSelectionHint(state: CartItemOptionState): string | null {
  if (state.needsSize && state.needsColor) return 'Select fit, size & colour at checkout';
  if (state.needsSize) return 'Select size at checkout';
  if (state.needsColor) return 'Select colour at checkout';
  return null;
}
