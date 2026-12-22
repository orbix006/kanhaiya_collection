import React from "react";
import type { Metadata } from "next";
import { getAllProducts } from "@/lib/store";
import { PoshakBuilder } from "@/components/tools/poshak-builder";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Poshak Builder — Mix & Match Shringar",
  description:
    "Pair Laddu Gopal poshak, mukut, and jewellery by size and add the complete coordinated shringar look to your bag.",
  alternates: {
    canonical: "/poshak-builder",
  },
};

export default async function PoshakBuilderPage() {
  const products = await getAllProducts().catch(() => []);

  return (
    <main
      className={`min-h-screen py-10 sm:py-16 ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-transparent"
      }`}
    >
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
        <header className="text-center max-w-2xl mx-auto space-y-2.5">
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-medium text-[#2C1810]">
            Laddu Gopal Poshak Builder
          </h1>
          <p className="text-sm sm:text-base text-[#261A14]">
            Choose your size, match a poshak, mukut, and jewellery piece side by side, and add the complete look in one tap.
          </p>
        </header>

        <PoshakBuilder products={products} />
      </div>
    </main>
  );
}
