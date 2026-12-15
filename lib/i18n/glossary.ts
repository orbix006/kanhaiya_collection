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
  { en: "Poshak", hi: "पोशाक", notes: "UNVERIFIED — sacred deity attire" },
  { en: "Shringar", hi: "श्रृंगार", notes: "UNVERIFIED — deity adornment & ornaments" },
  { en: "Sringar", hi: "श्रृंगार", notes: "UNVERIFIED — variant spelling in catalog" },
  { en: "Laddu Gopal", hi: "लड्डू गोपाल", notes: "UNVERIFIED — keep phonetic Hindi form" },
  { en: "Thakurji", hi: "ठाकुरजी", notes: "UNVERIFIED — reverential form" },
  { en: "Singhasan", hi: "सिंहासन", notes: "UNVERIFIED — deity throne / seat" },
  { en: "Jhula", hi: "झूला", notes: "UNVERIFIED — deity swing" },
  { en: "Mukut", hi: "मुकुट", notes: "UNVERIFIED — crown" },
  { en: "Bansuri", hi: "बाँसुरी", notes: "UNVERIFIED — sacred flute" },
  { en: "Mandir Set", hi: "मंदिर सेट", notes: "UNVERIFIED — home temple ensemble" },
  { en: "Bandarwaal", hi: "बंदरवाल", notes: "UNVERIFIED — doorway toran" },
  { en: "Akhand Diya", hi: "अखंड दीया", notes: "UNVERIFIED — continuous brass lamp" },
  { en: "Murti", hi: "मूर्ति", notes: "UNVERIFIED — consecrated idol" },
  { en: "Puja", hi: "पूजा", notes: "UNVERIFIED — worship essentials" },
] as const;
