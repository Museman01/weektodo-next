<template>
  <span v-if="meta.time || meta.total || alarmVisible || (showColor && meta.color) || (showContext && (meta.hasNote || meta.recurring))" class="task-card-meta">
    <span v-if="showColor && meta.color" class="task-card-color" :style="{ backgroundColor: meta.color }" aria-hidden="true"></span>
    <span v-if="meta.time" class="task-card-meta-part">
      <i class="bi-clock" aria-hidden="true"></i>
      <span class="visually-hidden">{{ $t('taskCard.time') }}: </span><span>{{ meta.time }}</span>
    </span>
    <span v-if="meta.total" class="task-card-meta-part" :title="$t('taskCard.subtaskProgress', meta)">
      <i class="bi-list-check" aria-hidden="true"></i>
      <span aria-hidden="true">{{ meta.completed }}/{{ meta.total }}</span>
      <span class="visually-hidden">{{ $t('taskCard.subtaskProgress', meta) }}</span>
    </span>
    <span v-if="alarmVisible" class="task-card-meta-part" :title="$t('taskCard.reminder')">
      <i class="bi-bell" aria-hidden="true"></i>
      <span class="visually-hidden">{{ $t('taskCard.reminder') }}</span>
    </span>
    <span v-if="showContext && meta.recurring" class="task-card-meta-part" :title="$t('taskCard.recurring')">
      <i class="bi-arrow-repeat" aria-hidden="true"></i>
      <span class="visually-hidden">{{ $t('taskCard.recurring') }}</span>
    </span>
    <span v-if="showContext && meta.hasNote" class="task-card-meta-part" :title="$t('taskCard.hasNote')">
      <i class="bi-card-text" aria-hidden="true"></i>
      <span class="visually-hidden">{{ $t('taskCard.hasNote') }}</span>
    </span>
  </span>
</template>

<script>
import { taskCardPresentation } from "../helpers/taskCardPresentation.mjs";

export default {
  props: { task: { type: Object, required: true }, showAlarm: Boolean, showColor: Boolean, showContext: Boolean },
  computed: {
    meta() { return taskCardPresentation(this.task); },
    alarmVisible() { return this.showAlarm && this.meta.alarm; },
  },
};
</script>

<style scoped>
.task-card-meta {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 7px;
  min-width: 0;
  color: var(--phone-muted, var(--week-muted, #526075));
  font-size: .72rem;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.dark-theme .task-card-meta { color: var(--phone-muted, var(--week-muted, #a7b6c8)); }
.task-card-meta-part { display: inline-flex; gap: 3px; align-items: center; white-space: nowrap; }
.task-card-color {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px currentColor;
}
</style>
