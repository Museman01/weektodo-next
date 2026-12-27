const CELL_COUNT = 42;

export const dayAt = (year, month, day = 1) => {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
};
export const plusDay = (date, n) => dayAt(date.getFullYear(), date.getMonth(), date.getDate() + n);
export const keyOf = (date) => date instanceof Date && !isNaN(date)
  ? [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-") : "";
const describe = (date, month) => ({ key: keyOf(date), date, outside: date.getMonth() !== month });

export function jsCalendarGrid(year, month, weekStartsOn) {
  const first = dayAt(year, month);
  const lead = (first.getDay() - weekStartsOn + 7) % 7;
  return Array.from({ length: CELL_COUNT }, (_, index) => describe(plusDay(first, index - lead), month));
}

export function wasmCalendarKernel(exports) {
  if (typeof exports?.calendar_grid !== "function" || !exports.memory) return null;
  return (year, month, weekStartsOn) => {
    if (![year, month, weekStartsOn].every(Number.isSafeInteger) || year < 1901 || year > 2099 || month < 0 || month > 11 || weekStartsOn < 0 || weekStartsOn > 6) return null;
    const start = exports.calendar_grid(year, month, weekStartsOn);
    if (!start) return null;
    const codes = new Int32Array(exports.memory.buffer, start, CELL_COUNT).slice();
    const dates = [];
    for (const code of codes) {
      const y = Math.trunc(code / 10000), m = Math.trunc(code / 100) % 100 - 1, d = code % 100;
      const date = dayAt(y, m, d);
      // Some time zones skipped a civil date; preserve the browser's original behavior.
      if (date.getFullYear() !== y || date.getMonth() !== m || date.getDate() !== d) return null;
      dates.push(describe(date, month));
    }
    return dates;
  };
}

export function calendarGrid(year, month, weekStartsOn, kernel) {
  try {
    // A missing/incompatible engine must not block opening or editing the calendar.
    return kernel?.(year, month, weekStartsOn) ?? jsCalendarGrid(year, month, weekStartsOn);
  } catch {
    return jsCalendarGrid(year, month, weekStartsOn);
  }
}

let loading;
export function loadCalendarKernel(url, fetcher = globalThis.fetch, wasm = globalThis.WebAssembly) {
  if (!wasm || !fetcher || !url) return Promise.resolve(null);
  loading ??= (async () => {
    try {
      const response = await fetcher(url);
      if (!response.ok) return null;
      const { instance } = await wasm.instantiate(await response.arrayBuffer());
      return wasmCalendarKernel(instance.exports);
    } catch {
      return null;
    }
  })();
  return loading;
}
