import "server-only";

import fs from "node:fs";
import path from "node:path";
import rawCollections from "@/data/collections.json";
import rawSevaCalendar from "@/data/seva-calendar.json";
import type { CollectionDefinition } from "./taxonomy";

export interface SevaCalendarData {
  _note?: string;
  dailySevaSchedule: Array<{
    timeSlot: string;
    guidance: string;
    guidanceHi?: string;
  }>;
  shringarColorOfDay: Array<{
    day: string;
    color: string;
    swatch: string;
  }>;
  festivals: Array<{
    id: string;
    SAMPLE?: boolean;
    name: string;
    nameHi?: string;
    dateLabel: string;
    collectionSlug: string;
    recommendedColor: string;
    sevaTip: string;
    ctaLabel?: string;
  }>;
}

export function getCollectionsList(): CollectionDefinition[] {
  try {
    const filePath = path.join(process.cwd(), "data", "collections.json");
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (Array.isArray(parsed)) return parsed as CollectionDefinition[];
    }
  } catch {
    // fallback to bundled JSON
  }
  return rawCollections as CollectionDefinition[];
}

export function getCollectionBySlug(slug: string): CollectionDefinition | null {
  const clean = (slug || "").trim().toLowerCase();
  return getCollectionsList().find((c) => c.slug.toLowerCase() === clean) || null;
}

export function getSevaCalendarData(): SevaCalendarData {
  try {
    const filePath = path.join(process.cwd(), "data", "seva-calendar.json");
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8")) as SevaCalendarData;
    }
  } catch {
    // fallback
  }
  return rawSevaCalendar as SevaCalendarData;
}
