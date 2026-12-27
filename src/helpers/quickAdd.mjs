const pad = value => String(value).padStart(2, "0");
const chineseDigits = Object.freeze({ 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 });
const numeral = "[0-9]{1,2}|[零〇一二两三四五六七八九十]{1,3}";

function localDate(year, month, day) {
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() + 1 === month && date.getDate() === day ? date : null;
}

export const quickAddDateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const todayAtNoon = now => new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
const moveDays = (now, days) => {
  const date = todayAtNoon(now);
  date.setDate(date.getDate() + days);
  return quickAddDateKey(date);
};

function weekday(now, target, nextWeek) {
  const offset = nextWeek ? 7 - ((now.getDay() + 6) % 7) + ((target + 6) % 7) : (target - now.getDay() + 7) % 7;
  return moveDays(now, offset);
}

function currentOrNextYear(now, month, day) {
  const year = now.getFullYear();
  const current = localDate(year, month, day);
  const next = localDate(year + 1, month, day);
  const date = current && current >= todayAtNoon(now) ? current : next;
  return date ? quickAddDateKey(date) : null;
}

function numberInChinese(value) {
  if (/^\d+$/.test(value)) return Number(value);
  if (value === "十") return 10;
  const digit = ch => chineseDigits[ch];
  if (value.length === 1) return digit(value);
  if (value.includes("十")) {
    const [tens, units] = value.split("十");
    if (tens.length > 1 || units.length > 1) return NaN;
    return (tens ? digit(tens) : 1) * 10 + (units ? digit(units) : 0);
  }
  if (/^[零〇][一二两三四五六七八九]$/.test(value)) return digit(value[1]);
  return NaN;
}

function clock(hour, minute, period) {
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute > 59 || minute < 0 || hour < 0) return null;
  if (period) {
    if (hour > 12 || (hour === 0 && !["凌晨", "早上", "上午"].includes(period))) return null;
    if (period === "中午") {
      if (hour !== 12 && hour > 2) return null;
      if (hour < 12) hour += 12;
    } else {
      const pm = ["下午", "傍晚", "晚上", "pm"].includes(period);
      if (period === "晚上" && hour === 12) return null;
      hour = hour % 12 + (pm ? 12 : 0);
    }
  }
  return hour < 24 ? `${pad(hour)}:${pad(minute)}` : null;
}

const matches = (text, pattern, transform, blocked = []) => [...text.matchAll(pattern)]
  .filter(m => !blocked.some(i => m.index < i.end && i.start < m.index + m[0].length))
  .map(m => ({ start: m.index, end: m.index + m[0].length, value: transform(m) }));
