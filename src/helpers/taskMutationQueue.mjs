// The task editor, completion and Undo all refer to the same visible row
// snapshots. Keep this tab's writes ordered for each list.
const queues = new WeakMap();

export function pendingTaskMutation(store, id) {
  return queues.get(store)?.get(id);
}

export function enqueueTaskMutation(store, id, work) {
  if (!queues.has(store)) queues.set(store, new Map());
  const queue = queues.get(store);
  const pending = (queue.get(id) || Promise.resolve()).catch(() => {}).then(work);
  queue.set(id, pending);
  const clear = () => { if (queue.get(id) === pending) queue.delete(id); };
  pending.then(clear, clear);
  return pending;
}

// A receipt can be selected while multiple optimistic row edits are queued.
// Wait for the current tail, including any write queued while waiting.
export async function waitForTaskMutations(store, ids) {
  for (;;) {
    const pending = [...new Set(ids)].map(id => pendingTaskMutation(store, id)).filter(Boolean);
    if (!pending.length) return;
    await Promise.all(pending);
  }
}
