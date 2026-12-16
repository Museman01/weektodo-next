<template>
  <div class="settings-card pwa-settings">
    <div class="pwa-settings-copy">
      <h3>{{ $t((pwa.installed || pwa.standalone) ? "pwa.installedLabel" : "pwa.cardTitle") }}</h3>
      <p>{{ $t(pwa.secure ? "pwa.installBenefit" : "pwa.secureOnly") }}</p>
      <p v-if="pwa.offlineReady" class="pwa-offline-note app-state-in" role="status">
        <i class="bi-check-circle" aria-hidden="true"></i>{{ $t("pwa.readyLabel") }}
      </p>
    </div>
    <button v-if="pwa.offer && !pwa.standalone && !pwa.installed" class="pwa-install-button" type="button" @click="installPwa">
      {{ $t("pwa.install") }}
    </button>
    <details v-else-if="pwa.secure && !pwa.standalone && !pwa.installed" class="pwa-install-help">
      <summary>{{ $t("pwa.helpInstall") }}</summary>
      <p>{{ $t("pwa.noPrompt") }}</p>
    </details>
  </div>
</template>

<script>
import { pwa, installPwa } from "../platform/webInstall.js";

export default {
  setup() {
    return { pwa, installPwa };
  },
};
</script>
