export const mobilePlannerQuery = "(max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse)";

export function fittedColumns(width, preferred, minimum = 184) {
  const limit = Math.max(1, Math.floor(Number(preferred) || 1));
  if (!Number.isFinite(width) || width <= 0) return limit;
  return Math.min(limit, Math.max(1, Math.floor(width / minimum)));
}
