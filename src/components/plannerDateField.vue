<template>
  <div class="planner-date-field">
    <button ref="trigger" :id="id + '-trigger'" class="planner-date-trigger date-field-trigger"
      type="button" :aria-label="label + (modelValue ? ': ' + formatted : '')"
      aria-haspopup="dialog" :aria-expanded="open" :aria-controls="id + '-dialog'"
      :data-selected-value="modelValue || ''" :disabled="disabled"
      :aria-invalid="invalid || undefined" :aria-describedby="describedBy" @click="show">
      <i class="bi-calendar-event" aria-hidden="true"></i><span>{{ formatted || label }}</span>
    </button>
    <dialog ref="dialog" :id="id + '-dialog'" class="app-date-dialog app-native-dialog"
      :aria-labelledby="id + '-heading'" @cancel.prevent.stop="cancelFromKeyboard" @click.self="close"
      @keydown.capture="guardComposingKey" @keydown.esc.stop.prevent="cancelFromKeyboard" @close="onClose" @focusin="queueVisibleFocus">
      <header class="date-field-header">
        <h3 :id="id + '-heading'">{{ label }}</h3>
        <button type="button" class="date-field-close" :aria-label="$t('phone.close')" @click="close"><i class="bi-x-lg" aria-hidden="true"></i></button>
      </header>
      <div class="date-field-entry">
        <input ref="input" :id="id + '-input'" :aria-label="label" v-model.trim="draft" type="text"
          placeholder="YYYY-MM-DD" autocomplete="off"
          :aria-invalid="draftError ? 'true' : undefined"
          :aria-describedby="draftError ? id + '-draft-error' : undefined"
          @compositionstart="composing = true" @compositionend="composing = false" @blur="composing = false"
          @keydown.enter.prevent.stop="applyDraft" />
        <button type="button" class="date-field-done" :disabled="!validDraft" @click="applyDraft">{{ $t('todoDetails.done') }}</button>
      </div>
      <p v-if="draftError" :id="id + '-draft-error'" class="date-field-error" role="status">{{ draftError }}</p>
      <planner-calendar v-if="open" ref="calendar" :id="id + '-calendar'" inline
        :model-value="parsedDraft" :min-date="minimum"
        :week-starts-on="$store.getters.config.weekStartOnMonday ? 1 : 0"
        @update:model-value="pick" @dismiss="close" />
    </dialog>
  </div>
</template>

<script>
import plannerCalendar from "./plannerCalendar.vue";
import { dayAt, keyOf } from "../helpers/calendarGrid.mjs";
import { captureViewport } from "../helpers/captureViewport.mjs";
import { closeNativeDialog, cancelNativeDialogExit, isNativeDialogExiting } from "../helpers/nativeDialogMotion.mjs";

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y,m,d] = value.split("-").map(Number);
  const date = dayAt(y,m-1,d);
  return y >= 1000 && y <= 9999 && date.getFullYear() === y && date.getMonth() === m-1 && date.getDate() === d ? date : null;
}
function iso(date) {
  const key = keyOf(date);
  if (!key) return "";
  const [y,m,d] = key.split("-");
  return [y.padStart(4,"0"),m.padStart(2,"0"),d.padStart(2,"0")].join("-");
}

