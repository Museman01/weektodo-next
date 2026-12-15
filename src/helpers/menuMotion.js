const geometry = ["position", "top", "right", "bottom", "left", "margin", "transform"];
const read = (style) => geometry.map((property) => style.getPropertyValue(property));
const restore = (style, values) => geometry.forEach((property, index) => {
  if (values[index]) style.setProperty(property, values[index]);
  else style.removeProperty(property);
});

function menuFor(trigger) {
  if (!trigger?.matches?.('[data-bs-toggle="dropdown"]')) return null;
  for (const direction of ["nextElementSibling", "previousElementSibling"]) {
    for (let item = trigger[direction]; item; item = item[direction]) {
      if (item.matches(".dropdown-menu")) return item;
    }
  }
  return trigger.parentElement?.querySelector(".dropdown-menu");
}

export function bindMenuMotion(root) {
  if (!root || !window.CSS?.supports("transition-behavior", "allow-discrete")) return;
  const closing = new WeakMap();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let recentPress;
  root.addEventListener("pointerdown", (event) => {
    const trigger = event.target.closest?.('[data-bs-toggle="dropdown"]');
    if (trigger) recentPress = { trigger, x: event.clientX, time: performance.now() };
  }, { passive: true });

  function clear(menu) {
    const record = closing.get(menu);
    if (!record) return;
    clearTimeout(record.timeout);
    if (record.clean) restore(menu.style, record.clean);
    menu.removeAttribute("data-week-placement");
    closing.delete(menu);
  }

  root.addEventListener("show.bs.dropdown", (event) => {
    const menu = menuFor(event.target);
    if (!menu) return;
    clear(menu);
    menu.setAttribute("data-week-menu-motion", "");
    menu.inert = false;
    menu.removeAttribute("aria-hidden");
  });
  root.addEventListener("shown.bs.dropdown", (event) => {
    const menu = menuFor(event.target);
    if (!menu) return;
    const trigger = event.target.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    const pressed = recentPress?.trigger === event.target && performance.now() - recentPress.time < 650;
    const x = pressed ? recentPress.x : trigger.left + trigger.width / 2;
    const anchor = Math.max(8, Math.min(92, (x - box.left) / Math.max(1, box.width) * 100));
    menu.style.setProperty("--menu-x", anchor + "%");
    if (pressed) recentPress = null;
  });
  root.addEventListener("hide.bs.dropdown", (event) => {
    const menu = menuFor(event.target);
    if (!menu || reduced.matches) return;
    closing.set(menu, { box: read(menu.style), placement: menu.getAttribute("data-popper-placement") });
  });
  root.addEventListener("hidden.bs.dropdown", (event) => {
    const menu = menuFor(event.target);
    if (!menu) return;
    if (menu.contains(document.activeElement)) event.target.focus({ preventScroll: true });
    menu.inert = true;
    menu.setAttribute("aria-hidden", "true");
    const record = closing.get(menu);
    if (!record) return;
    // Popper removes its placement styles synchronously. Keep the last box only for the exit.
    record.clean = read(menu.style);
    if (record.placement) menu.setAttribute("data-week-placement", record.placement);
    restore(menu.style, record.box);
    const duration = Number.parseFloat(getComputedStyle(menu).getPropertyValue("--menu-depart-ms")) || 255;
    record.timeout = window.setTimeout(() => clear(menu), duration + 24);
  });
}
