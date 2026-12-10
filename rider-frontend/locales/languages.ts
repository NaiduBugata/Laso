export const SUPPORTED_LANGUAGES = [
  { code: "en", englishName: "English", nativeName: "English" },
  { code: "dz", englishName: "Dzongkha", nativeName: "རྫོང་ཁ" },
  { code: "ne", englishName: "Nepali", nativeName: "नेपाली" },
  { code: "hi", englishName: "Hindi", nativeName: "हिन्दी" },
  { code: "bn", englishName: "Bengali", nativeName: "বাংলা" },
  { code: "te", englishName: "Telugu", nativeName: "తెలుగు" },
] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]["code"];

export const isLanguageCode = (value: string): value is LanguageCode =>
  SUPPORTED_LANGUAGES.some((language) => language.code === value);

export const TRANSLATION_REVIEW_REQUIRED: readonly LanguageCode[] = ["dz"];
