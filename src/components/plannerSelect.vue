<template>
  <div ref="root" class="planner-select" :data-picker-open="open ? '' : undefined" @keydown="onKey" @focusout="onFocusOut">
    <button ref="trigger" :id="id" class="planner-select-trigger" type="button"
      :aria-label="label + ': ' + selectedLabel" :aria-expanded="open" aria-haspopup="listbox" :data-selected-value="modelValue"
      :aria-controls="open ? id + '-options' : undefined" :disabled="disabled" @click="toggle">
      <i v-if="leadingIcon" class="planner-select-leading" :class="leadingIcon" aria-hidden="true"></i><span>{{ selectedLabel }}</span><i class="bi-chevron-down" aria-hidden="true"></i>
    </button>
    <Transition name="anchored-menu" @before-enter="prepareMenu" @before-leave="retireMenu">
    <div v-if="hasOpened" v-show="open" ref="list" :id="id + '-options'" class="planner-select-list" :class="{ 'opens-up': above }"
      :style="{ '--picker-cap': maxHeight + 'px' }" role="listbox" :aria-label="label">
      <button v-for="(option,index) in options" :key="option.value" type="button" role="option"
        :aria-selected="option.value === modelValue" :data-value="option.value" tabindex="-1" @focus="active = index" @click="select(option)">
        <i class="bi-check2" aria-hidden="true"></i><span>{{ option.label }}</span>
      </button>
    </div>
    </Transition>
  </div>
</template>

