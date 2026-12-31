const signature = JSON.stringify;

export function rescheduleBatch(db, ids, plan) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const table = tx.objectStore("todo_lists");
    const requests = ids.map(id => table.get(id));
    let failure, result;
    tx.onabort = () => reject(failure || tx.error || new Error("Reschedule aborted"));
    tx.oncomplete = () => resolve(result);
    requests.at(-1).onsuccess = () => {
      try {
        const lists = Object.fromEntries(ids.map((id, i) => [id, requests[i].result ?? []]));
        if (!Object.values(lists).every(Array.isArray)) throw new Error("Invalid task list");
        result = plan(lists);
        for (const [id, tasks] of Object.entries(result.changes)) table.put(tasks, id);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}

export function moveBatch(db, from, to, indexes, sourceSignature, reorder) {
  const selected = [...new Set(indexes)].sort((a, b) => a - b);
  if (!/^\d{8}$/.test(from) || !/^\d{8}$/.test(to) || from === to || !selected.length) {
    return Promise.reject(new Error("Invalid batch"));
  }
  let snapshot;
  try { snapshot = JSON.parse(sourceSignature); } catch { return Promise.reject(new Error("Invalid selection")); }
  if (!Array.isArray(snapshot) || selected.some(i => !Number.isInteger(i) || !snapshot[i] || snapshot[i].repeatingEvent != null)) {
    return Promise.reject(new Error("Invalid selection"));
  }
  return rescheduleBatch(db, [from, to], lists => {
    const source = lists[from], destination = lists[to];
    const sameSource = signature(source) === sourceSignature;
    // A different tab can append or edit unrelated rows while selecting.
    // Resolve each selected row in the latest data, never by a stale index.
    // An identical duplicate is only safe with an unchanged full snapshot.
    const positions = selected.map(i => {
      if (sameSource) return i;
      const key = signature(snapshot[i]);
      if (snapshot.filter(row => signature(row) === key).length !== 1) return -1;
      const matches = source.flatMap((row, index) => signature(row) === key ? [index] : []);
      return matches.length === 1 ? matches[0] : -1;
    }).sort((a,b) => a-b);
    if (positions.includes(-1) || new Set(positions).size !== positions.length) throw new Error("Selection changed");
    const kept = source.filter((_, index) => !positions.includes(index));
    const moved = positions.map(index => ({ ...source[index], listId: to }));
    const target = [...destination, ...moved];
    reorder?.(target);
    return { changes: { [from]: kept, [to]: target }, undo: {
      from, to, selected: positions, keptSignature: signature(kept), targetSignature: signature(target),
      // Automatic ordering can interleave moved and existing rows. Keep
      // the exact moved positions in the unchanged persisted snapshot,
      // including identical tasks that cannot be matched by value alone.
      targetPositions: moved.map(task => target.indexOf(task)), moved: moved.map(signature),
      ambiguous: moved.map(task => target.filter(other => signature(other) === signature(task)).length > 1),
    } };
  });
}

export function undoBatch(db, record, reorder, editor = null) {
  const { from, to, selected, keptSignature, targetSignature, targetPositions, moved } = record;
  return rescheduleBatch(db, [from, to], lists => {
    const target = lists[to], source = [...lists[from]];
    // With no durable task IDs, only reverse positions we can identify safely.
    const sameTarget = signature(target) === targetSignature;
    const positions = moved.map((key, index) => {
      if (sameTarget) {
        const position = targetPositions[index];
        return Number.isInteger(position) && signature(target[position]) === key ? position : -1;
      }
      if (record.ambiguous[index]) return -1;
      const matches = target.flatMap((task, i) => signature(task) === key ? [i] : []);
      return matches.length === 1 ? matches[0] : -1;
    });
    if (positions.includes(-1) || new Set(positions).size !== positions.length) throw new Error("Moved tasks changed");
    // A detail editor opened after the batch may have an unsubmitted
    // child or other local draft. Carry it with the exact restored row in
    // this transaction; never attach it to a merely similar duplicate.
    let editorIndex = -1;
    if (editor) {
      const previous = JSON.parse(editor.sourceSignature);
      const matches = target.flatMap((task, index) => signature(task) === editor.signature ? [index] : []);
      if (!Array.isArray(previous) || signature(previous[editor.index]) !== editor.signature)
        throw new Error("Editor changed");
      if (signature(target) === editor.sourceSignature) editorIndex = editor.index;
      else if (previous.filter(task => signature(task) === editor.signature).length === 1 && matches.length === 1)
        editorIndex = matches[0];
      if (editorIndex < 0 || signature(target[editorIndex]) !== editor.signature)
        throw new Error("Editor task cannot be identified safely");
      if (!positions.includes(editorIndex)) {
        // A unique unrelated row retains its live editor. Identical rows
        // cannot safely be rebound after the target list changes.
        if (matches.length !== 1) throw new Error("Editor task cannot be restored safely");
        editorIndex = -1;
      }
    }
    const sameSource = signature(source) === keptSignature;
    const rows = positions.map(pos => ({ ...target[pos], ...(pos === editorIndex ? editor.patch : {}), listId: from }));
    if (sameSource) {
      rows.forEach((row, index) => source.splice(selected[index], 0, row));
    } else {
      // Restore contiguous runs beside surviving, uniquely identifiable
      // neighbors from the source at move time. Do not shift unrelated
      // rows or guess which of several identical anchors was intended.
      const kept = JSON.parse(keptSignature);
      const anchors = kept.map(row => {
        const key = signature(row);
        if (kept.filter(item => signature(item) === key).length !== 1) return null;
        const matches = source.filter(item => signature(item) === key);
        return matches.length === 1 ? matches[0] : null;
      });
      let previousRunTail = null;
      for (let start = 0; start < rows.length;) {
        let end = start + 1;
        while (end < rows.length && selected[end] === selected[end - 1] + 1) end++;
        const gap = selected[start] - start;
        const next = anchors.slice(gap).find(Boolean);
        const previous = anchors.slice(0,gap).reverse().find(Boolean);
        let insert = next ? source.indexOf(next) : previous ? source.indexOf(previous) + 1 : source.length;
        // When missing anchors collapse multiple gaps, retain moved order.
        if (previousRunTail) insert = Math.max(insert, source.indexOf(previousRunTail) + 1);
        source.splice(insert, 0, ...rows.slice(start,end));
        previousRunTail = rows[end - 1];
        start = end;
      }
    }
    // Later quick captures can now be between the restored rows by time.
    // Apply the same enabled ordering as a normal addition to the source.
    reorder?.(source);
    return { changes: { [from]: source, [to]: target.filter((_, index) => !positions.includes(index)) } };
  });
}
