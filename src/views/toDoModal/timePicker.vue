<template>
  <div class="task-time-picker" :class="{ 'task-time-compact': compact }" @keydown.esc="escapePicker">
    <div class="task-time-line">
      <label :for="id">{{ $t("todoDetails.schedule") }}</label>
      <button :id="id" ref="timeTrigger" type="button" :aria-expanded="showPicker" :aria-controls="id + '-chooser'"
        @click="togglePicker"><i class="bi-clock" aria-hidden="true"></i> {{ time || '--:--' }}</button>
      <button v-if="time" type="button" class="task-time-clear" :title="$t('todoDetails.clearTime')"
        :aria-label="$t('todoDetails.clearTime')" @click="clearTime"><i class="bi-x-lg" aria-hidden="true"></i></button>
      <button v-if="compact" ref="presetsTrigger" class="task-time-more" type="button" :aria-expanded="showPresets"
        :aria-controls="id + '-presets'" @click="togglePresets">{{ $t('todoDetails.timePresets') }}
        <i :class="showPresets ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true"></i>
      </button>
    </div>
    <!-- Keep the live, unapplied time draft and its focused input across
         responsive changes; only the presentation of the same panel varies. -->
    <Transition name="time-picker-responsive" @before-enter="restore" @before-leave="retire" @after-enter="revealInEditor" @after-leave="finishPickerLeave">
      <div v-if="showPicker || pickerLeaving" v-show="showPicker" class="time-picker-disclosure time-picker-responsive"><div class="time-picker-clip">
        <quick-time-picker :key="pickerSession" :id="id + '-chooser'" :time="time || ''" @choose="confirmPicker" />
      </div></div>
    </Transition>
    <Transition v-if="compact" name="time-picker-reveal" @before-enter="restore" @before-leave="retire" @after-enter="revealInEditor">
      <div v-show="showPresets" class="time-picker-disclosure"><div class="time-picker-clip">
        <div :id="id + '-presets'" class="task-time-presets" role="group" :aria-label="$t('todoDetails.timePresets')">
          <button v-for="preset in presets" :key="preset" type="button"
            :aria-pressed="time === preset" @click="selectPreset(preset)">{{ preset }}</button>
        </div>
      </div></div>
    </Transition>
    <div v-else :id="id + '-presets'" class="task-time-presets" role="group" :aria-label="$t('todoDetails.timePresets')">
      <button v-for="preset in presets" :key="preset" type="button"
        :aria-pressed="time === preset" @click="selectPreset(preset)">{{ preset }}</button>
    </div>
  </div>
</template>

<script>
import quickTimePicker from "../../components/quickTimePicker.vue";
export default {
  components: { quickTimePicker },
  emits: ["timeSelected"],
  props: { id: { type: String, required: true }, time: { type: String, default: null }, compact: { type: Boolean, default: false } },
  data() { return { showPresets: false, showPicker: false, pickerLeaving: false, pickerSession: 0, revealRequest: null, presets: ["09:00", "12:00", "15:00", "18:00"] }; },
  watch: {
    showPicker(open) {
      // Reverse the same shell if reopened during its leave; each reopening
      // still starts a fresh draft, just as after a completed cancellation.
      this.pickerLeaving = !open;
      if (open) this.pickerSession++;
    },
  },
  methods: {
    restore(el) { el.inert = false; el.removeAttribute("aria-hidden"); },
    finishPickerLeave() { if (!this.showPicker) this.pickerLeaving = false; },
    retire(el) { el.inert = true; el.setAttribute("aria-hidden", "true"); },
    focusTrigger(kind = "time") {
      this.$nextTick(() => this.$refs[kind === "time" ? "timeTrigger" : "presetsTrigger"]?.focus({ preventScroll: true }));
    },
    rememberReveal(kind) {
      const body = this.$el.closest("#toDoModal.narrow-task .modal-body");
      this.revealRequest = this.compact && body ? { kind, body, scrollTop: body.scrollTop } : null;
    },
    revealInEditor(el) {
      const request = this.revealRequest;
      const kind = el.querySelector(".quick-time") ? "picker" : "presets";
      if (!request || request.kind !== kind) return;
      this.revealRequest = null;
      const { body, scrollTop } = request;
      const trigger = this.$refs[kind === "picker" ? "timeTrigger" : "presetsTrigger"];
      if (!body.isConnected || !body.contains(el) || el.inert || trigger?.getAttribute("aria-expanded") !== "true" ||
          Math.abs(body.scrollTop - scrollTop) > 2 || window.visualViewport?.scale > 1.01) return;
      // The finger/keyboard may already have moved into the new panel; do
      // not compete with that focus or a manual scroll during the animation.
      const active = document.activeElement;
      if (active && active !== trigger && active !== document.body && active !== body.closest("#toDoModal")) return;
      const area = body.getBoundingClientRect(), viewport = window.visualViewport;
      const top = Math.max(area.top, viewport?.offsetTop ?? 0) + 8;
      const bottom = Math.min(area.bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight)) - 8;
      const bounds = el.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
      const groupTop = Math.min(anchor.top, bounds.top);
      const fits = bounds.bottom - groupTop <= bottom - top;
      // When the group fits, retain the trigger and all its choices; on an
      // even shorter/keyboard-reduced viewport prioritize the actual panel.
      const delta = fits
        ? groupTop < top ? groupTop - top : Math.max(0, bounds.bottom - bottom)
        : bounds.top - top;
      if (Math.abs(delta) > 2) body.scrollBy({ top: delta,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    },
    togglePicker() {
      this.showPicker = !this.showPicker;
      if (this.showPicker && this.compact) {
        this.showPresets = false;
        this.rememberReveal("picker");
      } else this.revealRequest = null;
    },
    togglePresets() {
      this.showPresets = !this.showPresets;
      if (this.showPresets) { this.showPicker = false; this.rememberReveal("presets"); }
      else this.revealRequest = null;
    },
    escapePicker(event) {
      if (event.isComposing || event.defaultPrevented || !(this.showPicker || (this.compact && this.showPresets))) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.showPicker) {
        this.showPicker = false;
        this.focusTrigger();
      } else {
        this.showPresets = false;
        this.focusTrigger("presets");
      }
    },
    confirmPicker(value) {
      this.selectTime(value);
      this.showPicker = false;
      this.focusTrigger();
    },
    clearTime() {
      this.selectTime("");
      this.showPicker = false;
      this.focusTrigger();
    },
    selectPreset(preset) {
      this.selectTime(preset);
      this.showPicker = false;
      if (this.compact) {
        this.showPresets = false;
        this.focusTrigger("presets");
      }
    },
    selectTime(value) {
      const next = value || null;
      if (next !== (this.time || null)) this.$emit("timeSelected", next);
    },
  },
};
</script>

