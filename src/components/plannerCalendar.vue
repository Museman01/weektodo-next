<template>
  <div ref="root" class="planner-date" :class="{ 'planner-date--side': iconOnly }" @keydown.esc="escape">
    <button ref="trigger" class="planner-date-trigger" type="button" :title="$t('calendarPicker.choose')"
      :aria-expanded="open" :aria-controls="id" :aria-label="iconOnly ? $t('calendarPicker.choose') : $t('calendarPicker.current', { date: displayDate })"
      @click="toggle">
      <i class="bi bi-calendar-event" aria-hidden="true"></i>
      <span v-if="!iconOnly">{{ displayDate || $t("calendarPicker.choose") }}</span>
    </button>
    <Transition name="anchored-menu" @before-enter="prepareMenu" @before-leave="retireMenu">
    <div v-if="hasOpened" v-show="open" :id="id" class="planner-date-popover" role="dialog" :aria-label="$t('calendarPicker.choose')">
      <header class="planner-date-header">
        <button type="button" :aria-label="$t('calendarPicker.previous')" @click="shift(-1)"><i class="bi-chevron-left" aria-hidden="true"></i></button>
        <button type="button" class="planner-date-heading" :aria-label="$t('calendarPicker.changeView', { period: heading })"
          @click="stepView">{{ heading }}</button>
        <button type="button" :aria-label="$t('calendarPicker.next')" @click="shift(1)"><i class="bi-chevron-right" aria-hidden="true"></i></button>
      </header>
      <template v-if="mode === 'days'">
        <div class="planner-date-weekdays" aria-hidden="true">
          <span v-for="day in weekdays" :key="day">{{ day }}</span>
        </div>
        <div class="planner-date-grid" @keydown="keyDays">
          <button v-for="day in days" :key="day.key" type="button" :data-day="day.key"
            :disabled="day.outside" :aria-label="dateLabel(day.date)"
            :aria-pressed="day.key === selectedKey" :aria-current="day.key === todayKey ? 'date' : undefined"
            @click="choose(day.date)">{{ day.date.getDate() }}</button>
        </div>
      </template>
      <div v-else class="planner-date-periods">
        <button v-for="option in periods" :key="option.value" type="button"
          :aria-pressed="option.selected" @click="choosePeriod(option.value)">{{ option.label }}</button>
      </div>
      <footer class="planner-date-footer">
        <button type="button" @click="choose(now())">{{ $t("ui.today") }}</button>
      </footer>
    </div>
    </Transition>
  </div>
</template>

<script>
import { dayAt, plusDay, keyOf, calendarGrid, loadCalendarKernel } from "../helpers/calendarGrid.mjs";

const localDate = (key) => dayAt(Number(key[0]), Number(key[1]) - 1, Number(key[2]));

