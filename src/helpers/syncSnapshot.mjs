import { parseBackup } from "./backupData.mjs";

export const snapshotLimit = 5 * 1024 * 1024;

export function taskSnapshot(backup) {
  return {
    format: 1,
    lists: JSON.parse(backup.customTodoListIds || "[]"),
    tasks: Object.fromEntries(Object.entries(backup.todoLists).filter(([, tasks]) => tasks.length)),
    rules: backup.repeating_events,
    occurrences: Object.fromEntries(Object.entries(backup.repeating_events_by_date).filter(([, rules]) => Object.keys(rules).length)),
  };
}

export function decodeSnapshot(input, config = {}, validateRule) {
  if (!input || input.format !== 1 || !Array.isArray(input.lists) || !input.tasks ||
      !input.rules || !input.occurrences || ![input.tasks, input.rules, input.occurrences].every((x) =>
        typeof x === "object" && !Array.isArray(x) && !Object.keys(x).some((k) =>
          ["__proto__", "constructor", "prototype"].includes(k)))) throw new Error("Invalid sync snapshot");
  const out = parseBackup(JSON.stringify({
    config: JSON.stringify(config),
    customTodoListIds: JSON.stringify(input.lists),
    todoLists: input.tasks,
    repeating_events: input.rules,
    repeating_events_by_date: input.occurrences,
  }), validateRule);
  if (out.lists.some((list) => ["__proto__", "constructor", "prototype"].includes(list.listId))) {
    throw new Error("Invalid list identifier");
  }
  return out;
}

export function canonicalSnapshot(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalSnapshot).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + canonicalSnapshot(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

export function syncDecision({ localDigest, remoteDigest, remoteEtag, baseline }) {
  if (!remoteEtag) return baseline ? "review" : "initialize";
  if (localDigest === remoteDigest) return "current";
  if (!baseline) return "review";
  const localChanged = localDigest !== baseline.digest;
  const remoteChanged = remoteDigest !== baseline.digest;
  // A strong ETag must not identify different contents. Treat a broken
  // server validator as a conflict rather than trusting its conditional PUT.
  if (remoteChanged && remoteEtag === baseline.etag) return "review";
  if (localChanged && remoteChanged) return "review";
  if (localChanged) return "upload";
  if (remoteChanged) return "download";
  return "review";
}
