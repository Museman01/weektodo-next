export const MAX_LIST_NAME_LENGTH = 120;

export function normalizedListName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length > 0 && name.length <= MAX_LIST_NAME_LENGTH ? name : null;
}

// Identify a list by its stable ID rather than its mutable display position.
// Return a new descriptor array; no task rows or existing descriptors mutate.
export function planCustomListRename(lists, id, draft) {
  const index = lists.findIndex(list => list.listId === id);
  if (index < 0) return null;
  const name = normalizedListName(draft);
  if (!name) return null;
  if (lists[index].listName === name) return { index, name, changed: false, lists };
  const renamed = [...lists];
  renamed[index] = { ...renamed[index], listName: name };
  return { index, name, changed: true, lists: renamed };
}

// A timestamp is only a candidate, never a unique identifier. Keep existing
// IDs unchanged and include cached task-store keys, even if a descriptor is absent.
export function availableCustomListId(seed, lists, tasks = {}) {
  const occupied = new Set([...lists.map(list => list.listId), ...Object.keys(tasks)]);
  let candidate = seed, sequence = 0;
  while (occupied.has(candidate)) candidate = seed + "-" + (++sequence);
  return candidate;
}
