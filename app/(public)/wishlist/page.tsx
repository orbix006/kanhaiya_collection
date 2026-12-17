import React from "react";
import type { Metadata } from "next";
import { getActiveCategories, getAllProducts } from "@/lib/store";
import { WishlistView } from "@/components/loved/wishlist-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Wishlist",
  description:
    "View and manage your saved Kanhaiya Collection Poshak, Shringar, and Chitrapatt favourites.",
  alternates: {
    canonical: "/wishlist",
  },
};

export default async function WishlistPage() {
  const [products, categories] = await Promise.all([
    getAllProducts(),
    getActiveCategories(),
  ]);

  return <WishlistView products={products} categories={categories} />;
}
