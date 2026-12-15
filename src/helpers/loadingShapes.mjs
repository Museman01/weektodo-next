// A web approximation of the Material 3 Expressive loading sequence.
// Equal-angle cubic segments keep the outlines interpolable without runtime JS.
const count = 48;
const turn = Math.PI * 2;

function outline(radiusAt) {
  const points = Array.from({ length: count }, (_, i) => {
    const angle = i * turn / count - Math.PI / 2;
    const radius = radiusAt(angle);
    return [16 + radius * Math.cos(angle), 16 + radius * Math.sin(angle)];
  });
  const pair = (point) => point.map((v) => v.toFixed(2)).join(" ");
  return `M${pair(points[0])}` + points.map((a, i) => {
    const prev = points[(i + count - 1) % count];
    const next = points[(i + 1) % count];
    const next2 = points[(i + 2) % count];
    const c1 = a.map((v, axis) => v + (next[axis] - prev[axis]) / 6);
    const c2 = next.map((v, axis) => v - (next2[axis] - a[axis]) / 6);
    return `C${pair(c1)} ${pair(c2)} ${pair(next)}`;
  }).join("") + "Z";
}

const petal = (lobes, depth, base = 12) => (a) => base + depth * Math.cos(lobes * (a + Math.PI / 2));
const pill = (a) => 12 / ((Math.abs(Math.cos(a)) ** 3 + (1.5 * Math.abs(Math.sin(a))) ** 3) ** (1 / 3));
const oval = (a) => 12 / Math.hypot(Math.cos(a), 1.24 * Math.sin(a));

export const loadingOutlines = Object.freeze([
  outline(petal(10, 1.6, 11)),
  outline(petal(9, 1.05)),
  outline(petal(5, 1.4)),
  outline(pill),
  outline(petal(8, 2.15, 10.6)),
  outline(petal(4, 1.75, 11.3)),
  outline(oval),
]);
