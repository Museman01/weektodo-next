<template>
  <div class="welcome-step-content">
        <h4> {{ $t('welcome.theme') }}</h4>
        <fieldset class="welcome-styles settings-card">
          <legend>{{ $t('welcome.appearanceStyle') }}</legend>
          <div class="welcome-style-options">
            <label v-for="style in styles" :key="style.value" class="welcome-style-option">
              <input type="radio" name="welcome-appearance" :value="style.value"
                :checked="selectedStyle === style.value" @change="changeAppearance(style.value)">
              <span class="welcome-style-card" :style="stylePreview(style.value, darkTheme)" :data-style="style.value">
                <span class="welcome-style-art" aria-hidden="true"><i></i><i></i><i></i></span>
                <span>{{ $t(style.label) }}</span>
              </span>
            </label>
          </div>
        </fieldset>
    <div class="settings-options welcome-control">
      <div class="settings-row">
        <label class="settings-row-label" for="welcome-dark-mode">{{ $t("settings.darkTheme") }}</label>
        <div class="form-check form-switch settings-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="welcome-dark-mode" v-model="darkTheme" />
          <span class="settings-switch-track" aria-hidden="true"><span class="settings-switch-thumb">
            <i class="bi-check2" aria-hidden="true"></i>
          </span></span>
        </div>
      </div>
    </div>
        <p class="welcome-note">{{ $t("welcome.themeHint") }}</p>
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
import isElectron from "is-electron";
import { backgroundTokens, getBackgroundFamily } from "../../helpers/backgroundThemes.mjs";

const styles = [
  { value: "classic", label: "settings.backgroundGroups.traditional" },
  { value: "lagoon", label: "welcome.appearanceMaterial" },
  { value: "glassClear", label: "welcome.appearanceGlass" },
];

export default {
  name: "themeView",
  data: () => ({ styles }),
  computed: {
    darkTheme: {
      get() { return this.$store.getters.config.darkTheme; },
      set(val) { this.changePreference("darkTheme", val); },
    },
    selectedStyle() {
      const family = getBackgroundFamily(this.$store.getters.config.backgroundTheme);
      return family === "glass" ? "glassClear" : family === "m3e" ? "lagoon" : "classic";
    },
  },
  methods: {
    stylePreview: backgroundTokens,
    changePreference(key, val) {
      this.$store.commit("updateConfig", { key, val });
      configRepository.update(this.$store.getters.config);
    },
    changeAppearance(val) {
      this.changePreference("backgroundTheme", val);
    },
    next: function () {
      if (isElectron()) {
        document.getElementById('welcome-2-1-tab').click();
      } else {
        document.getElementById('welcome-3-tab').click();
      }
    },
    back: function () {
      document.getElementById('welcome-1-tab').click();
    }
  }
}
</script>

<style scoped>
.welcome-styles legend { font-size: 14px; font-weight: 680; float: none; width: auto; margin: 0 0 7px; }
.welcome-style-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .45rem; }
.welcome-style-option { cursor: pointer; position: relative; min-width: 0; }
.welcome-style-option input { position: absolute; opacity: 0; }
.welcome-style-card {
  display: flex; flex-direction: column; justify-content: center; gap: .45rem;
  min-height: 5rem; height: 100%; padding: .4rem;
  border-radius: 12px; text-align: center; font-size: .8rem;
  background: var(--settings-sheet);
  border: 1px solid var(--settings-stroke);
  color: var(--week-ink, inherit);
}
.welcome-style-art {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .15rem;
  padding: .3rem; height: 2rem; border-radius: .35rem;
  background: var(--week-canvas, rgba(125, 125, 125, .2));
}
.welcome-style-art i { border-radius: .25rem; background: var(--week-raised, rgba(125, 125, 125, .35)); }
.welcome-style-card[data-style="classic"] {
  --week-canvas: #fff; --week-raised: #f4f4f4; --week-ink: #212529;
  border-radius: 7px;
}
.dark-theme .welcome-style-card[data-style="classic"] {
  --week-canvas: #13171d; --week-raised: #21262d; --week-ink: #c9d1d9;
}
.welcome-style-card[data-style="classic"] .welcome-style-art,
.welcome-style-card[data-style="classic"] .welcome-style-art i { border-radius: 3px; }
.welcome-style-card[data-style="glassClear"] .welcome-style-art {
  background-image: linear-gradient(135deg, transparent 42%, color-mix(in srgb, var(--week-primary) 65%, transparent) 42% 60%, transparent 60%);
}
.welcome-style-card[data-style="glassClear"] .welcome-style-art i {
  background: color-mix(in srgb, var(--week-surface) 50%, transparent); border: 1px solid var(--glass-edge);
}
.welcome-style-option input:checked + .welcome-style-card { background: var(--settings-tint); border-color: var(--settings-accent); font-weight: 700; }
.welcome-style-option input:focus-visible + .welcome-style-card { outline: 2px solid var(--settings-accent); outline-offset: 2px; }


</style>