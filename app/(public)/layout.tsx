import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getLocalSession } from "@/lib/auth/local-auth";
import { resolveUserRole } from "@/lib/auth/role-check";
import { getActiveCategories } from "@/lib/store";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { BrandStatement } from "@/components/layout/brand-statement";
import { LocationProvider } from "@/components/layout/location-context";
import { LocationModal } from "@/components/layout/location-modal";
import { WhatsAppStickyButton } from "@/components/layout/whatsapp-sticky-button";
import { CartToast } from "@/components/cart/cart-toast";
import { CartProvider } from "@/components/cart/cart-context";
import { getCartUserId, getUserCart } from "@/lib/data/cart";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user: { email?: string; id?: string; role?: string } | null = null;
  let profile: { full_name: string | null; avatar_url: string | null; role?: string } | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user: supabaseUser },
      } = await supabase.auth.getUser();

      if (supabaseUser) {
        // Query authoritative database record from public.profiles
        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name, role")
          .eq("id", supabaseUser.id)
          .single();

        if (profileError) {
          console.error("Profile fetch failed:", profileError);
        }

        console.log("Authenticated user ID:", supabaseUser?.id);
        console.log("Database profile:", profileData);
        console.log("Database role:", profileData?.role);

        const role = profileData?.role || "user";
        user = {
          id: supabaseUser.id,
          email: supabaseUser.email || (profileData as any)?.email || "",
          role,
        };
        profile = {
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
        };
      }
    } catch (err) {
      console.error("PublicLayout auth retrieval error:", err);
      user = null;
      profile = null;
    }
  } else {
    const session = await getLocalSession();
    if (session) {
      const role = resolveUserRole(session);
      user = { id: session.id, email: session.email, role };
      profile = {
        full_name: session.full_name,
        avatar_url: null,
        role,
      };
    }
  }

  let categories: any[] = [];
  try {
    const fetched = await getActiveCategories();
    categories = Array.isArray(fetched) ? fetched : [];
  } catch {
    categories = [];
  }

  let initialCartItems: Record<string, number> = {};
  let initialCartCount = 0;
  try {
    const cartUserId = await getCartUserId();
    const userCart = await getUserCart(cartUserId);
    if (userCart?.items) {
      userCart.items.forEach((it) => {
        if (it.product_id) {
          initialCartItems[it.product_id] = it.quantity;
        }
      });
      initialCartCount = userCart.item_count || 0;
    }
  } catch (cartErr) {
    console.warn("[PublicLayout] Initial cart fetch non-fatal warning:", cartErr);
  }

  return (
    <LocationProvider>
<<<<<<< HEAD
      <div className="flex min-h-screen flex-col bg-background text-foreground w-full max-w-full overflow-x-clip">
        <Header user={user} profile={profile} categories={categories} />
        <main className="flex-1 min-w-0 w-full">{children}</main>
        {/* Dedicated Visual Brand Section Immediately Before Footer */}
        <BrandStatement />
        <Footer />
        <LocationModal />
        {/* Floating WhatsApp CTA */}
        <WhatsAppStickyButton />
      </div>
=======
      <CartProvider initialItems={initialCartItems} initialCount={initialCartCount}>
        <div className="flex min-h-screen flex-col bg-background text-foreground">
          <Header user={user} profile={profile} categories={categories} />
          <main className="flex-1">{children}</main>
          {/* Dedicated Visual Brand Section Immediately Before Footer */}
          <BrandStatement />
          <Footer />
          <LocationModal />
          {/* Floating WhatsApp CTA */}
          <WhatsAppStickyButton />
          {/* Global Cart Toast Notifications */}
          <CartToast />
        </div>
      </CartProvider>
>>>>>>> 7880b2d (Updated website)
    </LocationProvider>
  );
}
