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

  // Refs for instant optimistic calculations, debounced persistence, and race-free rollbacks
  const itemsMapRef = useRef(itemsMap);
  const busyMapRef = useRef(busyMap);
  const cartDetailsRef = useRef(cartDetails);
  const freeConfigRef = useRef({
    enabled: initialFreeDeliveryEnabled && initialFreeShippingThreshold > 0,
    threshold: initialFreeDeliveryEnabled ? initialFreeShippingThreshold : 0,
  });
  const syncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const syncSeqRef = useRef<Record<string, number>>({});
  const confirmedQtyRef = useRef<Record<string, number>>({ ...initialItems });
  const inFlightAddRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    itemsMapRef.current = itemsMap;
  }, [itemsMap]);

  useEffect(() => {
    busyMapRef.current = busyMap;
  }, [busyMap]);

  useEffect(() => {
    cartDetailsRef.current = cartDetails;
  }, [cartDetails]);

  useEffect(() => {
    freeConfigRef.current = {
      enabled: freeDeliveryEnabled,
      threshold: freeShippingThreshold,
    };
  }, [freeDeliveryEnabled, freeShippingThreshold]);

  useEffect(() => {
    return () => {
      Object.values(syncTimersRef.current).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  // Recompute optimistic CartDrawerDetails & CartSubtotal in <1ms without waiting for Supabase
  const applyOptimisticDetailsForProduct = useCallback(
    (productId: string, nextQty: number) => {
      const prevDetails = cartDetailsRef.current;
      if (!prevDetails) return;

      const updatedItems =
        nextQty <= 0
          ? prevDetails.items.filter((it) => it.product_id !== productId)
          : prevDetails.items.map((it) =>
              it.product_id === productId
                ? {
                    ...it,
                    quantity: nextQty,
                    subtotal: Number(it.unit_price || 0) * nextQty,
                  }
                : it
            );

      const newSubtotal = updatedItems.reduce(
        (acc, it) => acc + Number(it.subtotal || Number(it.unit_price || 0) * it.quantity),
        0
      );
      const newCount = updatedItems.reduce((acc, it) => acc + it.quantity, 0);
      const bundleDiscount = Number(prevDetails.bundle_discount || 0);
      const discount = Number(prevDetails.discount || 0);
      const shippingFee = Number(prevDetails.shipping_fee || 0);
      const { enabled: freeEnabled, threshold } = freeConfigRef.current;
      const netAmount = Math.max(0, newSubtotal - bundleDiscount - discount);
      const remaining = freeEnabled && threshold > 0 ? Math.max(0, threshold - netAmount) : 0;
      const progress =
        freeEnabled && threshold > 0
          ? Math.min(100, Math.round((netAmount / threshold) * 100))
          : 0;

      const nextDetails: CartDrawerDetails = {
        ...prevDetails,
        items: updatedItems,
        item_count: newCount,
        subtotal: newSubtotal,
        total: Math.max(0, newSubtotal - bundleDiscount - discount + shippingFee),
        amount_for_free_shipping: remaining,
        free_delivery_progress: progress,
        free_delivery_qualified: freeEnabled && threshold > 0 && remaining === 0,
      };

      cartDetailsRef.current = nextDetails;
      setCartDetails(nextDetails);
      setCartSubtotal(newSubtotal);
      if (freeEnabled && threshold > 0) {
        setAmountForFreeShipping(remaining);
      }
    },
    []
  );

  // Refresh cart from server
  const refreshCart = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent && !cartDetailsRef.current) {
      setIsDrawerLoading(true);
    }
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
        itemsMapRef.current = newMap;
        confirmedQtyRef.current = { ...newMap };
        cartDetailsRef.current = res.cart as CartDrawerDetails;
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
    if (!cartDetailsRef.current) {
      void refreshCart();
    } else {
      void refreshCart({ silent: true });
    }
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
        itemsMapPatch?: Record<string, number>;
      }>;
      if (typeof customEvent.detail?.count === "number") {
        setCartCount(customEvent.detail.count);
      }
      if (customEvent.detail?.itemsMapPatch) {
        const nextMap = { ...itemsMapRef.current };
        for (const [pid, qty] of Object.entries(customEvent.detail.itemsMapPatch)) {
          if (qty <= 0) delete nextMap[pid];
          else nextMap[pid] = qty;
          confirmedQtyRef.current[pid] = qty;
          applyOptimisticDetailsForProduct(pid, qty);
        }
        itemsMapRef.current = nextMap;
        setItemsMap(nextMap);
      }
      if (customEvent.detail?.openDrawer) {
        setIsDrawerOpen(true);
      }
      if (!customEvent.detail?.skipRefresh) {
        void refreshCart({ silent: Boolean(cartDetailsRef.current) });
      }
    };

    window.addEventListener("cart:updated", onCartUpdated);
    return () => {
      window.removeEventListener("cart:updated", onCartUpdated);
    };
  }, [refreshCart, applyOptimisticDetailsForProduct]);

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

  // Helper to apply rollback safely without discarding unrelated items
  const rollbackProductQuantity = useCallback(
    (productId: string, confirmedQty: number) => {
      const nextMap = { ...itemsMapRef.current };
      const currentOptimistic = nextMap[productId] || 0;
      if (confirmedQty <= 0) {
        delete nextMap[productId];
      } else {
        nextMap[productId] = confirmedQty;
      }
      itemsMapRef.current = nextMap;
      setItemsMap(nextMap);
      setCartCount((prev) => Math.max(0, prev + (confirmedQty - currentOptimistic)));
      applyOptimisticDetailsForProduct(productId, confirmedQty);
    },
    [applyOptimisticDetailsForProduct]
  );

  // Coalesced background persistence with monotonic sequence protection against race conditions
  const scheduleQuantitySync = useCallback(
    (productId: string, desiredQty: number, productName?: string, immediate = false) => {
      if (syncTimersRef.current[productId]) {
        clearTimeout(syncTimersRef.current[productId]);
        delete syncTimersRef.current[productId];
      }

      const seq = (syncSeqRef.current[productId] || 0) + 1;
      syncSeqRef.current[productId] = seq;

      const executeSync = async () => {
        delete syncTimersRef.current[productId];
        // Wait briefly if initial add-to-cart row creation is still in flight
        if (inFlightAddRef.current[productId]) {
          syncTimersRef.current[productId] = setTimeout(() => {
            void executeSync();
          }, 90);
          return;
        }

        const confirmedBefore = confirmedQtyRef.current[productId] ?? 0;

        try {
          const res =
            desiredQty <= 0
              ? await removeCartItemAction(productId)
              : await updateCartQuantityAction({
                  cartItemId: productId,
                  quantity: desiredQty,
                });

          // Ignore superseded responses from older clicks
          if (syncSeqRef.current[productId] !== seq) return;

          if (res?.error) {
            rollbackProductQuantity(productId, confirmedBefore);
            showToast("error", res.error, productName);
            return;
          }

          if (res?.success) {
            confirmedQtyRef.current[productId] = desiredQty;
            if (typeof res.newCartCount === "number") {
              setCartCount(res.newCartCount);
              dispatchCartEvent(res.newCartCount);
            }
          }
        } catch {
          if (syncSeqRef.current[productId] !== seq) return;
          rollbackProductQuantity(productId, confirmedBefore);
          showToast("error", "Failed to update cart. Restored previous quantity.", productName);
        }
      };

      if (immediate) {
        void executeSync();
      } else {
        syncTimersRef.current[productId] = setTimeout(() => {
          void executeSync();
        }, 200);
      }
    },
    [rollbackProductQuantity]
  );

  const incrementItem = useCallback(
    async (
      productId: string,
      productName?: string,
      maxStock?: number
    ): Promise<boolean> => {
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

      // Immediate synchronous optimistic update (<5ms)
      const nextMap = { ...itemsMapRef.current, [productId]: nextQty };
      itemsMapRef.current = nextMap;
      setItemsMap(nextMap);
      setCartCount((prev) => prev + 1);
      applyOptimisticDetailsForProduct(productId, nextQty);

      if (currentQty === 0) {
        if (syncTimersRef.current[productId]) {
          clearTimeout(syncTimersRef.current[productId]);
          delete syncTimersRef.current[productId];
        }
        const seq = (syncSeqRef.current[productId] || 0) + 1;
        syncSeqRef.current[productId] = seq;
        inFlightAddRef.current[productId] = true;

        try {
          const res = await addToCartAction({
            productId,
            quantity: 1,
          });
          inFlightAddRef.current[productId] = false;

          if (res?.error) {
            // Only rollback if no newer rapid clicks queued or add failed completely
            rollbackProductQuantity(productId, 0);
            showToast("error", res.error, productName);
            return false;
          }

          if (res?.success) {
            confirmedQtyRef.current[productId] = 1;
            const latestTargetQty = itemsMapRef.current[productId] || 1;
            if (latestTargetQty > 1) {
              // Flush any rapid + clicks made while initial addToCartAction was in flight
              scheduleQuantitySync(productId, latestTargetQty, productName, true);
            } else if (typeof res.newCartCount === "number") {
              setCartCount(res.newCartCount);
              dispatchCartEvent(res.newCartCount);
            }
            showToast("success", "Product added to cart successfully!", productName);
            setIsDrawerOpen(true);
            void refreshCart({ silent: true });
            return true;
          }
          return false;
        } catch {
          inFlightAddRef.current[productId] = false;
          rollbackProductQuantity(productId, 0);
          showToast("error", "Failed to add product. Please try again.", productName);
          return false;
        }
      }

      // Existing item: coalesced debounced persistence without blocking rapid + clicks
      scheduleQuantitySync(productId, nextQty, productName, false);
      return true;
    },
    [applyOptimisticDetailsForProduct, refreshCart, rollbackProductQuantity, scheduleQuantitySync]
  );

  const decrementItem = useCallback(
    async (productId: string, productName?: string): Promise<boolean> => {
      const currentQty = itemsMapRef.current[productId] || 0;
      if (currentQty <= 0) return false;

      const nextQty = currentQty - 1;

      // Immediate synchronous optimistic state update (<5ms)
      const optimistic = { ...itemsMapRef.current };
      if (nextQty <= 0) {
        delete optimistic[productId];
      } else {
        optimistic[productId] = nextQty;
      }
      itemsMapRef.current = optimistic;
      setItemsMap(optimistic);
      setCartCount((prev) => Math.max(0, prev - 1));
      applyOptimisticDetailsForProduct(productId, nextQty);

      if (nextQty <= 0) {
        showToast("info", "Item removed from cart", productName);
        scheduleQuantitySync(productId, 0, productName, true);
      } else {
        scheduleQuantitySync(productId, nextQty, productName, false);
      }
      return true;
    },
    [applyOptimisticDetailsForProduct, scheduleQuantitySync]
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
