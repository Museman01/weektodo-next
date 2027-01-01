<template>
  <button
    v-if="!inline"
    id="reDropDown"
    ref="trigger"
    class="task-repeat-trigger"
    type="button"
    data-bs-toggle="dropdown"
    data-bs-auto-close="outside"
    :aria-label="$t('ui.recurringTasks')" aria-expanded="false" :title="$t('ui.recurringTasks')"
  >
    <i id="btnRepeatingEvent" aria-hidden="true" :class="{ 'bi-arrow-clockwise': !repeatingEvent, 'bi-arrow-repeat': repeatingEvent }"></i>
  </button>

  <component :is="inline ? 'div' : 'ul'" :class="{ 'dropdown-menu repeating-event-dropdown': !inline }"
    :aria-labelledby="inline ? undefined : 'btnRepeatingEvent'">
    <div ref="form" class="mx-3 d-flex flex-column drop-container" :class="{ 'repeat-inline': inline }">
      <planner-select class="re-input" id="task-repeat-frequency" :label="$t('todoDetails.repeatFrequency')"
        v-model="repeatingType" :options="frequencies" :disabled="!!repeatingEvent" />

      <div v-if="hasFrequency" class="d-flex flex-column">
        <fieldset v-show="repeatingType == '5' || (repeatingEvent && repeatingType == '2')" class="weekDays-selector mt-3 mb-1"
          :aria-invalid="invalidField('repeatWeekdayError') || undefined"
          :aria-describedby="invalidField('repeatWeekdayError') ? 'repeat-weekday-error' : undefined">
          <legend>{{ $t("todoDetails.repeatOn") }}</legend>
          <div class="weekday-grid">
            <template v-for="day in weekdayOptions" :key="day.key">
              <input type="checkbox" :disabled="!!repeatingEvent" :id="'weekday-' + day.key" class="weekday visually-hidden"
                v-model="weekdays[day.key]" :aria-label="day.full" />
              <label :for="'weekday-' + day.key" :title="day.full">{{ day.short }}</label>
            </template>
          </div>
          <p v-if="invalidField('repeatWeekdayError')" id="repeat-weekday-error" class="repeat-error" role="alert">{{ $t("todoDetails.repeatWeekdayError") }}</p>
        </fieldset>

        <div v-show="repeatingType == '6'" class="mt-3 mb-1">
          <input
            v-model="daysOfMonth"
            type="text"
            class="form-control day-of-month"
            :disabled="repeatingEvent"
            :aria-label="$t('todoDetails.daysOfMonth')" placeholder="1,2,15,-1"
            :aria-invalid="invalidField('repeatMonthDayError') || undefined"
            :aria-describedby="invalidField('repeatMonthDayError') ? 'repeat-monthday-error' : undefined"
          />
          <p v-if="invalidField('repeatMonthDayError')" id="repeat-monthday-error" class="repeat-error" role="alert">{{ $t("todoDetails.repeatMonthDayError") }}</p>
        </div>

        <div class="d-flex align-items-center justify-content-between re-input">
          <label for="repeat-interval" class="opacity-50">{{ $t("todoDetails.interval") }}</label>
          <input id="repeat-interval" type="number" min="1" step="1" class="form-control lex-shrink-1 counter" v-model="interval" :disabled="!!repeatingEvent"
            :aria-invalid="invalidField('repeatIntervalError') || undefined"
            :aria-describedby="invalidField('repeatIntervalError') ? 'repeat-interval-error' : undefined" />
        </div>

        <p v-if="invalidField('repeatIntervalError')" id="repeat-interval-error" class="repeat-error" role="alert">{{ $t("todoDetails.repeatIntervalError") }}</p>

        <planner-select class="re-input" id="task-repeat-end" :label="$t('todoDetails.repeatEnd')"
          v-model="ocurrencesType" :options="endOptions" :disabled="!!repeatingEvent" />

        <input
          v-if="ocurrencesType == 'ocurrences'"
          type="number" min="1" step="1" :aria-label="$t('todoDetails.occurrences')"
          class="form-control re-input last-input"
          v-model="ocurrences"
          :disabled="repeatingEvent"
          :aria-invalid="invalidField('repeatCountError') || undefined"
          :aria-describedby="invalidField('repeatCountError') ? 'repeat-count-error' : undefined"
        />
        <p v-if="invalidField('repeatCountError')" id="repeat-count-error" class="repeat-error" role="alert">{{ $t("todoDetails.repeatCountError") }}</p>
        <planner-date-field ref="untilField" v-if="ocurrencesType === 'untilDate'" id="repeat-until-date"
          class="re-input" v-model="untilDate" :min-date="startDate"
          :label="$t('todoDetails.untilDate')" :disabled="!!repeatingEvent"
          :invalid="invalidField('repeatEndDateError')"
          :described-by="invalidField('repeatEndDateError') ? 'repeat-enddate-error' : undefined" />
        <p v-if="invalidField('repeatEndDateError')" id="repeat-enddate-error" class="repeat-error" role="alert">{{ $t("todoDetails.repeatEndDateError") }}</p>
      </div>

      <div class="d-flex flex-row re-form-row re-input">
        <button v-if="!repeatingEvent" type="button" class="btn flex-fill" :disabled="!!formError || savingRule" @click="done">
          {{ $t("todoDetails.done") }}
        </button>
        <button v-if="repeatingEvent" type="button" class="btn flex-fill" :disabled="savingRule" @click="split">
          {{ $t("todoDetails.split") }}
        </button>
      </div>
    </div>
  </component>
