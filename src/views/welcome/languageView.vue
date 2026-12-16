<template>
  <div class="welcome-step-content">
    <h4>{{ $t("welcome.welcome") }}</h4>
    <div class="settings-card">
          <label for="wizard-language" class="form-label">{{ $t("settings.language") }}</label>
          <select
            id="wizard-language"
            class="form-select"
            v-model="language"
            @change="changeLanguage"
          >
            <option v-for="option in interfaceLanguages" :key="option.id" :value="option.id">
              {{ option.name }}
            </option>
          </select>
    </div>
  </div>
  <div class="d-flex btn-footer mt-3">
    <button type="button" class="btn flex-fill invisible">
      <i class="bi-chevron-double-left"></i>
      {{ $t("welcome.back") }}
    </button>
    <button type="button" class="btn flex-fill" @click="next">
      {{ $t("welcome.next") }} <i class="bi-chevron-double-right"></i>
    </button>
  </div>
</template>

<script>
import { interfaceLanguages } from "../../helpers/interfaceLanguage.mjs";
import configRepository from "../../repositories/configRepository";

export default {
  name: "languageView",
  data() {
    return {
      interfaceLanguages,
      language: this.$store.getters.config.language,
      isElectron: require("is-electron"),
    };
  },
  methods: {
    changeLanguage: function () {
      this.$nextTick(function () {
        this.$store.commit("updateConfig", { val: this.language, key: "language" });
        configRepository.update(this.$store.getters.config);
        this.$i18n.locale = this.language;

        if (this.isElectron()) {
          const { ipcRenderer } = require("electron");
          ipcRenderer.send("set-tray-context-menu-label", { open: this.$t("ui.open"), quit: this.$t("ui.quit") });
        }
      });
    },
    next: function () {
      document.getElementById("welcome-2-tab").click();
    },
  },
};
</script>

