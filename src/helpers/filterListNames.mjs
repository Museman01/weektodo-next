const fold = value => String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

export function filterListNames(lists, query, unnamed = "") {
  const terms = fold(query).trim().split(/\s+/u).filter(Boolean);
  if (!terms.length) return lists;
  return lists.filter(list => {
    const name = fold(list.listName || unnamed);
    return terms.every(term => name.includes(term));
  });
}
