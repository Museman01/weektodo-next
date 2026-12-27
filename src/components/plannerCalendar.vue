<template>
  <div ref="root" class="planner-date" :class="{ 'planner-date--side': iconOnly }" @keydown.esc="escape">
    <button v-if="!inline" ref="trigger" class="planner-date-trigger" type="button" :title="$t('calendarPicker.choose')"
      :aria-expanded="open" :aria-controls="id" :aria-label="iconOnly ? $t('calendarPicker.choose') : $t('calendarPicker.current', { date: displayDate })"
      @click="toggle">
      <i class="bi bi-calendar-event" aria-hidden="true"></i>
      <slot v-if="!iconOnly" name="caption"><span>{{ displayDate || $t("calendarPicker.choose") }}</span></slot>
    </button>
    <Transition name="anchored-menu" @before-enter="prepareMenu" @before-leave="retireMenu">
    <div v-if="hasOpened" v-show="open" :id="id" class="planner-date-popover" :class="{ 'planner-date-popover--inline': inline }" role="dialog" :aria-label="$t('calendarPicker.choose')">
      <header class="planner-date-header">
        <button type="button" :aria-label="$t('calendarPicker.previous')" @click="shift(-1)"><i class="bi-chevron-left" aria-hidden="true"></i></button>
        <button type="button" class="planner-date-heading" :aria-label="$t('calendarPicker.changeView', { period: heading })"
          @click="stepView">{{ heading }}</button>
        <button type="button" :aria-label="$t('calendarPicker.next')" @click="shift(1)"><i class="bi-chevron-right" aria-hidden="true"></i></button>
      </header>
      <div ref="page" class="planner-date-page">
      <template v-if="mode === 'days'">
        <div class="planner-date-weekdays" aria-hidden="true">
          <span v-for="day in weekdays" :key="day">{{ day }}</span>
        </div>
        <div class="planner-date-grid" @keydown="keyDays">
          <button v-for="day in days" :key="day.key" type="button" :data-day="day.key"
             :disabled="day.outside || !allowed(day.date)" :aria-label="dateLabel(day.date)"
            :aria-pressed="day.key === selectedKey" :aria-current="day.key === todayKey ? 'date' : undefined"
            @click="choose(day.date)">{{ day.date.getDate() }}</button>
        </div>
      </template>
      <div v-else class="planner-date-periods">
        <button v-for="option in periods" :key="option.value" type="button"
          :aria-pressed="option.selected" @click="choosePeriod(option.value)">{{ option.label }}</button>
      </div>
      </div>
      <footer class="planner-date-footer">
        <button v-if="inline && selectedKey" type="button" @click="choose(null)">{{ $t("ui.clear") }}</button>
        <button type="button" :disabled="!allowed(now())" @click="choose(now())">{{ $t("ui.today") }}</button>
      </footer>
    </div>
    </Transition>
  </div>
</template>

<script>
import { dayAt, plusDay, keyOf, calendarGrid, loadCalendarKernel } from "../helpers/calendarGrid.mjs";

const localDate = (key) => dayAt(Number(key[0]), Number(key[1]) - 1, Number(key[2]));
// Keep CSS animation handles out of Vue’s reactive data.
const pageMotion = new WeakMap();

