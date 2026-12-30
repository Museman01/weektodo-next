// Keep the smooth linear transform for every visible or soon-visible row.
// An offscreen row can finish the same FLIP transition in one millisecond;
// Vue still sees a transform transition and handles its normal lifecycle.
// IntersectionObserver avoids synchronous layout reads on every scroll.
let observer = null;
const rows = new Set();

export const mobileRowMotion = {
  mounted(row) {
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") return;
    if (!observer) {
      observer = new window.IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!rows.has(entry.target)) continue;
          entry.target.toggleAttribute("data-phone-motion-offscreen", !entry.isIntersecting);
        }
      }, { rootMargin: "240px 0px" });
    }
    rows.add(row);
    observer.observe(row);
  },
  beforeUnmount(row) {
    if (!rows.delete(row)) return;
    observer?.unobserve(row);
    row.removeAttribute("data-phone-motion-offscreen");
    if (rows.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  },
};