const protectedTokens = /https?:\/\/[^\s]+|["“][^"”\n]+["”]|'[^'\n]+'|「[^」]+」/giu;
const englishDays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const relative = { 今天: 0, 明天: 1, 后天: 2, 大后天: 3, today: 0, tomorrow: 1, "the day after tomorrow": 2, "day after tomorrow": 2 };

function collectDate(text, now, blocked) {
  const numeric = [
    ...matches(text, /(?<![\w\d/])(?:on\s+)?(\d{4})-(\d\d?)-(\d\d?)(?![\d/-])/gi, m => {
      const date = localDate(+m[1], +m[2], +m[3]);
      return date && quickAddDateKey(date);
    }, blocked),
    ...matches(text, /(?<!\d)(?:(\d{4})年)?(\d\d?)月(\d\d?)(?:[日号])(?!\d)/g, m => {
      if (!m[1]) return currentOrNextYear(now, +m[2], +m[3]);
      const date = localDate(+m[1], +m[2], +m[3]);
      return date && quickAddDateKey(date);
    }, blocked),
  ];
  return [
    ...numeric,
    ...matches(text, /(?:大后天|后天|今天|明天)(?!的)/g, m => moveDays(now, relative[m[0]]), [...blocked, ...numeric]),
    ...matches(text, /\b(?:(?:on)\s+)?((?:the\s+)?day\s+after\s+tomorrow|tomorrow|today)\b(?!['’])/gi,
      m => moveDays(now, relative[m[1].toLowerCase().replace(/\s+/g, " ")]), [...blocked, ...numeric]),
    ...matches(text, /(?:(下|本|这)(?:个)?)?(?:周|星期)([一二三四五六日天])(?!的)/g, m => {
      const day = ("日一二三四五六天".indexOf(m[2])) % 7;
      if (m[1] === "本" || m[1] === "这") return moveDays(now, (day + 6) % 7 - (now.getDay() + 6) % 7);
      return weekday(now, day, m[1] === "下");
    }, blocked),
    ...matches(text, /\b(?:on\s+)?(?:(next|this)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b(?!['’])/gi,
      m => {
        const day = englishDays.indexOf(m[2].toLowerCase());
        if (m[1]?.toLowerCase() === "this") return moveDays(now, (day + 6) % 7 - (now.getDay() + 6) % 7);
        return weekday(now, day, m[1]?.toLowerCase() === "next");
      }, blocked),
  ];
}

function collectTime(text, blocked) {
  const chinese = matches(text, new RegExp(String.raw`(?<![0-9一二三四五六七八九十])(?:(凌晨|早上|上午|中午|下午|傍晚|晚上)\s*)?(${numeral})(?:点(半|整|(?:${numeral})分)?|时((?:${numeral})分)?)`, "g"), m => {
    const tail = m[3] || m[4] || "";
    // Avoid partial matches in 3点5 (decimal) and the ordinary "3点建议" / "三点好处".
    const next = m.input.slice(m.index + m[0].length);
    if (/^\d/.test(next) || (!m[1] && !tail && /^(建议|好处|理由|说明|要求|内容|想法|意见|原则)/.test(next))) return null;
    const hour = numberInChinese(m[2]);
    const minute = tail === "半" ? 30 : tail.endsWith("分") ? numberInChinese(tail.slice(0, -1)) : 0;
    return !m[1] && hour >= 1 && hour <= 12 ? null : clock(hour, minute, m[1]);
  }, blocked);
  const ampm = matches(text, /(?<![\w.:])(?:at\s+)?(\d\d?)(?::(\d{2}))?\s*([ap])\.?m\.?(?![\w.])/gi,
    m => clock(+m[1], +(m[2] || 0), m[3].toLowerCase() + "m"), [...blocked, ...chinese]);
  const colon = matches(text, /(?<![\w.:])(?:(凌晨|早上|上午|中午|下午|傍晚|晚上)\s*|at\s+)?(\d\d?):(\d{2})(?![\d:.]|\s*[ap]\.?m\b)/gi,
    m => clock(+m[2], +m[3], m[1]), [...blocked, ...chinese, ...ampm]);
  const names = matches(text, /\b(?:at\s+)?(noon|midnight)\b(?!['’])/gi, m => m[1].toLowerCase() === "noon" ? "12:00" : "00:00", blocked);
  return [...chinese, ...ampm, ...colon, ...names];
}

function preciselyOne(candidates) {
  const valid = candidates.filter(x => x.value);
  if (valid.length !== 1 || candidates.length !== 1) return { token: null, ambiguous: valid.length > 0 };
  return { token: valid[0], ambiguous: false };
}

export function stripQuickAddTokens(raw, tokens) {
  if (!tokens.length) return raw.trim();
  let text = raw;
  for (const token of [...tokens].sort((a, b) => b.start - a.start)) {
    const before = text.slice(0, token.start);
    const after = text.slice(token.end);
    const join = (/\s$/u.test(before) || /^\s/u.test(after)) ? " " : "";
    text = before.trimEnd() + join + after.trimStart();
  }
  return text.trim().replace(/^[,，;；、]+\s*|\s*[,，;；、]+$/gu, "");
}

export function parseQuickAdd(raw, now = new Date()) {
  const input = String(raw || "");
  const blocked = matches(input, protectedTokens, () => true);
  const dates = collectDate(input, now, blocked);
  const date = preciselyOne(dates);
  const time = preciselyOne(collectTime(input, [...blocked, ...dates]));
  const tokens = [date.token, time.token].filter(Boolean);
  const title = stripQuickAddTokens(input, tokens);
  return {
    title,
    date: date.token?.value || null,
    time: time.token?.value || null,
    dateToken: date.token,
    timeToken: time.token,
    ambiguousDate: date.ambiguous,
    ambiguousTime: time.ambiguous,
  };
}
