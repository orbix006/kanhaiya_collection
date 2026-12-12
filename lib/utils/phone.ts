export interface CountryCallingOption {
  iso: string;
  name: string;
  dialCode: string;
  flag: string;
  minDigits: number;
  maxDigits: number;
  example: string;
}

/**
 * Curated list of international calling codes with flags and E.164 digit constraints.
 * Ordered with India first (default storefront region), followed alphabetically.
 */
export const COUNTRY_CALLING_OPTIONS: CountryCallingOption[] = [
  { iso: "IN", name: "India", dialCode: "+91", flag: "🇮🇳", minDigits: 10, maxDigits: 10, example: "98765 43210" },
  { iso: "AU", name: "Australia", dialCode: "+61", flag: "🇦🇺", minDigits: 9, maxDigits: 9, example: "412 345 678" },
  { iso: "AT", name: "Austria", dialCode: "+43", flag: "🇦🇹", minDigits: 10, maxDigits: 13, example: "664 1234567" },
  { iso: "BH", name: "Bahrain", dialCode: "+973", flag: "🇧🇭", minDigits: 8, maxDigits: 8, example: "3600 1234" },
  { iso: "BD", name: "Bangladesh", dialCode: "+880", flag: "🇧🇩", minDigits: 10, maxDigits: 10, example: "1712 345678" },
  { iso: "BE", name: "Belgium", dialCode: "+32", flag: "🇧🇪", minDigits: 8, maxDigits: 9, example: "470 12 34 56" },
  { iso: "BR", name: "Brazil", dialCode: "+55", flag: "🇧🇷", minDigits: 10, maxDigits: 11, example: "11 91234 5678" },
  { iso: "CA", name: "Canada", dialCode: "+1", flag: "🇨🇦", minDigits: 10, maxDigits: 10, example: "416 555 0199" },
  { iso: "CN", name: "China", dialCode: "+86", flag: "🇨🇳", minDigits: 11, maxDigits: 11, example: "138 0013 8000" },
  { iso: "DK", name: "Denmark", dialCode: "+45", flag: "🇩🇰", minDigits: 8, maxDigits: 8, example: "20 12 34 56" },
  { iso: "EG", name: "Egypt", dialCode: "+20", flag: "🇪🇬", minDigits: 10, maxDigits: 10, example: "100 123 4567" },
  { iso: "FJ", name: "Fiji", dialCode: "+679", flag: "🇫🇯", minDigits: 7, maxDigits: 7, example: "701 2345" },
  { iso: "FI", name: "Finland", dialCode: "+358", flag: "🇫🇮", minDigits: 7, maxDigits: 10, example: "40 123 4567" },
  { iso: "FR", name: "France", dialCode: "+33", flag: "🇫🇷", minDigits: 9, maxDigits: 9, example: "6 12 34 56 78" },
  { iso: "DE", name: "Germany", dialCode: "+49", flag: "🇩🇪", minDigits: 10, maxDigits: 11, example: "151 23456789" },
  { iso: "HK", name: "Hong Kong", dialCode: "+852", flag: "🇭🇰", minDigits: 8, maxDigits: 8, example: "5123 4567" },
  { iso: "ID", name: "Indonesia", dialCode: "+62", flag: "🇮🇩", minDigits: 9, maxDigits: 12, example: "812 3456 7890" },
  { iso: "IE", name: "Ireland", dialCode: "+353", flag: "🇮🇪", minDigits: 9, maxDigits: 9, example: "85 123 4567" },
  { iso: "IL", name: "Israel", dialCode: "+972", flag: "🇮🇱", minDigits: 9, maxDigits: 9, example: "50 123 4567" },
  { iso: "IT", name: "Italy", dialCode: "+39", flag: "🇮🇹", minDigits: 9, maxDigits: 10, example: "312 345 6789" },
  { iso: "JP", name: "Japan", dialCode: "+81", flag: "🇯🇵", minDigits: 10, maxDigits: 10, example: "90 1234 5678" },
  { iso: "KE", name: "Kenya", dialCode: "+254", flag: "🇰🇪", minDigits: 9, maxDigits: 9, example: "712 345678" },
  { iso: "KW", name: "Kuwait", dialCode: "+965", flag: "🇰🇼", minDigits: 8, maxDigits: 8, example: "5001 2345" },
  { iso: "MY", name: "Malaysia", dialCode: "+60", flag: "🇲🇾", minDigits: 9, maxDigits: 10, example: "12 345 6789" },
  { iso: "MU", name: "Mauritius", dialCode: "+230", flag: "🇲🇺", minDigits: 7, maxDigits: 8, example: "5251 2345" },
  { iso: "MX", name: "Mexico", dialCode: "+52", flag: "🇲🇽", minDigits: 10, maxDigits: 10, example: "55 1234 5678" },
  { iso: "NP", name: "Nepal", dialCode: "+977", flag: "🇳🇵", minDigits: 10, maxDigits: 10, example: "984 1234567" },
  { iso: "NL", name: "Netherlands", dialCode: "+31", flag: "🇳🇱", minDigits: 9, maxDigits: 9, example: "6 12345678" },
  { iso: "NZ", name: "New Zealand", dialCode: "+64", flag: "🇳🇿", minDigits: 8, maxDigits: 10, example: "21 123 4567" },
  { iso: "NG", name: "Nigeria", dialCode: "+234", flag: "🇳🇬", minDigits: 10, maxDigits: 10, example: "802 123 4567" },
  { iso: "NO", name: "Norway", dialCode: "+47", flag: "🇳🇴", minDigits: 8, maxDigits: 8, example: "412 34 567" },
  { iso: "OM", name: "Oman", dialCode: "+968", flag: "🇴🇲", minDigits: 8, maxDigits: 8, example: "9212 3456" },
  { iso: "PH", name: "Philippines", dialCode: "+63", flag: "🇵🇭", minDigits: 10, maxDigits: 10, example: "917 123 4567" },
  { iso: "QA", name: "Qatar", dialCode: "+974", flag: "🇶🇦", minDigits: 8, maxDigits: 8, example: "3312 3456" },
  { iso: "RU", name: "Russia", dialCode: "+7", flag: "🇷🇺", minDigits: 10, maxDigits: 10, example: "912 345 67 89" },
  { iso: "SA", name: "Saudi Arabia", dialCode: "+966", flag: "🇸🇦", minDigits: 9, maxDigits: 9, example: "50 123 4567" },
  { iso: "SG", name: "Singapore", dialCode: "+65", flag: "🇸🇬", minDigits: 8, maxDigits: 8, example: "8123 4567" },
  { iso: "ZA", name: "South Africa", dialCode: "+27", flag: "🇿🇦", minDigits: 9, maxDigits: 9, example: "71 123 4567" },
  { iso: "KR", name: "South Korea", dialCode: "+82", flag: "🇰🇷", minDigits: 9, maxDigits: 10, example: "10 1234 5678" },
  { iso: "ES", name: "Spain", dialCode: "+34", flag: "🇪🇸", minDigits: 9, maxDigits: 9, example: "612 34 56 78" },
  { iso: "LK", name: "Sri Lanka", dialCode: "+94", flag: "🇱🇰", minDigits: 9, maxDigits: 9, example: "71 234 5678" },
  { iso: "SE", name: "Sweden", dialCode: "+46", flag: "🇸🇪", minDigits: 9, maxDigits: 9, example: "70 123 45 67" },
  { iso: "CH", name: "Switzerland", dialCode: "+41", flag: "🇨🇭", minDigits: 9, maxDigits: 9, example: "78 123 45 67" },
  { iso: "TW", name: "Taiwan", dialCode: "+886", flag: "🇹🇼", minDigits: 9, maxDigits: 9, example: "912 345 678" },
  { iso: "TH", name: "Thailand", dialCode: "+66", flag: "🇹🇭", minDigits: 9, maxDigits: 9, example: "81 234 5678" },
  { iso: "AE", name: "United Arab Emirates", dialCode: "+971", flag: "🇦🇪", minDigits: 9, maxDigits: 9, example: "50 123 4567" },
  { iso: "GB", name: "United Kingdom", dialCode: "+44", flag: "🇬🇧", minDigits: 10, maxDigits: 10, example: "7911 123456" },
  { iso: "US", name: "United States", dialCode: "+1", flag: "🇺🇸", minDigits: 10, maxDigits: 10, example: "415 555 0199" },
];

