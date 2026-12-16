export type AmbientRouteMode = "full" | "static-glow" | "off";

export type AmbientParticleVariant =
  | "gold-motes"
  | "diwali-embers"
  | "marigold-petals";

export const CALM_MODE_COOKIE_NAME = "calm_mode";
export const CALM_MODE_CHANGE_EVENT = "ambient:calm-change";

export function isAmbientBgEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AMBIENT_BG !== "false";
}

/**
 * Single route configuration governing website-wide Living Divine Background density.
 * - "off": admin and auth screens
 * - "full": all 4 visual layers across storefront discovery, listing, categories, PDP, and content pages
 * - "static-glow": gentle margin-only glow & whisper-light dust on cart, checkout, account, orders, and tracking
 */
export const AMBIENT_ROUTE_CONFIG = {
  excludedPrefixes: [
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/auth",
    "/admin",
    "/403",
  ],
  gentlePrefixes: [
    "/cart",
    "/checkout",
    "/payment",
    "/account",
    "/my-account",
    "/orders",
    "/track",
    "/terms",
    "/privacy",
    "/privacy-policy",
    "/cancellation",
    "/return",
    "/refund",
    "/shipping",
  ],
} as const;

export function getAmbientRouteMode(pathname: string | null | undefined): AmbientRouteMode {
  if (!pathname) return "full";
  const path = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");

  for (const prefix of AMBIENT_ROUTE_CONFIG.excludedPrefixes) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return "off";
    }
  }

  for (const prefix of AMBIENT_ROUTE_CONFIG.gentlePrefixes) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return "static-glow";
    }
  }

  return "full";
}

/**
 * Resolves Layer 3 particle theme from active festival name or document data-theme.
 */
export function resolveFestivalParticleVariant(
  festivalOrTheme?: string | null
): AmbientParticleVariant {
  const normalized = (festivalOrTheme || "").toLowerCase();
  if (/diwali|deepavali|deepotsav/.test(normalized)) {
    return "diwali-embers";
  }
  if (/janmashtami|basant|vasant|panchami|holi|radhashtami/.test(normalized)) {
    return "marigold-petals";
  }
  return "gold-motes";
}
