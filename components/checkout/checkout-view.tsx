"use client";

import { useState, useTransition, useEffect, useRef } from "react";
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
} from "lucide-react";
import type { CartSummary } from "@/lib/data/cart";
import type { AddressItem } from "@/components/account/address-manager";
import type { AddressSnapshot } from "@/lib/data/order-types";
import {
  placeCodOrderAction,
  createRazorpayOrderAction,
  recordFailedRazorpayPaymentAction,
} from "@/app/(public)/checkout/actions";
import { addAddressAction } from "@/app/(public)/account/actions";
import rawOffersConfig from "@/config/offers.json";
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
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shippingPhoneError, setShippingPhoneError] = useState<string | null>(null);
  const [billingPhoneError, setBillingPhoneError] = useState<string | null>(null);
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

  // Payment method: "cod" | "razorpay"
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "razorpay">("razorpay");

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
            if (draft.paymentMethod === "cod" || draft.paymentMethod === "razorpay") {
              setPaymentMethod(draft.paymentMethod);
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

  const dispatchCartEvent = (newCount: number) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cart:updated", {
          detail: { count: newCount, skipRefresh: true },
        })
      );
    }
  };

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

  const submitLockRef = useRef(false);

  const handlePlaceOrder = () => {
    if (submitLockRef.current || isProcessingPayment || isPending) return;
    setErrorMessage(null);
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

    if (paymentMethod === "cod") {
      submitLockRef.current = true;
      startTransition(async () => {
        try {
          const res = await placeCodOrderAction({
            shippingAddress: validatedShipping,
            billingAddress: validatedBilling,
            useSameBilling,
            idempotencyKey: getCheckoutIdempotencyKey(),
          });

          if (res?.error) {
            submitLockRef.current = false;
            setErrorMessage(res.error);
          } else if (res?.success) {
            clearPersistedCheckoutDraft();
            dispatchCartEvent(0);
            router.push("/my-account/orders");
          }
        } catch {
          submitLockRef.current = false;
          setErrorMessage("Unable to place your order right now. Please try again.");
        }
      });
      return;
    }

    // Razorpay Standard Checkout Payment Flow
    submitLockRef.current = true;
    setIsProcessingPayment(true);
    startTransition(async () => {
      const res = await createRazorpayOrderAction({
        shippingAddress: validatedShipping,
        billingAddress: validatedBilling,
        useSameBilling,
        idempotencyKey: getCheckoutIdempotencyKey(),
      });

      if (res?.error) {
        submitLockRef.current = false;
        setIsProcessingPayment(false);
        setErrorMessage(res.error);
        return;
      }

      const { orderId, razorpayOrderId, amount, currency, keyId, prefill } = res;
      const resolvedKeyId = keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;

      if (!resolvedKeyId || !razorpayOrderId) {
        submitLockRef.current = false;
        setIsProcessingPayment(false);
        setErrorMessage("Unable to initialize Razorpay payment session. Please try again.");
        return;
      }

      const scriptReady = await ensureRazorpayScriptLoaded();
      if (!scriptReady || typeof window.Razorpay === "undefined") {
        submitLockRef.current = false;
        setIsProcessingPayment(false);
        setErrorMessage(
          "Unable to load Razorpay Checkout. Please check your network connection or disable ad blockers and try again."
        );
        return;
      }

      const options = {
        key: resolvedKeyId,
        amount,
        currency,
        name: "Kanhaiya Collection",
        description: `Order Payment for ${cart.item_count} items`,
        order_id: razorpayOrderId,
        prefill: {
          name: prefill?.name || "",
          email: prefill?.email || userEmail,
          contact: prefill?.contact || "",
        },
        theme: {
          color: "#800020",
        },
        modal: {
          ondismiss: () => {
            submitLockRef.current = false;
            setIsProcessingPayment(false);
            setErrorMessage("Payment cancelled. Your bag items remain intact.");
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyResponse = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                order_id: orderId,
              }),
            });

            const verifyRes = (await verifyResponse.json().catch(() => ({}))) as {
              verified?: boolean;
              success?: boolean;
              orderId?: string;
              error?: string;
            };

            if (!verifyResponse.ok || !verifyRes?.verified || !verifyRes?.success) {
              submitLockRef.current = false;
              setIsProcessingPayment(false);
              setErrorMessage(
                verifyRes?.error ||
                  "We could not confirm your payment yet. Please contact support if the amount was debited."
              );
              return;
            }

            clearPersistedCheckoutDraft();
            dispatchCartEvent(0);
            router.push("/my-account/orders");
          } catch {
            submitLockRef.current = false;
            setIsProcessingPayment(false);
            setErrorMessage(
              "Unable to verify payment right now. Please check your order history before retrying."
            );
          }
        },
      };

      try {
        const rzp = new window.Razorpay(options);
        rzp.on("payment.failed", (failedRes: any) => {
          submitLockRef.current = false;
          setIsProcessingPayment(false);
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
      } catch (err: any) {
        submitLockRef.current = false;
        setIsProcessingPayment(false);
        setErrorMessage(err?.message || "Failed to open Razorpay payment gateway.");
      }
    });
  };

  const activePricing = computeOrderTotals({
    subtotal: cart.subtotal,
    couponCode: cart.applied_coupon?.code || null,
    bundleDiscount: cart.bundle_discount || 0,
    paymentMethod,
    hasItems: cart.items.length > 0,
    config: {
      ...(rawOffersConfig as OffersConfig),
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

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="mt-6 p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">{t("checkout.checkoutAlert")}</p>
            <p className="text-xs mt-0.5 opacity-90">{errorMessage}</p>
          </div>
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
              <span>Select Payment Method</span>
            </h2>

            <div className="space-y-3">
              {/* Razorpay Online Payment Option */}
              <div
                onClick={() => setPaymentMethod("razorpay")}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  paymentMethod === "razorpay"
                    ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                    : "border-border hover:border-border/80 bg-background"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-1 h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                        paymentMethod === "razorpay" ? "border-primary bg-primary" : "border-muted-foreground"
                      }`}
                    >
                      {paymentMethod === "razorpay" && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-bold text-sm text-foreground">
                          Online Payment (UPI, Cards &amp; Netbanking)
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Pay using UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, Netbanking, or Wallets.
                      </p>
                    </div>
                  </div>
                  <CreditCard className="h-5 w-5 text-primary shrink-0" />
                </div>
              </div>

              {/* Cash on Delivery (COD) Option */}
              <div
                onClick={() => setPaymentMethod("cod")}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  paymentMethod === "cod"
                    ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                    : "border-border hover:border-border/80 bg-background"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-1 h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                        paymentMethod === "cod" ? "border-primary bg-primary" : "border-muted-foreground"
                      }`}
                    >
                      {paymentMethod === "cod" && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-bold text-sm text-foreground">
                          Cash on Delivery (COD)
                        </span>
                        {Number((rawOffersConfig as OffersConfig).codFee || 0) > 0 && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                            +₹{Number((rawOffersConfig as OffersConfig).codFee)} COD Fee
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Pay in cash upon doorstep delivery. Order status remains pending until delivered.
                        {Number((rawOffersConfig as OffersConfig).codFee || 0) > 0
                          ? ` A nominal ₹${Number((rawOffersConfig as OffersConfig).codFee)} COD handling charge applies (waived on prepaid orders).`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <Banknote className="h-5 w-5 text-primary shrink-0" />
                </div>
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

              {activePricing.couponDiscount > 0 && (
                <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Tag className="h-3.5 w-3.5" />
                    <span>Coupon Discount</span>
                    {activePricing.appliedCoupon && (
                      <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-sm bg-emerald-500/10 border border-emerald-500/20">
                        {activePricing.appliedCoupon.code}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold">
                    -₹{activePricing.couponDiscount.toLocaleString("en-IN")}
                  </span>
                </div>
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

              {paymentMethod === "cod" && activePricing.codFee > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>COD Handling Fee</span>
                  <span className="font-semibold text-foreground">
                    ₹{activePricing.codFee.toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span>Taxes & Duties</span>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Inclusive (GST 18%)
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
              disabled={isPending || isProcessingPayment || cart.has_out_of_stock || cart.has_stock_exceeded}
              className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-md hover:bg-primary/90 transition-all hover:scale-[1.01] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending || isProcessingPayment ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing Order...</span>
                </>
              ) : paymentMethod === "cod" ? (
                <>
                  <span className="hidden min-[400px]:inline">Place Cash on Delivery Order</span>
                  <span className="min-[400px]:hidden">Place COD Order</span>
                  <ChevronRight className="h-4 w-4" />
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
