<template>
  <dialog ref="dialog" class="quick-add app-native-dialog" :class="{ 'quick-add-mobile': mobile, 'quick-add-zoomed': desktopZoom > 1.01 }" :style="{ '--quick-layout-zoom': desktopZoom }" aria-labelledby="quick-add-heading" @cancel.prevent="cancelFromKeyboard" @click.self="cancelBackdrop">
    <form class="quick-add-panel" :aria-busy="busy" @submit.prevent="save(false)" @keydown.capture="guardComposingKey" @keydown.esc="escapeEditor"
      @compositionstart.capture="composing = true" @compositionend.capture="composing = false">
      <header class="quick-add-header">
        <h2 id="quick-add-heading">{{ $t("quickAdd.heading") }}</h2>
        <button type="button" class="quick-add-close" :aria-label="$t('quickAdd.close')" :disabled="busy" @click="cancel">
          <i class="bi-x-lg" aria-hidden="true"></i>
        </button>
      </header>
      <label for="quick-add-title" class="visually-hidden">{{ $t("quickAdd.title") }}</label>
      <input ref="title" id="quick-add-title" class="quick-add-title" v-model="raw" :placeholder="$t('quickAdd.placeholder')"
        :disabled="busy" autocomplete="off" enterkeyhint="done" autofocus @keydown="continueFromTitle" />
      <div class="quick-add-destination">
        <label for="quick-add-destination" :class="{ 'visually-hidden': mobile }">{{ $t("quickAdd.destination") }}</label>
        <planner-select ref="destinationPicker" id="quick-add-destination" :label="$t('quickAdd.destination')"
          :model-value="destinationValue" :options="destinationOptions" :disabled="busy"
          :leading-icon="mobile ? (date ? 'bi-calendar3' : 'bi-list-task') : ''"
          @update:model-value="chooseDestination" />
      </div>
      <div class="quick-add-chips" role="group" :aria-label="$t('quickAdd.schedule')">
        <div class="quick-add-chip" :class="{ 'has-value': date, 'is-active': activeEditor === 'date' }">
          <button ref="dateButton" type="button" :disabled="busy" :aria-expanded="activeEditor === 'date'"
            :aria-controls="activeEditor === 'date' ? 'quick-add-date-editor' : undefined" @click="toggleEditor('date')">
            <i :class="date ? 'bi-calendar-event' : 'bi-calendar-plus'" aria-hidden="true"></i>
            {{ date ? dateLabel : $t("quickAdd.date") }}
          </button>
          <button v-if="date" type="button" class="quick-add-chip-clear" :disabled="busy" :aria-label="$t('quickAdd.clearDate')" @click="clear('date')">
            <i class="bi-x" aria-hidden="true"></i>
          </button>
        </div>
        <div class="quick-add-chip" :class="{ 'has-value': time, 'is-active': activeEditor === 'time' }">
          <button ref="timeButton" type="button" :disabled="busy" :aria-expanded="activeEditor === 'time'"
            :aria-controls="activeEditor === 'time' ? 'quick-add-time-editor' : undefined" @click="toggleEditor('time')">
            <i class="bi-clock" aria-hidden="true"></i>{{ time || $t("quickAdd.time") }}
          </button>
          <button v-if="time" type="button" class="quick-add-chip-clear" :disabled="busy" :aria-label="$t('quickAdd.clearTime')" @click="clear('time')">
            <i class="bi-x" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div ref="editorSlot" class="quick-add-editor-slot" :class="{ 'quick-add-editor-slot--empty': !activeEditor }">
        <div v-if="activeEditor === 'date' || retiringEditors.date" ref="dateShell" class="quick-add-editor-content"
          :class="{ 'quick-editor-leave-active': activeEditor !== 'date' }" :inert="activeEditor !== 'date'" :aria-hidden="activeEditor !== 'date' ? 'true' : undefined">
          <planner-calendar ref="dateEditor" id="quick-add-date-editor" inline
            :model-value="calendarDate" :week-starts-on="$store.getters.config.weekStartOnMonday ? 1 : 0"
            @update:model-value="chooseCalendarDate" @dismiss="dismissDateEditor" />
        </div>
        <div v-if="activeEditor === 'time' || retiringEditors.time" ref="timeShell" class="quick-add-editor-content"
          :class="{ 'quick-editor-leave-active': activeEditor !== 'time' }" :inert="activeEditor !== 'time'" :aria-hidden="activeEditor !== 'time' ? 'true' : undefined">
          <quick-time-picker :key="timeSession" :time="time || ''" :disabled="busy"
            @choose="choose('time', $event)" />
        </div>
      </div>
      <p v-if="destinationUnavailable" class="quick-add-error" role="alert">{{ $t("quickAdd.destinationUnavailable") }}</p>
      <p v-else-if="error" class="quick-add-error" role="alert">{{ $t("quickAdd.error") }}</p>
      <p v-else-if="parsed.ambiguousDate || parsed.ambiguousTime" class="quick-add-hint" role="status">{{ $t("quickAdd.ambiguous") }}</p>
      <p v-else-if="protectedDismiss" class="quick-add-hint" role="status">{{ $t("quickAdd.draftKept") }}</p>
      <p v-else-if="continuedFeedback && !raw.trim()" class="quick-add-hint quick-add-saved" role="status">{{ continuedFeedback }}</p>
      <p v-else-if="!literalEntry" class="quick-add-hint">{{ $t("quickAdd.hint") }}</p>
      <footer class="quick-add-actions">
        <button type="button" class="quick-add-continue" :disabled="busy || !parsed.title || destinationUnavailable"
          :title="$t('quickAdd.addAndContinue') + ' (' + modifier + '+Enter)'" aria-keyshortcuts="Control+Enter Meta+Enter" @click="save(true)">
          {{ $t("quickAdd.addAndContinue") }}
        </button>
        <button type="submit" class="quick-add-submit" :disabled="busy || !parsed.title || destinationUnavailable">
          {{ $t(busy ? "quickAdd.saving" : "quickAdd.add") }}
        </button>
      </footer>
    </form>
  </dialog>
