export function normalizeTaskDensity(value) {
  if (value === "comfortable" || value === "compact") return value;
  return "default";
}