export const DEFAULT_COUNTRY_ISO = "IN";

export function resolveCountryIso(countryNameOrIso?: string | null): string {
  const normalized = (countryNameOrIso || "").trim().toLowerCase();
  if (!normalized) return DEFAULT_COUNTRY_ISO;

  const match = COUNTRY_CALLING_OPTIONS.find(
    (c) =>
      c.iso.toLowerCase() === normalized ||
      c.name.toLowerCase() === normalized
  );
  return match ? match.iso : DEFAULT_COUNTRY_ISO;
}

export function getCountryByIso(iso?: string | null): CountryCallingOption {
  const normalized = (iso || "").trim().toUpperCase();
  return (
    COUNTRY_CALLING_OPTIONS.find((c) => c.iso === normalized) ||
    COUNTRY_CALLING_OPTIONS[0]
  );
}

/**
 * Matches a leading +<dialCode> string against known countries, preferring longer dial codes first.
 */
export function detectCountryFromInternationalInput(
  rawValue: string,
  preferredIso?: string
): { country: CountryCallingOption; nationalNumber: string } | null {
  const trimmed = (rawValue || "").trim();
  if (!trimmed.startsWith("+")) return null;

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  const byLongestDial = [...COUNTRY_CALLING_OPTIONS].sort(
    (a, b) => b.dialCode.length - a.dialCode.length
  );

  for (const candidate of byLongestDial) {
    const codeDigits = candidate.dialCode.slice(1);
    if (digits.startsWith(codeDigits)) {
      // Disambiguate shared dial codes like +1 (US/CA) or +7 if user already chose one
      const sameDial = COUNTRY_CALLING_OPTIONS.filter(
        (c) => c.dialCode === candidate.dialCode
      );
      const chosen =
        sameDial.find((c) => c.iso === preferredIso) || candidate;
      return {
        country: chosen,
        nationalNumber: digits.slice(codeDigits.length),
      };
    }
  }

  return null;
}

