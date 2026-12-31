const copy = (task) => JSON.parse(JSON.stringify(task));
const identity = (task) => JSON.stringify(task);

// A proof is built synchronously against one snapshot. Index exact JSON
// signatures once, scoped to that proof, rather than serializing every row
// again for each anchor. Do not cache across mutations or transactions.
function snapshotSignatures() {
  const rows = new WeakMap(), lists = new WeakMap(), wholeLists = new WeakMap();
  const signature = row => {
    if (row === null || typeof row !== "object") return identity(row);
    if (!rows.has(row)) rows.set(row, identity(row));
    return rows.get(row);
  };
  const matching = (list, target) => {
    if (!lists.has(list)) {
      const index = new Map();
      list.forEach((row, i) => {
        const key = signature(row), matches = index.get(key) || [];
        matches.push(i); index.set(key, matches);
      });
      lists.set(list, index);
    }
    return lists.get(list).get(target) || [];
  };
  const whole = list => {
    if (!wholeLists.has(list)) wholeLists.set(list, identity(list));
    return wholeLists.get(list);
  };
  return { signature, matching, whole };
}

export function taskPosition(list, index, previousChecked) {
  const task = list?.[index];
  if (!task) return null;
  const before = copy(task);
  if (previousChecked !== undefined) before.checked = previousChecked;
  return { task, before, index, previous: list[index - 1], next: list[index + 1] };
}

export function recordTaskChange(kind, position, source, target = source, task = position?.task, options = {}) {
  if (!position || (kind !== "deleted" && !task)) return null;
  return { kind, position, source, target, task, signature: identity(task),
    checked: task?.checked, recurrence: task?.repeatingEvent,
    childCompletionSignature: options.childCompletion && Array.isArray(task?.subTaskList)
      ? (options.childCompletionSignature ?? identity(task.subTaskList)) : undefined,
    childChange: options.childCompletion && typeof options.childCompletion === "object" ? { ...options.childCompletion } : null };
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
    if ((record.kind === "checked" || record.kind === "subtask-checked") && current.checked !== record.checked) return null;
    if (record.kind === "subtask-checked") {
      // A standalone child completion never reorders or changes its parent.
      if (record.source !== record.target || record.childCompletionSignature === undefined ||
          identity(current.subTaskList) !== record.childCompletionSignature ||
          !Array.isArray(position.before.subTaskList)) return null;
      restoredList[index] = { ...current, subTaskList: copy(position.before.subTaskList) };
      return { changes: { [record.source]: restoredList }, listId: record.source, index };
    }
    if (record.kind === "moved" && current.repeatingEvent !== record.recurrence) return null;
    restored = { ...current };
    if (record.kind === "checked") {
      restored.checked = position.before.checked;
      // Completing the final child changes both parent and child state.
      // Undo the original child state/order only if no subsequent child
      // edit changed that exact list; keep unrelated parent fields intact.
      if (record.childCompletionSignature !== undefined) {
        if (identity(current.subTaskList) !== record.childCompletionSignature ||
            !Array.isArray(position.before.subTaskList)) return null;
        restored.subTaskList = copy(position.before.subTaskList);
      }
    }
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
  const { signature: rowSignature, matching, whole } = snapshotSignatures();
  const anchor = row => {
    if (row == null) return null;
    const signature = rowSignature(row);
    const direct = original.indexOf(row);
    const candidates = matching(original, signature);
    const index = direct >= 0 ? direct : candidates.length === 1 ? candidates[0] : -1;
    return { signature, index, count: candidates.length };
  };
  const proof = {
    sourceSignature: whole(original),
    previous: anchor(record.position.previous), next: anchor(record.position.next),
  };
  if (record.kind === "deleted") {
    // If another tab has restored an identical row since this view's
    // snapshot, do not insert another copy of a potentially restored task.
    proof.deletedMatches = matching(original, rowSignature(record.position.before)).length;
    return proof;
  }
  const index = indexOfTask(destination, record);
  if (index < 0) return null;
  const signature = rowSignature(destination[index]);
  return { ...proof, targetSignature: whole(destination), row: { signature, index, count: matching(destination, signature).length } };
}

