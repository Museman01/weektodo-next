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
