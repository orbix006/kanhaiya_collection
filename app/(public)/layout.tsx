import { cookies } from "next/headers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getLocalSession } from "@/lib/auth/local-auth";
import { resolveUserRole } from "@/lib/auth/role-check";
import { getActiveCategories } from "@/lib/store";
import { getActiveAnnouncements, getActiveFestiveCampaigns } from "@/lib/data/cms";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { PageTransition } from "@/components/layout/page-transition";
import { BrandStatement } from "@/components/layout/brand-statement";
import { AmbientBackground } from "@/components/layout/ambient-background";
import { CALM_MODE_COOKIE_NAME, isAmbientBgEnabled } from "@/lib/ambient-config";
import { LocationProvider } from "@/components/layout/location-context";
import { LocationModal } from "@/components/layout/location-modal";
import { WhatsAppStickyButton } from "@/components/layout/whatsapp-sticky-button";
import { CartToast } from "@/components/cart/cart-toast";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { WelcomeConnectModal } from "@/components/layout/welcome-connect-modal";
import { ScrollToTop } from "@/components/layout/scroll-to-top";
import { CartProvider } from "@/components/cart/cart-context";
import { LovedProductsProvider } from "@/components/loved/loved-context";
import { getCartUserId, getUserCart } from "@/lib/data/cart";
import { I18nProvider } from "@/lib/i18n/client";
import { getServerLocale } from "@/lib/i18n/server";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const resolveUserAndProfile = async (): Promise<{
    user: { email?: string; id?: string; role?: string } | null;
    profile: { full_name: string | null; avatar_url: string | null; role?: string } | null;
  }> => {
    if (isSupabaseConfigured()) {
      try {
        const supabase = await createClient();
        const {
          data: { user: supabaseUser },
        } = await supabase.auth.getUser();

        if (supabaseUser) {
          const { data: profileData } = await supabase
            .from("profiles")
            .select("id, full_name, avatar_url, role")
            .eq("id", supabaseUser.id)
            .single();

          const role = profileData?.role || "user";
          const metadataAvatar =
            (supabaseUser.user_metadata?.avatar_url as string | undefined) ||
            (supabaseUser.user_metadata?.picture as string | undefined) ||
            null;
          return {
            user: {
              id: supabaseUser.id,
              email: supabaseUser.email || (profileData as any)?.email || "",
              role,
            },
            profile: {
              full_name:
                profileData?.full_name ||
                supabaseUser.user_metadata?.full_name ||
                supabaseUser.email ||
                "Account",
              avatar_url:
                (profileData as any)?.avatar_url || metadataAvatar || null,
              role,
            },
          };
        }
      } catch {
        return { user: null, profile: null };
      }
      return { user: null, profile: null };
    }

    const session = await getLocalSession();
    if (session) {
      const role = resolveUserRole(session);
      return {
        user: { id: session.id, email: session.email, role },
        profile: {
          full_name: session.full_name,
          avatar_url: (session as { avatar_url?: string | null }).avatar_url || null,
          role,
        },
      };
    }
    return { user: null, profile: null };
  };

  const ambientEnabled = isAmbientBgEnabled();
  const cookieStore = ambientEnabled ? await cookies() : null;
  const initialCalmMode =
    cookieStore?.get(CALM_MODE_COOKIE_NAME)?.value === "1";

  const resolveCms = async () => {
    try {
      const [fetchedCategories, fetchedAnnouncements, fetchedCampaigns] =
        await Promise.all([
          getActiveCategories(),
          getActiveAnnouncements(),
          ambientEnabled ? getActiveFestiveCampaigns() : Promise.resolve([]),
        ]);
      return {
        categories: (Array.isArray(fetchedCategories) ? fetchedCategories : []) as any[],
        announcements: (Array.isArray(fetchedAnnouncements) ? fetchedAnnouncements : []) as any[],
        activeFestivalName:
          Array.isArray(fetchedCampaigns) && fetchedCampaigns[0]
            ? (fetchedCampaigns[0] as any).name || (fetchedCampaigns[0] as any).title || null
            : null,
      };
    } catch {
      return {
        categories: [] as any[],
        announcements: [] as any[],
        activeFestivalName: null as string | null,
      };
    }
  };

  const resolveCart = async () => {
    const itemsMap: Record<string, number> = {};
    let count = 0;
    let subtotal = 0;
    let freeEnabled = false;
    let threshold = 0;
    let amountForFree = 0;
    try {
      const cartUserId = await getCartUserId();
      const userCart = await getUserCart(cartUserId);
      if (userCart?.items) {
        userCart.items.forEach((it) => {
          if (it.product_id) {
            itemsMap[it.product_id] = it.quantity;
          }
        });
        count = userCart.item_count || 0;
        subtotal = userCart.subtotal || 0;
        freeEnabled = Boolean(userCart.free_delivery_enabled && (userCart.free_shipping_threshold ?? 0) > 0);
        threshold = freeEnabled ? Number(userCart.free_shipping_threshold || 0) : 0;
        amountForFree = freeEnabled ? Number(userCart.amount_for_free_shipping ?? threshold) : 0;
      }
    } catch (cartErr) {
      console.warn("[PublicLayout] Initial cart fetch non-fatal warning:", cartErr);
    }
    return {
      initialCartItems: itemsMap,
      initialCartCount: count,
      initialSubtotal: subtotal,
      initialFreeDeliveryEnabled: freeEnabled,
      initialFreeShippingThreshold: threshold,
      initialAmountForFreeShipping: amountForFree,
    };
  };

  const [
    lang,
    { user, profile },
    { categories, announcements, activeFestivalName },
    {
      initialCartItems,
      initialCartCount,
      initialSubtotal,
      initialFreeDeliveryEnabled,
      initialFreeShippingThreshold,
      initialAmountForFreeShipping,
    },
  ] = await Promise.all([
    getServerLocale(),
    resolveUserAndProfile(),
    resolveCms(),
    resolveCart(),
  ]);

  return (
    <I18nProvider initialLang={lang}>
      <LocationProvider>
        <LovedProductsProvider>
          <CartProvider
            initialItems={initialCartItems}
            initialCount={initialCartCount}
            initialSubtotal={initialSubtotal}
            initialFreeDeliveryEnabled={initialFreeDeliveryEnabled}
            initialFreeShippingThreshold={initialFreeShippingThreshold}
            initialAmountForFreeShipping={initialAmountForFreeShipping}
          >
            <div
              className="relative flex min-h-dvh flex-col bg-transparent text-foreground w-full max-w-full overflow-x-clip"
            >
              <ScrollToTop />
              {ambientEnabled ? (
                <AmbientBackground
                  initialCalmMode={initialCalmMode}
                  activeFestivalName={activeFestivalName}
                />
              ) : null}
              <Header user={user} profile={profile} categories={categories} announcements={announcements} />
              <main className="relative z-10 flex-1 min-w-0 w-full">
                <PageTransition>{children}</PageTransition>
              </main>
              {/* Dedicated Visual Brand Section Immediately Before Footer */}
              <div className="relative z-10">
                <BrandStatement />
                <Footer />
              </div>
              <LocationModal />
              {/* Floating WhatsApp CTA */}
              <WhatsAppStickyButton />
              {/* Global Cart Slide-In Drawer, Welcome Popup & Toast Notifications */}
              <WelcomeConnectModal />
              <CartDrawer />
              <CartToast />
            </div>
          </CartProvider>
        </LovedProductsProvider>
      </LocationProvider>
    </I18nProvider>
  );
}
