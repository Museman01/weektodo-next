// Resolve a displayed row against current storage. A full unchanged list
// proves a duplicate's position; once the list changes only an originally
// unique row that is still unique can safely be targeted.
export function resolveStoredTaskIndex(list, row, index, sourceSignature) {
  if (!Array.isArray(list) || !row) return -1;
  const key = JSON.stringify(row);
  const matches = list.flatMap((item, i) => JSON.stringify(item) === key ? [i] : []);
  if (sourceSignature === undefined) return matches.length === 1 ? matches[0] : -1;
  if (JSON.stringify(list) === sourceSignature)
    return matches.includes(index) ? index : -1;
  if (matches.length !== 1) return -1;
  let original;
  try { original = JSON.parse(sourceSignature); } catch { return -1; }
  return Array.isArray(original) && JSON.stringify(original[index]) === key &&
    original.filter(item => JSON.stringify(item) === key).length === 1 ? matches[0] : -1;
}
