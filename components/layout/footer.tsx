import React from "react";
import Link from "next/link";
import { MapPin, Phone } from "lucide-react";
import { BrandLogoImage } from "@/components/ui/brand-logo-image";
import { CONTACT_CONFIG } from "@/lib/constants";
import { RevealOnScroll } from "@/components/ui/reveal-on-scroll";
import { getServerI18n } from "@/lib/i18n/server";
import { FooterBackgroundVideo } from "@/components/layout/footer-background-video";

function LineInstagramIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function LineWhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export async function Footer() {
  const { t } = await getServerI18n();

  return (
    <footer
      className="relative w-full overflow-hidden bg-[#2C1810] border-t border-[#E6D8C0]/35 transition-colors text-[#FAF4E8] font-sans print:hidden"
    >
      <FooterBackgroundVideo />
      <div className="temple-hairline relative z-10 w-full opacity-40" aria-hidden="true" />
      <div className="relative z-10">
        <RevealOnScroll className="container mx-auto max-w-[1280px] px-4 sm:px-8 lg:px-12 pt-8 sm:pt-12 pb-10 sm:pb-16 lg:pb-20">
        {/* Main Two-Column Editorial Desktop Layout */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-10 lg:gap-16">
          {/* LEFT COLUMN: Brand Logo, Description, Line Icons */}
          <div className="flex flex-col items-start max-w-md space-y-5">
            {/* Brand Logo & Name */}
            <Link href="/" className="group flex items-center gap-3 cursor-pointer" aria-label="Kanhaiya Collection Home">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FAF4E8] border border-[#E6D8C0]/60 text-[#2C1810] shadow-xs transition-transform group-hover:scale-105 p-1 shrink-0 overflow-hidden">
                <BrandLogoImage size={44} />
              </div>

              <span className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#FAF4E8] leading-[1.3] transition-colors group-hover:text-[#E6D8C0]">
                {t("brand.name")}
              </span>
            </Link>

            {/* Short Brand Description */}
            <p className="font-sans text-sm sm:text-[15px] font-normal text-[#E6D8C0] leading-relaxed">
              {t("footer.brandDescription")}
            </p>

            {/* Clean Line-Style Icon Row */}
            <div className="flex items-center gap-4 pt-1 text-[#E6D8C0]">
              {/* Instagram */}
              <a
                href={CONTACT_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                title="Instagram"
                className="p-2 rounded-full hover:text-[#FAF4E8] hover:bg-[#9E2A47] transition-colors"
              >
                <LineInstagramIcon className="h-4 w-4" />
              </a>

              {/* WhatsApp */}
              <a
                href={CONTACT_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className="p-2 rounded-full hover:text-[#FAF4E8] hover:bg-[#9E2A47] transition-colors"
              >
                <LineWhatsAppIcon className="h-4 w-4" />
              </a>

              {/* Google Maps */}
              <a
                href={CONTACT_CONFIG.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Google Maps"
                title="Google Maps"
                className="p-2 rounded-full hover:text-[#FAF4E8] hover:bg-[#9E2A47] transition-colors"
              >
                <MapPin className="h-4 w-4" />
              </a>

              {/* Phone */}
              <a
                href={CONTACT_CONFIG.phoneUrl}
                aria-label="Phone"
                title="Phone"
                className="p-2 rounded-full hover:text-[#FAF4E8] hover:bg-[#9E2A47] transition-colors"
              >
                <Phone className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* RIGHT COLUMN: STORE & CONTACT US Navigation Groups */}
          <div className="grid grid-cols-2 sm:grid-cols-2 gap-10 sm:gap-16 lg:gap-20">
            {/* STORE Group */}
            <div className="flex flex-col space-y-4">
              <span className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#FAF4E8]">
                {t("footer.storeHeading")}
              </span>
              <ul className="flex flex-col space-y-3 text-sm font-normal text-[#E6D8C0]">
                <li>
                  <Link
                    href="/about"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {t("footer.aboutUs")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/about#story"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {t("footer.ourStory")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/categories"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {t("footer.categories")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/seva-calendar"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    Calendar
                  </Link>
                </li>
                <li>
                  <Link
                    href="/my-account/orders"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    My Orders
                  </Link>
                </li>
              </ul>
            </div>

            {/* CONTACT US Group */}
            <div className="flex flex-col space-y-4">
              <span className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#FAF4E8]">
                {t("footer.contactUsHeading")}
              </span>
              <ul className="flex flex-col space-y-3 text-sm font-normal text-[#E6D8C0]">
                <li>
                  <a
                    href={CONTACT_CONFIG.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {t("footer.instagram")}
                  </a>
                </li>
                <li>
                  <a
                    href={CONTACT_CONFIG.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {t("footer.whatsapp")}
                  </a>
                </li>
                <li>
                  <a
                    href={CONTACT_CONFIG.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {t("footer.googleMaps")}
                  </a>
                </li>
                <li>
                  <a
                    href={CONTACT_CONFIG.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#FAF4E8] transition-colors inline-block leading-relaxed max-w-[230px]"
                  >
                    {CONTACT_CONFIG.address}
                  </a>
                </li>
                <li>
                  <a
                    href={CONTACT_CONFIG.phoneUrl}
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    {CONTACT_CONFIG.phoneDisplay}
                  </a>
                </li>
                {CONTACT_CONFIG.email ? (
                  <li>
                    <a
                      href={`mailto:${CONTACT_CONFIG.email}`}
                      className="hover:text-[#FAF4E8] transition-colors inline-block break-all"
                    >
                      {CONTACT_CONFIG.email}
                    </a>
                  </li>
                ) : null}
                <li>
                  <Link
                    href="/contact"
                    className="hover:text-[#FAF4E8] transition-colors inline-block"
                  >
                    Customer Support
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* FOOTER BOTTOM: Orbix Credit, Privacy/Terms, Copyright */}
        <div className="mt-16 sm:mt-20 pt-8 border-t border-[#E6D8C0]/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-normal text-[#E6D8C0]">
          {/* Left: Copyright */}
          <p className="order-3 sm:order-1 text-center sm:text-left">
            {t("footer.copyright")}
          </p>

          {/* Center: Exact Requested Orbix Credit */}
          <p className="order-1 sm:order-2 text-xs font-normal text-[#E6D8C0] text-center">
            {t("footer.madeWith")}
          </p>

          {/* Right: Policy & Support Links */}
          <div className="order-2 sm:order-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link href="/terms" className="hover:text-[#FAF4E8] transition-colors">
              {t("footer.termsOfService")}
            </Link>
            <span className="text-[#E6D8C0]/50">•</span>
            <Link href="/privacy" className="hover:text-[#FAF4E8] transition-colors">
              {t("footer.privacyPolicy")}
            </Link>
            <span className="text-[#E6D8C0]/50">•</span>
            <Link href="/shipping" className="hover:text-[#FAF4E8] transition-colors">
              Shipping Policy
            </Link>
            <span className="text-[#E6D8C0]/50">•</span>
            <Link href="/cancellation" className="hover:text-[#FAF4E8] transition-colors">
              {t("footer.cancellationPolicy")}
            </Link>
            <span className="text-[#E6D8C0]/50">•</span>
            <Link href="/return" className="hover:text-[#FAF4E8] transition-colors">
              {t("footer.returnPolicy")}
            </Link>
            <span className="text-[#E6D8C0]/50">•</span>
            <Link href="/contact" className="hover:text-[#FAF4E8] transition-colors">
              Support
            </Link>
          </div>
        </div>
        </RevealOnScroll>
      </div>
    </footer>
  );
}
