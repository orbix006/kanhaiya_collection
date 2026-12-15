"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Ruler, Info } from "lucide-react";

export interface GopalJiSizeRow {
  size: string;
  idolHeightInches: string;
  poshakDiameterInches: string;
}

export const GOPAL_JI_SIZE_CHART: readonly GopalJiSizeRow[] = [
  { size: "0 No.", idolHeightInches: "1.75", poshakDiameterInches: "4" },
  { size: "1 No.", idolHeightInches: "2.4", poshakDiameterInches: "5" },
  { size: "2 No.", idolHeightInches: "2.8", poshakDiameterInches: "6" },
  { size: "3 No.", idolHeightInches: "3.5", poshakDiameterInches: "7" },
  { size: "4 No.", idolHeightInches: "4", poshakDiameterInches: "8" },
  { size: "5 No.", idolHeightInches: "5", poshakDiameterInches: "10" },
  { size: "6 No.", idolHeightInches: "6", poshakDiameterInches: "12" },
  { size: "7 No.", idolHeightInches: "7", poshakDiameterInches: "14" },
  { size: "8 No.", idolHeightInches: "8", poshakDiameterInches: "16" },
  { size: "9 No.", idolHeightInches: "9", poshakDiameterInches: "18" },
  { size: "10 No.", idolHeightInches: "10", poshakDiameterInches: "20" },
  { size: "11 No.", idolHeightInches: "11", poshakDiameterInches: "22" },
  { size: "12 No.", idolHeightInches: "12", poshakDiameterInches: "24" },
  { size: "13 No.", idolHeightInches: "13", poshakDiameterInches: "26" },
  { size: "14 No.", idolHeightInches: "14", poshakDiameterInches: "28" },
] as const;

interface GopalJiSizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableVariantNames?: string[];
}

function normalizeSizeToken(label: string): string {
  return label.toLowerCase().replace(/\s+/g, "").replace(/\./g, "");
}

