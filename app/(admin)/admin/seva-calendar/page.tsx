import React from "react";
import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { getAllSevaEventsAdmin } from "@/lib/data/seva-events";
import { getFestiveCampaignsAdmin } from "@/lib/data/cms";
import { SevaCalendarManager } from "@/components/admin/seva-calendar/seva-calendar-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendar Manager | Kanhaiya Admin",
  description:
    "Upload and manage full-year Ekadashi, Janmashtami, Radhashtami, Durga Puja, and festival events with offers.",
};

export default async function AdminSevaCalendarPage() {
  const [{ events, tableMissing, queryError }, rawCampaigns] = await Promise.all([
    getAllSevaEventsAdmin(),
    getFestiveCampaignsAdmin(),
  ]);

  const campaigns = rawCampaigns.map((c) => ({
    id: c.id,
    name: c.name,
    is_active: c.is_active,
    href: `/festive-campaign?campaign=${c.id}`,
  }));

  return (
    <div className="space-y-8 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide uppercase mb-2">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Annual Utsav &amp; Calendar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Calendar Manager
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
            Manage Ekadashis, Janmashtami, Durga Puja, Diwali, and seasonal utsavs with shringar tips, discount badges, coupon codes, and bulk CSV upload.
          </p>
        </div>
      </div>

      <SevaCalendarManager
        initialEvents={events}
        campaigns={campaigns}
        tableMissing={tableMissing}
        queryError={queryError}
      />
    </div>
  );
}
