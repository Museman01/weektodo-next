// Existing task objects have no stable per-task ID. A replaced list may be a
// clone produced by a background insert. Rebind only when the exact record is
// unique in both lists; missing or ambiguous records must never be rewritten.
export function findLiveTaskIndex(liveList, priorList, task) {
  if (!Array.isArray(liveList) || !task) return -1;
  const direct = liveList.indexOf(task);
  if (direct >= 0) return direct;
  if (!Array.isArray(priorList) || !priorList.includes(task)) return -1;
  const signature = JSON.stringify(task);
  if (priorList.filter(row => JSON.stringify(row) === signature).length !== 1) return -1;
  const matches = liveList.map((row, i) => JSON.stringify(row) === signature ? i : -1).filter(i => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}
