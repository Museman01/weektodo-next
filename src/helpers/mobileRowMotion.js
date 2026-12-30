// Keep visibility information outside Vue's reactivity and do not mutate DOM
// styles as the user scrolls. Apply the short duration only around completion
// motion, when the offscreen classification can actually save animation work.
let observer = null;
const rows = new Set();
const outside = new WeakSet();

export const mobileRowMotion = {
  mounted(row, binding) {
    if (binding?.value === false) return;
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") return;
    if (!observer) {
      observer = new window.IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!rows.has(entry.target)) continue;
          if (entry.isIntersecting) outside.delete(entry.target);
          else outside.add(entry.target);
        }
      }, { rootMargin: "240px 0px" });
    }
    rows.add(row);
    observer.observe(row);
  },
  beforeUnmount(row) {
    if (!rows.delete(row)) return;
    outside.delete(row);
    observer?.unobserve(row);
    row.removeAttribute("data-phone-motion-offscreen");
    if (rows.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  },
};

export function prepareMobileCompletionMotion(container) {
  const marked = [];
  if (container) for (const row of rows) {
    if (!container.contains(row) || !outside.has(row)) continue;
    row.setAttribute("data-phone-motion-offscreen", "");
    marked.push(row);
  }
  return () => { for (const row of marked) row.removeAttribute("data-phone-motion-offscreen"); };
}
