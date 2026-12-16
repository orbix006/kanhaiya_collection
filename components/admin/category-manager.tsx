"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  FolderTree,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Layers,
  Sparkles,
  RotateCcw,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Filter,
  Package,
} from "lucide-react";
import { CategoryTree } from "./category-tree";
import { CategoryModal } from "./category-modal";
import { CategoryDeleteModal } from "./category-delete-modal";
import { buildCategoryTree, getDescendantCategoryIds, getCategoryDepth } from "@/lib/data/categories";
import {
  loadMockStore,
  saveMockStore,
  upsertCategoryInStore,
  deleteCategoryFromStore,
  moveCategoryInStore,
  swapCategoryOrderInStore,
  changeCategoryHierarchyLevelInStore,
  MockCategory,
} from "@/lib/mock-data/admin-store";
import {
  saveCategoryAction,
  toggleCategoryActiveAction,
  moveCategoryAction,
  swapCategoryOrderAction,
  changeCategoryHierarchyLevelAction,
  type CategoryPayload,
} from "@/app/(admin)/admin/categories/actions";
import type { Category } from "@/lib/data/homepage";

interface CategoryManagerProps {
  initialCategories: Category[];
  initialProducts?: any[];
}

export function CategoryManager({
  initialCategories,
  initialProducts = [],
}: CategoryManagerProps) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [products, setProducts] = useState<any[]>(initialProducts);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [levelFilter, setLevelFilter] = useState<"all" | "roots" | "subcategories" | "subsubcategories">("all");

  // Keep state synchronized whenever server props change (e.g. after router.refresh() or action revalidation)
  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  // Expand / collapse state
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Local optimistic updater used by background persistence & modal edits
  const syncFromStore = useCallback(() => {
    // React state `categories` is authoritative in this client manager
  }, []);

  useEffect(() => {
    syncFromStore();
    window.addEventListener("catalog_updated", syncFromStore);
    return () => window.removeEventListener("catalog_updated", syncFromStore);
  }, [syncFromStore]);

  // Compute live product counts per category (direct and total including descendants)
  const productCounts = useMemo(() => {
    const map: Record<string, { direct: number; total: number }> = {};
    for (const c of categories) {
      const descendantIds = new Set(getDescendantCategoryIds(c.id, categories));
      let direct = 0;
      let total = 0;
      for (const p of products) {
        const pCat = p.category_id;
        const pSub = p.subcategory_id;
        const pSubSub = p.sub_subcategory_id;
        if (pCat === c.id || pSub === c.id || pSubSub === c.id) {
          direct++;
          total++;
        } else if (
          (pCat && descendantIds.has(pCat)) ||
          (pSub && descendantIds.has(pSub)) ||
          (pSubSub && descendantIds.has(pSubSub))
        ) {
          total++;
        }
      }
      map[c.id] = { direct, total };
    }
    return map;
  }, [categories, products]);

  // Build tree structure with filter support
  const treeNodes = useMemo(() => {
    let filtered = [...categories];

    // 1. Status Filter
    if (statusFilter === "active") {
      filtered = filtered.filter((c) => c.is_active);
    } else if (statusFilter === "inactive") {
      filtered = filtered.filter((c) => !c.is_active);
    }

    // 2. Hierarchy Level Filter (supports all 3 levels: Root, Subcategory, Sub-subcategory)
    if (levelFilter === "roots") {
      filtered = filtered.filter((c) => !c.parent_id);
    } else if (levelFilter === "subcategories") {
      filtered = filtered.filter(
        (c) => Boolean(c.parent_id) && getCategoryDepth(c.id, categories) === 1
      );
    } else if (levelFilter === "subsubcategories") {
      filtered = filtered.filter(
        (c) => Boolean(c.parent_id) && getCategoryDepth(c.id, categories) === 2
      );
    }

    // 3. Search Term with ancestor preservation
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      const matchedIds = new Set<string>();
      for (const c of categories) {
        if (
          c.name.toLowerCase().includes(term) ||
          c.slug.toLowerCase().includes(term)
        ) {
          matchedIds.add(c.id);
          // Include parent IDs so branch remains intact in tree
          let curr = c;
          while (curr.parent_id) {
            matchedIds.add(curr.parent_id);
            curr = categories.find((item) => item.id === curr.parent_id) || curr;
            if (!curr.parent_id) break;
          }
        }
      }
      filtered = filtered.filter((c) => matchedIds.has(c.id));
    }

    return buildCategoryTree(filtered);
  }, [categories, searchTerm, statusFilter, levelFilter]);

  // Collapse / Expand handlers
  const handleToggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExpandAll = () => {
    setCollapsedIds({});
  };

  const handleCollapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const c of categories) {
      if (categories.some((child) => child.parent_id === c.id)) {
        next[c.id] = true;
      }
    }
    setCollapsedIds(next);
  };

  // Reset filters
  const handleResetFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setLevelFilter("all");
  };

  // Handler: Add Root Category
  const handleAddRoot = () => {
    setEditingCategory(null);
    setDefaultParentId(null);
    setIsModalOpen(true);
    setNotification(null);
  };

  // Handler: Add Subcategory
  const handleAddSubcategory = (parentId: string) => {
    setEditingCategory(null);
    setDefaultParentId(parentId);
    setIsModalOpen(true);
    setNotification(null);
  };

  // Handler: Edit Category
  const handleEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setDefaultParentId(cat.parent_id);
    setIsModalOpen(true);
    setNotification(null);
  };

  // Handler: Delete Category
  const handleDeleteCategory = (cat: Category) => {
    setDeletingCategory(cat);
    setIsDeleteModalOpen(true);
    setNotification(null);
  };

  // Handler: Quick Active/Inactive Toggle (instant UI update + persisted to Supabase with rollback)
  const handleToggleActive = async (cat: Category) => {
    const nextActive = !cat.is_active;
    const prevSnapshot = categories;

    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? { ...c, is_active: nextActive } : c))
    );
    setNotification({
      type: "success",
      message: `Category '${cat.name}' ${nextActive ? "activated" : "hidden"}. Saving...`,
    });

    setIsSyncing(true);
    try {
      const res = await toggleCategoryActiveAction(cat.id, nextActive);
      if (res?.error) {
        setCategories(prevSnapshot);
        setNotification({
          type: "error",
          message: res.error,
        });
        return;
      }
      setNotification({
        type: "success",
        message: `Category '${cat.name}' is now ${nextActive ? "active and visible" : "hidden from storefront navigation"}.`,
      });
    } catch (err: any) {
      setCategories(prevSnapshot);
      setNotification({
        type: "error",
        message: err?.message || "Failed to update category visibility.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Handler: Drag and drop move category (instant tree state update + Supabase persistence)
  const handleMoveCategory = (
    categoryId: string,
    targetParentId?: string | null,
    position?: "before" | "after" | "inside",
    targetSiblingId?: string
  ) => {
    const prevSnapshot = categories;
    const res = moveCategoryInStore(categoryId, targetParentId, position, targetSiblingId);
    if (!res.success) {
      setNotification({
        type: "error",
        message: res.error || "Failed to move category.",
      });
      return;
    }

    const updatedParent =
      position === "inside"
        ? targetSiblingId || null
        : targetParentId !== undefined
          ? targetParentId
          : null;
    setCategories((prev) =>
      prev.map((c) =>
        c.id === categoryId ? { ...c, parent_id: updatedParent } : c
      )
    );

    const catName = categories.find((c) => c.id === categoryId)?.name || "Category";
    let desc = "reordered successfully.";
    if (position === "inside") {
      const parentName = categories.find((c) => c.id === targetSiblingId)?.name || "new parent";
      desc = `nested under '${parentName}'.`;
    } else if (targetParentId === null && !targetSiblingId) {
      desc = "promoted to top-level Root category.";
    }

    setNotification({
      type: "success",
      message: `'${catName}' ${desc}`,
    });

    setIsSyncing(true);
    void moveCategoryAction(categoryId, targetParentId, position, targetSiblingId)
      .then((actionRes) => {
        if (actionRes?.error) {
          setCategories(prevSnapshot);
          setNotification({ type: "error", message: actionRes.error });
        }
      })
      .catch(() => {
        setCategories(prevSnapshot);
        setNotification({ type: "error", message: "Failed to save category position." });
      })
      .finally(() => setIsSyncing(false));
  };

  // Handler: Keyboard Move Up / Down (instant tree update + background persistence)
  const handleSwapOrder = (categoryId: string, direction: "up" | "down") => {
    const prevSnapshot = categories;
    const target = categories.find((c) => c.id === categoryId);
    if (!target) return;
    const siblings = categories
      .filter((c) => (c.parent_id || null) === (target.parent_id || null))
      .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    const idx = siblings.findIndex((c) => c.id === categoryId);
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) {
      setNotification({
        type: "error",
        message: "Cannot reorder category further in that direction.",
      });
      return;
    }

    const other = siblings[swapIdx];
    const orderA = target.display_order ?? idx + 1;
    const orderB = other.display_order ?? swapIdx + 1;
    setCategories((prev) =>
      prev.map((c) => {
        if (c.id === target.id) return { ...c, display_order: orderB === orderA ? (direction === "up" ? orderA - 1 : orderA + 1) : orderB };
        if (c.id === other.id) return { ...c, display_order: orderA };
        return c;
      })
    );

    swapCategoryOrderInStore(categoryId, direction);
    setNotification({
      type: "success",
      message: `'${target.name}' moved ${direction}.`,
    });

    setIsSyncing(true);
    void swapCategoryOrderAction(categoryId, direction)
      .then((actionRes) => {
        if (actionRes?.error) {
          setCategories(prevSnapshot);
          setNotification({ type: "error", message: actionRes.error });
        }
      })
      .catch(() => {
        setCategories(prevSnapshot);
      })
      .finally(() => setIsSyncing(false));
  };

  // Handler: Indent (nest) / Outdent (promote)
  const handleChangeHierarchyLevel = (categoryId: string, action: "indent" | "outdent") => {
    const prevSnapshot = categories;
    const res = changeCategoryHierarchyLevelInStore(categoryId, action);
    if (!res.success) {
      setNotification({
        type: "error",
        message: res.error || "Cannot change hierarchy level.",
      });
      return;
    }

    syncFromStore();
    changeCategoryHierarchyLevelAction(categoryId, action).catch(() => {});

    const catName = categories.find((c) => c.id === categoryId)?.name || "Category";
    setNotification({
      type: "success",
      message:
        action === "indent"
          ? `'${catName}' nested under preceding sibling.`
          : `'${catName}' moved up to parent level.`,
    });
  };

  // Optimistic edit save: update tree immediately and sync Supabase in background with rollback
  const handleOptimisticCategoryEdit = async (
    optimisticCat: Category,
    payload: CategoryPayload
  ) => {
    const prevSnapshot = categories;
    setCategories((prev) =>
      prev.map((c) => (c.id === optimisticCat.id ? { ...c, ...optimisticCat } : c))
    );
    setNotification({
      type: "success",
      message: `Saving changes to '${optimisticCat.name}'...`,
    });

    setIsSyncing(true);
    try {
      const res = await saveCategoryAction(payload);
      if (res?.error) {
        setCategories(prevSnapshot);
        setNotification({ type: "error", message: res.error });
        return;
      }
      const confirmedCategory = res?.category as Category | undefined;
      if (confirmedCategory) {
        setCategories((prev) =>
          prev.map((c) => (c.id === confirmedCategory.id ? confirmedCategory : c))
        );
      }
      setNotification({
        type: "success",
        message: `Category '${optimisticCat.name}' saved and synchronized with storefront catalog.`,
      });
    } catch (err: any) {
      setCategories(prevSnapshot);
      setNotification({
        type: "error",
        message: err?.message || "Failed to save category changes. Restored previous state.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Success handler for create/edit
  const handleSaveSuccess = (saved: Category) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      if (exists) {
        return prev.map((c) => (c.id === saved.id ? saved : c));
      }
      return [...prev, saved];
    });
    setNotification({
      type: "success",
      message: `Category '${saved.name}' saved and synchronized with storefront catalog.`,
    });
  };

  // Success handler for delete
  const handleDeleteSuccess = (deletedId?: string) => {
    if (deletedId) {
      setCategories((prev) => {
        const descendantIds = getDescendantCategoryIds(deletedId, prev);
        const removed = new Set([deletedId, ...descendantIds]);
        return prev.filter((c) => !removed.has(c.id));
      });
    }
    setNotification({
      type: "success",
      message: `Category and all descendant subcategories successfully removed.`,
    });
  };

  const rootCategoriesCount = categories.filter((c) => c.parent_id === null).length;
  const subCategoriesCount = categories.filter(
    (c) => c.parent_id !== null && getCategoryDepth(c.id, categories) === 1
  ).length;
  const subSubCategoriesCount = categories.filter(
    (c) => c.parent_id !== null && getCategoryDepth(c.id, categories) === 2
  ).length;
  const activeCount = categories.filter((c) => c.is_active).length;
  const inactiveCount = categories.filter((c) => !c.is_active).length;

  const hasActiveFilters =
    searchTerm.trim() !== "" || statusFilter !== "all" || levelFilter !== "all";

  return (
    <div className="space-y-6 font-sans">
      {/* Notifications */}
      {notification && (
        <div
          className={`flex items-center justify-between p-4 rounded-2xl border text-xs font-semibold ${
            notification.type === "success"
              ? "border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Control Bar: Search, Filters & Actions */}
      <div className="flex flex-col gap-4 p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search taxonomy by category name or slug..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary"
            />
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          </div>

          {/* Filters & Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="h-10 px-3 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
              title="Filter by category active status"
            >
              <option value="all">All Status ({categories.length})</option>
              <option value="active">Active Only ({activeCount})</option>
              <option value="inactive">Hidden / Inactive ({inactiveCount})</option>
            </select>

            {/* Level Filter */}
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as any)}
              className="h-10 px-3 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
              title="Filter by hierarchy depth"
            >
              <option value="all">All Levels ({categories.length})</option>
              <option value="roots">Root Categories ({rootCategoriesCount})</option>
              <option value="subcategories">Subcategories ({subCategoriesCount})</option>
              <option value="subsubcategories">Sub-subcategories ({subSubCategoriesCount})</option>
            </select>

            {/* Expand / Collapse All Toggle */}
            <button
              type="button"
              onClick={
                Object.keys(collapsedIds).length > 0 ? handleExpandAll : handleCollapseAll
              }
              className="flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
              title={
                Object.keys(collapsedIds).length > 0
                  ? "Expand all subcategories"
                  : "Collapse all subcategories"
              }
            >
              {Object.keys(collapsedIds).length > 0 ? (
                <>
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>Expand All</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Collapse All</span>
                </>
              )}
            </button>

            {/* Reset Filters button */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border bg-muted hover:bg-muted/80 text-xs font-semibold text-foreground transition-colors cursor-pointer"
                title="Reset all filters"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}

            {/* Add Root Category Button */}
            <button
              type="button"
              onClick={handleAddRoot}
              className="inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 h-10 text-xs font-bold shadow-xs hover:bg-primary/90 transition-colors cursor-pointer shrink-0 ml-auto lg:ml-0"
            >
              <Plus className="h-4 w-4" />
              <span>Add Category</span>
            </button>
          </div>
        </div>

        {/* Quick Summary Pill Bar */}
        <div className="flex items-center gap-3 pt-2 border-t border-border/60 text-[11px] text-muted-foreground flex-wrap">
          <span className="font-semibold text-foreground">Hierarchy Summary:</span>
          <span>{rootCategoriesCount} Root Categories</span>
          <span>•</span>
          <span>{subCategoriesCount} Nested Subcategories</span>
          <span>•</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
            {activeCount} Active
          </span>
          {inactiveCount > 0 && (
            <>
              <span>•</span>
              <span className="text-amber-600 font-medium">{inactiveCount} Hidden</span>
            </>
          )}
          <span>•</span>
          <span className="text-primary font-medium">
            {products.length} Products Linked
          </span>
        </div>
      </div>

      {/* Tree Visualization Card */}
      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-border/60 gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <FolderTree className="h-4 w-4 text-primary" />
            <span>Storefront Taxonomy Tree (Drag to Reorder or Nest)</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
            {isSyncing && (
              <span className="inline-flex items-center gap-1 text-primary font-sans font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                Saving...
              </span>
            )}
            <span>Showing {treeNodes.length} top-level branches</span>
            <span>•</span>
            <span>{categories.length} total categories</span>
          </div>
        </div>

        {/* Categories Tree */}
        <CategoryTree
          nodes={treeNodes}
          allCategories={categories}
          productCounts={productCounts}
          collapsedIds={collapsedIds}
          onToggleCollapse={handleToggleCollapse}
          onAddSubcategory={handleAddSubcategory}
          onEditCategory={handleEditCategory}
          onDeleteCategory={handleDeleteCategory}
          onToggleActive={handleToggleActive}
          onMoveCategory={handleMoveCategory}
          onSwapOrder={handleSwapOrder}
          onChangeHierarchyLevel={handleChangeHierarchyLevel}
        />
      </div>

      {/* Modals */}
      <CategoryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleSaveSuccess}
        onOptimisticEdit={handleOptimisticCategoryEdit}
        categoryToEdit={editingCategory}
        defaultParentId={defaultParentId}
        allCategories={categories}
      />

      <CategoryDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onSuccess={handleDeleteSuccess}
        category={deletingCategory}
        allCategories={categories}
        allProducts={products}
      />
    </div>
  );
}
