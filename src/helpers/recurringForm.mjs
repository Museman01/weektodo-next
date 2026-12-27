const positiveInteger = value => String(value ?? "").trim() !== "" &&
  Number.isSafeInteger(Number(value)) && Number(value) > 0;

export function monthDayValues(value) {
  const parts = String(value ?? "").split(",").map(v => v.trim());
  if (parts.some(v => !/^-?\d+$/.test(v) || Number(v) === 0 || Math.abs(Number(v)) > 31)) return null;
  return [...new Set(parts.map(Number))];
}

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function recurrenceFormError({ frequency, interval, weekdays, monthDays, endType, count, untilDate, startDate }) {
  if (frequency === "" || frequency == null) return null;
  if (!positiveInteger(interval)) return "repeatIntervalError";
  if (String(frequency) === "5" && !Object.values(weekdays || {}).some(Boolean)) return "repeatWeekdayError";
  if (String(frequency) === "6" && !monthDayValues(monthDays)) return "repeatMonthDayError";
  if (endType === "ocurrences" && !positiveInteger(count)) return "repeatCountError";
  if (endType === "untilDate" && (!isDate(untilDate) || (isDate(startDate) && untilDate < startDate))) return "repeatEndDateError";
  return null;
}
