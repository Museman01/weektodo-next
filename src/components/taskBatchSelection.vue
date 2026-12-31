<template>
  <slot name="entry" :can-start="enabled && !active && tasks.some(eligible)" :begin="begin" />
  <div v-if="enabled && (active || (!menuEntry && tasks.some(eligible)))" class="batch-controls" :class="{ 'batch-controls-active': active }" @keydown.esc.stop="cancel">
    <button v-if="!active" ref="start" type="button" class="batch-button batch-start" @click="begin"><i class="bi-check2-square" aria-hidden="true"></i>{{ $t("batch.select") }}</button>
    <form v-else class="batch-form app-state-in" @submit.prevent="move">
      <div class="batch-selection-tools">
        <span role="status" aria-atomic="true">{{ $t("batch.count", { count: indexes.length }) }}</span>
        <button ref="selectPending" type="button" class="batch-button" :aria-disabled="!canSelectPending || pending ? 'true' : undefined" @click="selectAllPending">{{ $t("batch.selectPending") }}</button>
        <button type="button" class="batch-button" :aria-disabled="!indexes.length || pending ? 'true' : undefined" @click="clearSelection">{{ $t("batch.clear") }}</button>
      </div>
      <planner-date-field :id="'batch-date-' + id" ref="dateInput" v-model="date"
        :label="$t('batch.destination')" :disabled="pending"
        :invalid="sameDate" :described-by="sameDate ? 'batch-same-date-' + id : undefined" />
      <button type="button" class="batch-button" :disabled="pending" @click="pickNextMonday">{{ $t("batch.nextMonday") }}</button>
      <button type="submit" class="batch-button" :disabled="pending || !indexes.length || !validDate">{{ $t("batch.move") }}</button>
      <button type="button" class="batch-button" :disabled="pending" @click="cancel">{{ $t("batch.cancel") }}</button>
      <p v-if="sameDate" :id="'batch-same-date-' + id" class="batch-date-error" role="status">{{ $t("batch.sameDate") }}</p>
      <p v-if="error" role="alert">{{ $t("batch.failed") }}</p>
    </form>
  </div>
  <slot :active="enabled && active" :is-selected="isSelected" :toggle="toggle" :eligible="eligible" :pending="pending" :cancel="cancel"
    :press-start="pressStart" :press-move="pressMove" :press-end="pressEnd" :detail-click="detailClick" />
</template>

<script>
import moment from "moment";
import { toRaw } from "vue";
import plannerDateField from "./plannerDateField.vue";
import repository from "../repositories/toDoListRepository";
import notifications from "../helpers/notifications";
import tasksHelper from "../helpers/tasksHelper";
import { taskUndo, taskUndoInProgress, requestUndoEditorDraft } from "../helpers/taskUndo.js";
import { waitForTaskMutations } from "../helpers/taskMutationQueue.mjs";
import { reuseUnchangedTaskRows } from "../helpers/taskUndoPlan.mjs";

