"use client";

import { useState, useTransition, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Plus,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Banknote,
  ChevronRight,
  ArrowLeft,
  Loader2,
  Lock,
  Building,
  Tag,
  RefreshCw,
  X,
} from "lucide-react";
import { applyCouponAction, removeCouponAction } from "@/app/(public)/cart/actions";
import type { CartSummary } from "@/lib/data/cart";
import type { AddressItem } from "@/components/account/address-manager";
import type { AddressSnapshot } from "@/lib/data/order-types";
import {
  recordFailedRazorpayPaymentAction,
} from "@/app/(public)/checkout/actions";
import { addAddressAction } from "@/app/(public)/account/actions";
import { computeOrderTotals, type OffersConfig } from "@/lib/offers/engine";
import { resolveCountryIso, validateAndNormalizePhone } from "@/lib/utils/phone";
import { useI18n } from "@/lib/i18n/client";

const RAZORPAY_CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

function ensureRazorpayScriptLoaded(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT}"]`
    );

    if (existing) {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      setTimeout(() => resolve(Boolean(window.Razorpay)), 6000);
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_CHECKOUT_SCRIPT;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface CheckoutViewProps {
  cart: CartSummary;
  savedAddresses: AddressItem[];
  userEmail: string;
}

export function CheckoutView({
  cart,
  savedAddresses,
  userEmail,
}: CheckoutViewProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [isPending, startTransition] = useTransition();
  const [isPaymentBusy, setIsPaymentBusy] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [alertPopupDismissed, setAlertPopupDismissed] = useState(false);

  useEffect(() => {
    if (errorMessage || statusNotice) {
      setAlertPopupDismissed(false);
    }
  }, [errorMessage, statusNotice]);

  useEffect(() => {
    if (!(errorMessage || statusNotice) || alertPopupDismissed) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAlertPopupDismissed(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [errorMessage, statusNotice, alertPopupDismissed]);
  const [shippingPhoneError, setShippingPhoneError] = useState<string | null>(null);
  const [billingPhoneError, setBillingPhoneError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState(cart.applied_coupon || null);
  const [couponInput, setCouponInput] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);

  useEffect(() => {
    setAppliedCoupon(cart.applied_coupon || null);
  }, [cart.applied_coupon]);
  const paymentLockRef = useRef(false);
  const shippingPhoneRef = useRef<HTMLInputElement | null>(null);
  const billingPhoneRef = useRef<HTMLInputElement | null>(null);

  // Stable idempotency key per cart snapshot persists across reloads/gateway redirects until verified completion
  const draftStorageKey = `kc_checkout_draft_${(userEmail || "guest").toLowerCase()}`;
  const cartFingerprint = `${cart.items.map((i) => `${i.product_id}:${i.quantity}`).join("|")}:${cart.total}`;
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);

  const getCheckoutIdempotencyKey = () => {
    if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== cartFingerprint) {
      let persistedKey: string | null = null;
      if (typeof window !== "undefined") {
        try {
          const savedRaw = sessionStorage.getItem(`${draftStorageKey}_idem`);
          if (savedRaw) {
            const parsed = JSON.parse(savedRaw);
            if (parsed?.fingerprint === cartFingerprint && typeof parsed?.key === "string") {
              persistedKey = parsed.key;
            }
          }
        } catch {
          // Ignore storage errors
        }
      }

      const newKey =
        persistedKey ||
        (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `chk_${crypto.randomUUID()}`
          : `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

      idempotencyRef.current = { fingerprint: cartFingerprint, key: newKey };
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(
            `${draftStorageKey}_idem`,
            JSON.stringify({ fingerprint: cartFingerprint, key: newKey })
          );
        } catch {
          // Ignore storage errors
        }
      }
    }
    return idempotencyRef.current.key;
  };

  const clearPersistedCheckoutDraft = () => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.removeItem(draftStorageKey);
      localStorage.removeItem(draftStorageKey);
      sessionStorage.removeItem(`${draftStorageKey}_idem`);
    } catch {
      // Ignore storage errors
    }
  };

  // Address selection state
  const defaultShipping =
    savedAddresses.find((a) => a.is_default && a.type === "shipping") ||
    savedAddresses.find((a) => a.type === "shipping") ||
    savedAddresses[0] ||
    null;

  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    defaultShipping ? defaultShipping.id : "new"
  );

  // Inline address form state
  const [showNewAddressForm, setShowNewAddressForm] = useState(
    savedAddresses.length === 0
  );
  const [saveToBook, setSaveToBook] = useState(true);
  const [newAddress, setNewAddress] = useState<AddressSnapshot>({
    full_name: "",
    phone: "",
    address_line1: "",
    address_line2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "India",
  });

  // Billing address state
  const [useSameBilling, setUseSameBilling] = useState(true);
  const [selectedBillingAddressId, setSelectedBillingAddressId] = useState<string | null>(
    savedAddresses.find((a) => a.type === "billing")?.id || null
  );
  const [billingAddress, setBillingAddress] = useState<AddressSnapshot>({
    full_name: "",
    phone: "",
    address_line1: "",
    address_line2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "India",
  });

  // Online Payment (Razorpay) is the sole supported payment method
  const paymentMethod = "razorpay" as const;

  const PENDING_ORDER_STORAGE_KEY = "kc_pending_rzp_order_id";

  // Preload Razorpay Standard Checkout script and hydrate checkout draft on mount
  useEffect(() => {
    void ensureRazorpayScriptLoaded();

    if (typeof window !== "undefined") {
      try {
        const raw =
          sessionStorage.getItem(draftStorageKey) ||
          localStorage.getItem(draftStorageKey);
        if (raw) {
          const draft = JSON.parse(raw);
          if (draft && typeof draft === "object") {
            if (typeof draft.selectedAddressId === "string" || draft.selectedAddressId === null) {
              if (
                draft.selectedAddressId === "new" ||
                savedAddresses.some((a) => a.id === draft.selectedAddressId)
              ) {
                setSelectedAddressId(draft.selectedAddressId);
              }
            }
            if (typeof draft.showNewAddressForm === "boolean") {
              setShowNewAddressForm(draft.showNewAddressForm);
            }
            if (typeof draft.saveToBook === "boolean") {
              setSaveToBook(draft.saveToBook);
            }
            if (draft.newAddress && typeof draft.newAddress === "object") {
              setNewAddress((prev) => ({ ...prev, ...draft.newAddress }));
            }
            if (typeof draft.useSameBilling === "boolean") {
              setUseSameBilling(draft.useSameBilling);
            }
            if (
              typeof draft.selectedBillingAddressId === "string" ||
              draft.selectedBillingAddressId === null
            ) {
              setSelectedBillingAddressId(draft.selectedBillingAddressId);
            }
            if (draft.billingAddress && typeof draft.billingAddress === "object") {
              setBillingAddress((prev) => ({ ...prev, ...draft.billingAddress }));
            }
          }
        }
      } catch {
        // Ignore corrupted draft JSON
      }
      setDraftHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftStorageKey]);

  // Persist checkout form details continuously until payment/order succeeds
  useEffect(() => {
    if (!draftHydrated || typeof window === "undefined") return;
    try {
      const payload = JSON.stringify({
        selectedAddressId,
        showNewAddressForm,
        saveToBook,
        newAddress,
        useSameBilling,
        selectedBillingAddressId,
        billingAddress,
        paymentMethod,
      });
      sessionStorage.setItem(draftStorageKey, payload);
      localStorage.setItem(draftStorageKey, payload);
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftHydrated,
    draftStorageKey,
    selectedAddressId,
    showNewAddressForm,
    saveToBook,
    newAddress,
    useSameBilling,
    selectedBillingAddressId,
    billingAddress,
    paymentMethod,
  ]);

  const dispatchCartEvent = useCallback((newCount: number) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cart:updated", {
          detail: { count: newCount, skipRefresh: true },
        })
      );
    }
  }, []);

  const postJsonWithTimeout = async <T = Record<string, any>>(
    url: string,
    payload: Record<string, unknown>,
    timeoutMs = 25000
  ): Promise<{ ok: boolean; status: number; data: T }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, data };
    } finally {
      clearTimeout(timer);
    }
  };

  const handleReconcilePendingOrder = useCallback(
    async (orderIdToCheck: string, silentIfPending = false) => {
      if (!orderIdToCheck) return;
      setIsReconciling(true);
      try {
        const res = await postJsonWithTimeout<{
          success?: boolean;
          error?: string;
          paymentStatus?: string;
          note?: string;
        }>("/api/payments/reconcile", { orderId: orderIdToCheck });

        if (!res.ok) {
          if (!silentIfPending) {
            setErrorMessage(res.data?.error || "Could not reconcile payment status yet.");
          }
          return;
        }

        const pStatus = res.data?.paymentStatus;
        if (pStatus === "captured" || pStatus === "paid") {
          sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          setPendingOrderId(null);
          dispatchCartEvent(0);
          router.push(`/account/orders/${orderIdToCheck}?confirmed=true`);
          return;
        }

        if (pStatus === "authorized") {
          setStatusNotice(
            "Payment is authorized with your bank and awaiting final capture confirmation. Your order will confirm automatically."
          );
          return;
        }

        if (pStatus === "cancelled" || pStatus === "failed") {
          sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          setPendingOrderId(null);
          if (!silentIfPending) {
            setErrorMessage(
              res.data?.note || "Previous payment attempt did not complete. Your bag items are safe to retry."
            );
          }
          return;
        }

        if (!silentIfPending) {
          setStatusNotice(
            res.data?.note || "Payment confirmation is still pending at Razorpay."
          );
        }
      } catch {
        if (!silentIfPending) {
          setErrorMessage("Network timeout while checking payment status. Please try again.");
        }
      } finally {
        setIsReconciling(false);
      }
    },
    [dispatchCartEvent, router]
  );

  // Reconcile any interrupted session after page refresh
  useEffect(() => {
    try {
      const savedPendingId = sessionStorage.getItem(PENDING_ORDER_STORAGE_KEY);
      if (savedPendingId) {
        setPendingOrderId(savedPendingId);
        handleReconcilePendingOrder(savedPendingId, true);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [handleReconcilePendingOrder]);

  const getResolvedShippingAddress = (): AddressSnapshot | null => {
    if (selectedAddressId && selectedAddressId !== "new") {
      const saved = savedAddresses.find((a) => a.id === selectedAddressId);
      if (saved) {
        return {
          full_name: saved.full_name,
          phone: saved.phone,
          address_line1: saved.address_line1,
          address_line2: saved.address_line2,
          city: saved.city,
          state: saved.state,
          postal_code: saved.postal_code,
          country: saved.country || "India",
        };
      }
    }

    if (
      !newAddress.full_name.trim() ||
      !newAddress.phone.trim() ||
      !newAddress.address_line1.trim() ||
      !newAddress.city.trim() ||
      !newAddress.state.trim() ||
      !newAddress.postal_code.trim()
    ) {
      return null;
    }

    return {
      full_name: newAddress.full_name.trim(),
      phone: newAddress.phone.trim(),
      address_line1: newAddress.address_line1.trim(),
      address_line2: newAddress.address_line2?.trim() || null,
      city: newAddress.city.trim(),
      state: newAddress.state.trim(),
      postal_code: newAddress.postal_code.trim(),
      country: newAddress.country?.trim() || "India",
    };
  };

  const handlePlaceOrder = async () => {
    if (paymentLockRef.current || isPending || isPaymentBusy || isReconciling) {
      return;
    }

    setErrorMessage(null);
    setStatusNotice(null);
    setShippingPhoneError(null);
    setBillingPhoneError(null);
    const shipping = getResolvedShippingAddress();

    if (!shipping) {
      if (selectedAddressId === "new" && !newAddress.phone.trim()) {
        setShippingPhoneError("Please enter your phone number.");
      }
      setErrorMessage("Please select or enter a complete delivery address.");
      return;
    }

    const shippingPhoneCheck = validateAndNormalizePhone(
      shipping.phone,
      resolveCountryIso(shipping.country)
    );
    if (!shippingPhoneCheck.valid || !shippingPhoneCheck.e164) {
      const msg =
        shippingPhoneCheck.error ||
        "Please enter a valid 10-digit Indian mobile number.";
      if (selectedAddressId === "new") {
        setShippingPhoneError(msg);
        setErrorMessage(msg);
        shippingPhoneRef.current?.focus();
      } else {
        setErrorMessage(
          `Saved address phone number is invalid (${msg}). Please add a new address with a valid mobile number.`
        );
      }
      return;
    }

    const validatedShipping: AddressSnapshot = {
      ...shipping,
      phone: shippingPhoneCheck.e164,
    };

    let validatedBilling: AddressSnapshot = validatedShipping;
    if (!useSameBilling) {
      const trimmedBilling: AddressSnapshot = {
        full_name: billingAddress.full_name.trim(),
        phone: billingAddress.phone.trim(),
        address_line1: billingAddress.address_line1.trim(),
        address_line2: billingAddress.address_line2?.trim() || null,
        city: billingAddress.city.trim(),
        state: billingAddress.state.trim(),
        postal_code: billingAddress.postal_code.trim(),
        country: billingAddress.country?.trim() || "India",
      };

      if (
        !trimmedBilling.full_name ||
        !trimmedBilling.phone ||
        !trimmedBilling.address_line1 ||
        !trimmedBilling.city ||
        !trimmedBilling.state ||
        !trimmedBilling.postal_code
      ) {
        if (!trimmedBilling.phone) {
          setBillingPhoneError("Please enter billing phone number.");
        }
        setErrorMessage("Please complete all billing address fields.");
        return;
      }

      const billingPhoneCheck = validateAndNormalizePhone(
        trimmedBilling.phone,
        resolveCountryIso(trimmedBilling.country)
      );
      if (!billingPhoneCheck.valid || !billingPhoneCheck.e164) {
        const msg =
          billingPhoneCheck.error ||
          "Please enter a valid 10-digit billing mobile number.";
        setBillingPhoneError(msg);
        setErrorMessage(msg);
        billingPhoneRef.current?.focus();
        return;
      }

      validatedBilling = {
        ...trimmedBilling,
        phone: billingPhoneCheck.e164,
      };
    }

    // Save inline address to address book in the background if selected
    if (selectedAddressId === "new" && saveToBook) {
      const formData = new FormData();
      formData.set("fullName", validatedShipping.full_name);
      formData.set("phone", validatedShipping.phone);
      formData.set("addressLine1", validatedShipping.address_line1);
      if (validatedShipping.address_line2) formData.set("addressLine2", validatedShipping.address_line2);
      formData.set("city", validatedShipping.city);
      formData.set("state", validatedShipping.state);
      formData.set("postalCode", validatedShipping.postal_code);
      formData.set("country", validatedShipping.country);
      formData.set("type", "shipping");
      formData.set("isDefault", savedAddresses.length === 0 ? "true" : "false");
      addAddressAction(null, formData).catch(() => {});
    }

    const appliedCouponCode = appliedCoupon?.code || null;

    // Hardened Razorpay Online Payment Flow
    paymentLockRef.current = true;
    setIsPaymentBusy(true);

    try {
      const createRes = await postJsonWithTimeout<{
        success?: boolean;
        error?: string;
        invoice_id?: string;
        order_id?: string;
        short_url?: string | null;
        orderId?: string;
        razorpayOrderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        isTestMode?: boolean;
        prefill?: { name?: string; email?: string; contact?: string };
      }>("/api/payments/create-order", {
        shippingAddress: validatedShipping,
        billingAddress: validatedBilling,
        useSameBilling,
        couponCode: appliedCouponCode,
        idempotencyKey: getCheckoutIdempotencyKey(),
      });

      if (!createRes.ok || !createRes.data?.success) {
        setErrorMessage(createRes.data?.error || "Failed to initialize Razorpay checkout session.");
        paymentLockRef.current = false;
        setIsPaymentBusy(false);
        return;
      }

      const { orderId, amount, currency, keyId, prefill, isTestMode } = createRes.data;
      const razorpayOrderId = createRes.data.order_id || createRes.data.razorpayOrderId;

      if (!orderId || !razorpayOrderId || !keyId) {
        setErrorMessage("Received an incomplete payment session from server. Please retry.");
        paymentLockRef.current = false;
        setIsPaymentBusy(false);
        return;
      }

      try {
        sessionStorage.setItem(PENDING_ORDER_STORAGE_KEY, orderId);
      } catch {
        // Ignore storage error
      }
      setPendingOrderId(orderId);

      // Development-only sandbox mode when Razorpay keys/Checkout.js are unconfigured locally
      const scriptLoaded = await ensureRazorpayScriptLoaded();
      if (isTestMode && !scriptLoaded) {
        const verifyRes = await postJsonWithTimeout<{
          success?: boolean;
          error?: string;
          orderId?: string;
          requiresCapture?: boolean;
        }>("/api/payments/verify", {
          orderId,
          razorpayOrderId,
          confirmDevSandbox: true,
        });

        if (!verifyRes.ok || !verifyRes.data?.success) {
          setErrorMessage(verifyRes.data?.error || "Sandbox verification failed.");
        } else if (verifyRes.data.requiresCapture) {
          setStatusNotice("Payment is authorized and awaiting capture before confirmation.");
        } else {
          clearPersistedCheckoutDraft();
          sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          setPendingOrderId(null);
          dispatchCartEvent(0);
          router.push(`/account/orders/${verifyRes.data.orderId}?confirmed=true`);
        }
        paymentLockRef.current = false;
        setIsPaymentBusy(false);
        return;
      }

      if (!scriptLoaded || typeof window.Razorpay === "undefined") {
        setErrorMessage(
          "Unable to load Razorpay Checkout script. Please check your internet connection and retry."
        );
        paymentLockRef.current = false;
        setIsPaymentBusy(false);
        return;
      }

      // Pass strictly server-generated order_id, amount, currency, and public key_id
      const options = {
        key: keyId,
        amount,
        currency,
        name: "Kanhaiya Collection",
        description: `Order Payment for ${cart.item_count} item(s)`,
        order_id: razorpayOrderId,
        prefill: {
          name: prefill?.name || "",
          email: prefill?.email || userEmail,
          contact: prefill?.contact || "",
        },
        theme: {
          color: "#2C1810",
        },
        modal: {
          ondismiss: () => {
            paymentLockRef.current = false;
            setIsPaymentBusy(false);
            setErrorMessage(
              "Payment window was closed before confirmation. Your bag items remain safe — you can retry or verify payment status below."
            );
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          // Treat checkout handler strictly as a trigger to verify on the server
          setIsPaymentBusy(true);
          setErrorMessage(null);
          try {
            const verifyRes = await postJsonWithTimeout<{
              success?: boolean;
              error?: string;
              orderId?: string;
              requiresCapture?: boolean;
            }>("/api/payments/verify", {
              orderId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });

            if (!verifyRes.ok || !verifyRes.data?.success) {
              setErrorMessage(
                verifyRes.data?.error ||
                  "Payment verification failed. Use Check Payment Status if money was debited."
              );
            } else if (verifyRes.data.requiresCapture) {
              setStatusNotice(
                "Payment authorized! Awaiting final capture confirmation before order dispatch."
              );
            } else {
              clearPersistedCheckoutDraft();
              try {
                sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
              } catch {
                // Ignore
              }
              setPendingOrderId(null);
              dispatchCartEvent(0);
              router.push(`/account/orders/${verifyRes.data.orderId || orderId}?confirmed=true`);
            }
          } catch {
            setErrorMessage(
              "Network interruption while verifying payment. Click 'Check Payment Status' to confirm safely."
            );
          } finally {
            paymentLockRef.current = false;
            setIsPaymentBusy(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (failedRes: any) => {
        paymentLockRef.current = false;
        setIsPaymentBusy(false);
        const failureDesc =
          failedRes?.error?.description ||
          failedRes?.error?.reason ||
          "Payment failed at gateway. Your bag items remain intact. Please try again.";
        setErrorMessage(failureDesc);

        if (orderId && razorpayOrderId) {
          void recordFailedRazorpayPaymentAction({
            orderId,
            razorpayOrderId,
            razorpayPaymentId: failedRes?.error?.metadata?.payment_id,
            errorCode: failedRes?.error?.code,
            errorDescription: failureDesc,
          });
        }
      });
      rzp.open();
    } catch {
      paymentLockRef.current = false;
      setIsPaymentBusy(false);
      setErrorMessage(
        "Slow or interrupted network while initiating payment. Please check your connection and try again."
      );
    }
  };

  const applyCouponByCode = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code || couponBusy) return;
    setCouponBusy(true);
    setCouponFeedback(null);
    try {
      const res = await applyCouponAction(code);
      if (res?.error) {
        setCouponFeedback(res.error);
      } else if (res?.success && res.coupon) {
        setAppliedCoupon({
          ...res.coupon,
          description: res.coupon.description ?? null,
        });
        setCouponInput("");
        setCouponFeedback(null);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("cart:updated", { detail: { count: cart.item_count } })
          );
        }
        startTransition(() => {
          router.refresh();
        });
      }
    } catch {
      setCouponFeedback("Unable to apply coupon right now.");
    } finally {
      setCouponBusy(false);
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await applyCouponByCode(couponInput);
  };

  const handleRemoveCoupon = async () => {
    if (couponBusy) return;
    setCouponBusy(true);
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponFeedback(null);

    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("kc_coupon");
        localStorage.removeItem("applied_coupon_code");
        const url = new URL(window.location.href);
        if (url.searchParams.has("coupon") || url.searchParams.has("couponCode")) {
          url.searchParams.delete("coupon");
          url.searchParams.delete("couponCode");
          window.history.replaceState({}, "", url.pathname + url.search + url.hash);
        }
      } catch {
        // Ignore URL/storage cleanup errors
      }
    }

    try {
      await removeCouponAction();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cart:updated", { detail: { count: cart.item_count } })
        );
      }
      startTransition(() => {
        router.refresh();
      });
    } finally {
      setCouponBusy(false);
    }
  };

  const availableOffers = cart.eligible_coupons || [];

  const runtimeCoupons: OffersConfig["coupons"] = availableOffers.map((c) => ({
    code: c.code,
    minCart: c.minCart,
    percent: c.percent,
    discountType: c.discountType || "percentage",
    fixedAmount: c.fixedAmount,
    maxDiscount: c.maxDiscount,
    active: true,
    description: c.description,
    isCampaignCode: c.isCampaignCode,
  }));

  const activePricing = computeOrderTotals({
    subtotal: cart.subtotal,
    couponCode: appliedCoupon?.code || null,
    bundleDiscount: cart.bundle_discount || 0,
    paymentMethod,
    hasItems: cart.items.length > 0,
    config: {
      currency: "INR",
      coupons: runtimeCoupons,
      bundles: [],
      standardShippingFee: cart.shipping_fee ?? 99,
      codFee: cart.configured_cod_fee ?? 49,
      stacking: {
        maxCouponsPerOrder: 1,
        allowFreeDeliveryWithCoupon: true,
        allowPrepaidGiftWithCoupon: true,
        allowPrepaidDiscountWithCoupon: true,
      },
      prepaid: {
        enabled: false,
        extraPercent: 0,
        maxDiscount: 0,
        freeGiftName: "",
        freeGiftMinimumSubtotal: 0,
        headline: "",
      },
      freeDeliveryEnabled: cart.free_delivery_enabled,
      freeDeliveryThreshold: cart.free_shipping_threshold,
    },
  });

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 sm:py-12 sm:px-6 lg:px-8">
      {/* Breadcrumb Header */}
      <div className="flex items-center justify-between pb-6 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link href="/cart" className="hover:text-primary transition-colors flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" />
              <span>{t("checkout.backToBag")}</span>
            </Link>
            <span>/</span>
            <span className="font-semibold text-foreground">{t("checkout.checkoutHeading")}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {t("checkout.checkoutHeading")}
          </h1>
        </div>
      </div>

      {/* Global Error / Reconciliation Banner */}
      {errorMessage && (
        <div className="mt-6 p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{t("checkout.checkoutAlert")}</p>
              <p className="text-xs mt-0.5 opacity-90">{errorMessage}</p>
            </div>
          </div>
          {pendingOrderId && (
            <button
              type="button"
              disabled={isReconciling}
              onClick={() => handleReconcilePendingOrder(pendingOrderId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background border border-destructive/30 text-foreground text-xs font-semibold hover:bg-muted transition-colors shrink-0 self-start sm:self-center"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isReconciling ? "animate-spin" : ""}`} />
              <span>{isReconciling ? "Checking..." : "Check Payment Status"}</span>
            </button>
          )}
        </div>
      )}

      {/* Checkout Alert & Status Popup Modal (Portaled to body to bypass PageTransition transform on mobile scroll) */}
      {typeof document !== "undefined" &&
        (errorMessage || statusNotice) &&
        !alertPopupDismissed &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] h-dvh w-screen overflow-y-auto bg-card sm:bg-black/60 sm:backdrop-blur-xs flex items-center justify-center p-6 sm:p-4 animate-in fade-in duration-150"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="checkout-alert-popup-title"
            onClick={() => setAlertPopupDismissed(true)}
          >
            <div
              className="relative w-full max-w-md sm:rounded-2xl sm:border sm:border-border bg-card sm:p-6 sm:shadow-2xl space-y-5 animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setAlertPopupDismissed(true)}
                aria-label="Close checkout alert"
                className="fixed sm:absolute top-4 right-4 flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-muted/70 sm:bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>

              <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-4 sm:gap-3.5 sm:pr-6">
                <div
                  className={`flex h-14 w-14 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-2xl sm:rounded-xl ${
                    errorMessage
                      ? "bg-destructive/15 text-destructive"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {errorMessage ? (
                    <AlertCircle className="h-7 w-7 sm:h-5 sm:w-5" />
                  ) : (
                    <CheckCircle2 className="h-7 w-7 sm:h-5 sm:w-5" />
                  )}
                </div>

                <div className="space-y-2 sm:space-y-1 min-w-0">
                  <h3
                    id="checkout-alert-popup-title"
                    className="text-lg sm:text-base font-bold text-foreground"
                  >
                    {errorMessage ? t("checkout.checkoutAlert") : "Payment Status Update"}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {errorMessage || statusNotice}
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-border/70">
                {pendingOrderId && (
                  <button
                    type="button"
                    disabled={isReconciling}
                    onClick={() => handleReconcilePendingOrder(pendingOrderId)}
                    className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-3 sm:py-2 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isReconciling ? "animate-spin" : ""}`} />
                    <span>{isReconciling ? "Checking..." : "Check Payment Status"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setAlertPopupDismissed(true)}
                  className="w-full sm:w-auto px-5 py-3 sm:py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold transition-colors cursor-pointer"
                >
                  Okay, Got It
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {statusNotice && (
        <div className="mt-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Payment Status Update</p>
              <p className="text-xs mt-0.5 opacity-90">{statusNotice}</p>
            </div>
          </div>
          {pendingOrderId && (
            <button
              type="button"
              disabled={isReconciling}
              onClick={() => handleReconcilePendingOrder(pendingOrderId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background border border-amber-500/30 text-foreground text-xs font-semibold hover:bg-muted transition-colors shrink-0 self-start sm:self-center"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isReconciling ? "animate-spin" : ""}`} />
              <span>{isReconciling ? "Checking..." : "Refresh Status"}</span>
            </button>
          )}
        </div>
      )}

      {/* Main Checkout Grid */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Column: Delivery Address & Payment Method */}
        <div className="lg:col-span-7 space-y-8">
          {/* STEP 1: Delivery Address */}
          <div className="p-6 rounded-3xl bg-card border border-border shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-black">
                  1
                </span>
                <span>{t("checkout.shippingAddress")}</span>
              </h2>

              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAddressId("new");
                    setShowNewAddressForm(true);
                  }}
                  className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t("checkout.newAddress")}</span>
                </button>
              )}
            </div>

            {/* Saved Addresses Selector */}
            {savedAddresses.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-muted-foreground">{t("checkout.selectDeliveryAddress")}</p>
                <div className="grid grid-cols-1 gap-3">
                  {savedAddresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id;

                    return (
                      <div
                        key={addr.id}
                        onClick={() => {
                          setSelectedAddressId(addr.id);
                          setShowNewAddressForm(false);
                        }}
                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                            : "border-border hover:border-border/80 bg-background"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div
                              className={`mt-1 h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected ? "border-primary bg-primary" : "border-muted-foreground"
                              }`}
                            >
                              {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-foreground">
                                  {addr.full_name}
                                </span>
                                {addr.is_default && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                    DEFAULT
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                {addr.address_line1}
                                {addr.address_line2 ? `, ${addr.address_line2}` : ""},{" "}
                                {addr.city}, {addr.state} - {addr.postal_code}
                              </p>
                              <p className="text-xs font-medium text-foreground mt-1">
                                Phone: {addr.phone}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Inline New Address Form */}
            {(showNewAddressForm || selectedAddressId === "new") && (
              <div className="p-5 rounded-2xl bg-muted/40 border border-border/70 space-y-4">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" />
                  <span>Enter Delivery Address</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rahul Sharma"
                      value={newAddress.full_name}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, full_name: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Phone Number *</label>
                    <input
                      ref={shippingPhoneRef}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      aria-invalid={Boolean(shippingPhoneError)}
                      placeholder="10-digit mobile number"
                      value={newAddress.phone}
                      onChange={(e) => {
                        const value = e.target.value;
                        setNewAddress({ ...newAddress, phone: value });
                        if (shippingPhoneError) {
                          const check = validateAndNormalizePhone(
                            value,
                            resolveCountryIso(newAddress.country)
                          );
                          setShippingPhoneError(check.valid ? null : check.error || "Invalid phone number.");
                        }
                      }}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (!val) {
                          setShippingPhoneError("Please enter your phone number.");
                          return;
                        }
                        const check = validateAndNormalizePhone(
                          val,
                          resolveCountryIso(newAddress.country)
                        );
                        setShippingPhoneError(check.valid ? null : check.error || "Invalid phone number.");
                      }}
                      className={`w-full h-10 px-3 text-xs rounded-xl border bg-background text-foreground focus:outline-none focus:ring-1 ${
                        shippingPhoneError
                          ? "border-destructive focus:ring-destructive"
                          : "border-input focus:ring-primary"
                      }`}
                    />
                    {shippingPhoneError && (
                      <p className="text-[11px] font-medium text-destructive">{shippingPhoneError}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-foreground">Flat, House no., Building, Street *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 402 Royal Palms, MG Road"
                      value={newAddress.address_line1}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, address_line1: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-foreground">Area, Landmark (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Near City Center Mall"
                      value={newAddress.address_line2 || ""}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, address_line2: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">City *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mumbai"
                      value={newAddress.city}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, city: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">State *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Maharashtra"
                      value={newAddress.state}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, state: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">PIN Code *</label>
                    <input
                      type="text"
                      required
                      placeholder="6-digit PIN code"
                      value={newAddress.postal_code}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, postal_code: e.target.value })
                      }
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Country</label>
                    <input
                      type="text"
                      disabled
                      value="India"
                      className="w-full h-10 px-3 text-xs rounded-xl border border-input bg-muted/60 text-muted-foreground"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveToBook}
                      onChange={(e) => setSaveToBook(e.target.checked)}
                      className="h-4 w-4 rounded-sm border-input text-primary focus:ring-primary accent-primary"
                    />
                    <span>Save this address to my address book for future orders</span>
                  </label>
                </div>
              </div>
            )}

            {/* Optional Billing Address Toggle */}
            <div className="pt-4 border-t border-border/60">
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useSameBilling}
                  onChange={(e) => setUseSameBilling(e.target.checked)}
                  className="h-4 w-4 rounded-sm border-input text-primary focus:ring-primary accent-primary"
                />
                <span>Billing address is the same as shipping address</span>
              </label>

              {!useSameBilling && (
                <div className="mt-4 p-4 rounded-2xl bg-muted/30 border border-border/70 space-y-3">
                  <h4 className="text-xs font-bold text-foreground">Billing Address</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Full Name"
                      value={billingAddress.full_name}
                      onChange={(e) =>
                        setBillingAddress({ ...billingAddress, full_name: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs rounded-lg border border-input bg-background"
                    />
                    <div className="space-y-1">
                      <input
                        ref={billingPhoneRef}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        aria-invalid={Boolean(billingPhoneError)}
                        placeholder="Phone Number"
                        value={billingAddress.phone}
                        onChange={(e) => {
                          const value = e.target.value;
                          setBillingAddress({ ...billingAddress, phone: value });
                          if (billingPhoneError) {
                            const check = validateAndNormalizePhone(
                              value,
                              resolveCountryIso(billingAddress.country)
                            );
                            setBillingPhoneError(check.valid ? null : check.error || "Invalid phone number.");
                          }
                        }}
                        onBlur={(e) => {
                          const val = e.target.value.trim();
                          if (!val) return;
                          const check = validateAndNormalizePhone(
                            val,
                            resolveCountryIso(billingAddress.country)
                          );
                          setBillingPhoneError(check.valid ? null : check.error || "Invalid phone number.");
                        }}
                        className={`w-full h-9 px-3 text-xs rounded-lg border bg-background focus:outline-none focus:ring-1 ${
                          billingPhoneError
                            ? "border-destructive focus:ring-destructive"
                            : "border-input focus:ring-primary"
                        }`}
                      />
                      {billingPhoneError && (
                        <p className="text-[11px] font-medium text-destructive">{billingPhoneError}</p>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Address Line 1"
                      value={billingAddress.address_line1}
                      onChange={(e) =>
                        setBillingAddress({ ...billingAddress, address_line1: e.target.value })
                      }
                      className="sm:col-span-2 w-full h-9 px-3 text-xs rounded-lg border border-input bg-background"
                    />
                    <input
                      type="text"
                      placeholder="City"
                      value={billingAddress.city}
                      onChange={(e) =>
                        setBillingAddress({ ...billingAddress, city: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs rounded-lg border border-input bg-background"
                    />
                    <input
                      type="text"
                      placeholder="State"
                      value={billingAddress.state}
                      onChange={(e) =>
                        setBillingAddress({ ...billingAddress, state: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs rounded-lg border border-input bg-background"
                    />
                    <input
                      type="text"
                      placeholder="PIN Code"
                      value={billingAddress.postal_code}
                      onChange={(e) =>
                        setBillingAddress({ ...billingAddress, postal_code: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs rounded-lg border border-input bg-background"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* STEP 2: Payment Method */}
          <div className="p-6 rounded-3xl bg-card border border-border shadow-xs space-y-6">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2.5 border-b border-border pb-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-black">
                2
              </span>
              <span>Payment Method</span>
            </h2>

            <div className="p-4 rounded-2xl border border-primary bg-primary/5 ring-1 ring-primary shadow-xs">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="mt-1 h-4 w-4 rounded-full border border-primary bg-primary flex items-center justify-center shrink-0">
                    <div className="h-1.5 w-1.5 rounded-full bg-white" />
                  </div>
                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="font-bold text-sm text-foreground">
                        Online Payment (UPI, Cards &amp; Netbanking)
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                        Instant Confirmation
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Pay securely using UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, Netbanking, or Wallets.
                    </p>
                  </div>
                </div>
                <CreditCard className="h-5 w-5 text-primary shrink-0" />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary & Place Order CTA */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="p-6 rounded-3xl bg-card border border-border shadow-md space-y-5">
            <h2 className="text-lg font-bold tracking-tight text-foreground border-b border-border pb-3">
              Order Summary ({cart.item_count} items)
            </h2>

            {/* Items list preview */}
            <div className="max-h-64 overflow-y-auto space-y-3 pr-1 divide-y divide-border/40">
              {cart.items.map((item) => (
                <div key={item.id} className="pt-3 first:pt-0 flex items-center gap-3">
                  <div className="relative h-14 w-12 shrink-0 rounded-lg overflow-hidden bg-muted border border-border/50">
                    {item.product.primary_image ? (
                      <Image
                        src={item.product.primary_image}
                        alt={item.product.name}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-[9px] text-muted-foreground">
                        IMG
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{item.product.name}</p>
                    {item.variant && (
                      <p className="text-[11px] text-muted-foreground">{item.variant.variant_name}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Qty: {item.quantity} × ₹{item.unit_price.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="text-right text-xs font-bold text-foreground">
                    ₹{item.subtotal.toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>

            {/* Calculations Breakdown */}
            <div className="pt-4 border-t border-border space-y-2.5 text-xs sm:text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Items Subtotal</span>
                <span className="font-semibold text-foreground">
                  ₹{cart.subtotal.toLocaleString("en-IN")}
                </span>
              </div>

              {activePricing.bundleDiscount > 0 && (
                <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
                  <span className="font-medium">Bundle Kit Savings</span>
                  <span className="font-semibold">
                    -₹{activePricing.bundleDiscount.toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              {activePricing.couponDiscount > 0 ? (
                <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Tag className="h-3.5 w-3.5" />
                    <span>Coupon Discount</span>
                    {activePricing.appliedCoupon && (
                      <span className="inline-flex items-center text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-sm bg-emerald-500/10 border border-emerald-500/20">
                        <span>{activePricing.appliedCoupon.code}</span>
                        <button
                          type="button"
                          disabled={couponBusy}
                          onClick={() => void handleRemoveCoupon()}
                          aria-label="Remove coupon"
                          title="Remove coupon"
                          className="ml-1.5 inline-flex items-center justify-center rounded-full p-0.5 text-emerald-700 hover:bg-[#9E2A47]/15 hover:text-[#9E2A47] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                  </span>
                  <span className="font-semibold">
                    -₹{activePricing.couponDiscount.toLocaleString("en-IN")}
                  </span>
                </div>
              ) : (
                <form onSubmit={(e) => void handleApplyCoupon(e)} className="pt-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Have a coupon code?"
                      aria-label="Coupon code"
                      className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-xs font-medium uppercase placeholder:normal-case focus:border-[#D49B38] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={couponBusy || !couponInput.trim()}
                      className="h-9 px-3.5 rounded-lg border border-[#D49B38] bg-[#FAF4E8] text-[#2C1810] text-xs font-semibold hover:bg-[#F3E5CC] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {couponBusy ? "..." : "Apply"}
                    </button>
                  </div>
                  {couponFeedback && (
                    <p className="text-[11px] font-medium text-[#9E2A47]">{couponFeedback}</p>
                  )}

                  <div className="pt-2 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/70">
                      Available Offers
                    </p>
                    {availableOffers.length > 0 ? (
                      <div className="space-y-1.5">
                        {availableOffers.map((offer) => {
                          const isApplied =
                            activePricing.appliedCoupon?.code?.toUpperCase() ===
                            offer.code.toUpperCase();
                          return (
                            <div
                              key={offer.code}
                              className="bg-[#FAF4E8] border border-[#D49B38]/60 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#2C1810] tracking-wider uppercase truncate">
                                  {offer.code}
                                </p>
                                <p className="text-[11px] text-[#2C1810]/70 truncate">
                                  {offer.description}
                                </p>
                              </div>
                              {isApplied ? (
                                <span className="text-xs font-semibold text-emerald-700 shrink-0">
                                  Applied ✓
                                </span>
                              ) : offer.eligible ? (
                                <button
                                  type="button"
                                  disabled={couponBusy}
                                  onClick={() => void applyCouponByCode(offer.code)}
                                  className="text-xs font-semibold text-[#9E2A47] hover:underline shrink-0 cursor-pointer disabled:opacity-50"
                                >
                                  Apply
                                </button>
                              ) : (
                                <span className="text-[10px] font-medium text-[#2C1810]/55 shrink-0">
                                  Add ₹{offer.amountNeeded.toLocaleString("en-IN")} more
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#2C1810]/60 py-1">
                        No promo codes available right now.
                      </p>
                    )}
                  </div>
                </form>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span>Shipping Fee</span>
                  {activePricing.shippingFee === 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-emerald-500/10 text-emerald-600">
                      FREE
                    </span>
                  )}
                </span>
                <span className="font-semibold text-foreground">
                  {activePricing.shippingFee === 0 ? "₹0" : `₹${activePricing.shippingFee}`}
                </span>
              </div>

              <div className="pt-3 border-t border-border flex justify-between items-baseline">
                <span className="text-base font-bold text-foreground">Total Payable</span>
                <span className="text-2xl font-black text-primary tracking-tight">
                  ₹{activePricing.total.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Place Order Button */}
            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={isPending || isPaymentBusy || isReconciling || cart.has_out_of_stock || cart.has_stock_exceeded}
              className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-md hover:bg-primary/90 transition-all hover:scale-[1.01] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending || isPaymentBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isPaymentBusy ? "Completing Secure Payment..." : "Processing Order..."}</span>
                </>
              ) : (
                <>
                  <span>Proceed to Pay ₹{activePricing.total.toLocaleString("en-IN")}</span>
                  <Lock className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