export default {
  components: { plannerCalendar },
  props: { id: { type: String, required: true }, label: { type: String, required: true },
    modelValue: { type: String, default: null }, minDate: { type: String, default: "" }, disabled: Boolean,
    invalid: Boolean, describedBy: { type: String, default: undefined } },
  emits: ["update:modelValue"],
  data: () => ({ open: false, draft: "", composing: false }),
  computed: {
    parsedDraft() { return parseDate(this.draft); },
    minimum() { return parseDate(this.minDate); },
    validDraft() { return !!this.parsedDraft && (!this.minimum || this.parsedDraft >= this.minimum); },
    draftError() {
      if (!this.draft || this.validDraft) return "";
      if (!this.parsedDraft) return this.$t("todoDetails.dateEntryInvalid");
      return this.$t("todoDetails.dateEntryTooEarly", { date: iso(this.minimum) });
    },
    formatted() {
      const date = parseDate(this.modelValue);
      return date ? new Intl.DateTimeFormat(this.$i18n.locale === "zh_cn" ? "zh-CN" : "en", {dateStyle:"medium"}).format(date) : "";
    },
  },
  watch: { disabled(value) { if (value) this.close(); } },
  beforeUnmount() {
    cancelNativeDialogExit(this.$refs.dialog);
    this.stopViewportTracking();
    if (this.$refs.dialog?.open) this.$refs.dialog.close();
  },
  methods: {
    guardComposingKey(event) {
      if (["Enter", "Escape"].includes(event.key) && (this.composing || event.isComposing || event.keyCode === 229)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    cancelFromKeyboard() {
      if (!this.composing) this.close();
    },
    clearViewport() {
      const style = this.$refs.dialog?.style;
      for (const key of ["--field-viewport-height", "--field-viewport-top", "--field-viewport-bottom", "--field-layout-zoom"]) style?.removeProperty(key);
    },
    fieldZoom(dialog) {
      // A newly opened native dialog can report currentCSSZoom=1 before
      // its first top-layer layout in Chromium. The planner's own zoom is
      // already applied before the dialog appears.
      const root = dialog?.closest(".app-body");
      return (root ? parseFloat(getComputedStyle(root).zoom) : Number(dialog?.currentCSSZoom)) || 1;
    },
    updateViewport() {
      const dialog = this.$refs.dialog, viewport = window.visualViewport;
      if (!dialog?.open) return;
      this.applyViewport(dialog, viewport);
    },
    applyViewport(dialog, viewport = window.visualViewport) {
      // Pinch zoom is a deliberate visual magnification, not a keyboard.
      if (viewport?.scale > 1.01) { this.clearViewport(); return; }
      const usable = captureViewport(innerHeight, viewport?.height, viewport?.offsetTop);
      // Visual viewport bounds are physical pixels; native dialog CSS
      // lengths and scroll offsets are local to the zoomed planner.
      const zoom = this.fieldZoom(dialog);
      dialog.style.setProperty("--field-layout-zoom", zoom);
      dialog.style.setProperty("--field-viewport-height", usable.height / zoom + "px");
      dialog.style.setProperty("--field-viewport-top", (innerHeight - usable.height - usable.bottom) / zoom + "px");
      dialog.style.setProperty("--field-viewport-bottom", usable.bottom / zoom + "px");
      this.queueVisibleFocus();
    },
    startViewportTracking() {
      if (!this.trackingViewport) {
        this.trackingViewport = true;
        window.addEventListener("resize", this.updateViewport);
        window.visualViewport?.addEventListener("resize", this.updateViewport);
        window.visualViewport?.addEventListener("scroll", this.updateViewport);
      }
      this.updateViewport();
    },
    stopViewportTracking() {
      this.trackingViewport = false;
      window.removeEventListener("resize", this.updateViewport);
      window.visualViewport?.removeEventListener("resize", this.updateViewport);
      window.visualViewport?.removeEventListener("scroll", this.updateViewport);
      if (this.focusFrame != null) cancelAnimationFrame(this.focusFrame);
      this.focusFrame = null;
      this.clearViewport();
    },
    queueVisibleFocus() {
      if (this.focusFrame != null) cancelAnimationFrame(this.focusFrame);
      this.focusFrame = requestAnimationFrame(() => {
        this.focusFrame = null;
        const dialog = this.$refs.dialog, field = document.activeElement;
        if (!dialog?.open || !dialog.contains(field) || field === dialog || window.visualViewport?.scale > 1.01) return;
        const box = dialog.getBoundingClientRect(), rect = field.getBoundingClientRect();
        const zoom = this.fieldZoom(dialog);
        const top = box.top + (dialog.clientTop + 4) * zoom;
        const bottom = top + (dialog.clientHeight - 8) * zoom;
        if (rect.top < top) dialog.scrollTop += (rect.top - top) / zoom;
        else if (rect.bottom > bottom) dialog.scrollTop += (rect.bottom - bottom) / zoom;
      });
    },
    captureLayoutDraft() {
      if (!this.open || isNativeDialogExiting(this.$refs.dialog)) return null;
      const input = this.$refs.input, active = document.activeElement;
      const calendar = this.$refs.calendar?.captureLayoutState();
      const control = active?.closest(".date-field-close, .date-field-done");
      return { draft: this.draft, calendar,
        focus: calendar?.focus ? "calendar" : control?.classList.contains("date-field-close") ? "close" :
          control?.classList.contains("date-field-done") ? "done" : "input",
        start: input?.selectionStart, end: input?.selectionEnd, direction: input?.selectionDirection };
    },
    async restoreLayoutDraft(state) {
      this.show();
      if (!this.open) return;
      this.draft = state.draft;
      // Let the newly mounted calendar initialize from the typed date before
      // restoring the user's independently browsed month or year.
      await this.$nextTick();
      await this.$nextTick();
      if (!this.$refs.dialog?.open) return;
      if (state.calendar) await this.$refs.calendar?.restoreLayoutState(state.calendar, state.focus === "calendar");
      if (!this.$refs.dialog?.open || state.focus === "calendar") return;
      const input = this.$refs.input;
      const control = state.focus === "close" ? this.$refs.dialog.querySelector(".date-field-close") :
        state.focus === "done" ? this.$refs.dialog.querySelector(".date-field-done:not(:disabled)") : null;
      (control || input)?.focus({ preventScroll: true });
      if (!control && state.start != null) input?.setSelectionRange(state.start, state.end, state.direction || "none");
    },
    focus() { this.$refs.trigger?.focus({preventScroll:true}); },
    show() {
      if (this.disabled || this.open || this.$refs.dialog.open) return;
      this.composing = false;
      this.draft = this.modelValue || "";
      this.open = true;
      // Install the local viewport cap before the first visible frame.
      this.applyViewport(this.$refs.dialog);
      this.$refs.dialog.showModal();
      this.startViewportTracking();
    },
    close() { if (this.$refs.dialog?.open) closeNativeDialog(this.$refs.dialog); },
    onClose() { this.stopViewportTracking(); this.open = this.composing = false; this.focus(); },
    applyDraft(event) {
      if (!this.composing && !event?.isComposing && event?.keyCode !== 229 && this.validDraft) this.pick(this.parsedDraft);
    },
    pick(date) {
      if (this.disabled) return;
      if (date && (this.minimum && date < this.minimum || date.getFullYear() < 1000 || date.getFullYear() > 9999)) return;
      this.$emit("update:modelValue", iso(date));
      this.close();
    },
  },
};
</script>

<style scoped>
.planner-date-field { min-width: 0; max-width: 100%; }
.date-field-trigger { display: inline-flex; gap: 7px; align-items: center; justify-content: space-between; max-width: 100%;
  border: 1px solid var(--week-line,#aeb9c1); background: var(--week-raised,#f7f8fb); color: inherit; border-radius: 12px;
  padding: 5px 10px; min-height: 44px; cursor: pointer; }
.date-field-trigger span { min-width: 0; overflow-wrap: anywhere; }
.date-field-trigger:disabled { opacity:.56; cursor:default; }
.app-date-dialog { position: fixed; inset: var(--field-viewport-top, 0px) 0 var(--field-viewport-bottom, 0px);
  width: min(340px,calc(100vw / var(--field-layout-zoom, 1) - 24px)); max-height: calc(var(--field-viewport-height, 100dvh) - 24px); padding: 12px;
  margin: auto; color: var(--week-ink,#253446); background: var(--week-floor,#fff);
  border: 1px solid var(--week-line,#c6d1da); border-radius: 24px; overflow: auto; overscroll-behavior: contain; }
.app-date-header, .date-field-header, .date-field-entry { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
.date-field-header { justify-content:space-between; }
.date-field-header h3 { font-size:16px; font-weight:650; margin:0; overflow-wrap:anywhere; }
.date-field-header button, .date-field-entry button { min-width:44px; min-height:44px; border:1px solid var(--week-line,#c6d1da);
  color:inherit; background:var(--week-raised,#f2f4f6); border-radius:12px; cursor:pointer; padding:4px 10px; }
.date-field-entry input { min-width:0; flex:1; min-height:44px; font-size:16px; padding:5px 9px;
  border:1px solid var(--week-line,#b2bdc6); border-radius:12px; color:inherit; background:var(--week-floor,#fff); user-select:text; }
.date-field-entry input[aria-invalid="true"] { border-color:var(--week-danger,#ac354a); }
.date-field-error { color:var(--bs-danger-text-emphasis,#b34848); margin:0 0 8px; font-size:13px; line-height:1.4; }
.date-field-entry button:disabled { opacity:.45; cursor:default; }
.app-date-dialog::backdrop { background: rgba(20,30,40,.32); }
#app-container .app-date-dialog :deep(.planner-date-popover--inline) { position:static; width:100%; max-width:100%; box-shadow:none; }
.date-field-trigger:focus-visible, .app-date-dialog :is(button,input):focus-visible { outline:2px solid var(--week-primary,#397899); outline-offset:1px; }
</style>