export function GopalJiSizeGuideModal({
  isOpen,
  onClose,
  availableVariantNames = [],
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
        className="relative z-10 flex flex-col w-full h-[100dvh] sm:h-auto sm:max-h-[88vh] sm:max-w-2xl bg-[#FFFDF7] border-0 sm:border sm:border-[#E8DCC8] sm:rounded-3xl shadow-[0_24px_64px_rgba(28,18,12,0.32)] overflow-hidden luxury-page-enter"
      >
        {/* Top Antique Gold Accent Hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-[#C8891A]/40 via-[#C8891A] to-[#C8891A]/40 shrink-0" />

        {/* Sticky Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 py-4 sm:py-5 border-b border-[#E8DCC8] bg-[#FFFDF7] shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A6612] font-sans mb-1">
              <Ruler className="h-3 w-3" />
              <span>Kanhaiya Collection Size Guide</span>
            </div>
            <h2
              id="gopal-size-guide-heading"
              className="font-serif text-xl sm:text-2xl font-medium tracking-tight text-[#2C1D13]"
            >
              Find the Right Size for Gopal Ji
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close size guide"
            className="h-9 w-9 shrink-0 rounded-full border border-[#E8DCC8] bg-white hover:bg-[#FAF5EB] text-[#3B2416] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6 font-sans">
          {/* Introductory Message */}
          <p
            id="gopal-size-guide-intro"
            className="rounded-2xl border border-[#E8DCC8] bg-[#FAF5EB]/80 px-4 py-3 text-xs sm:text-sm text-[#4D3826] leading-relaxed"
          >
            🙏 Every Laddu Gopal Ji idol is handcrafted, so slight size variations may occur. Market sizing can also differ — please measure once before selecting.
          </p>

          {/* Visual Measurement Guide (2 Illustrated Sections) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Illustration 1: Idol Height */}
            <div className="rounded-2xl border border-[#E8DCC8] bg-white p-4 flex flex-col items-center text-center shadow-2xs">
              <div className="w-full h-36 rounded-xl bg-[#FAF5EB]/70 border border-[#E8DCC8]/70 flex items-center justify-center p-3 mb-3">
                <svg
                  viewBox="0 0 180 130"
                  className="h-full w-auto max-w-full"
                  role="img"
                  aria-label="Illustration showing vertical Idol Height measurement from flat base to top of crown"
                >
                  {/* Base line */}
                  <line x1="28" y1="112" x2="128" y2="112" stroke="#C8891A" strokeWidth="1.5" strokeDasharray="3 3" />
                  {/* Top crest reference line */}
                  <line x1="65" y1="18" x2="128" y2="18" stroke="#C8891A" strokeWidth="1.5" strokeDasharray="3 3" />

                  {/* Minimalist Seated Laddu Gopal Idol Silhouette */}
                  {/* Crest / Mukut */}
                  <path
                    d="M72 24 C74 17, 80 17, 82 24 L85 31 L69 31 Z"
                    fill="#F4E8D3"
                    stroke="#8B5A1B"
                    strokeWidth="1.6"
                  />
                  {/* Head */}
                  <circle cx="77" cy="43" r="13" fill="#F4E8D3" stroke="#8B5A1B" strokeWidth="1.7" />
                  {/* Torso & Seated Posture */}
                  <path
                    d="M64 58 C56 66, 52 80, 50 96 C49 105, 57 111, 77 111 C96 111, 105 104, 104 94 C102 79, 96 65, 89 58 Z"
                    fill="#F4E8D3"
                    stroke="#8B5A1B"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  {/* Crawling hand + Laddu */}
                  <circle cx="48" cy="79" r="5" fill="#F4E8D3" stroke="#C8891A" strokeWidth="1.5" />
                  {/* Pedestal Lotus Base */}
                  <rect x="44" y="106" width="66" height="6" rx="3" fill="#E8DCC8" stroke="#8B5A1B" strokeWidth="1.4" />

                  {/* Vertical Measurement Arrow */}
                  <line x1="122" y1="21" x2="122" y2="109" stroke="#3B2416" strokeWidth="1.8" />
                  <path d="M118 26 L122 19 L126 26" fill="none" stroke="#3B2416" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M118 104 L122 111 L126 104" fill="none" stroke="#3B2416" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Vertical Label */}
                  <rect x="130" y="53" width="46" height="24" rx="6" fill="#FFFDF7" stroke="#E8DCC8" />
                  <text x="153" y="64" textAnchor="middle" fontSize="8" fontWeight="600" fill="#3B2416">
                    Idol
                  </text>
                  <text x="153" y="73" textAnchor="middle" fontSize="8" fontWeight="600" fill="#9A6612">
                    Height
                  </text>
                </svg>
              </div>
              <h3 className="font-serif text-base font-medium text-[#2C1D13]">
                1. How to Measure Idol Height
              </h3>
              <p className="mt-1 text-xs text-[#6B5744] leading-relaxed">
                Measure vertically in a straight line from the flat seated base up to the top of Gopal Ji&apos;s head/mukut. Labelled <strong className="font-medium text-[#2C1D13]">Idol Height</strong>.
              </p>
            </div>

            {/* Illustration 2: Poshak Diameter */}
            <div className="rounded-2xl border border-[#E8DCC8] bg-white p-4 flex flex-col items-center text-center shadow-2xs">
              <div className="w-full h-36 rounded-xl bg-[#FAF5EB]/70 border border-[#E8DCC8]/70 flex items-center justify-center p-3 mb-3">
                <svg
                  viewBox="0 0 180 130"
                  className="h-full w-auto max-w-full"
                  role="img"
                  aria-label="Illustration showing horizontal Poshak Diameter across the widest circular edge"
                >
                  {/* Circular Top-Down Poshak */}
                  <circle cx="90" cy="58" r="46" fill="#F4E8D3" stroke="#8B5A1B" strokeWidth="1.7" />
                  <circle cx="90" cy="58" r="39" fill="none" stroke="#C8891A" strokeWidth="1.2" strokeDasharray="4 3" />
                  <circle cx="90" cy="58" r="24" fill="none" stroke="#C8891A" strokeWidth="1" strokeOpacity="0.65" />
                  {/* Waist Cutout */}
                  <circle cx="90" cy="58" r="11" fill="#FFFDF7" stroke="#8B5A1B" strokeWidth="1.5" />
                  {/* Front tie slit */}
                  <line x1="90" y1="69" x2="90" y2="104" stroke="#8B5A1B" strokeWidth="1.4" />

                  {/* Edge extension guidelines */}
                  <line x1="44" y1="58" x2="44" y2="117" stroke="#C8891A" strokeWidth="1.2" strokeDasharray="3 3" />
                  <line x1="136" y1="58" x2="136" y2="117" stroke="#C8891A" strokeWidth="1.2" strokeDasharray="3 3" />

                  {/* Horizontal Diameter Caliper Arrow */}
                  <line x1="47" y1="114" x2="133" y2="114" stroke="#3B2416" strokeWidth="1.8" />
                  <path d="M52 110 L45 114 L52 118" fill="none" stroke="#3B2416" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M128 110 L135 114 L128 118" fill="none" stroke="#3B2416" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Horizontal Label Pill */}
                  <rect x="48" y="104" width="84" height="19" rx="9.5" fill="#FFFDF7" stroke="#E8DCC8" />
                  <text x="90" y="116.5" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#3B2416">
                    Poshak Diameter
                  </text>
                </svg>
              </div>
              <h3 className="font-serif text-base font-medium text-[#2C1D13]">
                2. How to Measure Poshak Diameter
              </h3>
              <p className="mt-1 text-xs text-[#6B5744] leading-relaxed">
                Lay an existing well-fitting poshak flat in a circle and measure straight across its widest outer edge. Labelled <strong className="font-medium text-[#2C1D13]">Poshak Diameter</strong>.
              </p>
            </div>
          </div>

          {/* Reference Size Chart Table */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-serif text-base sm:text-lg font-medium text-[#2C1D13]">
                Standard Size Reference Chart
              </h3>
              <span className="text-[11px] text-[#806B57]">
                All measurements in inches
              </span>
            </div>

            <div className="rounded-2xl border border-[#E8DCC8] overflow-hidden bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#FAF5EB] border-b border-[#E8DCC8] text-[#3B2416]">
                      <th scope="col" className="py-3 px-4 font-semibold">
                        Size
                      </th>
                      <th scope="col" className="py-3 px-4 font-semibold text-right">
                        Idol Height (inches)
                      </th>
                      <th scope="col" className="py-3 px-4 font-semibold text-right">
                        Poshak Diameter (inches)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DCC8]/70">
                    {GOPAL_JI_SIZE_CHART.map((row, idx) => {
                      const matchesVariant = normalizedAvailable.has(
                        normalizeSizeToken(row.size)
                      );
                      return (
                        <tr
                          key={row.size}
                          className={
                            matchesVariant
                              ? "bg-[#FFF8EC]"
                              : idx % 2 === 1
                              ? "bg-[#FFFDF9]"
                              : "bg-white"
                          }
                        >
                          <td className="py-2.5 px-4 font-medium text-[#2C1D13]">
                            <span>{row.size}</span>
                            {matchesVariant && (
                              <span className="ml-2 inline-block rounded-full border border-[#C8891A]/40 bg-white px-2 py-0.5 text-[10px] font-medium text-[#9A6612]">
                                Available on item
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#5C4938]">
                            {row.idolHeightInches}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-[#5C4938]">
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

          {/* Important Sizing Note */}
          <div className="rounded-2xl border border-[#C8891A]/35 bg-[#FFF8EC] px-4 py-3.5 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#C8891A] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-medium text-[#3B2416] leading-relaxed">
              If your Gopal Ji&apos;s size falls between two sizes, always choose the bigger size.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
