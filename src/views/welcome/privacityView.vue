<template>
  <div class="welcome-step-content">
    <h4>{{ $t('welcome.privacy') }}</h4>
    <p class="welcome-note">{{ $t(desktop ? 'welcome.privacyDesktop' : 'welcome.privacyText') }}</p>
    <div class="settings-options">
      <div class="settings-row">{{ $t("welcome.privacySub") }}</div>
      <div class="settings-row">{{ $t("welcome.webdavPath") }}</div>
    </div>
    <div class="settings-options welcome-control" v-if="reportingAvailable">
      <div class="settings-row">
        <label class="settings-row-label" for="sendReportErrors">{{ $t("settings.reportErrors") }}</label>
        <div class="form-check form-switch settings-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="sendReportErrors" v-model="reportErrors" @change="changeSendErrors()" />
          <span class="settings-switch-track" aria-hidden="true"><span class="settings-switch-thumb">
            <i class="bi-check2" aria-hidden="true"></i>
          </span></span>
        </div>
      </div>
    </div>
  </div>
  <div class="d-flex btn-footer mt-3">
    <button type="button" class="btn flex-fill" @click="back"><i class="bi-chevron-double-left"></i>
      {{ $t('welcome.back') }}
    </button>
    <button type="button" class="btn flex-fill" @click="next">{{ $t('welcome.next') }} <i
        class="bi-chevron-double-right"></i></button>
  </div>

</template>

<script>

import isElectron from "is-electron";
import configRepository from "../../repositories/configRepository";

export default {
  name: "backupView",
  data() {
    return {
      desktop: isElectron(),
      reportingAvailable: Boolean(process.env.VUE_APP_SENTRY_DNS),
      reportErrors: this.$store.getters.config.reportErrors
    }
  },
  methods: {
    changeSendErrors: function () {
      this.$nextTick(function () {
        this.$store.commit('updateConfig', { val: this.reportErrors, key: "reportErrors" });
        configRepository.update(this.$store.getters.config);
      });
    },
    next: function () {
      document.getElementById('welcome-4-tab').click();
    },
    back: function () {
      document.getElementById(this.desktop ? 'welcome-2-1-tab' : 'welcome-2-tab').click();
    }
  }
}
</script>

