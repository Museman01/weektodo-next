// A native dialog is positioned in the layout viewport. The mobile keyboard
// can shrink or move only the visual viewport without changing that layout.
export function captureViewport(layoutHeight, visualHeight, offsetTop = 0) {
  const layout = Number.isFinite(layoutHeight) && layoutHeight > 0 ? layoutHeight : 0;
  const top = Math.min(layout, Math.max(0, Number.isFinite(offsetTop) ? offsetTop : 0));
  const height = Number.isFinite(visualHeight) && visualHeight > 0
    ? Math.min(layout - top, visualHeight) : layout - top;
  return { height, bottom: layout - top - height };
}
