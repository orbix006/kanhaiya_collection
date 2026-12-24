"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Loader2, ShoppingBag, Sparkles } from "lucide-react";
import type { Product } from "@/lib/store";
import { LADDU_GOPAL_SIZES } from "@/lib/catalog/taxonomy";
import { addToCartAction } from "@/app/(public)/cart/actions";

interface PoshakBuilderProps {
  products: Product[];
}

function pickByKeywords(products: Product[], keywords: string[]): Product[] {
  return products.filter((p) => {
    const hay = `${p.name} ${p.slug} ${p.description || ""}`.toLowerCase();
    return keywords.some((k) => hay.includes(k));
  });
}

export function PoshakBuilder({ products }: PoshakBuilderProps) {
  const activeProducts = useMemo(
    () => (products || []).filter((p) => p.is_active !== false),
    [products]
  );

  const poshaks = useMemo(() => {
    const matched = pickByKeywords(activeProducts, ["poshak", "vastra", "dress"]);
    return matched.length > 0 ? matched : activeProducts.slice(0, 6);
  }, [activeProducts]);

  const mukuts = useMemo(() => {
    const matched = pickByKeywords(activeProducts, ["mukut", "pagdi", "crown"]);
    return matched.length > 0 ? matched : activeProducts.slice(0, 6);
  }, [activeProducts]);

  const jewellery = useMemo(() => {
    const matched = pickByKeywords(activeProducts, ["mala", "jewel", "shringar", "haar", "bansuri"]);
    return matched.length > 0 ? matched : activeProducts.slice(0, 6);
  }, [activeProducts]);

  const [selectedSize, setSelectedSize] = useState("2");
  const [poshakId, setPoshakId] = useState(poshaks[0]?.id || "");
  const [mukutId, setMukutId] = useState(mukuts[0]?.id || "");
  const [jewelleryId, setJewelleryId] = useState(jewellery[0]?.id || "");
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const chosenPoshak = poshaks.find((p) => p.id === poshakId) || null;
  const chosenMukut = mukuts.find((p) => p.id === mukutId) || null;
  const chosenJewellery = jewellery.find((p) => p.id === jewelleryId) || null;

  const selectedItems = [
    { role: `Poshak (Size ${selectedSize})`, item: chosenPoshak },
    { role: "Mukut / Pagdi", item: chosenMukut },
    { role: "Jewellery / Mala", item: chosenJewellery },
  ].filter((entry): entry is { role: string; item: Product } => Boolean(entry.item));

  const totalPrice = selectedItems.reduce(
    (sum, entry) => sum + Number(entry.item.base_price || 0),
    0
  );

  const handleAddAll = async () => {
    if (selectedItems.length === 0) return;
    setIsAdding(true);
    setFeedback(null);

    let lastCount: number | undefined;
    for (const entry of selectedItems) {
      const res = await addToCartAction({
        productId: entry.item.id,
        quantity: 1,
      });
      if (res?.error) {
        setFeedback(`${entry.item.name}: ${res.error}`);
        setIsAdding(false);
        return;
      }
      if (typeof res?.newCartCount === "number") {
        lastCount = res.newCartCount;
      }
    }

    setIsAdding(false);
    setFeedback("All selected look items added to your bag!");
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cart:updated", {
          detail: { count: lastCount },
        })
      );
      window.dispatchEvent(
        new CustomEvent("cart:seva-basket", {
          detail: {
            productName: "Custom Shringar Set",
          },
        })
      );
    }
  };

  if (activeProducts.length === 0) {
    return (
      <div className="rounded-3xl border border-[#E6D8C0] bg-white p-8 text-center space-y-3">
        <p className="font-serif text-xl text-[#2C1810]">
          Add products in the catalog to start building custom shringar sets.
        </p>
        <Link
          href="/shop"
          className="inline-flex rounded-xl bg-[#2C1810] px-5 py-2.5 text-sm font-bold text-white"
        >
          Browse Store
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Selection Steps */}
      <div className="lg:col-span-7 space-y-6 rounded-3xl border border-[#E6D8C0] bg-white p-6 shadow-xs">
        {/* Step 1: Size */}
        <div className="space-y-2.5">
          <h2 className="font-serif text-lg font-semibold text-[#2C1810]">
            1. Choose Laddu Gopal Size
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {LADDU_GOPAL_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSelectedSize(sz)}
                className={`h-9 min-w-[38px] px-2.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  selectedSize === sz
                    ? "bg-[#2C1810] text-[#FAF4E8] border-[#2C1810]"
                    : "bg-[#FFFFFF] text-[#2C1810] border-[#E6D8C0]"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2-4 Pickers */}
        {[
          { title: "2. Select Poshak", list: poshaks, selected: poshakId, setSelected: setPoshakId },
          { title: "3. Select Mukut / Pagdi", list: mukuts, selected: mukutId, setSelected: setMukutId },
          { title: "4. Select Jewellery / Mala", list: jewellery, selected: jewelleryId, setSelected: setJewelleryId },
        ].map((group) => (
          <div key={group.title} className="space-y-2 pt-3 border-t border-[#E6D8C0]/70">
            <h3 className="font-serif text-base font-semibold text-[#2C1810]">
              {group.title}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {group.list.slice(0, 6).map((item) => {
                const isSelected = group.selected === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => group.setSelected(item.id)}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[#9E2A47] bg-[#FAF4E8]"
                        : "border-[#E6D8C0] bg-white hover:border-[#9E2A47]/50"
                    }`}
                  >
                    <div className="relative h-12 w-12 rounded-lg bg-[#FAF4E8] overflow-hidden shrink-0">
                      {item.image_url && (
                        <Image
                          src={item.image_url}
                          alt={item.name}
                          fill
                          sizes="48px"
                          unoptimized={item.image_url.startsWith("http")}
                          className="object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#2C1810] line-clamp-1">
                        {item.name}
                      </p>
                      <p className="text-xs font-bold text-[#9E2A47]">
                        ₹{Number(item.base_price || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Right Combined Look Summary */}
      <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-3xl border border-[#E6D8C0] bg-[#FAF4E8] p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#9E2A47]">
          <Sparkles className="h-4 w-4 text-[#9E2A47]" />
          <span>Combined Shringar Look (Size {selectedSize})</span>
        </div>

        {/* Side-by-side Preview Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          {selectedItems.map((entry) => (
            <div
              key={`${entry.role}-${entry.item.id}`}
              className="rounded-xl border border-[#E6D8C0] bg-white p-2 text-center space-y-1.5"
            >
              <div className="relative aspect-square rounded-lg overflow-hidden bg-[#FAF4E8]">
                {entry.item.image_url && (
                  <Image
                    src={entry.item.image_url}
                    alt={entry.item.name}
                    fill
                    sizes="120px"
                    unoptimized={entry.item.image_url.startsWith("http")}
                    className="object-cover"
                  />
                )}
              </div>
              <p className="text-[10px] font-bold uppercase text-[#9E2A47] truncate">
                {entry.role}
              </p>
              <p className="text-[11px] font-medium text-[#2C1810] line-clamp-1">
                {entry.item.name}
              </p>
              <p className="text-xs font-bold text-[#2C1810]">
                ₹{Number(entry.item.base_price || 0).toLocaleString("en-IN")}
              </p>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[#E6D8C0] flex items-baseline justify-between">
          <span className="text-sm font-semibold text-[#2C1810]">Combined Total</span>
          <span className="text-2xl font-extrabold text-[#2C1810]">
            ₹{totalPrice.toLocaleString("en-IN")}
          </span>
        </div>

        <button
          type="button"
          disabled={isAdding || selectedItems.length === 0}
          onClick={() => void handleAddAll()}
          className="w-full h-12 rounded-xl bg-[#2C1810] hover:bg-[#2C1810] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isAdding ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Adding Look...</span>
            </>
          ) : (
            <>
              <ShoppingBag className="h-4 w-4" />
              <span>Add all to cart</span>
            </>
          )}
        </button>

        {feedback && (
          <p className="text-xs font-medium text-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </p>
        )}
      </aside>
    </div>
  );
}
