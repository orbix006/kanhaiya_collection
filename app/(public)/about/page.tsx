import Link from "next/link";
import {
  Sparkles,
  Compass,
  Eye,
  Layers,
  ShieldCheck,
  CreditCard,
  Truck,
  HeartHandshake,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getServerI18n } from "@/lib/i18n/server";

export const metadata = {
  title: "About Us",
  description:
    "Learn about Kanhaiya Collection—our Mathura & Vrindavan inspiration, curated Laddu Gopal poshak & sringar, transparent pricing, and dependable service.",
  alternates: {
    canonical: "/about",
  },
};

const DIFFERENTIATORS = [
  {
    icon: Layers,
    title: "Structured Catalog Discovery",
    description:
      "Browse sacred offerings organized by category, subcategory, and live stock availability across brass idols, puja essentials, temple brassware, and sacred aromas.",
  },
  {
    icon: CreditCard,
    title: "Seamless Checkout",
    description:
      "Complete purchases with Razorpay online payments or Cash on Delivery, paired with transparent pricing and clear order invoices.",
  },
  {
    icon: Truck,
    title: "Transparent Fulfillment & Policies",
    description:
      "Track order milestones directly from your account or public order tracker, backed by published shipping, cancellation, return, and refund policies.",
  },
  {
    icon: ShieldCheck,
    title: "Account & Privacy Care",
    description:
      "Your profile, saved addresses, and order history are handled carefully so your shopping experience remains private and personal.",
  },
];

const COMMITMENTS = [
  {
    title: "Product Craft & Presentation",
    detail:
      "Clear product descriptions, high-resolution imagery, and accurate stock visibility so devotees know exactly what they are bringing into their home mandir.",
  },
  {
    title: "Reliable Shopping",
    detail:
      "Smooth checkout, up-to-date stock availability, and dependable storefront performance across mobile, tablet, and desktop devices.",
  },
  {
    title: "Privacy & Trust",
    detail:
      "Careful account handling, dependable online payments through Razorpay, and clear privacy practices governing customer details.",
  },
  {
    title: "Continuous Improvement",
    detail:
      "Ongoing refinement of catalog navigation, mobile usability, and responsive customer support across email, phone, and inquiry channels.",
  },
];