export default {
  props: {
    id: { type: String, required: true },
    modelValue: { type: Date, default: null },
    minDate: { type: Date, default: null },
    iconOnly: Boolean,
    inline: Boolean,
    weekStartsOn: { type: Number, default: 1 },
  },
  emits: ["update:modelValue", "open-change", "dismiss"],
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
  mounted() { if (this.inline) this.toggle(); },
  beforeUnmount() {
    this.stopPageMotion();
    document.removeEventListener("pointerdown", this.outside);
  },
  methods: {
    stopPageMotion() {
      const page = this.$refs.page;
      pageMotion.get(page)?.cancel();
      pageMotion.delete(page);
    },
    animatePage(change, direction, focus) {
      const page = this.$refs.page;
      const startHeight = page?.getBoundingClientRect().height;
      this.stopPageMotion();
      change();
      const state = [this.mode, this.year, this.month].join(":");
      this.$nextTick(() => {
        if (!this.open || state !== [this.mode, this.year, this.month].join(":")) return;
        focus?.();
        if (!page?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
        this.stopPageMotion();
        const height = page.getBoundingClientRect().height;
        const offset = direction === "expand" ? "0 -8px" : direction === "drill" ? "0 8px" :
          `${direction * (getComputedStyle(page).direction === "rtl" ? -12 : 12)}px 0`;
        const resize = Math.abs(height - startHeight) > 1;
        const animation = page.animate([
          { opacity: .55, translate: offset, ...(resize ? { height: `${startHeight}px` } : {}) },
          { opacity: 1, translate: "0 0", ...(resize ? { height: `${height}px` } : {}) },
        ], { duration: 210, easing: "cubic-bezier(.22,.68,.32,1)" });
        pageMotion.set(page, animation);
        animation.onfinish = () => {
          if (pageMotion.get(page) === animation) pageMotion.delete(page);
        };
      });
    },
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
    allowed(date) {
      if (!date || !this.minDate) return true;
      return dayAt(date.getFullYear(),date.getMonth(),date.getDate()) >= dayAt(this.minDate.getFullYear(),this.minDate.getMonth(),this.minDate.getDate());
    },
    dateLabel(date) { return this.format.format(date); },
    setPage(date) { this.year = date.getFullYear(); this.month = date.getMonth(); },
    toggle(event) {
      if (this.open) { this.close(true); return; }
      const today = this.now();
      this.todayKey = keyOf(today);
      const preferred = this.selectedKey ? this.modelValue : today;
      const initial = this.allowed(preferred) ? preferred : this.minDate;
      this.setPage(initial);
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
      if (!this.inline) document.addEventListener("pointerdown", this.outside);
      this.$nextTick(() => this.focusDay(keyOf(initial)));
    },
    close(restore = false) {
      if (!this.open) return;
      this.open = false;
      this.stopPageMotion();
      this.$emit("open-change", false);
      document.removeEventListener("pointerdown", this.outside);
      if (restore) this.$nextTick(() => this.$refs.trigger?.focus({ preventScroll: true }));
    },
    escape(event) {
      if (!this.open) return;
      event.stopPropagation();
      event.preventDefault();
      if (this.inline) this.$emit("dismiss");
      else this.close(true);
    },
    outside(event) { if (!this.$refs.root?.contains(event.target)) this.close(); },
    shift(delta) {
      this.animatePage(() => {
        if (this.mode === "years") this.year += 12 * delta;
        else if (this.mode === "months") this.year += delta;
        else this.setPage(dayAt(this.year, this.month + delta));
      }, delta);
    },
    stepView() {
      const next = this.mode === "days" ? "months" : this.mode === "months" ? "years" : "days";
      this.animatePage(() => { this.mode = next; }, next === "days" ? "drill" : "expand");
    },
    choosePeriod(value) {
      const pickingYear = this.mode === "years";
      this.animatePage(() => {
        if (pickingYear) { this.year = value; this.mode = "months"; }
        else { this.month = value; this.mode = "days"; }
      }, "drill", () => {
        if (pickingYear) this.$refs.page?.querySelector('.planner-date-periods button[aria-pressed="true"]')?.focus({ preventScroll: true });
        else {
          const date = this.modelValue;
          const chosenDay = date?.getFullYear() === this.year && date?.getMonth() === this.month ? date : dayAt(this.year, this.month);
          this.focusDay(keyOf(chosenDay));
        }
      });
    },
    choose(date) {
      if (date && !this.allowed(date)) return;
      this.$emit("update:modelValue", date);
      if (!this.inline) this.close(true);
    },
    focusDay(key) { this.$refs.root?.querySelector(`[data-day="${key}"]:not(:disabled)`)?.focus({ preventScroll: true }); },
    keyDays(event) {
      const date = event.target?.dataset.day;
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!date || !delta) return;
      event.preventDefault();
      const target = plusDay(localDate(date.split("-")), delta);
      if (!this.allowed(target)) return;
      if (target.getFullYear() !== this.year || target.getMonth() !== this.month) {
        this.animatePage(() => this.setPage(target), Math.sign(delta), () => this.focusDay(keyOf(target)));
      } else this.focusDay(keyOf(target));
    },
  },
};
</script>

<style scoped>
.planner-date-page { overflow: clip; }
</style>
