import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getLocalSession } from "@/lib/auth/local-auth";
import { resolveUserRole } from "@/lib/auth/role-check";
import { getActiveCategories } from "@/lib/store";
import { getActiveAnnouncements } from "@/lib/data/cms";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { PageTransition } from "@/components/layout/page-transition";
import { BrandStatement } from "@/components/layout/brand-statement";
import { LocationProvider } from "@/components/layout/location-context";
import { LocationModal } from "@/components/layout/location-modal";
import { WhatsAppStickyButton } from "@/components/layout/whatsapp-sticky-button";
import { CartToast } from "@/components/cart/cart-toast";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { WelcomeConnectModal } from "@/components/layout/welcome-connect-modal";
import { CartProvider } from "@/components/cart/cart-context";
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
            .select("id, full_name, role")
            .eq("id", supabaseUser.id)
            .single();

          const role = profileData?.role || "user";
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
                (profileData as any)?.avatar_url ||
                supabaseUser.user_metadata?.avatar_url ||
                null,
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
          avatar_url: null,
          role,
        },
      };
    }
    return { user: null, profile: null };
  };

  const resolveCms = async () => {
    try {
      const [fetchedCategories, fetchedAnnouncements] = await Promise.all([
        getActiveCategories(),
        getActiveAnnouncements(),
      ]);
      return {
        categories: Array.isArray(fetchedCategories) ? fetchedCategories : [],
        announcements: Array.isArray(fetchedAnnouncements) ? fetchedAnnouncements : [],
      };
    } catch {
      return { categories: [] as any[], announcements: [] as any[] };
    }
  };

  const resolveCart = async () => {
    const itemsMap: Record<string, number> = {};
    let count = 0;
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
      }
    } catch (cartErr) {
      console.warn("[PublicLayout] Initial cart fetch non-fatal warning:", cartErr);
    }
    return { initialCartItems: itemsMap, initialCartCount: count };
  };

  const [lang, { user, profile }, { categories, announcements }, { initialCartItems, initialCartCount }] =
    await Promise.all([getServerLocale(), resolveUserAndProfile(), resolveCms(), resolveCart()]);

  return (
    <I18nProvider initialLang={lang}>
      <LocationProvider>
        <CartProvider initialItems={initialCartItems} initialCount={initialCartCount}>
          <div className="flex min-h-screen flex-col bg-background text-foreground w-full max-w-full overflow-x-clip">
            <Header user={user} profile={profile} categories={categories} announcements={announcements} />
            <main className="flex-1 min-w-0 w-full">
              <PageTransition>{children}</PageTransition>
            </main>
            {/* Dedicated Visual Brand Section Immediately Before Footer */}
            <BrandStatement />
            <Footer />
            <LocationModal />
            {/* Floating WhatsApp CTA */}
            <WhatsAppStickyButton />
            {/* Global Cart Slide-In Drawer, Welcome Popup & Toast Notifications */}
            <WelcomeConnectModal />
            <CartDrawer />
            <CartToast />
          </div>
        </CartProvider>
      </LocationProvider>
    </I18nProvider>
  );
}
