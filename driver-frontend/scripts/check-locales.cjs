const fs = require("node:fs");
const path = require("node:path");

const localeDirectory = path.join(__dirname, "..", "src", "localization", "locales");
const english = JSON.parse(fs.readFileSync(path.join(localeDirectory, "en.json"), "utf8"));
const englishKeys = Object.keys(english).sort();
const placeholderPattern = /\{[^}]+\}/g;
const localeCodes = ["te", "hi", "ta", "kn"];

for (const localeCode of localeCodes) {
  const locale = JSON.parse(
    fs.readFileSync(path.join(localeDirectory, `${localeCode}.json`), "utf8"),
  );
  const localeKeys = Object.keys(locale).sort();
  const missing = englishKeys.filter((key) => !(key in locale));
  const unexpected = localeKeys.filter((key) => !(key in english));
  const placeholderMismatches = englishKeys.filter((key) => {
    if (!(key in locale)) return false;
    const source = (english[key].match(placeholderPattern) ?? []).sort();
    const translated = (locale[key].match(placeholderPattern) ?? []).sort();
    return JSON.stringify(source) !== JSON.stringify(translated);
  });

  if (missing.length || unexpected.length || placeholderMismatches.length) {
    console.error(
      `${localeCode}: missing=${missing.join(",") || "none"}; unexpected=${unexpected.join(",") || "none"}; placeholder mismatches=${placeholderMismatches.join(",") || "none"}`,
    );
    process.exitCode = 1;
  } else {
    console.log(`${localeCode}: ${localeKeys.length} keys and placeholders verified`);
  }
}