<script>
export default {
  emits: ["update:modelValue"],
  props: {
    id: { type: String, required: true },
    label: { type: String, required: true },
    leadingIcon: { type: String, default: "" },
    modelValue: { type: String, default: "" },
    options: { type: Array, required: true },
    disabled: Boolean,
  },
  data: () => ({ open: false, hasOpened: false, pointerX: null, above: false, maxHeight: 285, active: 0, prefix: "", prefixTime: 0 }),
  computed: {
    selectedLabel() { return this.options.find(o => o.value === this.modelValue)?.label || this.options[0]?.label || ""; },
  },
  watch: { disabled(value) { if (value) this.close(false); } },
  mounted() {
    document.addEventListener("pointerdown", this.outside, true);
    document.addEventListener("hide.bs.modal", this.hideAncestor, true);
    document.addEventListener("hide.bs.dropdown", this.hideDropdown, true);
    this.nativeDialog = this.$refs.root.closest("dialog");
    this.nativeDialog?.addEventListener("close", this.closeWithoutFocus);
  },
  beforeUnmount() {
    document.removeEventListener("pointerdown", this.outside, true);
    document.removeEventListener("hide.bs.modal", this.hideAncestor, true);
    document.removeEventListener("hide.bs.dropdown", this.hideDropdown, true);
    this.stopTracking();
    this.nativeDialog?.removeEventListener("close", this.closeWithoutFocus);
  },
  methods: {
    prepareMenu(menu) {
      menu.inert = false;
      menu.removeAttribute("aria-hidden");
      // The list uses the same inline bounds as its trigger. This stays stable
      // across interrupted transitions and avoids measuring a scaled list.
      const box = this.$refs.trigger?.getBoundingClientRect();
      if (!box) return;
      const x = this.pointerX ?? box.left + box.width / 2;
      const anchor = Math.max(8, Math.min(92, (x - box.left) / Math.max(1, box.width) * 100));
      menu.style.setProperty("--menu-x", anchor + "%");
    },
    retireMenu(menu) { menu.inert = true; menu.setAttribute("aria-hidden", "true"); },
    outside(event) { if (this.open && !this.$refs.root.contains(event.target)) this.close(false); },
    hideAncestor(event) { if (this.open && event.target.contains(this.$refs.root)) this.close(false); },
    hideDropdown(event) {
      if (this.open && event.target.parentElement?.contains(this.$refs.root)) this.close(false);
    },
    closeWithoutFocus() { this.close(false); },
    onFocusOut(event) {
      if (this.open && event.relatedTarget && !this.$refs.root.contains(event.relatedTarget))
        this.close(false);
    },
    startTracking() {
      window.addEventListener("resize", this.position);
      document.addEventListener("scroll", this.onScroll, true);
      window.visualViewport?.addEventListener("resize", this.position);
      window.visualViewport?.addEventListener("scroll", this.position);
    },
    stopTracking() {
      window.removeEventListener("resize", this.position);
      document.removeEventListener("scroll", this.onScroll, true);
      window.visualViewport?.removeEventListener("resize", this.position);
      window.visualViewport?.removeEventListener("scroll", this.position);
    },
    onScroll(event) {
      // Scrolling the list itself must not dismiss or reposition it.
      if (event.target instanceof Node && this.$refs.list?.contains(event.target)) return;
      this.position();
    },
    position() {
      if (!this.open) return;
      const r = this.$refs.root.getBoundingClientRect();
      const repeat = this.$refs.root.closest(".repeating-event-dropdown");
      const scroll = repeat && getComputedStyle(repeat).overflowY === "auto" && repeat.scrollHeight > repeat.clientHeight
        ? repeat : this.$refs.root.closest(".settings-content, .welcome-step-content, .modal-body, dialog");
      const bounds = scroll?.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = Math.max(viewport?.offsetTop ?? 0, bounds?.top ?? 0);
      const bottom = Math.min(window.innerHeight, (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight), bounds?.bottom ?? window.innerHeight);
      // Once the anchor scrolls away, no floating glass layer should remain
      // clipped against an unrelated part of the settings or task panel.
      if (r.height === 0 || r.bottom <= top || r.top >= bottom) { this.close(false); return; }
      // Viewport rectangles are in zoomed pixels; the menu's CSS height,
      // gap, and option sizes are in local layout units.
      const root = this.$refs.root;
      const zoom = Number(root.currentCSSZoom) || parseFloat(getComputedStyle(root.closest(".app-body") || root).zoom) || 1;
      const above = (r.top - top) / zoom - 9;
      const below = (bottom - r.bottom) / zoom - 9;
      this.above = below < Math.min(220, this.options.length * 42) && above > below;
      this.maxHeight = Math.max(0, Math.min(300, this.above ? above : below));
      if (this.maxHeight < 32) this.close(true);
    },
    toggle(event) { if (this.open) this.close(true); else this.show(event); },
    show(event) {
      if (this.disabled || !this.options.length) return;
      this.pointerX = event?.detail > 0 ? event.clientX : null;
      this.hasOpened = true;
      this.open = true;
      this.active = Math.max(0, this.options.findIndex(option => option.value === this.modelValue));
      this.startTracking();
      this.position();
      this.$nextTick(() => this.focusOption(this.active));
    },
    close(restore) {
      this.stopTracking();
      this.open = false;
      this.prefix = "";
      if (restore) this.$refs.trigger?.focus({ preventScroll: true });
    },
    focusOption(index) {
      if (!this.open || !this.options.length) return;
      this.active = (index + this.options.length) % this.options.length;
      const item = this.$refs.list?.children[this.active];
      const list = this.$refs.list;
      if (item && list) {
        item.focus({ preventScroll: true });
        // Offset metrics stay stable while the popover itself is scaling in.
        const top = item.offsetTop;
        const bottom = top + item.offsetHeight;
        if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 5;
        else if (top < list.scrollTop) list.scrollTop = Math.max(0, top - 5);
      }
    },
    select(option) {
      this.close(true);
      if (option.value !== this.modelValue) this.$emit("update:modelValue", option.value);
    },
    onKey(e) {
      if (e.isComposing) { if (this.open) e.stopPropagation(); return; }
      if (!this.open) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); this.show(); }
        return;
      }
      switch (e.key) {
        case "Escape": e.preventDefault(); e.stopPropagation(); this.close(true); return;
        case "Tab": this.close(true); return;
        case "ArrowDown": e.preventDefault(); e.stopPropagation(); this.focusOption(this.active + 1); return;
        case "ArrowUp": e.preventDefault(); e.stopPropagation(); this.focusOption(this.active - 1); return;
        case "Home": e.preventDefault(); this.focusOption(0); return;
        case "End": e.preventDefault(); this.focusOption(this.options.length - 1); return;
        default:
          if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const now = Date.now();
            this.prefix = (now - this.prefixTime < 650 ? this.prefix : "") + e.key.toLocaleLowerCase();
            this.prefixTime = now;
            const match = this.options.findIndex(o => o.label.toLocaleLowerCase().startsWith(this.prefix));
            if (match >= 0) { e.preventDefault(); this.focusOption(match); }
          }
      }
    },
  },
};
</script>

