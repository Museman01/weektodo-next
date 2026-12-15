<template>
  <div class="task-time-picker">
    <div class="task-time-line">
      <label :for="id">{{ $t("todoDetails.schedule") }}</label>
      <input :id="id" type="time" :value="time || ''" @change="selectTime($event.target.value)" />
      <button v-if="time" type="button" class="task-time-clear" :title="$t('todoDetails.clearTime')"
        :aria-label="$t('todoDetails.clearTime')" @click="selectTime('')"><i class="bi-x-lg" aria-hidden="true"></i></button>
    </div>
    <div class="task-time-presets" role="group" :aria-label="$t('todoDetails.timePresets')">
      <button v-for="preset in presets" :key="preset" type="button"
        :aria-pressed="time === preset" @click="selectTime(preset)">{{ preset }}</button>
    </div>
  </div>
</template>

<script>
export default {
  emits: ["timeSelected"],
  props: { id: { type: String, required: true }, time: { type: String, default: null } },
  data() { return { presets: ["09:00", "12:00", "15:00", "18:00"] }; },
  methods: {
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
.task-time-picker button:hover { background: var(--week-raised, rgba(128,128,128,.18)); }
.task-time-picker .task-time-presets button[aria-pressed="true"] { background: var(--week-primary, #315e79); color: var(--week-onPrimary, white); }
.task-time-picker :is(button,input):focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
@media (pointer: coarse) {
  .task-time-picker button, .task-time-line input { min-height: 44px; min-width: 44px; }
}
@media (prefers-reduced-motion: reduce) { .task-time-picker button { transition: none; } }
</style>
