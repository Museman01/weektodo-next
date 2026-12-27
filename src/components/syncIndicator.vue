<template>
  <button type="button" class="sync-indicator" :data-sync-state="presentation.label"
    :data-tone="presentation.tone" :aria-label="description" :title="description" @click="$emit('open')">
    <i :class="presentation.icon" aria-hidden="true"></i>
    <span class="sync-indicator-copy">
      <span>{{ $t("sync.indicator." + presentation.label) }}</span>
      <time v-if="syncTime" :datetime="new Date(timestamp).toISOString()" class="sync-indicator-time">{{ syncTime }}</time>
    </span>
  </button>
  <span class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{{ statusAnnouncement }}</span>
</template>

<script>
import { formatSyncTime } from "../helpers/syncPresentation.mjs";

export default {
  emits: ["open"],
  props: { presentation: { type: Object, required: true }, timestamp: { type: Number, default: null } },
  computed: {
    syncTime() { return formatSyncTime(this.timestamp, this.$i18n.locale); },
    statusAnnouncement() {
      const status = this.$t("sync.indicator." + this.presentation.label);
      const time = this.syncTime ? this.$t("sync.indicator.last", { time: this.syncTime }) : "";
      return [this.$t("sync.title"), status, time].filter(Boolean).join(". ");
    },
    description() { return this.statusAnnouncement + ". " + this.$t("sync.indicator.open"); },
  },
};
</script>

<style scoped>
.sync-indicator {
  display: inline-flex; align-items: center; gap: 7px; min-height: 44px; max-width: 100%;
  padding: 4px 10px; background: var(--week-raised, #fbfcfd); color: var(--week-ink, #263748);
  border: 1px solid var(--week-line, #bbc7d0); border-radius: 13px;
  cursor: pointer; text-align: start; font: inherit; font-size: 12px; order: -1;
}
.sync-indicator:hover { color: var(--week-primary, #245b75); }
.sync-indicator:focus-visible { outline: 2px solid var(--week-primary, #245b75); outline-offset: 2px; }
.sync-indicator i { font-size: 17px; flex: none; }
.sync-indicator[data-tone="warning"] i { color: #9b5700; }
.dark-theme .sync-indicator[data-tone="warning"] i { color: #ffca86; }
.sync-indicator[data-tone="success"] i { color: #31734b; }
.dark-theme .sync-indicator[data-tone="success"] i { color: #8bddab; }
.sync-indicator-copy { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 8px; }
.sync-indicator-time { color: var(--week-muted, #53677a); font-size: 11px; }
#phone-sync-status-host .sync-indicator {
  background: var(--phone-card); color: var(--phone-muted); border: 1px solid var(--phone-line);
  min-height: 44px;
}
@media print { .sync-indicator { display: none !important; } }
</style>