// Apply the same undo plan to latest storage records only after mapping the
// selected row and anchors. Ambiguous or changed targets must fail closed.
export function planPersistedTaskUndo(record, lists, proof, editor = null) {
  const original = lists[record.source], destination = lists[record.target];
  if (!proof || !Array.isArray(original) || !Array.isArray(destination)) return null;
  const { signature: rowSignature, matching, whole } = snapshotSignatures();
  const resolve = (list, hint, signature) => {
    if (!hint) return undefined;
    const candidates = matching(list,hint.signature);
    if (hint.count <= 1 && candidates.length === 1) return list[candidates[0]];
    if (hint.index >= 0 && whole(list) === signature && candidates.includes(hint.index)) return list[hint.index];
    return undefined;
  };
  const position = {
    ...record.position, task: undefined,
    previous: resolve(original, proof.previous, proof.sourceSignature),
    next: resolve(original, proof.next, proof.sourceSignature),
  };
  let editorRow;
  if (editor) {
    let previous;
    try { previous = JSON.parse(editor.sourceSignature); } catch { return null; }
    if (!Array.isArray(previous) || !Number.isInteger(editor.index) ||
        rowSignature(previous[editor.index]) !== editor.signature) return null;
    const count = matching(previous, editor.signature).length;
    editorRow = resolve(destination, { signature: editor.signature, index: editor.index, count }, editor.sourceSignature);
    if (!editorRow) return null;
  }
  if (record.kind === "deleted") {
    const count = matching(original, rowSignature(position.before)).length;
    if (count > proof.deletedMatches) return null;
    const plan = planTaskUndo({ ...record, position }, lists);
    // Restoring an identical deleted task makes the previously unique
    // survivor ambiguous. Save its pending draft on the exact survivor,
    // not the newly restored twin, and return that proven position.
    if (plan && editorRow && matching(plan.changes[record.source], editor.signature).length !== 1) {
      const index = plan.changes[record.source].indexOf(editorRow);
      if (index < 0) return null;
      plan.changes[record.source][index] = { ...editorRow, ...editor.patch };
      plan.editorResult = { listId: record.source, index };
    }
    return plan;
  }
  const row = resolve(destination, proof.row, proof.targetSignature);
  if (!row) return null;
  if (editorRow) {
    // A different, unique row can keep its active editor. A duplicate that
    // cannot be safely rebound must not lose its draft as a side effect.
    if (editorRow !== row && matching(destination, editor.signature).length !== 1) return null;
    if (editorRow === row && (record.childChange || record.childCompletionSignature !== undefined)) return null;
  }
  const plan = planTaskUndo({ ...record, position, task: row, signature: proof.row.signature }, lists);
  if (plan && editorRow === row) {
    const restored = plan.changes[plan.listId][plan.index];
    plan.changes[plan.listId][plan.index] = { ...restored, ...editor.patch };
  }
  return plan;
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
  const freshSignatures = fresh.map(row => identity(row));
  for (const key of freshSignatures) counts.set(key, (counts.get(key) || 0) + 1);
  return fresh.map((row, index) => {
    const key = freshSignatures[index], matches = before.get(key);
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

// A successful child undo can keep the parent's actual editor and the exact
// child nodes, even for duplicate titles. Reuse only when the live row still
// matches the transaction proof and the mapped result equals persisted data.
export function reuseChildCompletionRow(record, live, restored, proof) {
  const change = record.childChange;
  if (!change || !live || !restored || identity(live) !== proof?.row?.signature ||
      !Array.isArray(live.subTaskList) || !Array.isArray(restored.subTaskList)) return restored;
  const children = [...live.subTaskList], index = change.index;
  if (!Number.isInteger(index) || index < 0 || index >= children.length) return restored;
  if (change.checked && change.moveToBottom) children.splice(index, 0, children.pop());
  const previous = restored.subTaskList[index];
  if (!previous) return restored;
  const mapped = children.map((child,i)=>i === index ? { ...child, checked: previous.checked } : child);
  if (identity({ ...live, checked: restored.checked, subTaskList: mapped }) !== identity(restored)) return restored;
  children[index].checked = previous.checked;
  live.subTaskList.splice(0, live.subTaskList.length, ...children);
  live.checked = restored.checked;
  return live;
}
