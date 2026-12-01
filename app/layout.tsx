import type { Metadata, Viewport } from "next";
import { VisitorTracker } from "@/components/analytics/visitor-tracker";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://kanhaiyacollection.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Kanhaiya Collection | Sacred Devotion & Spiritual Living",
    template: "%s | Kanhaiya Collection",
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
  authors: [{ name: "Kanhaiya Collection" }],
  creator: "Kanhaiya Collection",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: "Kanhaiya Collection",
    title: "Kanhaiya Collection | Sacred Devotion & Spiritual Living",
    description:
      "Curated Sanatana Dharma-inspired e-commerce for pure idols, authentic puja essentials, temple brassware, and handcrafted spiritual living.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col font-sans bg-background text-foreground font-normal"
        suppressHydrationWarning
      >
        <VisitorTracker />
        {children}
      </body>
    </html>
  );
}
