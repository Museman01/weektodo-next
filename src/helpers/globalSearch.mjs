import { resolveStoredTaskIndex } from "./storedTaskIdentity.mjs";

const fold = value => String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const dateKey = /^\d{8}$/;
export const SEARCH_PAGE_SIZE = 60;

export function isSearchDay(value) {
  if (!dateKey.test(value)) return false;
  const iso = value.slice(0, 4) + "-" + value.slice(4, 6) + "-" + value.slice(6);
  const day = new Date(iso + "T12:00:00Z");
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === iso;
}

// The caller opens the database with the active workspace's profile-aware repository.
export function readStoredTaskLists(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readonly");
    const rows = [];
    const request = tx.objectStore("todo_lists").openCursor();
    tx.onabort = () => reject(tx.error || new Error("Could not search tasks"));
    tx.onerror = () => reject(tx.error || request.error);
    tx.oncomplete = () => resolve(rows);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (typeof cursor.key === "string" && Array.isArray(cursor.value)) rows.push([cursor.key, cursor.value]);
      cursor.continue();
    };
  });
}

// Refresh a chosen result without creating a missing list. The caller
// rechecks the custom descriptor before navigating to a stored row.
export function readStoredTaskList(db, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readonly");
    const request = tx.objectStore("todo_lists").get(id);
    tx.onabort = () => reject(tx.error || new Error("Could not read task list"));
    tx.onerror = () => reject(tx.error || request.error);
    tx.oncomplete = () => resolve(Array.isArray(request.result) ? request.result : null);
  });
}

function taskSignature(task) {
  return JSON.stringify([task?.text, task?.desc, task?.time, !!task?.checked, task?.repeatingEvent,
    task?.color, task?.alarm, task?.priority, task?.tags, task?.subTaskList?.map(s => [s?.text, s?.checked])]);
}

export function findSearchTaskIndex(tasks, result) {
  if (!Array.isArray(tasks) || result.kind !== "task") return -1;
  if (result.captureSnapshot !== undefined)
    return resolveStoredTaskIndex(tasks, result.captureRow, result.captureIndex, result.captureSnapshot);
  const current = tasks.map(taskSignature);
  const previous = result.listSignatures;
  // An unchanged ordered snapshot identifies even an identical duplicate
  // by position. Once that snapshot changes, only a row that was and is
  // unique can be safely identified by its value.
  if (Array.isArray(previous) && previous.length === current.length &&
      previous.every((signature, i) => signature === current[i]) &&
      current[result.index] === result.signature) return result.index;
  const same = [];
  current.forEach((signature, i) => { if (signature === result.signature) same.push(i); });
  const wasUnique = !Array.isArray(previous) || previous.filter(signature => signature === result.signature).length === 1;
  return wasUnique && same.length === 1 ? same[0] : -1;
}

function* searchIndexRecords(stored, customLists) {
  const names = new Map(customLists
    .filter(item => typeof item?.listId === "string" && typeof item?.listName === "string")
    .map(item => [item.listId, item.listName]));
  for (const [id, name] of names) {
    if (name.trim()) yield { kind: "list", id, title: name, foldedTitle: fold(name), foldedContext: "", foldedNote: "" };
  }
  for (const [id, tasks] of stored) {
    const dated = isSearchDay(id);
    if (!dated && !names.has(id)) continue; // Not a live list in this workspace.
    const context = dated ? id.slice(0, 4) + "-" + id.slice(4, 6) + "-" + id.slice(6) : names.get(id);
    const foldedContext = fold(context + (dated ? " " + id : ""));
    // One ordered proof shared by every result in this list. Fill it during
    // the existing incremental pass, not by reserializing for each result.
    // Partial indexes are never published.
    const listSignatures = [];
    for (let index=0;index<tasks.length;index++) {
      const task = tasks[index], signature = taskSignature(task);
      listSignatures.push(signature);
      if (typeof task?.text !== "string" || !task.text.trim()) { yield null; continue; }
      const note = typeof task.desc === "string" ? task.desc : "";
      const subtasks = (Array.isArray(task.subTaskList) ? task.subTaskList : [])
        .filter(subtask => typeof subtask?.text === "string" && subtask.text.trim())
        .map(subtask => ({ text: subtask.text, folded: fold(subtask.text), checked: !!subtask.checked }));
      yield {
        kind: "task", id, index, signature, listSignatures,
        title: task.text, note, subtasks, context, dated, checked: !!task.checked, time: task.time || "",
        foldedTitle: fold(task.text), foldedNote: fold(note), foldedContext,
      };
    }
  }
}

