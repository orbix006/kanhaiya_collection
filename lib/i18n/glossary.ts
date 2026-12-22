/**
 * Canonical Kanhaiya Collection Bilingual Domain Glossary
 *
 * STATUS: UNVERIFIED — Please review with store owners / Braj-Mathura catalog team
 * before publishing AI-assisted or bulk Hindi catalog translations.
 */
export interface GlossaryEntry {
  en: string;
  hi: string;
  notes?: string;
}

export const DEVOTIONAL_GLOSSARY: readonly GlossaryEntry[] = [
  { en: "Poshak", hi: "Poshak", notes: "Sacred deity attire" },
  { en: "Shringar", hi: "Shringar", notes: "Deity adornment & ornaments" },
  { en: "Sringar", hi: "Sringar", notes: "Variant spelling in catalog" },
  { en: "Laddu Gopal", hi: "Laddu Gopal", notes: "Phonetic form" },
  { en: "Thakurji", hi: "Thakurji", notes: "Reverential form" },
  { en: "Singhasan", hi: "Singhasan", notes: "Deity throne / seat" },
  { en: "Jhula", hi: "Jhula", notes: "Deity swing" },
  { en: "Mukut", hi: "Mukut", notes: "Crown" },
  { en: "Bansuri", hi: "Bansuri", notes: "Sacred flute" },
  { en: "Mandir Set", hi: "Mandir Set", notes: "Home temple ensemble" },
  { en: "Bandarwaal", hi: "Bandarwaal", notes: "Doorway toran" },
  { en: "Akhand Diya", hi: "Akhand Diya", notes: "Continuous brass lamp" },
  { en: "Murti", hi: "Murti", notes: "Consecrated idol" },
  { en: "Puja", hi: "Puja", notes: "Worship essentials" },
] as const;