export default {
  components: { plannerDateField },
  props: { id: String, tasks: { type: Array, required: true }, enabled: Boolean, menuEntry: Boolean, mobile: Boolean },
  emits: ["return-focus"],
  data: () => ({ active: false, selected: [], date: "", pending: false, error: false, press: null }),
  computed: {
    // Keep selection membership constant-time for large lists. toRaw matches
    // Vue's array identity semantics if a task is passed as a reactive proxy.
    selectedSet() { return new Set(this.selected.map(task => toRaw(task))); },
    indexes() {
      const indexes = [], selected = this.selectedSet;
      for (let i = 0; i < this.tasks.length; i++) {
        const task = this.tasks[i];
        if (this.eligible(task) && selected.has(toRaw(task))) indexes.push(i);
      }
      return indexes;
    },
    canSelectPending() { return this.tasks.some(task => this.eligible(task) && !task.checked && !this.isSelected(task)); },
    sameDate() { return !!this.date && this.date.replaceAll("-", "") === this.id; },
    validDate() {
      return moment(this.date, "YYYY-MM-DD", true).isValid() && !this.sameDate;
    },
  },
  watch: {
    id() { this.reset(); },
    enabled(on) { if (!on) this.reset(); },
  },
  mounted() { document.addEventListener("scroll", this.pressEnd, true); },
  beforeUnmount() {
    this.pressEnd();
    this.clearReleaseGuard();
    document.removeEventListener("scroll", this.pressEnd, true);
  },
  methods: {
    pressStart(event, task) {
      this.pressEnd();
      if (!event.isPrimary) return;
      if (!this.enabled || this.active || this.pending || !this.eligible(task) ||
          event.pointerType !== "touch") return;
      const target = event.currentTarget;
      const timer = setTimeout(() => {
        this.pressEnd();
        if (!target.isConnected || !this.enabled || this.active || this.pending ||
            !this.tasks.includes(task) || !this.eligible(task)) return;
        this.guardReleaseClick();
        // Opening the toolbar during a touch must not scroll to its first button.
        this.begin(false, target);
        this.toggle(task);
      }, 500);
      this.press = { id: event.pointerId, x: event.clientX, y: event.clientY, timer };
      document.addEventListener("pointerdown", this.pressAdditionalPointer, true);
      document.addEventListener("pointermove", this.pressMove, true);
      document.addEventListener("pointerup", this.pressPointerEnd, true);
      document.addEventListener("pointercancel", this.pressPointerEnd, true);
      document.addEventListener("lostpointercapture", this.pressPointerEnd, true);
      document.addEventListener("visibilitychange", this.pressEnd);
      window.addEventListener("blur", this.pressEnd);
    },
    pressAdditionalPointer(event) {
      if (this.press && event.pointerId !== this.press.id) this.pressEnd();
    },
    pressMove(event) {
      const press = this.press;
      if (press && (press.id !== event.pointerId || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10)) {
        this.pressEnd();
      }
    },
    pressPointerEnd(event) {
      if (this.press?.id === event.pointerId) this.pressEnd();
    },
    pressEnd() {
      if (!this.press) return;
      clearTimeout(this.press.timer);
      this.press = null;
      document.removeEventListener("pointerdown", this.pressAdditionalPointer, true);
      document.removeEventListener("pointermove", this.pressMove, true);
      document.removeEventListener("pointerup", this.pressPointerEnd, true);
      document.removeEventListener("pointercancel", this.pressPointerEnd, true);
      document.removeEventListener("lostpointercapture", this.pressPointerEnd, true);
      document.removeEventListener("visibilitychange", this.pressEnd);
      window.removeEventListener("blur", this.pressEnd);
    },
    // Opening the toolbar can move the original row. A touch's eventual
    // compatibility click may land on a different row or even a toolbar
    // button. Consume only the click belonging to that already-handled
    // gesture; a new pointerdown (including the next intentional tap)
    // removes the guard before that new gesture can produce its click.
    guardReleaseClick() {
      this.clearReleaseGuard();
      document.addEventListener("click", this.consumeReleaseClick, true);
      document.addEventListener("pointerdown", this.clearReleaseGuard, true);
    },
    clearReleaseGuard() {
      document.removeEventListener("click", this.consumeReleaseClick, true);
      document.removeEventListener("pointerdown", this.clearReleaseGuard, true);
    },
    consumeReleaseClick(event) {
      if (event.detail <= 0) return; // keyboard/assistive activation still works
      this.clearReleaseGuard();
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    detailClick(event, task, open) {
      if (this.enabled && this.active) {
        this.toggle(task);
      } else {
        open();
      }
    },
    eligible(task) { return task.repeatingEvent == null; },
    isSelected(task) { return this.selectedSet.has(toRaw(task)); },
    pickNextMonday() { this.date = moment(this.id, "YYYYMMDD").startOf("isoWeek").add(1, "week").format("YYYY-MM-DD"); },
    begin(focus = true, origin = null) {
      this.mobilePressOrigin = this.mobile && origin ? origin : null;
      this.active = true;
      this.date = moment(this.id, "YYYYMMDD").add(1, "day").format("YYYY-MM-DD");
      if (focus === false) return;
      this.$nextTick(() => {
        if (this.canSelectPending) this.$refs.selectPending?.focus();
        else this.$refs.dateInput?.focus();
      });
    },
    mobileReturnAnchor() {
      if (!this.mobilePressOrigin) return null;
      const section = this.mobilePressOrigin.closest(".phone-tasks") || document.querySelector(".phone-tasks");
      if (section?.dataset.taskListId !== this.id) return null;
      const toolbar = section.querySelector(".batch-controls-active");
      const top = Math.max(0, toolbar?.getBoundingClientRect().bottom || 0);
      const bottom = section.closest(".phone-planner")?.querySelector(".phone-bottom")?.getBoundingClientRect().top ?? innerHeight;
      const rows = [...section.querySelectorAll(".phone-task-detail")].filter(row => {
        const rect = row.getBoundingClientRect();
        return row.isConnected && !row.disabled && !row.closest("[inert], details:not([open])") && rect.top >= top && rect.bottom <= bottom;
      });
      const target = rows.includes(this.mobilePressOrigin) ? this.mobilePressOrigin : rows[0];
      return target ? { target, top: target.getBoundingClientRect().top, id: this.id } : { id: this.id };
    },
    returnFocus(anchor = null) {
      this.$nextTick(() => {
        if (this.menuEntry) this.$emit("return-focus");
        else if (this.mobile && anchor && this.id === anchor.id) {
          const section = document.querySelector(".phone-tasks");
          if (section?.dataset.taskListId !== anchor.id) return;
          const target = anchor.target;
          if (target?.isConnected && !target.disabled && !target.closest("[inert], details:not([open])") && target.getClientRects().length) {
            // Removing the expanded toolbar must not send a long-list user
            // to Select tasks at the top of the page.
            window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top - anchor.top, behavior: "instant" });
            target.focus({ preventScroll: true });
          } else {
            const bottom = document.querySelector(".phone-bottom")?.getBoundingClientRect().top ?? innerHeight;
            const visible = [...section.querySelectorAll(".phone-task-detail")].find(row => {
              const rect = row.getBoundingClientRect();
              return !row.disabled && !row.closest("[inert], details:not([open])") && rect.top >= 0 && rect.bottom <= bottom && row.getClientRects().length;
            });
            (visible || section.querySelector(".phone-section-title h2"))?.focus({ preventScroll: true });
          }
        } else this.$refs.start?.focus();
      });
    },
    reset() { this.pressEnd(); this.clearReleaseGuard(); this.mobilePressOrigin = null; this.active = false; this.selected = []; this.error = false; },
    cancel() {
      if (this.pending) return;
      const anchor = this.mobileReturnAnchor();
      this.reset();
      this.returnFocus(anchor);
    },
    selectAllPending() {
      if (this.pending || !this.canSelectPending) return;
      this.selected = this.tasks.filter(task => this.eligible(task) && (!task.checked || this.isSelected(task)));
    },
    clearSelection() {
      if (!this.pending) this.selected = [];
    },
    toggle(task) {
      if (this.pending || !this.eligible(task)) return;
      this.selected = this.isSelected(task) ? this.selected.filter(item => toRaw(item) !== toRaw(task)) : [...this.selected, task];
    },
    apply(changes) {
      for (const [id, tasks] of Object.entries(changes)) {
        this.$store.commit("loadTodoLists", {
          todoListId: id,
          todoList: reuseUnchangedTaskRows(this.$store.getters.todoLists[id], tasks),
        });
      }
      for (const id of Object.keys(changes)) notifications.refreshDayNotifications(this, id);
    },
    async move() {
      if (this.pending || !this.indexes.length || !this.validDate) return;
      this.pending = true;
      this.error = false;
      try {
        const reorder = () => this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined;
        const result = await repository.moveBatch(this.id, this.date.replaceAll("-", ""), this.indexes, JSON.stringify(this.tasks), reorder());
        const anchor = this.mobileReturnAnchor();
        this.apply(result.changes);
        taskUndo.value = { label: "batch.moved", restore: async () => {
          if (taskUndoInProgress.value) return false;
          taskUndoInProgress.value = true;
          try {
            await waitForTaskMutations(this.$store, [result.undo.from, result.undo.to]);
            const request = requestUndoEditorDraft(result.undo.to);
            if (!request) return false;
            const restored = await repository.undoBatch(result.undo, reorder(), request.editor);
            this.apply(restored.changes);
            return true;
          } finally { taskUndoInProgress.value = false; }
        } };
        this.reset();
        this.returnFocus(anchor);
      } catch {
        this.error = true;
      } finally {
        this.pending = false;
      }
    },
  },
};
</script>

<style scoped>
.batch-controls { margin-block: 4px 8px; color: inherit; }
.batch-button.batch-start { display: inline-flex; align-items: center; gap: 7px; min-height: 44px; padding-inline: 13px; color: var(--week-primary, #377295); font-weight: 600; }
.batch-form { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.batch-selection-tools { display: flex; flex: 1 0 100%; gap: 6px; align-items: center; flex-wrap: wrap; min-width: 0; }
.batch-selection-tools [role="status"] { font-weight: 600; }
.batch-button[aria-disabled="true"] { opacity: .52; cursor: default; }
.batch-form p { margin: 0; width: 100%; }
.batch-date-error { color: var(--bs-danger-text-emphasis, #b34848); font-size: 13px; line-height: 1.4; }
.batch-button, input {
  border: 1px solid var(--week-line, #8796a3); border-radius: 8px;
  background: transparent; color: inherit; padding: 3px 8px; min-height: 32px;
}
.batch-button:focus-visible, input:focus-visible { outline: 2px solid var(--week-primary, #377295); }
.dark-theme input { color-scheme: dark; }
@media (pointer: coarse) { .batch-button, input { min-height: 44px; } }
</style>