export default {
  props: {
    id: { type: String, required: true },
    modelValue: { type: Date, default: null },
    iconOnly: Boolean,
    weekStartsOn: { type: Number, default: 1 },
  },
  emits: ["update:modelValue", "open-change"],
  data() {
    const now = new Date();
    return { open: false, hasOpened: false, pointerX: null, mode: "days", year: now.getFullYear(), month: now.getMonth(), todayKey: keyOf(now), calendarKernel: null };
  },
  computed: {
    locale() { return this.$i18n.locale === "zh_cn" ? "zh-CN" : "en"; },
    selectedKey() { return keyOf(this.modelValue); },
    format() { return new Intl.DateTimeFormat(this.locale, { dateStyle: "medium" }); },
    displayDate() { return this.selectedKey ? this.format.format(this.modelValue) : ""; },
    heading() {
      if (this.mode === "years") return this.yearStart + "–" + (this.yearStart + 11);
      if (this.mode === "months") return this.locale === "zh-CN" ? this.year + "年" : String(this.year);
      return new Intl.DateTimeFormat(this.locale, { year: "numeric", month: "long" }).format(dayAt(this.year, this.month));
    },
    weekdays() {
      const fmt = new Intl.DateTimeFormat(this.locale, { weekday: "short" });
      return Array.from({ length: 7 }, (_, index) => fmt.format(dayAt(2024, 0, 7 + (this.weekStartsOn + index) % 7)));
    },
    days() {
      return calendarGrid(this.year, this.month, this.weekStartsOn, this.calendarKernel);
    },
    yearStart() { return Math.floor(this.year / 12) * 12; },
    periods() {
      const fmt = new Intl.DateTimeFormat(this.locale, { month: "short" });
      return Array.from({ length: 12 }, (_, index) => this.mode === "years"
        ? { value: this.yearStart + index, label: this.yearStart + index, selected: this.year === this.yearStart + index }
        : { value: index, label: fmt.format(dayAt(this.year, index)), selected: this.month === index });
    },
  },
  beforeUnmount() { document.removeEventListener("pointerdown", this.outside); },
  methods: {
    prepareMenu(menu) {
      menu.inert = false;
      menu.removeAttribute("aria-hidden");
      requestAnimationFrame(() => {
        if (!this.open || !menu.isConnected) return;
        const box = menu.getBoundingClientRect();
        const trigger = this.$refs.trigger?.getBoundingClientRect();
        const x = this.pointerX ?? (trigger ? trigger.left + trigger.width / 2 : box.left + box.width / 2);
        const anchor = Math.max(8, Math.min(92, (x - box.left) / Math.max(1, box.width) * 100));
        menu.style.setProperty("--menu-x", anchor + "%");
      });
    },
    retireMenu(menu) { menu.inert = true; menu.setAttribute("aria-hidden", "true"); },
    now() { return new Date(); },
    dateLabel(date) { return this.format.format(date); },
    setPage(date) { this.year = date.getFullYear(); this.month = date.getMonth(); },
    toggle(event) {
      if (this.open) { this.close(true); return; }
      const today = this.now();
      this.todayKey = keyOf(today);
      this.setPage(this.selectedKey ? this.modelValue : today);
      this.mode = "days";
      this.pointerX = event?.detail > 0 ? event.clientX : null;
      this.hasOpened = true;
      this.open = true;
      if (!this.calendarKernel) {
        loadCalendarKernel(process.env.BASE_URL + "wasm/planner-calendar.wasm").then((kernel) => {
          if (this.open) this.calendarKernel = kernel;
        });
      }
      this.$emit("open-change", true);
      document.addEventListener("pointerdown", this.outside);
      this.$nextTick(() => this.focusDay(this.selectedKey || this.todayKey));
    },
    close(restore = false) {
      if (!this.open) return;
      this.open = false;
      this.$emit("open-change", false);
      document.removeEventListener("pointerdown", this.outside);
      if (restore) this.$nextTick(() => this.$refs.trigger?.focus({ preventScroll: true }));
    },
    escape(event) {
      if (!this.open) return;
      event.stopPropagation();
      event.preventDefault();
      this.close(true);
    },
    outside(event) { if (!this.$refs.root?.contains(event.target)) this.close(); },
    shift(delta) {
      if (this.mode === "years") this.year += 12 * delta;
      else if (this.mode === "months") this.year += delta;
      else this.setPage(dayAt(this.year, this.month + delta));
    },
    stepView() { this.mode = this.mode === "days" ? "months" : this.mode === "months" ? "years" : "days"; },
    choosePeriod(value) {
      if (this.mode === "years") { this.year = value; this.mode = "months"; }
      else { this.month = value; this.mode = "days"; }
    },
    choose(date) {
      this.$emit("update:modelValue", date);
      this.close(true);
    },
    focusDay(key) { this.$refs.root?.querySelector(`[data-day="${key}"]:not(:disabled)`)?.focus({ preventScroll: true }); },
    keyDays(event) {
      const date = event.target?.dataset.day;
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!date || !delta) return;
      event.preventDefault();
      const target = plusDay(localDate(date.split("-")), delta);
      this.setPage(target);
      this.$nextTick(() => this.focusDay(keyOf(target)));
    },
  },
};
</script>