</template>

<script>
import plannerSelect from "../../components/plannerSelect.vue";
import plannerDateField from "../../components/plannerDateField.vue";
import { recurrenceFormError, monthDayValues, recurrenceUntilDate, recurrenceRuleFields } from "../../helpers/recurringForm.mjs";
import { recurringOptions } from "../../helpers/recurringOptions.mjs";
import { RRule, rrulestr } from "rrule";
import repeatingEventRepository from "../../repositories/repeatingEventRepository";
import moment from "moment";
import { Dropdown, Toast } from "bootstrap";
import repeatingEventHelper from "../../helpers/repeatingEvents.js";
import { enqueueTaskMutation } from "../../helpers/taskMutationQueue.mjs";
import { taskPosition, reuseUnchangedTaskRows } from "../../helpers/taskUndoPlan.mjs";

export default {
  name: "RepatingEvent",
  components: { plannerSelect, plannerDateField },
  emits: ["repeatingEventSelected"],
  data() {
    return {
      repeatingType: "",
      savingRule: false,
      interval: 1,
      ocurrencesType: "",
      ocurrences: 1,
      untilDate: null,
      daysOfMonth: "",
      weekdays: { mon: false, tue: false, wed: false, thu: false, fri: false, sat: false, sun: false },
    };
  },
  props: {
    inline: Boolean,
    repeatingEvent: { required: true, type: [String, null] },
    todo: { required: true, type: [Object, null] },
  },
  mounted() {
    const trigger = this.$refs.trigger;
    if (!trigger) return;
    // Keep this correction attached to Popper's own placement updates,
    // including scroll/resize while the menu is expanding or entering.
    Dropdown.getOrCreateInstance(trigger, { popperConfig: config => ({
      ...config, modifiers: [...config.modifiers, {
        name: "fitRecurringZoom", enabled: true, phase: "afterWrite",
        fn: ({ state }) => this.clampRepeatMenu(state.elements.popper),
      }],
    }) });
    trigger.addEventListener("shown.bs.dropdown", this.fitDropdown);
    this.repeatMenuElement = this.$refs.form.parentElement;
    this.repeatDrawerElement = trigger.closest("#toDoModal");
    this.repeatMenuElement.addEventListener("animationend", this.onRepeatMotionEnd);
    this.repeatMenuElement.addEventListener("transitionend", this.onRepeatMotionEnd);
    this.repeatDrawerElement?.addEventListener("animationend", this.onRepeatMotionEnd);
    window.addEventListener("resize", this.fitDropdown);
    window.visualViewport?.addEventListener("resize", this.fitDropdown);
    if (typeof ResizeObserver !== "undefined") {
      this.repeatObserver = new ResizeObserver(this.fitDropdown);
      this.repeatObserver.observe(this.$refs.form);
    }
  },
  beforeUnmount() {
    const trigger = this.$refs.trigger;
    trigger?.removeEventListener("shown.bs.dropdown", this.fitDropdown);
    this.repeatMenuElement?.removeEventListener("animationend", this.onRepeatMotionEnd);
    this.repeatMenuElement?.removeEventListener("transitionend", this.onRepeatMotionEnd);
    this.repeatDrawerElement?.removeEventListener("animationend", this.onRepeatMotionEnd);
    window.removeEventListener("resize", this.fitDropdown);
    window.visualViewport?.removeEventListener("resize", this.fitDropdown);
    this.repeatObserver?.disconnect();
    const instance = trigger && Dropdown.getInstance(trigger);
    if (instance) { instance.hide(); instance.dispose(); }
  },
  methods: {
    onRepeatMotionEnd(event) {
      // The user can open recurrence while the task drawer is still
      // arriving. Its final screen position changes without a resize.
      if (event.type === "transitionend" && !["scale", "translate"].includes(event.propertyName)) return;
      if (event.target === this.repeatMenuElement || event.target === this.repeatDrawerElement)
        this.clampRepeatMenu(this.repeatMenuElement);
    },
    fitDropdown() {
      const trigger = this.$refs.trigger, form = this.$refs.form, menu = form?.parentElement;
      if (!trigger || !menu?.classList.contains("show")) return;
      const rect = trigger.getBoundingClientRect(), viewport = window.visualViewport;
      const top = viewport?.offsetTop || 0, bottom = Math.min(innerHeight, top + (viewport?.height || innerHeight));
      const zoom = parseFloat(getComputedStyle(menu.closest(".app-body") || menu).zoom) || Number(menu.currentCSSZoom) || 1;
      const capacity = Math.max(70, Math.floor((Math.max(rect.top - top, bottom - rect.bottom) - 12) / zoom));
      if (zoom > 1.01) menu.style.setProperty("--repeat-layout-zoom", zoom);
      else {
        for (const key of ["--repeat-layout-zoom", "--repeat-fit-x", "--repeat-fit-y"]) menu.style.removeProperty(key);
      }
      const style = getComputedStyle(menu);
      const natural = form.offsetHeight + ["paddingTop","paddingBottom","borderTopWidth","borderBottomWidth"].reduce((a,k)=>a+(parseFloat(style[k])||0),0);
      if (natural > capacity) {
        menu.style.setProperty("--repeat-fit-height", capacity + "px");
        menu.style.setProperty("--repeat-fit-overflow", "auto");
      } else {
        menu.style.removeProperty("--repeat-fit-height");
        menu.style.removeProperty("--repeat-fit-overflow");
      }
      // The menu may grow substantially when a frequency or end rule
      // reveals fields. Recalculate Popper after the new height is painted.
      Dropdown.getInstance(trigger)?.update();
    },
    clampRepeatMenu(menu) {
      if (!menu?.classList.contains("show")) return;
      const zoom = parseFloat(getComputedStyle(menu.closest(".app-body") || menu).zoom) || Number(menu.currentCSSZoom) || 1;
      if (zoom <= 1.01) return;
      const style = menu.style, viewport = window.visualViewport;
      style.setProperty("--repeat-layout-zoom", zoom);
      const top = viewport?.offsetTop || 0, bottom = Math.min(innerHeight, top + (viewport?.height || innerHeight));
      const left = viewport?.offsetLeft || 0, right = Math.min(innerWidth, left + (viewport?.width || innerWidth));
      // The menu motion uses individual CSS scale/translate transitions.
      // Work backwards from its current DOMRect to the unanimated Popper
      // box; overriding these properties mid-transition would itself
      // launch a transition and destabilize the measurement.
      const css = getComputedStyle(menu), r = menu.getBoundingClientRect();
      const scale = css.scale.split(" ").map(Number.parseFloat);
      const sx = scale[0] || 1, sy = scale[1] || sx;
      const [ox = 0, oy = 0] = css.transformOrigin.split(" ").map(Number.parseFloat);
      const translate = css.translate.split(" ").map(Number.parseFloat);
      const tx = translate[0] || 0, ty = translate[1] || 0;
      const popper = css.transform === "none" ? null : new DOMMatrixReadOnly(css.transform);
      const oldX = parseFloat(style.getPropertyValue("--repeat-fit-x")) || 0;
      const oldY = parseFloat(style.getPropertyValue("--repeat-fit-y")) || 0;
      const x = r.left - (oldX + tx + (1 - sx) * (ox - (popper?.m41 || 0))) * zoom;
      const y = r.top - (oldY + ty + (1 - sy) * (oy - (popper?.m42 || 0))) * zoom;
      const width = r.width / sx, height = r.height / sy;
      style.setProperty("--repeat-fit-x", (Math.max(left + 8, Math.min(x, right - 8 - width)) - x) / zoom + "px");
      style.setProperty("--repeat-fit-y", (Math.max(top + 8, Math.min(y, bottom - 8 - height)) - y) / zoom + "px");
    },
    captureLayoutDraft() {
      if (!this.inline && this.$refs.trigger?.getAttribute("aria-expanded") !== "true") return null;
      const form = this.$refs.form, active = document.activeElement;
      if (!form) return null;
      const select = active?.closest(".planner-select")?.querySelector(".planner-select-trigger");
      const focus = form.contains(active) ? select?.id || active.id || (active.matches(".day-of-month") ? "monthDays" : active.matches("input.last-input") ? "count" : "") : "";
      return { repeatingType: this.repeatingType, interval: this.interval, ocurrencesType: this.ocurrencesType,
        ocurrences: this.ocurrences, untilDate: this.untilDate, daysOfMonth: this.daysOfMonth, weekdays: { ...this.weekdays },
        dateDraft: this.$refs.untilField?.captureLayoutDraft() ?? null, focus };
    },
    restoreLayoutDraft(draft) {
      const { focus, dateDraft, ...fields } = draft;
      Object.assign(this, fields, { weekdays: { ...fields.weekdays } });
      if (!this.inline && this.$refs.trigger) Dropdown.getOrCreateInstance(this.$refs.trigger).show();
      this.$nextTick(() => {
        const form = this.$refs.form;
        if (!form?.isConnected || form.closest("[inert]")) return;
        this.fitDropdown();
        if (dateDraft !== null && this.$refs.untilField) { this.$refs.untilField.restoreLayoutDraft(dateDraft); return; }
        const idField = focus ? [...form.querySelectorAll("[id]")].find(el => el.id === focus) : null;
        const field = idField || form.querySelector(focus === "monthDays" ? ".day-of-month" : focus === "count" ? "input.last-input" : "#task-repeat-frequency");
        if (field && !field.disabled) field.focus({ preventScroll: false });
        else if (this.$refs.trigger) this.$refs.trigger.focus({ preventScroll: true });
      });
    },
    hideDropdown() { if (this.$refs.trigger) Dropdown.getInstance(this.$refs.trigger)?.hide(); },
    invalidField(error) { return !this.repeatingEvent && this.formError === error; },
    async done() {
      if (this.formError || this.savingRule) return;
      const rule = this.repeatingEventRule();
      if (!rule) {
        this.hideDropdown();
        this.$emit("repeatingEventSelected", null);
        return;
      }
      const store = this.$store, task = this.todo, date = task.listId;
      const current = store.getters.todoLists[date];
      const expected = taskPosition(current, current?.indexOf(task) ?? -1);
      const reportFailure = () => {
        const error = document.getElementById("taskCompletionSaveError");
        if (error) Toast.getOrCreateInstance(error).show();
      };
      if (!expected) { reportFailure(); return; }
      const sourceSignature = JSON.stringify(current);
      const id = moment().format("x") + "-" + (window.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
      const event = this.generateRepeatingEvent(rule, id);
      this.savingRule = true;
      try {
        await enqueueTaskMutation(store, date, async () => {
          const saved = await repeatingEventRepository.saveDefinition(event, date, {expected, sourceSignature});
          store.commit("updateRepeatingEvent", { key: id, val: event });
          store.commit("addRepeatingEventToDateCache", event);
          store.commit("loadRepeatingEventGeneratedByDate", { key: date, val: saved.markers });
          const live = store.getters.todoLists[date];
          if (JSON.stringify(live) === sourceSignature && live.includes(task)) {
            task.repeatingEvent = id;
            const rows = reuseUnchangedTaskRows(live, saved.list);
            rows[saved.index] = task;
            store.commit("loadTodoLists", {todoListId: date, todoList: rows});
          } else if (live?.includes(task) && task.repeatingEvent == null) {
            // Preserve any more recent optimistic edits. The committed
            // recurrence still belongs to this exact live task.
            task.repeatingEvent = id;
          }
        });
        this.hideDropdown();
        this.$emit("repeatingEventSelected", id, true);
        const dates = [...new Set(store.getters.selectedDates)].filter(day => day !== date);
        const results = await Promise.allSettled(dates.map(day => repeatingEventHelper.syncRecurringDate(day, { $store: store })));
        if (results.some(result => result.status === "rejected")) reportFailure();
      } catch {
        // The transaction rolled everything back. Keep the form and draft
        // open so the user can retry; do not publish a rule or a phantom task.
        reportFailure();
      } finally { this.savingRule = false; }
    },
    async split() {
      if (this.savingRule) return;
      const task = this.todo, listId = task.listId, store = this.$store;
      const rows = store.getters.todoLists[listId], expected = taskPosition(rows, rows?.indexOf(task) ?? -1);
      if (!expected) return;
      this.savingRule = true;
      try {
        await repeatingEventHelper.deleteRecurringSeries(this.repeatingEvent, this, {
          listId, expected, sourceSignature: JSON.stringify(rows),
        });
        this.hideDropdown();
        this.$emit("repeatingEventSelected", null, true);
      } catch {
        const error = document.getElementById("taskCompletionSaveError");
        if (error) Toast.getOrCreateInstance(error).show();
      } finally { this.savingRule = false; }
    },
    repeatingEventRule() {
      if (!this.hasFrequency) return null;

      var ruleOptions = {
        freq: Number(this.repeatingType),
        interval: Number(this.interval),
        dtstart: moment.utc(this.todo.listId, "YYYYMMDD").toDate(),
      };

      if (this.repeatingType == 4) {
        ruleOptions.byweekday = [RRule.MO, RRule.TU, RRule.WE, RRule.TH, RRule.FR];
        ruleOptions.freq = 2;
      }

      if (this.repeatingType == 5) {
        ruleOptions.byweekday = [];
        this.weekdays.mon && ruleOptions.byweekday.push(RRule.MO);
        this.weekdays.tue && ruleOptions.byweekday.push(RRule.TU);
        this.weekdays.wed && ruleOptions.byweekday.push(RRule.WE);
        this.weekdays.thu && ruleOptions.byweekday.push(RRule.TH);
        this.weekdays.fri && ruleOptions.byweekday.push(RRule.FR);
        this.weekdays.sat && ruleOptions.byweekday.push(RRule.SA);
        this.weekdays.sun && ruleOptions.byweekday.push(RRule.SU);
        ruleOptions.freq = 2;
      }

      if (this.repeatingType == 6) {
        const daysOfMonthArray = monthDayValues(this.daysOfMonth);
        ruleOptions.bymonthday = daysOfMonthArray;
        ruleOptions.freq = 1;
      }

      if (this.ocurrencesType == "ocurrences") {
        ruleOptions.count = Number(this.ocurrences);
      } else if (this.ocurrencesType == "untilDate") {
        ruleOptions.until = recurrenceUntilDate(this.untilDate);
      }
      return new RRule(ruleOptions);
    },
    generateRepeatingEvent(rule, repeatingEventId) {
      var todo_data = JSON.parse(JSON.stringify(this.todo));
      todo_data.repeatingEvent = repeatingEventId;
      const rule2 = rrulestr(rule.toString()); //Cloning the rule for some error in the library don't works with original rule
      var re_event = {
        start_date: rule.options.dtstart,
        repeating_rule: rule.toString(),
        type: this.repeatingType,
        ocurrencesType: this.ocurrencesType,
        data: todo_data,
        id: repeatingEventId,
      };

      if (this.ocurrencesType == "ocurrences") {
        re_event.end_date = moment(rule2.all().slice(-1)[0]);
      } else if (this.ocurrencesType == "untilDate") {
        re_event.end_date = rule.options.until;
      } else {
        var date = new Date();
        date.setFullYear(date.getFullYear() + 15);
        re_event.end_date = date;
      }

      return re_event;
    },
    moments: function (date) {
      return moment(date);
    },
  },
  watch: {
    repeatingEvent: { immediate: true, handler(newVal) {
      let re = this.$store.getters.repeatingEventList[newVal];
      this.weekdays = { mon: false, tue: false, wed: false, thu: false, fri: false, sat: false, sun: false };
      if (re) {
        const rule = rrulestr(re.repeating_rule);
        const fields = recurrenceRuleFields(rule, re.type);
        this.repeatingType = fields.frequency;
        this.interval = rule.options.interval;
        this.ocurrences = rule.options.count;
        this.ocurrencesType = re.ocurrencesType;
        this.untilDate = fields.untilDate;
        this.weekdays = fields.weekdays;
        this.daysOfMonth = fields.monthDays;
      } else {
        this.repeatingType = "";
        this.ocurrencesType = "";
        this.daysOfMonth = "";
        this.interval = 1;
        this.untilDate = "";
        this.ocurrences = null;
        this.untilDate = null;
      }
    } },
  },
  computed: {
    hasFrequency() { return this.repeatingType !== "" && this.repeatingType != null; },
    startDate() { return moment(this.todo?.listId, "YYYYMMDD", true).format("YYYY-MM-DD"); },
    weekdayOptions() { return ["mon","tue","wed","thu","fri","sat","sun"].map((key,i) => {
      const day = moment().isoWeekday(i + 1).locale(this.language);
      return { key, short: day.format("ddd"), full: day.format("dddd") };
    }); },
    formError() { return recurrenceFormError({ frequency: this.repeatingType, interval: this.interval,
      weekdays: this.weekdays, monthDays: this.daysOfMonth, endType: this.ocurrencesType, count: this.ocurrences,
      untilDate: this.untilDate, startDate: this.startDate }); },
    frequencies() { return recurringOptions(this.$t, { value: "", label: this.$t("todoDetails.noRepeat") }); },
    endOptions() {
      return [["", "indefinitely"], ["ocurrences", "occurrences"], ["untilDate", "untilDate"]].map(([value, name]) =>
        ({ value, label: this.$t("todoDetails." + name) }));
    },
    language: function () {
      return this.$store.getters.config.language;
    },
  },
};
</script>

<style scoped lang="scss">
.task-repeat-trigger {
  appearance: none; display: grid; place-items: center;
  width: 36px; height: 36px; min-width: 36px; padding: 0;
  border: 1px solid transparent; border-radius: 50%;
  background: transparent; color: inherit; cursor: pointer;
}
.task-repeat-trigger i { font-size: 19px; line-height: 1; }
.task-repeat-trigger:hover, .task-repeat-trigger[aria-expanded="true"] {
  background: var(--week-petal, rgba(128,128,128,.16));
}
.task-repeat-trigger:focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
@media (pointer: coarse) { .task-repeat-trigger { min-width: 44px; width: 44px; height: 44px; } }

@import "/src/assets/style/globalVars.scss";

.header-menu-icons {
  margin-left: 6px;
  @include btn-icon;
}

.repeating-event-dropdown {
  margin-left: calc(-80px + var(--repeat-fit-x, 0px)) !important;
  width: min(330px, calc(100vw / var(--repeat-layout-zoom, 1) - 32px));
  max-block-size: var(--repeat-fit-height, none);
  overflow-y: var(--repeat-fit-overflow, visible);
  overscroll-behavior: contain;
}
.repeating-event-dropdown[style*="--repeat-layout-zoom"] {
  margin-top: var(--repeat-fit-y, 0px) !important;
}

.re-input {
  margin-top: 10px;
  font-size: 15px;
}

.counter {
  width: 60px;
  border: none;
  border-bottom: 1px solid #ced4da;
  border-radius: unset;
  padding: unset;
}

.last-input {
  border: none;
  border-bottom: 1px solid #ced4da;
  border-radius: unset;
  padding: 5px;
}

.form-control:focus,
.form-select:focus {
  box-shadow: unset;
}

.dark-theme input {
  background-color: #21262d;
  color: #c9d1d9;
  border-bottom: 1px solid #464647;
}

.dark-theme .day-of-month {
  background-color: #15161e;
  border: 1px solid #464647;
}

.day-of-month::placeholder {
  color: #9b9b9b;
}

.dark-theme .day-of-month::placeholder {
  color: #838383;
}

.weekDays-selector { border: 0; padding: 0; min-width: 0; }
.weekDays-selector legend { float: none; width: auto; color: var(--week-muted, #53677a); font-size: 13px; margin: 0 0 5px; }
.weekday-grid { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); gap: 3px; }
.weekday-grid label {
  border-radius: 9px; background: var(--week-petal, #eaecef); color: var(--week-onPetal, #26394b);
  min-height: 38px; min-width: 0; display: grid; place-items: center; cursor: pointer; font-size: 12px;
}
.weekday-grid input:focus-visible + label { outline: 2px solid var(--week-primary, #377295); outline-offset: 2px; }
.weekday-grid input:disabled + label { cursor: default; opacity: .65; }
.weekday-grid input:checked + label { background: var(--week-primary, #377295); color: var(--week-onPrimary, white); font-weight: 650; }
.repeat-error { font-size: 12px; margin: 8px 0 0; color: var(--bs-danger-text-emphasis, #b34848); }
@media (max-width: 420px) {
  .repeat-inline .weekday-grid { grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; }
  .repeat-inline .weekday-grid label { min-height: 44px; }
}
/* Give the contemporary phone editor's native inputs and save action
   the same finger-sized target as its custom selectors. Classic stays
   exactly as it was. */
#app-container:is([data-background-family="glass"], [data-background-family="m3e"]) #toDoModal.narrow-task .repeat-inline {
  .re-form-row > button, .form-control, .weekday-grid label { min-height: 44px; }
}

</style>