export function makeSearchIndex(stored, customLists) {
  const records = [];
  for (const row of searchIndexRecords(stored, customLists)) if (row) records.push(row);
  return records;
}

// Alternate task sources to avoid nested timer clamping, while giving
// timers and user interaction regular opportunities to run. The first
// yield is always a timer so closing the search can stop the first slice.
function searchSliceScheduler() {
  let slice = 0;
  return () => new Promise(resolve => {
    if (++slice % 2 === 1 || typeof MessageChannel !== "function") {
      setTimeout(resolve, 0);
      return;
    }
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

// Yield between bounded chunks of a large snapshot so the open search field
// stays responsive. Never expose a partial result or accept a superseded
// generation; the same iterator produces the exact synchronous index.
export async function makeSearchIndexIncremental(stored, customLists, {
  cancelled = () => false,
  yieldControl = searchSliceScheduler(),
  now = () => performance.now(),
  budgetMs = 8, maxRows = 256,
} = {}) {
  const records = [];
  if (cancelled()) return null;
  let began = now(), count = 0;
  for (const row of searchIndexRecords(stored, customLists)) {
    if (row) records.push(row);
    count++;
    if (count >= maxRows || now() - began >= budgetMs) {
      await yieldControl();
      if (cancelled()) return null;
      began = now(); count = 0;
    }
  }
  return cancelled() ? null : records;
}

function snippet(note, terms) {
  const compact = note.trim().replace(/\s+/gu, " ");
  const folded = fold(compact);
  const positions = terms.map(term => folded.indexOf(term)).filter(position => position >= 0);
  const start = Math.max(0, positions.length ? Math.min(...positions) - 52 : 0);
  const end = start + 180;
  return (start ? "…" : "") + compact.slice(start, end) + (end < compact.length ? "…" : "");
}
const normalizeQuery = text => fold(text).trim().replace(/\s+/gu, " ");
export function rankWorkspace(index, text, filter = "all", scopeId = null, matchedRecords = null) {
  const query = normalizeQuery(text);
  const counts = { all: 0, pending: 0, completed: 0, lists: 0 };
  if (!query) return { rows: [], total: 0, counts, query, terms: [] };
  if (!Object.hasOwn(counts, filter)) filter = "all";
  const terms = query.split(" ");
  let total = 0;
  const ranked = Array.from({ length: 24 }, () => []);
  for (const row of index) {
    // A visible day/list scope includes task records only. Count and rank
    // within the scope before pagination, without changing the stored index.
    if (scopeId && (row.kind !== "task" || row.id !== scopeId)) continue;
    const { foldedTitle: title, foldedContext: context, foldedNote: note, subtasks = [] } = row;
    if (!terms.every(term => title.includes(term) || context.includes(term) || note.includes(term) || subtasks.some(subtask => subtask.folded.includes(term)))) continue;
    const kind = row.kind === "list" ? "lists" : row.checked ? "completed" : "pending";
    if (matchedRecords) matchedRecords.push(row);
    counts.all++;
    counts[kind]++;
    const rank = title === query ? 0 : title.startsWith(query) ? 1
      : terms.every(term => title.includes(term)) ? 2 : note.includes(query) ? 3 : subtasks.some(subtask => terms.every(term => subtask.folded.includes(term))) ? 4 : 5;
    total++;
    const bucket = ranked[rank * 4 + Number(!!row.checked) * 2 + Number(row.kind !== "list")];
    bucket.push(row);
  }
  return filterWorkspaceRanked({ total, counts, rows: ranked.flat(), query, terms }, filter);
}

// Keep only the last query's matches, in original index order rather than
// ranked order: narrowing can safely reuse them if every previous term is
// contained in at least one new term. Re-ranking must preserve original tie
// order. Broader/replaced queries and new snapshots/scopes scan from scratch.
export function createWorkspaceRanker() {
  let previous = null;
  return {
    rank(index, text, scopeId = null) {
      const query = normalizeQuery(text);
      if (!query) {
        previous = null;
        return rankWorkspace(index, "", "all", scopeId);
      }
      const terms = query.split(" ");
      const sameScope = previous?.index === index && previous.scopeId === scopeId;
      if (sameScope && previous.query === query) return previous.ranked;
      const narrowed = sameScope && previous.terms.every(old => terms.some(term => term.includes(old)));
      const matchedRecords = [];
      const ranked = rankWorkspace(narrowed ? previous.matches : index, query, "all", scopeId, matchedRecords);
      previous = { index, scopeId, query, terms, matches: matchedRecords, ranked };
      return ranked;
    },
    clear() { previous = null; },
  };
}

// Changing only the completion/list filter should not search every archived
// record again. Each filtered result is a stable subset of the full ranking.
export function filterWorkspaceRanked(ranked, filter = "all") {
  if (filter === "all" || !Object.hasOwn(ranked.counts, filter)) return ranked;
  const rows = ranked.rows.filter(row => (
    row.kind === "list" ? "lists" : row.checked ? "completed" : "pending"
  ) === filter);
  return { ...ranked, rows, total: rows.length };
}

// Rank once for a query/filter; construct snippets only for the visible page.
export function workspaceSearchPage(ranked, page = 0, limit = SEARCH_PAGE_SIZE) {
  const { total, counts, rows, query, terms } = ranked;
  const size = Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : SEARCH_PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.max(0, Math.min(pages - 1, Number.isFinite(page) ? Math.floor(page) : 0));
  const offset = current * size;
  return { total, counts, page: current, pages, offset, results: rows.slice(offset, offset + size).map(row =>
    {
      // Show the strongest matching child without creating duplicate parent results.
      const matching = (row.subtasks || []).map(subtask => ({
        subtask, score: terms.filter(term => subtask.folded.includes(term)).length + (subtask.folded.includes(query) ? terms.length : 0),
      })).filter(match => match.score).sort((a, b) => b.score - a.score)[0]?.subtask;
      return { ...row,
        teaser: row.note && terms.some(term => row.foldedNote.includes(term)) ? snippet(row.note, terms) : "",
        subtaskTeaser: matching ? snippet(matching.text, terms) : "",
        subtaskChecked: matching?.checked ?? false,
      };
    }) };
}

// Format each distinct date once per result page. Keeping the labels outside
// the render loop also avoids reformatting every row on keyboard navigation.
export function searchContextLabels(results, formatDate, labels) {
  const dates = new Map();
  return results.map(result => {
    if (result.kind === "list") return labels.list;
    let context = result.context;
    if (result.dated) {
      if (!dates.has(context)) dates.set(context, formatDate(new Date(context + "T12:00:00")));
      context = dates.get(context);
    }
    return [context, result.time, result.checked ? labels.completed : labels.pending].filter(Boolean).join(" · ");
  });
}

// Backwards-compatible first-page helper for direct callers.
export function searchWorkspace(index, text, limit = SEARCH_PAGE_SIZE, filter = "all") {
  return workspaceSearchPage(rankWorkspace(index, text, filter), 0, limit);
}

export function plannerShortcut(event) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey === event.metaKey) return null;
  if (event.target?.closest?.("input, textarea, select, [role='textbox'], [contenteditable]:not([contenteditable='false'])")) return null;
  if (event.key.toLowerCase() === "k" && !event.shiftKey) return "search";
  if (event.key === "Enter" && event.shiftKey) return "quickAdd";
  return null;
}


// Map search snapshots to a phone page without relying on desktop rails or DOM ids.
export function mobileSearchTarget(result, today, lists) {
  if (!result || !["list", "task"].includes(result.kind)) return null;
  if (isSearchDay(result.id)) return { view: result.id === today ? "today" : "week", id: result.id };
  if (lists.some(list => list.listId === result.id)) return { view: "lists", id: result.id };
  return null;
}
