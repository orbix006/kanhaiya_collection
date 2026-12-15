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

export const metadata = {
  title: "About Us | Kanhaiya Collection",
  description:
    "Learn about Kanhaiya Collection—our purpose, mission, vision, curated spiritual offerings, and commitment to quality, security, and reliable service.",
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
    title: "Flexible, Verified Checkout",
    description:
      "Complete purchases with verified Razorpay online payments or Cash on Delivery, paired with clear pricing and automated GST-ready order invoicing.",
  },
  {
    icon: Truck,
    title: "Transparent Fulfillment & Policies",
    description:
      "Track order milestones directly from your account or public order tracker, backed by published shipping, cancellation, return, and refund policies.",
  },
  {
    icon: ShieldCheck,
    title: "Account & Data Protection",
    description:
      "Built on role-based authentication and strict database row-level security so customer profiles, saved addresses, and order records remain protected.",
  },
];

const COMMITMENTS = [
  {
    title: "Product Craft & Presentation",
    detail:
      "Clear product descriptions, high-resolution imagery, and accurate stock visibility so devotees know exactly what they are bringing into their home mandir.",
  },
  {
    title: "Platform Reliability",
    detail:
      "Consistent server-validated checkout, inventory controls, and dependable storefront performance across mobile, tablet, and desktop devices.",
  },
  {
    title: "Security & Privacy",
    detail:
      "Protected authentication flows, encrypted payment handling through Razorpay, and clear privacy practices governing customer data.",
  },
  {
    title: "Continuous Improvement",
    detail:
      "Ongoing refinement of catalog navigation, mobile usability, and responsive customer support across email, phone, and inquiry channels.",
  },
];

export default function AboutPage() {
  const ambientEnabled = isAmbientBgEnabled();
  return (
    <div
      className={`${
        ambientEnabled ? "bg-transparent" : "bg-[#FFFDF7]"
      } text-[#3B2416] font-sans`}
    >
      {/* Hero Header */}
      <section
        className={`relative border-b border-[#E8DCC8]/70 ${
          ambientEnabled
            ? "ambient-band-saffron"
            : "bg-gradient-to-b from-[#FFF8EC] via-[#FFFDF7] to-[#FFFDF7]"
        } overflow-hidden`}
      >
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl space-y-4 sm:space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white border border-[#E8DCC8] px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#C8891A] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5" />
              <span>About Kanhaiya Collection</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-medium tracking-tight text-[#3B2416] leading-[1.12]">
              Devotion, Craftsmanship &amp; Modern Commerce Together
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-[#806B57] leading-relaxed max-w-2xl">
              Kanhaiya Collection is a dedicated spiritual and devotional storefront built to connect homes and temples with authentic idols, puja essentials, temple brassware, and sacred aromas through a clear, reliable online shopping experience.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C8891A] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-[#B37814] transition-colors shadow-sm"
              >
                <span>Explore Offerings</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-xl border border-[#E8DCC8] bg-white text-[#3B2416] px-5 py-2.5 text-xs sm:text-sm font-semibold hover:border-[#C8891A]/50 hover:text-[#C8891A] transition-colors"
              >
                <span>Contact Us</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12 sm:space-y-16">
        {/* A. Who We Are */}
        <section id="story" className="scroll-mt-24">
          <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 sm:p-8 lg:p-10 shadow-[0_6px_28px_rgba(59,36,22,0.04)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF8EC] border border-[#E8DCC8] p-1.5 shrink-0">
                    <img
                      src="/logo.png"
                      alt="Kanhaiya Collection Logo"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#C8891A]">
                    Who We Are
                  </span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#3B2416]">
                  A Curated Destination for Sacred Home &amp; Mandir Living
                </h2>
              </div>

              <div className="lg:col-span-7 space-y-4 text-sm sm:text-[15px] text-[#806B57] leading-relaxed">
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
          <div className="rounded-3xl border border-[#E8DCC8] bg-white p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF8EC] border border-[#E8DCC8] text-[#C8891A]">
              <Compass className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-[#C8891A]">
                Our Mission
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#3B2416]">
                Making Authentic Devotion Accessible
              </h2>
            </div>
            <p className="text-sm sm:text-[15px] text-[#806B57] leading-relaxed">
              Our mission is to simplify how households and worshippers source genuine puja and mandir items. We address the gap between traditional devotional shopping and modern digital convenience by offering clear product information, transparent pricing, and dependable order fulfillment from cart to doorstep.
            </p>
          </div>

          {/* C. Our Vision */}
          <div className="rounded-3xl border border-[#E8DCC8] bg-[#FFF8EC]/70 p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white border border-[#E8DCC8] text-[#C8891A]">
              <Eye className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-[#C8891A]">
                Our Vision
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#3B2416]">
                A Trusted Standard for Spiritual E-Commerce
              </h2>
            </div>
            <p className="text-sm sm:text-[15px] text-[#806B57] leading-relaxed">
              Our vision is to build Kanhaiya Collection into a long-term, trusted digital home for sacred living—where rich Indian devotional traditions are supported by disciplined inventory management, seamless checkout experiences, and responsive customer care as our catalog grows.
            </p>
          </div>
        </section>

        {/* D. What Makes Us Different */}
        <section className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#C8891A]">
              What Makes Us Different
            </span>
            <h2 className="font-serif text-2xl sm:text-4xl font-medium tracking-tight text-[#3B2416]">
              Designed Around Clarity, Trust &amp; Everyday Usability
            </h2>
            <p className="text-sm sm:text-[15px] text-[#806B57] leading-relaxed">
              Every part of the platform—from taxonomy and search to checkout and post-order tracking—is built to give devotees a straightforward, reliable experience.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {DIFFERENTIATORS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#E8DCC8] bg-white p-5 sm:p-6 shadow-2xs hover:border-[#C8891A]/40 transition-colors space-y-3"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF8EC] border border-[#E8DCC8] text-[#C8891A]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-serif text-xl font-medium text-[#3B2416]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#806B57] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* E. Our Commitment */}
        <section className="rounded-3xl border border-[#E8DCC8] bg-white p-6 sm:p-8 lg:p-10 shadow-[0_6px_28px_rgba(59,36,22,0.04)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E8DCC8]/70">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#C8891A]">
                <HeartHandshake className="h-4 w-4" />
                <span>Our Commitment</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#3B2416]">
                Quality, Security &amp; Transparency at Every Step
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {COMMITMENTS.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 p-4 rounded-2xl bg-[#FFFDF7] border border-[#E8DCC8]/70"
              >
                <CheckCircle2 className="h-5 w-5 text-[#C8891A] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#3B2416]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#806B57] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Action Links */}
          <div className="pt-4 border-t border-[#E8DCC8]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-[#806B57]">
              Have a question about an offering or order? Our concierge team is ready to assist.
            </p>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/categories"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DCC8] bg-[#FFF8EC] px-4 py-2 text-xs sm:text-sm font-semibold text-[#3B2416] hover:border-[#C8891A]/50 hover:text-[#C8891A] transition-colors"
              >
                <span>Browse Categories</span>
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8891A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#B37814] transition-colors shadow-xs"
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
