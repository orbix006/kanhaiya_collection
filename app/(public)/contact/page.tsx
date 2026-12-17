import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  Sparkles,
  ShieldCheck,
  MessageSquare,
  ArrowLeft,
  ExternalLink,
} from "lucide-react";
import { InstagramIcon } from "@/components/ui/social-icons";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { ContactForm } from "@/components/public/contact-form";
import {
  CONTACT_CONFIG,
  isPlaceholderBusinessAddress,
  isPlaceholderContactEmail,
} from "@/lib/constants";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customer Support & Contact Us",
  description:
    "Reach Kanhaiya Collection in Belur Math, Howrah for Thakur Ji Poshak sizing, custom Chitrapatt frames, festive Shringar sets, and WhatsApp order assistance.",
  alternates: {
    canonical: "/contact",
  },
};

async function getStoreContactOverrides(): Promise<{
  address?: string | null;
  phone?: string | null;
  email?: string | null;
}> {
  if (!isSupabaseConfigured()) return {};
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any)
      .from("store_settings")
      .select("seller_address, seller_phone, seller_email")
      .limit(1)
      .maybeSingle();

    if (!data) return {};
    return {
      address: data.seller_address || null,
      phone: data.seller_phone || null,
      email: data.seller_email || null,
    };
  } catch {
    return {};
  }
}

