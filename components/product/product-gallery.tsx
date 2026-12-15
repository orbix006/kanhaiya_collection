"use client";

import { useState } from "react";
import { Maximize2, ShoppingBag, X, ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductImage } from "@/lib/data/products";
import { SkeletonImage } from "@/components/ui/skeleton-image";

interface ProductGalleryProps {
  images: ProductImage[];
  productName: string;
  selectedVariantImage?: string | null;
  discountPercent?: number | null;
  isTopSeller?: boolean;
}

export function ProductGallery({
  images,
  productName,
  selectedVariantImage,
  discountPercent,
  isTopSeller = false,
}: ProductGalleryProps) {
  // Sort images so primary comes first or display_order
  const sortedImages = [...images].sort(
    (a, b) => (a.display_order || 0) - (b.display_order || 0)
  );

  const initialImage =
    sortedImages.find((img) => img.is_primary)?.image_url ||
    sortedImages[0]?.image_url ||
    null;

  const [selectedImage, setSelectedImage] = useState<string | null>(initialImage);
  const [prevVariantImage, setPrevVariantImage] = useState<string | null | undefined>(selectedVariantImage);

  if (selectedVariantImage !== prevVariantImage) {
    setPrevVariantImage(selectedVariantImage);
    if (selectedVariantImage) {
      setSelectedImage(selectedVariantImage);
    }
  }

  const activeImageUrl = selectedImage || initialImage;
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [activeLightboxIndex, setActiveLightboxIndex] = useState(0);

  // Gallery list for lightbox
  const galleryList = sortedImages.map((img) => img.image_url);
  if (selectedVariantImage && !galleryList.includes(selectedVariantImage)) {
    galleryList.unshift(selectedVariantImage);
  }

  const openLightbox = (imgUrl: string | null) => {
    if (!imgUrl) return;
    const idx = galleryList.indexOf(imgUrl);
    setActiveLightboxIndex(idx >= 0 ? idx : 0);
    setIsLightboxOpen(true);
  };

  const nextLightbox = () => {
    setActiveLightboxIndex((prev) => (prev + 1) % galleryList.length);
  };

  const prevLightbox = () => {
    setActiveLightboxIndex(
      (prev) => (prev - 1 + galleryList.length) % galleryList.length
    );
  };

  return (
    <div className="flex flex-col-reverse sm:flex-row gap-4 w-full">
      {/* Thumbnails list (vertical on desktop, horizontal on mobile) */}
      {galleryList.length > 1 && (
        <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto max-h-[560px] scrollbar-none pb-1 sm:pb-0 shrink-0">
          {galleryList.map((imgUrl, index) => {
            const isSelected = activeImageUrl === imgUrl;
            return (
              <button
                key={`${imgUrl}-${index}`}
                type="button"
                onClick={() => setSelectedImage(imgUrl)}
                aria-label={`View ${productName} image ${index + 1}`}
                className={`relative h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden border transition-all shrink-0 cursor-pointer bg-[#FAF5EB] ${
                  isSelected
                    ? "border-[#C8891A] ring-2 ring-[#C8891A]/25"
                    : "border-[#E8DCC8] hover:border-[#C8891A]/60 opacity-75 hover:opacity-100"
                }`}
              >
                <SkeletonImage
                  src={imgUrl}
                  alt={`${productName} thumbnail ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="80px"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Main Showcase Image */}
      <div className="relative flex-1 aspect-[3/4] rounded-2xl sm:rounded-3xl overflow-hidden border border-[#E8DCC8] bg-[#FAF5EB] shadow-[0_12px_36px_rgba(59,36,22,0.06)] group">
        {activeImageUrl ? (
          <>
            <button
              type="button"
              onClick={() => openLightbox(activeImageUrl)}
              aria-label={`Open full view of ${productName}`}
              className="relative block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
            >
              <SkeletonImage
                src={activeImageUrl}
                alt={productName}
                fill
                priority
                className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:transform-none"
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 40vw"
              />
            </button>

            {/* Minimal Boutique Badges */}
            <div className="absolute top-3.5 left-3.5 flex flex-col gap-1.5 z-10 pointer-events-none">
              {discountPercent && discountPercent > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#3B2416]/90 backdrop-blur-xs px-3 py-1 text-[11px] font-medium text-[#FFFDF7] tracking-wide shadow-xs">
                  Save {discountPercent}%
                </span>
              )}
              {isTopSeller && (
                <span className="inline-flex items-center rounded-full bg-[#FFFDF7]/92 backdrop-blur-xs border border-[#E8DCC8] text-[#9A6612] font-medium px-3 py-1 text-[11px] tracking-wide shadow-xs">
                  Collector&apos;s Favourite
                </span>
              )}
            </div>

            {/* Subtle Image Counter & Lightbox Trigger */}
            {galleryList.length > 1 && (
              <span className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 rounded-full bg-[#FFFDF7]/90 backdrop-blur-xs border border-[#E8DCC8] px-2.5 py-1 text-[11px] font-medium text-[#3B2416]">
                {Math.max(1, galleryList.indexOf(activeImageUrl) + 1)} / {galleryList.length}
              </span>
            )}

            <button
              type="button"
              onClick={() => openLightbox(activeImageUrl)}
              className="absolute bottom-3.5 right-3.5 z-10 h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-[#FFFDF7]/90 backdrop-blur-xs border border-[#E8DCC8] flex items-center justify-center text-[#3B2416] shadow-xs opacity-90 sm:opacity-0 sm:translate-y-1.5 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-300 hover:bg-[#3B2416] hover:text-[#FFFDF7] hover:border-[#3B2416] cursor-pointer"
              aria-label="Enlarge image"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#FAF5EB] text-[#806B57]">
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
