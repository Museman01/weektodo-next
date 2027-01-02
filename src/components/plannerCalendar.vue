<template>
  <div ref="root" class="planner-date" :class="{ 'planner-date--side': iconOnly }" @keydown.esc="escape">
    <button v-if="!inline" ref="trigger" class="planner-date-trigger" type="button" :title="$t('calendarPicker.choose')"
      :aria-expanded="open" :aria-controls="id" :aria-label="iconOnly ? $t('calendarPicker.choose') : $t('calendarPicker.current', { date: displayDate })"
      @click="toggle">
      <i class="bi bi-calendar-event" aria-hidden="true"></i>
      <slot v-if="!iconOnly" name="caption"><span>{{ displayDate || $t("calendarPicker.choose") }}</span></slot>
    </button>
    <!-- Inline calendars are revealed by their owning editor; a second opacity animation can run opposite to its reversal. -->
    <Transition name="anchored-menu" :css="!inline" @before-enter="prepareMenu" @before-leave="retireMenu"
      @after-enter="enteredMenu" @after-leave="$emit('layout-ready')">
    <div v-if="hasOpened" v-show="open" ref="menu" :id="id" class="planner-date-popover" :class="{ 'planner-date-popover--inline': inline }" role="dialog" :aria-label="$t('calendarPicker.choose')">
      <header class="planner-date-header">
        <button type="button" :aria-label="$t('calendarPicker.previous')" :disabled="!canShift(-1)" @click="shift(-1)"><i class="bi-chevron-left" aria-hidden="true"></i></button>
        <button type="button" class="planner-date-heading" :aria-label="$t('calendarPicker.changeView', { period: heading })"
          @click="stepView">{{ heading }}</button>
        <button type="button" :aria-label="$t('calendarPicker.next')" :disabled="!canShift(1)" @click="shift(1)"><i class="bi-chevron-right" aria-hidden="true"></i></button>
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
            :tabindex="day.key === activeDayKey ? 0 : -1" @focus="focusedDayKey = day.key"
            @click="choose(day.date)">{{ day.date.getDate() }}</button>
        </div>
      </template>
      <div v-else class="planner-date-periods" @keydown="keyPeriods">
        <button v-for="option in periods" :key="option.value" type="button" :data-period="option.value"
          :aria-pressed="option.selected" :disabled="option.disabled" :tabindex="option.value === activePeriod ? 0 : -1"
          @focus="focusedPeriod = option.value" @click="choosePeriod(option.value)">{{ option.label }}</button>
      </div>
      </div>
      <footer class="planner-date-footer">
        <button v-if="inline && selectedKey" type="button" @click="choose(null)">{{ $t("ui.clear") }}</button>
        <button type="button" :disabled="!allowed(now())" @click="choose(now())">{{ $t("ui.today") }}</button>
        <button type="button" :disabled="!allowed(tomorrow())" @click="choose(tomorrow())">{{ $t("ui.tomorrow") }}</button>
      </footer>
    </div>
    </Transition>
  </div>
</template>

<script>
import { dayAt, plusDay, keyOf, calendarGrid, loadCalendarKernel } from "../helpers/calendarGrid.mjs";

