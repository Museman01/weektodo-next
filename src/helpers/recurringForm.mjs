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

// New date-only recurrence bounds use the same UTC civil-day convention as
// DTSTART and the date cache, so UNTIL includes the selected final calendar day.
export function recurrenceUntilDate(value) {
  return isDate(value) ? new Date(value + "T00:00:00Z") : null;
}

export function displayRecurrenceUntil(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0 &&
      date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0) {
    return date.toISOString().slice(0, 10);
  }
  // Old rules may have recorded the creator's local midnight. Retain their
  // existing local-date presentation without rewriting the original rule.
  return [String(date.getFullYear()).padStart(4,"0"),String(date.getMonth()+1).padStart(2,"0"),
    String(date.getDate()).padStart(2,"0")].join("-");
}

export function recurrenceRuleFields(rule, storedType) {
  const { options, origOptions = {} } = rule;
  const array = value => value == null ? [] : Array.isArray(value) ? value : [value];
  // RRule normalizes ordinary monthly dates from DTSTART and puts negative
  // explicit month days in a separate array. Only original options distinguish
  // a custom calendar-date rule from an ordinary monthly/yearly one.
  const monthDays = array(origOptions.bymonthday);
  const days = array(options.byweekday);
  let frequency = String(options.freq);
  if (options.freq === 1 && monthDays.length) frequency = "6";
  if (options.freq === 2 && array(origOptions.byweekday).length) {
    frequency = String(storedType) === "4" && days.length === 5 &&
      [0,1,2,3,4].every(day => days.includes(day)) ? "4" : "5";
  }
  return { frequency, monthDays: frequency === "6" ? monthDays.join(",") : "",
    weekdays: Object.fromEntries(["mon","tue","wed","thu","fri","sat","sun"].map((key,i)=>[key,days.includes(i)])),
    untilDate: displayRecurrenceUntil(options.until) };
}
