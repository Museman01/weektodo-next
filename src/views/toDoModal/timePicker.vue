<template>
  <div class="task-time-picker" @keydown.esc="escapePicker">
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
    <Transition name="time-picker-reveal" @before-enter="restore" @before-leave="retire">
      <quick-time-picker v-if="showPicker" :id="id + '-chooser'" :time="time || ''" @choose="confirmPicker" />
    </Transition>
    <Transition name="time-picker-reveal" @before-enter="restore" @before-leave="retire">
    <div v-show="!compact || showPresets" :id="id + '-presets'" class="task-time-presets" role="group" :aria-label="$t('todoDetails.timePresets')">
      <button v-for="preset in presets" :key="preset" type="button"
        :aria-pressed="time === preset" @click="selectPreset(preset)">{{ preset }}</button>
    </div>
    </Transition>
  </div>
</template>

<script>
import quickTimePicker from "../../components/quickTimePicker.vue";
export default {
  components: { quickTimePicker },
  emits: ["timeSelected"],
  props: { id: { type: String, required: true }, time: { type: String, default: null }, compact: { type: Boolean, default: false } },
  data() { return { showPresets: false, showPicker: false, presets: ["09:00", "12:00", "15:00", "18:00"] }; },
  methods: {
    restore(el) { el.inert = false; el.removeAttribute("aria-hidden"); },
    retire(el) { el.inert = true; el.setAttribute("aria-hidden", "true"); },
    focusTrigger(kind = "time") {
      this.$nextTick(() => this.$refs[kind === "time" ? "timeTrigger" : "presetsTrigger"]?.focus({ preventScroll: true }));
    },
    togglePicker() {
      this.showPicker = !this.showPicker;
      if (this.showPicker && this.compact) this.showPresets = false;
    },
    togglePresets() {
      this.showPresets = !this.showPresets;
      if (this.showPresets) this.showPicker = false;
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
.time-picker-reveal-enter-active, .time-picker-reveal-leave-active {
  transition: opacity var(--m3-fast-effects-time) var(--m3-fast-effects), translate var(--m3-fast-spatial-time) var(--m3-fast-spatial);
}
.time-picker-reveal-enter-from, .time-picker-reveal-leave-to { opacity: 0; translate: 0 -5px; }
@media (prefers-reduced-motion: reduce) { .task-time-picker button { transition: none; } }
</style>
