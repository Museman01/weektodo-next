// Signed travel since the most recent direction change, ignoring tiny reversals.
export function nextDockScroll(previous, direction, distance, position, collapsed) {
  const delta = position - previous;
  if (position <= 8) return { direction: 0, distance: 0, collapsed: false };
  if (Math.abs(delta) < 2) return { direction, distance, collapsed };
  const nextDirection = Math.sign(delta);
  const nextDistance = (nextDirection === direction ? distance : 0) + Math.abs(delta);
  if (nextDirection > 0 && position >= 48 && nextDistance >= 32) {
    return { direction: nextDirection, distance: 0, collapsed: true };
  }
  if (nextDirection < 0 && nextDistance >= 22) {
    return { direction: nextDirection, distance: 0, collapsed: false };
  }
  return { direction: nextDirection, distance: nextDistance, collapsed };
}

export function dockSwipe(start, end) {
  const y = end.y - start.y;
  const x = end.x - start.x;
  if (Math.abs(y) < 26 || Math.abs(y) < Math.abs(x) * 1.25) return null;
  return y > 0; // Drag down to tuck the bar away, up to bring it back.
}
