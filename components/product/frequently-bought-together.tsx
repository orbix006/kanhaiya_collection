"use client";

import React from "react";
import type { Product } from "@/lib/store";
import { ProductCard } from "@/components/ui/product-card";
import { Sparkles } from "lucide-react";

interface FrequentlyBoughtTogetherProps {
  accessories: Product[];
}

export function FrequentlyBoughtTogether({
  accessories,
}: FrequentlyBoughtTogetherProps) {
  if (!accessories || accessories.length === 0) return null;

  return (
    <section
      className="mt-16 border-t border-[#EAE2D5] pt-12"
      aria-label="Frequently bought together"
    >
      <div className="mb-6">
        <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-[#C99A32] font-semibold font-sans mb-1">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Complete the Shringar</span>
        </div>
        <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#29201D]">
          Frequently bought together
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-[#776D64] font-sans">
          Matching mukut, bansuri, mala, and daily seva accessories paired by devotees.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4 overflow-visible">
        {accessories.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  );
}
