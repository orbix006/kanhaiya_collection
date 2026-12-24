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
  addManyToCartAction,
  updateCartQuantityAction,
  removeCartItemAction,
  getCartAction,
} from "@/app/(public)/cart/actions";
import { trackOfferEvent } from "@/lib/analytics/events";
import { SelectSizeSheet, type SelectSizeSheetVariant } from "@/components/product/select-size-sheet";
import { SevaBasketModal, type SevaBasketModalData } from "@/components/cart/seva-basket-modal";

export interface QuickAddProductInput {
  id: string;
  name: string;
  image_url?: string | null;
  variants: SelectSizeSheetVariant[];
}

interface CartDrawerItem {
  id: string;
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  variant?: {
    id?: string;
    variant_name?: string | null;
  } | null;
  product?: {
    id?: string;
    name?: string;
    slug?: string;
    primary_image?: string | null;
  } | null;
}

function makeCartKey(productId: string, variantId?: string | null): string {
  return variantId ? `${productId}__${variantId}` : productId;
}

function splitCartKey(key: string): { productId: string; variantId: string | null } {
  const idx = key.indexOf("__");
  if (idx < 0) return { productId: key, variantId: null };
  return {
    productId: key.slice(0, idx),
    variantId: key.slice(idx + 2) || null,
  };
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
  openQuickAdd: (product: QuickAddProductInput) => void;
  closeQuickAdd: () => void;
  openSevaBasketPopup: (data: SevaBasketModalData) => void;
  closeSevaBasketPopup: () => void;
  getItemQuantity: (productId: string, variantId?: string | null) => number;
  incrementItem: (
    productId: string,
    productName?: string,
    maxStock?: number,
    variantId?: string | null
  ) => Promise<boolean>;
  addMultipleItems: (
    items: Array<{ productId: string; productName: string; maxStock?: number }>
  ) => Promise<{ addedCount: number; skippedNames: string[] }>;
  decrementItem: (
    productId: string,
    productName?: string,
    variantId?: string | null
  ) => Promise<boolean>;
  removeItem: (
    productId: string,
    productName?: string,
    variantId?: string | null
  ) => Promise<boolean>;
  isBusy: (productId: string, variantId?: string | null) => boolean;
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
  const [quickAddProduct, setQuickAddProduct] = useState<QuickAddProductInput | null>(null);
  const [sevaBasketData, setSevaBasketData] = useState<SevaBasketModalData | null>(null);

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
    (itemKey: string, nextQty: number) => {
      const prevDetails = cartDetailsRef.current;
      if (!prevDetails) return;

      const { productId, variantId } = splitCartKey(itemKey);
      const matchesItem = (it: CartDrawerItem) =>
        it.product_id === productId &&
        (it.variant_id || null) === (variantId || null);

      const updatedItems =
        nextQty <= 0
          ? prevDetails.items.filter((it) => !matchesItem(it))
          : prevDetails.items.map((it) =>
              matchesItem(it)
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
          res.cart.items.forEach((item: any) => {
            if (item.product_id) {
              const key = makeCartKey(item.product_id, item.variant_id || null);
              newMap[key] = item.quantity;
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
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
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
    const onSevaBasket = (e: Event) => {
      const customEvent = e as CustomEvent<SevaBasketModalData>;
      if (customEvent.detail?.productName) {
        setSevaBasketData(customEvent.detail);
      }
    };
    window.addEventListener("cart:seva-basket", onSevaBasket);
    return () => {
      window.removeEventListener("cart:updated", onCartUpdated);
      window.removeEventListener("cart:seva-basket", onSevaBasket);
    };
  }, [refreshCart, applyOptimisticDetailsForProduct]);

  const getItemQuantity = useCallback(
    (productId: string, variantId?: string | null): number => {
      return itemsMap[makeCartKey(productId, variantId)] || 0;
    },
    [itemsMap]
  );

  const isBusy = useCallback(
    (productId: string, variantId?: string | null): boolean => {
      return Boolean(busyMap[makeCartKey(productId, variantId)]);
    },
    [busyMap]
  );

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
    (itemKey: string, desiredQty: number, productName?: string, immediate = false) => {
      if (syncTimersRef.current[itemKey]) {
        clearTimeout(syncTimersRef.current[itemKey]);
        delete syncTimersRef.current[itemKey];
      }

      const seq = (syncSeqRef.current[itemKey] || 0) + 1;
      syncSeqRef.current[itemKey] = seq;

      const executeSync = async () => {
        delete syncTimersRef.current[itemKey];
        // Wait briefly if initial add-to-cart row creation is still in flight
        if (inFlightAddRef.current[itemKey]) {
          syncTimersRef.current[itemKey] = setTimeout(() => {
            void executeSync();
          }, 90);
          return;
        }

        const confirmedBefore = confirmedQtyRef.current[itemKey] ?? 0;
        const { productId, variantId } = splitCartKey(itemKey);
        const matchingDrawerItem = cartDetailsRef.current?.items.find(
          (it) =>
            it.product_id === productId &&
            (it.variant_id || null) === (variantId || null)
        );
        const serverCartItemId =
          matchingDrawerItem?.id ||
          (variantId ? `cart_${productId}__${variantId}` : productId);

        try {
          const res =
            desiredQty <= 0
              ? await removeCartItemAction(serverCartItemId, productId, variantId)
              : await updateCartQuantityAction({
                  cartItemId: serverCartItemId,
                  quantity: desiredQty,
                });

          // Ignore superseded responses from older clicks
          if (syncSeqRef.current[itemKey] !== seq) return;

          if (res?.error) {
            rollbackProductQuantity(itemKey, confirmedBefore);
            showToast("error", res.error, productName);
            return;
          }

          if (res?.success) {
            confirmedQtyRef.current[itemKey] = desiredQty;
            if (typeof res.newCartCount === "number") {
              setCartCount(res.newCartCount);
              dispatchCartEvent(res.newCartCount);
            }
          }
        } catch {
          if (syncSeqRef.current[itemKey] !== seq) return;
          rollbackProductQuantity(itemKey, confirmedBefore);
          showToast("error", "Failed to update cart. Restored previous quantity.", productName);
        }
      };

      if (immediate) {
        void executeSync();
      } else {
        syncTimersRef.current[itemKey] = setTimeout(() => {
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
      maxStock?: number,
      variantId?: string | null
    ): Promise<boolean> => {
      const itemKey = makeCartKey(productId, variantId);
      const currentQty = itemsMapRef.current[itemKey] || 0;

      // Resolve effective stock ceiling from caller or hydrated cartDetails
      let resolvedMaxStock =
        maxStock !== undefined && Number.isFinite(Number(maxStock))
          ? Math.max(0, Number(maxStock))
          : undefined;
      if (resolvedMaxStock === undefined && cartDetailsRef.current?.items) {
        const matchedCartItem = cartDetailsRef.current.items.find(
          (it) =>
            it.product_id === productId &&
            (it.variant_id || null) === (variantId || null)
        );
        if (matchedCartItem && typeof (matchedCartItem as any).available_stock === "number") {
          resolvedMaxStock = Math.max(0, Number((matchedCartItem as any).available_stock));
        }
      }

      // Client-side stock ceiling validation
      if (resolvedMaxStock !== undefined && resolvedMaxStock <= 0) {
        showToast("error", "This item is currently out of stock.", productName);
        return false;
      }
      if (resolvedMaxStock !== undefined && currentQty >= resolvedMaxStock) {
        showToast(
          "error",
          `Only ${resolvedMaxStock} left in stock.`,
          productName
        );
        return false;
      }

      const nextQty = currentQty + 1;

      // Immediate synchronous optimistic update (<5ms)
      const nextMap = { ...itemsMapRef.current, [itemKey]: nextQty };
      itemsMapRef.current = nextMap;
      setItemsMap(nextMap);
      setCartCount((prev) => prev + 1);
      applyOptimisticDetailsForProduct(itemKey, nextQty);

      if (currentQty === 0) {
        if (syncTimersRef.current[itemKey]) {
          clearTimeout(syncTimersRef.current[itemKey]);
          delete syncTimersRef.current[itemKey];
        }
        const seq = (syncSeqRef.current[itemKey] || 0) + 1;
        syncSeqRef.current[itemKey] = seq;
        inFlightAddRef.current[itemKey] = true;

        try {
          const res = await addToCartAction({
            productId,
            variantId: variantId || null,
            quantity: 1,
          });
          inFlightAddRef.current[itemKey] = false;

          if (res?.error) {
            // Only rollback if no newer rapid clicks queued or add failed completely
            rollbackProductQuantity(itemKey, 0);
            showToast("error", res.error, productName);
            return false;
          }

          if (res?.success) {
            confirmedQtyRef.current[itemKey] = 1;
            const latestTargetQty = itemsMapRef.current[itemKey] || 1;
            if (latestTargetQty > 1) {
              // Flush any rapid + clicks made while initial addToCartAction was in flight
              scheduleQuantitySync(itemKey, latestTargetQty, productName, true);
            } else if (typeof res.newCartCount === "number") {
              setCartCount(res.newCartCount);
              dispatchCartEvent(res.newCartCount);
            }
            setSevaBasketData({
              productId,
              variantId: variantId || null,
              productName: productName || "Item",
            });
            void refreshCart({ silent: true });
            return true;
          }
          return false;
        } catch {
          inFlightAddRef.current[itemKey] = false;
          rollbackProductQuantity(itemKey, 0);
          showToast("error", "Failed to add product. Please try again.", productName);
          return false;
        }
      }

      // Existing item: coalesced debounced persistence without blocking rapid + clicks
      scheduleQuantitySync(itemKey, nextQty, productName, false);
      return true;
    },
    [applyOptimisticDetailsForProduct, refreshCart, rollbackProductQuantity, scheduleQuantitySync]
  );

  const addMultipleItems = useCallback(
    async (
      items: Array<{ productId: string; productName: string; maxStock?: number }>
    ): Promise<{ addedCount: number; skippedNames: string[] }> => {
      if (!Array.isArray(items) || items.length === 0) {
        return { addedCount: 0, skippedNames: [] };
      }

      const res = await addManyToCartAction(
        items.map((it) => ({ productId: it.productId, productName: it.productName, quantity: 1 }))
      );

      if (res?.error) {
        showToast("error", res.error);
        return { addedCount: 0, skippedNames: res.skippedNames || [] };
      }

      const addedIds = res?.addedProductIds || [];
      if (addedIds.length > 0) {
        const nextMap = { ...itemsMapRef.current };
        for (const pid of addedIds) {
          nextMap[pid] = (nextMap[pid] || 0) + 1;
          confirmedQtyRef.current[pid] = nextMap[pid];
        }
        itemsMapRef.current = nextMap;
        setItemsMap(nextMap);

        if (typeof res.newCartCount === "number") {
          setCartCount(res.newCartCount);
          dispatchCartEvent(res.newCartCount);
        }
        await refreshCart({ silent: true });
        setSevaBasketData({
          productName: res.message || `${addedIds.length} combo item(s) added to bag!`,
        });
      }

      return { addedCount: addedIds.length, skippedNames: res?.skippedNames || [] };
    },
    [refreshCart]
  );

  const decrementItem = useCallback(
    async (
      productId: string,
      productName?: string,
      variantId?: string | null
    ): Promise<boolean> => {
      const itemKey = makeCartKey(productId, variantId);
      const currentQty = itemsMapRef.current[itemKey] || 0;
      if (currentQty <= 0) return false;

      const matchedItem = cartDetailsRef.current?.items?.find(
        (it) =>
          it.product_id === productId &&
          (it.variant_id || null) === (variantId || null)
      );

      const nextQty = currentQty - 1;

      // Immediate synchronous optimistic state update (<5ms)
      const optimistic = { ...itemsMapRef.current };
      if (nextQty <= 0) {
        delete optimistic[itemKey];
      } else {
        optimistic[itemKey] = nextQty;
      }
      itemsMapRef.current = optimistic;
      setItemsMap(optimistic);
      setCartCount((prev) => Math.max(0, prev - 1));
      applyOptimisticDetailsForProduct(itemKey, nextQty);

      if (nextQty <= 0) {
        setSevaBasketData({
          mode: "removed",
          productId,
          variantId: variantId || null,
          productName: matchedItem?.product?.name || productName || "Item",
          productImage: matchedItem?.product?.primary_image || null,
          sizeLabel: matchedItem?.variant?.variant_name || null,
          removedQty: currentQty,
        });
        scheduleQuantitySync(itemKey, 0, productName, true);
      } else {
        scheduleQuantitySync(itemKey, nextQty, productName, false);
      }
      return true;
    },
    [applyOptimisticDetailsForProduct, scheduleQuantitySync]
  );

  const removeItem = useCallback(
    async (
      productId: string,
      productName?: string,
      variantId?: string | null
    ): Promise<boolean> => {
      const itemKey = makeCartKey(productId, variantId);
      const currentQty = itemsMapRef.current[itemKey] || 0;
      if (currentQty <= 0) return false;

      const matchedItem = cartDetailsRef.current?.items?.find(
        (it) =>
          it.product_id === productId &&
          (it.variant_id || null) === (variantId || null)
      );

      const optimistic = { ...itemsMapRef.current };
      delete optimistic[itemKey];
      itemsMapRef.current = optimistic;
      setItemsMap(optimistic);
      setCartCount((prev) => Math.max(0, prev - currentQty));
      applyOptimisticDetailsForProduct(itemKey, 0);

      setSevaBasketData({
        mode: "removed",
        productId,
        variantId: variantId || null,
        productName: matchedItem?.product?.name || productName || "Item",
        productImage: matchedItem?.product?.primary_image || null,
        sizeLabel: matchedItem?.variant?.variant_name || null,
        removedQty: currentQty,
      });
      scheduleQuantitySync(itemKey, 0, productName, true);
      return true;
    },
    [applyOptimisticDetailsForProduct, scheduleQuantitySync]
  );

  const openQuickAdd = useCallback((product: QuickAddProductInput) => {
    setQuickAddProduct(product);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAddProduct(null);
  }, []);

  const openSevaBasketPopup = useCallback((data: SevaBasketModalData) => {
    setSevaBasketData(data);
  }, []);

  const closeSevaBasketPopup = useCallback(() => {
    setSevaBasketData(null);
  }, []);

  const handleUndoRemoval = useCallback(
    async (removed: SevaBasketModalData) => {
      if (!removed.productId) return;
      const qtyToRestore = Math.max(1, Number(removed.removedQty || 1));
      const res = await addToCartAction({
        productId: removed.productId,
        variantId: removed.variantId || null,
        quantity: qtyToRestore,
      });
      if (res?.error) {
        showToast("error", res.error, removed.productName);
        return;
      }
      const itemKey = makeCartKey(removed.productId, removed.variantId || null);
      const nextMap = { ...itemsMapRef.current, [itemKey]: qtyToRestore };
      itemsMapRef.current = nextMap;
      confirmedQtyRef.current[itemKey] = qtyToRestore;
      setItemsMap(nextMap);
      if (typeof res?.newCartCount === "number") {
        setCartCount(res.newCartCount);
        dispatchCartEvent(res.newCartCount);
      } else {
        setCartCount((prev) => prev + qtyToRestore);
      }
      setSevaBasketData(null);
      void refreshCart({ silent: true });
    },
    [refreshCart]
  );

  const resolvedSevaBasketData = React.useMemo<SevaBasketModalData | null>(() => {
    if (!sevaBasketData) return null;
    if (sevaBasketData.productImage && sevaBasketData.sizeLabel !== undefined) {
      return sevaBasketData;
    }
    const match = cartDetails?.items?.find(
      (it) =>
        (!sevaBasketData.productId || it.product_id === sevaBasketData.productId) &&
        (sevaBasketData.variantId === undefined ||
          (it.variant_id || null) === (sevaBasketData.variantId || null))
    );
    if (!match) return sevaBasketData;
    return {
      ...sevaBasketData,
      productName: sevaBasketData.productName || match.product?.name || "Item",
      productImage: sevaBasketData.productImage ?? match.product?.primary_image ?? null,
      sizeLabel:
        sevaBasketData.sizeLabel !== undefined
          ? sevaBasketData.sizeLabel
          : match.variant?.variant_name || null,
    };
  }, [sevaBasketData, cartDetails]);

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
        openQuickAdd,
        closeQuickAdd,
        openSevaBasketPopup,
        closeSevaBasketPopup,
        getItemQuantity,
        incrementItem,
        addMultipleItems,
        decrementItem,
        removeItem,
        isBusy,
        refreshCart,
      }}
    >
      {children}
      {quickAddProduct && (
        <SelectSizeSheet
          isOpen={Boolean(quickAddProduct)}
          onClose={closeQuickAdd}
          productId={quickAddProduct.id}
          productName={quickAddProduct.name}
          productImage={quickAddProduct.image_url || null}
          variants={quickAddProduct.variants}
        />
      )}
      <SevaBasketModal
        data={resolvedSevaBasketData}
        totalItems={cartCount}
        freeDeliveryEnabled={freeDeliveryEnabled}
        freeShippingThreshold={freeShippingThreshold}
        amountForFreeShipping={amountForFreeShipping}
        onClose={closeSevaBasketPopup}
        onViewCart={() => {
          closeSevaBasketPopup();
          openDrawer();
        }}
        onUndoRemoval={handleUndoRemoval}
      />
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
      openQuickAdd: () => {},
      closeQuickAdd: () => {},
      openSevaBasketPopup: () => {},
      closeSevaBasketPopup: () => {},
      getItemQuantity: () => 0,
      incrementItem: async () => false,
      addMultipleItems: async () => ({ addedCount: 0, skippedNames: [] }),
      decrementItem: async () => false,
      removeItem: async () => false,
      isBusy: () => false,
      refreshCart: async () => {},
    };
  }
  return context;
}
