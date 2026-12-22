import type { Metadata, Viewport } from "next";
import { VisitorTracker } from "@/components/analytics/visitor-tracker";
import { CinematicLoader } from "@/components/layout/cinematic-loader";
import { PushpaVarsha } from "@/components/ui/pushpa-varsha";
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
      default: `${brandName} | आओ ठाकुरजी करें श्रृंगार`,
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
      locale: "en_IN",
      url: siteUrl,
      siteName: brandName,
      title: `${brandName} | आओ ठाकुरजी करें श्रृंगार`,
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
      lang="en"
      translate="no"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <meta name="google" content="notranslate" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Tiro+Devanagari+Hindi&display=swap"
        />
        <link rel="preload" as="image" href="/logo.png" fetchPriority="high" />
      </head>
      <body
        className="min-h-full flex flex-col font-sans bg-background text-foreground font-normal"
        suppressHydrationWarning
      >
        <PushpaVarsha />
        <CinematicLoader />
        <VisitorTracker />
        <OutsideWbBanner />
        <div className="relative z-10 flex-1 flex flex-col bg-transparent">
          {children}
        </div>
      </body>
    </html>
  );
}
