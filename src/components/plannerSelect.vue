<template>
  <div ref="root" class="planner-select" :data-picker-open="open ? '' : undefined" @keydown="onKey">
    <button ref="trigger" :id="id" class="planner-select-trigger" type="button"
      :aria-label="label + ': ' + selectedLabel" :aria-expanded="open" aria-haspopup="listbox"
      :aria-controls="open ? id + '-options' : undefined" :disabled="disabled" @click="toggle">
      <span>{{ selectedLabel }}</span><i class="bi-chevron-down" aria-hidden="true"></i>
    </button>
    <div v-if="open" ref="list" :id="id + '-options'" class="planner-select-list" :class="{ 'opens-up': above }"
      :style="{ '--picker-cap': maxHeight + 'px' }" role="listbox" :aria-label="label">
      <button v-for="(option,index) in options" :key="option.value" type="button" role="option"
        :aria-selected="option.value === modelValue" tabindex="-1" @focus="active = index" @click="select(option)">
        <i class="bi-check2" aria-hidden="true"></i><span>{{ option.label }}</span>
      </button>
    </div>
  </div>
</template>

<script>
export default {
  emits: ["update:modelValue"],
  props: {
    id: { type: String, required: true },
    label: { type: String, required: true },
    modelValue: { type: String, default: "" },
    options: { type: Array, required: true },
    disabled: Boolean,
  },
  data: () => ({ open: false, above: false, maxHeight: 285, active: 0, prefix: "", prefixTime: 0 }),
  computed: {
    selectedLabel() { return this.options.find(o => o.value === this.modelValue)?.label || this.options[0]?.label || ""; },
  },
  mounted() {
    document.addEventListener("pointerdown", this.outside, true);
    document.addEventListener("hide.bs.modal", this.hideAncestor, true);
    document.addEventListener("hide.bs.dropdown", this.hideDropdown, true);
    window.addEventListener("resize", this.position);
  },
  beforeUnmount() {
    document.removeEventListener("pointerdown", this.outside, true);
    document.removeEventListener("hide.bs.modal", this.hideAncestor, true);
    document.removeEventListener("hide.bs.dropdown", this.hideDropdown, true);
    window.removeEventListener("resize", this.position);
  },
  methods: {
    outside(event) { if (this.open && !this.$refs.root.contains(event.target)) this.close(false); },
    hideAncestor(event) { if (this.open && event.target.contains(this.$refs.root)) this.close(false); },
    hideDropdown(event) {
      if (this.open && event.target.parentElement?.contains(this.$refs.root)) this.close(false);
    },
    position() {
      if (!this.open) return;
      const r = this.$refs.root.getBoundingClientRect();
      const scroll = this.$refs.root.closest(".settings-content");
      const viewport = scroll?.getBoundingClientRect();
      const above = r.top - Math.max(0, viewport?.top ?? 0) - 9;
      const below = Math.min(window.innerHeight, viewport?.bottom ?? window.innerHeight) - r.bottom - 9;
      this.above = below < Math.min(220, this.options.length * 42) && above > below;
      this.maxHeight = Math.max(75, Math.min(300, this.above ? above : below));
    },
    toggle() { if (this.open) this.close(true); else this.show(); },
    show() {
      if (this.disabled || !this.options.length) return;
      this.open = true;
      this.active = Math.max(0, this.options.findIndex(option => option.value === this.modelValue));
      this.position();
      this.$nextTick(() => this.focusOption(this.active));
    },
    close(restore) {
      this.open = false;
      this.prefix = "";
      if (restore) this.$refs.trigger.focus({ preventScroll: true });
    },
    focusOption(index) {
      if (!this.open || !this.options.length) return;
      this.active = (index + this.options.length) % this.options.length;
      const item = this.$refs.list?.children[this.active];
      const list = this.$refs.list;
      if (item && list) {
        item.focus({ preventScroll: true });
        const a = item.getBoundingClientRect(), b = list.getBoundingClientRect();
        if (a.bottom > b.bottom) list.scrollTop += a.bottom - b.bottom + 6;
        if (a.top < b.top) list.scrollTop -= b.top - a.top + 6;
      }
    },
    select(option) {
      this.close(true);
      if (option.value !== this.modelValue) this.$emit("update:modelValue", option.value);
    },
    onKey(e) {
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
.planner-select[data-picker-open] { z-index: 32; }
.planner-select button { font: inherit; cursor: pointer; color: inherit; text-align: start; }
.planner-select-trigger {
  gap: 14px; min-height: 44px; padding: 5px 11px; width: 100%;
  display: flex; align-items: center; justify-content: space-between;
  border: 1px solid var(--picker-stroke); border-radius: var(--planner-select-radius, 14px); background: var(--picker-paper);
}
.planner-select-trigger:disabled { opacity: .58; cursor: default; }
.planner-select-trigger[aria-expanded=true] { border-color: var(--picker-focus); }
.planner-select-trigger i { font-size: 12px; flex-shrink: 0; }
.planner-select-trigger[aria-expanded=true] i { transform: rotate(180deg); }
.planner-select button:focus-visible { outline: 2px solid var(--picker-focus); outline-offset: -2px; }
.planner-select-list {
  position: absolute; inset: calc(100% + 6px) 0 auto;
  padding: 5px; max-height: var(--picker-cap); overflow: auto; overscroll-behavior: contain;
  border: 1px solid var(--picker-stroke); border-radius: var(--planner-select-radius, 16px);
  background: var(--picker-menu); box-shadow: 0 10px 25px rgb(12 20 39 / .18);
  animation: week-view-arrive 175ms var(--m3-fast-spatial) both;
}
.planner-select-list.opens-up { inset: auto 0 calc(100% + 6px); }
.planner-select-list button {
  width: 100%; min-height: 38px; padding: 4px 7px; border-radius: 11px;
  border: 0; background: transparent; display: flex; align-items: center; gap: 6px;
  overflow-wrap: anywhere;
}
.planner-select-list button i { visibility: hidden; flex: 0 0 14px; }
.planner-select-list button[aria-selected=true] i { visibility: visible; }
.planner-select-list button:hover, .planner-select-list button[aria-selected=true] {
  background: var(--picker-active); color: var(--picker-on-active);
}
@media (pointer: coarse) { .planner-select-list button { min-height: 44px; } }
@media (prefers-reduced-motion: reduce) { .planner-select-list { animation: none; } }
</style>
