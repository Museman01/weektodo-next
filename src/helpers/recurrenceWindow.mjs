const pad = (v) => String(v).padStart(2, "0");
export function recurrenceDayKey(date) {
  return String(date.getUTCFullYear()).padStart(4, "0") + pad(date.getUTCMonth() + 1) + pad(date.getUTCDate());
}
const localDay = (date, offsetYears = 0) => {
  const day = new Date(0);
  day.setUTCFullYear(date.getFullYear() + offsetYears, date.getMonth(), date.getDate());
  return day;
};

export function recurrenceWindow(now = new Date()) {
  // Rules store civil days at UTC midnight. Use the label of the device's
  // current calendar day, not the exact time the application starts.
  return [localDay(now), localDay(now, 10)];
}

export function appendRuleDates(cache, ruleId, dates) {
  const id = String(ruleId);
  for (const day of new Set(dates.map(recurrenceDayKey))) {
    (cache[day] ??= []).push(id);
  }
}

export function replaceRuleDates(cache, ruleId, dates) {
  const id = String(ruleId);
  for (const day of Object.keys(cache)) {
    if (cache[day].some(value => String(value) === id)) {
      const kept = cache[day].filter(value => String(value) !== id);
      if (kept.length) cache[day] = kept;
      else delete cache[day];
    }
  }
  appendRuleDates(cache, id, dates);
}

export function recurrenceHasEnded(end, now = new Date()) {
  if (end == null || end === "") return false;
  const date = new Date(end);
  if (!Number.isFinite(date.getTime())) return false;
  // Existing backups can contain UTC-midnight dates or local-midnight dates.
  // Do not retire a series while the final civil day is still current.
  const finalDay = Math.max(+localDay(date), +new Date(date).setUTCHours(0, 0, 0, 0));
  return finalDay < +localDay(now);
}
