import React from "react";
import type { Metadata } from "next";
import { SizeFinderWizard } from "@/components/tools/size-finder-wizard";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

export const metadata: Metadata = {
  title: "Laddu Gopal Size Finder",
  description:
    "Interactive 3-step Laddu Gopal size calculator to find your idol's exact poshak size from 0 to 14.",
  alternates: {
    canonical: "/size-finder",
  },
};

export default function SizeFinderPage() {
  return (
    <main
      className={`min-h-screen py-10 sm:py-16 ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-[#FFFDF7]"
      }`}
    >
      <div className="container mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
        <header className="text-center max-w-2xl mx-auto space-y-2.5">
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-medium text-[#2C1D13]">
            Laddu Gopal Size Finder
          </h1>
          <p className="text-sm sm:text-base text-[#806B57]">
            Find your idol&apos;s exact size (0 to 14) in 3 simple steps and browse matching poshaks immediately.
          </p>
        </header>

        <SizeFinderWizard />
      </div>
    </main>
  );
}
