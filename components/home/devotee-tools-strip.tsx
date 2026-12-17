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
      className={`py-8 sm:py-12 ${
        isAmbientBgEnabled() ? "ambient-band-saffron" : "bg-[#F8F5EF]"
      } border-b border-[#E5DDD0]`}
    >
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-5 sm:space-y-6">
        <div className="flex flex-col items-center text-center max-w-2xl mx-auto">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] text-[#722F37] mb-1">
            {t("header.sacredTools")}
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#172A40]">
            {t("home.toolsHeading")}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#292929] font-normal">
            {t("home.toolsSubtitle")}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="group relative flex h-full flex-row sm:flex-col items-start sm:justify-between gap-3.5 sm:gap-4 rounded-2xl border border-[#E5DDD0] bg-white px-4 py-4 sm:p-5 shadow-[0_2px_10px_rgba(41,32,29,0.03)] hover:border-[#722F37] hover:bg-[#F8F5EF]/60 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(41,32,29,0.07)] active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none"
              >
                <div className="flex sm:w-full items-start sm:flex-col gap-3 sm:gap-2.5 flex-1 min-w-0">
                  <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-[#F8F5EF] border border-[#E5DDD0] group-hover:border-[#722F37] group-hover:bg-white flex items-center justify-center text-[#722F37] shrink-0 transition-colors duration-200">
                    <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[1.8]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="font-serif text-base sm:text-lg font-medium text-[#172A40] group-hover:text-[#172A40] transition-colors leading-snug">
                      {tool.title}
                    </h3>
                    <p className="text-xs text-[#292929] leading-relaxed line-clamp-2">
                      {tool.description}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#172A40] group-hover:text-[#101E2E] shrink-0 self-center sm:self-start sm:pt-1">
                  <span className="hidden sm:inline">{t("home.openTool")}</span>
                  <ArrowRight className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-[#722F37] group-hover:text-[#172A40] group-hover:translate-x-0.5 transition-all" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
