import React from "react";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { isHeroResponsiveEnabled } from "@/lib/constants";

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col rounded-lg bg-white border border-[#ECE4D6] overflow-hidden">
      <div className="aspect-[4/5] w-full overflow-hidden">
        <Skeleton className="h-full w-full rounded-none" />
      </div>
      <div className="flex flex-1 flex-col items-center px-3 pt-3.5 pb-4 sm:px-5 sm:pt-4 sm:pb-5 space-y-2">
        <Skeleton className="h-2.5 w-16 rounded-md" />
        <Skeleton className="h-4 w-4/5 rounded-md" />
        <Skeleton className="h-4 w-3/5 rounded-md" />
        <div className="flex items-baseline justify-center gap-2 pt-1">
          <Skeleton className="h-4 w-14 rounded-md" />
          <Skeleton className="h-3 w-10 rounded-md" />
        </div>
        <div className="pt-2.5 mt-auto w-full flex justify-center">
          <Skeleton className="h-8 w-full max-w-[172px] rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function ProductCardSkeletonGrid({
  count = 8,
  columnsClass = "grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 xl:grid-cols-4",
  label = "Product grid placeholder",
}: {
  count?: number;
  columnsClass?: string;
  label?: string;
}) {
  return (
    <SkeletonRegion label={label} className={`grid ${columnsClass}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
    </SkeletonRegion>
  );
}

export function HeroBannerSkeleton() {
  const responsiveHero = isHeroResponsiveEnabled();
  return (
    <SkeletonRegion
      label="Collection banner placeholder"
      className="relative w-full overflow-hidden bg-[#F8F1E3]"
    >
      <div
        className={`relative w-full ${
          responsiveHero
            ? "aspect-[12/5] max-h-[75svh] md:aspect-[12/5] md:max-h-none lg:h-[70vh] lg:min-h-[500px] lg:max-h-[720px]"
            : "h-[240px] sm:h-[460px] md:h-[580px] lg:h-[75vh] lg:min-h-[540px] lg:max-h-[760px]"
        }`}
      >
        <Skeleton className="h-full w-full rounded-none" />
        <div className="absolute inset-0 container mx-auto max-w-7xl px-4 sm:px-10 lg:px-14 flex items-end sm:items-center pb-8 sm:pb-0">
          <div className="max-w-xl w-full space-y-3">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="h-8 sm:h-12 w-3/4 rounded-xl" />
            <Skeleton className="h-4 w-1/2 rounded-lg" />
            <Skeleton className="h-10 sm:h-11 w-36 rounded-full mt-2" />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function ProductRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section className="py-12 sm:py-16 bg-[#FFFDF7] border-b border-[#E8DCC8]/60">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-8 gap-3">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-28 rounded-md" />
            <Skeleton className="h-8 w-56 rounded-xl" />
          </div>
          <Skeleton className="h-4 w-28 rounded-md" />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: count }).map((_, idx) => (
            <ProductCardSkeleton key={idx} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function FestiveOfferSkeleton() {
  return (
    <section className="py-10 sm:py-20 bg-[#FDF8EE]/60 border-b border-[#E8DCC8]/60">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#E8DCC8] bg-[#FFFDF7] p-4 sm:p-8 lg:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E8DCC8]/60">
            <div className="space-y-2.5">
              <Skeleton className="h-6 w-44 rounded-full" />
              <Skeleton className="h-9 w-64 sm:w-80 rounded-xl" />
              <Skeleton className="h-4 w-72 rounded-md" />
            </div>
            <Skeleton className="h-10 w-36 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <ProductCardSkeleton key={idx} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function CategoriesSectionSkeleton() {
  return (
    <section className="py-12 sm:py-16 lg:py-20 bg-[#FFFDF7]">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-3">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-32 rounded-md" />
            <Skeleton className="h-9 w-52 rounded-xl" />
            <Skeleton className="h-4 w-72 rounded-md" />
          </div>
          <Skeleton className="h-4 w-36 rounded-md" />
        </div>
        <div className="divide-y divide-[#E8DCC8] rounded-2xl sm:rounded-3xl border border-[#E8DCC8] bg-white overflow-hidden">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between p-4 sm:p-5 gap-4">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-40 sm:w-52 rounded-md" />
                  <Skeleton className="h-3 w-56 sm:w-72 rounded-md" />
                </div>
              </div>
              <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TestimonialsSectionSkeleton() {
  return (
    <section className="py-12 sm:py-16 bg-[#FFF8EC]/50 border-t border-[#E8DCC8]/60">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <Skeleton className="h-4 w-32 rounded-full mx-auto" />
          <Skeleton className="h-9 w-64 rounded-xl mx-auto" />
          <Skeleton className="h-4 w-72 rounded-md mx-auto" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl border border-[#E8DCC8] bg-white p-6 space-y-4">
              <Skeleton className="h-4 w-24 rounded-md" />
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-full rounded-md" />
                <Skeleton className="h-3.5 w-5/6 rounded-md" />
                <Skeleton className="h-3.5 w-4/6 rounded-md" />
              </div>
              <div className="flex items-center gap-3 pt-2">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="space-y-1">
                  <Skeleton className="h-3.5 w-28 rounded-md" />
                  <Skeleton className="h-3 w-20 rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomePageSkeleton() {
  return (
    <SkeletonRegion
      label="Homepage section placeholder"
      className="flex flex-col min-h-screen bg-[#FFFDF7] w-full overflow-x-hidden"
    >
      <HeroBannerSkeleton />
      <ProductRowSkeleton count={4} />
      <ProductRowSkeleton count={4} />
      <FestiveOfferSkeleton />
      <CategoriesSectionSkeleton />
    </SkeletonRegion>
  );
}

export function ShopPageSkeleton() {
  return (
    <SkeletonRegion
      label="Catalog section placeholder"
      className="min-h-screen bg-[#FFFDF7] py-10 sm:py-16"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <Skeleton className="h-6 w-32 rounded-full mx-auto" />
          <Skeleton className="h-10 sm:h-12 w-72 rounded-2xl mx-auto" />
          <Skeleton className="h-4 w-80 max-w-full rounded-md mx-auto" />
        </div>

        <div className="mx-auto max-w-xl flex gap-2">
          <Skeleton className="h-10 flex-1 rounded-xl" />
          <Skeleton className="h-10 w-24 rounded-xl" />
        </div>

        <div className="flex flex-col lg:flex-row gap-8 items-start">
          <aside className="hidden lg:block w-64 shrink-0 rounded-2xl border border-[#E8DCC8] bg-white p-5 space-y-6">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5">
                <Skeleton className="h-4 w-28 rounded-md" />
                <Skeleton className="h-3.5 w-full rounded-md" />
                <Skeleton className="h-3.5 w-5/6 rounded-md" />
                <Skeleton className="h-3.5 w-4/6 rounded-md" />
              </div>
            ))}
          </aside>

          <div className="flex-1 w-full space-y-6">
            <div className="flex items-center justify-between gap-4">
              <Skeleton className="h-5 w-40 rounded-md" />
              <div className="flex gap-2">
                <Skeleton className="h-9 w-24 rounded-xl lg:hidden" />
                <Skeleton className="h-9 w-40 rounded-xl" />
              </div>
            </div>
            <ProductCardSkeletonGrid count={8} />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function CategoriesPageSkeleton() {
  return (
    <SkeletonRegion
      label="Loading sacred categories..."
      className="min-h-screen bg-[#FFFDF7] py-10 sm:py-16"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <Skeleton className="h-6 w-36 rounded-full mx-auto" />
          <Skeleton className="h-10 w-72 rounded-2xl mx-auto" />
          <Skeleton className="h-4 w-80 max-w-full rounded-md mx-auto" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E8DCC8] bg-white p-4">
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
          <Skeleton className="h-9 w-64 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-3 rounded-2xl border border-[#E8DCC8] bg-white p-4 space-y-3">
            {Array.from({ length: 7 }).map((_, idx) => (
              <Skeleton key={idx} className="h-9 w-full rounded-xl" />
            ))}
          </div>
          <div className="lg:col-span-9">
            <ProductCardSkeletonGrid
              count={6}
              columnsClass="grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3"
            />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function ProductDetailSkeleton() {
  return (
    <SkeletonRegion
      label="Loading product details..."
      className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12"
    >
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-4 w-64 rounded-md" />
        <Skeleton className="h-8 w-20 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
          <div className="flex sm:flex-col gap-3 shrink-0">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-18 w-18 sm:h-20 sm:w-20 rounded-xl" />
            ))}
          </div>
          <div className="flex-1 aspect-[3/4] rounded-3xl overflow-hidden border border-[#E8DCC8]">
            <Skeleton className="h-full w-full rounded-none" />
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6 rounded-3xl border border-[#E8DCC8] bg-white p-6">
          <div className="space-y-2.5">
            <Skeleton className="h-4 w-28 rounded-full" />
            <Skeleton className="h-8 w-5/6 rounded-xl" />
            <Skeleton className="h-4 w-40 rounded-md" />
          </div>
          <div className="flex items-baseline gap-3 py-3 border-y border-[#E8DCC8]/70">
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-5 w-20 rounded-md" />
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-4 w-24 rounded-md" />
            <div className="flex gap-2">
              <Skeleton className="h-9 w-20 rounded-xl" />
              <Skeleton className="h-9 w-20 rounded-xl" />
              <Skeleton className="h-9 w-20 rounded-xl" />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Skeleton className="h-12 w-28 rounded-xl" />
            <Skeleton className="h-12 flex-1 rounded-xl" />
          </div>
        </div>
      </div>

      <div className="pt-10 border-t border-[#E8DCC8]/70 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-3">
          <Skeleton className="h-4 w-32 rounded-md" />
          <Skeleton className="h-7 w-64 rounded-xl" />
          <Skeleton className="h-4 w-full rounded-md" />
          <Skeleton className="h-4 w-11/12 rounded-md" />
          <Skeleton className="h-4 w-4/5 rounded-md" />
        </div>
        <div className="rounded-2xl border border-[#E8DCC8] bg-white p-5 space-y-3">
          <Skeleton className="h-5 w-36 rounded-md" />
          <Skeleton className="h-4 w-full rounded-md" />
          <Skeleton className="h-4 w-5/6 rounded-md" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function SearchDropdownSkeleton() {
  return (
    <SkeletonRegion label="Searching catalog..." className="space-y-3 py-1">
      <div className="flex gap-2 px-1">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-6 w-28 rounded-full" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 p-2 rounded-xl">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-3.5 w-3/4 rounded-md" />
                <Skeleton className="h-3 w-1/2 rounded-md" />
              </div>
            </div>
            <Skeleton className="h-4 w-14 rounded-md shrink-0" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function CartPageSkeleton() {
  return (
    <SkeletonRegion
      label="Loading your shopping bag..."
      className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E8DCC8] pb-5">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52 rounded-xl" />
          <Skeleton className="h-4 w-36 rounded-md" />
        </div>
        <Skeleton className="h-8 w-28 rounded-xl" />
      </div>

      <Skeleton className="h-16 w-full rounded-2xl" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="flex gap-4 rounded-2xl border border-[#E8DCC8] bg-white p-4 sm:p-5"
            >
              <Skeleton className="h-24 w-24 sm:h-28 sm:w-28 rounded-xl shrink-0" />
              <div className="flex-1 space-y-3">
                <div className="flex justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-4 w-2/3 rounded-md" />
                    <Skeleton className="h-3.5 w-1/3 rounded-md" />
                  </div>
                  <Skeleton className="h-5 w-20 rounded-md shrink-0" />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <Skeleton className="h-9 w-28 rounded-xl" />
                  <Skeleton className="h-8 w-20 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4 rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-5">
          <Skeleton className="h-6 w-40 rounded-lg" />
          <div className="space-y-3">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-24 rounded-md" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
            <div className="flex justify-between">
              <Skeleton className="h-4 w-28 rounded-md" />
              <Skeleton className="h-4 w-14 rounded-md" />
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E8DCC8]">
              <Skeleton className="h-5 w-20 rounded-md" />
              <Skeleton className="h-6 w-24 rounded-md" />
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function CheckoutPageSkeleton() {
  return (
    <SkeletonRegion
      label="Loading secure checkout..."
      className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6"
    >
      <div className="flex items-center justify-between border-b border-[#E8DCC8] pb-5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28 rounded-md" />
          <Skeleton className="h-8 w-52 rounded-xl" />
        </div>
        <Skeleton className="h-8 w-32 rounded-full" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-5">
            <Skeleton className="h-6 w-48 rounded-lg" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 sm:col-span-2 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          </div>
          <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-4">
            <Skeleton className="h-6 w-48 rounded-lg" />
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-5">
          <Skeleton className="h-6 w-36 rounded-lg" />
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <Skeleton className="h-14 w-14 rounded-xl shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-3/4 rounded-md" />
                  <Skeleton className="h-3 w-1/3 rounded-md" />
                </div>
                <Skeleton className="h-4 w-14 rounded-md" />
              </div>
            ))}
          </div>
          <div className="space-y-2.5 pt-4 border-t border-[#E8DCC8]">
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-6 w-full rounded-md pt-2" />
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function AccountProfileSkeleton() {
  return (
    <SkeletonRegion
      label="Loading account profile..."
      className="container mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 space-y-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8DCC8]">
        <div className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-full shrink-0" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48 rounded-xl" />
            <Skeleton className="h-4 w-56 rounded-md" />
          </div>
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28 rounded-xl" />
          <Skeleton className="h-9 w-28 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-4">
          <Skeleton className="h-6 w-40 rounded-lg" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
        <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-4">
          <Skeleton className="h-6 w-44 rounded-lg" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-40 rounded-xl" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function AddressBookSkeleton() {
  return (
    <SkeletonRegion
      label="Loading saved addresses..."
      className="container mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8DCC8]">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28 rounded-md" />
          <Skeleton className="h-8 w-52 rounded-xl" />
          <Skeleton className="h-4 w-64 rounded-md" />
        </div>
        <Skeleton className="h-10 w-36 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-32 rounded-md" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-full rounded-md" />
              <Skeleton className="h-4 w-4/5 rounded-md" />
              <Skeleton className="h-4 w-1/2 rounded-md" />
            </div>
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function OrdersListSkeleton() {
  return (
    <SkeletonRegion
      label="Loading your orders..."
      className="container mx-auto max-w-5xl px-4 py-8 sm:py-12 sm:px-6 lg:px-8 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E8DCC8]">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28 rounded-md" />
          <Skeleton className="h-8 w-44 rounded-xl" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-9 w-24 rounded-full" />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-3xl border border-[#E8DCC8] bg-white p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8DCC8]/60">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-40 rounded-md" />
                <Skeleton className="h-3.5 w-32 rounded-md" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Skeleton className="h-14 w-14 rounded-xl shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44 rounded-md" />
                  <Skeleton className="h-3.5 w-28 rounded-md" />
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Skeleton className="h-5 w-20 rounded-md" />
                <Skeleton className="h-9 w-28 rounded-xl" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function OrderDetailSkeleton() {
  return (
    <SkeletonRegion
      label="Loading order details..."
      className="container mx-auto max-w-5xl px-4 py-8 sm:py-12 sm:px-6 lg:px-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28 rounded-md" />
          <Skeleton className="h-8 w-56 rounded-xl" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-xl" />
        </div>
      </div>

      <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-4">
        <Skeleton className="h-5 w-36 rounded-md" />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-4">
          <Skeleton className="h-6 w-32 rounded-lg" />
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 py-3 border-t border-[#E8DCC8]/60">
              <div className="flex items-center gap-3">
                <Skeleton className="h-16 w-16 rounded-xl shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44 rounded-md" />
                  <Skeleton className="h-3.5 w-24 rounded-md" />
                </div>
              </div>
              <Skeleton className="h-5 w-20 rounded-md" />
            </div>
          ))}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-3">
            <Skeleton className="h-5 w-36 rounded-md" />
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-4 w-5/6 rounded-md" />
            <Skeleton className="h-4 w-2/3 rounded-md" />
          </div>
          <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 space-y-3">
            <Skeleton className="h-5 w-32 rounded-md" />
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-6 w-full rounded-md" />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function TrackOrderSkeleton() {
  return (
    <SkeletonRegion
      label="Loading order tracker..."
      className="min-h-screen bg-[#FFFDF7] py-10 sm:py-16"
    >
      <div className="container mx-auto max-w-4xl px-4 sm:px-6 space-y-8">
        <div className="text-center space-y-3 max-w-xl mx-auto">
          <Skeleton className="h-6 w-36 rounded-full mx-auto" />
          <Skeleton className="h-10 w-64 rounded-2xl mx-auto" />
          <Skeleton className="h-4 w-80 max-w-full rounded-md mx-auto" />
        </div>
        <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 sm:p-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
          <Skeleton className="h-11 w-40 rounded-xl" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function PolicyPageSkeleton() {
  return (
    <SkeletonRegion
      label="Loading policy document..."
      className="flex flex-col min-h-screen bg-[#FFFDF7]"
    >
      <section className="border-b border-[#E8DCC8] bg-[#FFF8EC]/40 py-14 sm:py-20">
        <div className="container mx-auto max-w-4xl px-4 text-center space-y-3">
          <Skeleton className="h-6 w-36 rounded-full mx-auto" />
          <Skeleton className="h-10 w-64 sm:w-80 rounded-2xl mx-auto" />
          <Skeleton className="h-4 w-72 max-w-full rounded-md mx-auto" />
        </div>
      </section>
      <section className="py-12 sm:py-16">
        <div className="container mx-auto max-w-4xl px-4 space-y-5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl border border-[#E8DCC8] bg-white p-6 space-y-3">
              <Skeleton className="h-6 w-48 rounded-lg" />
              <Skeleton className="h-3.5 w-full rounded-md" />
              <Skeleton className="h-3.5 w-11/12 rounded-md" />
              <Skeleton className="h-3.5 w-4/5 rounded-md" />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
