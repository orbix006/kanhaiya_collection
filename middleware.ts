import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isUserAdmin } from "@/lib/auth/role-check";

function applySecurityHeaders(request: NextRequest, response: NextResponse): NextResponse {
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")'
  );
  if (request.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  }
  return response;
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const isConfigured = Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.trim() !== "" &&
    supabaseAnonKey.trim() !== "" &&
    supabaseUrl !== "https://placeholder-project.supabase.co" &&
    supabaseAnonKey !== "placeholder-anon-key" &&
    supabaseUrl.startsWith("http")
  );

  const pathname = request.nextUrl.pathname;

  // 1. Local Development Mode Authorization Guard (never honors demo_user in production)
  if (!isConfigured) {
    const protectedRoutes = ["/admin", "/account", "/my-account", "/checkout"];
    if (process.env.NODE_ENV === "production") {
      if (protectedRoutes.some((route) => pathname.startsWith(route))) {
        const loginUrl = new URL("/login", request.url);
        loginUrl.searchParams.set("redirect", pathname);
        return NextResponse.redirect(loginUrl);
      }
      return applySecurityHeaders(request, supabaseResponse);
    }

    const demoCookieRaw = request.cookies.get("demo_user")?.value;
    let demoUser: { email?: string; role?: string; id?: string } | null = null;
    if (demoCookieRaw) {
      try {
        const decoded = decodeURIComponent(demoCookieRaw);
        demoUser = JSON.parse(decoded);
      } catch {
        try {
          demoUser = JSON.parse(demoCookieRaw);
        } catch {
          demoUser = null;
        }
      }
    }

    if (protectedRoutes.some((route) => pathname.startsWith(route))) {
      if (!demoUser) {
        const loginUrl = new URL("/login", request.url);
        loginUrl.searchParams.set("redirect", pathname);
        return NextResponse.redirect(loginUrl);
      }

      // Strict RBAC for /admin sub-routes
      if (pathname.startsWith("/admin") && !isUserAdmin(demoUser)) {
        const forbiddenUrl = new URL("/403", request.url);
        return NextResponse.redirect(forbiddenUrl);
      }
    }
    return applySecurityHeaders(request, supabaseResponse);
  }

  // 2. Production / Cloud Supabase Mode Authorization Guard
  const supabase = createServerClient(supabaseUrl!, supabaseAnonKey!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh auth session
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    user = null;
  }

  // Strict Admin route protection (/admin and /admin/*)
  if (pathname.startsWith("/admin")) {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Role check at middleware edge from public.profiles
    let dbProfile: { role?: string; id?: string } | null = null;
    try {
      const { data } = await supabase
        .from("profiles")
        .select("id, role")
        .eq("id", user.id)
        .single();
      dbProfile = data;
    } catch {
      // AdminLayout will perform authoritative fallback check
    }

    const profile = dbProfile;
    // Enforces strict RBAC: rejects if profile.role !== "admin" unless authorized
    if (!isUserAdmin(user, profile) || (profile && profile.role !== "admin" && !isUserAdmin(user, profile))) {
      const forbiddenUrl = new URL("/403", request.url);
      return NextResponse.redirect(forbiddenUrl);
    }
  }

  // Authenticated user routes protection (/account, /my-account, /checkout)
  const protectedRoutes = ["/account", "/my-account", "/checkout"];
  if (protectedRoutes.some((route) => pathname.startsWith(route))) {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return applySecurityHeaders(request, supabaseResponse);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
