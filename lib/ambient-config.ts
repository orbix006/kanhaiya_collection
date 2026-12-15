export type AmbientRouteMode = "full" | "static-glow" | "off";

export type AmbientParticleVariant =
  | "gold-motes"
  | "diwali-embers"
  | "marigold-petals";

export const CALM_MODE_COOKIE_NAME = "calm_mode";
export const CALM_MODE_CHANGE_EVENT = "ambient:calm-change";

export function isAmbientBgEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AMBIENT_BG === "true";
}

/**
 * Single route configuration list governing where Ambient Background runs.
 * - "off": cart, checkout, payment, login/auth, account/orders, admin
 * - "full": Layers 1, 2, and 3 (canvas particles) on homepage and category/listing pages
 * - "static-glow": Layers 1 and 2 only on product and content pages
 */
export const AMBIENT_ROUTE_CONFIG = {
  excludedPrefixes: [
    "/cart",
    "/checkout",
    "/payment",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/auth",
    "/account",
    "/my-account",
    "/orders",
    "/admin",
    "/403",
  ],
  particleExactPaths: ["/", "/categories", "/shop"],
  particlePrefixes: ["/categories/"],
  particleExcludedPrefixes: ["/shop/product/", "/product/", "/products/"],
} as const;

export function getAmbientRouteMode(pathname: string | null | undefined): AmbientRouteMode {
  if (!pathname) return "off";
  const path = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");

  for (const prefix of AMBIENT_ROUTE_CONFIG.excludedPrefixes) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return "off";
    }
  }

  for (const pExcluded of AMBIENT_ROUTE_CONFIG.particleExcludedPrefixes) {
    if (path.startsWith(pExcluded)) {
      return "static-glow";
    }
  }

  if (
    AMBIENT_ROUTE_CONFIG.particleExactPaths.includes(
      path as (typeof AMBIENT_ROUTE_CONFIG.particleExactPaths)[number]
    )
  ) {
    return "full";
  }

  for (const prefix of AMBIENT_ROUTE_CONFIG.particlePrefixes) {
    if (path.startsWith(prefix)) {
      return "full";
    }
  }

  return "static-glow";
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
