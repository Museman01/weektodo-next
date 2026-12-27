<template>
  <section class="settings-group release-update" aria-labelledby="release-update-heading">
    <h3 id="release-update-heading">{{ $t("settings.releaseUpdates.title") }}</h3>
    <div class="settings-card">
      <p class="settings-group-note">{{ $t("settings.releaseUpdates.installed", { version }) }}</p>
      <button type="button" class="update-action" :aria-disabled="state === 'checking' ? 'true' : undefined" @click="check">
        {{ $t("settings.releaseUpdates.check") }}
      </button>
      <div class="update-result" role="status" aria-live="polite" aria-atomic="true">
        <loading-indicator v-if="state === 'checking'" class="update-spinner" />
        <div v-if="state" :key="state" class="app-state-in">
          <p>{{ $t("settings.releaseUpdates." + state, { version: release?.latest }) }}</p>
          <a v-if="state === 'available'" :href="release.url" target="_blank" rel="noopener noreferrer">
            {{ $t("settings.releaseUpdates.open") }}
          </a>
        </div>
      </div>
    </div>
  </section>
</template>

<script>
import loadingIndicator from "./loadingIndicator.vue";
import { checkLatestRelease } from "../helpers/releaseCheck.mjs";
import versionInfo from "../../public/version.json";

export default {
  components: { loadingIndicator },
  data: () => ({ state: "", release: null, version: versionInfo.version }),
  beforeUnmount() { this.updateController?.abort(); },
  methods: {
    async check() {
      if (this.state === "checking") return;
      this.state = "checking";
      this.release = null;
      const controller = new AbortController();
      this.updateController = controller;
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        this.release = await checkLatestRelease(this.version, controller.signal);
        this.state = this.release.newer ? "available" : "current";
      } catch {
        this.state = "failed";
      } finally {
        clearTimeout(timeout);
        this.updateController = null;
      }
    },
  },
};
</script>

<style scoped>
.update-action {
  min-height: 44px; max-width: 100%; border-radius: 99px; padding: 6px 14px;
  border: 1px solid var(--settings-stroke); background: var(--settings-tint); color: var(--settings-ink);
  font-weight: 650;
}
.update-action[aria-disabled="true"] { cursor: progress; }
.update-result { display: flex; align-items: center; gap: 9px; margin-block-start: 8px; font-size: 13px; overflow-wrap: anywhere; }
.update-result:empty { display: none; }
.update-result > div { min-inline-size: 0; }
.update-result p { margin: 0; }
.update-result a { display: inline-block; margin-block-start: 5px; color: var(--settings-accent); }
.update-result .update-spinner { inline-size: 64px; block-size: 64px; }
.update-spinner :deep(.loading-indicator-shape) { width: 64px; height: 64px; }
</style>
