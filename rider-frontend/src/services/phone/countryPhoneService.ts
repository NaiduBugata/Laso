import * as isoCountries from "i18n-iso-countries";
import englishCountryNames from "i18n-iso-countries/langs/en.json";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";

isoCountries.registerLocale(englishCountryNames);

export type CountryPhoneStatus = "active" | "no-mobile-service" | "obsolete";

export interface CountryPhoneOption {
  name: string;
  flag: string;
  isoAlpha2: string;
  isoAlpha3: string | null;
  callingCode: string;
  dialingPrefixes: string[];
  status: CountryPhoneStatus;
  validationRegion?: CountryCode;
}

export type PhoneValidationReason =
  | "country"
  | "no-mobile-service"
  | "required"
  | "invalid"
  | "not-mobile";

export type PhoneValidationResult =
  | {
      valid: true;
      e164: string;
      countryCode: string;
      countryIso2: string;
      nationalNumber: string;
    }
  | { valid: false; reason: PhoneValidationReason };

const COUNTRY_NAME_OVERRIDES: Record<string, string> = {
  AC: "Ascension Island",
  AN: "Netherlands Antilles (obsolete)",
  TA: "Tristan da Cunha",
  XK: "Kosovo",
};

const COUNTRY_ALPHA3_OVERRIDES: Record<string, string> = {
  AN: "ANT",
  XK: "XKX",
};

const DIALING_PREFIX_OVERRIDES: Record<string, string[]> = {
  AI: ["+1-264"],
  AG: ["+1-268"],
  AS: ["+1-684"],
  BB: ["+1-246"],
  BM: ["+1-441"],
  BS: ["+1-242"],
  DM: ["+1-767"],
  DO: ["+1-809", "+1-829", "+1-849"],
  GD: ["+1-473"],
  GG: ["+44-1481"],
  GU: ["+1-671"],
  IM: ["+44-1624"],
  JE: ["+44-1534"],
  JM: ["+1-876"],
  KY: ["+1-345"],
  MS: ["+1-664"],
  MP: ["+1-670"],
  PR: ["+1-787", "+1-939"],
  KN: ["+1-869"],
  LC: ["+1-758"],
  SX: ["+1-721"],
  TC: ["+1-649"],
  TT: ["+1-868"],
  VC: ["+1-784"],
  VI: ["+1-340"],
  VG: ["+1-284"],
};

const COUNTRIES_WITHOUT_MOBILE_SERVICE: CountryPhoneOption[] = [
  {
    name: "Netherlands Antilles (obsolete)",
    flag: flagForIso2("AN"),
    isoAlpha2: "AN",
    isoAlpha3: "ANT",
    callingCode: "+599",
    dialingPrefixes: ["+599"],
    status: "obsolete",
  },
  {
    name: "Antarctica",
    flag: flagForIso2("AQ"),
    isoAlpha2: "AQ",
    isoAlpha3: "ATA",
    callingCode: "+672",
    dialingPrefixes: ["+672"],
    status: "no-mobile-service",
  },
  {
    name: "South Georgia and the South Sandwich Islands",
    flag: flagForIso2("GS"),
    isoAlpha2: "GS",
    isoAlpha3: "SGS",
    callingCode: "+500",
    dialingPrefixes: ["+500"],
    status: "no-mobile-service",
  },
  {
    name: "Pitcairn",
    flag: flagForIso2("PN"),
    isoAlpha2: "PN",
    isoAlpha3: "PCN",
    callingCode: "+64",
    dialingPrefixes: ["+64"],
    status: "no-mobile-service",
  },
];

