"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Maximize2,
  ShoppingBag,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ZoomIn,
} from "lucide-react";
import type {
  ProductColorOption,
  ProductImage,
  ProductVariant,
} from "@/lib/data/products";
import { SkeletonImage } from "@/components/ui/skeleton-image";

interface ProductGalleryProps {
  images: ProductImage[];
  productName: string;
  selectedVariantImage?: string | null;
  selectedColor?: string | null;
  productColors?: ProductColorOption[];
  variants?: ProductVariant[];
  discountPercent?: number | null;
  isTopSeller?: boolean;
}

export function ProductGallery({
  images,
  productName,
  selectedVariantImage,
  selectedColor,
  productColors = [],
  variants = [],
  discountPercent,
  isTopSeller = false,
}: ProductGalleryProps) {
  const sortedImages = useMemo(
    () =>
      [...images].sort(
        (a, b) => (a.display_order || 0) - (b.display_order || 0)
      ),
    [images]
  );

  // Strict colour-to-image filtering: show ONLY matching colour photos + coverUrl, excluding other colours' photos & covers
  const galleryList = useMemo(() => {
    const cleanColor = selectedColor?.trim().toLowerCase() || "";
    if (!cleanColor) {
      const allUrls = Array.from(
        new Set(sortedImages.map((img) => img.image_url).filter(Boolean))
      );
      if (selectedVariantImage && !allUrls.includes(selectedVariantImage)) {
        return [selectedVariantImage, ...allUrls];
      }
      return allUrls;
    }

    const otherColorCoverUrls = new Set<string>();
    let selectedColorCoverUrl: string | null = null;

    for (const c of productColors) {
      const cname = c.name?.trim().toLowerCase();
      const curl = c.image_url?.trim();
      if (!cname || !curl) continue;
      if (cname === cleanColor) {
        if (!selectedColorCoverUrl) selectedColorCoverUrl = curl;
      } else {
        otherColorCoverUrls.add(curl);
      }
    }

    for (const v of variants) {
      const vname = v.color_name?.trim().toLowerCase();
      const vurl = v.image_url?.trim();
      if (!vname || !vurl) continue;
      if (vname === cleanColor) {
        if (!selectedColorCoverUrl) selectedColorCoverUrl = vurl;
      } else {
        otherColorCoverUrls.add(vurl);
      }
    }

    const exactMatches = sortedImages.filter(
      (img) =>
        img.color_name?.trim().toLowerCase() === cleanColor &&
        !otherColorCoverUrls.has(img.image_url)
    );

    const urls: string[] = [];
    if (selectedColorCoverUrl) {
      urls.push(selectedColorCoverUrl);
    }
    for (const img of exactMatches) {
      if (img.image_url && !urls.includes(img.image_url)) {
        urls.push(img.image_url);
      }
    }

    if (urls.length > 0) {
      return urls;
    }

    // Fallback only if selected colour has zero dedicated photos or coverUrl
    const untagged = sortedImages
      .filter(
        (img) =>
          (!img.color_name || img.color_name.trim() === "") &&
          !otherColorCoverUrls.has(img.image_url)
      )
      .map((img) => img.image_url)
      .filter(Boolean);

    if (untagged.length > 0) {
      return Array.from(new Set(untagged));
    }

    const nonOther = sortedImages
      .filter(
        (img) =>
          (!img.color_name || img.color_name.trim().toLowerCase() === cleanColor) &&
          !otherColorCoverUrls.has(img.image_url)
      )
      .map((img) => img.image_url)
      .filter(Boolean);

    return nonOther.length > 0
      ? Array.from(new Set(nonOther))
      : Array.from(new Set(sortedImages.map((img) => img.image_url).filter(Boolean)));
  }, [sortedImages, selectedColor, productColors, variants, selectedVariantImage]);

  const initialImage = galleryList[0] || null;

  const [selectedImage, setSelectedImage] = useState<string | null>(initialImage);
  const [isTapZoomed, setIsTapZoomed] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [activeLightboxIndex, setActiveLightboxIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const thumbRailRef = useRef<HTMLDivElement>(null);

  // Reset to first photo of the active colour when selectedColor changes
  useEffect(() => {
    setSelectedImage(initialImage);
    setIsTapZoomed(false);
  }, [selectedColor, initialImage]);

  // Sync when a variant image is explicitly provided
  useEffect(() => {
    if (selectedVariantImage) {
      setSelectedImage(selectedVariantImage);
      setIsTapZoomed(false);
    }
  }, [selectedVariantImage]);

  const activeImageUrl =
    selectedImage && galleryList.includes(selectedImage)
      ? selectedImage
      : galleryList[0] || null;
  const activeIndex = Math.max(0, galleryList.indexOf(activeImageUrl || ""));

  const openLightbox = (imgUrl: string | null) => {
    if (!imgUrl) return;
    const idx = galleryList.indexOf(imgUrl);
    setActiveLightboxIndex(idx >= 0 ? idx : 0);
    setIsLightboxOpen(true);
  };

  const selectByIndex = (nextIdx: number) => {
    if (galleryList.length === 0) return;
    const wrapped = (nextIdx + galleryList.length) % galleryList.length;
    setSelectedImage(galleryList[wrapped]);
    setIsTapZoomed(false);
  };

  const nextLightbox = () => {
    setActiveLightboxIndex((prev) => (prev + 1) % galleryList.length);
  };

  const prevLightbox = () => {
    setActiveLightboxIndex(
      (prev) => (prev - 1 + galleryList.length) % galleryList.length
    );
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (galleryList.length <= 1) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (galleryList.length <= 1 || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 40) {
      selectByIndex(delta < 0 ? activeIndex + 1 : activeIndex - 1);
    }
  };

  const scrollThumbRailDown = () => {
    if (!thumbRailRef.current) return;
    thumbRailRef.current.scrollBy({ top: 180, behavior: "smooth" });
  };

  const hasMultipleImages = galleryList.length > 1;

  return (
    <div className="flex flex-col-reverse md:flex-row gap-3.5 w-full">
      {/* Left Vertical Thumbnail Rail (horizontal strip on mobile < md) */}
      {hasMultipleImages && (
        <div className="flex md:flex-col items-center gap-2 shrink-0 md:w-16 lg:w-20">
          <div
            ref={thumbRailRef}
            className="flex md:flex-col gap-2.5 overflow-x-auto md:overflow-x-visible md:overflow-y-auto md:max-h-[420px] scrollbar-none pb-1 md:pb-0 w-full"
            role="list"
            aria-label="Product gallery thumbnails"
          >
            {galleryList.map((imgUrl, index) => {
              const isSelected = activeImageUrl === imgUrl;
              return (
                <button
                  key={`${imgUrl}-${index}`}
                  type="button"
                  onClick={() => {
                    setSelectedImage(imgUrl);
                    setIsTapZoomed(false);
                  }}
                  aria-label={`View ${productName} image ${index + 1}`}
                  aria-current={isSelected ? "true" : undefined}
                  className={`relative aspect-square w-16 md:w-full rounded-lg overflow-hidden transition-all shrink-0 cursor-pointer bg-[#FAF4E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47] ${
                    isSelected
                      ? "border-2 border-[#2C1810] ring-2 ring-[#D49B38]/40 opacity-100"
                      : "border border-[#D49B38]/40 hover:border-[#2C1810]/60 opacity-80 hover:opacity-100"
                  }`}
                >
                  <SkeletonImage
                    src={imgUrl}
                    alt={`${productName} view ${index + 1}`}
                    fill
                    className="object-cover"
                    sizes="80px"
                    loading="lazy"
                  />
                </button>
              );
            })}
          </div>

          {galleryList.length > 5 && (
            <button
              type="button"
              onClick={scrollThumbRailDown}
              aria-label="Scroll thumbnails down"
              className="hidden md:flex h-7 w-7 rounded-full border border-[#D49B38]/50 bg-[#FAF4E8] hover:bg-[#F3E5CC] text-[#2C1810] items-center justify-center shadow-xs transition-colors cursor-pointer shrink-0"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main Image Stage + Centered Photo Counter */}
      <div className="flex-1 flex flex-col items-center min-w-0">
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative w-full h-[60dvh] sm:h-[68vh] lg:h-[74vh] max-h-[80dvh] md:max-h-[80vh] flex items-center justify-center rounded-xl overflow-hidden border border-[#D49B38]/30 bg-white shadow-[0_12px_36px_rgba(59,36,22,0.06)] group select-none"
        >
          {activeImageUrl ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth < 768) {
                    setIsTapZoomed((prev) => !prev);
                  } else {
                    openLightbox(activeImageUrl);
                  }
                }}
                aria-label="Zoom or open enlarged view"
                className="relative w-full h-full flex items-center justify-center cursor-zoom-in"
              >
                <SkeletonImage
                  src={activeImageUrl}
                  alt={productName}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className={`object-contain p-2 transition-transform duration-300 ${
                    isTapZoomed ? "scale-125" : "scale-100"
                  }`}
                />
              </button>

              {/* Editorial Badges */}
              <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 flex flex-col gap-1.5">
                {isTopSeller && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#2C1810] text-[#FAF4E8] text-[10px] font-bold uppercase tracking-wider shadow-xs">
                    Bestseller
                  </span>
                )}
                {discountPercent && discountPercent > 0 ? (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#9E2A47] text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                    {discountPercent}% OFF
                  </span>
                ) : null}
              </div>

              {/* Prev / Next Arrows */}
              {hasMultipleImages && (
                <>
                  <button
                    type="button"
                    onClick={() => selectByIndex(activeIndex - 1)}
                    aria-label="Previous product photo"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-white/90 border border-[#D49B38]/40 flex items-center justify-center text-[#2C1810] shadow-xs sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[#FAF4E8]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectByIndex(activeIndex + 1)}
                    aria-label="Next product photo"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-white/90 border border-[#D49B38]/40 flex items-center justify-center text-[#2C1810] shadow-xs sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[#FAF4E8]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}

              <div className="absolute bottom-3.5 right-3.5 z-10 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsTapZoomed((prev) => !prev)}
                  aria-label="Toggle zoom"
                  className="md:hidden h-9 w-9 rounded-full bg-[#FFFFFF]/90 backdrop-blur-xs border border-[#E6D8C0] flex items-center justify-center text-[#2C1810] shadow-xs cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openLightbox(activeImageUrl)}
                  className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-[#FFFFFF]/90 backdrop-blur-xs border border-[#E6D8C0] flex items-center justify-center text-[#2C1810] shadow-xs opacity-90 sm:opacity-0 sm:translate-y-1.5 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-300 hover:bg-[#2C1810] hover:text-[#FFFFFF] hover:border-[#2C1810] cursor-pointer"
                  aria-label="Open enlarged lightbox view"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#FAF4E8] text-[#261A14]">
              <ShoppingBag className="h-16 w-16 opacity-30 stroke-[1.5]" />
            </div>
          )}
        </div>

        {/* Centered Photo Counter Below Main Image */}
        {galleryList.length > 0 && (
          <p className="mt-2.5 text-center text-xs font-medium text-[#2C1810]/70 font-sans tabular-nums">
            {activeIndex + 1}/{galleryList.length}
          </p>
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      {isLightboxOpen && galleryList.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-2 sm:p-4 animate-in fade-in duration-200">
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-3 right-3 sm:top-6 sm:right-6 p-2 sm:p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer z-50"
            aria-label="Close fullscreen view"
          >
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>

          {galleryList.length > 1 && (
            <>
              <button
                type="button"
                onClick={prevLightbox}
                className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 p-2 sm:p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer z-50"
                aria-label="Previous image"
              >
                <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>

              <button
                type="button"
                onClick={nextLightbox}
                className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 p-2 sm:p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer z-50"
                aria-label="Next image"
              >
                <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </>
          )}

          <div className="relative h-[85vh] w-[85vw] max-w-4xl max-h-[900px]">
            <SkeletonImage
              src={galleryList[activeLightboxIndex]}
              alt={`${productName} enlarged view`}
              fill
              className="object-contain"
              sizes="90vw"
            />
          </div>

          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/80 text-xs font-semibold px-4 py-1.5 rounded-full bg-white/10">
            {activeLightboxIndex + 1} / {galleryList.length}
          </div>
        </div>
      )}
    </div>
  );
}
