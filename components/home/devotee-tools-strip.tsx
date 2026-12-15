import React from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Ruler, Sparkles } from "lucide-react";
import { getServerI18n } from "@/lib/i18n/server";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

export async function DevoteeToolsStrip() {
  const { t } = await getServerI18n();

  const tools = [
    {
      href: "/size-finder",
      icon: Ruler,
      title: t("header.sizeFinder"),
      description: "Find your idol's exact size (0 to 14) in 3 steps.",
    },
    {
      href: "/poshak-builder",
      icon: Sparkles,
      title: t("header.poshakBuilder"),
      description: "Pair poshak, mukut & jewellery in your size and add together.",
    },
    {
      href: "/seva-calendar",
      icon: CalendarDays,
      title: t("header.sevaCalendar"),
      description: "Daily shringar colour guide and upcoming festival seva.",
    },
  ];

  return (
    <section
      aria-label={t("home.toolsHeading")}
      className={`py-10 sm:py-14 ${
        isAmbientBgEnabled() ? "ambient-band-ivory" : "bg-[#FFFDF7]"
      } border-t border-[#E8DCC8]/60`}
    >
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#3B2416]">
            {t("home.toolsHeading")}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-[#806B57]">
            {t("home.toolsSubtitle")}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="group rounded-2xl border border-[#E8DCC8] bg-white p-5 hover:border-[#C8891A] transition-colors shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="h-9 w-9 rounded-xl bg-[#FFF8EC] border border-[#E8DCC8] flex items-center justify-center text-[#C8891A]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="font-serif text-lg font-medium text-[#2C1D13] group-hover:text-[#C8891A] transition-colors">
                    {tool.title}
                  </h3>
                  <p className="text-xs text-[#6B5744] leading-relaxed">
                    {tool.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#9A6612]">
                  <span>{t("home.openTool")}</span>
                  <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