<style scoped>
.planner-select {
  --picker-paper: var(--week-floor, #fff);
  --picker-menu: var(--week-raised, #f1f4f7);
  --picker-ink: var(--week-ink, #263442);
  --picker-stroke: var(--week-line, #c8d3df);
  --picker-active: var(--week-petal, #dceaf5);
  --picker-on-active: var(--week-onPetal, #234557);
  --picker-focus: var(--week-primary, #315c7a);
  position: relative; min-width: 0; color: var(--picker-ink);
}
.dark-theme .planner-select {
  --picker-paper: var(--week-floor, #1a2028);
  --picker-menu: var(--week-raised, #28303a);
  --picker-ink: var(--week-ink, #eef3f9);
  --picker-stroke: var(--week-line, #485565);
  --picker-active: var(--week-petal, #344f67);
  --picker-on-active: var(--week-onPetal, #eff6ff);
  --picker-focus: var(--week-primary, #a6cdef);
}
.planner-select[data-picker-open], .planner-select:has(.anchored-menu-leave-active) { z-index: 32; }
.planner-select button { font: inherit; cursor: pointer; color: inherit; text-align: start; }
.planner-select-trigger {
  gap: 14px; min-height: 44px; padding: 5px 11px; width: 100%;
  display: flex; align-items: center; justify-content: space-between;
  border: 1px solid var(--picker-stroke); border-radius: var(--planner-select-radius, 14px); background: var(--picker-paper);
  transition: border-color 135ms var(--motion-standard), background-color 135ms var(--motion-standard);
}
.planner-select-trigger:disabled { opacity: .58; cursor: default; }
.planner-select-trigger[aria-expanded=true] { border-color: var(--picker-focus); }
.planner-select-trigger > span, .planner-select-list button > span { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.planner-select-trigger i { font-size: 12px; flex-shrink: 0; transition: transform 180ms var(--motion-standard); }
.planner-select-trigger[aria-expanded=true] i:last-child { transform: rotate(180deg); }
.planner-select-trigger .planner-select-leading { font-size: 16px; color: var(--week-primary, inherit); }
.planner-select button:focus-visible { outline: 2px solid var(--picker-focus); outline-offset: -2px; }
.planner-select-list {
  position: absolute; inset: calc(100% + 6px) 0 auto;
  padding: 5px; max-height: var(--picker-cap); overflow: auto; overscroll-behavior: contain;
  border: 1px solid var(--picker-stroke); border-radius: var(--planner-select-radius, 16px);
  background: var(--picker-menu); box-shadow: 0 10px 25px rgb(12 20 39 / .18);
  --menu-origin: var(--menu-x, 50%) top; --menu-lift: 0 -7px;
}
.planner-select-list.opens-up { inset: auto 0 calc(100% + 6px); --menu-origin: var(--menu-x, 50%) bottom; --menu-lift: 0 7px; }
.planner-select-list button {
  width: 100%; min-height: 38px; padding: 4px 7px; border-radius: 11px;
  border: 0; background: transparent; display: flex; align-items: center; gap: 6px;
  overflow-wrap: anywhere;
  transition: background-color 130ms var(--motion-standard), color 130ms var(--motion-standard);
}
.planner-select-list button i { opacity: 0; scale: .72; flex: 0 0 14px; transition: opacity 135ms var(--motion-standard), scale 180ms var(--motion-standard); }
.planner-select-list button[aria-selected=true] i { opacity: 1; scale: 1; }
.planner-select-list button:hover, .planner-select-list button[aria-selected=true] {
  background: var(--picker-active); color: var(--picker-on-active);
}
@media (pointer: coarse) { .planner-select-list button { min-height: 44px; } }

</style>
