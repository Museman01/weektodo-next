<template>
  <div class="welcome-step-content">
    <h4>{{ $t('settings.settings') }}</h4>
    <div class="settings-options welcome-control">
      <div class="settings-row">
        <label class="settings-row-label" for="welcomeOpenOnStartup">{{ $t("settings.openOnStartup") }}</label>
        <div class="form-check form-switch settings-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="welcomeOpenOnStartup" v-model="openOnStartup" @change="setOpenOnStart()" />
          <span class="settings-switch-track" aria-hidden="true"><span class="settings-switch-thumb">
            <i class="bi-check2" aria-hidden="true"></i>
          </span></span>
        </div>
      </div>
    </div>
    <div class="settings-options welcome-control">
      <div class="settings-row">
        <label class="settings-row-label" for="wlcomeRunInBackground">{{ $t("settings.runInBackground") }}</label>
        <div class="form-check form-switch settings-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="wlcomeRunInBackground" v-model="runInBackground" @change="setRunInBackground()" />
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
import configRepository from "../../repositories/configRepository";

export default {
  name: "languageView",
  data() {
    return {
      openOnStartup: this.$store.getters.config.openOnStartup,
      runInBackground: this.$store.getters.config.openOnStartup
    }
  },
  methods: {
    setOpenOnStart: function () {
      this.$nextTick(function () {
        const { ipcRenderer } = require('electron');
        ipcRenderer.send('set-open-on-startup', this.openOnStartup);
        this.$store.commit('updateConfig', { val: this.openOnStartup, key: "openOnStartup" });
        configRepository.update(this.$store.getters.config);
      });
    },
    setRunInBackground: function () {
      this.$nextTick(function () {
        const { ipcRenderer } = require('electron');
        ipcRenderer.send('set-run-in-background', this.runInBackground);
        this.$store.commit('updateConfig', { val: this.runInBackground, key: "runInBackground" });
        configRepository.update(this.$store.getters.config);
      });
    },
    next: function () {
      document.getElementById('welcome-3-tab').click();
    },
    back: function () {
      document.getElementById('welcome-2-tab').click();
    }
  }
}
</script>

