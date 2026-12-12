import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { GUEST_CART_COOKIE, mergeGuestCartToAuthenticatedUser } from "@/lib/data/cart";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = searchParams.get("next") ?? "/";
  const oauthError =
    searchParams.get("error_description") || searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(oauthError)}`
    );
  }

  if ((code || (tokenHash && type)) && isSupabaseConfigured()) {
    const cookieStore = await cookies();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Can happen in Server Component context
          }
        },
      },
    });

    let authError: unknown = null;

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      authError = error;
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as "signup" | "email" | "recovery" | "invite" | "magiclink" | "email_change",
      });
      authError = error;
    }

    if (!authError) {
      // Sync user_metadata fields (such as phone and full_name) to public.profiles under verified user session
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user?.id) {
          const metaPhone =
            typeof user.user_metadata?.phone === "string"
              ? user.user_metadata.phone.trim()
              : "";
          const metaFullName =
            typeof user.user_metadata?.full_name === "string"
              ? user.user_metadata.full_name.trim()
              : "";

          if (metaPhone || metaFullName) {
            await supabase
              .from("profiles")
              .upsert(
                {
                  id: user.id,
                  email: user.email || "",
                  ...(metaFullName ? { full_name: metaFullName } : {}),
                  ...(metaPhone ? { phone: metaPhone } : {}),
                  updated_at: new Date().toISOString(),
                },
                { onConflict: "id" }
              );
          }

          // Merge guest cart into authenticated user cart on OAuth/magic-link sign-in
          if (type !== "signup") {
            await mergeGuestCartToAuthenticatedUser(user.id, supabase);
          }
        }
      } catch {
        // Non-fatal fallback; loginAction also reconciles missing profile fields
      }

      // For explicit email-verification callbacks, ensure user signs in cleanly after verification
      if (type === "signup") {
        try {
          await supabase.auth.signOut();
        } catch {
          // Non-fatal if session sign-out fails
        }
      }

      const defaultNext =
        type === "signup"
          ? "/login?message=Your+email+has+been+verified+successfully.+You+can+now+log+in."
          : "/";
      const candidateNext = searchParams.has("next") ? next : defaultNext;
      const safeNext =
        candidateNext.startsWith("/") && !candidateNext.startsWith("//")
          ? candidateNext
          : defaultNext;
      const forwardedHost = request.headers.get("x-forwarded-host");
      const isLocalEnv = process.env.NODE_ENV === "development";

      const destinationUrl = isLocalEnv
        ? `${origin}${safeNext}`
        : forwardedHost
          ? `https://${forwardedHost}${safeNext}`
          : `${origin}${safeNext}`;
      const response = NextResponse.redirect(destinationUrl);
      if (type !== "signup") {
        response.cookies.delete(GUEST_CART_COOKIE);
      }
      return response;
    }
  }

  return NextResponse.redirect(
    `${origin}/login?error=Could+not+authenticate+or+verify+account.+Please+try+signing+in.`
  );
}
