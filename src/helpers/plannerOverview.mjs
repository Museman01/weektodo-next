import { listProgress } from "./listProgress.mjs";

export function plannerDateRange(dateKey, count, includeYesterday, locale = "en") {
  if (!/^\d{8}$/.test(dateKey || "")) return "";
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(4, 6));
  const day = Number(dateKey.slice(6, 8));
  const start = new Date(0);
  start.setFullYear(year, month - 1, day);
  start.setHours(12, 0, 0, 0);
  if (start.getFullYear() !== year || start.getMonth() !== month - 1 || start.getDate() !== day) return "";
  if (includeYesterday) start.setDate(start.getDate() - 1);
  const end = new Date(start);
  end.setDate(end.getDate() + Math.max(0, Math.floor(Number(count) || 1) - 1));
  const format = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" });
  return format.formatRange ? format.formatRange(start, end) : start.getTime() === end.getTime()
    ? format.format(start) : [format.format(start), format.format(end)].join(" – ");
}

export function compactListsPanel(showCalendar, showLists, listCount) {
  return Boolean(showCalendar && showLists && listCount === 0);
}

// Read only the seven dates shown, without generating recurring instances or
// adding phantom empty days to the task database.
export function readWeekSummaries(db, days) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["todo_lists", "repeating_events_by_date"], "readonly");
    const summaries = Object.fromEntries(days.map(day => [day, { tasks: [], occurrences: {} }]));
    tx.onabort = () => reject(tx.error || new Error("Week summary read aborted"));
    tx.oncomplete = () => resolve(summaries);
    for (const day of days) {
      const tasks = tx.objectStore("todo_lists").get(day);
      tasks.onsuccess = () => { summaries[day].tasks = Array.isArray(tasks.result) ? tasks.result : []; };
      const occurrences = tx.objectStore("repeating_events_by_date").get(day);
      occurrences.onsuccess = () => { summaries[day].occurrences = occurrences.result || {}; };
    }
  });
}

// Count stored tasks together with recurring instances not yet materialized.
export function dayWorkload(tasks = [], recurringIds = [], occurrences = {}, knownRules = {}) {
  const progress = listProgress(tasks);
  const materialized = new Set(tasks.map(task => String(task.repeatingEvent || "")));
  const ungenerated = [...new Set(recurringIds.map(String))].filter(id =>
    Object.prototype.hasOwnProperty.call(knownRules, id) && !occurrences[id] && !materialized.has(id)).length;
  return { completed: progress.completed, total: progress.total + ungenerated, pending: progress.total - progress.completed + ungenerated };
}
