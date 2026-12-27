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

export function moveBatch(db, from, to, indexes, sourceSignature) {
  const selected = [...new Set(indexes)].sort((a, b) => a - b);
  if (!/^\d{8}$/.test(from) || !/^\d{8}$/.test(to) || from === to || !selected.length) {
    return Promise.reject(new Error("Invalid batch"));
  }
  return rescheduleBatch(db, [from, to], lists => {
    const source = lists[from], destination = lists[to];
    if (signature(source) !== sourceSignature || selected.some(i => !Number.isInteger(i) || !source[i] || source[i].repeatingEvent != null)) {
      throw new Error("Selection changed");
    }
    const kept = source.filter((_, index) => !selected.includes(index));
    const moved = selected.map(index => ({ ...source[index], listId: to }));
    const target = [...destination, ...moved];
    return { changes: { [from]: kept, [to]: target }, undo: {
      from, to, selected, keptSignature: signature(kept), targetSignature: signature(target),
      targetStart: destination.length, moved: moved.map(signature),
      ambiguous: moved.map(task => target.filter(other => signature(other) === signature(task)).length > 1),
    } };
  });
}

export function undoBatch(db, record) {
  const { from, to, selected, keptSignature, targetSignature, targetStart, moved } = record;
  return rescheduleBatch(db, [from, to], lists => {
    const target = lists[to], source = [...lists[from]];
    // With no durable task IDs, only reverse positions we can identify safely.
    const sameTarget = signature(target) === targetSignature;
    const positions = moved.map((key, index) => {
      if (sameTarget) return targetStart + index;
      if (record.ambiguous[index]) return -1;
      const matches = target.flatMap((task, i) => signature(task) === key ? [i] : []);
      return matches.length === 1 ? matches[0] : -1;
    });
    if (positions.includes(-1) || new Set(positions).size !== positions.length) throw new Error("Moved tasks changed");
    const sameSource = signature(source) === keptSignature;
    for (const [index, pos] of positions.entries()) {
      source.splice(sameSource ? selected[index] : source.length, 0, { ...target[pos], listId: from });
    }
    return { changes: { [from]: source, [to]: target.filter((_, index) => !positions.includes(index)) } };
  });
}
