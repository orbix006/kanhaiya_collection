"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import {
  addToCartAction,
  updateCartQuantityAction,
  removeCartItemAction,
  getCartAction,
} from "@/app/(public)/cart/actions";
import { trackOfferEvent } from "@/lib/analytics/events";

interface CartDrawerItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  product?: {
    id?: string;
    name?: string;
    slug?: string;
    primary_image?: string | null;
  } | null;
}

interface CartDrawerDetails {
  items: CartDrawerItem[];
  subtotal: number;
  discount?: number;
  bundle_discount?: number;
  shipping_fee?: number;
  total: number;
  item_count: number;
  free_delivery_enabled?: boolean;
  free_shipping_threshold?: number | null;
  amount_for_free_shipping?: number;
  free_delivery_progress?: number;
  free_delivery_qualified?: boolean;
  free_gift_name?: string | null;
}

interface CartContextType {
  cartCount: number;
  itemsMap: Record<string, number>;
  cartDetails: CartDrawerDetails | null;
  cartSubtotal: number;
  freeDeliveryEnabled: boolean;
  freeShippingThreshold: number;
  amountForFreeShipping: number;
  isDrawerOpen: boolean;
  isDrawerLoading: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  getItemQuantity: (productId: string) => number;
  incrementItem: (
    productId: string,
    productName?: string,
    maxStock?: number
  ) => Promise<boolean>;
  decrementItem: (productId: string, productName?: string) => Promise<boolean>;
  isBusy: (productId: string) => boolean;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType | null>(null);

interface CartProviderProps {
  children: React.ReactNode;
  initialItems?: Record<string, number>;
  initialCount?: number;
  initialSubtotal?: number;
  initialFreeDeliveryEnabled?: boolean;
  initialFreeShippingThreshold?: number;
  initialAmountForFreeShipping?: number;
}

export function CartProvider({
  children,
  initialItems = {},
  initialCount = 0,
  initialSubtotal = 0,
  initialFreeDeliveryEnabled = false,
  initialFreeShippingThreshold = 0,
  initialAmountForFreeShipping = 0,
}: CartProviderProps) {
  const [itemsMap, setItemsMap] = useState<Record<string, number>>(initialItems);
  const [cartCount, setCartCount] = useState<number>(initialCount);
  const [cartSubtotal, setCartSubtotal] = useState<number>(initialSubtotal);
  const [freeDeliveryEnabled, setFreeDeliveryEnabled] = useState<boolean>(
    initialFreeDeliveryEnabled && initialFreeShippingThreshold > 0
  );
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<number>(
    initialFreeDeliveryEnabled ? initialFreeShippingThreshold : 0
  );
  const [amountForFreeShipping, setAmountForFreeShipping] = useState<number>(
    initialFreeDeliveryEnabled ? initialAmountForFreeShipping : 0
  );
  const [busyMap, setBusyMap] = useState<Record<string, boolean>>({});
  const [cartDetails, setCartDetails] = useState<CartDrawerDetails | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDrawerLoading, setIsDrawerLoading] = useState(false);

  // Ref to track latest itemsMap inside async handlers without stale closures
  const itemsMapRef = useRef(itemsMap);
  const busyMapRef = useRef(busyMap);

  useEffect(() => {
    itemsMapRef.current = itemsMap;
  }, [itemsMap]);

  useEffect(() => {
    busyMapRef.current = busyMap;
  }, [busyMap]);

  // Refresh cart from server
  const refreshCart = useCallback(async () => {
    setIsDrawerLoading(true);
    try {
      const res = await getCartAction();
      if (res?.success && res.cart) {
        const newMap: Record<string, number> = {};
        if (Array.isArray(res.cart.items)) {
          res.cart.items.forEach((item) => {
            if (item.product_id) {
              newMap[item.product_id] = item.quantity;
            }
          });
        }
        setItemsMap(newMap);
        setCartDetails(res.cart as CartDrawerDetails);
        if (typeof res.cart.item_count === "number") {
          setCartCount(res.cart.item_count);
        }
        if (typeof res.cart.subtotal === "number") {
          setCartSubtotal(res.cart.subtotal);
        }
        const enabled = Boolean(
          res.cart.free_delivery_enabled &&
            typeof res.cart.free_shipping_threshold === "number" &&
            res.cart.free_shipping_threshold > 0
        );
        setFreeDeliveryEnabled(enabled);
        setFreeShippingThreshold(enabled ? Number(res.cart.free_shipping_threshold || 0) : 0);
        setAmountForFreeShipping(enabled ? Number(res.cart.amount_for_free_shipping || 0) : 0);
        if (enabled && res.cart.free_delivery_qualified && res.cart.subtotal > 0) {
          trackOfferEvent(
            "free_delivery_reached",
            {
              threshold: res.cart.free_shipping_threshold ?? undefined,
              subtotal: res.cart.subtotal,
              source: "cart_sync",
            },
            { oncePerKey: String(res.cart.free_shipping_threshold) }
          );
        }
      }
    } catch {
      // Non-fatal
    } finally {
      setIsDrawerLoading(false);
    }
  }, []);

