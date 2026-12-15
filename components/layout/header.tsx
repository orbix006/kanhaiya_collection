"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  MapPin,
  User as UserIcon,
  LogOut,
  ShoppingBag,
  Menu,
  X,
  ChevronDown,
  Layers,
} from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";
import { getCartAction } from "@/app/(public)/cart/actions";
import { useLocation } from "./location-context";
import { SearchBar } from "./search-bar";
import { LanguageSwitcher } from "./language-switcher";
import { AnnouncementRibbon } from "./announcement-ribbon";
import type { Category } from "@/lib/data/homepage";
import type { Announcement } from "@/lib/data/cms";
import { isUserAdmin } from "@/lib/auth/role-check";
import { createClient, isBrowserSupabaseConfigured } from "@/lib/supabase/client";
import { useCart } from "@/components/cart/cart-context";
import { useI18n } from "@/lib/i18n/client";

interface HeaderProps {
  user?: {
    id?: string;
    email?: string;
    role?: string;
  } | null;
  profile?: {
    full_name?: string | null;
    avatar_url?: string | null;
    role?: string;
  } | null;
  categories?: Category[];
  announcements?: Announcement[];
}

export function Header({ user, profile, categories = [], announcements = [] }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [categoriesDropdownOpen, setCategoriesDropdownOpen] = useState(false);
  const categoriesDropdownRef = React.useRef<HTMLDivElement>(null);
  const categoriesCloseTimer = React.useRef<NodeJS.Timeout | null>(null);

  const handleCategoriesMouseEnter = () => {
    if (categoriesCloseTimer.current) {
      clearTimeout(categoriesCloseTimer.current);
      categoriesCloseTimer.current = null;
    }
    setCategoriesDropdownOpen(true);
  };

  const handleCategoriesMouseLeave = () => {
    if (categoriesCloseTimer.current) {
      clearTimeout(categoriesCloseTimer.current);
    }
    categoriesCloseTimer.current = setTimeout(() => {
      setCategoriesDropdownOpen(false);
    }, 200);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCategoriesDropdownOpen(false);
        setUserMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        categoriesDropdownRef.current &&
        !categoriesDropdownRef.current.contains(e.target as Node)
      ) {
        setCategoriesDropdownOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
      if (categoriesCloseTimer.current) clearTimeout(categoriesCloseTimer.current);
    };
  }, []);

  // Broadcast mobile drawer state so floating WhatsApp widget stays hidden while drawer is open
  React.useEffect(() => {
    if (typeof document !== "undefined") {
      document.body.dataset.mobileDrawerOpen = mobileMenuOpen ? "true" : "false";
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("mobile-drawer:toggle", { detail: { open: mobileMenuOpen } })
      );
    }
    return () => {
      if (typeof document !== "undefined") {
        document.body.dataset.mobileDrawerOpen = "false";
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("mobile-drawer:toggle", { detail: { open: false } })
        );
      }
    };
  }, [mobileMenuOpen]);

  const { cartCount: contextCartCount, openDrawer } = useCart();
  const [cartCount, setCartCount] = useState<number>(0);
  const displayCartCount = typeof contextCartCount === "number" && contextCartCount >= 0 ? contextCartCount : cartCount;
  const [categoryList, setCategoryList] = useState<Category[]>(
    Array.isArray(categories) ? categories : []
  );

  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  const [mounted, setMounted] = useState<boolean>(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const toggleCategoryExpand = (catId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedCats((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  // Group into root categories and their subcategories
  const mainCategories = categoryList.filter((c) => !c.parent_id && c.is_active);
  const getSubcategories = (parentId: string) =>
    categoryList.filter((c) => c.parent_id === parentId && c.is_active);

  // Fallback API hydration for categories if empty or unpopulated
  React.useEffect(() => {
    if (categoryList.length === 0) {
      fetch("/api/categories")
        .then((res) => res.json())
        .then((data) => {
          // Defensive schema parsing: res.data vs res.data.categories vs res.categories
          const cats = Array.isArray(data)
            ? data
            : (Array.isArray(data?.data)
              ? data.data
              : (Array.isArray(data?.categories)
                ? data.categories
                : []));
          if (cats.length > 0) {
            setCategoryList(cats);
          }
        })
        .catch(() => {});
    }
  }, [categoryList.length]);

  React.useEffect(() => {
    const refreshCartCount = async () => {
      try {
        const res = await getCartAction();
        if (res?.cart?.item_count !== undefined) {
          setCartCount(res.cart.item_count);
        }
      } catch {
        // Non-fatal
      }
    };

    refreshCartCount();

    const onCartUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<{ count?: number }>;
      if (typeof customEvent.detail?.count === "number") {
        setCartCount(customEvent.detail.count);
      } else {
        refreshCartCount();
      }
    };

    window.addEventListener("cart:updated", onCartUpdated);
    return () => {
      window.removeEventListener("cart:updated", onCartUpdated);
    };
  }, []);

  const [currentUser, setCurrentUser] = useState(user);
  const [currentProfile, setCurrentProfile] = useState(profile);
  const [profileLoading, setProfileLoading] = useState(false);

  // Sync state if props change (e.g. server re-render on navigation)
  React.useEffect(() => {
    setCurrentUser(user);
    setCurrentProfile(profile);
  }, [user, profile]);

  // Client-side authentication & role synchronization from public.users
  React.useEffect(() => {
    if (!isBrowserSupabaseConfigured()) return;

    const supabase = createClient();

    // 1. Fetch current authenticated user & public.users role on mount
    const fetchUserAndRole = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (authUser) {
          setProfileLoading(true);
          const { data: dbUser, error } = await supabase
            .from("profiles")
            .select("id, full_name, email, role")
            .eq("id", authUser.id)
            .single();

          if (error) {
            setProfileLoading(false);
            return;
          }

          const role = dbUser?.role || "user";
          setCurrentUser({
            id: authUser.id,
            email: dbUser?.email || authUser.email,
            role,
          });
          setCurrentProfile((prev) => ({
            full_name: dbUser?.full_name || prev?.full_name || authUser.email || "Account",
            avatar_url: (dbUser as any)?.avatar_url || prev?.avatar_url || null,
            role,
          }));
          setProfileLoading(false);
        } else {
          // If no authenticated user, ensure clean state
          if (user) {
            setCurrentUser(null);
            setCurrentProfile(null);
          }
        }
      } catch {
        setProfileLoading(false);
      }
    };

    fetchUserAndRole();

    // 2. Listen to auth state changes (login, logout, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        if (session?.user) {
          const { data: dbUser, error } = await supabase
            .from("profiles")
            .select("id, full_name, email, role")
            .eq("id", session.user.id)
            .single();

          if (!error && dbUser) {
            const role = dbUser.role || "user";
            setCurrentUser({
              id: session.user.id,
              email: dbUser.email || session.user.email,
              role,
            });
            setCurrentProfile((prev) => ({
              full_name: dbUser.full_name || prev?.full_name || session.user.email || "Account",
              avatar_url: (dbUser as any)?.avatar_url || prev?.avatar_url || null,
              role,
            }));
          }
        }
      } else if (event === "SIGNED_OUT") {
        // Logout clears profile and role state cleanly
        setCurrentUser(null);
        setCurrentProfile(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const pathname = usePathname();
  const { location, openModal } = useLocation();
  const { t } = useI18n();

  const avatarUrl = currentProfile?.avatar_url;
  const displayName = currentProfile?.full_name || currentUser?.email || "Account";
  const shortLocation = location ? location.split(",")[0].trim() : null;

  const isForYouActive = pathname === "/";
  const isCategoriesActive = pathname.startsWith("/categories");
  const isOrdersActive =
    pathname.startsWith("/my-account/orders") ||
    pathname.startsWith("/account/orders");
  const myOrdersHref = currentUser
    ? "/my-account/orders"
    : "/login?redirect=/my-account/orders";

  // Strict Role-Based Access Control: Exclusively show admin triggers for role === 'admin'
  const isAdmin = isUserAdmin(currentUser, currentProfile);

  const cartLabelCount = mounted ? displayCartCount : 0;
  const cartAriaLabel =
    cartLabelCount === 1
      ? t("header.openBagAriaOne")
      : t("header.openBagAria", { count: cartLabelCount });

  return (
    <>
    <header className="sticky top-0 z-40 w-full bg-white backdrop-blur-md shadow-[0_2px_14px_rgba(59,36,22,0.04)] border-b border-[#E8DCC8] transition-colors">
      {/* Announcement Strip */}
      <AnnouncementRibbon initialAnnouncements={announcements} />

      <div className="container mx-auto max-w-7xl px-2 min-[360px]:px-3 sm:px-6 lg:px-8">
        {/* Main Mobile (5-item) & Desktop/Tablet Header Bar */}
        <div className="flex h-16 sm:h-20 items-center justify-between gap-1.5 md:gap-6">
          {/* 1. MOBILE LEFT: Menu Toggle */}
          <div className="flex md:hidden items-center shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? t("header.closeMenu") : t("header.openMenu")}
              aria-expanded={mobileMenuOpen}
              className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center -ml-1 rounded-xl text-[#3B2416] hover:bg-[#F8F1E3] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          {/* 2. LOGO + FULL BRAND NAME (2-line wrap on mobile, single-line on desktop) */}
          <div className="flex items-center min-w-0 flex-1 md:flex-initial md:shrink-0 md:w-[22%] lg:w-[24%]">
            <Link
              href="/"
              className="group flex items-center gap-1.5 sm:gap-2.5 min-w-0 transition-opacity hover:opacity-95 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
              aria-label={t("brand.name")}
            >
              <div className="flex h-7 w-7 min-[360px]:h-8 min-[360px]:w-8 md:h-11 md:w-11 items-center justify-center rounded-full bg-white border border-[#E8DCC8] shadow-xs transition-transform group-hover:scale-105 p-1 shrink-0 overflow-hidden">
                <img
                  src="/logo.png"
                  alt="Kanhaiya Collection Logo"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="flex flex-col min-w-0">
                <span className="font-serif text-[13px] min-[360px]:text-[14px] sm:text-base md:text-xl lg:text-2xl font-bold tracking-tight text-[#3B2416] group-hover:text-[#C8891A] transition-colors leading-[1.2] md:leading-[1.35] py-0.5 whitespace-normal break-words md:whitespace-nowrap md:truncate">
                  {t("brand.name")}
                </span>
                <span className="hidden md:block text-[9px] uppercase tracking-widest text-[#806B57] font-medium mt-0.5">
                  {t("header.brandTagline")}
                </span>
              </div>
            </Link>
          </div>

          {/* CENTER: [ For You ] [ Categories with Dropdown ] [ My Orders ] [ Search Bar ] [ Language ] (Desktop) */}
          <div className="hidden md:flex items-center flex-1 min-w-0 justify-center gap-3 lg:gap-5 max-w-3xl">
            {/* Primary Discovery Navigation */}
            <nav className="flex items-center gap-3.5 lg:gap-5 text-sm shrink-0 font-sans">
              {/* For You */}
              <Link
                href="/"
                className={`py-1 text-sm whitespace-nowrap rounded-md transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
                  isForYouActive
                    ? "font-medium text-[#C8891A]"
                    : "font-normal text-[#806B57] hover:text-[#3B2416]"
                }`}
              >
                {t("header.forYou")}
              </Link>

              {/* Categories with Clean Minimal Text-based Hierarchical Dropdown */}
              <div
                ref={categoriesDropdownRef}
                className="relative py-2"
                onMouseEnter={handleCategoriesMouseEnter}
                onMouseLeave={handleCategoriesMouseLeave}
              >
                <Link
                  href="/categories"
                  onClick={() => setCategoriesDropdownOpen(false)}
                  className={`py-1 text-sm whitespace-nowrap rounded-md inline-flex items-center gap-1 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
                    isCategoriesActive
                      ? "font-semibold text-primary"
                      : "font-normal text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{t("header.categories")}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      categoriesDropdownOpen ? "rotate-180 text-primary" : ""
                    }`}
                  />
                </Link>

                <div
                  onMouseEnter={handleCategoriesMouseEnter}
                  onMouseLeave={handleCategoriesMouseLeave}
                  aria-hidden={!categoriesDropdownOpen}
                  className={`absolute top-full left-0 pt-2 w-72 z-50 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-left ${
                    categoriesDropdownOpen
                      ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
                      : "opacity-0 translate-y-1.5 scale-[0.98] pointer-events-none"
                  }`}
                >
                    <div className="bg-card/98 backdrop-blur-md border border-border rounded-2xl shadow-[0_18px_42px_rgba(59,36,22,0.14)] py-2 overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-border/70 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                          {t("header.mainCollections")}
                        </span>
                        <Link
                          href="/categories"
                          onClick={() => setCategoriesDropdownOpen(false)}
                          tabIndex={categoriesDropdownOpen ? 0 : -1}
                          className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                        >
                          {t("header.allCategories")}
                        </Link>
                      </div>

                      <div className="max-h-80 overflow-y-auto py-1 divide-y divide-border/30">
                        {mainCategories && mainCategories.length > 0 ? (
                          mainCategories.map((cat, idx) => {
                            const subcats = getSubcategories(cat.id);
                            const hasSubs = subcats.length > 0;
                            const isExpanded = Boolean(expandedCats[cat.id]);

                            return (
                              <div
                                key={cat.id}
                                style={{
                                  transitionDelay: categoriesDropdownOpen
                                    ? `${Math.min(idx, 8) * 24}ms`
                                    : "0ms",
                                }}
                                className={`flex flex-col transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                  categoriesDropdownOpen
                                    ? "opacity-100 translate-y-0"
                                    : "opacity-0 translate-y-1"
                                }`}
                              >
                                {/* Main Category Row */}
                                <div className="flex items-center justify-between px-3.5 py-2 hover:bg-muted/60 transition-colors group">
                                  <Link
                                    href={`/shop?category=${cat.slug}`}
                                    onClick={() => setCategoriesDropdownOpen(false)}
                                    tabIndex={categoriesDropdownOpen ? 0 : -1}
                                    className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors flex-1 truncate"
                                  >
                                    {cat.name}
                                  </Link>

                                  {hasSubs && (
                                    <button
                                      type="button"
                                      onClick={(e) => toggleCategoryExpand(cat.id, e)}
                                      tabIndex={categoriesDropdownOpen ? 0 : -1}
                                      aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                                      className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors ml-1.5 cursor-pointer"
                                    >
                                      <ChevronDown
                                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                          isExpanded ? "rotate-180 text-primary" : ""
                                        }`}
                                      />
                                    </button>
                                  )}
                                </div>

                                {/* Subcategories revealed on chevron click */}
                                {hasSubs && isExpanded && (
                                  <div className="bg-muted/30 pl-5 pr-3 py-1 flex flex-col space-y-1 border-l-2 border-primary/30 ml-3.5 my-0.5">
                                    {subcats.map((sub) => {
                                      const subSubs = getSubcategories(sub.id);
                                      const hasSubSubs = subSubs.length > 0;
                                      const isSubExpanded = Boolean(expandedCats[sub.id]);

                                      return (
                                        <div key={sub.id} className="flex flex-col">
                                          <div className="flex items-center justify-between py-1 group/sub">
                                            <Link
                                              href={`/shop?category=${sub.slug}`}
                                              onClick={() => setCategoriesDropdownOpen(false)}
                                              className="text-[11px] font-medium text-muted-foreground hover:text-primary transition-colors flex-1 truncate"
                                            >
                                              {sub.name}
                                            </Link>
                                            {hasSubSubs && (
                                              <button
                                                type="button"
                                                onClick={(e) => toggleCategoryExpand(sub.id, e)}
                                                className="p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
                                              >
                                                <ChevronDown
                                                  className={`h-3 w-3 transition-transform ${
                                                    isSubExpanded ? "rotate-180 text-primary" : ""
                                                  }`}
                                                />
                                              </button>
                                            )}
                                          </div>
                                          {hasSubSubs && isSubExpanded && (
                                            <div className="pl-3 py-0.5 flex flex-col space-y-0.5 border-l border-primary/20 ml-2">
                                              {subSubs.map((ssc) => (
                                                <Link
                                                  key={ssc.id}
                                                  href={`/shop?category=${ssc.slug}`}
                                                  onClick={() => setCategoriesDropdownOpen(false)}
                                                  className="py-0.5 text-[10px] text-muted-foreground/80 hover:text-primary transition-colors truncate"
                                                >
                                                  • {ssc.name}
                                                </Link>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div className="px-3.5 py-4 text-xs text-muted-foreground text-center">
                            {t("header.loadingCategories")}
                          </div>
                        )}
                      </div>

                      <div className="p-2 border-t border-border/70 bg-muted/20 rounded-b-2xl">
                        <Link
                          href="/categories"
                          onClick={() => setCategoriesDropdownOpen(false)}
                          tabIndex={categoriesDropdownOpen ? 0 : -1}
                          className="block w-full py-1.5 text-center text-xs font-bold text-primary hover:text-primary/80 transition-colors"
                        >
                          {t("header.allCategoriesArrow")}
                        </Link>
                      </div>
                    </div>
                  </div>
              </div>

              {/* My Orders */}
              <Link
                href={myOrdersHref}
                className={`py-1 text-sm whitespace-nowrap rounded-md transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
                  isOrdersActive
                    ? "font-medium text-[#C8891A]"
                    : "font-normal text-[#806B57] hover:text-[#3B2416]"
                }`}
              >
                {t("header.myOrders")}
              </Link>
            </nav>

            {/* Prominent Search Bar with rotating placeholder */}
            <div className="flex-1 min-w-0">
              <SearchBar />
            </div>

            {/* Language Switcher directly after Search on Desktop */}
            <LanguageSwitcher />
          </div>

          {/* RIGHT: Mobile [ Language Switcher ] [ Cart ] [ Profile ] | Desktop [ Location ] [ Cart ] [ Profile ] */}
          <div className="flex items-center justify-end gap-1.5 md:gap-3 shrink-0">
            {/* 3. Mobile Compact Language Switcher (hidden on md+ where desktop bar renders it after SearchBar) */}
            <LanguageSwitcher variant="mobile-compact" className="md:hidden" />

            {/* Desktop Location Selector (moved into mobile drawer on mobile) */}
            <button
              type="button"
              onClick={() => openModal(false)}
              aria-label={t("header.locationSelector")}
              title={location ? `${t("header.deliveryPrefix", { location })}` : t("header.selectLocation")}
              className="hidden md:flex items-center justify-center gap-1.5 h-10 w-auto px-3 rounded-full border border-[#E8DCC8] bg-white hover:bg-[#FFFDF7] hover:border-[#C8891A]/50 transition-all text-[#3B2416] shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
            >
              <MapPin className="h-4 w-4 text-[#C8891A] shrink-0" />
              {shortLocation ? (
                <span className="hidden lg:inline text-xs font-semibold max-w-[100px] truncate text-[#3B2416]">
                  {shortLocation}
                </span>
              ) : null}
            </button>

            {/* 4. CART DRAWER TRIGGER WITH LIVE BADGE (fixed button footprint so 2 digits never shift layout) */}
            <button
              type="button"
              onClick={openDrawer}
              aria-label={cartAriaLabel}
              className="group relative flex h-11 w-11 min-h-[44px] min-w-[44px] md:h-10 md:w-10 md:min-h-0 md:min-w-0 items-center justify-center rounded-full border border-[#E8DCC8] bg-white text-[#3B2416] hover:bg-[#FFFDF7] hover:border-[#C8891A] hover:text-[#C8891A] active:scale-95 transition-all shadow-2xs cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
            >
              <ShoppingBag className="h-4 w-4 md:h-5 md:w-5 transition-transform duration-200 group-hover:scale-105" />
              {mounted && displayCartCount > 0 && (
                <span
                  key={displayCartCount}
                  className="pointer-events-none absolute top-0.5 right-0.5 md:-top-1 md:-right-1 flex h-4 min-w-[16px] md:h-5 md:min-w-[20px] items-center justify-center rounded-full bg-[#C8891A] px-1 text-[9px] md:text-[11px] font-bold text-white shadow-xs luxury-qty-pop"
                >
                  {displayCartCount > 99 ? "99+" : displayCartCount}
                </span>
              )}
            </button>

            {/* 5. LOGIN / ACCOUNT ICON (Authentication-aware Dropdown) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-label={t("header.accountMenu")}
                className="flex items-center justify-center h-11 w-11 min-h-[44px] min-w-[44px] md:h-10 md:w-10 md:min-h-0 md:min-w-0 rounded-full border border-[#E8DCC8] bg-white text-[#3B2416] hover:bg-[#FFFDF7] hover:border-[#C8891A] hover:text-[#C8891A] transition-all shadow-2xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
              >
                {currentUser && avatarUrl ? (
                  <div className="relative h-7 w-7 sm:h-8 sm:w-8 rounded-full overflow-hidden">
                    <Image
                      src={avatarUrl}
                      alt="User Avatar"
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                ) : currentUser ? (
                  <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-[#F8F1E3] text-[#C8891A] flex items-center justify-center font-bold text-xs">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                ) : (
                  <UserIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                )}
              </button>

              {/* Account Dropdown Menu */}
              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 sm:w-56 bg-white border border-[#E8DCC8] rounded-2xl shadow-xl py-2 z-50 text-xs font-sans">
                  {profileLoading ? (
                    <div className="px-4 py-4 text-center text-[#806B57]">
                      <span className="text-xs">{t("header.loadingProfile")}</span>
                    </div>
                  ) : currentUser ? (
                    /* Authenticated Menu Options */
                    <>
                      <div className="px-4 py-2.5 border-b border-[#E8DCC8]/70">
                        <p className="font-semibold text-sm text-[#3B2416] truncate">{displayName}</p>
                        <p className="text-[#806B57] truncate text-[11px]">{currentUser.email}</p>
                      </div>

                      <div className="py-1">
                        {/* Admin Panel strictly visible to user.role === 'admin' */}
                        {isAdmin && (
                          <Link
                            href="/admin"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-4 py-2.5 text-[#3B2416] hover:bg-[#F8F1E3] hover:text-[#C8891A] transition-colors font-medium"
                          >
                            <svg className="h-4 w-4 text-[#C8891A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect width="18" height="18" x="3" y="3" rx="2" />
                              <path d="M3 9h18" />
                              <path d="M9 21V9" />
                            </svg>
                            <span>{t("header.adminPanel")}</span>
                          </Link>
                        )}

                        <Link
                          href="/account"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-[#3B2416] hover:bg-[#F8F1E3] transition-colors"
                        >
                          <UserIcon className="h-4 w-4 text-[#806B57]" />
                          <span>{t("header.myAccount")}</span>
                        </Link>
                      </div>

                      <div className="pt-1 border-t border-[#E8DCC8]/70">
                        <form action={logoutAction}>
                          <button
                            type="submit"
                            className="w-full flex items-center gap-2 px-4 py-2.5 text-red-600 hover:bg-red-50 transition-colors text-left font-medium cursor-pointer"
                          >
                            <LogOut className="h-4 w-4" />
                            <span>{t("header.logout")}</span>
                          </button>
                        </form>
                      </div>
                    </>
                  ) : (
                    /* Unauthenticated Menu Options: Login only - Zero visibility of admin panel */
                    <div className="py-1">
                      <Link
                        href="/login"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-[#3B2416] hover:bg-[#F8F1E3] hover:text-[#C8891A] transition-colors font-medium text-sm"
                      >
                        <UserIcon className="h-4 w-4 text-[#C8891A]" />
                        <span>{t("header.login")}</span>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* MOBILE FULL DRAWER NAVIGATION */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-card px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain animate-in slide-in-from-top-2 duration-200">
          <nav className="flex flex-col gap-3 font-sans">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="text-base font-medium text-foreground py-1.5 hover:text-primary transition-colors"
            >
              {t("header.forYouMobile")}
            </Link>

            {/* Mobile Categories Navigation List */}
            <div className="py-2 border-t border-border/40">
              <div className="flex items-center justify-between py-1.5">
                <Link
                  href="/categories"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm font-semibold uppercase tracking-wider text-primary"
                >
                  {t("header.categories")}
                </Link>
                <Link
                  href="/categories"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-xs text-muted-foreground hover:underline"
                >
                  {t("header.viewAll")}
                </Link>
              </div>
              <div className="flex flex-col gap-1 pl-1 pt-1 max-h-56 overflow-y-auto">
                {mainCategories && mainCategories.length > 0 ? (
                  mainCategories.map((cat) => {
                    const subcats = getSubcategories(cat.id);
                    const hasSubs = subcats.length > 0;
                    const isExpanded = Boolean(expandedCats[cat.id]);

                    return (
                      <div key={cat.id} className="flex flex-col py-0.5">
                        <div className="flex items-center justify-between">
                          <Link
                            href={`/shop?category=${cat.slug}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center gap-2 py-1 text-xs font-semibold text-foreground hover:text-primary flex-1 truncate"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-primary/60 shrink-0" />
                            <span className="truncate">{cat.name}</span>
                          </Link>
                          {hasSubs && (
                            <button
                              type="button"
                              onClick={(e) => toggleCategoryExpand(cat.id, e)}
                              className="p-1 rounded text-muted-foreground hover:text-foreground"
                            >
                              <ChevronDown
                                className={`h-3 w-3 transition-transform ${
                                  isExpanded ? "rotate-180 text-primary" : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                        {hasSubs && isExpanded && (
                          <div className="pl-4 py-0.5 flex flex-col space-y-1 border-l border-primary/20 ml-2">
                            {subcats.map((sub) => {
                              const subSubs = getSubcategories(sub.id);
                              const hasSubSubs = subSubs.length > 0;
                              const isSubExpanded = Boolean(expandedCats[sub.id]);

                              return (
                                <div key={sub.id} className="flex flex-col py-0.5">
                                  <div className="flex items-center justify-between">
                                    <Link
                                      href={`/shop?category=${sub.slug}`}
                                      onClick={() => setMobileMenuOpen(false)}
                                      className="text-[11px] text-muted-foreground hover:text-primary py-0.5 truncate flex-1"
                                    >
                                      {sub.name}
                                    </Link>
                                    {hasSubSubs && (
                                      <button
                                        type="button"
                                        onClick={(e) => toggleCategoryExpand(sub.id, e)}
                                        className="p-1 rounded text-muted-foreground hover:text-foreground"
                                      >
                                        <ChevronDown
                                          className={`h-2.5 w-2.5 transition-transform ${
                                            isSubExpanded ? "rotate-180 text-primary" : ""
                                          }`}
                                        />
                                      </button>
                                    )}
                                  </div>
                                  {hasSubSubs && isSubExpanded && (
                                    <div className="pl-3 py-0.5 flex flex-col space-y-0.5 border-l border-primary/20 ml-1.5">
                                      {subSubs.map((ssc) => (
                                        <Link
                                          key={ssc.id}
                                          href={`/shop?category=${ssc.slug}`}
                                          onClick={() => setMobileMenuOpen(false)}
                                          className="text-[10px] text-muted-foreground/80 hover:text-primary py-0.5 truncate"
                                        >
                                          • {ssc.name}
                                        </Link>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <Link
                    href="/categories"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs text-muted-foreground py-1"
                  >
                    {t("header.browseCategories")}
                  </Link>
                )}
              </div>
            </div>

            <Link
              href={myOrdersHref}
              onClick={() => setMobileMenuOpen(false)}
              className={`text-base font-medium py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
                isOrdersActive
                  ? "text-[#C8891A]"
                  : "text-[#7C6753] hover:text-[#3B2416]"
              }`}
            >
              {t("header.myOrders")}
            </Link>

            <Link
              href="/shop"
              onClick={() => setMobileMenuOpen(false)}
              className="text-base font-medium text-[#7C6753] hover:text-[#3B2416] py-1.5 transition-colors"
            >
              {t("header.allOfferings")}
            </Link>

            <LanguageSwitcher variant="drawer" />

            <div className="pt-3 border-t border-[#E8DCC8]/40 flex flex-col gap-3">
              {/* Mobile Location Selector (Full-width, two-line wrap without truncation) */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openModal(false);
                }}
                className="w-full min-h-[44px] flex items-start gap-2.5 text-sm font-medium text-[#3B2416] py-2 px-1 text-left rounded-lg hover:bg-[#FFF8EC] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A]"
              >
                <MapPin className="h-4 w-4 text-[#C8891A] shrink-0 mt-0.5" />
                <span className="whitespace-normal break-words leading-snug line-clamp-2">
                  {location
                    ? t("header.deliveryPrefix", { location })
                    : t("header.selectLocation")}
                </span>
              </button>

              {currentUser ? (
                <div className="flex flex-col gap-2 pt-2 border-t border-[#E8DCC8]/30">
                  {/* Strict Admin check in mobile drawer */}
                  {isAdmin && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 text-sm font-semibold text-[#3B2416] py-1"
                    >
                      <svg className="h-4 w-4 text-[#C8891A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect width="18" height="18" x="3" y="3" rx="2" />
                        <path d="M3 9h18" />
                        <path d="M9 21V9" />
                      </svg>
                      <span>{t("header.adminPanel")}</span>
                    </Link>
                  )}
                  <Link
                    href="/account"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 text-sm font-semibold text-[#3B2416] py-1"
                  >
                    <UserIcon className="h-4 w-4 text-[#806B57]" />
                    <span>{t("header.myAccountWithName", { name: displayName })}</span>
                  </Link>
                  <form action={logoutAction}>
                    <button
                      type="submit"
                      className="flex items-center gap-2 text-sm text-red-600 font-medium py-1"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{t("header.logout")}</span>
                    </button>
                  </form>
                </div>
              ) : (
                /* Unauthenticated Mobile - Zero visibility of admin panel */
                <div className="flex flex-col gap-2 pt-2 border-t border-[#E8DCC8]/30">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 text-sm font-semibold text-[#3B2416] py-1"
                  >
                    <UserIcon className="h-4 w-4 text-[#C8891A]" />
                    <span>{t("header.login")}</span>
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>

    {/* PART 2: Mobile-only Non-sticky Search Row directly beneath the sticky header */}
    <div className="relative z-30 w-full border-b border-[#E8DCC8] bg-[#FFFDF7] px-3 py-2 md:hidden">
      <SearchBar isMobile />
    </div>
    </>
  );
}