export interface PhoneValidationResult {
  valid: boolean;
  e164?: string;
  nationalDigits?: string;
  country: CountryCallingOption;
  error?: string;
}

/**
 * Validates and normalizes a phone number into strict E.164 format (+<dial><digits>).
 * Accepts either national input paired with countryIso or full international +... input.
 */
export function validateAndNormalizePhone(
  rawPhone: string,
  countryIso: string = DEFAULT_COUNTRY_ISO
): PhoneValidationResult {
  const initialCountry = getCountryByIso(countryIso);
  const trimmed = (rawPhone || "").trim();

  if (!trimmed) {
    return {
      valid: false,
      country: initialCountry,
      error: "Please enter your phone number.",
    };
  }

  // Reject alphabetic or unexpected control characters (allow digits, spaces, +, -, (), .)
  if (/[^0-9+\s\-().]/.test(trimmed)) {
    return {
      valid: false,
      country: initialCountry,
      error: "Phone number may only contain digits, spaces, hyphens, or parentheses.",
    };
  }

  let country = initialCountry;
  let nationalDigits = "";

  if (trimmed.startsWith("+")) {
    const detected = detectCountryFromInternationalInput(trimmed, countryIso);
    if (detected) {
      country = detected.country;
      nationalDigits = detected.nationalNumber;
    } else {
      // Unknown international country code: fall back to general E.164 validation (7-15 digits)
      const fullDigits = trimmed.replace(/\D/g, "");
      if (fullDigits.length < 7 || fullDigits.length > 15 || fullDigits.startsWith("0")) {
        return {
          valid: false,
          country,
          error:
            "Please enter a valid international phone number including country code (7 to 15 digits).",
        };
      }
      if (/^(\d)\1+$/.test(fullDigits)) {
        return {
          valid: false,
          country,
          error: "Please enter a valid phone number.",
        };
      }
      return {
        valid: true,
        e164: `+${fullDigits}`,
        nationalDigits: fullDigits,
        country,
      };
    }
  } else {
    nationalDigits = trimmed.replace(/\D/g, "");
    const dialDigits = country.dialCode.slice(1);

    // Strip accidental duplicated country code prefix when longer than max national digits
    if (
      nationalDigits.length > country.maxDigits &&
      nationalDigits.startsWith(dialDigits)
    ) {
      nationalDigits = nationalDigits.slice(dialDigits.length);
    }

    // Strip leading trunk 0 common in IN, GB, AU, DE, etc.
    if (nationalDigits.startsWith("0") && nationalDigits.length > country.minDigits) {
      nationalDigits = nationalDigits.replace(/^0+/, "");
    }
  }

  if (!nationalDigits) {
    return {
      valid: false,
      country,
      error: `Please enter your ${country.name} phone number.`,
    };
  }

  if (nationalDigits.length < country.minDigits || nationalDigits.length > country.maxDigits) {
    const expectedLen =
      country.minDigits === country.maxDigits
        ? `${country.minDigits} digits`
        : `${country.minDigits} to ${country.maxDigits} digits`;
    return {
      valid: false,
      country,
      error: `Please enter a valid ${country.name} phone number (${expectedLen} after ${country.dialCode}).`,
    };
  }

  if (country.iso === "IN" && !/^[6-9]\d{9}$/.test(nationalDigits)) {
    return {
      valid: false,
      country,
      error: "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
    };
  }

  if (/^(\d)\1+$/.test(nationalDigits)) {
    return {
      valid: false,
      country,
      error: "Please enter a valid phone number.",
    };
  }

  const e164 = `${country.dialCode}${nationalDigits}`;
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) {
    return {
      valid: false,
      country,
      error: "Phone number does not match standard international E.164 format.",
    };
  }

  return {
    valid: true,
    e164,
    nationalDigits,
    country,
  };
}
