export function normalizeUiFont(value) {
  return value === "googleSans" || value === "plannerSans" ? value : "system";
}

export function normalizeTaskFont(value) {
  return value === "plannerSerif" ? value : "interface";
}
