import type { Metadata, Viewport } from "next";
import { VisitorTracker } from "@/components/analytics/visitor-tracker";
import { CinematicLoader } from "@/components/layout/cinematic-loader";
import { getServerI18n, getServerLocale } from "@/lib/i18n/server";
import "./globals.css";
import { OutsideWbBanner } from "@/components/layout/outside-wb-banner";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://kanhaiyacollection.com";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await getServerI18n();
  const brandName = t("brand.name");

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: `${brandName} | Sacred Devotion & Spiritual Living`,
      template: `%s | ${brandName}`,
    },
    description:
      "Curated Sanatana Dharma-inspired e-commerce for pure idols, authentic puja essentials, temple brassware, and handcrafted spiritual living.",
    icons: {
      icon: [{ url: "/favicon.png", type: "image/png" }],
      apple: "/logo.png",
      shortcut: "/favicon.png",
    },
    keywords: [
      "puja essentials",
      "brass idols",
      "temple brassware",
      "akhand diya",
      "spiritual decor",
      "Kanhaiya Collection",
      "Indian handicrafts",
      "ethnic wear",
      "festive couture",
    ],
    authors: [{ name: brandName }],
    creator: brandName,
    openGraph: {
      type: "website",
      locale: lang === "hi" ? "hi_IN" : "en_IN",
      url: siteUrl,
      siteName: brandName,
      title: `${brandName} | Sacred Devotion & Spiritual Living`,
      description:
        "Curated Sanatana Dharma-inspired e-commerce for pure idols, authentic puja essentials, temple brassware, and handcrafted spiritual living.",
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getServerLocale();

  return (
    <html
      lang={lang}
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Inter:wght@400;500;600&display=swap"
        />
        <link rel="preload" as="image" href="/logo.png" fetchPriority="high" />
      </head>
      <body
        className="min-h-full flex flex-col font-sans bg-background text-foreground font-normal"
        suppressHydrationWarning
      >
        <CinematicLoader />
        <VisitorTracker />
        <OutsideWbBanner />
        {children}
      </body>
    </html>
  );
}