</template>

<script>
import quickTimePicker from "./quickTimePicker.vue";
import plannerCalendar from "./plannerCalendar.vue";
import plannerSelect from "./plannerSelect.vue";
import { dayAt, keyOf } from "../helpers/calendarGrid.mjs";
import { nextTick } from "vue";
import { allowsMotion } from "../helpers/uiMotion.mjs";
import { captureViewport } from "../helpers/captureViewport.mjs";
import { closeNativeDialog, cancelNativeDialogExit } from "../helpers/nativeDialogMotion.mjs";
import { inboxId, captureDestination } from "../helpers/quickCapture.mjs";
import { parseQuickAdd, stripQuickAddTokens } from "../helpers/quickAdd.mjs";

export default {
  name: "quickAdd",
  components: { quickTimePicker, plannerCalendar, plannerSelect },
  props: {
    visible: Boolean,
    mobile: Boolean,
    busy: Boolean,
    error: Boolean,
    continuedFeedback: { type: String, default: "" },
    captureRevision: { type: Number, default: 0 },
    modifier: { type: String, default: "Ctrl" },
    context: { type: Object, default: () => ({}) },
    lists: { type: Array, default: () => [] },
  },
  emits: ["submit", "cancel", "destination-change"],
  data: () => ({
    desktopZoom: 1, raw: "", literalEntry: false, inboxId, undatedListId: inboxId, destinationOverride: null, timeOverride: null, activeEditor: "", retiringEditors: { date: false, time: false }, timeSession: 0, composing: false, submitted: false, protectedDismiss: false, now: new Date(),
  }),
  computed: {
    parsed() {
      // Desktop inline entry is literal. A device layout change must not
      // reinterpret its words as a new destination or time.
      return this.literalEntry ? { title: this.raw.trim(), date: null, time: null,
        dateToken: null, timeToken: null, ambiguousDate: false, ambiguousTime: false } : parseQuickAdd(this.raw, this.now);
    },
    destination() { return captureDestination(this.context, this.parsed.date, this.destinationOverride); },
    customLists() { return this.lists.filter(list => list.listId !== inboxId); },
    destinationValue() { return this.date ? "date:" : "list:" + this.destination.listId; },
    destinationUnavailable() {
      return !this.date && this.destination.listId !== inboxId &&
        !this.customLists.some(list => list.listId === this.destination.listId);
    },
    destinationOptions() {
      // Keep an explicit missing destination rather than displaying Inbox
      // while the underlying draft still refers to the deleted list.
      return [{ value: "list:" + inboxId, label: this.$t("quickAdd.inbox") },
        ...(this.destinationUnavailable ? [{ value: this.destinationValue, label: this.$t("quickAdd.unavailableList") }] : []),
        ...this.customLists.map(list => ({ value: "list:" + list.listId, label: list.listName })),
        { value: "date:", label: this.date ? this.dateLabel : this.$t("quickAdd.date") }];
    },
    date() { return this.destination.date; },
    time() { return this.timeOverride || this.parsed.time; },
    calendarDate() {
      if (!this.date) return null;
      const [year, month, day] = this.date.split("-").map(Number);
      return dayAt(year, month - 1, day);
    },
    dateLabel() {
      if (!this.date) return "";
      const [year, month, day] = this.date.split("-").map(Number);
      return new Intl.DateTimeFormat(this.$i18n.locale === "zh_cn" ? "zh-CN" : "en", {
        year: this.now.getFullYear() === year ? undefined : "numeric", month: "short", day: "numeric", weekday: "short",
      }).format(new Date(year, month - 1, day, 12));
    },
  },
  mounted() { this.syncDialog(); },
  beforeUnmount() {
    cancelNativeDialogExit(this.$refs.dialog);
    this.editorMotion?.cancel();
    this.resetEditorPaints();
    this.stopViewportTracking();
  },
  watch: {
    raw() { this.protectedDismiss = false; },
    destinationValue() { if (this.visible) this.$emit("destination-change"); },
    visible() { this.syncDialog(); },
    mobile() { if (this.visible) this.updateDesktopZoom(); },
    async error(value) {
      if (!value) return;
      await nextTick();
      if (this.visible && this.$refs.dialog?.open && !this.busy) {
        this.$refs.dialog.scrollTop = 0;
        this.$refs.title?.focus({ preventScroll: true });
      }
    },
    async captureRevision() {
      if (!this.visible || !this.$refs.dialog?.open) return;
      // The parent only advances this revision after a successful save.
      // Restore the opening context and clear per-task choices, not the dialog.
      this.$refs.destinationPicker?.close(false);
      this.resetDraft();
      await nextTick();
      if (this.visible && this.$refs.dialog?.open && !this.busy) {
        this.$refs.dialog.scrollTop = 0;
        this.$refs.title?.focus({ preventScroll: true });
      }
    },
  },
  methods: {
    updateDesktopZoom() {
      const root = this.$refs.dialog?.closest(".app-body");
      this.desktopZoom = !this.mobile && root ? Number(root.currentCSSZoom) || parseFloat(getComputedStyle(root).zoom) || 1 : 1;
    },
    updateCaptureViewport() {
      const dialog = this.$refs.dialog;
      if (!dialog) return;
      const viewport = window.visualViewport;
      const usable = captureViewport(window.innerHeight, viewport?.height, viewport?.offsetTop);
      dialog.style.setProperty("--quick-viewport-height", usable.height + "px");
      dialog.style.setProperty("--quick-viewport-bottom", usable.bottom + "px");
    },
    startViewportTracking() {
      this.updateCaptureViewport();
      if (this.trackingViewport) return;
      this.trackingViewport = true;
      window.addEventListener("resize", this.updateCaptureViewport);
      window.visualViewport?.addEventListener("resize", this.updateCaptureViewport);
      window.visualViewport?.addEventListener("scroll", this.updateCaptureViewport);
    },
    stopViewportTracking() {
      if (!this.trackingViewport) return;
      this.trackingViewport = false;
      window.removeEventListener("resize", this.updateCaptureViewport);
      window.visualViewport?.removeEventListener("resize", this.updateCaptureViewport);
      window.visualViewport?.removeEventListener("scroll", this.updateCaptureViewport);
    },
    async syncDialog() {
      const dialog = this.$refs.dialog;
      if (!dialog) return;
      if (!this.visible) {
        this.stopViewportTracking();
        this.editorRequest = (this.editorRequest || 0) + 1;
        this.editorMotion?.cancel();
        this.editorMotion = null;
        this.resetEditorPaints();
        this.$refs.destinationPicker?.close(false);
        if (dialog.open) await closeNativeDialog(dialog);
        return;
      }
      cancelNativeDialogExit(dialog);
      if (dialog.open) return;
      this.resetDraft(true);
      this.updateDesktopZoom();
      await nextTick();
      if (this.visible && dialog.isConnected && !dialog.open) {
        this.startViewportTracking();
        dialog.showModal();
        dialog.scrollTop = 0;
        this.$refs.title?.focus({ preventScroll: true });
        const state = this.context.inlineDraft;
        if (this.literalEntry && state?.start != null) this.$refs.title?.setSelectionRange(state.start, state.end, state.direction || "none");
      }
    },
    resetDraft(useInlineDraft = false) {
      this.editorRequest = (this.editorRequest || 0) + 1;
      this.editorMotion?.cancel();
      this.editorMotion = null;
      this.resetEditorPaints();
      this.literalEntry = useInlineDraft && !!this.context.inlineDraft;
      this.raw = this.literalEntry ? this.context.inlineDraft.text : "";
      this.destinationOverride = this.timeOverride = null;
      this.undatedListId = this.context.listId || inboxId;
      this.activeEditor = "";
      this.composing = this.submitted = this.protectedDismiss = false;
      this.now = new Date();
    },
    toggleEditor(kind) {
      this.resizeEditor(() => { this.activeEditor = this.activeEditor === kind ? "" : kind; });
    },
    async resizeEditor(update) {
      const slot = this.$refs.editorSlot;
      const zoom = Number(slot?.currentCSSZoom) || (slot ? parseFloat(getComputedStyle(slot.closest(".app-body") || slot).zoom) : 1) || 1;
      const start = slot?.getBoundingClientRect().height / zoom;
      const request = this.editorRequest = (this.editorRequest || 0) + 1;
      const snapshot = this.freezeEditorPaints();
      const previous = this.activeEditor;
      update();
      const kind = this.activeEditor;
      const reversing = kind && this.retiringEditors[kind];
      if (kind !== previous) {
        if (previous) this.retiringEditors[previous] = true;
        if (kind) {
          this.retiringEditors[kind] = false;
          if (kind === "time") this.timeSession++;
        }
      }
      await nextTick();
      if (request !== this.editorRequest || !slot?.isConnected) return;
      if (kind === "date" && reversing) this.$refs.dateEditor?.resetInlineDraft();
      this.paintEditorShells(snapshot);
      this.editorMotion?.cancel();
      this.editorMotion = null;
      const end = slot.getBoundingClientRect().height / zoom;
      if (!allowsMotion() || !slot.animate || !this.$refs.dialog?.open || Math.abs(end - start) < 1) return;
      const animation = slot.animate([{ height: start + "px" }, { height: end + "px" }],
        { duration: 255, easing: "cubic-bezier(.22,.68,.32,1)" });
      this.editorMotion = animation;
      const finish = () => { if (this.editorMotion === animation) this.editorMotion = null; };
      animation.finished.then(finish, finish);
    },
    resetEditorPaints() {
      if (!this.editorPaints) this.editorPaints = new Map();
      for (const [kind,record] of this.editorPaints) {
        this.editorPaints.delete(kind);
        record.animations.forEach(a => a.cancel());
      }
      for (const kind of ["date","time"]) {
        const el = this.$refs[kind + "Shell"];
        el?.style.removeProperty("opacity");
        el?.style.removeProperty("translate");
        this.retiringEditors[kind] = false;
      }
    },
    freezeEditorPaints() {
      if (!this.editorPaints) this.editorPaints = new Map();
      const snapshot = {};
      // Read the current composited paint synchronously, before Vue updates
      // or cancels a prior animation. A slow frame cannot restart at zero.
      for (const kind of ["date","time"]) {
        const el = this.$refs[kind + "Shell"];
        if (!el) continue;
        const css = getComputedStyle(el);
        const opacity = Number(css.opacity), y = parseFloat(css.translate.split(" ")[1]) || 0;
        snapshot[kind] = { opacity, y };
        el.style.opacity = String(opacity);
        el.style.translate = "0px " + y + "px";
        const record = this.editorPaints.get(kind);
        if (record) {
          this.editorPaints.delete(kind);
          record.animations.forEach(a => a.cancel());
        }
      }
      return snapshot;
    },
    paintEditorShells(snapshot) {
      for (const kind of ["date","time"]) {
        const el = this.$refs[kind + "Shell"];
        if (!el) continue;
        const open = this.activeEditor === kind;
        if (!open && !snapshot[kind]) {
          this.retiringEditors[kind] = false;
          continue;
        }
        const from = snapshot[kind] || { opacity: 0, y: -6 };
        const to = open ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 };
        const finish = () => {
          if (open) {
            el.style.removeProperty("opacity");
            el.style.removeProperty("translate");
          } else {
            el.style.opacity = "0";
            this.retiringEditors[kind] = false;
          }
        };
        if (!allowsMotion() || typeof el.animate !== "function" || !this.$refs.dialog?.open) { finish(); continue; }
        // Independently keep the existing opacity/travel timings; shorten an
        // actual reversal according to how far the live paint has travelled.
        el.style.opacity = String(from.opacity);
        el.style.translate = "0px " + from.y + "px";
        const animations = [
          el.animate([{opacity: from.opacity}, {opacity: to.opacity}],
            {duration: Math.max(40,190*Math.abs(to.opacity-from.opacity)), easing: "ease", fill: "both"}),
          el.animate([{translate:"0px "+from.y+"px"},{translate:"0px "+to.y+"px"}],
            {duration: Math.max(40,235*Math.abs(to.y-from.y)/6), easing: "cubic-bezier(.22,.68,.32,1)", fill: "both"})
        ];
        const record = {animations};
        this.editorPaints.set(kind,record);
        Promise.allSettled(animations.map(a=>a.finished)).then(() => {
          if (this.editorPaints.get(kind) !== record) return;
          this.editorPaints.delete(kind);
          el.style.opacity = String(to.opacity);
          el.style.translate = "0px " + to.y + "px";
          animations.forEach(a=>a.cancel());
          finish();
        });
      }
    },
    escapeEditor(event) {
      const kind = this.activeEditor;
      if (!kind || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      this.resizeEditor(() => { this.activeEditor = ""; });
      nextTick(() => this.$refs[kind + "Button"]?.focus({ preventScroll: true }));
    },
    dismissDateEditor() {
      this.resizeEditor(() => { this.activeEditor = ""; });
      nextTick(() => this.$refs.dateButton?.focus({ preventScroll: true }));
    },
    chooseCalendarDate(value) {
      const key = keyOf(value);
      if (!key) return this.choose("date", "");
      const [year, month, day] = key.split("-");
      if (Number(year) < 1000 || Number(year) > 9999) return;
      this.choose("date", [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-"));
    },
    chooseDestination(value) {
      if (value === "date:") {
        // Keep the previous destination until a date is actually chosen.
        if (!this.date) this.resizeEditor(() => { this.activeEditor = "date"; });
        return;
      }
      const listId = value.slice(5);
      if (listId !== inboxId && !this.customLists.some(list => list.listId === listId)) return;
      const token = this.parsed.dateToken;
      if (token) this.raw = stripQuickAddTokens(this.raw, [token]);
      this.undatedListId = listId;
      this.destinationOverride = { listId };
      this.resizeEditor(() => { this.activeEditor = ""; });
    },
    clear(kind) { this.choose(kind, ""); },
    choose(kind, value) {
      const token = this.parsed[kind + "Token"];
      if (token) this.raw = stripQuickAddTokens(this.raw, [token]);
      if (kind === "date") {
        // Removing a temporary date should return to the list chosen before
        // scheduling, not silently move a custom-list draft into the inbox.
        const listId = this.undatedListId || inboxId;
        this.destinationOverride = value ? { date: value } : { listId };
      } else this.timeOverride = value || null;
      this.resizeEditor(() => { this.activeEditor = ""; });
      nextTick(() => this.$refs[kind + "Button"]?.focus({ preventScroll: true }));
    },
    cancelBackdrop() {
      if (!this.mobile) return this.cancel();
      if (this.busy || this.submitted || this.composing) return;
      // On a phone, a thumb can easily land outside the capture sheet.
      // Dismiss a nested editor first, or keep a nonempty unsaved draft.
      if (this.activeEditor) {
        const kind = this.activeEditor;
        this.resizeEditor(() => { this.activeEditor = ""; });
        nextTick(() => this.$refs[kind + "Button"]?.focus({ preventScroll: true }));
        return;
      }
      if (this.raw.trim() || this.destinationOverride || this.timeOverride) {
        this.protectedDismiss = true;
        if (this.$refs.title === document.activeElement) this.$refs.title.blur();
        return;
      }
      this.cancel();
    },
    cancel() {
      if (!this.busy && !this.submitted) this.$emit("cancel");
    },
    cancelFromKeyboard() {
      if (!this.composing) this.cancel();
    },
    guardComposingKey(event) {
      // Enter and Escape belong to the input method while candidates are
      // being composed, not to the form or an open date/time sub-editor.
      if ((event.key === "Enter" || event.key === "Escape") &&
          (event.isComposing || this.composing || event.keyCode === 229)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    continueFromTitle(event) {
      if (event.key !== "Enter" || event.ctrlKey === event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.isComposing || this.composing || event.keyCode === 229) return;
      this.save(true);
    },
    async save(continueCapture = false) {
      if (this.busy || this.submitted || this.composing || !this.parsed.title || this.destinationUnavailable) return;
      this.submitted = true;
      this.$emit("submit", { title: this.parsed.title, ...this.destination, time: this.time, continueCapture });
      await nextTick();
      this.submitted = false;
    },
  },
};
</script>

<style scoped>
.quick-add {
  --quick-ink: var(--week-ink, #20323e);
  --quick-bg: var(--week-raised, #f9fbfe);
  --quick-line: var(--week-line, #d9e1e7);
  --quick-accent: var(--week-primary, #315e79);
  --quick-accent-text: var(--week-onPrimary, #fff);
  --quick-tint: var(--week-petal, #e1edf3);
  inset: 0; margin: auto; width: min(100% - 24px, 510px); max-height: calc(100dvh - 24px);
  padding: 0; box-sizing: border-box; border: 1px solid var(--quick-line); border-radius: 24px;
  background: var(--quick-bg); color: var(--quick-ink); box-shadow: 0 20px 64px #16273535;
}
.quick-add::backdrop { background: #18222b59; }
/* User zoom scales viewport units too. Cap only the enlarged desktop
   capture dialog in its local units and let expanded date/time scroll. */
.quick-add.quick-add-zoomed {
  width: min(510px, calc(100vw / var(--quick-layout-zoom) - 24px));
  max-height: calc(100dvh / var(--quick-layout-zoom) - 12px);
  overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: 12px;
}
.quick-add-destination { display: flex; align-items: center; gap: 10px; font-size: .875rem; }
.quick-add-destination label { flex: 0 0 auto; }
.quick-add-destination .planner-select { min-width: 0; flex: 1; --planner-select-radius: 12px; }
.quick-add-panel { display: grid; gap: 11px; padding: 14px; }
.quick-add-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.quick-add-header h2 { font-weight: 690; font-size: 17px; line-height: 1.2; margin: 0; }
.quick-add button { border: 0; font: inherit; cursor: pointer; touch-action: manipulation; }
.quick-add button:disabled { cursor: default; opacity: .58; }
.quick-add button:focus-visible, .quick-add input:focus-visible { outline: 2px solid var(--quick-accent); outline-offset: 2px; }
.quick-add-close { min-width: 44px; min-height: 44px; border-radius: 14px; background: transparent; color: inherit; }
.quick-add-title {
  width: 100%; min-height: 50px; border: 1px solid var(--quick-line); border-radius: 14px;
  background: var(--week-canvas, #fff); color: inherit; padding: 10px 12px; font-size: 16px;
}
.quick-add-chips { display: flex; flex-wrap: wrap; gap: 7px; }
.quick-add-chip { display: flex; color: inherit; background: var(--week-canvas, #fff); border: 1px solid var(--quick-line); border-radius: 999px; }
.quick-add-chip { transition: background-color 215ms ease, color 215ms ease, border-color 215ms ease; }
.quick-add-chip.has-value { background: var(--quick-tint); color: var(--week-onPetal, #193747); }
.quick-add-chip.is-active {
  background: var(--quick-accent); border-color: var(--quick-accent); color: var(--quick-accent-text);
}
.quick-add-editor-slot { position: relative; margin-block-start: -11px; overflow: clip; }
.quick-add-editor-slot--empty { height: 0; }
.quick-add-editor-content { padding-block-start: 11px; }
.quick-editor-leave-active { position: absolute; inset: 0 0 auto; pointer-events: none; }
.quick-add-chip button { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 11px; background: none; color: inherit; font-size: 13px; border-radius: 999px; }
.quick-add-chip button.quick-add-chip-clear { justify-content: center; min-width: 44px; padding: 0; }
#app-container .quick-add :deep(.planner-date-popover--inline) {
  position: static; width: 100%; max-width: 100%; box-shadow: none;
}
.quick-add-hint, .quick-add-error { margin: 0; font-size: 13px; }
.quick-add-hint { color: var(--week-muted, #526674); }
.quick-add-error { color: var(--week-danger, #a51a30); }
.quick-add-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.quick-add-continue, .quick-add-submit { min-height: 44px; max-width: 100%; border-radius: 999px; padding: 0 14px; }
.quick-add-continue { color: var(--quick-ink); background: var(--quick-tint); }
.quick-add-submit { color: var(--quick-accent-text); background: var(--quick-accent); }
@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  .quick-add {
    position: fixed;
    inset: auto 0 calc(var(--quick-viewport-bottom, 0px) + max(8px, env(safe-area-inset-bottom)));
    width: min(calc(100% - 16px), 510px);
    max-height: calc(var(--quick-viewport-height, 100dvh) - max(8px, env(safe-area-inset-top)) - max(8px, env(safe-area-inset-bottom)));
    margin: 0 auto;
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-padding-block: 12px;
  }
  /* Make capture feel like an extension of the phone's task list rather
     than a desktop form. Keep the full dialog scrollable with the keyboard. */
  .quick-add-mobile .quick-add-panel { gap: 8px; padding: 12px; }
  .quick-add-mobile .quick-add-header h2 { font-size: 20px; font-weight: 710; }
  .quick-add-mobile .quick-add-title { min-height: 52px; font-size: 18px; line-height: 1.35; }
  .quick-add-mobile .quick-add-destination { min-width: 0; }
  .quick-add-mobile :deep(.planner-select-trigger) { min-height: 44px; font-size: 15px; padding-inline: 8px; gap: 6px; }
  .quick-add-mobile :deep(.planner-select-leading) { font-size: 18px; width: 24px; text-align: center; }
  .quick-add-mobile .quick-add-chips { gap: 6px; min-width: 0; }
  .quick-add-mobile .quick-add-chip { min-width: 0; max-width: 100%; }
  .quick-add-mobile .quick-add-chip button:not(.quick-add-chip-clear) {
    min-width: 0; font-size: 14px; padding-inline: 8px; text-align: start; overflow-wrap: anywhere;
  }
  .quick-add-mobile .quick-add-chip button:not(.quick-add-chip-clear) i {
    flex: 0 0 24px; font-size: 17px; text-align: center;
  }
  .quick-add-mobile .quick-add-chip-clear { flex: 0 0 44px; }
  .quick-add-mobile .quick-add-editor-slot { margin-block-start: -8px; }
  .quick-add-mobile .quick-add-editor-content { padding-block-start: 8px; }
  .quick-add-mobile .quick-add-actions { gap: 8px; }
  .quick-add-mobile .quick-add-continue { flex: 1 1 120px; padding-inline: 10px; }
  .quick-add-mobile .quick-add-submit { flex: 1.15 1 120px; font-weight: 680; padding-inline: 10px; }
  #app-container[data-background-family="m3e"] .quick-add-mobile .quick-add-close { border-radius: 50%; }
  #app-container[data-background-family="m3e"] .quick-add-mobile .quick-add-continue {
    background: transparent; color: var(--quick-accent); border: 1px solid var(--quick-line);
  }
  #app-container[data-background-family="m3e"] .quick-add-mobile .quick-add-chip:not(.has-value):not(.is-active) {
    background: transparent;
  }
  @media (prefers-reduced-motion: no-preference) {
    @supports (transition-behavior: allow-discrete) {
      #app-container .quick-add.app-native-dialog:not([open]) { translate: 0 14px; }
      @starting-style {
        #app-container .quick-add.app-native-dialog[open] { translate: 0 14px; }
      }
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .quick-add-chip { transition: none; }
}
</style>