export default async function AboutPage() {
  const ambientEnabled = isAmbientBgEnabled();
  const { t } = await getServerI18n();
  return (
    <div
      className={`${
        ambientEnabled ? "bg-transparent" : "bg-[#FFFFFF]"
      } text-[#1E2E3B] font-sans`}
    >
      {/* Hero Header */}
      <section
        className={`relative border-b border-[#B5D2E6]/70 ${
          ambientEnabled
            ? "ambient-band-saffron"
            : "bg-gradient-to-b from-[#FFF1E7] via-[#FFFFFF] to-[#FFFFFF]"
        } overflow-hidden`}
      >
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl space-y-4 sm:space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white border border-[#B5D2E6] px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#805232] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t("about.badge")}</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-medium tracking-tight text-[#1E2E3B] leading-[1.12]">
              {t("about.title")}
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-[#5A4638] leading-relaxed max-w-2xl">
              {t("about.subtitle")}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-xl bg-[#326080] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-[#244861] transition-colors shadow-sm"
              >
                <span>{t("about.exploreCta")}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-xl border border-[#B5D2E6] bg-white text-[#1E2E3B] px-5 py-2.5 text-xs sm:text-sm font-semibold hover:border-[#805232]/50 hover:text-[#326080] transition-colors"
              >
                <span>{t("about.contactCta")}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12 sm:space-y-16">
        {/* A. Who We Are */}
        <section id="story" className="scroll-mt-24">
          <div className="rounded-3xl border border-[#B5D2E6] bg-white p-6 sm:p-8 lg:p-10 shadow-[0_6px_28px_rgba(59,36,22,0.04)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF1E7] border border-[#B5D2E6] p-1.5 shrink-0">
                    <img
                      src="/logo.png"
                      alt="Kanhaiya Collection Logo"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#805232]">
                    Who We Are
                  </span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#1E2E3B]">
                  A Curated Destination for Sacred Home &amp; Mandir Living
                </h2>
              </div>

              <div className="lg:col-span-7 space-y-4 text-sm sm:text-[15px] text-[#5A4638] leading-relaxed">
                <p>
                  Kanhaiya Collection is an online e-commerce platform created specifically for Sanatana Dharma devotional goods—bringing handcrafted murtis, akhand diyas, puja thalis, temple brassware, natural dhoop and sambrani aromas, and altar textiles into one organized catalog.
                </p>
                <p>
                  Instead of browsing fragmented listings with unclear details, customers can discover offerings by category, inspect product specifications and stock status in real time, and place orders online with confidence.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* B. Our Mission & C. Our Vision */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* B. Our Mission */}
          <div className="rounded-3xl border border-[#B5D2E6] bg-white p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF1E7] border border-[#B5D2E6] text-[#805232]">
              <Compass className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-[#805232]">
                Our Mission
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1E2E3B]">
                Making Authentic Devotion Accessible
              </h2>
            </div>
            <p className="text-sm sm:text-[15px] text-[#5A4638] leading-relaxed">
              Our mission is to simplify how households and worshippers source genuine puja and mandir items. We address the gap between traditional devotional shopping and modern digital convenience by offering clear product information, transparent pricing, and dependable order fulfillment from cart to doorstep.
            </p>
          </div>

          {/* C. Our Vision */}
          <div className="rounded-3xl border border-[#B5D2E6] bg-[#FFF1E7]/70 p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white border border-[#B5D2E6] text-[#805232]">
              <Eye className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-[#805232]">
                Our Vision
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1E2E3B]">
                A Trusted Standard for Spiritual E-Commerce
              </h2>
            </div>
            <p className="text-sm sm:text-[15px] text-[#5A4638] leading-relaxed">
              Our vision is to build Kanhaiya Collection into a long-term, trusted digital home for sacred living—where rich Indian devotional traditions are supported by disciplined inventory management, seamless checkout experiences, and responsive customer care as our catalog grows.
            </p>
          </div>
        </section>

        {/* D. What Makes Us Different */}
        <section className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#805232]">
              What Makes Us Different
            </span>
            <h2 className="font-serif text-2xl sm:text-4xl font-medium tracking-tight text-[#1E2E3B]">
              Designed Around Clarity, Trust &amp; Everyday Usability
            </h2>
            <p className="text-sm sm:text-[15px] text-[#5A4638] leading-relaxed">
              Every part of the platform—from taxonomy and search to checkout and post-order tracking—is built to give devotees a straightforward, reliable experience.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {DIFFERENTIATORS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#B5D2E6] bg-white p-5 sm:p-6 shadow-2xs hover:border-[#805232]/40 transition-colors space-y-3"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1E7] border border-[#B5D2E6] text-[#805232]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-serif text-xl font-medium text-[#1E2E3B]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5A4638] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* E. Our Commitment */}
        <section className="rounded-3xl border border-[#B5D2E6] bg-white p-6 sm:p-8 lg:p-10 shadow-[0_6px_28px_rgba(59,36,22,0.04)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#B5D2E6]/70">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#805232]">
                <HeartHandshake className="h-4 w-4" />
                <span>Our Commitment</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1E2E3B]">
                Quality, Security &amp; Transparency at Every Step
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {COMMITMENTS.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 p-4 rounded-2xl bg-[#FFFFFF] border border-[#B5D2E6]/70"
              >
                <CheckCircle2 className="h-5 w-5 text-[#805232] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#1E2E3B]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5A4638] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Action Links */}
          <div className="pt-4 border-t border-[#B5D2E6]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-[#5A4638]">
              Have a question about an offering or order? Our concierge team is ready to assist.
            </p>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/categories"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#B5D2E6] bg-[#FFF1E7] px-4 py-2 text-xs sm:text-sm font-semibold text-[#1E2E3B] hover:border-[#805232]/50 hover:text-[#326080] transition-colors"
              >
                <span>Browse Categories</span>
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#326080] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#244861] transition-colors shadow-xs"
              >
                <span>Get in Touch</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
