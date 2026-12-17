"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Category } from "@/lib/store";
import { ChevronDown, ChevronRight, Compass } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

interface CategoriesSectionProps {
  categories?: Category[];
}

export function CategoriesSection({ categories = [] }: CategoriesSectionProps) {
  const safeCategories = Array.isArray(categories) ? categories : [];
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const { t } = useI18n();

  // Filter main root categories (parent_id is null)
  const rootCategories = safeCategories.filter((c) => !c.parent_id && c.is_active);
  const getSubcategories = (parentId: string) =>
    safeCategories.filter((c) => c.parent_id === parentId && c.is_active);

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedCats((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <section
      aria-label="Sacred Categories"
      className={`py-10 sm:py-16 ${
        isAmbientBgEnabled() ? "ambient-band-ivory" : "bg-[#FFFFFF]"
      } border-b border-[#B5D2E6]/80 transition-colors`}
    >
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-8 gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-[#805232] font-semibold font-sans mb-1">
              <Compass className="h-3.5 w-3.5 text-[#805232]" />
              <span>{t("home.sacredCollections")}</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#1E2E3B]">
              {t("home.sacredCategories")}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5A4638] font-sans font-normal max-w-md">
              {t("home.sacredCategoriesSubtitle")}
            </p>
          </div>

          <Link
            href="/categories"
            className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#326080] hover:text-[#244861] transition-colors py-1 font-sans shrink-0"
          >
            <span>{t("home.viewAllCategories")}</span>
            <ChevronRight className="h-4 w-4 text-[#805232] transition-transform group-hover:translate-x-1 stroke-[2.2]" />
          </Link>
        </div>

        {/* Clean Two-Column Primary Category Navigation (no repeating shortcut boxes) */}
        {rootCategories.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {rootCategories.map((cat) => {
              const subcats = getSubcategories(cat.id);
              const hasSubs = subcats.length > 0;
              const isExpanded = Boolean(expandedCats[cat.id]);

              return (
                <div
                  key={cat.id}
                  className={`rounded-2xl border bg-white transition-all duration-200 overflow-hidden ${
                    isExpanded
                      ? "border-[#805232]/75 shadow-[0_8px_24px_rgba(41,32,29,0.06)]"
                      : "border-[#B5D2E6] shadow-[0_2px_10px_rgba(41,32,29,0.03)] hover:border-[#805232]/75 hover:bg-[#FFF1E7]/60 hover:shadow-[0_10px_24px_rgba(41,32,29,0.05)]"
                  }`}
                >
                  {/* Main Category Row */}
                  <div className="group/row relative flex items-center justify-between min-h-[70px] sm:min-h-[78px] px-4 sm:px-6 py-3">
                    {/* Expand/Collapse Subcategory Trigger (only for categories with children) */}
                    <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                      {hasSubs ? (
                        <button
                          type="button"
                          onClick={(e) => toggleExpand(cat.id, e)}
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                          className={`relative z-10 h-8 w-8 sm:h-9 sm:w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-2xs ${
                            isExpanded
                              ? "border-[#326080]/35 bg-[#FFF1E7] text-[#326080]"
                              : "border-[#B5D2E6] bg-[#FFF1E7] hover:bg-[#B5D2E6] hover:border-[#805232]/60 text-[#805232]"
                          }`}
                        >
                          <ChevronDown
                            className={`h-4 w-4 stroke-[2.2] transition-transform duration-200 ${
                              isExpanded ? "rotate-180 text-[#326080]" : ""
                            }`}
                          />
                        </button>
                      ) : (
                        <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center shrink-0">
                          <span className="h-2 w-2 rounded-full bg-[#805232]" />
                        </div>
                      )}

                      <Link
                        href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                        className="flex flex-1 items-center justify-between gap-3 min-w-0 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#805232] rounded-lg"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="font-serif text-[17px] sm:text-[19px] font-medium text-[#1E2E3B] group-hover/row:text-[#326080] transition-colors truncate leading-snug">
                            {cat.name}
                          </span>
                          {hasSubs && (
                            <span className="text-[11px] sm:text-xs text-[#5A4638] font-normal mt-0.5">
                              {subcats.length} {subcats.length === 1 ? "subcategory" : "subcategories"}
                            </span>
                          )}
                        </div>

                        <ChevronRight
                          aria-hidden="true"
                          className="h-4 w-4 sm:h-5 sm:w-5 text-[#805232] group-hover/row:text-[#326080] group-hover/row:translate-x-1 transition-all stroke-[2.2] shrink-0"
                        />
                      </Link>
                    </div>
                  </div>

                  {/* Nested Subcategories */}
                  {hasSubs && (
                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="bg-[#FFF1E7] px-4 sm:px-6 py-3 border-t border-[#B5D2E6]">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
                            {subcats.map((sub) => (
                              <Link
                                key={sub.id}
                                href={`/shop?category=${encodeURIComponent(sub.slug)}`}
                                tabIndex={isExpanded ? 0 : -1}
                                className="flex items-center justify-between py-1.5 px-3 rounded-xl hover:bg-white text-xs sm:text-sm font-medium text-[#1E2E3B] hover:text-[#326080] transition-colors group"
                              >
                                <span className="truncate">{sub.name}</span>
                                <ChevronRight className="h-3.5 w-3.5 text-[#805232] group-hover:text-[#326080] group-hover:translate-x-0.5 transition-all shrink-0" />
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}