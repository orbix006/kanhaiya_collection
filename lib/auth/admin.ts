import { cache } from "react";
import { NextRequest, NextResponse } from "next/server";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getLocalSession } from "@/lib/auth/local-auth";
import { isUserAdmin, resolveUserRole } from "@/lib/auth/role-check";

export interface AdminAuthResult {
  authorized: boolean;
  isDemo?: boolean;
  error?: string;
  user?: any;
  profile?: {
    id?: string;
    full_name?: string | null;
    avatar_url?: string | null;
    role?: string;
    email?: string | null;
  } | null;
  supabase: any;
}

export interface UserAuthResult {
  authenticated: boolean;
  user: {
    id: string;
    email: string;
    role: "admin" | "user" | string;
    full_name?: string | null;
  } | null;
  error?: string;
}

/**
 * Token Verification Middleware: Validates that the request has an active, legitimate session.
 * Supports both Supabase Cloud tokens and local development session cookies.
 * Resolves roles comprehensively via centralized RBAC rules.
 */
export async function verifyToken(req?: NextRequest | Request | any): Promise<UserAuthResult> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (!error && user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, full_name, role")
          .eq("id", user.id)
          .single();

        const role = resolveUserRole(user, profile);

        return {
          authenticated: true,
          user: {
            id: user.id,
            email: user.email || "",
            role: role,
            full_name:
              profile?.full_name ||
              (user.user_metadata?.full_name as string) ||
              null,
          },
        };
      }
      return {
        authenticated: false,
        user: null,
        error: "Unauthorized: Authentication required.",
      };
    } catch {
      return {
        authenticated: false,
        user: null,
        error: "Unauthorized: Authentication required.",
      };
    }
  }

  if (process.env.NODE_ENV === "production") {
    return {
      authenticated: false,
      user: null,
      error: "Unauthorized: Authentication required.",
    };
  }

  // Local / Offline authentication & cookie fallback
  const session = await getLocalSession(req);
  if (!session) {
    return {
      authenticated: false,
      user: null,
      error: "Unauthorized: Authentication required.",
    };
  }

  const role = resolveUserRole(session);

  return {
    authenticated: true,
    user: {
      id: session.id,
      email: session.email,
      role: role,
      full_name: session.full_name,
    },
  };
}

/**
 * Role Verification Middleware: Enforces that the verified user holds an 'admin' role.
 * Returns HTTP 403 Forbidden for any authenticated non-admin caller.
 */
export async function verifyAdmin(
  req?: NextRequest | Request | any
): Promise<{ authorized: boolean; user?: any; response?: NextResponse }> {
  const tokenResult = await verifyToken(req);

  if (!tokenResult.authenticated || !tokenResult.user) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Unauthorized: Administrator authentication required." },
        { status: 401 }
      ),
    };
  }

  if (tokenResult.user.role !== "admin") {
    return {
      authorized: false,
      user: tokenResult.user,
      response: NextResponse.json(
        { error: "Forbidden: Administrator role required. Access denied." },
        { status: 403 }
      ),
    };
  }

  return {
    authorized: true,
    user: tokenResult.user,
  };
}

const getCachedServerAdminAuth = cache(async (): Promise<AdminAuthResult> => {
  const supabase = await createClient();

  if (isSupabaseConfigured()) {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!authError && user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, full_name, role, avatar_url")
          .eq("id", user.id)
          .single();

        const isAdmin = isUserAdmin(user, profile);

        if (!isAdmin) {
          return {
            authorized: false,
            user,
            profile: profile || null,
            error: "Forbidden: Only administrators are authorized to perform this operation.",
            supabase,
          };
        }

        return { authorized: true, isDemo: false, user, profile: profile || null, supabase };
      }

      return {
        authorized: false,
        error: "Unauthorized: You must be logged in as an administrator.",
        supabase,
      };
    } catch {
      return {
        authorized: false,
        error: "Unauthorized: You must be logged in as an administrator.",
        supabase,
      };
    }
  }

  if (process.env.NODE_ENV === "production") {
    return {
      authorized: false,
      error: "Forbidden: Local fallback authentication is disabled in production.",
      supabase,
    };
  }

  // Local / Offline development authorization check
  const session = await getLocalSession();
  if (!session) {
    return {
      authorized: false,
      error: "Unauthorized: You must be logged in as an administrator.",
      supabase,
    };
  }

  if (!isUserAdmin(session)) {
    return {
      authorized: false,
      user: session,
      error: "Forbidden: Only administrators are authorized to perform this operation.",
      supabase,
    };
  }

  return {
    authorized: true,
    isDemo: true,
    user: session,
    profile: { full_name: session.full_name, role: "admin", avatar_url: null },
    supabase,
  };
});

/**
 * Verifies that the caller has an active authenticated administrator role.
 * Deduplicated per HTTP request via React cache() when called without a custom request argument.
 * Enforces authoritative server-side role check ('admin') across both Supabase and local environments.
 */
export async function verifyAdminCaller(
  reqOrCookie?: any
): Promise<AdminAuthResult> {
  if (!reqOrCookie) {
    return getCachedServerAdminAuth();
  }

  const supabase = await createClient();

  if (isSupabaseConfigured()) {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!authError && user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, full_name, role, avatar_url")
          .eq("id", user.id)
          .single();

        const isAdmin = isUserAdmin(user, profile);

        if (!isAdmin) {
          return {
            authorized: false,
            user,
            profile: profile || null,
            error: "Forbidden: Only administrators are authorized to perform this operation.",
            supabase,
          };
        }

        return { authorized: true, isDemo: false, user, profile: profile || null, supabase };
      }

      return {
        authorized: false,
        error: "Unauthorized: You must be logged in as an administrator.",
        supabase,
      };
    } catch {
      return {
        authorized: false,
        error: "Unauthorized: You must be logged in as an administrator.",
        supabase,
      };
    }
  }

  if (process.env.NODE_ENV === "production") {
    return {
      authorized: false,
      error: "Forbidden: Local fallback authentication is disabled in production.",
      supabase,
    };
  }

  // Local / Offline development authorization check
  const session = await getLocalSession(reqOrCookie);
  if (!session) {
    return {
      authorized: false,
      error: "Unauthorized: You must be logged in as an administrator.",
      supabase,
    };
  }

  if (!isUserAdmin(session)) {
    return {
      authorized: false,
      user: session,
      error: "Forbidden: Only administrators are authorized to perform this operation.",
      supabase,
    };
  }

  return {
    authorized: true,
    isDemo: true,
    user: session,
    profile: { full_name: session.full_name, role: "admin", avatar_url: null },
    supabase,
  };
}
