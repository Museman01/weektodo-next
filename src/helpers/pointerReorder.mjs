// Shared pointer sorting for phone lists and the nested task editor.
// Preview only the insertion line. The caller commits an exact transaction
// after release; scrolling or cancellation never writes task data.
export function reorderDestination(from, anchor, after) {
  if (from < 0 || anchor < 0 || from === anchor) return -1;
  const insertion = anchor + Number(after);
  return insertion - Number(from < insertion);
}

export function createPointerReorder(options) {
  let drag = null;
  const valid = state => state && options.enabled() && options.context() === state.context && state.row.isConnected;
  const cancel = event => {
    if (!drag || (event?.pointerId != null && drag.pointerId !== event.pointerId)) return;
    const state = drag;
    drag = null;
    if (state.frame) cancelAnimationFrame(state.frame);
    state.marker?.removeAttribute("data-sort-drop");
    state.row.removeAttribute("data-sort-dragging");
    try { if (state.handle.hasPointerCapture(state.pointerId)) state.handle.releasePointerCapture(state.pointerId); }
    catch { /* Capture may have already been retired. */ }
    return state;
  };
  const start = (event, task) => {
    if (!options.enabled() || drag || event.isPrimary === false || event.button !== 0) return;
    const handle = event.currentTarget, row = handle.closest(options.rowSelector);
    if (!row || !options.rows().some(item => item.task === task)) return;
    const rect = row.getBoundingClientRect();
    drag = { pointerId: event.pointerId, task, context: options.context(), handle, row,
      x: rect.left + rect.width / 2, startY: event.clientY, y: event.clientY, clientX: event.clientX,
      started: false, target: null, marker: null, after: false, frame: 0 };
    try { handle.setPointerCapture(event.pointerId); } catch { cancel(); }
  };
  const preview = state => {
    const { top, bottom } = options.bounds();
    const list = state.row.closest(options.listSelector);
    let marker = null, target = null, after = false;
    if (list && state.clientX >= 0 && state.clientX <= innerWidth && state.y >= top && state.y <= bottom) {
      marker = document.elementFromPoint(state.x, state.y)?.closest(options.rowSelector);
      if (!marker || !list.contains(marker)) {
        // A very small gap can use its nearest row, but blank space cannot
        // become an invisible insertion target.
        const bounds = list.getBoundingClientRect();
        if (state.y >= bounds.top && state.y <= bounds.bottom) {
          let distance = 6;
          for (const row of list.children) {
            const rect = row.getBoundingClientRect();
            const gap = Math.max(rect.top - state.y, state.y - rect.bottom, 0);
            if (gap < distance) { marker = row; distance = gap; }
          }
        }
      }
      if (marker && marker !== state.row && list.contains(marker)) {
        const rows = options.rows();
        target = rows.find(row => row.index === options.rowIndex(marker));
        const rect = marker.getBoundingClientRect();
        after = state.y > rect.top + rect.height / 2;
        const from = rows.findIndex(row => row.task === state.task), at = rows.indexOf(target);
        const destination = reorderDestination(from, at, after);
        if (destination < 0 || destination === from) target = null;
      }
    }
    if (state.marker && (state.marker !== marker || !target)) state.marker.removeAttribute("data-sort-drop");
    state.marker = target ? marker : null;
    state.target = target;
    state.after = after;
    if (state.marker) state.marker.dataset.sortDrop = after ? "after" : "before";
  };
  const scrollStep = state => {
    const { top, bottom } = options.bounds(), edge = Math.min(62, Math.max(16, (bottom - top) / 3));
    if (state.y < top + edge) return -Math.min(20, Math.max(0, (top + edge - state.y) * .32));
    if (state.y > bottom - edge) return Math.min(20, Math.max(0, (state.y - bottom + edge) * .32));
    return 0;
  };
  const queueScroll = state => {
    if (state.frame || !scrollStep(state)) return;
    state.frame = requestAnimationFrame(() => {
      state.frame = 0;
      if (drag !== state || !state.started) return;
      if (!valid(state)) { cancel(); return; }
      const delta = scrollStep(state), moved = delta ? options.scrollBy(delta) : 0;
      preview(state);
      if (delta && Math.abs(moved) > .5) queueScroll(state);
    });
  };
  const move = event => {
    const state = drag;
    if (!state || state.pointerId !== event.pointerId) return;
    if (!valid(state)) { cancel(); return; }
    state.y = event.clientY;
    state.clientX = event.clientX;
    if (!state.started && Math.abs(state.y - state.startY) < 8) return;
    event.preventDefault();
    state.started = true;
    state.row.dataset.sortDragging = "true";
    if (state.frame && !scrollStep(state)) {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
    }
    preview(state);
    queueScroll(state);
  };
  const finish = event => {
    const state = drag;
    if (!state || state.pointerId !== event.pointerId) return;
    // Commit the rendered marker, never a different re-hit-test caused by
    // scroll or dock motion on the release event.
    const { top, bottom } = options.bounds();
    const inside = event.clientX >= 0 && event.clientX <= innerWidth &&
      event.clientY >= top && event.clientY <= bottom;
    const target = valid(state) && inside && state.marker?.isConnected ? state.target : null, after = state.after;
    cancel(event);
    if (!state.started || !target) return;
    event.preventDefault();
    return options.drop(state.task, target, after, state.handle);
  };
  return { get active() { return Boolean(drag); }, start, move, cancel, finish };
}