<style scoped>
.task-time-picker { display: grid; gap: 4px; margin-block: 12px 8px; color: inherit; }
.task-time-picker.task-time-compact { gap: 0; }
.task-time-line, .task-time-presets { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; }
.task-time-line label { font-size: 13px; color: var(--week-muted, inherit); }
.task-time-line input, .task-time-picker button {
  width: auto; min-width: 0; margin: 0; height: auto; min-height: 36px; padding: 3px 9px;
  border: 1px solid var(--week-line, #9aa7b5); border-radius: 12px;
  background: var(--week-floor, transparent); color: inherit; font-size: 14px;
}
.task-time-line input { font-size: 16px; }
.dark-theme .task-time-line input { color-scheme: dark; }
.task-time-picker button {
  cursor: pointer; transition: background-color var(--m3-fast-effects-time) var(--m3-fast-effects),
    color var(--m3-fast-effects-time) var(--m3-fast-effects);
}
.task-time-picker .task-time-more { background: transparent; padding-inline: 7px; white-space: nowrap; font-size: 13px; }
.task-time-picker .task-time-more i { font-size: 10px; }
.task-time-picker button:hover { background: var(--week-raised, rgba(128,128,128,.18)); }
.task-time-picker .task-time-presets button[aria-pressed="true"] { background: var(--week-primary, #315e79); color: var(--week-onPrimary, white); }
.task-time-picker :is(button,input):focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
@media (pointer: coarse) {
  .task-time-picker button, .task-time-line input { min-height: 44px; min-width: 44px; }
}
/* Animate the actual in-flow height; opacity-only motion leaves the
   following task fields jumping when the controls are mounted or retired. */
.time-picker-disclosure { display: grid; grid-template-rows: 1fr; min-height: 0; }
.time-picker-clip { min-height: 0; }
.time-picker-clip > :first-child { margin-top: 4px; }
.task-time-picker:not(.task-time-compact) .time-picker-responsive .time-picker-clip > :first-child { margin-top: 0; }
.time-picker-reveal-enter-active, .time-picker-reveal-leave-active,
.task-time-compact :is(.time-picker-responsive-enter-active, .time-picker-responsive-leave-active) {
  /* Clip only height; fading an ancestor changes the glass backdrop root. */
  transition: grid-template-rows 220ms var(--motion-enter, cubic-bezier(.2,.7,.25,1));
}
.time-picker-reveal-enter-active > .time-picker-clip, .time-picker-reveal-leave-active > .time-picker-clip,
.task-time-compact :is(.time-picker-responsive-enter-active, .time-picker-responsive-leave-active) > .time-picker-clip { overflow: hidden; }
.time-picker-reveal-enter-from, .time-picker-reveal-leave-to,
.task-time-compact :is(.time-picker-responsive-enter-from, .time-picker-responsive-leave-to) { grid-template-rows: 0fr; }
.time-picker-disclosure[inert] { pointer-events: none; }
/* Retain the original desktop transition: the wheel must remain fully
   laid out while a user enters time during its reveal. */
.task-time-picker:not(.task-time-compact) :is(.time-picker-responsive-enter-active, .time-picker-responsive-leave-active) {
  transition: opacity var(--m3-fast-effects-time) var(--m3-fast-effects), translate var(--m3-fast-spatial-time) var(--m3-fast-spatial);
}
.task-time-picker:not(.task-time-compact) :is(.time-picker-responsive-enter-from, .time-picker-responsive-leave-to) { opacity: 0; translate: 0 -5px; }
@media (prefers-reduced-motion: reduce) {
  .task-time-picker button, .time-picker-reveal-enter-active, .time-picker-reveal-leave-active,
  .task-time-compact :is(.time-picker-responsive-enter-active, .time-picker-responsive-leave-active),
  .task-time-picker:not(.task-time-compact) :is(.time-picker-responsive-enter-active, .time-picker-responsive-leave-active) { transition: none; }
  /* Vue keeps its enter class for a frame even without CSS motion. */
  .time-picker-reveal-enter-from, .time-picker-reveal-leave-to,
  .task-time-compact :is(.time-picker-responsive-enter-from, .time-picker-responsive-leave-to) { grid-template-rows: 1fr; }
}
</style>
