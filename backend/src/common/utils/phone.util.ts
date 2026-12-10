import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js/max';

export interface NormalizedPhoneResult {
  valid: boolean;
  isMobile: boolean;
  e164: string;
  countryCode: string; // e.g. 'BT'
  callingCode: string; // e.g. '+975'
  nationalNumber: string;
  reason?: string;
}

export const SMS_SUPPORTED_COUNTRIES: ReadonlySet<string> = new Set([
  'BT',
  'IN',
  'NP',
  'BD',
  'US',
  'GB',
  'SG',
  'AE',
  'AU',
]);

export const RIDER_AUTH_COUNTRY_DIGIT_LENGTH: Readonly<Record<string, number>> = {
  BT: 8,
  IN: 10,
};

export function validateRiderAuthPhoneRestriction(
  phone: NormalizedPhoneResult,
): { allowed: true } | { allowed: false; code: string; message: string } {
  const iso = phone.countryCode.toUpperCase();
  const requiredDigits = RIDER_AUTH_COUNTRY_DIGIT_LENGTH[iso];
  if (!requiredDigits) {
    return {
      allowed: false,
      code: 'RIDER_AUTH_COUNTRY_UNSUPPORTED',
      message: 'Only Bhutan (+975) and India (+91) mobile numbers are supported for Rider login and registration.',
    };
  }
  if (phone.nationalNumber.length !== requiredDigits) {
    return {
      allowed: false,
      code: 'INVALID_MOBILE_NUMBER',
      message:
        iso === 'BT'
          ? 'Enter a valid 8-digit Bhutan mobile number.'
          : 'Enter a valid 10-digit Indian mobile number.',
    };
  }
  return { allowed: true };
}

export function normalizeAndValidatePhone(
  rawPhone: string,
  countryIso2 = 'BT',
): NormalizedPhoneResult {
  const trimmed = rawPhone.trim();
  const parsed = parsePhoneNumberFromString(trimmed, countryIso2.toUpperCase() as CountryCode);
  if (!parsed || !parsed.isValid()) {
    return {
      valid: false,
      isMobile: false,
      e164: '',
      countryCode: countryIso2.toUpperCase(),
      callingCode: '',
      nationalNumber: '',
      reason: 'INVALID_PHONE_FORMAT',
    };
  }

  const type = parsed.getType();
  const isMobile =
    type === 'MOBILE' ||
    type === 'FIXED_LINE_OR_MOBILE' ||
    type === undefined;

  return {
    valid: true,
    isMobile,
    e164: parsed.number,
    countryCode: parsed.country || countryIso2.toUpperCase(),
    callingCode: `+${parsed.countryCallingCode}`,
    nationalNumber: parsed.nationalNumber,
    reason: isMobile ? undefined : 'NOT_A_MOBILE_NUMBER',
  };
}
