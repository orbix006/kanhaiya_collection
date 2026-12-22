"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Ruler } from "lucide-react";
import {
  CHITRAPATT_PRESET_SIZES,
  GOPAL_JI_PRESET_SIZES,
  LENGHA_PATKA_PRESET_SIZES,
  RK_GL_INCH_SIZES,
} from "@/lib/catalog/poshak-sizes";
import {
  GopalJiSizeGuideModal,
  type SizeGuideSectionId,
} from "@/components/product/gopal-ji-size-guide-modal";

const SAVED_SIZE_KEY = "kc_selected_thakurji_size";

interface SelectedSizeState {
  category: SizeGuideSectionId;
  sizeLabel: string;
}

export function DeitySizeStrip() {
  const [selected, setSelected] = useState<SelectedSizeState | null>(null);
  const [rkGlCut, setRkGlCut] = useState<"Short" | "Long">("Short");
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideSection, setGuideSection] = useState<SizeGuideSectionId>("gopal_ji");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_SIZE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SelectedSizeState;
        if (parsed?.category && parsed?.sizeLabel) {
          setSelected(parsed);
          if (parsed.sizeLabel.includes("Long")) setRkGlCut("Long");
        }
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const handleSelectSize = (category: SizeGuideSectionId, sizeLabel: string) => {
    const next: SelectedSizeState = { category, sizeLabel };
    setSelected(next);
    try {
      window.localStorage.setItem(SAVED_SIZE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage restrictions
    }
  };

  const openSizeGuide = (section: SizeGuideSectionId) => {
    setGuideSection(section);
    setGuideOpen(true);
  };

  const buildShopHref = (category: SizeGuideSectionId, sizeLabel: string) => {
    const params = new URLSearchParams();
    params.set("size", sizeLabel);
    if (category === "chitrapatt") {
      params.set("category", "chitrapatt");
    }
    return `/shop?${params.toString()}`;
  };

  const renderPill = (
    category: SizeGuideSectionId,
    label: string,
    displayLabel: string = label
  ) => {
    const isActive =
      selected?.category === category && selected?.sizeLabel === label;

    return (
      <button
        key={label}
        type="button"
        onClick={() => handleSelectSize(category, label)}
        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
          isActive
            ? "bg-[#172A40] text-[#F8F5EF] border-[#172A40] shadow-xs"
            : "bg-white text-[#292929] border-[#C5A46D]/45 hover:border-[#722F37] hover:text-[#722F37]"
        }`}
      >
        {displayLabel}
      </button>
    );
  };

  return (
    <section
      id="size-finder"
      aria-label="What size is your Thakur Ji?"
      className="relative z-10 w-full bg-transparent border-b border-[#C5A46D]/30 py-12 sm:py-16"
    >
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Centered Editorial Header */}
        <div className="text-center max-w-2xl mx-auto space-y-2 mb-8 sm:mb-10">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#722F37]">
            <Ruler className="h-3.5 w-3.5 text-[#722F37]" aria-hidden="true" />
            <span>POSHAK &amp; FRAME SIZE FINDER</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#172A40] leading-[1.15]">
            What size is your Thakur Ji?
          </h2>

          <p className="text-xs sm:text-sm text-[#292929]/80 font-sans">
            Tell us once, and we will show you the right size on every poshak.
          </p>
        </div>

        {/* Unified 2x2 Grid Card */}
        <div className="rounded-2xl border border-[#C5A46D]/40 bg-[#F8F5EF] overflow-hidden shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-2">
            {/* 1. Gopal Ji (Thakur Ji) */}
            <div className="p-5 sm:p-7 border-b border-[#C5A46D]/30 md:border-r">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3.5 border-b border-[#C5A46D]/30">
                <div>
                  <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#172A40]">
                    Gopal Ji (Thakur Ji)
                  </h3>
                  <p className="text-[11px] text-[#292929]/70 font-sans">
                    Standard Laddu Gopal number-to-inch sizes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSizeGuide("gopal_ji")}
                  className="text-xs font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D]/70 shrink-0 cursor-pointer"
                >
                  Size guide
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {GOPAL_JI_PRESET_SIZES.map((sz) => renderPill("gopal_ji", sz))}
              </div>

              {selected?.category === "gopal_ji" && (
                <div className="mt-4 pt-3 border-t border-[#C5A46D]/25 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#292929]">
                    Selected: <strong className="text-[#172A40]">{selected.sizeLabel}</strong>
                  </span>
                  <Link
                    href={buildShopHref("gopal_ji", selected.sizeLabel)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#722F37] hover:text-[#172A40]"
                  >
                    <span>Shop {selected.sizeLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* 2. Lengha Patka */}
            <div className="p-5 sm:p-7 border-b border-[#C5A46D]/30">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3.5 border-b border-[#C5A46D]/30">
                <div>
                  <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#172A40]">
                    Lengha Patka
                  </h3>
                  <p className="text-[11px] text-[#292929]/70 font-sans">
                    Durga Ji • Hanuman Ji • Sai Baba
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSizeGuide("lengha_patka")}
                  className="text-xs font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D]/70 shrink-0 cursor-pointer"
                >
                  Size guide
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {LENGHA_PATKA_PRESET_SIZES.map((sz) =>
                  renderPill("lengha_patka", sz)
                )}
              </div>

              {selected?.category === "lengha_patka" && (
                <div className="mt-4 pt-3 border-t border-[#C5A46D]/25 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#292929]">
                    Selected: <strong className="text-[#172A40]">{selected.sizeLabel}</strong>
                  </span>
                  <Link
                    href={buildShopHref("lengha_patka", selected.sizeLabel)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#722F37] hover:text-[#172A40]"
                  >
                    <span>Shop {selected.sizeLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* 3. Radha Krishna & Ganesh Laxmi */}
            <div className="p-5 sm:p-7 border-b md:border-b-0 md:border-r border-[#C5A46D]/30">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3.5 border-b border-[#C5A46D]/30">
                <div>
                  <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#172A40]">
                    Radha Krishna &amp; Ganesh Laxmi
                  </h3>
                  <p className="text-[11px] text-[#292929]/70 font-sans">
                    Choose Short or Long cut silhouette
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSizeGuide("rk_gl")}
                  className="text-xs font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D]/70 shrink-0 cursor-pointer"
                >
                  Size guide
                </button>
              </div>

              <div className="inline-flex items-center rounded-full border border-[#C5A46D]/50 bg-white p-0.5 mb-3">
                {(["Short", "Long"] as const).map((cut) => (
                  <button
                    key={cut}
                    type="button"
                    onClick={() => setRkGlCut(cut)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      rkGlCut === cut
                        ? "bg-[#722F37] text-[#F8F5EF]"
                        : "text-[#292929] hover:text-[#172A40]"
                    }`}
                  >
                    {cut} Cut
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {RK_GL_INCH_SIZES.map((sz) =>
                  renderPill("rk_gl", `${sz} · ${rkGlCut}`, sz)
                )}
              </div>

              {selected?.category === "rk_gl" && (
                <div className="mt-4 pt-3 border-t border-[#C5A46D]/25 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#292929]">
                    Selected: <strong className="text-[#172A40]">{selected.sizeLabel}</strong>
                  </span>
                  <Link
                    href={buildShopHref("rk_gl", selected.sizeLabel)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#722F37] hover:text-[#172A40]"
                  >
                    <span>Shop {selected.sizeLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* 4. Photoframes / Chitrapatt */}
            <div className="p-5 sm:p-7">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3.5 border-b border-[#C5A46D]/30">
                <div>
                  <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#172A40]">
                    Photoframes / Chitrapatt
                  </h3>
                  <p className="text-[11px] text-[#292929]/70 font-sans">
                    Standard frame dimensions in inches
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSizeGuide("chitrapatt")}
                  className="text-xs font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D]/70 shrink-0 cursor-pointer"
                >
                  Size guide
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {CHITRAPATT_PRESET_SIZES.map((sz) => renderPill("chitrapatt", sz))}
              </div>

              {selected?.category === "chitrapatt" && (
                <div className="mt-4 pt-3 border-t border-[#C5A46D]/25 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#292929]">
                    Selected: <strong className="text-[#172A40]">{selected.sizeLabel}</strong>
                  </span>
                  <Link
                    href={buildShopHref("chitrapatt", selected.sizeLabel)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#722F37] hover:text-[#172A40]"
                  >
                    <span>Shop {selected.sizeLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <GopalJiSizeGuideModal
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
        initialSection={guideSection}
      />
    </section>
  );
}
