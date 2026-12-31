// TransitionGroup may keep a deleted task's old DOM row while Undo
// creates a new object at the same list position. Reuse the *visual*
// appearance, not the task identity or its stored data.
export function createTaskRowHandoff(keyOf) {
  const retiring = new Set();
  const opacityProperty = "--week-row-restore-opacity";
  const offsetProperty = "--week-row-restore-offset";
  function prepare(row) {
    const key = keyOf(row);
    if (key == null) return;
    retiring.delete(row);
    row.style.removeProperty(opacityProperty);
    row.style.removeProperty(offsetProperty);
    if (row.hasAttribute("data-row-handoff-replaced")) {
      row.removeAttribute("data-row-handoff-replaced");
      for (const property of ["transition", "opacity", "visibility"]) row.style.removeProperty(property);
    }
    const candidates = [];
    for (const previous of retiring) {
      if (!previous.isConnected) retiring.delete(previous);
      else {
        const old = keyOf(previous);
        if (old?.identity === key.identity) candidates.push({ previous, position: old.position });
      }
    }
    const samePosition = candidates.filter(old => old.position === key.position);
    // A restored insertion can also re-create an unchanged neighbor at a
    // different index. Retire that one obsolete visual copy only when the
    // title/group is unique, without moving the newcomer from its old slot.
    const matches = samePosition.length ? samePosition : candidates.length === 1 ? candidates : [];
    const visible = matches
      .map(({ previous }) => ({ previous, style: getComputedStyle(previous) }))
      .filter(({ style }) => style.visibility !== "hidden")
      .sort((a, b) => Number(b.style.opacity) - Number(a.style.opacity));
    const source = visible[0];
    if (!source) return;
    if (samePosition.length) {
      const offset = Number.parseFloat(source.style.translate.split(/\s+/)[1]) || 0;
      row.style.setProperty(opacityProperty, source.style.opacity);
      row.style.setProperty(offsetProperty, offset + "px");
    }
    // Opacity is on the whole old row, so none of its descendants or
    // expanded actions can paint over the newly restored live task.
    for (const { previous } of matches) {
      previous.setAttribute("data-row-handoff-replaced", "");
      previous.style.setProperty("transition", "none", "important");
      previous.style.setProperty("opacity", "0", "important");
      previous.style.visibility = "hidden";
    }
  }
  return {
    prepare,
    retire(row) { if (keyOf(row) != null) retiring.add(row); },
    finish(row) { retiring.delete(row); },
    clear() { retiring.clear(); },
  };
}

export function desktopTaskRowKey(row) {
  const title = row.querySelector(".task-title-ink")?.title;
  return title && row.dataset.desktopRowIndex != null ? {
    identity: JSON.stringify([row.querySelector(".task-pill--completed") != null, title]),
    position: row.dataset.desktopRowIndex,
  } : null;
}

export function phoneTaskRowKey(row) {
  if (!row.classList.contains("phone-task") || row.dataset.phoneRowIndex == null) return null;
  const title = row.querySelector(".task-title-ink")?.textContent;
  return title ? {
    identity: JSON.stringify([row.dataset.phoneRowList, row.classList.contains("phone-task-done"), title]),
    position: row.dataset.phoneRowIndex,
  } : null;
}
