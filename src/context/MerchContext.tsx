import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { MerchProduct, resolveVariantPrice } from '../data/merchProducts';

import { useCatalog } from './CatalogContext';

export interface CartItem {
  cartId: string;
  productId: string;
  name: string;
  variant: string;
  category: string;
  image: string;
  size?: string;
  customColor?: string;
  quantity: number;
  claimStatus: string;
  priceLkr?: number;
  priceDisplay?: string;
}

interface MerchContextType {
  cartItems: CartItem[];
  addToCart: (product: MerchProduct, size?: string, quantity?: number, customColor?: string) => void;
  updateCartItemOptions: (cartId: string, next: { size?: string; customColor?: string }) => void;
  removeFromCart: (cartId: string) => void;
  updateQuantity: (cartId: string, quantity: number) => void;
  clearCart: () => void;
  totalCartCount: number;

  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;
  wishlistCount: number;

  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  openCart: () => void;
  closeCart: () => void;

  isClaimModalOpen: boolean;
  setIsClaimModalOpen: (open: boolean) => void;
  openClaimModal: () => void;
  closeClaimModal: () => void;

  toast: { message: string; visible: boolean } | null;
  showToast: (message: string) => void;
}

const MerchContext = createContext<MerchContextType | undefined>(undefined);

const STORAGE_KEY_CART = 'catalyst7_merch_cart';
const STORAGE_KEY_WISHLIST = 'catalyst7_merch_wishlist';

export const MerchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {products} = useCatalog();
  // Load initial cart from localStorage
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CART);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Load initial wishlist from localStorage
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_WISHLIST);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; visible: boolean } | null>(null);

  // Sync cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CART, JSON.stringify(cartItems));
    } catch (e) {
      console.error('Failed to save cart to localStorage', e);
    }
  }, [cartItems]);

  // Sync wishlist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WISHLIST, JSON.stringify(wishlist));
    } catch (e) {
      console.error('Failed to save wishlist to localStorage', e);
    }
  }, [wishlist]);

  const showToast = useCallback((message: string) => {
    setToast({ message, visible: true });
    setTimeout(() => {
      setToast((prev) => (prev ? { ...prev, visible: false } : null));
    }, 2800);
  }, []);

  const buildCartId = useCallback((productId: string, size?: string, customColor?: string) => {
    const normalizedColor = customColor?.trim() || '';
    const colorSlug = normalizedColor ? `-${normalizedColor.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : '';
    const baseCartId = size ? `${productId}-${size}` : `${productId}-default`;
    return {
      cartId: `${baseCartId}${colorSlug}`,
      customColor: normalizedColor || undefined,
    };
  }, []);

  const addToCart = useCallback(
    (product: MerchProduct, size?: string, quantity: number = 1, customColor?: string) => {
      const { cartId, customColor: normalizedColor } = buildCartId(product.id, size, customColor);
      const unitPrice = resolveVariantPrice(product, size);
      const unitPriceDisplay = `LKR ${unitPrice.toLocaleString('en-LK')}`;

      setCartItems((prev) => {
        const existingIndex = prev.findIndex((item) => item.cartId === cartId);
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + quantity,
            priceLkr: unitPrice,
            priceDisplay: unitPriceDisplay,
          };
          return updated;
        } else {
          return [
            ...prev,
            {
              cartId,
              productId: product.id,
              name: product.name,
              variant: product.variant,
              category: product.category,
              image: product.images[0],
              size,
              customColor: normalizedColor,
              quantity,
              claimStatus: product.claimStatus,
              priceLkr: unitPrice,
              priceDisplay: unitPriceDisplay,
            },
          ];
        }
      });

      const needsSizeHint = Boolean(product.options?.sizes && product.options.sizes.length > 1 && !size);
      if (needsSizeHint || (!normalizedColor && product.category === 'MERCH PACKS')) {
        showToast(`Added ${product.name} — select ${needsSizeHint ? 'size & colour' : 'colour'} at checkout`);
      } else {
        const details = normalizedColor ? `${product.variant} · ${normalizedColor}` : product.variant;
        showToast(`Added ${product.name} (${details}) to your claim list`);
      }
    },
    [buildCartId, showToast]
  );

  const updateCartItemOptions = useCallback(
    (cartId: string, next: { size?: string; customColor?: string }) => {
      setCartItems((prev) => {
        const targetIndex = prev.findIndex((item) => item.cartId === cartId);
        if (targetIndex === -1) return prev;
        const target = prev[targetIndex];
        const nextSize = 'size' in next ? next.size : target.size;
        const nextColorRaw = 'customColor' in next ? next.customColor : target.customColor;
        const { cartId: nextCartId, customColor: normalizedColor } = buildCartId(
          target.productId,
          nextSize,
          nextColorRaw
        );
        const product = products.find((p) => p.id === target.productId);
        const nextPrice = product ? resolveVariantPrice(product, nextSize) : target.priceLkr;
        const nextPriceDisplay =
          nextPrice != null ? `LKR ${nextPrice.toLocaleString('en-LK')}` : target.priceDisplay;

        const updatedItem: CartItem = {
          ...target,
          cartId: nextCartId,
          size: nextSize,
          customColor: normalizedColor,
          priceLkr: nextPrice,
          priceDisplay: nextPriceDisplay,
        };

        const duplicateIndex = prev.findIndex(
          (item, idx) => idx !== targetIndex && item.cartId === nextCartId
        );
        if (duplicateIndex > -1) {
          return prev
            .map((item, idx) =>
              idx === duplicateIndex ? { ...item, quantity: item.quantity + target.quantity } : item
            )
            .filter((_, idx) => idx !== targetIndex);
        }

        return prev.map((item, idx) => (idx === targetIndex ? updatedItem : item));
      });
    },
    [buildCartId, products]
  );

  const removeFromCart = useCallback(
    (cartId: string) => {
      setCartItems((prev) => prev.filter((item) => item.cartId !== cartId));
      showToast('Item removed from claim list');
    },
    [showToast, products]
  );

  const updateQuantity = useCallback((cartId: string, quantity: number) => {
    if (quantity <= 0) {
      setCartItems((prev) => prev.filter((item) => item.cartId !== cartId));
    } else {
      setCartItems((prev) =>
        prev.map((item) => (item.cartId === cartId ? { ...item, quantity } : item))
      );
    }
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: string) => {
      const product = products.find(p => p.id === productId);
      const name = product ? product.name : 'Item';

      setWishlist((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast(`Removed ${name} from your wishlist`);
          return prev.filter((id) => id !== productId);
        } else {
          showToast(`Saved ${name} to your wishlist`);
          return [...prev, productId];
        }
      });
    },
    [showToast, products]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist]
  );

  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const wishlistCount = wishlist.length;

  return (
    <MerchContext.Provider
      value={{
        cartItems,
        addToCart,
        updateCartItemOptions,
        removeFromCart,
        updateQuantity,
        clearCart,
        totalCartCount,
        wishlist,
        toggleWishlist,
        isWishlisted,
        wishlistCount,
        isCartOpen,
        setIsCartOpen,
        openCart: () => setIsCartOpen(true),
        closeCart: () => setIsCartOpen(false),
        isClaimModalOpen,
        setIsClaimModalOpen,
        openClaimModal: () => setIsClaimModalOpen(true),
        closeClaimModal: () => setIsClaimModalOpen(false),
        toast,
        showToast,
      }}
    >
      {children}
    </MerchContext.Provider>
  );
};

export function useMerch() {
  const context = useContext(MerchContext);
  if (!context) {
    throw new Error('useMerch must be used within a MerchProvider');
  }
  return context;
}
