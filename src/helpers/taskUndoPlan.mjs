const copy = (task) => JSON.parse(JSON.stringify(task));
const identity = (task) => JSON.stringify(task);

export function taskPosition(list, index, previousChecked) {
  const task = list?.[index];
  if (!task) return null;
  const before = copy(task);
  if (previousChecked !== undefined) before.checked = previousChecked;
  return { task, before, index, previous: list[index - 1], next: list[index + 1] };
}

export function recordTaskChange(kind, position, source, target = source, task = position?.task) {
  if (!position || (kind !== "deleted" && !task)) return null;
  return { kind, position, source, target, task, signature: identity(task),
    checked: task?.checked, recurrence: task?.repeatingEvent };
}

function indexOfTask(list, record) {
  const direct = list.indexOf(record.task);
  if (direct >= 0) return direct;
  const matches = list.map((task, i) => identity(task) === record.signature ? i : -1).filter((i) => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}

function restorePosition(list, position) {
  const next = position.next == null ? -1 : list.indexOf(position.next);
  const previous = position.previous == null ? -1 : list.indexOf(position.previous);
  return next >= 0 ? next : previous >= 0 ? previous + 1 : Math.min(position.index, list.length);
}

// Undo only the affected row. Keep unrelated tasks and edits made after the action.
export function planTaskUndo(record, lists) {
  const original = lists[record.source];
  const destination = lists[record.target];
  if (!Array.isArray(original) || !Array.isArray(destination)) return null;
  const restoredList = [...original];
  const position = record.position;
  let restored;
  const changes = {};
  if (record.kind === "deleted") {
    if (original.includes(position.task)) return null;
    restored = copy(position.before);
  } else {
    const index = indexOfTask(destination, record);
    if (index < 0) return null;
    const current = destination[index];
    if (record.kind === "checked" && current.checked !== record.checked) return null;
    if (record.kind === "moved" && current.repeatingEvent !== record.recurrence) return null;
    restored = { ...current };
    if (record.kind === "checked") restored.checked = position.before.checked;
    if (record.kind === "moved") {
      restored.listId = record.source;
      restored.repeatingEvent = position.before.repeatingEvent;
    }
    if (record.target === record.source) restoredList.splice(index, 1);
    else changes[record.target] = destination.filter((_, i) => i !== index);
  }
  const index = restorePosition(restoredList, position);
  restoredList.splice(index, 0, restored);
  changes[record.source] = restoredList;
  return { changes, listId: record.source, index };
}

// Capture only the evidence needed to identify the affected row in a fresh
// persisted snapshot. A direct in-memory identity is not portable to IDB.
export function taskUndoProof(record, lists) {
  if (!planTaskUndo(record, lists)) return null;
  const original = lists[record.source], destination = lists[record.target];
  const matching = (list, signature) => list.flatMap((row,i) => identity(row) === signature ? [i] : []);
  const anchor = row => {
    if (row == null) return null;
    const signature = identity(row);
    const direct = original.indexOf(row);
    const candidates = matching(original, signature);
    const index = direct >= 0 ? direct : candidates.length === 1 ? candidates[0] : -1;
    return { signature, index, count: candidates.length };
  };
  const proof = {
    sourceSignature: identity(original),
    previous: anchor(record.position.previous), next: anchor(record.position.next),
  };
  if (record.kind === "deleted") {
    // If another tab has restored an identical row since this view's
    // snapshot, do not insert another copy of a potentially restored task.
    proof.deletedMatches = matching(original, identity(record.position.before)).length;
    return proof;
  }
  const index = indexOfTask(destination, record);
  if (index < 0) return null;
  const signature = identity(destination[index]);
  return { ...proof, targetSignature: identity(destination), row: { signature, index, count: matching(destination, signature).length } };
}

// Apply the same undo plan to latest storage records only after mapping the
// selected row and anchors. Ambiguous or changed targets must fail closed.
export function planPersistedTaskUndo(record, lists, proof) {
  const original = lists[record.source], destination = lists[record.target];
  if (!proof || !Array.isArray(original) || !Array.isArray(destination)) return null;
  const matching = (list, signature) => list.flatMap((row,i) => identity(row) === signature ? [i] : []);
  const resolve = (list, hint, signature) => {
    if (!hint) return undefined;
    const candidates = matching(list,hint.signature);
    if (hint.count <= 1 && candidates.length === 1) return list[candidates[0]];
    if (hint.index >= 0 && identity(list) === signature && candidates.includes(hint.index)) return list[hint.index];
    return undefined;
  };
  const position = {
    ...record.position, task: undefined,
    previous: resolve(original, proof.previous, proof.sourceSignature),
    next: resolve(original, proof.next, proof.sourceSignature),
  };
  if (record.kind === "deleted") {
    const count = matching(original, identity(position.before)).length;
    if (count > proof.deletedMatches) return null;
    return planTaskUndo({ ...record, position }, lists);
  }
  const row = resolve(destination, proof.row, proof.targetSignature);
  if (!row) return null;
  return planTaskUndo({ ...record, position, task: row, signature: proof.row.signature }, lists);
}

// A database read returns cloned objects. Retain uniquely matching,
// unchanged UI objects so an undo does not animate every unrelated row
// out and back in, move focus, or briefly show duplicate text.
export function reuseUnchangedTaskRows(previous, fresh) {
  if (!Array.isArray(previous) || !Array.isArray(fresh)) return fresh;
  const before = new Map(), counts = new Map();
  for (const row of previous) {
    const key = identity(row), matches = before.get(key) || [];
    matches.push(row); before.set(key, matches);
  }
  for (const row of fresh) {
    const key = identity(row);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return fresh.map(row => {
    const key = identity(row), matches = before.get(key);
    return matches?.length === 1 && counts.get(key) === 1 ? matches[0] : row;
  });
}

// An append response identifies the newly inserted row exactly, even if it
// has the same contents as an existing task. Reuse only pre-existing rows,
// keeping focus, active editors and transition-group keys stable.
export function reuseRowsAfterAppend(previous, saved) {
  const { list, index } = saved;
  if (!Array.isArray(previous) || !Array.isArray(list) ||
      !Number.isInteger(index) || index < 0 || index >= list.length) return list;
  const existing = list.filter((_, i) => i !== index);
  // Identical pre-existing duplicates are only safe by position when the
  // complete pre-append snapshot is unchanged.
  const merged = identity(previous) === identity(existing)
    ? [...previous] : reuseUnchangedTaskRows(previous, existing);
  merged.splice(index, 0, list[index]);
  return merged;
}
