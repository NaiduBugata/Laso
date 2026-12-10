import React, { createContext, PropsWithChildren, useContext, useMemo } from "react";
import english from "./locales/en.json";
import telugu from "./locales/te.json";
import hindi from "./locales/hi.json";
import tamil from "./locales/ta.json";
import kannada from "./locales/kn.json";

export type LanguageCode = "en" | "te" | "hi" | "ta" | "kn";
export type TranslationKey = keyof typeof english;
export type TranslationParams = Record<string, string | number>;

const dictionaries: Record<LanguageCode, Record<TranslationKey, string>> = {
  en: english,
  te: telugu,
  hi: hindi,
  ta: tamil,
  kn: kannada,
};

const localeCodes: Record<LanguageCode, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
  ta: "ta-IN",
  kn: "kn-IN",
};

const LanguageContext = createContext<LanguageCode>("en");

export function translate(
  language: LanguageCode,
  key: TranslationKey,
  params: TranslationParams = {},
): string {
  const template = dictionaries[language][key];
  return template.replace(/\{([^}]+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

export function translateError(language: LanguageCode, message: string): string {
  const mappings: Array<[string, TranslationKey]> = [
    ["valid 10-digit", "errors.invalidPhone"],
    ["login code does not match", "errors.invalidOtp"],
    ["must be approved before going online", "errors.approvalRequired"],
    ["Go online before receiving", "errors.goOnline"],
    ["No demo requests are available", "errors.noRequests"],
    ["Complete or close the active", "errors.activeRide"],
    ["Only a new request can be", "errors.newRideOnly"],
    ["This request has expired", "errors.expired"],
    ["Arrival can only be marked", "errors.arrivalOnly"],
    ["Verify the passenger only", "errors.verifyAfterArrival"],
    ["passenger demo OTP is incorrect", "errors.invalidTripOtp"],
    ["Only an active trip can be completed", "errors.completeActive"],
    ["route is still in progress", "errors.tripRunning"],
    ["Payment can only be confirmed", "errors.paymentAfterTrip"],
    ["Choose a passenger rating", "errors.ratingRange"],
    ["Rate a passenger after", "errors.rateAfterPayment"],
    ["A ride can only be cancelled", "errors.cancelBeforeStart"],
    ["Choose a cancellation reason", "errors.cancellationReason"],
    ["No-show is available", "errors.noShowAfterArrival"],
    ["Add your demo name", "errors.registrationFields"],
    ["Add all sample document previews", "errors.documentsRequired"],
    ["Submit the demo registration", "errors.reviewPending"],
    ["This scheduled demo ride is unavailable", "errors.scheduledUnavailable"],
    ["Go online to dispatch", "errors.onlineToDispatch"],
    ["The demo wallet balance is too low", "errors.balanceLow"],
    ["No pending demo payout", "errors.payoutUnavailable"],
    ["Passenger messages are available", "errors.messageUnavailable"],
    ["Choose or enter a demo message", "errors.chooseMessage"],
    ["Choose a category and describe", "errors.supportFields"],
  ];
  const mapping = mappings.find(([fragment]) => message.includes(fragment));
  if (mapping) return translate(language, mapping[1]);
  const minimum = message.match(/Minimum demo payout is ₹([\d,]+)/);
  if (minimum) return translate(language, "errors.minimumPayout", { amount: `₹${minimum[1]}` });
  return message;
}

export function translateVehicleCategory(language: LanguageCode, category: string): string {
  const keys: Record<string, TranslationKey> = {
    Bike: "account.vehicleCategory.bike",
    Auto: "account.vehicleCategory.auto",
    "LaSO Mini": "account.vehicleCategory.mini",
    "LaSO Sedan": "account.vehicleCategory.sedan",
  };
  const key = keys[category];
  return key ? translate(language, key) : category;
}

export function LocalizationProvider({
  language,
  children,
}: PropsWithChildren<{ language: LanguageCode }>) {
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}

export function useLocalization() {
  const language = useContext(LanguageContext);
  const locale = localeCodes[language];
  return useMemo(
    () => ({
      language,
      locale,
      t: (key: TranslationKey, params: TranslationParams = {}) =>
        translate(language, key, params),
      vehicleCategory: (category: string) => translateVehicleCategory(language, category),
      formatNumber(value: number, options?: Intl.NumberFormatOptions) {
        return new Intl.NumberFormat(locale, options).format(value);
      },
      formatCurrency(value: number) {
        return new Intl.NumberFormat(locale, {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(value);
      },
      formatDateTime(value: number | Date) {
        return new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(value);
      },
    }),
    [language, locale],
  );
}

export function normalizeLanguage(value: unknown): LanguageCode {
  switch (value) {
    case "te":
    case "Telugu":
      return "te";
    case "hi":
    case "Hindi":
      return "hi";
    case "ta":
    case "Tamil":
      return "ta";
    case "kn":
    case "Kannada":
      return "kn";
    default:
      return "en";
  }
}