  const openDrawer = useCallback(() => {
    setIsDrawerOpen(true);
    void refreshCart();
  }, [refreshCart]);

  const closeDrawer = useCallback(() => {
    setIsDrawerOpen(false);
  }, []);

  // Listen to external cart updates (e.g. from CartView or ProductPurchasePanel)
  useEffect(() => {
    const onCartUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<{
        count?: number;
        skipRefresh?: boolean;
        openDrawer?: boolean;
      }>;
      if (typeof customEvent.detail?.count === "number") {
        setCartCount(customEvent.detail.count);
      }
      if (customEvent.detail?.openDrawer) {
        setIsDrawerOpen(true);
      }
      if (!customEvent.detail?.skipRefresh) {
        void refreshCart();
      }
    };

    window.addEventListener("cart:updated", onCartUpdated);
    return () => {
      window.removeEventListener("cart:updated", onCartUpdated);
    };
  }, [refreshCart]);

  const getItemQuantity = useCallback((productId: string): number => {
    return itemsMap[productId] || 0;
  }, [itemsMap]);

  const isBusy = useCallback((productId: string): boolean => {
    return Boolean(busyMap[productId]);
  }, [busyMap]);

  // Dispatch toast helper
  const showToast = (
    type: "success" | "error" | "warning" | "info",
    message: string,
    productName?: string
  ) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cart:toast", {
          detail: { type, message, productName },
        })
      );
    }
  };

  // Dispatch cart:updated event helper
  const dispatchCartEvent = (newCount: number) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cart:updated", {
          detail: { count: newCount, skipRefresh: true },
        })
      );
    }
  };

  const incrementItem = useCallback(
    async (
      productId: string,
      productName?: string,
      maxStock?: number
    ): Promise<boolean> => {
      if (busyMapRef.current[productId]) return false;

      const currentQty = itemsMapRef.current[productId] || 0;

      // Client-side stock ceiling validation
      if (maxStock !== undefined && currentQty >= maxStock) {
        showToast(
          "error",
          "Cannot add more. Maximum available quantity reached.",
          productName
        );
        return false;
      }

      const nextQty = currentQty + 1;

      // Lock product
      busyMapRef.current = { ...busyMapRef.current, [productId]: true };
      setBusyMap((prev) => ({ ...prev, [productId]: true }));

      // Optimistic state update
      itemsMapRef.current = { ...itemsMapRef.current, [productId]: nextQty };
      setItemsMap((prev) => ({ ...prev, [productId]: nextQty }));
      setCartCount((prev) => prev + 1);

      try {
        let res;
        if (currentQty === 0) {
          // Item wasn't in cart: add it
          res = await addToCartAction({
            productId,
            quantity: 1,
          });
        } else {
          // Item already in cart: update quantity
          res = await updateCartQuantityAction({
            cartItemId: productId,
            quantity: nextQty,
          });
        }

        if (res?.error) {
          // Revert optimistic update
          setItemsMap((prev) => {
            const copy = { ...prev };
            if (currentQty === 0) {
              delete copy[productId];
            } else {
              copy[productId] = currentQty;
            }
            return copy;
          });
          setCartCount((prev) => Math.max(0, prev - 1));
          showToast("error", res.error, productName);
          return false;
        }

        if (res?.success) {
          const finalCount =
            typeof res.newCartCount === "number" ? res.newCartCount : undefined;
          if (finalCount !== undefined) {
            setCartCount(finalCount);
            dispatchCartEvent(finalCount);
          }

          if (currentQty === 0) {
            showToast("success", "Product added to cart successfully!", productName);
            setIsDrawerOpen(true);
          } else {
            showToast("info", "Cart quantity updated.", productName);
          }
          void refreshCart();
          return true;
        }

        return false;
      } catch {
        // Revert on exception
        setItemsMap((prev) => {
          const copy = { ...prev };
          if (currentQty === 0) {
            delete copy[productId];
          } else {
            copy[productId] = currentQty;
          }
          return copy;
        });
        setCartCount((prev) => Math.max(0, prev - 1));
        showToast("error", "Failed to update cart. Please try again.", productName);
        return false;
      } finally {
        const nextBusy = { ...busyMapRef.current };
        delete nextBusy[productId];
        busyMapRef.current = nextBusy;
        setBusyMap((prev) => {
          const copy = { ...prev };
          delete copy[productId];
          return copy;
        });
      }
    },
    []
  );

  const decrementItem = useCallback(
    async (productId: string, productName?: string): Promise<boolean> => {
      if (busyMapRef.current[productId]) return false;

      const currentQty = itemsMapRef.current[productId] || 0;
      if (currentQty <= 0) return false;

      const nextQty = currentQty - 1;

      // Lock product
      busyMapRef.current = { ...busyMapRef.current, [productId]: true };
      setBusyMap((prev) => ({ ...prev, [productId]: true }));

      // Optimistic state update
      const optimistic = { ...itemsMapRef.current };
      if (nextQty <= 0) {
        delete optimistic[productId];
      } else {
        optimistic[productId] = nextQty;
      }
      itemsMapRef.current = optimistic;
      setItemsMap((prev) => {
        const copy = { ...prev };
        if (nextQty <= 0) {
          delete copy[productId];
        } else {
          copy[productId] = nextQty;
        }
        return copy;
      });
      setCartCount((prev) => Math.max(0, prev - 1));

      try {
        let res;
        if (nextQty <= 0) {
          // Remove completely
          res = await removeCartItemAction(productId);
        } else {
          // Decrement quantity
          res = await updateCartQuantityAction({
            cartItemId: productId,
            quantity: nextQty,
          });
        }

        if (res?.error) {
          // Revert optimistic update
          setItemsMap((prev) => ({ ...prev, [productId]: currentQty }));
          setCartCount((prev) => prev + 1);
          showToast("error", res.error, productName);
          return false;
        }

        if (res?.success) {
          const finalCount =
            typeof res.newCartCount === "number" ? res.newCartCount : undefined;
          if (finalCount !== undefined) {
            setCartCount(finalCount);
            dispatchCartEvent(finalCount);
          }

          if (nextQty <= 0) {
            showToast("info", "Item removed from cart", productName);
          } else {
            showToast("info", "Cart quantity updated.", productName);
          }
          void refreshCart();
          return true;
        }

        return false;
      } catch {
        // Revert on exception
        setItemsMap((prev) => ({ ...prev, [productId]: currentQty }));
        setCartCount((prev) => prev + 1);
        showToast("error", "Failed to update cart. Please try again.", productName);
        return false;
      } finally {
        const nextBusy = { ...busyMapRef.current };
        delete nextBusy[productId];
        busyMapRef.current = nextBusy;
        setBusyMap((prev) => {
          const copy = { ...prev };
          delete copy[productId];
          return copy;
        });
      }
    },
    []
  );

  return (
    <CartContext.Provider
      value={{
        cartCount,
        itemsMap,
        cartDetails,
        cartSubtotal,
        freeDeliveryEnabled,
        freeShippingThreshold,
        amountForFreeShipping,
        isDrawerOpen,
        isDrawerLoading,
        openDrawer,
        closeDrawer,
        getItemQuantity,
        incrementItem,
        decrementItem,
        isBusy,
        refreshCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextType {
  const context = useContext(CartContext);
  if (!context) {
    return {
      cartCount: 0,
      itemsMap: {},
      cartDetails: null,
      cartSubtotal: 0,
      freeDeliveryEnabled: false,
      freeShippingThreshold: 0,
      amountForFreeShipping: 0,
      isDrawerOpen: false,
      isDrawerLoading: false,
      openDrawer: () => {},
      closeDrawer: () => {},
      getItemQuantity: () => 0,
      incrementItem: async () => false,
      decrementItem: async () => false,
      isBusy: () => false,
      refreshCart: async () => {},
    };
  }
  return context;
}
