"use client";

import { useState, useRef } from "react";
import { Maximize2, ShoppingBag, X, ChevronLeft, ChevronRight, ZoomIn } from "lucide-react";
import type { ProductImage } from "@/lib/data/products";
import { SkeletonImage } from "@/components/ui/skeleton-image";

interface ProductGalleryProps {
  images: ProductImage[];
  productName: string;
  selectedVariantImage?: string | null;
  discountPercent?: number | null;
  isTopSeller?: boolean;
}

const MAX_GALLERY_IMAGES = 7;

export function ProductGallery({
  images,
  productName,
  selectedVariantImage,
  discountPercent,
  isTopSeller = false,
}: ProductGalleryProps) {
  const sortedImages = [...images]
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
    .slice(0, MAX_GALLERY_IMAGES);

  const initialImage =
    sortedImages.find((img) => img.is_primary)?.image_url ||
    sortedImages[0]?.image_url ||
    null;

  const [selectedImage, setSelectedImage] = useState<string | null>(initialImage);
  const [prevVariantImage, setPrevVariantImage] = useState<string | null | undefined>(
    selectedVariantImage
  );
  const [isTapZoomed, setIsTapZoomed] = useState(false);

  if (selectedVariantImage !== prevVariantImage) {
    setPrevVariantImage(selectedVariantImage);
    if (selectedVariantImage) {
      setSelectedImage(selectedVariantImage);
      setIsTapZoomed(false);
    }
  }

  // Up to 7 images without duplicate entries
  const baseList = sortedImages.map((img) => img.image_url);
  const galleryList =
    selectedVariantImage && !baseList.includes(selectedVariantImage)
      ? [selectedVariantImage, ...baseList].slice(0, MAX_GALLERY_IMAGES)
      : baseList;

  const activeImageUrl = selectedImage || initialImage;
  const activeIndex = Math.max(0, galleryList.indexOf(activeImageUrl || ""));
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [activeLightboxIndex, setActiveLightboxIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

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

  const hasMultipleImages = galleryList.length > 1;

  return (
    <div className="flex flex-col-reverse sm:flex-row gap-4 w-full">
      {/* Thumbnails: only shown when 2+ real images exist (no empty placeholder slots) */}
      {hasMultipleImages && (
        <div
          className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto max-h-[560px] scrollbar-none pb-1 sm:pb-0 shrink-0"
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
                className={`relative h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden border transition-all shrink-0 cursor-pointer bg-[#FAF4E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47] ${
                  isSelected
                    ? "border-[#9E2A47] ring-2 ring-[#9E2A47]/25"
                    : "border-[#E6D8C0] hover:border-[#9E2A47]/60 opacity-75 hover:opacity-100"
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
      )}

      {/* Main Showcase Image (capped at 80vh so full deity/poshak fits in viewport) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative flex-1 w-full h-[65dvh] sm:h-[72vh] lg:h-[78vh] max-h-[80dvh] md:max-h-[80vh] flex items-center justify-center rounded-xl overflow-hidden border border-[#E6D8C0] bg-[#FFFDF8] shadow-[0_12px_36px_rgba(59,36,22,0.06)] group select-none"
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
              aria-label={
                isTapZoomed
                  ? `Reset zoom for ${productName}`
                  : `Zoom or open full view of ${productName}`
              }
              className="relative block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47]"
            >
              <SkeletonImage
                src={activeImageUrl}
                alt={productName}
                fill
                priority
                className={`w-full h-full max-h-[80dvh] md:max-h-[80vh] object-contain object-center transition-transform duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                  isTapZoomed
                    ? "scale-[1.35]"
                    : "md:group-hover:scale-[1.04]"
                }`}
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 40vw"
              />
            </button>

            {/* Minimal Boutique Badges */}
            <div className="absolute top-3.5 left-3.5 flex flex-col gap-1.5 z-10 pointer-events-none">
              {discountPercent && discountPercent > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#2C1810]/90 backdrop-blur-xs px-3 py-1 text-[11px] font-medium text-[#FFFFFF] tracking-wide shadow-xs">
                  Save {discountPercent}%
                </span>
              )}
              {isTopSeller && (
                <span className="inline-flex items-center rounded-full bg-[#FFFFFF]/92 backdrop-blur-xs border border-[#E6D8C0] text-[#9E2A47] font-medium px-3 py-1 text-[11px] tracking-wide shadow-xs">
                  Collector&apos;s Favourite
                </span>
              )}
            </div>

            {/* Mobile Swipe Prev/Next & Image Counter */}
            {hasMultipleImages && (
              <>
                <span className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 rounded-full bg-[#FFFFFF]/90 backdrop-blur-xs border border-[#E6D8C0] px-2.5 py-1 text-[11px] font-medium text-[#2C1810]">
                  {activeIndex + 1} / {galleryList.length}
                </span>
                <button
                  type="button"
                  onClick={() => selectByIndex(activeIndex - 1)}
                  aria-label="Previous product photo"
                  className="sm:hidden absolute left-2.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white/85 border border-[#E6D8C0] flex items-center justify-center text-[#2C1810] shadow-xs"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => selectByIndex(activeIndex + 1)}
                  aria-label="Next product photo"
                  className="sm:hidden absolute right-2.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white/85 border border-[#E6D8C0] flex items-center justify-center text-[#2C1810] shadow-xs"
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
