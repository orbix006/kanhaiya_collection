"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Ruler, Info } from "lucide-react";
import sizeGuideData from "@/data/size-guide.json";
import { GOPAL_JI_CONVERSION_ROWS } from "@/lib/catalog/poshak-sizes";

export interface GopalJiSizeRow {
  size: string;
  label: string;
  heightInches: string;
  heightCm: string;
  chestMeasurement: string;
  poshakDiameterInches: string;
}

export const GOPAL_JI_SIZE_CHART: readonly GopalJiSizeRow[] = sizeGuideData.rows;

export type SizeGuideSectionId =
  | "gopal_ji"
  | "lengha_patka"
  | "rk_gl"
  | "chitrapatt";

interface GopalJiSizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableVariantNames?: string[];
  selectedSizeName?: string | null;
  initialSection?: SizeGuideSectionId;
}

function normalizeSizeToken(label: string): string {
  return label.toLowerCase().replace(/\s+/g, "").replace(/\./g, "");
}

export function GopalJiSizeGuideModal({
  isOpen,
  onClose,
  availableVariantNames = [],
  selectedSizeName = null,
  initialSection,
}: GopalJiSizeGuideModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
      if (initialSection) {
        const el = document.getElementById(`size-guide-${initialSection}`);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 40);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  const normalizedAvailable = new Set(
    availableVariantNames.map((n) => normalizeSizeToken(n))
  );

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-stretch sm:items-center justify-center sm:p-4 md:p-6"
      role="presentation"
    >
      {/* Backdrop Overlay */}
      <div
        onClick={() => onCloseRef.current()}
        aria-hidden="true"
        className="fixed inset-0 bg-[#1C120C]/60 backdrop-blur-xs"
      />

      {/* Modal Container (Full-screen on mobile, refined luxury modal on tablet/desktop) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gopal-size-guide-heading"
        aria-describedby="gopal-size-guide-intro"
        className="relative z-10 flex flex-col w-full h-[100dvh] sm:h-auto sm:max-h-[88vh] sm:max-w-2xl bg-[#FFFFFF] border-0 sm:border sm:border-[#E6D8C0] sm:rounded-3xl shadow-[0_24px_64px_rgba(28,18,12,0.32)] overflow-hidden luxury-page-enter"
      >
        {/* Top Antique Gold Accent Hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-[#9E2A47]/40 via-[#9E2A47] to-[#9E2A47]/40 shrink-0" />

        {/* Sticky Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 py-4 sm:py-5 border-b border-[#E6D8C0] bg-[#FFFFFF] shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9E2A47] font-sans mb-1">
              <Ruler className="h-3 w-3" />
              <span>Kanhaiya Collection Size Guide</span>
            </div>
            <h2
              id="gopal-size-guide-heading"
              className="font-serif text-xl sm:text-2xl font-medium tracking-tight text-[#2C1810]"
            >
              Find the Right Size for Gopal Ji
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close size guide"
            className="h-9 w-9 shrink-0 rounded-full border border-[#E6D8C0] bg-white hover:bg-[#FAF4E8] text-[#2C1810] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6 font-sans">
          {/* Introductory Message */}
          <p
            id="gopal-size-guide-intro"
            className="rounded-2xl border border-[#E6D8C0] bg-[#FAF4E8]/80 px-4 py-3 text-xs sm:text-sm text-[#2C1810] leading-relaxed"
          >
            🙏 Every Laddu Gopal Ji idol is handcrafted, so slight size variations may occur. Market sizing can also differ — please measure once before selecting.
          </p>

          {/* Visual Measurement Guide (2 Illustrated Sections) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Illustration 1: Idol Height */}
            <div className="rounded-2xl border border-[#E6D8C0] bg-white p-4 flex flex-col items-center text-center shadow-2xs">
              <div className="w-full h-36 rounded-xl bg-[#FAF4E8]/70 border border-[#E6D8C0]/70 flex items-center justify-center p-3 mb-3">
                <svg
                  viewBox="0 0 180 130"
                  className="h-full w-auto max-w-full"
                  role="img"
                  aria-label="Illustration showing vertical Idol Height measurement from flat base to top of crown"
                >
                  {/* Base line */}
                  <line x1="28" y1="112" x2="128" y2="112" stroke="#9E2A47" strokeWidth="1.5" strokeDasharray="3 3" />
                  {/* Top crest reference line */}
                  <line x1="65" y1="18" x2="128" y2="18" stroke="#9E2A47" strokeWidth="1.5" strokeDasharray="3 3" />

                  {/* Minimalist Seated Laddu Gopal Idol Silhouette */}
                  {/* Crest / Mukut */}
                  <path
                    d="M72 24 C74 17, 80 17, 82 24 L85 31 L69 31 Z"
                    fill="#E6D8C0"
                    stroke="#8B5A1B"
                    strokeWidth="1.6"
                  />
                  {/* Head */}
                  <circle cx="77" cy="43" r="13" fill="#E6D8C0" stroke="#8B5A1B" strokeWidth="1.7" />
                  {/* Torso & Seated Posture */}
                  <path
                    d="M64 58 C56 66, 52 80, 50 96 C49 105, 57 111, 77 111 C96 111, 105 104, 104 94 C102 79, 96 65, 89 58 Z"
                    fill="#E6D8C0"
                    stroke="#8B5A1B"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  {/* Crawling hand + Laddu */}
                  <circle cx="48" cy="79" r="5" fill="#E6D8C0" stroke="#9E2A47" strokeWidth="1.5" />
                  {/* Pedestal Lotus Base */}
                  <rect x="44" y="106" width="66" height="6" rx="3" fill="#E6D8C0" stroke="#8B5A1B" strokeWidth="1.4" />

                  {/* Vertical Measurement Arrow */}
                  <line x1="122" y1="21" x2="122" y2="109" stroke="#2C1810" strokeWidth="1.8" />
                  <path d="M118 26 L122 19 L126 26" fill="none" stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M118 104 L122 111 L126 104" fill="none" stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Vertical Label */}
                  <rect x="130" y="53" width="46" height="24" rx="6" fill="#FFFFFF" stroke="#E6D8C0" />
                  <text x="153" y="64" textAnchor="middle" fontSize="8" fontWeight="600" fill="#2C1810">
                    Idol
                  </text>
                  <text x="153" y="73" textAnchor="middle" fontSize="8" fontWeight="600" fill="#9A6612">
                    Height
                  </text>
                </svg>
              </div>
              <h3 className="font-serif text-base font-medium text-[#2C1810]">
                1. How to Measure Idol Height
              </h3>
              <p className="mt-1 text-xs text-[#261A14] leading-relaxed">
                Measure vertically in a straight line from the flat seated base up to the top of Gopal Ji&apos;s head/mukut. Labelled <strong className="font-medium text-[#2C1810]">Idol Height</strong>.
              </p>
            </div>

            {/* Illustration 2: Poshak Diameter */}
            <div className="rounded-2xl border border-[#E6D8C0] bg-white p-4 flex flex-col items-center text-center shadow-2xs">
              <div className="w-full h-36 rounded-xl bg-[#FAF4E8]/70 border border-[#E6D8C0]/70 flex items-center justify-center p-3 mb-3">
                <svg
                  viewBox="0 0 180 130"
                  className="h-full w-auto max-w-full"
                  role="img"
                  aria-label="Illustration showing horizontal Poshak Diameter across the widest circular edge"
                >
                  {/* Circular Top-Down Poshak */}
                  <circle cx="90" cy="58" r="46" fill="#E6D8C0" stroke="#8B5A1B" strokeWidth="1.7" />
                  <circle cx="90" cy="58" r="39" fill="none" stroke="#9E2A47" strokeWidth="1.2" strokeDasharray="4 3" />
                  <circle cx="90" cy="58" r="24" fill="none" stroke="#9E2A47" strokeWidth="1" strokeOpacity="0.65" />
                  {/* Waist Cutout */}
                  <circle cx="90" cy="58" r="11" fill="#FFFFFF" stroke="#8B5A1B" strokeWidth="1.5" />
                  {/* Front tie slit */}
                  <line x1="90" y1="69" x2="90" y2="104" stroke="#8B5A1B" strokeWidth="1.4" />

                  {/* Edge extension guidelines */}
                  <line x1="44" y1="58" x2="44" y2="117" stroke="#9E2A47" strokeWidth="1.2" strokeDasharray="3 3" />
                  <line x1="136" y1="58" x2="136" y2="117" stroke="#9E2A47" strokeWidth="1.2" strokeDasharray="3 3" />

                  {/* Horizontal Diameter Caliper Arrow */}
                  <line x1="47" y1="114" x2="133" y2="114" stroke="#2C1810" strokeWidth="1.8" />
                  <path d="M52 110 L45 114 L52 118" fill="none" stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M128 110 L135 114 L128 118" fill="none" stroke="#2C1810" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Horizontal Label Pill */}
                  <rect x="48" y="104" width="84" height="19" rx="9.5" fill="#FFFFFF" stroke="#E6D8C0" />
                  <text x="90" y="116.5" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#2C1810">
                    Poshak Diameter
                  </text>
                </svg>
              </div>
              <h3 className="font-serif text-base font-medium text-[#2C1810]">
                2. How to Measure Poshak Diameter
              </h3>
              <p className="mt-1 text-xs text-[#261A14] leading-relaxed">
                Lay an existing well-fitting poshak flat in a circle and measure straight across its widest outer edge. Labelled <strong className="font-medium text-[#2C1810]">Poshak Diameter</strong>.
              </p>
            </div>
          </div>

          {/* Reference Size Chart Table */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-serif text-base sm:text-lg font-medium text-[#2C1810]">
                Standard Size Reference Chart
              </h3>
              <span className="text-[11px] text-[#261A14]">
                Sizes 0–14 &amp; Free size (in / cm)
              </span>
            </div>

            <div className="rounded-2xl border border-[#E6D8C0] overflow-hidden bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#FAF4E8] border-b border-[#E6D8C0] text-[#2C1810]">
                      <th scope="col" className="py-3 px-4 font-semibold">
                        Size No.
                      </th>
                      <th scope="col" className="py-3 px-4 font-semibold text-right">
                        Height (in / cm)
                      </th>
                      <th scope="col" className="py-3 px-4 font-semibold text-right">
                        Chest / Body
                      </th>
                      <th scope="col" className="py-3 px-4 font-semibold text-right">
                        Poshak Diameter
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6D8C0]/70">
                    {GOPAL_JI_SIZE_CHART.map((row, idx) => {
                      const normSelected = selectedSizeName
                        ? normalizeSizeToken(selectedSizeName)
                        : "";
                      const isRowSelected = Boolean(
                        normSelected &&
                          (normSelected === normalizeSizeToken(row.size) ||
                            normSelected === normalizeSizeToken(row.label) ||
                            normSelected.includes(normalizeSizeToken(row.size)))
                      );
                      const matchesVariant =
                        normalizedAvailable.has(normalizeSizeToken(row.size)) ||
                        normalizedAvailable.has(normalizeSizeToken(row.label)) ||
                        normalizedAvailable.has(`size${normalizeSizeToken(row.size)}`);
                      return (
                        <tr
                          key={row.size}
                          className={
                            isRowSelected
                              ? "bg-[#9E2A47]/10 ring-1 ring-inset ring-[#9E2A47]/40"
                              : matchesVariant
                              ? "bg-[#FAF4E8]"
                              : idx % 2 === 1
                              ? "bg-[#FAF4E8]"
                              : "bg-white"
                          }
                        >
                          <td className="py-2.5 px-4 font-medium text-[#2C1810] whitespace-nowrap">
                            <span>{row.label}</span>
                            {isRowSelected ? (
                              <span className="ml-2 inline-block rounded-full bg-[#9E2A47] px-2 py-0.5 text-[10px] font-semibold text-white">
                                Selected
                              </span>
                            ) : matchesVariant ? (
                              <span className="ml-2 inline-block rounded-full border border-[#9E2A47]/40 bg-white px-2 py-0.5 text-[10px] font-medium text-[#9E2A47]">
                                Available
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#261A14] whitespace-nowrap">
                            {row.heightInches} ({row.heightCm})
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#261A14] whitespace-nowrap">
                            {row.chestMeasurement === "TODO_CONFIRM" ? (
                              <span className="inline-block rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-mono text-amber-800">
                                TODO_CONFIRM
                              </span>
                            ) : (
                              row.chestMeasurement
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#261A14] whitespace-nowrap">
                            {row.poshakDiameterInches}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Gopal Ji Number-to-Inch Quick Conversion + Short vs Long Cut Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              id="size-guide-gopal_ji"
              className="rounded-2xl border border-[#D49B38]/45 bg-[#FAF4E8] p-4 space-y-2.5"
            >
              <h3 className="font-serif text-base font-semibold text-[#2C1810]">
                Gopal Ji Number to Inch Chart
              </h3>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {GOPAL_JI_CONVERSION_ROWS.map((row) => (
                  <div
                    key={row.numberLabel}
                    className="rounded-lg border border-[#E6D8C0] bg-white px-2.5 py-1.5 flex items-center justify-between"
                  >
                    <span className="font-semibold text-[#2C1810]">
                      {row.numberLabel}
                    </span>
                    <span className="text-[#9E2A47] font-mono font-medium">
                      {row.inchLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div
              id="size-guide-rk_gl"
              className="rounded-2xl border border-[#D49B38]/45 bg-[#FAF4E8] p-4 space-y-2"
            >
              <h3 className="font-serif text-base font-semibold text-[#2C1810]">
                Radha Krishna &amp; Ganesh Laxmi Cut
              </h3>
              <p className="text-xs text-[#261A14] leading-relaxed">
                Available in <strong className="text-[#2C1810]">2&quot; to 15&quot;</strong> across two tailored silhouettes:
              </p>
              <ul className="space-y-1.5 text-xs text-[#261A14]">
                <li>
                  <strong className="text-[#2C1810]">Short Cut:</strong> Compact drape ideal for seated or broader-base idols.
                </li>
                <li>
                  <strong className="text-[#2C1810]">Long Cut:</strong> Full-length vertical drape tailored for taller standing idols.
                </li>
              </ul>
            </div>
          </div>

          {/* Lengha Patka & Chitrapatt Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              id="size-guide-lengha_patka"
              className="rounded-2xl border border-[#E6D8C0] bg-white p-4 space-y-1.5"
            >
              <h3 className="font-serif text-base font-semibold text-[#2C1810]">
                Lengha Patka (Durga Ji, Hanuman Ji, Sai Baba)
              </h3>
              <p className="text-xs text-[#261A14] leading-relaxed">
                Measured in inches from <strong className="text-[#2C1810]">2&quot; to 15&quot;</strong> based on idol waist-to-base drape length.
              </p>
            </div>
            <div
              id="size-guide-chitrapatt"
              className="rounded-2xl border border-[#E6D8C0] bg-white p-4 space-y-1.5"
            >
              <h3 className="font-serif text-base font-semibold text-[#2C1810]">
                Photoframes / Chitrapatt
              </h3>
              <p className="text-xs text-[#261A14] leading-relaxed">
                Standard frame dimensions from <strong className="text-[#2C1810]">4×5&quot; to 27×29&quot;</strong> (width × height in inches).
              </p>
            </div>
          </div>

          {/* How to Measure Note */}
          <div className="rounded-2xl border border-[#E6D8C0] bg-white px-4 py-3.5 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#2C1810]">
              How to Measure Your Laddu Gopal
            </h4>
            <p className="text-xs text-[#261A14] leading-relaxed">
              {sizeGuideData.unitNote}
            </p>
            <ul className="list-disc pl-4 space-y-1 text-xs text-[#261A14]">
              {sizeGuideData.howToMeasure.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ul>
          </div>

          {/* Important Sizing & Custom Sizing Note */}
          <div className="rounded-2xl border border-[#9E2A47]/35 bg-[#FAF4E8] px-4 py-3.5 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#9E2A47] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm text-[#2C1810] leading-relaxed">
              <p className="font-medium">
                If your Gopal Ji&apos;s size falls between two sizes, always choose the bigger size.
              </p>
              <p className="text-xs text-[#261A14]">
                Need <strong className="text-[#2C1810]">Custom Sizing</strong>? Share your deity&apos;s exact measurements via the{" "}
                <strong className="text-[#2C1810]">Custom Size</strong> option or on WhatsApp (
                <a
                  href="https://wa.me/918240262142"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#9E2A47] underline underline-offset-2"
                >
                  +91 8240262142
                </a>
                ).
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