export default async function ContactPage() {
  const storeOverrides = await getStoreContactOverrides();

  const address = !isPlaceholderBusinessAddress(storeOverrides.address)
    ? storeOverrides.address!.trim()
    : CONTACT_CONFIG.address;
  const phone = storeOverrides.phone?.trim() || CONTACT_CONFIG.phoneDisplay;
  const phoneHref = `tel:${phone.replace(/[\s\-()]/g, "")}`;
  const email = !isPlaceholderContactEmail(storeOverrides.email)
    ? storeOverrides.email!.trim()
    : CONTACT_CONFIG.email;
  const businessHours = CONTACT_CONFIG.businessHours;

  const ambientEnabled = isAmbientBgEnabled();

  return (
    <main
      className={`flex flex-col min-h-screen ${
        ambientEnabled ? "bg-transparent" : "bg-[#FFF1E7]"
      }`}
    >
      {/* Top Breadcrumb & Hero */}
      <section
        className={`border-b border-[#B5D2E6]/70 ${
          ambientEnabled
            ? "ambient-band-saffron"
            : "bg-gradient-to-b from-[#FFF1E7] to-[#FFF1E7]"
        } py-10 sm:py-16`}
      >
        <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-4">
          <nav aria-label="Breadcrumb">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A4638] hover:text-[#326080] transition-colors group"
            >
              <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Back to Storefront</span>
            </Link>
          </nav>

          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#805232]/12 text-[#805232] text-xs font-bold tracking-wider uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Kanhaiya Collection Support</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-[#1E2E3B]">
              Devotee Support &amp; Boutique Concierge
            </h1>
            <p className="text-sm sm:text-base text-[#5A4638] leading-relaxed">
              Need guidance on Thakur Ji Poshak sizing (0 No. – 6 No.), custom Chitrapatt framing, festive Shringar combos, bulk temple orders, or ordering from outside West Bengal? Our Howrah boutique team is here to assist you.
            </p>
          </div>
        </div>
      </section>

      {/* Main Contact Grid */}
      <section className="py-10 sm:py-16">
        <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left 5 Cols: Verified Contact Channels & Store Info */}
            <div className="lg:col-span-5 space-y-6">
              {/* Info Card */}
              <div className="rounded-3xl bg-[#FFF1E7] border border-[#B5D2E6] p-5 sm:p-8 space-y-6 shadow-xs">
                <div className="space-y-1">
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#1E2E3B]">
                    Visit or Reach Our Boutique
                  </h2>
                  <p className="text-xs text-[#5A4638]">
                    Direct support from our Belur Math, Howrah studio for retail, custom shringar, and pan-India WhatsApp orders.
                  </p>
                </div>

                <div className="space-y-5 text-xs sm:text-sm">
                  {/* Address & Google Maps */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E7] text-[#805232] border border-[#B5D2E6]">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <p className="font-semibold text-[#1E2E3B]">Boutique Address</p>
                      <a
                        href={CONTACT_CONFIG.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-[#5A4638] hover:text-[#326080] leading-relaxed transition-colors"
                      >
                        {address}
                      </a>
                      <a
                        href={CONTACT_CONFIG.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#326080] hover:underline"
                      >
                        <span>View on Google Maps</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E7] text-[#805232] border border-[#B5D2E6]">
                      <Phone className="h-4 w-4" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#1E2E3B]">Phone &amp; WhatsApp Desk</p>
                      <a
                        href={phoneHref}
                        className="text-[#326080] hover:underline font-semibold inline-block"
                      >
                        {phone}
                      </a>
                    </div>
                  </div>

                  {/* Email (only when configured) */}
                  {email ? (
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E7] text-[#805232] border border-[#B5D2E6]">
                        <Mail className="h-4 w-4" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-semibold text-[#1E2E3B]">Support Email</p>
                        <a
                          href={`mailto:${email}`}
                          className="text-[#326080] hover:underline font-medium inline-block break-all"
                        >
                          {email}
                        </a>
                      </div>
                    </div>
                  ) : null}

                  {/* Hours */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E7] text-[#805232] border border-[#B5D2E6]">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#1E2E3B]">Support Hours</p>
                      <p className="text-[#5A4638]">{businessHours}</p>
                    </div>
                  </div>
                </div>

                {/* Instant WhatsApp & Social CTAs */}
                <div className="pt-3 border-t border-[#B5D2E6]/80 space-y-2.5">
                  <a
                    href={CONTACT_CONFIG.supportWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-bold transition-all shadow-xs"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Chat on WhatsApp</span>
                  </a>
                  <a
                    href={CONTACT_CONFIG.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#FFF1E7] border border-[#B5D2E6] hover:border-[#805232] text-[#1E2E3B] hover:text-[#326080] text-xs font-semibold transition-all"
                  >
                    <InstagramIcon className="h-4 w-4" />
                    <span>Follow {CONTACT_CONFIG.instagramHandle} on Instagram</span>
                  </a>
                </div>
              </div>

              {/* Devotional Commitments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#5A4638]">
                <div className="p-4 rounded-2xl bg-[#FFF1E7] border border-[#B5D2E6] space-y-1">
                  <ShieldCheck className="h-4 w-4 text-[#805232]" />
                  <p className="font-semibold text-[#1E2E3B]">Poshak &amp; Sizing Help</p>
                  <p className="text-[11px] leading-relaxed">
                    Personalized guidance for 0 No. to 6 No. Laddu Gopal &amp; Yugal Jodi attire.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FFF1E7] border border-[#B5D2E6] space-y-1">
                  <Sparkles className="h-4 w-4 text-[#805232]" />
                  <p className="font-semibold text-[#1E2E3B]">Custom Chitrapatt &amp; Bulk</p>
                  <p className="text-[11px] leading-relaxed">
                    Bespoke Chitrapatt framing, temple Shringar sets, and festive bulk orders.
                  </p>
                </div>
              </div>
            </div>

            {/* Right 7 Cols: The Functional Contact Form */}
            <div className="lg:col-span-7">
              <div className="rounded-3xl bg-[#FFF1E7] border border-[#B5D2E6] p-5 sm:p-10 shadow-sm space-y-6">
                <div className="space-y-1">
                  <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1E2E3B]">
                    Send an Inquiry to Kanhaiya Collection
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5A4638]">
                    Share your question about sizing, custom frames, order status, or outside-West-Bengal WhatsApp dispatch and our team will reply promptly.
                  </p>
                </div>

                <ContactForm />
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
