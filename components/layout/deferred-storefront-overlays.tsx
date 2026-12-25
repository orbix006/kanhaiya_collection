"use client";

import dynamic from "next/dynamic";

const LocationModal = dynamic(
  () => import("@/components/layout/location-modal").then((m) => m.LocationModal),
  { ssr: false }
);
const WelcomeConnectModal = dynamic(
  () =>
    import("@/components/layout/welcome-connect-modal").then(
      (m) => m.WelcomeConnectModal
    ),
  { ssr: false }
);
const CartDrawer = dynamic(
  () => import("@/components/cart/cart-drawer").then((m) => m.CartDrawer),
  { ssr: false }
);

export function DeferredStorefrontOverlays() {
  return (
    <>
      <LocationModal />
      <WelcomeConnectModal />
      <CartDrawer />
    </>
  );
}
