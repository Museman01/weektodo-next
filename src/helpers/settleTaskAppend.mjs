import { pendingTaskMutation, waitForTaskMutations } from "./taskMutationQueue.mjs";
import { resolveStoredTaskIndex } from "./storedTaskIdentity.mjs";

// The append result may be older than an optimistic edit submitted while
// its transaction was waiting. Let those edits settle, then reconcile the
// latest records before publishing or opening the exact captured task.
export async function settleTaskAppend(store, id, saved, beforeAppend, readCurrent) {
  const currentSignature = () => JSON.stringify(store.getters.todoLists[id]);
  if (!pendingTaskMutation(store, id) && currentSignature() === beforeAppend) return saved;
  const sourceSignature = JSON.stringify(saved.list);
  const row = saved.list[saved.index];
  for (;;) {
    await waitForTaskMutations(store, [id]);
    const beforeRead = currentSignature();
    const fresh = await readCurrent();
    // A new local mutation during the read must not be replaced by an
    // older snapshot. Wait again, including any newly queued row writes.
    if (pendingTaskMutation(store, id) || currentSignature() !== beforeRead) continue;
    if (!Array.isArray(fresh)) throw new Error("Task list no longer exists");
    return { list: fresh, index: resolveStoredTaskIndex(fresh, row, saved.index, sourceSignature) };
  }
}
