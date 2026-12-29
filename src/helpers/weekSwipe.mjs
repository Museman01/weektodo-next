// Lock out a gesture once the user starts scrolling vertically.
export function weekSwipeCancelled(start, point) {
  const x = Math.abs(point.x - start.x), y = Math.abs(point.y - start.y);
  return y >= 14 && y >= x;
}

// On release, change one week only for deliberate horizontal travel.
export function weekSwipe(start, end) {
  const x = end.x - start.x, y = end.y - start.y;
  if (Math.abs(x) < 45 || Math.abs(x) < Math.abs(y) * 1.5) return 0;
  return x < 0 ? 1 : -1;
}