function flagForIso2(isoAlpha2: string): string {
  return Array.from(isoAlpha2.toUpperCase())
    .map((letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
    .join("");
}

function getAlpha3(isoAlpha2: string): string | null {
  return (
    COUNTRY_ALPHA3_OVERRIDES[isoAlpha2] ||
    isoCountries.alpha2ToAlpha3(isoAlpha2) ||
    null
  );
}

const activePhoneCountries: CountryPhoneOption[] = getCountries().map(
  (isoAlpha2) => {
    const callingCode = `+${getCountryCallingCode(isoAlpha2)}`;
    return {
      name:
        COUNTRY_NAME_OVERRIDES[isoAlpha2] ||
        isoCountries.getName(isoAlpha2, "en") ||
        isoAlpha2,
      flag: flagForIso2(isoAlpha2),
      isoAlpha2,
      isoAlpha3: getAlpha3(isoAlpha2),
      callingCode,
      dialingPrefixes: DIALING_PREFIX_OVERRIDES[isoAlpha2] || [callingCode],
      status: "active",
      validationRegion: isoAlpha2,
    };
  },
);

export const COUNTRY_PHONE_OPTIONS: CountryPhoneOption[] = [
  ...activePhoneCountries,
  ...COUNTRIES_WITHOUT_MOBILE_SERVICE,
].sort((left, right) => left.name.localeCompare(right.name));

const countriesByIso2 = new Map(
  COUNTRY_PHONE_OPTIONS.map((country) => [country.isoAlpha2, country]),
);

export const DEFAULT_COUNTRY_ISO2 = "BT";
export const FREQUENT_COUNTRY_ISO2 = ["BT", "IN", "NP", "BD"] as const;
export const RIDER_AUTH_COUNTRIES = ["BT", "IN"] as const;

const COUNTRY_EXACT_DIGITS: Record<string, number> = {
  BT: 8,
  IN: 10,
};

export function getMaxDigitsForCountry(isoAlpha2: string): number | undefined {
  return COUNTRY_EXACT_DIGITS[isoAlpha2.toUpperCase()];
}

export function getCountryByIso2(
  isoAlpha2: string,
): CountryPhoneOption | undefined {
  return countriesByIso2.get(isoAlpha2.toUpperCase());
}

export type RiderAuthPhoneResult =
  | {
      valid: true;
      e164: string;
      countryCode: string;
      countryIso2: "BT" | "IN";
      nationalNumber: string;
    }
  | {
      valid: false;
      reason: "unsupported-auth-country" | "invalid-bt" | "invalid-in";
    };

export function validateRiderAuthPhone(
  input: string,
  isoAlpha2: string,
): RiderAuthPhoneResult {
  const upperIso = (isoAlpha2 || DEFAULT_COUNTRY_ISO2).toUpperCase();
  if (upperIso !== "BT" && upperIso !== "IN") {
    return { valid: false, reason: "unsupported-auth-country" };
  }
  const normalized = normalizePhoneInput(input, upperIso, RIDER_AUTH_COUNTRIES);
  const effectiveIso = normalized.countryIso2.toUpperCase();
  if (effectiveIso !== "BT" && effectiveIso !== "IN") {
    return {
      valid: false,
      reason: upperIso === "BT" ? "invalid-bt" : "invalid-in",
    };
  }
  const requiredLength = effectiveIso === "BT" ? 8 : 10;
  const digits = normalized.nationalNumber.replace(/\D/g, "");
  if (digits.length !== requiredLength) {
    return {
      valid: false,
      reason: effectiveIso === "BT" ? "invalid-bt" : "invalid-in",
    };
  }
  const res = validateMobileNumber(digits, effectiveIso);
  if (!res.valid || res.nationalNumber.length !== requiredLength) {
    return {
      valid: false,
      reason: effectiveIso === "BT" ? "invalid-bt" : "invalid-in",
    };
  }
  return {
    valid: true,
    e164: res.e164,
    countryCode: res.countryCode,
    countryIso2: effectiveIso as "BT" | "IN",
    nationalNumber: res.nationalNumber,
  };
}

export function validateMobileNumber(
  input: string,
  isoAlpha2: string,
): PhoneValidationResult {
  const country = getCountryByIso2(isoAlpha2);
  if (!country) return { valid: false, reason: "country" };
  if (!country.validationRegion) {
    return {
      valid: false,
      reason:
        country.status === "obsolete" ? "country" : "no-mobile-service",
    };
  }

  const trimmedInput = input.trim();
  if (!trimmedInput) return { valid: false, reason: "required" };

  const parsed = parsePhoneNumberFromString(
    trimmedInput,
    country.validationRegion,
  );
  if (!parsed || parsed.country !== country.validationRegion || !parsed.isValid()) {
    return { valid: false, reason: "invalid" };
  }

  const numberType = parsed.getType();
  if (numberType !== "MOBILE" && numberType !== "FIXED_LINE_OR_MOBILE") {
    return { valid: false, reason: "not-mobile" };
  }

  return {
    valid: true,
    e164: parsed.number,
    countryCode: country.callingCode,
    countryIso2: country.isoAlpha2,
    nationalNumber: parsed.nationalNumber,
  };
}

export function normalizePhoneInput(
  input: string,
  selectedIso2: string,
  allowedIsoCodes?: readonly string[],
): { countryIso2: string; nationalNumber: string } {
  const allowedSet = allowedIsoCodes
    ? new Set(allowedIsoCodes.map((c) => c.toUpperCase()))
    : null;
  const fallbackIso =
    allowedSet && !allowedSet.has(selectedIso2.toUpperCase())
      ? Array.from(allowedSet)[0] || DEFAULT_COUNTRY_ISO2
      : selectedIso2.toUpperCase();

  const selectedCountry = getCountryByIso2(fallbackIso);
  const trimmedInput = input.trim();
  if (!selectedCountry?.validationRegion || !trimmedInput) {
    return {
      countryIso2: fallbackIso,
      nationalNumber: allowedSet ? "" : input,
    };
  }

  const maxDigits = allowedSet ? getMaxDigitsForCountry(fallbackIso) : undefined;
  const clampDigits = (raw: string, iso: string) => {
    if (!allowedSet) return raw;
    const onlyDigits = raw.replace(/\D/g, "");
    const limit = getMaxDigitsForCountry(iso);
    return limit ? onlyDigits.slice(0, limit) : onlyDigits;
  };

  const region = selectedCountry.validationRegion;
  const internationalText = trimmedInput.startsWith("00")
    ? `+${trimmedInput.slice(2)}`
    : trimmedInput;
  const hasExplicitPlus = internationalText.startsWith("+");

  if (hasExplicitPlus) {
    const internationalInput = parsePhoneNumberFromString(internationalText);
    if (
      internationalInput?.country &&
      getCountryByIso2(internationalInput.country)?.validationRegion
    ) {
      const detectedIso = internationalInput.country.toUpperCase();
      if (!allowedSet || allowedSet.has(detectedIso)) {
        return {
          countryIso2: detectedIso,
          nationalNumber: clampDigits(
            internationalInput.nationalNumber,
            detectedIso,
          ),
        };
      }
      // Unsupported pasted calling code when restricted to allowed countries
      return {
        countryIso2: fallbackIso,
        nationalNumber: "",
      };
    }

    // Handle partial or pasted +975 / +91 prefixes without duplicating calling code
    if (allowedSet) {
      const compact = internationalText.replace(/[^\d+]/g, "");
      if (compact.startsWith("+975") && allowedSet.has("BT")) {
        return {
          countryIso2: "BT",
          nationalNumber: compact.slice(4).slice(0, 8),
        };
      }
      if (compact.startsWith("+91") && allowedSet.has("IN")) {
        return {
          countryIso2: "IN",
          nationalNumber: compact.slice(3).slice(0, 10),
        };
      }
      // Block manual entry of another calling code like +1 or +44
      if (compact.length > 1) {
        return { countryIso2: fallbackIso, nationalNumber: "" };
      }
    }
  }

  const inputDigits = trimmedInput.replace(/\D/g, "");
  const callingCode = getCountryCallingCode(region);
  if (
    inputDigits.startsWith(callingCode) &&
    (!maxDigits || inputDigits.length > maxDigits)
  ) {
    const internationalNumber = parsePhoneNumberFromString(`+${inputDigits}`);
    if (
      internationalNumber?.country === region &&
      internationalNumber.isValid()
    ) {
      return {
        countryIso2: region,
        nationalNumber: clampDigits(
          internationalNumber.nationalNumber,
          region,
        ),
      };
    }
    if (allowedSet) {
      const stripped = inputDigits.slice(callingCode.length);
      return {
        countryIso2: region,
        nationalNumber: maxDigits ? stripped.slice(0, maxDigits) : stripped,
      };
    }
  }

  if (allowedSet) {
    // Handle pasted domestic leading zero in India (e.g. 09876543210)
    const normalizedDigits =
      region === "IN" && inputDigits.length === 11 && inputDigits.startsWith("0")
        ? inputDigits.slice(1)
        : inputDigits;
    return {
      countryIso2: fallbackIso,
      nationalNumber: maxDigits
        ? normalizedDigits.slice(0, maxDigits)
        : normalizedDigits,
    };
  }

  return { countryIso2: selectedIso2, nationalNumber: input };
}

export function splitPhoneNumberForInput(
  input: string,
  fallbackIso2 = DEFAULT_COUNTRY_ISO2,
): { countryIso2: string; nationalNumber: string } {
  const trimmedInput = input.trim();
  if (!trimmedInput) {
    return { countryIso2: fallbackIso2, nationalNumber: "" };
  }

  const internationalText = trimmedInput.startsWith("00")
    ? `+${trimmedInput.slice(2)}`
    : trimmedInput;
  const parsed = parsePhoneNumberFromString(internationalText);
  if (
    parsed?.country &&
    getCountryByIso2(parsed.country)?.validationRegion
  ) {
    return {
      countryIso2: parsed.country,
      nationalNumber: parsed.nationalNumber,
    };
  }

  return { countryIso2: fallbackIso2, nationalNumber: trimmedInput };
}
