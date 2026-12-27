<template>
  <div class="welcome-step-content">
    <h4>{{ $t("welcome.welcome") }}</h4>
    <div class="settings-card">
          <label for="wizard-language" class="form-label">{{ $t("settings.language") }}</label>
          <planner-select id="wizard-language" :label="$t('settings.language')" :model-value="language"
            :options="languageOptions" @update:model-value="changeLanguage" />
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
import plannerSelect from "../../components/plannerSelect.vue";
import { interfaceLanguages } from "../../helpers/interfaceLanguage.mjs";
import configRepository from "../../repositories/configRepository";

export default {
  name: "languageView",
  components: { plannerSelect },
  computed: { languageOptions() { return this.interfaceLanguages.map(option => ({ value: option.id, label: option.name })); } },
  data() {
    return {
      interfaceLanguages,
      language: this.$store.getters.config.language,
      isElectron: require("is-electron"),
    };
  },
  methods: {
    changeLanguage: function (value) {
      this.language = value;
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

