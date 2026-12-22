"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Ruler, RotateCcw } from "lucide-react";
import sizeGuideData from "@/data/size-guide.json";

type LookupMode = "height" | "altar" | "current";

const ALTAR_PRESETS = [
  { label: 'Small Everyday Home Mandir (0 No. – 3 No.)', recommendedSize: "0", hint: '4" to 6" Poshak Diameter' },
  { label: 'Standard Temple Murti (4 No. – 5 No.)', recommendedSize: "4", hint: '8" to 10" Poshak Diameter' },
  { label: 'Medium Festive Idol (6 No. – 7 No.)', recommendedSize: "6", hint: '12" to 14" Poshak Diameter' },
  { label: 'Grand Shringar Vigraha (8 No. – 10 No.)', recommendedSize: "8", hint: '16" to 20" Poshak Diameter' },
];

export function SizeFinderWizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<LookupMode>("height");
  const [selectedSize, setSelectedSize] = useState<string>("4");

  const numberedRows = sizeGuideData.rows.filter((r) => /^\d+$/.test(r.size));
  const matchedRow =
    numberedRows.find((r) => r.size === selectedSize) || numberedRows[0];

  const handleChooseMode = (nextMode: LookupMode) => {
    setMode(nextMode);
    setStep(2);
  };

  const handlePickSize = (size: string) => {
    setSelectedSize(size);
    const matched = numberedRows.find((r) => r.size === size);
    if (matched && typeof window !== "undefined") {
      try {
        window.localStorage.setItem("kc_selected_poshak_size", matched.label);
      } catch {
        // Non-fatal
      }
    }
    setStep(3);
  };

  return (
    <div className="rounded-3xl border border-[#E6D8C0] bg-white p-6 sm:p-8 shadow-sm space-y-6">
      {/* Stepper Header */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E6D8C0]">
        {[1, 2, 3].map((n) => (
          <div key={n} className="flex items-center gap-2">
            <span
              className={`h-7 w-7 rounded-full text-xs font-bold flex items-center justify-center ${
                step >= n
                  ? "bg-[#2C1810] text-[#FAF4E8]"
                  : "bg-[#E6D8C0] text-[#261A14]"
              }`}
            >
              {n}
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-[#2C1810]">
              {n === 1 ? "Choose Method" : n === 2 ? "Pick Detail" : "Your Size"}
            </span>
          </div>
        ))}
      </div>

      {/* Step 1: Lookup Method */}
      {step === 1 && (
        <div className="space-y-4">
          <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#2C1810]">
            Step 1: How would you like to find Gopal Ji&apos;s size?
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => handleChooseMode("height")}
              className="p-4 rounded-2xl border border-[#E6D8C0] hover:border-[#9E2A47] bg-[#FFFFFF] text-left space-y-1 transition-colors cursor-pointer"
            >
              <span className="font-serif text-base font-semibold text-[#2C1810] block">
                By Height (Inches)
              </span>
              <span className="text-xs text-[#261A14]">
                Measure from base to top of head.
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleChooseMode("altar")}
              className="p-4 rounded-2xl border border-[#E6D8C0] hover:border-[#9E2A47] bg-[#FFFFFF] text-left space-y-1 transition-colors cursor-pointer"
            >
              <span className="font-serif text-base font-semibold text-[#2C1810] block">
                By Idol Age / Scale
              </span>
              <span className="text-xs text-[#261A14]">
                Pick small, standard, medium, or grand idol scale.
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleChooseMode("current")}
              className="p-4 rounded-2xl border border-[#E6D8C0] hover:border-[#9E2A47] bg-[#FFFFFF] text-left space-y-1 transition-colors cursor-pointer"
            >
              <span className="font-serif text-base font-semibold text-[#2C1810] block">
                Current Size Worn
              </span>
              <span className="text-xs text-[#261A14]">
                Select the size number you usually buy (0 No. – 10 No.).
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Specific Input */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#2C1810]">
              Step 2:{" "}
              {mode === "height"
                ? "Pick Idol Height"
                : mode === "altar"
                  ? "Pick Mandir Scale"
                  : "Pick Current Size Number"}
            </h2>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-semibold text-[#9E2A47] hover:underline cursor-pointer"
            >
              ← Back
            </button>
          </div>

          {mode === "altar" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ALTAR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handlePickSize(preset.recommendedSize)}
                  className="p-4 rounded-2xl border border-[#E6D8C0] hover:border-[#9E2A47] bg-[#FFFFFF] text-left cursor-pointer"
                >
                  <span className="font-medium text-sm text-[#2C1810] block">
                    {preset.label}
                  </span>
                  <span className="text-xs text-[#261A14] mt-0.5 block">
                    {preset.hint}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {numberedRows.map((row) => (
                <button
                  key={row.size}
                  type="button"
                  onClick={() => handlePickSize(row.size)}
                  className="p-3 rounded-xl border border-[#E6D8C0] hover:border-[#9E2A47] bg-[#FFFFFF] text-center cursor-pointer transition-colors"
                >
                  <span className="font-semibold text-sm text-[#2C1810] block">
                    {mode === "height" ? row.heightInches : row.label}
                  </span>
                  <span className="text-[11px] text-[#261A14]">
                    {mode === "height" ? `${row.label} (${row.heightCm})` : row.heightInches}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 3: Recommendation */}
      {step === 3 && matchedRow && (
        <div className="rounded-2xl border border-[#9E2A47]/40 bg-[#FAF4E8] p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#9E2A47]">
            <Ruler className="h-4 w-4 text-[#9E2A47]" />
            <span>Recommended Laddu Gopal Size</span>
          </div>
          <div>
            <p className="font-serif text-3xl sm:text-4xl font-semibold text-[#2C1810]">
              Size {matchedRow.size} ({matchedRow.label})
            </p>
            <p className="mt-1 text-sm text-[#261A14]">
              Idol Height: {matchedRow.heightInches} ({matchedRow.heightCm}) • Poshak Diameter: {matchedRow.poshakDiameterInches}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href={`/shop?category=poshak&size=${encodeURIComponent(matchedRow.size)}`}
              onClick={() => {
                try {
                  localStorage.setItem("kc_selected_poshak_size", matchedRow.label || matchedRow.size);
                } catch {
                  // Non-fatal
                }
              }}
              className="h-11 px-6 rounded-xl bg-[#2C1810] hover:bg-[#3E2216] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <span>Browse matching poshaks</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="h-11 px-4 rounded-xl border border-[#E6D8C0] bg-white text-xs font-semibold text-[#2C1810] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Start Over</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
