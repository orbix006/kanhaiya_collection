"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

export interface MathuraFeaturedProduct {
  id: string;
  name: string;
  slug: string;
  base_price: number;
  image_url: string | null;
}

interface MathuraBrandBannerProps {
  poshakHref?: string;
  featuredProducts?: MathuraFeaturedProduct[];
}

export function MathuraBrandBanner({
  poshakHref = "/shop",
}: MathuraBrandBannerProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    if (
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        typeof IntersectionObserver === "undefined")
    ) {
      const id = window.requestAnimationFrame(() => setIsVisible(true));
      return () => window.cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.16, rootMargin: "0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const revealBase =
    "transition-[opacity,transform] duration-[850ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100";
  const revealState = isVisible
    ? "opacity-100 translate-y-0"
    : "opacity-0 translate-y-6 will-change-[opacity,transform]";

  return (
    <section
      ref={sectionRef}
      aria-label="Experience the Divine Braj — Kanhaiya Collection"
      className="relative w-full overflow-hidden bg-[#071422] text-[#F9F3E6] border-y border-[#C9A47B]/20"
    >
      {/* Muted antique gold architectural hairline rules */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-[#D4A243]/55 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px bg-gradient-to-r from-transparent via-[#C9A47B]/45 to-transparent"
      />

      {/* =====================================================================
          DESKTOP & TABLET PANORAMIC BRAJ DHAM EXPERIENCE (md+)
          Full-bleed twilight Vishram Ghat photography with floating editorial
          copy nestled over the calm Yamuna reflection zone.
      ====================================================================== */}
      <div className="relative hidden md:flex w-full min-h-[500px] lg:min-h-[600px] xl:min-h-[650px] items-end lg:items-center">
        <div
          className={`absolute inset-0 transition-[opacity,transform] duration-[1100ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100 ${
            isVisible ? "opacity-100 scale-100" : "opacity-0 scale-[1.03]"
          }`}
        >
          <Image
            src="/images/braj-dham-desktop.jpg"
            alt="Twilight view of Vishram Ghat and carved sandstone temple domes along the tranquil Yamuna river in Braj Dham, with Kadamb foliage, a peacock, a bamboo flute, and glowing diya"
            fill
            sizes="100vw"
            quality={90}
            className="object-cover object-[72%_48%] lg:object-center"
          />
        </div>

        {/* Soft atmospheric twilight depth gradients — deep midnight blue + warm dusk shadow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#06121E]/92 via-[#081726]/65 via-45% to-[#06121E]/15"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#06121E]/90 via-[#071422]/25 via-45% to-[#06121E]/30"
        />

        {/* Subtle editorial frame lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 lg:inset-7 z-10 rounded-[28px] border border-[#EBD6B9]/12"
        />

        {/* Floating Editorial Composition */}
        <div className="relative z-10 container mx-auto max-w-7xl px-10 lg:px-14 py-14 lg:py-20">
          <div className="max-w-[540px] lg:max-w-[600px] space-y-5 lg:space-y-6">
            {/* Eyebrow */}
            <div
              className={`flex items-center gap-3 text-[11px] lg:text-xs font-sans font-semibold uppercase tracking-[0.26em] text-[#E5C27A] ${revealBase} ${revealState}`}
            >
              <span aria-hidden="true" className="h-px w-8 bg-[#D4A243]/80" />
              <span>THE DIVINE LAND OF SHRI KRISHNA</span>
            </div>

            {/* Main Devanagari Serif Headline */}
            <h2
              style={{
                transitionDelay: isVisible ? "120ms" : "0ms",
                fontFamily:
                  '"Noto Serif Devanagari", "Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif',
              }}
              className={`text-[38px] lg:text-[50px] xl:text-[56px] font-semibold tracking-tight leading-[1.28] text-[#FDF8EE] drop-shadow-[0_4px_24px_rgba(4,10,18,0.65)] ${revealBase} ${revealState}`}
            >
              जहाँ कण-कण में बसते हैं कान्हा
            </h2>

            {/* Supporting Editorial Line */}
            <p
              style={{
                transitionDelay: isVisible ? "220ms" : "0ms",
                fontFamily:
                  '"Noto Sans Devanagari", "Cormorant Garamond", sans-serif',
              }}
              className={`max-w-lg text-base lg:text-[18px] font-normal leading-[1.75] text-[#EBD6B9]/92 drop-shadow-[0_2px_12px_rgba(4,10,18,0.55)] ${revealBase} ${revealState}`}
            >
              बृज की पावन परंपरा और प्रेम से प्रेरित, कान्हा के श्रृंगार का अनुपम संग्रह।
            </p>

            {/* Restrained Luxury CTA */}
            <div
              style={{ transitionDelay: isVisible ? "320ms" : "0ms" }}
              className={`pt-2 ${revealBase} ${revealState}`}
            >
              <Link
                href={poshakHref}
                className="group inline-flex items-center gap-3 rounded-full border border-[#E5C27A]/55 bg-[#091928]/65 px-7 py-3.5 text-sm font-sans font-semibold tracking-wide text-[#FDF8EE] backdrop-blur-sm shadow-[0_12px_32px_rgba(4,10,18,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#F0CE88] hover:bg-[#D4A243] hover:text-[#081523] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27A]"
              >
                <span>Explore the Collection</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          MOBILE PORTRAIT BRAJ DHAM EXPERIENCE (< md)
          Dedicated vertical photography keeping Kadamb boughs, sandstone jharokha,
          peacock, and Yamuna diya cleanly visible above calm editorial text.
      ====================================================================== */}
      <div className="relative md:hidden w-full min-h-[560px] min-[400px]:min-h-[620px] flex flex-col justify-end">
        <div
          className={`absolute inset-0 transition-[opacity,transform] duration-[1000ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100 ${
            isVisible ? "opacity-100 scale-100" : "opacity-0 scale-[1.03]"
          }`}
        >
          <Image
            src="/images/braj-dham-mobile.jpg"
            alt="Vertical twilight view of Braj Dham sandstone jharokha with peacock, Kadamb tree, and Yamuna river reflections"
            fill
            sizes="100vw"
            quality={88}
            className="object-cover object-top"
          />
        </div>

        {/* Lower twilight gradient protecting typography while leaving upper jharokha clear */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#05101B] via-[#061320]/82 via-42% to-transparent"
        />

        {/* Delicate inner top accent on mobile */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 z-10 rounded-2xl border border-[#EBD6B9]/12"
        />

        {/* Editorial Content Centered in Calm River/Lower Twilight Space */}
        <div className="relative z-10 px-6 pt-48 pb-10 text-center space-y-4">
          <div
            className={`inline-flex items-center justify-center gap-2 text-[10px] font-sans font-semibold uppercase tracking-[0.22em] text-[#E5C27A] ${revealBase} ${revealState}`}
          >
            <span aria-hidden="true" className="h-px w-5 bg-[#D4A243]/75" />
            <span>THE DIVINE LAND OF SHRI KRISHNA</span>
            <span aria-hidden="true" className="h-px w-5 bg-[#D4A243]/75" />
          </div>

          <h2
            style={{
              transitionDelay: isVisible ? "120ms" : "0ms",
              fontFamily:
                '"Noto Serif Devanagari", "Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif',
            }}
            className={`text-[30px] min-[390px]:text-[34px] font-semibold tracking-tight leading-[1.32] text-[#FDF8EE] drop-shadow-[0_3px_18px_rgba(4,10,18,0.8)] ${revealBase} ${revealState}`}
          >
            जहाँ कण-कण में बसते हैं कान्हा
          </h2>

          <p
            style={{
              transitionDelay: isVisible ? "220ms" : "0ms",
              fontFamily:
                '"Noto Sans Devanagari", "Cormorant Garamond", sans-serif',
            }}
            className={`mx-auto max-w-sm text-[14px] leading-[1.7] text-[#EBD6B9]/92 drop-shadow-[0_2px_10px_rgba(4,10,18,0.7)] ${revealBase} ${revealState}`}
          >
            बृज की पावन परंपरा और प्रेम से प्रेरित, कान्हा के श्रृंगार का अनुपम संग्रह।
          </p>

          <div
            style={{ transitionDelay: isVisible ? "320ms" : "0ms" }}
            className={`pt-2 ${revealBase} ${revealState}`}
          >
            <Link
              href={poshakHref}
              className="group inline-flex w-full max-w-xs min-h-[48px] items-center justify-center gap-2.5 rounded-full border border-[#E5C27A]/60 bg-[#091928]/75 px-6 py-3 text-sm font-sans font-semibold tracking-wide text-[#FDF8EE] backdrop-blur-sm shadow-[0_10px_28px_rgba(4,10,18,0.5)] transition-all active:scale-[0.98] hover:bg-[#D4A243] hover:text-[#081523]"
            >
              <span>Explore the Collection</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
