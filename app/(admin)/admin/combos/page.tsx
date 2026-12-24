import React from "react";
import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { getAllProducts } from "@/lib/store";
import { getAllShringarCombosAdmin } from "@/lib/data/shringar-combos";
import { ComboBuilderManager } from "@/components/admin/combos/combo-builder-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shringar Combo Builder | Kanhaiya Admin",
  description: "Manage Shop the Combo lookbook ensembles, linked catalog products, and hotspot pins.",
};

export default async function AdminCombosPage() {
  const [{ combos, storageMode, tableMissing, queryError }, products] = await Promise.all([
    getAllShringarCombosAdmin(),
    getAllProducts(),
  ]);

  return (
    <div className="space-y-8 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide uppercase mb-2">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Shop the Combo Lookbook</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Shringar Combos &amp; Hotspot Builder
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
            Curate complete Thakur Ji ensembles (Poshak, Mukut, Mala, Bansuri), map catalog products, and visually position interactive hotspot pins on lookbook photos.
          </p>
        </div>
      </div>

      <ComboBuilderManager
        initialCombos={combos}
        products={products}
        storageMode={storageMode}
        tableMissing={tableMissing}
        queryError={queryError}
      />
    </div>
  );
}
