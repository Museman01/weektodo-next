<template>
  <section :id="id" class="quick-time planner-date" :aria-label="$t('quickAdd.time')">
    <div class="time-fields">
      <label :for="id + '-manual'">{{ $t('quickAdd.manualTime') }}</label>
      <input :id="id + '-manual'" type="text" placeholder="HH:mm" :value="draft" maxlength="5"
        autocomplete="off" spellcheck="false" :disabled="disabled" :aria-invalid="invalid || undefined"
        :aria-describedby="invalid ? id + '-error' : undefined"
        @input="editManual($event.target.value)" @keydown.enter.prevent="apply" />
    </div>
    <p v-if="invalid" :id="id + '-error'" role="alert">{{ $t("quickAdd.invalidTime") }}</p>
    <div class="time-columns">
      <div v-for="column in columns" :key="column.name" class="time-column">
        <div :id="id + '-' + column.name">{{ $t(column.label) }}</div>
        <div :ref="column.name" class="time-options" role="listbox" :aria-labelledby="id + '-' + column.name"
          aria-orientation="vertical" @keydown="navigate(column, $event)">
          <button v-for="value in column.values" :key="value" type="button" role="option"
            :aria-selected="part(column.name) === value" :disabled="disabled"
            :tabindex="(part(column.name) ?? 0) === value ? 0 : -1" :data-time-value="value"
            @click="select(column.name, value)">{{ pad(value) }}</button>
        </div>
      </div>
    </div>
    <footer class="time-footer">
      <button type="button" :disabled="disabled || !valid" @click="apply">{{ $t("quickAdd.applyTime") }}</button>
    </footer>
  </section>
</template>

<script>
import { validQuickTime } from "../helpers/quickTime.mjs";

const pad = value => String(value).padStart(2, "0");
const values = length => Array.from({ length }, (_, i) => i);
const columns = [
  { name: "hour", label: "quickAdd.chooseHour", values: values(24) },
  { name: "minute", label: "quickAdd.chooseMinute", values: values(60) },
];

export default {
  props: { id: { type: String, default: "quick-add-time-editor" }, time: { type: String, default: "" }, disabled: Boolean },
  emits: ["choose"],
  data() { return { columns, draft: this.time || "", invalid: false, hour: null, minute: null, manualDuringReveal: false }; },
  computed: { valid() { return validQuickTime(this.draft); } },
  mounted() {
    this.edit(this.draft);
    this.center("hour");
    this.center("minute");
  },
  methods: {
    pad,
    part(name) { return this[name]; },
    edit(value) {
      this.draft = value;
      this.invalid = false;
      if (validQuickTime(value)) [this.hour, this.minute] = value.trim().split(":").map(Number);
    },
    finishReveal() {
      // A manual edit during an opening disclosure may be followed by browser
      // scroll anchoring as the layout expands. Recheck the selected values
      // once the picker has its final size, without moving keyboard focus.
      if (this.valid && this.manualDuringReveal) { this.center("hour"); this.center("minute"); }
      this.manualDuringReveal = false;
    },
    editManual(value) {
      this.manualDuringReveal = true;
      this.edit(value);
      if (this.valid) this.$nextTick(() => {
        this.center("hour");
        this.center("minute");
      });
    },
    list(name) {
      const node = this.$refs[name];
      return Array.isArray(node) ? node[0] : node;
    },
    center(name) {
      const list = this.list(name);
      const item = list?.querySelector(`[data-time-value="${this[name] ?? 0}"]`);
      if (!item) return;
      const rect = item.getBoundingClientRect();
      const area = list.getBoundingClientRect();
      list.scrollTop += rect.top - area.top - (area.height - rect.height) / 2;
    },
    select(name, value) {
      if (this.disabled) return;
      this.manualDuringReveal = false;
      this[name] = value;
      this.draft = pad(this.hour ?? 0) + ":" + pad(this.minute ?? 0);
      this.edit(this.draft);
    },
    navigate(column, event) {
      if (this.disabled || event.altKey || event.ctrlKey || event.metaKey) return;
      const last = column.values.length - 1;
      const current = this[column.name] ?? 0;
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[event.key];
      const next = step != null ? Math.max(0, Math.min(last, current + step))
        : event.key === "Home" ? 0 : event.key === "End" ? last : null;
      if (next === null) return;
      event.preventDefault();
      this.select(column.name, next);
      this.$nextTick(() => {
        this.list(column.name)?.querySelector(`[data-time-value="${next}"]`)?.focus({ preventScroll: true });
        this.center(column.name);
      });
    },
    apply(event) {
      if (this.disabled || event?.isComposing) return;
      this.invalid = !this.valid;
      if (!this.invalid) this.$emit("choose", this.draft.trim());
    },
  },
};
</script>

<style scoped>
.quick-time {
  display: grid; gap: 10px; min-width: 0; padding: 9px;
  color: var(--cal-ink); background: var(--cal-surface); border: 1px solid var(--cal-border); border-radius: 22px;
}
.time-fields { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.time-fields label, .time-column > div:first-child { color: var(--cal-muted); font-size: 13px; }
.time-fields input {
  min-height: 40px; width: 6.5rem; max-width: 100%; padding: 4px 9px; font-size: 16px;
  color: inherit; background: var(--week-canvas, var(--cal-surface)); border: 1px solid var(--cal-border); border-radius: 13px;
}
.quick-time p { margin: 0; font-size: 13px; color: var(--week-danger, #a12638); }
.time-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.time-column { padding: 4px; border: 1px solid var(--cal-border); border-radius: 14px; text-align: center; }
.time-options { display: grid; gap: 2px; position: relative; height: min(19dvh, 142px); min-height: 78px;
  overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.quick-time .time-options button {
  min-width: 0; min-height: 34px; padding: 0 6px; border-radius: 999px; font-variant-numeric: tabular-nums;
}
#app-container .quick-time .time-options button[aria-selected="true"] {
  background: var(--cal-accent); color: var(--cal-on-accent); font-weight: 650;
}
.time-footer { display: flex; justify-content: flex-end; }
#app-container .quick-time .time-footer button { min-height: 36px; padding: 0 13px; border-radius: 999px; color: var(--cal-accent); }
.quick-time input:focus-visible { outline: 2px solid var(--cal-accent); outline-offset: 1px; }
@media (pointer: coarse) {
  .quick-time .time-options button, .quick-time .time-fields input,
  #app-container .quick-time .time-footer button { min-height: 44px; min-width: 44px; }
}
</style>
