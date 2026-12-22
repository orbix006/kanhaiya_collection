import React from "react";
import Link from "next/link";
import { Product, Category } from "@/lib/store";
import { HorizontalProductRow } from "@/components/ui/horizontal-product-row";
import { ArrowRight, Flame } from "lucide-react";
import { getServerI18n } from "@/lib/i18n/server";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

interface BestsellerSectionProps {
  products: Product[];
  categories: Category[];
}

export async function BestsellerSection({ products, categories }: BestsellerSectionProps) {
  if (!products || products.length === 0) return null;

  const { t } = await getServerI18n();
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <section
      aria-label={t("home.bestsellerHeading")}
      className={`py-14 sm:py-20 ${
        isAmbientBgEnabled() ? "ambient-band-ivory" : "bg-[#FFFFFF]"
      } border-b border-[#E6D8C0]/80 transition-colors`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading & View All Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-10 gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] text-[#9E2A47] font-semibold font-sans mb-1.5">
              <Flame className="h-3.5 w-3.5 text-[#9E2A47]" />
              <span>{t("home.devoteeFavorites")}</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#2C1810]">
              {t("home.bestsellerHeading")}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#261A14] font-sans font-normal max-w-md">
              {t("home.bestsellerSubtitle")}
            </p>
          </div>

          <Link
            href="/shop?sort=bestseller"
            className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#2C1810] hover:text-[#3E2216] transition-colors py-1 font-sans shrink-0"
          >
            <span>{t("home.viewAllBestsellers")}</span>
            <ArrowRight className="h-4 w-4 text-[#9E2A47] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Continuous Horizontal Scrollable Row */}
        <HorizontalProductRow
          products={products}
          categoryMap={categoryMap}
        />
      </div>
    </section>
  );
}
