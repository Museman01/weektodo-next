export const interfaceLanguages = [
  { id: "zh_cn", name: "简体中文" },
  { id: "en", name: "English" },
];

function languageFamily(value) {
  return typeof value === "string" ? value.trim().toLowerCase().split(/[-_]/)[0] : "";
}

export function normalizeInterfaceLanguage(value) {
  return languageFamily(value) === "zh" ? "zh_cn" : "en";
}

export function preferredInterfaceLanguage(languages = []) {
  for (const preference of languages) {
    const family = languageFamily(preference);
    if (family === "zh" || family === "en") return normalizeInterfaceLanguage(preference);
  }
  return "en";
}
