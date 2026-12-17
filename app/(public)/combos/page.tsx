import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRight } from "lucide-react";
import { getResolvedBundles } from "@/lib/offers/bundles";
import { getDbOffersConfig } from "@/lib/offers/config.server";
import { BundleCard } from "@/components/combos/bundle-card";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sacred Combos & Starter Kits",
  description:
    "Shop curated Laddu Gopal Starter Kits combining poshak, mukut, bansuri, and matching shringar accessories with extra bundle savings.",
  alternates: {
    canonical: "/combos",
  },
};

export default async function CombosPage() {
  const [bundles, offersConfig] = await Promise.all([
    getResolvedBundles(),
    getDbOffersConfig(),
  ]);

  return (
    <main
      className={`min-h-screen py-10 sm:py-16 ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-[#FFFFFF]"
      }`}
    >
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-10">
        <header className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F8F5EF] border border-[#E5DDD0] px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-[#722F37]">
            <Sparkles className="h-3.5 w-3.5 text-[#722F37]" />
            <span>Curated Shringar Combos</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-medium text-[#172A40] tracking-tight">
            Complete Laddu Gopal Kits
          </h1>
          <p className="text-sm sm:text-base text-[#292929] leading-relaxed">
            Pick your Gopal Ji size once and get matched poshak, mukut, bansuri, and accessory pieces at exclusive bundle savings.
            {offersConfig.freeDeliveryEnabled && offersConfig.freeDeliveryThreshold
              ? ` Free delivery unlocks above ₹${offersConfig.freeDeliveryThreshold.toLocaleString("en-IN")}.`
              : ""}
          </p>
        </header>

        {bundles.length > 0 ? (
          <div className="space-y-8">
            {bundles.map((bundle) => (
              <BundleCard key={bundle.id} bundle={bundle} />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-[#E5DDD0] bg-white p-10 text-center space-y-4">
            <p className="font-serif text-xl text-[#172A40]">
              No active combo kits configured right now.
            </p>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-xl bg-[#172A40] px-6 py-3 text-sm font-bold text-white"
            >
              <span>Browse All Offerings</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
