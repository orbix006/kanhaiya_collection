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
  Sparkles,
  Ruler,
  CalendarDays,
  Search,
  Heart,
  ArrowRight,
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
import { useLovedProducts } from "@/components/loved/loved-context";
import { useI18n } from "@/lib/i18n/client";
import { BrandLogoImage } from "@/components/ui/brand-logo-image";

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

export function Header({
  user,
  profile,
  categories = [],
  announcements = [],
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [categoriesDropdownOpen, setCategoriesDropdownOpen] = useState(false);
  const [toolsDropdownOpen, setToolsDropdownOpen] = useState(false);
  const [activeMegaCategoryId, setActiveMegaCategoryId] = useState<string | null>(null);
  const megaMenuTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const { lovedIds, hydrated: lovedHydrated } = useLovedProducts();
  const wishlistCount = lovedHydrated ? lovedIds.length : 0;

  const openMegaCategory = (catId: string) => {
    if (megaMenuTimerRef.current) clearTimeout(megaMenuTimerRef.current);
    setActiveMegaCategoryId(catId);
  };
  const scheduleMegaClose = () => {
    if (megaMenuTimerRef.current) clearTimeout(megaMenuTimerRef.current);
    megaMenuTimerRef.current = setTimeout(() => {
      setActiveMegaCategoryId(null);
    }, 140);
  };
  const [mobileAccordions, setMobileAccordions] = useState<Record<string, boolean>>({
    categories: true,
    tools: false,
  });

  const categoriesDropdownRef = React.useRef<HTMLDivElement>(null);
  const toolsDropdownRef = React.useRef<HTMLDivElement>(null);
  const userMenuRef = React.useRef<HTMLDivElement>(null);
  const searchPanelRef = React.useRef<HTMLDivElement>(null);
  const searchButtonRef = React.useRef<HTMLButtonElement>(null);
  const categoriesCloseTimer = React.useRef<NodeJS.Timeout | null>(null);
  const toolsCloseTimer = React.useRef<NodeJS.Timeout | null>(null);

  const toggleMobileAccordion = (key: string) => {
    setMobileAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCategoriesMouseEnter = () => {
    if (categoriesCloseTimer.current) {
      clearTimeout(categoriesCloseTimer.current);
      categoriesCloseTimer.current = null;
    }
    setToolsDropdownOpen(false);
    setCategoriesDropdownOpen(true);
  };

  const handleCategoriesMouseLeave = () => {
    if (categoriesCloseTimer.current) {
      clearTimeout(categoriesCloseTimer.current);
    }
    categoriesCloseTimer.current = setTimeout(() => {
      setCategoriesDropdownOpen(false);
    }, 180);
  };

  const handleToolsMouseEnter = () => {
    if (toolsCloseTimer.current) {
      clearTimeout(toolsCloseTimer.current);
      toolsCloseTimer.current = null;
    }
    setCategoriesDropdownOpen(false);
    setToolsDropdownOpen(true);
  };

  const handleToolsMouseLeave = () => {
    if (toolsCloseTimer.current) {
      clearTimeout(toolsCloseTimer.current);
    }
    toolsCloseTimer.current = setTimeout(() => {
      setToolsDropdownOpen(false);
    }, 180);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCategoriesDropdownOpen(false);
        setToolsDropdownOpen(false);
        setUserMenuOpen(false);
        setMobileMenuOpen(false);
        setSearchOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        categoriesDropdownRef.current &&
        !categoriesDropdownRef.current.contains(target)
      ) {
        setCategoriesDropdownOpen(false);
      }
      if (toolsDropdownRef.current && !toolsDropdownRef.current.contains(target)) {
        setToolsDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (
        searchPanelRef.current &&
        !searchPanelRef.current.contains(target) &&
        !(searchButtonRef.current && searchButtonRef.current.contains(target))
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
      if (categoriesCloseTimer.current) clearTimeout(categoriesCloseTimer.current);
      if (toolsCloseTimer.current) clearTimeout(toolsCloseTimer.current);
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
  const displayCartCount =
    typeof contextCartCount === "number" && contextCartCount >= 0
      ? contextCartCount
      : cartCount;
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

  // Fallback API hydration for categories if empty
  React.useEffect(() => {
    if (categoryList.length === 0) {
      fetch("/api/categories")
        .then((res) => res.json())
        .then((data) => {
          const cats = Array.isArray(data)
            ? data
            : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.categories)
            ? data.categories
            : [];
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

  React.useEffect(() => {
    setCurrentUser(user);
    setCurrentProfile(profile);
  }, [user, profile]);

  React.useEffect(() => {
    if (!isBrowserSupabaseConfigured()) return;

    const supabase = createClient();

    const fetchUserAndRole = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (authUser) {
          setProfileLoading(true);
          const { data: dbUser } = await supabase
            .from("profiles")
            .select("id, full_name, email, avatar_url, role")
            .eq("id", authUser.id)
            .single();

          const metaAvatar =
            (authUser.user_metadata?.avatar_url as string | undefined) ||
            (authUser.user_metadata?.picture as string | undefined) ||
            null;
          const role = dbUser?.role || "user";
          setCurrentUser({
            id: authUser.id,
            email: dbUser?.email || authUser.email,
            role,
          });
          setAvatarError(false);
          setCurrentProfile((prev) => ({
            full_name:
              dbUser?.full_name ||
              (authUser.user_metadata?.full_name as string | undefined) ||
              prev?.full_name ||
              authUser.email ||
              "Account",
            avatar_url:
              (dbUser as { avatar_url?: string | null } | null)?.avatar_url ||
              metaAvatar ||
              prev?.avatar_url ||
              null,
            role,
          }));
          setProfileLoading(false);
        } else if (user) {
          setCurrentUser(null);
          setCurrentProfile(null);
        }
      } catch {
        setProfileLoading(false);
      }
    };

    fetchUserAndRole();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        if (session?.user) {
          const { data: dbUser } = await supabase
            .from("profiles")
            .select("id, full_name, email, avatar_url, role")
            .eq("id", session.user.id)
            .single();

          const metaAvatar =
            (session.user.user_metadata?.avatar_url as string | undefined) ||
            (session.user.user_metadata?.picture as string | undefined) ||
            null;
          const role = dbUser?.role || "user";
          setCurrentUser({
            id: session.user.id,
            email: dbUser?.email || session.user.email,
            role,
          });
          setAvatarError(false);
          setCurrentProfile((prev) => ({
            full_name:
              dbUser?.full_name ||
              (session.user.user_metadata?.full_name as string | undefined) ||
              prev?.full_name ||
              session.user.email ||
              "Account",
            avatar_url:
              (dbUser as { avatar_url?: string | null } | null)?.avatar_url ||
              metaAvatar ||
              prev?.avatar_url ||
              null,
            role,
          }));
        }
      } else if (event === "SIGNED_OUT") {
        setCurrentUser(null);
        setCurrentProfile(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [user]);

  const pathname = usePathname();
  const { location, openModal } = useLocation();
  const { t } = useI18n();

  const avatarUrl = currentProfile?.avatar_url;
  const displayName = currentProfile?.full_name || currentUser?.email || "Account";
  const shortLocation = location ? location.split(",")[0].trim() : null;

  React.useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  const isForYouActive = pathname === "/";
  const isCategoriesActive =
    pathname.startsWith("/categories") || pathname.startsWith("/shop");
  const isToolsActive =
    pathname.startsWith("/size-finder") ||
    pathname.startsWith("/poshak-builder") ||
    pathname.startsWith("/seva-calendar");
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

  const navLinkClass = (active: boolean) =>
    `relative py-1.5 text-[13px] lg:text-sm whitespace-nowrap rounded-md transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37] ${
      active
        ? "font-semibold text-[#172A40] after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:rounded-full after:bg-[#172A40]"
        : "font-medium text-[#292929] hover:text-[#172A40]"
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#F8F5EF]/95 backdrop-blur-md shadow-[0_1px_12px_rgba(30,46,59,0.06)] border-b border-[#E5DDD0] transition-colors">
        {/* Announcement Strip (rendered only when DB announcements exist) */}
        <AnnouncementRibbon initialAnnouncements={announcements} />

        <div className="container mx-auto max-w-7xl px-2.5 min-[360px]:px-3.5 sm:px-6 lg:px-8">
          <div className="flex h-16 md:h-[74px] items-center justify-between gap-2 md:gap-4 lg:gap-6">
            {/* LEFT: Mobile Hamburger + Brand Identity */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-initial md:shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label={mobileMenuOpen ? t("header.closeMenu") : t("header.openMenu")}
                aria-expanded={mobileMenuOpen}
                className="flex md:hidden h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center -ml-1 rounded-xl text-[#172A40] hover:bg-[#E5DDD0] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              <Link
                href="/"
                className="group flex items-center gap-2 sm:gap-2.5 min-w-0 transition-opacity hover:opacity-95 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
                aria-label={t("brand.name")}
              >
                <div className="flex h-8 w-8 md:h-10 md:w-10 items-center justify-center rounded-full bg-white border border-[#E5DDD0] shadow-2xs transition-transform duration-200 group-hover:scale-105 p-1 shrink-0 overflow-hidden">
                  <BrandLogoImage size={40} priority />
                </div>

                <div className="flex flex-col min-w-0">
                  <span className="font-serif text-[15px] min-[360px]:text-[16px] sm:text-lg md:text-xl lg:text-[22px] font-bold tracking-tight text-[#172A40] group-hover:text-[#722F37] transition-colors leading-[1.2] md:leading-[1.25] py-0.5 whitespace-normal break-words md:whitespace-nowrap">
                    {t("brand.name")}
                  </span>
                  <span className="hidden lg:block text-[9px] uppercase tracking-[0.2em] text-[#292929]/80 font-medium">
                    {t("header.brandTagline")}
                  </span>
                </div>
              </Link>
            </div>

            {/* CENTER: Clean Essential Navigation (Desktop & Tablet) */}
            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center justify-center flex-1 min-w-0 gap-5 lg:gap-8 font-sans"
            >
                {/* 1. For You */}
                <Link href="/" className={navLinkClass(isForYouActive)}>
                  {t("header.forYou")}
                </Link>

                {/* 2. Categories Dropdown */}
                <div
                  ref={categoriesDropdownRef}
                  className="relative py-2"
                  onMouseEnter={handleCategoriesMouseEnter}
                  onMouseLeave={handleCategoriesMouseLeave}
                >
                  <Link
                    href="/categories"
                    onClick={() => setCategoriesDropdownOpen(false)}
                    aria-expanded={categoriesDropdownOpen}
                    className={`${navLinkClass(isCategoriesActive)} inline-flex items-center gap-1 cursor-pointer`}
                  >
                    <span>{t("header.categories")}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        categoriesDropdownOpen ? "rotate-180 text-[#722F37]" : ""
                      }`}
                    />
                  </Link>

                  <div
                    onMouseEnter={handleCategoriesMouseEnter}
                    onMouseLeave={handleCategoriesMouseLeave}
                    aria-hidden={!categoriesDropdownOpen}
                    className={`absolute top-full left-0 pt-2 w-72 z-50 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-left ${
                      categoriesDropdownOpen
                        ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
                        : "opacity-0 translate-y-1.5 scale-[0.98] pointer-events-none"
                    }`}
                  >
                    <div className="bg-white/98 backdrop-blur-md border border-[#E5DDD0] rounded-2xl shadow-[0_18px_42px_rgba(44,29,19,0.12)] py-2 overflow-hidden">
                      <div className="px-4 py-2 border-b border-[#E5DDD0] flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#722F37]">
                          {t("header.mainCollections")}
                        </span>
                        <Link
                          href="/categories"
                          onClick={() => setCategoriesDropdownOpen(false)}
                          tabIndex={categoriesDropdownOpen ? 0 : -1}
                          className="text-[11px] font-medium text-[#292929] hover:text-[#172A40] hover:underline"
                        >
                          {t("header.allCategories")}
                        </Link>
                      </div>

                      <div className="max-h-80 overflow-y-auto py-1 divide-y divide-[#E5DDD0]/60">
                        {mainCategories && mainCategories.length > 0 ? (
                          mainCategories.map((cat) => {
                            const subcats = getSubcategories(cat.id);
                            const hasSubs = subcats.length > 0;
                            const isExpanded = Boolean(expandedCats[cat.id]);

                            return (
                              <div key={cat.id} className="flex flex-col">
                                <div className="flex items-center justify-between px-4 py-2 hover:bg-[#F8F5EF] transition-colors group">
                                  <Link
                                    href={`/shop?category=${cat.slug}`}
                                    onClick={() => setCategoriesDropdownOpen(false)}
                                    tabIndex={categoriesDropdownOpen ? 0 : -1}
                                    className="text-xs font-semibold text-[#172A40] group-hover:text-[#172A40] transition-colors flex-1 truncate"
                                  >
                                    {cat.name}
                                  </Link>

                                  {hasSubs && (
                                    <button
                                      type="button"
                                      onClick={(e) => toggleCategoryExpand(cat.id, e)}
                                      tabIndex={categoriesDropdownOpen ? 0 : -1}
                                      aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                                      className="p-1 rounded-md text-[#292929] hover:text-[#172A40] hover:bg-white transition-colors ml-1.5 cursor-pointer"
                                    >
                                      <ChevronDown
                                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                          isExpanded ? "rotate-180 text-[#722F37]" : ""
                                        }`}
                                      />
                                    </button>
                                  )}
                                </div>

                                {hasSubs && isExpanded && (
                                  <div className="bg-[#F8F5EF]/60 pl-5 pr-3 py-1 flex flex-col space-y-1 border-l-2 border-[#722F37]/40 ml-4 my-0.5">
                                    {subcats.map((sub) => {
                                      const subSubs = getSubcategories(sub.id);
                                      const hasSubSubs = subSubs.length > 0;
                                      const isSubExpanded = Boolean(expandedCats[sub.id]);

                                      return (
                                        <div key={sub.id} className="flex flex-col">
                                          <div className="flex items-center justify-between py-1">
                                            <Link
                                              href={`/shop?category=${sub.slug}`}
                                              onClick={() => setCategoriesDropdownOpen(false)}
                                              className="text-[11px] font-medium text-[#292929] hover:text-[#172A40] transition-colors flex-1 truncate"
                                            >
                                              {sub.name}
                                            </Link>
                                            {hasSubSubs && (
                                              <button
                                                type="button"
                                                onClick={(e) => toggleCategoryExpand(sub.id, e)}
                                                className="p-0.5 rounded text-[#292929] hover:text-[#172A40] cursor-pointer"
                                              >
                                                <ChevronDown
                                                  className={`h-3 w-3 transition-transform ${
                                                    isSubExpanded ? "rotate-180 text-[#722F37]" : ""
                                                  }`}
                                                />
                                              </button>
                                            )}
                                          </div>
                                          {hasSubSubs && isSubExpanded && (
                                            <div className="pl-3 py-0.5 flex flex-col space-y-0.5 border-l border-[#722F37]/25 ml-2">
                                              {subSubs.map((ssc) => (
                                                <Link
                                                  key={ssc.id}
                                                  href={`/shop?category=${ssc.slug}`}
                                                  onClick={() => setCategoriesDropdownOpen(false)}
                                                  className="py-0.5 text-[10px] text-[#292929] hover:text-[#172A40] transition-colors truncate"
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
                          <div className="px-4 py-4 text-xs text-[#292929] text-center">
                            {t("header.loadingCategories")}
                          </div>
                        )}
                      </div>

                      <div className="p-2 border-t border-[#E5DDD0] bg-[#FFFFFF] rounded-b-2xl">
                        <Link
                          href="/categories"
                          onClick={() => setCategoriesDropdownOpen(false)}
                          tabIndex={categoriesDropdownOpen ? 0 : -1}
                          className="block w-full py-1.5 text-center text-xs font-semibold text-[#722F37] hover:text-[#172A40] transition-colors"
                        >
                          {t("header.allCategoriesArrow")}
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Sacred Tools Dropdown */}
                <div
                  ref={toolsDropdownRef}
                  className="relative py-2"
                  onMouseEnter={handleToolsMouseEnter}
                  onMouseLeave={handleToolsMouseLeave}
                >
                  <button
                    type="button"
                    onClick={() => setToolsDropdownOpen((prev) => !prev)}
                    aria-expanded={toolsDropdownOpen}
                    className={`${navLinkClass(isToolsActive)} inline-flex items-center gap-1 cursor-pointer`}
                  >
                    <span>{t("header.sacredTools")}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        toolsDropdownOpen ? "rotate-180 text-[#722F37]" : ""
                      }`}
                    />
                  </button>

                  <div
                    onMouseEnter={handleToolsMouseEnter}
                    onMouseLeave={handleToolsMouseLeave}
                    aria-hidden={!toolsDropdownOpen}
                    className={`absolute top-full left-0 pt-2 w-60 z-50 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-left ${
                      toolsDropdownOpen
                        ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
                        : "opacity-0 translate-y-1.5 scale-[0.98] pointer-events-none"
                    }`}
                  >
                    <div className="bg-white/98 backdrop-blur-md border border-[#E5DDD0] rounded-2xl shadow-[0_18px_42px_rgba(44,29,19,0.12)] p-2 space-y-1">
                      <Link
                        href="/size-finder"
                        onClick={() => setToolsDropdownOpen(false)}
                        tabIndex={toolsDropdownOpen ? 0 : -1}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#172A40] hover:bg-[#F8F5EF] hover:text-[#172A40] transition-colors"
                      >
                        <Ruler className="h-4 w-4 text-[#722F37] shrink-0" />
                        <span>{t("header.sizeFinder")}</span>
                      </Link>
                      <Link
                        href="/poshak-builder"
                        onClick={() => setToolsDropdownOpen(false)}
                        tabIndex={toolsDropdownOpen ? 0 : -1}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#172A40] hover:bg-[#F8F5EF] hover:text-[#172A40] transition-colors"
                      >
                        <Sparkles className="h-4 w-4 text-[#722F37] shrink-0" />
                        <span>{t("header.poshakBuilder")}</span>
                      </Link>
                      <Link
                        href="/seva-calendar"
                        onClick={() => setToolsDropdownOpen(false)}
                        tabIndex={toolsDropdownOpen ? 0 : -1}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#172A40] hover:bg-[#F8F5EF] hover:text-[#172A40] transition-colors"
                      >
                        <CalendarDays className="h-4 w-4 text-[#722F37] shrink-0" />
                        <span>{t("header.sevaCalendar")}</span>
                      </Link>
                    </div>
                  </div>
                </div>

                {/* 4. My Orders */}
                <Link href={myOrdersHref} className={navLinkClass(isOrdersActive)}>
                  {t("header.myOrders")}
                </Link>
              </nav>

            {/* RIGHT: Minimal Luxury Icon Cluster (Search · Language · Location · Bag · Account) */}
            <div className="flex items-center justify-end gap-0.5 sm:gap-1 md:gap-1.5 shrink-0">
              {/* Search Icon Trigger */}
              <button
                ref={searchButtonRef}
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  setCategoriesDropdownOpen(false);
                  setToolsDropdownOpen(false);
                  setSearchOpen((prev) => !prev);
                }}
                aria-label="Search store"
                aria-expanded={searchOpen}
                title="Search offerings, categories or SKU"
                className={`flex items-center justify-center h-10 w-9.5 min-h-[44px] min-w-[38px] md:h-9.5 md:w-9.5 md:min-h-0 md:min-w-0 rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37] ${
                  searchOpen
                    ? "bg-[#E5DDD0] text-[#172A40]"
                    : "text-[#172A40] hover:bg-[#E5DDD0] hover:text-[#172A40]"
                }`}
              >
                <Search className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
              </button>

              {/* Language Globe Icon + Popover */}
              <LanguageSwitcher variant="mobile-compact" className="md:hidden" />
              <div className="hidden md:flex items-center">
                <LanguageSwitcher />
              </div>

              {/* Location Pin Icon (opens LocationModal) */}
              <button
                type="button"
                onClick={() => openModal(false)}
                aria-label={t("header.locationSelector")}
                title={
                  location
                    ? `${t("header.deliveryPrefix", { location })}`
                    : t("header.selectLocation")
                }
                className="relative hidden min-[400px]:flex items-center justify-center h-10 w-9.5 min-h-[44px] min-w-[38px] md:h-9.5 md:w-9.5 md:min-h-0 md:min-w-0 rounded-full text-[#172A40] hover:bg-[#E5DDD0] hover:text-[#172A40] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
              >
                <MapPin className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
                {location && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 md:top-1.5 md:right-1.5 h-1.5 w-1.5 rounded-full bg-[#722F37]"
                  />
                )}
              </button>

              {/* Wishlist Heart Link + Badge */}
              <Link
                href="/wishlist"
                aria-label="Saved Wishlist"
                title="Saved Wishlist"
                className="relative hidden min-[380px]:flex items-center justify-center h-10 w-9.5 min-h-[44px] min-w-[38px] md:h-9.5 md:w-9.5 md:min-h-0 md:min-w-0 rounded-full text-[#172A40] hover:bg-[#E5DDD0] hover:text-[#172A40] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
              >
                <Heart className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
                {mounted && wishlistCount > 0 && (
                  <span className="pointer-events-none absolute top-1 right-0.5 md:top-0.5 md:right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#722F37] px-1 text-[9px] font-bold text-[#172A40] shadow-xs">
                    {wishlistCount > 99 ? "99+" : wishlistCount}
                  </span>
                )}
              </Link>

              {/* Shopping Bag Trigger + Live Badge */}
              <button
                type="button"
                onClick={openDrawer}
                aria-label={cartAriaLabel}
                className="group relative flex h-10 w-9.5 min-h-[44px] min-w-[38px] md:h-9.5 md:w-9.5 md:min-h-0 md:min-w-0 items-center justify-center rounded-full text-[#172A40] hover:bg-[#E5DDD0] hover:text-[#172A40] active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
              >
                <ShoppingBag className="h-[18px] w-[18px] stroke-[1.75] transition-transform duration-200 group-hover:scale-105" />
                {mounted && displayCartCount > 0 && (
                  <span
                    key={displayCartCount}
                    className="pointer-events-none absolute top-1 right-0.5 md:top-0.5 md:right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#172A40] px-1 text-[9px] font-bold text-white shadow-xs luxury-qty-pop"
                  >
                    {displayCartCount > 99 ? "99+" : displayCartCount}
                  </span>
                )}
              </button>

              {/* Account / Auth Dropdown */}
              <div ref={userMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-label={t("header.accountMenu")}
                  aria-expanded={userMenuOpen}
                  className="flex items-center justify-center h-10 w-9.5 min-h-[44px] min-w-[38px] md:h-9.5 md:w-9.5 md:min-h-0 md:min-w-0 rounded-full text-[#172A40] hover:bg-[#E5DDD0] hover:text-[#172A40] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
                >
                  {currentUser && avatarUrl && !avatarError ? (
                    <div className="h-8 w-8 rounded-full overflow-hidden ring-1 ring-[#E5DDD0] bg-[#E5DDD0] shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarError(true)}
                        className="w-full h-full object-cover rounded-full"
                      />
                    </div>
                  ) : currentUser ? (
                    <div className="h-8 w-8 rounded-full bg-[#E5DDD0] text-[#172A40] ring-1 ring-[#722F37]/50 flex items-center justify-center font-bold text-xs shrink-0">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  ) : (
                    <UserIcon className="h-[18px] w-[18px] stroke-[1.75]" />
                  )}
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 sm:w-56 bg-white border border-[#E5DDD0] rounded-2xl shadow-[0_18px_42px_rgba(41,32,29,0.12)] py-2 z-50 text-xs font-sans animate-in fade-in zoom-in-95 duration-150">
                    {profileLoading ? (
                      <div className="px-4 py-4 text-center text-[#292929]">
                        <span className="text-xs">{t("header.loadingProfile")}</span>
                      </div>
                    ) : currentUser ? (
                      <>
                        <div className="px-4 py-2.5 border-b border-[#E5DDD0]">
                          <p className="font-semibold text-sm text-[#172A40] truncate">
                            {displayName}
                          </p>
                          <p className="text-[#292929] truncate text-[11px]">
                            {currentUser.email}
                          </p>
                        </div>

                        <div className="py-1">
                          {isAdmin && (
                            <Link
                              href="/admin"
                              onClick={() => setUserMenuOpen(false)}
                              className="flex items-center gap-2 px-4 py-2.5 text-[#172A40] hover:bg-[#F8F5EF] hover:text-[#172A40] transition-colors font-medium"
                            >
                              <svg
                                className="h-4 w-4 text-[#722F37]"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                              >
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
                            className="flex items-center gap-2 px-4 py-2.5 text-[#172A40] hover:bg-[#F8F5EF] transition-colors"
                          >
                            <UserIcon className="h-4 w-4 text-[#292929]" />
                            <span>{t("header.myAccount")}</span>
                          </Link>
                        </div>

                        <div className="pt-1 border-t border-[#E5DDD0]">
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
                      <div className="py-1">
                        <Link
                          href="/login"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-[#172A40] hover:bg-[#F8F5EF] hover:text-[#172A40] transition-colors font-medium text-sm"
                        >
                          <UserIcon className="h-4 w-4 text-[#722F37]" />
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

        {/* Expandable Search Popover Bar (Desktop, Tablet & Mobile) */}
        {searchOpen && (
          <div
            ref={searchPanelRef}
            className="border-t border-[#E5DDD0] bg-white/98 backdrop-blur-md py-3 px-3 sm:px-6 shadow-[0_14px_34px_rgba(44,29,19,0.08)] animate-in fade-in slide-in-from-top-1 duration-150"
          >
            <div className="container mx-auto max-w-2xl flex items-center gap-2.5">
              <div className="flex-1 min-w-0">
                <SearchBar autoFocus onNavigate={() => setSearchOpen(false)} />
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#292929] hover:bg-[#E5DDD0] hover:text-[#172A40] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
        {/* SECOND ROW: Fabindia-Style Category Bar + Full-Width 4-Column Mega-Menu (Desktop & Tablet) */}
        <div
          className="hidden md:block relative border-t border-[#E5DDD0]/75 bg-[#F8F5EF]"
          onMouseLeave={scheduleMegaClose}
        >
          <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <nav
              aria-label="Store Categories"
              className="flex items-center justify-center gap-4 lg:gap-7 overflow-x-auto no-scrollbar h-11 text-xs lg:text-[13px] font-sans"
            >
              {mainCategories.map((cat) => {
                const isMegaActive = activeMegaCategoryId === cat.id;
                return (
                  <div
                    key={cat.id}
                    onMouseEnter={() => openMegaCategory(cat.id)}
                    className="shrink-0 h-full flex items-center"
                  >
                    <Link
                      href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                      onClick={() => setActiveMegaCategoryId(null)}
                      className={`relative py-1 whitespace-nowrap transition-colors ${
                        isMegaActive
                          ? "font-semibold text-[#172A40] after:absolute after:inset-x-0 after:-bottom-1 after:h-[2px] after:bg-[#172A40]"
                          : "font-medium text-[#172A40] hover:text-[#172A40]"
                      }`}
                    >
                      {cat.name}
                    </Link>
                  </div>
                );
              })}

              {!mainCategories.some((c) => /chitrapatt/i.test(c.slug)) && (
                <Link
                  href="/shop?category=chitrapatt"
                  onMouseEnter={() => setActiveMegaCategoryId(null)}
                  className="shrink-0 whitespace-nowrap font-medium text-[#172A40] hover:text-[#172A40] transition-colors"
                >
                  Chitrapatt
                </Link>
              )}

              <span aria-hidden="true" className="h-3.5 w-px bg-[#E5DDD0] shrink-0" />

              <Link
                href="/shop?sort=newest"
                onMouseEnter={() => setActiveMegaCategoryId(null)}
                className="shrink-0 whitespace-nowrap font-medium text-[#722F37] hover:text-[#172A40] transition-colors"
              >
                New Arrivals
              </Link>
              <Link
                href="/#shop-the-combo"
                onMouseEnter={() => setActiveMegaCategoryId(null)}
                className="shrink-0 whitespace-nowrap font-semibold text-[#172A40] hover:underline transition-colors"
              >
                Festive Combos
              </Link>
            </nav>
          </div>

          {/* Full-Width 4-Column Warm Ivory Mega-Menu */}
          {(() => {
            const activeCat = mainCategories.find(
              (c) => c.id === activeMegaCategoryId
            );
            if (!activeCat) return null;
            const subcats = getSubcategories(activeCat.id);
            const catImg =
              activeCat.image_url && !activeCat.image_url.includes("default-category.svg")
                ? activeCat.image_url
                : "/images/mathura-poshak-campaign.jpg";

            return (
              <div
                onMouseEnter={() => openMegaCategory(activeCat.id)}
                onMouseLeave={scheduleMegaClose}
                className="absolute inset-x-0 top-full z-50 border-y border-[#722F37]/30 bg-[#F8F5EF] shadow-[0_24px_48px_rgba(30,46,59,0.14)] animate-in fade-in slide-in-from-top-1 duration-150"
              >
                <div className="container mx-auto max-w-7xl px-6 lg:px-8 py-7">
                  <div className="grid grid-cols-12 gap-6 lg:gap-8">
                    {/* Column 1: Shop By Product (Supabase Subcategories) */}
                    <div className="col-span-4 space-y-3 border-r border-[#E5DDD0]/80 pr-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#722F37]">
                        Shop By Product
                      </p>
                      {subcats.length > 0 ? (
                        <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {subcats.map((sub) => (
                            <li key={sub.id}>
                              <Link
                                href={`/shop?category=${encodeURIComponent(sub.slug)}`}
                                onClick={() => setActiveMegaCategoryId(null)}
                                className="block py-1 text-xs font-medium text-[#172A40] hover:text-[#172A40] hover:translate-x-1 transition-all truncate"
                              >
                                {sub.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#292929]">
                          Explore all curated {activeCat.name} offerings directly in our catalog.
                        </p>
                      )}
                    </div>

                    {/* Column 2: Shop By Occasion / Collection */}
                    <div className="col-span-3 space-y-3 border-r border-[#E5DDD0]/80 pr-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#722F37]">
                        Shop By Occasion
                      </p>
                      <ul className="space-y-1.5 text-xs font-medium text-[#172A40]">
                        <li>
                          <Link
                            href={`/shop?category=${encodeURIComponent(activeCat.slug)}&sort=newest`}
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Daily Shringar
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/collections/janmashtami"
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Janmashtami &amp; Festive
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/shop?category=mandir-set"
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Temple Essentials
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/shop?category=chitrapatt"
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Custom Chitrapatt Frames
                          </Link>
                        </li>
                      </ul>
                    </div>

                    {/* Column 3: Shop By Price */}
                    <div className="col-span-2 space-y-3 border-r border-[#E5DDD0]/80 pr-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#722F37]">
                        Shop By Price
                      </p>
                      <ul className="space-y-1.5 text-xs font-medium text-[#172A40]">
                        <li>
                          <Link
                            href={`/shop?category=${encodeURIComponent(activeCat.slug)}&maxPrice=499`}
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Under ₹499
                          </Link>
                        </li>
                        <li>
                          <Link
                            href={`/shop?category=${encodeURIComponent(activeCat.slug)}&maxPrice=999`}
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Under ₹999
                          </Link>
                        </li>
                        <li>
                          <Link
                            href={`/shop?category=${encodeURIComponent(activeCat.slug)}&maxPrice=1999`}
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Under ₹1,999
                          </Link>
                        </li>
                        <li>
                          <Link
                            href={`/shop?category=${encodeURIComponent(activeCat.slug)}&minPrice=2000`}
                            onClick={() => setActiveMegaCategoryId(null)}
                            className="block py-1 hover:text-[#172A40] hover:translate-x-1 transition-all"
                          >
                            Premium Sets
                          </Link>
                        </li>
                      </ul>
                    </div>

                    {/* Column 4: Featured Visual Card */}
                    <div className="col-span-3">
                      <Link
                        href={`/shop?category=${encodeURIComponent(activeCat.slug)}`}
                        onClick={() => setActiveMegaCategoryId(null)}
                        className="group block overflow-hidden rounded-2xl border border-[#E5DDD0] bg-[#F8F5EF] shadow-2xs hover:border-[#722F37] transition-all"
                      >
                        <div className="relative h-36 w-full overflow-hidden bg-[#E5DDD0]">
                          <Image
                            src={catImg}
                            alt={activeCat.name}
                            fill
                            sizes="260px"
                            unoptimized={
                              catImg.startsWith("http") ||
                              catImg.startsWith("blob:") ||
                              catImg.startsWith("data:")
                            }
                            className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-3.5 flex items-center justify-between gap-2">
                          <span className="font-serif text-sm font-semibold text-[#172A40] group-hover:text-[#172A40] transition-colors truncate">
                            Shop All {activeCat.name}
                          </span>
                          <ArrowRight className="h-4 w-4 text-[#722F37] shrink-0 transition-transform group-hover:translate-x-1" />
                        </div>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </header>

      {/* MOBILE NAVIGATION DRAWER (Clean Slide-up Drawer without removed items) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
          <button
            type="button"
            aria-label={t("header.toggleMenuAria")}
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-[#23150C]/45 backdrop-blur-[2px] animate-in fade-in duration-200"
          />
          <div className="relative z-10 w-full rounded-t-3xl border-t border-[#E5DDD0] bg-white px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto overscroll-contain shadow-[0_-12px_40px_rgba(35,21,12,0.22)] animate-in slide-in-from-bottom duration-250">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#D7C7AE]" />
            <div className="mb-3 flex items-center justify-between border-b border-[#E5DDD0] pb-2.5">
              <span className="font-serif text-base font-bold text-[#172A40]">
                {t("brand.name")}
              </span>
              <button
                type="button"
                aria-label={t("header.closeMenu")}
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DDD0] text-[#172A40] hover:bg-[#F8F5EF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav aria-label="Mobile Navigation" className="flex flex-col gap-2 font-sans">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className={`text-base font-medium py-1.5 rounded-md transition-colors ${
                  isForYouActive ? "text-[#722F37]" : "text-[#172A40] hover:text-[#172A40]"
                }`}
              >
                {t("header.forYouMobile")}
              </Link>

              {/* Mobile Categories Accordion */}
              <div className="py-2 border-t border-[#E5DDD0]">
                <div className="flex items-center justify-between py-1">
                  <button
                    type="button"
                    onClick={() => toggleMobileAccordion("categories")}
                    aria-expanded={Boolean(mobileAccordions.categories)}
                    className="flex flex-1 items-center justify-between text-left py-1 text-sm font-semibold uppercase tracking-wider text-[#722F37] cursor-pointer"
                  >
                    <span>{t("header.categories")}</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        mobileAccordions.categories ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <Link
                    href="/categories"
                    onClick={() => setMobileMenuOpen(false)}
                    className="ml-3 text-xs text-[#292929] hover:underline"
                  >
                    {t("header.viewAll")}
                  </Link>
                </div>

                {mobileAccordions.categories && (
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
                                className="flex items-center gap-2 py-1 text-xs font-semibold text-[#172A40] hover:text-[#172A40] flex-1 truncate"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-[#722F37]/70 shrink-0" />
                                <span className="truncate">{cat.name}</span>
                              </Link>
                              {hasSubs && (
                                <button
                                  type="button"
                                  onClick={(e) => toggleCategoryExpand(cat.id, e)}
                                  className="p-1 rounded text-[#292929] hover:text-[#172A40] cursor-pointer"
                                >
                                  <ChevronDown
                                    className={`h-3 w-3 transition-transform ${
                                      isExpanded ? "rotate-180 text-[#722F37]" : ""
                                    }`}
                                  />
                                </button>
                              )}
                            </div>
                            {hasSubs && isExpanded && (
                              <div className="pl-4 py-0.5 flex flex-col space-y-1 border-l border-[#722F37]/25 ml-2">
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
                                          className="text-[11px] text-[#292929] hover:text-[#172A40] py-0.5 truncate flex-1"
                                        >
                                          {sub.name}
                                        </Link>
                                        {hasSubSubs && (
                                          <button
                                            type="button"
                                            onClick={(e) => toggleCategoryExpand(sub.id, e)}
                                            className="p-1 rounded text-[#292929] hover:text-[#172A40] cursor-pointer"
                                          >
                                            <ChevronDown
                                              className={`h-2.5 w-2.5 transition-transform ${
                                                isSubExpanded ? "rotate-180 text-[#722F37]" : ""
                                              }`}
                                            />
                                          </button>
                                        )}
                                      </div>
                                      {hasSubSubs && isSubExpanded && (
                                        <div className="pl-3 py-0.5 flex flex-col space-y-0.5 border-l border-[#722F37]/20 ml-1.5">
                                          {subSubs.map((ssc) => (
                                            <Link
                                              key={ssc.id}
                                              href={`/shop?category=${ssc.slug}`}
                                              onClick={() => setMobileMenuOpen(false)}
                                              className="text-[10px] text-[#292929] hover:text-[#172A40] py-0.5 truncate"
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
                        className="text-xs text-[#292929] py-1"
                      >
                        {t("header.browseCategories")}
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* Mobile Sacred Tools Accordion */}
              <div className="py-2 border-t border-[#E5DDD0]">
                <button
                  type="button"
                  onClick={() => toggleMobileAccordion("tools")}
                  aria-expanded={Boolean(mobileAccordions.tools)}
                  className="flex w-full items-center justify-between py-1 text-sm font-semibold uppercase tracking-wider text-[#722F37] cursor-pointer"
                >
                  <span>{t("header.sacredTools")}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      mobileAccordions.tools ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {mobileAccordions.tools && (
                  <div className="mt-2 grid grid-cols-1 gap-1.5 pl-1">
                    <Link
                      href="/size-finder"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-[42px] items-center gap-2.5 rounded-lg border border-[#E5DDD0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#172A40]"
                    >
                      <Ruler className="h-4 w-4 text-[#722F37]" />
                      <span>{t("header.sizeFinder")}</span>
                    </Link>
                    <Link
                      href="/poshak-builder"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-[42px] items-center gap-2.5 rounded-lg border border-[#E5DDD0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#172A40]"
                    >
                      <Sparkles className="h-4 w-4 text-[#722F37]" />
                      <span>{t("header.poshakBuilder")}</span>
                    </Link>
                    <Link
                      href="/seva-calendar"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-[42px] items-center gap-2.5 rounded-lg border border-[#E5DDD0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#172A40]"
                    >
                      <CalendarDays className="h-4 w-4 text-[#722F37]" />
                      <span>{t("header.sevaCalendar")}</span>
                    </Link>
                  </div>
                )}
              </div>

              <Link
                href={myOrdersHref}
                onClick={() => setMobileMenuOpen(false)}
                className={`text-base font-medium py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37] ${
                  isOrdersActive ? "text-[#722F37]" : "text-[#292929] hover:text-[#172A40]"
                }`}
              >
                {t("header.myOrders")}
              </Link>

              <Link
                href="/shop"
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-[#292929] hover:text-[#172A40] py-1.5 transition-colors"
              >
                {t("header.allOfferings")}
              </Link>

              <LanguageSwitcher variant="drawer" />

              <div className="pt-3 border-t border-[#E5DDD0] flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openModal(false);
                  }}
                  className="w-full min-h-[44px] flex items-start gap-2.5 text-sm font-medium text-[#172A40] py-2 px-1 text-left rounded-lg hover:bg-[#F8F5EF] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#722F37]"
                >
                  <MapPin className="h-4 w-4 text-[#722F37] shrink-0 mt-0.5" />
                  <span className="whitespace-normal break-words leading-snug line-clamp-2">
                    {location
                      ? t("header.deliveryPrefix", { location })
                      : t("header.selectLocation")}
                  </span>
                </button>

                {currentUser ? (
                  <div className="flex flex-col gap-2 pt-2 border-t border-[#E5DDD0]">
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 text-sm font-semibold text-[#172A40] py-1"
                      >
                        <svg
                          className="h-4 w-4 text-[#722F37]"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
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
                      className="flex items-center gap-2 text-sm font-semibold text-[#172A40] py-1"
                    >
                      <UserIcon className="h-4 w-4 text-[#292929]" />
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
                  <div className="flex flex-col gap-2 pt-2 border-t border-[#E5DDD0]">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 text-sm font-semibold text-[#172A40] py-1"
                    >
                      <UserIcon className="h-4 w-4 text-[#722F37]" />
                      <span>{t("header.login")}</span>
                    </Link>
                  </div>
                )}
              </div>
            </nav>
          </div>
        </div>
      )}

    </>
  );
}
