import React from "react";
import { getActiveCategories, getAllProducts } from "@/lib/store";
import { CategoryDiscoveryClient } from "@/components/public/category-discovery-client";

export const metadata = {
  title: "Categories & Sacred Offerings",
  description:
    "Explore Laddu Gopal poshak, sringar, mukut, bansuri, jhula, singhasan, and sacred mandir collections categorized for daily seva.",
  alternates: {
    canonical: "/categories",
  },
};

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  let categories: any[] = [];
  let products: any[] = [];

  try {
    const [cats, prods] = await Promise.all([
      getActiveCategories(),
      getAllProducts(),
    ]);
    categories = Array.isArray(cats) ? cats : [];
    products = Array.isArray(prods) ? prods : [];
  } catch {
    categories = [];
    products = [];
  }

  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeProducts = Array.isArray(products) ? products : [];

  return (
    <CategoryDiscoveryClient
      categories={safeCategories}
      products={safeProducts}
    />
  );
}