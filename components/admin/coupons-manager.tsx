"use client";

import React, { useState } from "react";
import { Plus, Ticket, Trash2, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import {
  createCouponAction,
  toggleCouponActiveAction,
  deleteCouponAction,
  type AdminCouponRow,
} from "@/app/(admin)/admin/coupons/actions";

interface CouponsManagerProps {
  initialCoupons: AdminCouponRow[];
  loadError?: string | null;
}

export function CouponsManager({
  initialCoupons,
  loadError = null,
}: CouponsManagerProps) {
  const [coupons, setCoupons] = useState<AdminCouponRow[]>(initialCoupons);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [isCreating, setIsCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(loadError);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const normalizedCode = code.trim().toUpperCase();
    const numericVal = Number(discountValue);
    if (!normalizedCode) {
      setErrorMsg("Please enter a promo code.");
      return;
    }
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      setErrorMsg("Please enter a valid discount value.");
      return;
    }

    setIsCreating(true);
    try {
      const res = await createCouponAction({
        code: normalizedCode,
        description: description.trim() || undefined,
        discount_type: discountType,
        discount_value: numericVal,
        min_order_amount: Number(minOrderAmount || 0) || 0,
        max_discount:
          discountType === "percent" && maxDiscount.trim()
            ? Number(maxDiscount)
            : null,
        usage_limit: usageLimit.trim() ? Number(usageLimit) : null,
        expires_at: expiresAt.trim() || null,
        is_active: isActive,
      });

      if (res.error) {
        setErrorMsg(res.error);
        return;
      }

      if (res.coupon) {
        setCoupons((prev) => [res.coupon!, ...prev]);
        setCode("");
        setDescription("");
        setDiscountValue("");
        setMinOrderAmount("0");
        setMaxDiscount("");
        setUsageLimit("");
        setExpiresAt("");
        setIsActive(true);
        setSuccessMsg(`Promo code "${res.coupon.code}" created and synced to Checkout.`);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggle = async (coupon: AdminCouponRow) => {
    if (busyId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextState = !coupon.is_active;
    setBusyId(coupon.id);
    try {
      const res = await toggleCouponActiveAction(coupon.id, nextState);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? { ...c, is_active: nextState } : c))
      );
      setSuccessMsg(
        `Promo code "${coupon.code}" ${nextState ? "activated" : "paused"}.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon: AdminCouponRow) => {
    if (busyId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(coupon.id);
    try {
      const res = await deleteCouponAction(coupon.id);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
      setConfirmDeleteId(null);
      setSuccessMsg(`Promo code "${coupon.code}" removed.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 font-sans text-[#2C1810]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#2C1810]">
            Promo Codes &amp; Coupons
          </h1>
          <p className="text-xs sm:text-sm text-[#2C1810]/70 mt-1">
            Create, pause, or remove promo codes. Active codes appear immediately under Available Offers on Checkout.
          </p>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#9E2A47]/40 bg-[#9E2A47]/10 px-4 py-3 text-xs sm:text-sm font-medium text-[#9E2A47] flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Create Promo Code Card */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-[#FAF4E8] border border-[#D49B38]/60 p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-[#D49B38]/30 pb-3">
          <Ticket className="h-4 w-4 text-[#9E2A47]" />
          <h2 className="font-serif text-lg font-semibold text-[#2C1810]">
            Add New Promo Code
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Code *
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))}
              placeholder="e.g. KANHA10"
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm font-bold uppercase tracking-wider text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="space-y-1 sm:col-span-2 lg:col-span-3">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Description / Offer Label
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 10% off on Shringar Poshaks"
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Discount Type *
            </label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as "percent" | "fixed")}
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm font-medium text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            >
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Flat Amount (₹)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Discount Value *
            </label>
            <input
              type="number"
              required
              min={1}
              max={discountType === "percent" ? 100 : undefined}
              step="1"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder={discountType === "percent" ? "10" : "100"}
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Min Order Amount (₹)
            </label>
            <input
              type="number"
              min={0}
              step="1"
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              placeholder="0"
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Max Discount Cap (₹)
            </label>
            <input
              type="number"
              min={0}
              step="1"
              disabled={discountType === "fixed"}
              value={discountType === "fixed" ? "" : maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              placeholder={discountType === "fixed" ? "N/A for flat ₹" : "Optional"}
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm text-[#2C1810] disabled:bg-[#FAF4E8] disabled:opacity-60 focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Usage Limit
            </label>
            <input
              type="number"
              min={1}
              step="1"
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              placeholder="Unlimited"
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#2C1810]/75">
              Expiry Date
            </label>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#D49B38]/50 bg-white px-3 text-sm text-[#2C1810] focus:border-[#9E2A47] focus:outline-none"
            />
          </div>

          <div className="flex items-end pb-1.5">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#9E2A47] rounded"
              />
              <span className="text-sm font-medium text-[#2C1810]">
                Active Immediately
              </span>
            </label>
          </div>

          <div className="flex items-end justify-end">
            <button
              type="submit"
              disabled={isCreating}
              className="w-full sm:w-auto h-10 px-5 rounded-lg bg-[#2C1810] hover:bg-[#9E2A47] text-[#FAF4E8] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Create Promo Code</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Promo Codes Table */}
      <div className="rounded-2xl bg-[#FAF4E8] border border-[#D49B38]/60 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D49B38]/30 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-[#2C1810]">
            Saved Promo Codes ({coupons.length})
          </h2>
        </div>

        {coupons.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#2C1810]/65">
            No promo codes configured yet. Create one above to display it under Available Offers on Checkout.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-[#F3E5CC]/70 border-b border-[#D49B38]/30 text-[10px] font-bold uppercase tracking-wider text-[#2C1810]/75">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Discount &amp; Rules</th>
                  <th className="py-3 px-4">Usage</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 min-w-[140px] whitespace-nowrap text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D49B38]/25 bg-white/75">
                {coupons.map((coupon) => {
                  const isExpired =
                    Boolean(coupon.expires_at) &&
                    new Date(coupon.expires_at!).getTime() < Date.now();
                  const discountLabel =
                    coupon.discount_type === "fixed"
                      ? `₹${Number(coupon.discount_value).toLocaleString("en-IN")} OFF`
                      : `${Number(coupon.discount_value)}% OFF`;

                  return (
                    <tr key={coupon.id} className="hover:bg-[#FAF4E8]/70 transition-colors">
                      <td className="py-3.5 px-4 align-middle">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#FAF4E8] border border-[#D49B38]/60 font-bold text-xs tracking-wider text-[#2C1810]">
                          {coupon.code}
                        </span>
                        {coupon.description && (
                          <p className="text-[11px] text-[#2C1810]/70 mt-1 max-w-xs truncate">
                            {coupon.description}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <p className="font-bold text-[#9E2A47]">{discountLabel}</p>
                        <p className="text-[11px] text-[#2C1810]/65 mt-0.5">
                          Min ₹{Number(coupon.min_order_amount || 0).toLocaleString("en-IN")}
                          {coupon.max_discount
                            ? ` · Cap ₹${Number(coupon.max_discount).toLocaleString("en-IN")}`
                            : ""}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-middle font-mono text-xs">
                        {coupon.used_count ?? 0} /{" "}
                        {coupon.usage_limit !== null ? coupon.usage_limit : "∞"}
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        {!coupon.expires_at ? (
                          <span className="text-[#2C1810]/65">No Expiry</span>
                        ) : isExpired ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 font-semibold text-[11px]">
                            Expired
                          </span>
                        ) : (
                          <span className="text-[#2C1810]">
                            {new Date(coupon.expires_at).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <button
                          type="button"
                          disabled={busyId === coupon.id}
                          onClick={() => void handleToggle(coupon)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                            coupon.is_active
                              ? "bg-emerald-500/10 text-emerald-800 border-emerald-500/30 hover:bg-emerald-500/20"
                              : "bg-[#E6D8C0]/60 text-[#2C1810]/70 border-[#D49B38]/40 hover:bg-[#E6D8C0]"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              coupon.is_active ? "bg-emerald-600" : "bg-[#2C1810]/40"
                            }`}
                          />
                          <span>{coupon.is_active ? "Active" : "Paused"}</span>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 align-middle text-right min-w-[140px] whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {confirmDeleteId === coupon.id ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === coupon.id}
                                onClick={() => void handleDelete(coupon)}
                                className="px-2.5 py-1 rounded-md bg-[#9E2A47] text-white text-[11px] font-semibold hover:bg-[#82213A] cursor-pointer disabled:opacity-50"
                              >
                                {busyId === coupon.id ? "..." : "Confirm"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md border border-[#D49B38]/50 text-[11px] font-medium text-[#2C1810] hover:bg-[#FAF4E8] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === coupon.id}
                              onClick={() => setConfirmDeleteId(coupon.id)}
                              aria-label={`Delete ${coupon.code}`}
                              title="Remove promo code"
                              className="p-1.5 rounded-lg border border-[#D49B38]/40 bg-white hover:bg-rose-50 hover:border-rose-300 text-[#2C1810]/70 hover:text-[#9E2A47] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
