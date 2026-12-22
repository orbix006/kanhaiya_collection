"use client";

import React, { useState } from "react";
import { MapPin, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface PincodeResponse {
  pincode?: string;
  serviceable: boolean;
  location?: string | null;
  estimatedDaysMin?: number;
  estimatedDaysMax?: number;
  codAvailable?: boolean;
  message?: string;
  error?: string;
}

export function PincodeChecker() {
  const [pincode, setPincode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PincodeResponse | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleaned)) {
      setResult({
        serviceable: false,
        error: "Please enter a valid 6-digit Indian pincode.",
      });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/pincode?pincode=${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as PincodeResponse;
      setResult(data);
    } catch {
      setResult({
        serviceable: false,
        error: "Unable to check pincode right now. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E6D8C0] bg-[#FFFFFF] p-3.5 space-y-2.5 font-sans">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#2C1810]">
        <MapPin className="h-3.5 w-3.5 text-[#9E2A47]" aria-hidden="true" />
        <label htmlFor="pdp-pincode-input">Check Delivery Estimate</label>
      </div>

      <form onSubmit={handleCheck} className="flex gap-2">
        <input
          id="pdp-pincode-input"
          type="text"
          inputMode="numeric"
          maxLength={6}
          pattern="[0-9]{6}"
          placeholder="Enter 6-digit pincode"
          aria-label="Enter 6-digit delivery pincode"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="flex-1 h-10 px-3 rounded-xl border border-[#E6D8C0] bg-white text-xs sm:text-sm text-[#2C1810] placeholder:text-[#9E8B78] focus:outline-hidden focus:border-[#9E2A47]"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-10 px-4 rounded-xl bg-[#2C1810] hover:bg-[#2C1810] text-[#FFFFFF] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Check"}
        </button>
      </form>

      {result && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2 text-xs leading-relaxed ${
            result.serviceable ? "text-emerald-800" : "text-destructive"
          }`}
        >
          {result.serviceable ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div>
            <p className="font-medium">{result.error || result.message}</p>
            {result.serviceable && typeof result.codAvailable === "boolean" && (
              <p className="text-[11px] text-[#261A14]">
                {result.codAvailable
                  ? "Cash on Delivery available at this pincode."
                  : "Prepaid online delivery recommended for this zone."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
