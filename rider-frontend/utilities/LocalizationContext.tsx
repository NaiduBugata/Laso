import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  ReactNode,
} from "react";
import en from "@/locales/en.json";
import dz from "@/locales/dz.json";
import ne from "@/locales/ne.json";
import hi from "@/locales/hi.json";
import bn from "@/locales/bn.json";
import te from "@/locales/te.json";
import { setLanguage } from '@/redux/slice/languageSlice';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/redux/store';
import { isLanguageCode } from "@/locales/languages";
import type { LanguageCode } from "@/locales/languages";

export { SUPPORTED_LANGUAGES, TRANSLATION_REVIEW_REQUIRED } from "@/locales/languages";

const localeResources = {
  en,
  dz,
  ne,
  hi,
  bn,
  te,
} as const;

const intlLocales: Record<LanguageCode, string> = {
  en: "en",
  dz: "dz-BT",
  ne: "ne-NP",
  hi: "hi-IN",
  bn: "bn-BD",
  te: "te-IN",
};

interface LocalizationContextType {
  locale: LanguageCode;
  changeLanguage: (locale: string) => void;
  translations: Record<string, string>;
  t: (
    key: string,
    values?: Record<string, string | number>
  ) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (value: number, currency: string) => string;
  formatDate: (
    value: Date | number,
    options?: Intl.DateTimeFormatOptions
  ) => string;
}

const LocalizationContext = createContext<LocalizationContextType | undefined>(undefined);

interface LocalizationProviderProps {
  children: ReactNode;
}

export const LocalizationProvider: React.FC<LocalizationProviderProps> = ({ children }) => {
  const dispatch = useDispatch();
  const savedLanguage = useSelector(
    (state: RootState) => state.language.language
  );
  const locale: LanguageCode = isLanguageCode(savedLanguage)
    ? savedLanguage
    : "en";
  const translations = useMemo(
    () => ({ ...en, ...localeResources[locale] }),
    [locale]
  );

  const changeLanguage = useCallback(
    (newLocale: string) => {
      if (isLanguageCode(newLocale)) dispatch(setLanguage(newLocale));
    },
    [dispatch]
  );

  const t = useCallback(
    (key: string, values: Record<string, string | number> = {}) => {
      const count = values.count;
      const pluralKey =
        typeof count === "number"
          ? `${key}_${new Intl.PluralRules(intlLocales[locale]).select(count)}`
          : key;
      const template = translations[pluralKey] ?? translations[key] ?? key;
      return template.replace(/\{([^}]+)\}/g, (match, name: string) =>
        Object.prototype.hasOwnProperty.call(values, name)
          ? String(values[name])
          : match
      );
    },
    [locale, translations]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(intlLocales[locale], options).format(value),
    [locale]
  );

  const formatCurrency = useCallback(
    (value: number, currency: string) => {
      if (currency === "BTN") {
        return `Nu. ${formatNumber(value, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;
      }
      return new Intl.NumberFormat(intlLocales[locale], {
        style: "currency",
        currency,
      }).format(value);
    },
    [formatNumber, locale]
  );

  const formatDate = useCallback(
    (value: Date | number, options?: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(intlLocales[locale], options).format(value),
    [locale]
  );

  return (
    <LocalizationContext.Provider
      value={{
        locale,
        changeLanguage,
        translations,
        t,
        formatNumber,
        formatCurrency,
        formatDate,
      }}
    >
      {children}
    </LocalizationContext.Provider>
  );
};

export const useLocalization = () => {
  const context = useContext(LocalizationContext);
  if (!context) {
    throw new Error('useLocalization must be used within a LocalizationProvider');
  }
  return context;
};
