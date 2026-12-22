"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Check, Heart, Loader2, Plus, ShoppingBag, X } from "lucide-react";
import type { ShringarCombo, ShringarComboItem } from "@/lib/data/shringar-combos";
import { useCart } from "@/components/cart/cart-context";
import { useLovedProducts } from "@/components/loved/loved-context";
import { emitAppToast } from "@/components/cart/cart-toast";

interface ShopTheComboSectionProps {
  combos: ShringarCombo[];
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function HotspotCanvas({
  combo,
  highlightedItemId,
  onHoverItem,
  onSelectItem,
  onClose,
  compactMobile = false,
}: {
  combo: ShringarCombo;
  highlightedItemId: string | null;
  onHoverItem: (itemId: string | null) => void;
  onSelectItem: (itemId: string) => void;
  onClose: () => void;
  compactMobile?: boolean;
}) {
  return (
    <div
      className={`relative w-full overflow-hidden bg-[#E6D8C0] ${
        compactMobile ? "aspect-[4/5] max-h-[420px]" : "h-full"
      }`}
    >
      <Image
        src={combo.image_url}
        alt={combo.title}
        fill
        sizes={compactMobile ? "100vw" : "(max-width: 1280px) 58vw, 720px"}
        unoptimized={
          combo.image_url.startsWith("http") ||
          combo.image_url.startsWith("blob:") ||
          combo.image_url.startsWith("data:")
        }
        className="object-cover w-full h-full"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 via-black/15 to-transparent"
      />

      {/* Top-left subtle close (×) button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Collapse combo view"
        className="absolute top-3.5 left-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/92 text-stone-800 border border-stone-200/80 shadow-sm hover:bg-white hover:text-[#2C1810] transition-colors cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Bottom-left subtle look title */}
      <div className="pointer-events-none absolute bottom-3.5 left-4 right-4 z-10 flex items-end justify-between gap-2 text-white">
        <div className="min-w-0">
          <span className="block text-[10px] uppercase tracking-[0.2em] text-amber-200 font-semibold">
            Complete Look
          </span>
          <p className="font-serif text-lg sm:text-xl font-medium leading-snug truncate drop-shadow-sm">
            {combo.title}
          </p>
        </div>
      </div>

      {/* Interactive Hotspot Pins */}
      {combo.items.map((item) => {
        const isHighlighted = highlightedItemId === item.id;
        const alignRightSide = item.hotspot_x > 62;
        const placePillBelow = item.hotspot_y < 24;

        return (
          <div
            key={item.id}
            style={{
              left: `${item.hotspot_x}%`,
              top: `${item.hotspot_y}%`,
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 ${
              isHighlighted ? "z-30" : "z-20"
            }`}
          >
            <button
              type="button"
              onMouseEnter={() => onHoverItem(item.id)}
              onMouseLeave={() => onHoverItem(null)}
              onFocus={() => onHoverItem(item.id)}
              onBlur={() => onHoverItem(null)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectItem(item.id);
              }}
              aria-label={`Highlight ${item.custom_label || item.product_name}`}
              className={`relative flex items-center justify-center w-4 h-4 rounded-full bg-white shadow-md cursor-pointer transition-all duration-200 hover:scale-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47] ${
                isHighlighted
                  ? "scale-125 ring-4 ring-[#9E2A47]/80"
                  : "ring-4 ring-white/45"
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-white/75 animate-ping"
              />
              <span
                aria-hidden="true"
                className="relative block w-2 h-2 rounded-full bg-[#2C1810]/80"
              />
            </button>

            {/* Floating Compact Price & Name Pill when Hovered/Tapped */}
            {isHighlighted && (
              <Link
                href={`/shop/product/${item.product_slug}`}
                onClick={(e) => e.stopPropagation()}
                className={`absolute ${
                  alignRightSide ? "right-6" : "left-6"
                } ${
                  placePillBelow ? "top-0" : "top-1/2 -translate-y-1/2"
                } w-max max-w-[190px] rounded-lg bg-white/95 backdrop-blur-md border border-amber-200 px-3 py-1.5 shadow-lg text-left pointer-events-auto animate-in fade-in zoom-in-95 duration-150`}
              >
                <p className="text-[11px] font-serif font-semibold text-stone-900 truncate">
                  {item.custom_label || item.product_name}
                </p>
                <p className="text-[11px] font-sans font-bold text-[#2C1810]">
                  {formatInr(item.product_price)}
                </p>
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ComboItemsPanel({
  combo,
  highlightedItemId,
  onHoverItem,
}: {
  combo: ShringarCombo;
  highlightedItemId: string | null;
  onHoverItem: (itemId: string | null) => void;
}) {
  const { incrementItem, addMultipleItems, getItemQuantity, isBusy } = useCart();
  const { addLovedBatch, isLoved, hydrated } = useLovedProducts();
  const [isAddingAll, setIsAddingAll] = useState(false);

  const totalPrice = useMemo(
    () => combo.items.reduce((sum, item) => sum + item.product_price, 0),
    [combo.items]
  );

  const allWishlisted =
    hydrated &&
    combo.items.length > 0 &&
    combo.items.every((item) => isLoved(item.product_id));

  const availableItems = useMemo(
    () => combo.items.filter((item) => item.product_stock > 0),
    [combo.items]
  );

  const handleAddSingle = async (
    e: React.MouseEvent,
    item: ShringarComboItem
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (item.product_stock <= 0) {
      emitAppToast({
        type: "warning",
        message: "This item is currently out of stock.",
        productName: item.product_name,
      });
      return;
    }
    await incrementItem(item.product_id, item.product_name, item.product_stock);
  };

  const handleAddAllToBag = async () => {
    if (isAddingAll) return;
    if (availableItems.length === 0) {
      emitAppToast({
        type: "warning",
        message: "All items in this combo are currently out of stock.",
      });
      return;
    }

    setIsAddingAll(true);
    try {
      await addMultipleItems(
        availableItems.map((it) => ({
          productId: it.product_id,
          productName: it.product_name,
          maxStock: it.product_stock,
        }))
      );
    } finally {
      setIsAddingAll(false);
    }
  };

  const handleWishlistAll = () => {
    const ids = combo.items.map((it) => it.product_id);
    const addedCount = addLovedBatch(ids);
    if (addedCount > 0) {
      emitAppToast({
        type: "success",
        message: `Saved ${addedCount} ${addedCount === 1 ? "item" : "items"} to your wishlist!`,
        productName: combo.title,
      });
    } else {
      emitAppToast({
        type: "info",
        message: "All items in this combo are already in your wishlist.",
        productName: combo.title,
      });
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white">
      {/* Header */}
      <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-stone-200 shrink-0">
        <h3 className="text-xl font-serif text-stone-900">Items in this look</h3>
        {combo.subtitle ? (
          <p className="text-xs text-stone-500 mt-0.5 line-clamp-1">{combo.subtitle}</p>
        ) : null}
      </div>

      {/* Scrollable Individual Products List */}
      <div className="flex-1 overflow-y-auto divide-y divide-stone-100 px-5 sm:px-6 min-h-0">
        {combo.items.map((item) => {
          const isHighlighted = highlightedItemId === item.id;
          const qtyInCart = getItemQuantity(item.product_id);
          const itemBusy = isBusy(item.product_id);
          const outOfStock = item.product_stock <= 0;

          return (
            <div
              key={item.id}
              onMouseEnter={() => onHoverItem(item.id)}
              onMouseLeave={() => onHoverItem(null)}
              onClick={() => onHoverItem(isHighlighted ? null : item.id)}
              className={`-mx-2 px-2 py-3.5 flex items-center justify-between gap-3.5 rounded-lg transition-colors cursor-pointer ${
                isHighlighted ? "bg-amber-50/80" : "hover:bg-stone-50/70"
              }`}
            >
              {/* Left: Item Title, Role/Size, Live ₹ Price, Quick-Add + */}
              <div className="min-w-0 flex-1 space-y-1">
                {item.custom_label ? (
                  <span className="inline-block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9E2A47]">
                    {item.custom_label}
                  </span>
                ) : null}

                <Link
                  href={`/shop/product/${item.product_slug}`}
                  onClick={(e) => e.stopPropagation()}
                  className="block font-serif text-sm sm:text-[15px] font-medium text-stone-900 hover:text-[#2C1810] transition-colors line-clamp-2 leading-snug"
                >
                  {item.product_name}
                </Link>

                {(item.size_info || item.product_size_label) && (
                  <p className="text-[11px] text-stone-500 truncate">
                    {item.size_info || `Size: ${item.product_size_label}`}
                  </p>
                )}

                <div className="flex items-center gap-2.5 pt-0.5">
                  <span className="text-sm font-semibold text-stone-900 tabular-nums">
                    {formatInr(item.product_price)}
                  </span>

                  <button
                    type="button"
                    disabled={itemBusy || outOfStock}
                    onClick={(e) => handleAddSingle(e, item)}
                    title={
                      outOfStock
                        ? "Out of stock"
                        : qtyInCart > 0
                          ? `In bag (${qtyInCart}) — click to add another`
                          : `Add ${item.product_name} to bag`
                    }
                    aria-label={`Quick add ${item.product_name} to bag`}
                    className={`inline-flex h-6 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                      outOfStock
                        ? "px-2 border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed"
                        : qtyInCart > 0
                          ? "px-2 border-emerald-600/35 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "w-6 border-amber-300 bg-[#FAF4E8] text-[#2C1810] hover:bg-[#2C1810] hover:text-white"
                    }`}
                  >
                    {itemBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : outOfStock ? (
                      <span>Sold out</span>
                    ) : qtyInCart > 0 ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Check className="h-3 w-3" />
                        <span>{qtyInCart}</span>
                      </span>
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Right: Crisp Product Thumbnail (w-16 h-20) */}
              <Link
                href={`/shop/product/${item.product_slug}`}
                onClick={(e) => e.stopPropagation()}
                className="relative w-16 h-20 shrink-0 rounded overflow-hidden bg-[#E6D8C0] border border-stone-200/80"
              >
                {item.product_image_url ? (
                  <Image
                    src={item.product_image_url}
                    alt={item.product_name}
                    fill
                    sizes="64px"
                    unoptimized={
                      item.product_image_url.startsWith("http") ||
                      item.product_image_url.startsWith("blob:") ||
                      item.product_image_url.startsWith("data:")
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-stone-400">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                )}
              </Link>
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="px-5 sm:px-6 py-4 border-t border-stone-200 bg-white shrink-0 space-y-3">
        <div className="text-center">
          <span className="block text-[10px] uppercase tracking-[0.18em] text-stone-500">
            Complete Ensemble ({combo.items.length} pieces)
          </span>
          <span className="text-lg font-bold text-stone-900 tabular-nums">
            {formatInr(totalPrice)}
          </span>
        </div>

        <div className="flex items-stretch gap-2.5">
          <button
            type="button"
            disabled={isAddingAll || availableItems.length === 0}
            onClick={handleAddAllToBag}
            className="flex-1 bg-[#2C1810] hover:bg-[#3E2216] disabled:opacity-50 text-[#FAF4E8] text-xs font-semibold uppercase tracking-wider py-3.5 px-4 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            {isAddingAll ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Adding...</span>
              </>
            ) : (
              <span>ADD ALL TO BAG</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleWishlistAll}
            className="flex-1 border border-[#9E2A47] hover:bg-[#E6D8C0]/30 text-[#9E2A47] text-xs font-semibold uppercase tracking-wider py-3.5 px-4 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                allWishlisted ? "fill-[#2C1810] text-[#2C1810]" : ""
              }`}
            />
            <span>{allWishlisted ? "WISH LISTED" : "WISH LIST ALL"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShopTheComboSection({ combos }: ShopTheComboSectionProps) {
  const [activeComboId, setActiveComboId] = useState<string | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  if (!Array.isArray(combos) || combos.length === 0) {
    return null;
  }

  const handleToggleCombo = (comboId: string) => {
    setHighlightedItemId(null);
    setActiveComboId((prev) => (prev === comboId ? null : comboId));
  };

  const activeMobileCombo = combos.find((c) => c.id === activeComboId) || null;

  return (
    <section
      id="shop-the-combo"
      aria-label="Shop the Combo"
      className="w-full bg-[#E6D8C0]/25 border-b border-[#E6D8C0]/60 py-14 sm:py-20"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top-Left Section Header */}
        <div className="mb-8 sm:mb-10 max-w-2xl text-left">
          <h2 className="font-serif text-3xl md:text-4xl font-medium tracking-tight text-stone-900">
            Shop <span className="italic font-normal">the</span> Combo
          </h2>
          <p className="text-sm text-stone-500 mt-1 font-sans">
            Complete handcrafted Thakur Ji ensembles — Mukut, Mala, Poshak &amp; Shringar styled together
          </p>
        </div>

        {/* DESKTOP VIEW (>= md): Horizontal Expanding Lookbook Accordion (hover to expand, reset on mouse leave) */}
        <div
          onMouseLeave={() => {
            setHighlightedItemId(null);
            setActiveComboId(null);
          }}
          className="hidden md:flex h-[540px] w-full overflow-hidden rounded-xl border border-[#9E2A47]/40 bg-white shadow-sm"
        >
          {combos.map((combo, index) => {
            const isExpanded = activeComboId === combo.id;
            const hasActiveSelection = activeComboId !== null;
            const widthOrFlexClass = isExpanded
              ? "flex-[5] min-w-[540px]"
              : hasActiveSelection
                ? "w-16 lg:w-20 shrink-0"
                : "flex-1";

            return (
              <div
                key={combo.id}
                onMouseEnter={() => {
                  if (activeComboId !== combo.id) {
                    setHighlightedItemId(null);
                    setActiveComboId(combo.id);
                  }
                }}
                className={`relative h-full transition-all duration-500 ease-out overflow-hidden border-r last:border-r-0 border-amber-200/60 ${widthOrFlexClass}`}
              >
                {isExpanded ? (
                  <div className="grid grid-cols-1 md:grid-cols-12 h-full w-full">
                    <div className="md:col-span-7 h-full min-h-0">
                      <HotspotCanvas
                        combo={combo}
                        highlightedItemId={highlightedItemId}
                        onHoverItem={setHighlightedItemId}
                        onSelectItem={(itemId) =>
                          setHighlightedItemId((prev) => (prev === itemId ? null : itemId))
                        }
                        onClose={() => {
                          setHighlightedItemId(null);
                          setActiveComboId(null);
                        }}
                      />
                    </div>
                    <div className="md:col-span-5 h-full min-h-0">
                      <ComboItemsPanel
                        combo={combo}
                        highlightedItemId={highlightedItemId}
                        onHoverItem={setHighlightedItemId}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleCombo(combo.id)}
                    aria-expanded={false}
                    aria-label={`Open ${combo.title} combo look`}
                    className="group relative block h-full w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#9E2A47]"
                  >
                    <Image
                      src={combo.image_url}
                      alt={combo.title}
                      fill
                      sizes={hasActiveSelection ? "80px" : "25vw"}
                      unoptimized={
                        combo.image_url.startsWith("http") ||
                        combo.image_url.startsWith("blob:") ||
                        combo.image_url.startsWith("data:")
                      }
                      className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent transition-opacity duration-300 group-hover:from-black/80"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-4 flex flex-col justify-end">
                      {!hasActiveSelection && (
                        <span className="text-xs font-serif font-medium text-white/90 truncate mb-1 opacity-0 translate-y-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-y-0">
                          {combo.title}
                        </span>
                      )}
                      <span
                        className={`text-3xl font-light text-white/95 leading-none tabular-nums ${
                          hasActiveSelection ? "text-center w-full block" : ""
                        }`}
                      >
                        {index + 1}
                      </span>
                    </div>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* MOBILE VIEW (< md): Swipeable Cards + Stacked Hotspot & Items Drawer */}
        <div className="md:hidden space-y-5">
          {!activeMobileCombo ? (
            <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2">
              {combos.map((combo, index) => (
                <button
                  key={combo.id}
                  type="button"
                  onClick={() => handleToggleCombo(combo.id)}
                  className="group relative w-[78%] min-[420px]:w-[68%] h-[380px] shrink-0 snap-center overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-sm text-left cursor-pointer"
                >
                  <Image
                    src={combo.image_url}
                    alt={combo.title}
                    fill
                    sizes="78vw"
                    unoptimized={
                      combo.image_url.startsWith("http") ||
                      combo.image_url.startsWith("blob:") ||
                      combo.image_url.startsWith("data:")
                    }
                    className="object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-[0.18em] text-amber-200 font-semibold">
                        Tap to Explore ({combo.items.length} items)
                      </span>
                      <p className="font-serif text-lg font-medium text-white truncate">
                        {combo.title}
                      </p>
                    </div>
                    <span className="text-3xl font-light text-white/95 leading-none shrink-0">
                      {index + 1}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-sm">
              <HotspotCanvas
                combo={activeMobileCombo}
                highlightedItemId={highlightedItemId}
                onHoverItem={setHighlightedItemId}
                onSelectItem={(itemId) =>
                  setHighlightedItemId((prev) => (prev === itemId ? null : itemId))
                }
                onClose={() => {
                  setHighlightedItemId(null);
                  setActiveComboId(null);
                }}
                compactMobile
              />

              <div className="max-h-[460px] flex flex-col">
                <ComboItemsPanel
                  combo={activeMobileCombo}
                  highlightedItemId={highlightedItemId}
                  onHoverItem={setHighlightedItemId}
                />
              </div>

              {combos.length > 1 && (
                <div className="flex items-center justify-center gap-2 px-4 py-3 bg-transparent border-t border-amber-200/70">
                  {combos.map((c, idx) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setHighlightedItemId(null);
                        setActiveComboId(c.id);
                      }}
                      className={`h-8 min-w-[32px] px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        c.id === activeMobileCombo.id
                          ? "bg-[#2C1810] text-white"
                          : "bg-white border border-amber-200 text-stone-700"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
