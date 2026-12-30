import { dayAt } from "./calendarGrid.mjs";

const styles = {
  long: { weekday: "long", month: "long", day: "numeric" },
  short: { weekday: "short" },
  date: { year: "numeric", month: "short", day: "numeric" },
};

// Day labels depend on the selected locale and civil date, never task data.
// A planner-local bounded cache keeps task changes from reformatting the
// week strip, without retaining arbitrary dates indefinitely as users browse.
export function createMobileDateLabeler(locale) {
  const formatters = new Map();
  const days = new Map();
  return (id, style = "long") => {
    let entry = days.get(id);
    if (!entry) {
      const date = dayAt(Number(id.slice(0, 4)), Number(id.slice(4, 6)) - 1, Number(id.slice(6, 8)));
      entry = { date, labels: new Map() };
      if (days.size >= 64) days.delete(days.keys().next().value);
    } else days.delete(id);
    days.set(id, entry);
    if (!entry.labels.has(style)) {
      if (!formatters.has(style)) formatters.set(style, new Intl.DateTimeFormat(locale, styles[style]));
      entry.labels.set(style, formatters.get(style).format(entry.date));
    }
    return entry.labels.get(style);
  };
}