const localDate = (key) => dayAt(Number(key[0]), Number(key[1]) - 1, Number(key[2]));
const dayInMonth = (year, month, day) => {
  const end = dayAt(year, month + 1, 0);
  return dayAt(year, month, Math.min(day, end.getDate()));
};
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
  emits: ["update:modelValue", "open-change", "dismiss", "layout-ready"],
  data() {
    const now = new Date();
    return { open: false, hasOpened: false, pointerX: null, mode: "days", year: now.getFullYear(), month: now.getMonth(), todayKey: keyOf(now), focusedDayKey: "", focusedPeriod: null, calendarKernel: null };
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
    activeDayKey() {
      const enabled = this.days.filter(day => !day.outside && this.allowed(day.date));
      return [this.focusedDayKey, this.selectedKey, this.todayKey].find(key => enabled.some(day => day.key === key)) || enabled[0]?.key || "";
    },
    yearStart() { return Math.floor(this.year / 12) * 12; },
    periods() {
      const fmt = new Intl.DateTimeFormat(this.locale, { month: "short" });
      return Array.from({ length: 12 }, (_, index) => this.mode === "years"
        ? { value: this.yearStart + index, label: this.yearStart + index, selected: this.year === this.yearStart + index,
          disabled: !this.allowed(dayAt(this.yearStart + index, 11, 31)) }
        : { value: index, label: fmt.format(dayAt(this.year, index)), selected: this.month === index,
          disabled: !this.allowed(dayAt(this.year, index + 1, 0)) });
    },
    activePeriod() {
      const enabled = this.periods.filter(option => !option.disabled);
      return enabled.find(option => option.value === this.focusedPeriod)?.value ??
        enabled.find(option => option.selected)?.value ?? enabled[0]?.value;
    },
  },
  watch: {
    selectedKey(key) {
      // A valid ISO date typed into the themed inline field should also
      // update the visible calendar, without taking focus from the input.
      if (!this.inline || !this.open || !key || !this.allowed(this.modelValue)) return;
      this.stopPageMotion();
      this.setPage(this.modelValue);
      this.mode = "days";
      this.focusedDayKey = key;
    },
  },
  mounted() { if (this.inline) this.toggle(); },
  beforeUnmount() {
    this.stopPageMotion();
    document.removeEventListener("pointerdown", this.outside);
    this.stopMenuTracking();
  },
  methods: {
    captureLayoutState() {
      const menu = this.$refs.menu, active = document.activeElement;
      let focus = null;
      if (menu?.contains(active)) {
        if (active.dataset.day) focus = { day: active.dataset.day };
        else if (active.dataset.period != null) focus = { period: Number(active.dataset.period) };
        else {
          const controls = [...menu.querySelectorAll(".planner-date-header button, .planner-date-footer button")];
          const index = controls.indexOf(active);
          if (index >= 0) focus = { control: index };
        }
      }
      return { mode: this.mode, year: this.year, month: this.month, focusedDayKey: this.focusedDayKey,
        focusedPeriod: this.focusedPeriod, focus, scrollTop: menu?.scrollTop || 0 };
    },
    async restoreLayoutState(state, restoreFocus) {
      if (!this.open || !state) return;
      this.stopPageMotion();
      const { mode, year, month, focusedDayKey, focusedPeriod, focus, scrollTop } = state;
      Object.assign(this, { mode, year, month, focusedDayKey, focusedPeriod });
      await this.$nextTick();
      const menu = this.$refs.menu;
      if (!this.open || !menu?.isConnected) return;
      this.fitMenu();
      menu.scrollTop = scrollTop;
      if (!restoreFocus || !focus) return;
      if (focus.day) this.focusDay(focus.day);
      else if (focus.period != null) this.focusPeriod(focus.period);
      else if (focus.control != null) {
        const button = menu.querySelectorAll(".planner-date-header button, .planner-date-footer button")[focus.control];
        if (button && !button.disabled) button.focus({ preventScroll: true });
      }
    },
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
        this.fitMenu();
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
          if (pageMotion.get(page) === animation) { pageMotion.delete(page); this.fitMenu(); }
        };
      });
    },
    calendarZoom(el) {
      // DOMRects use viewport pixels; scroll sizes and CSS lengths use the
      // element's unzoomed layout units. The planner only zooms .app-body.
      return Number(el?.currentCSSZoom) || parseFloat(getComputedStyle(el.closest(".app-body") || el).zoom) || 1;
    },
    // The desktop popover is anchored to its trigger, but must remain
    // within the real visible calendar area when the window is short.
    // Do not change the in-flow phone / quick-capture calendars.
    fitMenu() {
      const menu = this.$refs.menu;
      if (!menu || !this.open || this.inline) return;
      const desktop = menu.closest(".desktop-planner, #toDoModal:not(.narrow-task)");
      if (!desktop || getComputedStyle(menu).position !== "absolute") {
        for (const key of ["--cal-fit-offset", "--cal-fit-height", "--cal-fit-overflow"]) menu.style.removeProperty(key);
        return;
      }
      const viewport = window.visualViewport;
      let top = viewport?.scale > 1.01 ? 0 : viewport?.offsetTop || 0;
      let bottom = viewport?.scale > 1.01 ? innerHeight : Math.min(innerHeight, top + (viewport?.height || innerHeight));
      const zoom = this.calendarZoom(menu);
      const body = menu.closest("#toDoModal .modal-body");
      if (body) {
        const rect = body.getBoundingClientRect(), bodyZoom = this.calendarZoom(body);
        top = Math.max(top, rect.top + body.clientTop * bodyZoom);
        bottom = Math.min(bottom, rect.top + (body.clientTop + body.clientHeight) * bodyZoom);
      }
      const cap = Math.max(1, Math.floor((bottom - top - 16) / zoom));
      const border = menu.offsetHeight - menu.clientHeight;
      const clipped = menu.scrollHeight + border > cap;
      if (clipped) {
        menu.style.setProperty("--cal-fit-height", cap + "px");
        menu.style.setProperty("--cal-fit-overflow", "auto");
      } else {
        menu.style.removeProperty("--cal-fit-height");
        menu.style.removeProperty("--cal-fit-overflow");
      }
      const previous = parseFloat(menu.style.getPropertyValue("--cal-fit-offset")) || 0;
      const rect = menu.getBoundingClientRect(), base = rect.top - previous * zoom;
      const next = Math.round((Math.max(top + 8, Math.min(base, bottom - 8 - rect.height)) - base) / zoom * 100) / 100;
      if (next) menu.style.setProperty("--cal-fit-offset", next + "px");
      else menu.style.removeProperty("--cal-fit-offset");
    },
    menuViewportChanged(event) {
      const menu = this.$refs.menu;
      if (event?.type === "scroll") {
        if (event.target instanceof Node && menu?.contains(event.target)) return;
        // A floating desktop picker follows its anchor while the editor
        // scrolls, but must not become a detached overlay over unrelated
        // fields after that anchor has left the visible scroll area.
        const body = menu?.closest("#toDoModal .modal-body");
        if (body && event.target === body && getComputedStyle(menu).position === "absolute") {
          const anchor = this.$refs.trigger?.getBoundingClientRect(), bounds = body.getBoundingClientRect();
          if (anchor && (anchor.bottom <= bounds.top || anchor.top >= bounds.bottom)) {
            this.close(false);
            return;
          }
        }
      }
      if (this.menuFrame != null) return;
      this.menuFrame = requestAnimationFrame(() => {
        this.menuFrame = null;
        this.fitMenu();
      });
    },
    startMenuTracking() {
      window.addEventListener("resize", this.menuViewportChanged);
      document.addEventListener("scroll", this.menuViewportChanged, true);
      window.visualViewport?.addEventListener("resize", this.menuViewportChanged);
      window.visualViewport?.addEventListener("scroll", this.menuViewportChanged);
    },
    stopMenuTracking() {
      if (this.menuFrame != null) cancelAnimationFrame(this.menuFrame);
      this.menuFrame = null;
      window.removeEventListener("resize", this.menuViewportChanged);
      document.removeEventListener("scroll", this.menuViewportChanged, true);
      window.visualViewport?.removeEventListener("resize", this.menuViewportChanged);
      window.visualViewport?.removeEventListener("scroll", this.menuViewportChanged);
    },
    enteredMenu() { this.fitMenu(); this.$emit("layout-ready"); },
    revealFocusedButton(button) {
      const menu = this.$refs.menu;
      if (!menu || menu.scrollHeight <= menu.clientHeight) return;
      const outer = menu.getBoundingClientRect(), inner = button.getBoundingClientRect(), zoom = this.calendarZoom(menu);
      if (inner.top < outer.top + 4) menu.scrollTop += (inner.top - outer.top - 4) / zoom;
      else if (inner.bottom > outer.bottom - 4) menu.scrollTop += (inner.bottom - outer.bottom + 4) / zoom;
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
    tomorrow() { return plusDay(this.now(), 1); },
    allowed(date) {
      if (!date || !this.minDate) return true;
      return dayAt(date.getFullYear(),date.getMonth(),date.getDate()) >= dayAt(this.minDate.getFullYear(),this.minDate.getMonth(),this.minDate.getDate());
    },
    dateLabel(date) { return this.format.format(date); },
    setPage(date) { this.year = date.getFullYear(); this.month = date.getMonth(); },
    resetInlineDraft() {
      // A parent may reverse its own leave animation without remounting
      // this inline panel. Restore the same initial page and focus as a
      // fresh opening, but do not restart the nested enter animation.
      if (!this.inline || !this.open) return;
      this.stopPageMotion();
      const today = this.now();
      this.todayKey = keyOf(today);
      const preferred = this.selectedKey ? this.modelValue : today;
      const initial = this.allowed(preferred) ? preferred : this.minDate;
      this.setPage(initial);
      this.mode = "days";
      this.focusedDayKey = keyOf(initial);
      this.focusedPeriod = null;
      this.$nextTick(() => { if (this.open) this.focusDay(keyOf(initial)); });
    },
    toggle(event) {
      if (this.open) { this.close(true); return; }
      const today = this.now();
      this.todayKey = keyOf(today);
      const preferred = this.selectedKey ? this.modelValue : today;
      const initial = this.allowed(preferred) ? preferred : this.minDate;
      this.setPage(initial);
      this.mode = "days";
      this.focusedDayKey = keyOf(initial);
      this.focusedPeriod = null;
      this.pointerX = event?.detail > 0 ? event.clientX : null;
      this.hasOpened = true;
      this.open = true;
      if (!this.calendarKernel) {
        loadCalendarKernel(process.env.BASE_URL + "wasm/planner-calendar.wasm").then((kernel) => {
          if (this.open) this.calendarKernel = kernel;
        });
      }
      this.$emit("open-change", true);
      if (!this.inline) { document.addEventListener("pointerdown", this.outside); this.startMenuTracking(); }
      this.$nextTick(() => { this.fitMenu(); this.focusDay(keyOf(initial)); });
    },
    close(restore = false) {
      if (!this.open) return;
      this.open = false;
      this.stopPageMotion();
      this.$emit("open-change", false);
      document.removeEventListener("pointerdown", this.outside);
      this.stopMenuTracking();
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
    canShift(delta) {
      if (this.mode === "years") return this.allowed(dayAt(this.yearStart + 12 * delta + 11, 11, 31));
      if (this.mode === "months") return this.allowed(dayAt(this.year + delta, 11, 31));
      return this.allowed(dayAt(this.year, this.month + delta + 1, 0));
    },
    pageDay(date) {
      // A partially available month must land on its first allowed day.
      const first = this.minDate && !this.allowed(date)
        ? dayAt(this.minDate.getFullYear(), this.minDate.getMonth(), this.minDate.getDate()) : date;
      this.setPage(first);
      this.focusedDayKey = keyOf(first);
    },
    shift(delta) {
      if (!this.canShift(delta)) return;
      this.animatePage(() => {
        if (this.mode === "years") this.year += 12 * delta;
        else if (this.mode === "months") this.year += delta;
        else {
          const date = this.activeDayKey ? localDate(this.activeDayKey.split("-")) : dayAt(this.year, this.month);
          this.pageDay(dayInMonth(this.year, this.month + delta, date.getDate()));
        }
        this.focusedPeriod = null;
      }, delta);
    },
    stepView() {
      const next = this.mode === "days" ? "months" : this.mode === "months" ? "years" : "days";
      this.animatePage(() => {
        this.mode = next;
        this.focusedPeriod = null;
        if (next === "days" && this.minDate && !this.allowed(dayAt(this.year, this.month + 1, 0))) this.pageDay(this.minDate);
      }, next === "days" ? "drill" : "expand");
    },
    choosePeriod(value) {
      const pickingYear = this.mode === "years";
      if (this.periods.find(option => option.value === value)?.disabled) return;
      this.animatePage(() => {
        this.focusedPeriod = null;
        if (pickingYear) { this.year = value; this.mode = "months"; }
        else {
          const day = this.modelValue?.getDate() || 1;
          this.pageDay(dayInMonth(this.year, value, day));
          this.mode = "days";
        }
      }, "drill", () => {
        if (pickingYear) this.focusPeriod(this.activePeriod);
        else this.focusDay(this.activeDayKey);
      });
    },
    focusPeriod(value) {
      const button = this.$refs.page?.querySelector(`[data-period="${value}"]:not(:disabled)`);
      if (button) { this.focusedPeriod = value; button.focus({ preventScroll: true }); this.revealFocusedButton(button); }
    },
    keyPeriods(event) {
      const value = event.target?.dataset.period;
      if (value === undefined || event.isComposing) return;
      const enabled = this.periods.filter(option => !option.disabled);
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
      const current = Number(value);
      const target = event.key === "Home" ? enabled[0] : event.key === "End" ? enabled.at(-1) :
        delta ? enabled.find(option => option.value === current + delta) : undefined;
      if (delta || ["Home", "End"].includes(event.key)) event.preventDefault();
      if (target) this.focusPeriod(target.value);
    },
    choose(date) {
      if (date && !this.allowed(date)) return;
      this.$emit("update:modelValue", date);
      if (!this.inline) this.close(true);
    },
    focusDay(key) {
      const button = this.$refs.root?.querySelector(`[data-day="${key}"]:not(:disabled)`);
      if (button) { this.focusedDayKey = key; button.focus({ preventScroll: true }); this.revealFocusedButton(button); }
    },
    keyDays(event) {
      const key = event.target?.dataset.day;
      if (!key || event.isComposing) return;
      const date = localDate(key.split("-"));
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      const weekday = (date.getDay() - this.weekStartsOn + 7) % 7;
      const monthDelta = event.key === "PageDown" ? 1 : event.key === "PageUp" ? -1 : 0;
      let target = delta ? plusDay(date, delta) : event.key === "Home" ? plusDay(date, -weekday) :
        event.key === "End" ? plusDay(date, 6 - weekday) : monthDelta
          ? dayInMonth(date.getFullYear(), date.getMonth() + monthDelta * (event.shiftKey ? 12 : 1), date.getDate()) : null;
      if (!target) return;
      event.preventDefault();
      if (!this.allowed(target)) {
        if (!this.minDate) return;
        target = dayAt(this.minDate.getFullYear(), this.minDate.getMonth(), this.minDate.getDate());
      }
      if (target.getFullYear() !== this.year || target.getMonth() !== this.month) {
        this.animatePage(() => this.pageDay(target), target < date ? -1 : 1, () => this.focusDay(keyOf(target)));
      } else this.focusDay(keyOf(target));
    },
  },
};
</script>

<style scoped>
.planner-date-page { overflow: clip; }
</style>
