<template>
  <div class="background-picker mb-3">
    <h6 v-if="!categoryPicker" class="picker-heading">{{ $t("settings.backgroundPick") }}</h6>
    <div v-if="categoryPicker" class="theme-picker-toolbar">
      <div class="theme-categories" :data-group="visibleGroup" role="group" :aria-label="$t('settings.backgroundPick')">
        <button v-for="group in groups" :key="group.id" type="button"
          :aria-pressed="visibleGroup === group.id" @click="visibleGroup = group.id">
          <i class="bi-check2 theme-segment-check" aria-hidden="true"></i>
          <span>{{ $t("settings.backgroundGroups." + group.id) }}</span>
        </button>
      </div>
      <span class="theme-current"><span>{{ $t("settings.currentTheme") }}</span>
        <strong>{{ themeLabel(selectedName) }}</strong>
      </span>
    </div>
    <fieldset v-for="group in activeGroups" :key="group.id" class="background-group" :class="{ 'background-group--animated': categoryPicker }">
      <legend :class="{ 'visually-hidden': categoryPicker }">{{ $t("settings.backgroundGroups." + group.id) }}</legend>
      <section v-for="section in group.sections" :key="section.id" class="background-section">
        <h6 v-if="group.sections.length > 1" class="section-heading">
          {{ $t("settings.backgroundGroups." + section.id) }}
        </h6>
        <div class="background-options">
          <label v-for="name in section.names" :key="name" class="background-choice" @click.capture="rememberOrigin(name, $event)">
            <input
              type="radio"
              name="week-background"
              :value="name"
              :checked="selectedName === name"
              @change="selectTheme(name, $event)"
            />
            <span class="choice-card" :style="preview(name, dark)" :data-week-background="name"
              :data-background-family="section.id">
              <span class="theme-art background-swatch" aria-hidden="true">
                <span class="swatch-block"></span><span class="swatch-accent"></span>
              </span>
              <span class="choice-title">{{ themeLabel(name) }}</span>
            </span>
          </label>
        </div>
      </section>
    </fieldset>
  </div>
</template>

<script>
import { nextTick } from "vue";
import { revealTheme } from "../helpers/themeReveal.mjs";
import { backgroundGroups, backgroundTokens, getBackgroundName } from "../helpers/backgroundThemes.mjs";

export default {
  name: "backgroundPicker",
  emits: ["select"],
  props: { value: String, dark: Boolean, categoryPicker: Boolean },
  data: () => ({ groups: backgroundGroups, visibleGroup: "modern" }),
  computed: {
    selectedName() { return getBackgroundName(this.value); },
    activeGroups() { return this.categoryPicker ? this.groups.filter((group) => group.id === this.visibleGroup) : this.groups; },
  },
  watch: {
    selectedName: { immediate: true, handler(name) {
      this.visibleGroup = this.groups.find((group) => group.sections.some((section) => section.names.includes(name)))?.id || "modern";
    } },
  },
  methods: {
    preview: backgroundTokens,
    themeLabel(name) {
      return this.$t("settings.backgroundNames." + (name === "white" && this.dark ? "black" : name));
    },
    rememberOrigin(name, { detail, clientX, clientY }) {
      // Clicking a label forwards another click to the radio without the original coordinates.
      // Use the real click only for the change from this activation, never for a later keyboard change.
      if (!detail || this.selectedName === name) return;
      const press = { name, x: clientX, y: clientY };
      this.revealOrigin = press;
      setTimeout(() => { if (this.revealOrigin === press) this.revealOrigin = null; }, 0);
    },
    selectTheme(name, event) {
      if (name === this.selectedName) return;
      const point = this.revealOrigin?.name === name ? this.revealOrigin : null;
      this.revealOrigin = null;
      revealTheme(event.currentTarget.nextElementSibling, async () => {
        this.$emit("select", name);
        // The settings handler commits on the next tick; wait until Vue paints that commit.
        await nextTick();
        await nextTick();
      }, point);
    },
  },
};
</script>

<style scoped>
.picker-heading { margin-bottom: 0.65rem; }
.background-group + .background-group {
  border-top: 1px solid var(--week-line, rgba(127, 127, 127, 0.32));
  padding-top: 0.65rem;
}
.background-group legend {
  font-size: 0.9rem;
  font-weight: 600;
  float: none;
  margin: 0 0 0.4rem;
}
.background-section { margin: 0 0 0.75rem; }
.section-heading { font-size: 0.77rem; margin-bottom: 0.35rem; }
.background-options {
  display: grid;
  /* Keep the empty tracks, so a shorter group never expands its cards. */
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 6rem), 1fr));
  gap: 0.45rem;
}
.background-choice {
  position: relative;
  cursor: pointer;
  min-width: 0;
}
.background-choice input {
  position: absolute;
  opacity: 0;
}
.choice-card {
  --week-spark: var(--week-primary, #515867);
  --week-surface: #f8f9fa;
  --week-ink: #293145;
  display: block;
  padding: 5px;
  min-block-size: 4.5rem;
  block-size: 100%;
  background: var(--week-surface);
  color: var(--week-ink);
  border: 2px solid transparent;
  border-radius: 16px 16px 11px 11px;
  text-align: center;
}
.dark-theme .choice-card {
  --week-surface: #262930;
  --week-ink: #e1e5eb;
}
.background-choice input:checked + .choice-card {
  border-color: currentColor;
}
.background-choice input:focus-visible + .choice-card {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.background-swatch {
  position: relative;
  display: block;
  height: 36px;
  border-radius: 11px 11px 7px 7px;
  background-color: #fff;
  border: 1px solid rgba(127, 127, 127, 0.24);
}
.dark-theme .background-swatch {
  background-color: #13171d;
}
.swatch-block, .swatch-accent {
  position: absolute;
  display: block;
}
.swatch-block {
  background: var(--week-petal, #e5e6ec);
  border-radius: 8px 8px 4px 4px;
  width: 54%;
  height: 15px;
  inset: auto auto 4px 4px;
}
.swatch-accent {
  background: var(--week-spark, var(--week-primary, #515867));
  width: 25%;
  height: 10px;
  border-radius: 999px;
  inset: 4px 5px auto auto;
}
.choice-card[data-background-family="glass"] .background-swatch {
  background-color: var(--week-canvas);
  background-image: var(--glass-coat, none);
}
/* A few quiet lines behind the first four sample panels make clarity,
   matte opacity, soft sheen and icy tint visible at thumbnail scale. These
   are decorative only and do not add a blur layer to the settings grid. */
.choice-card:is([data-week-background="glassClear"], [data-week-background="glassSilk"], [data-week-background="glassPrism"], [data-week-background="glassFrost"]) .background-swatch::before {
  content: "";
  position: absolute;
  inset: 7px 42% 5px 6px;
  border-radius: 5px;
  background: repeating-linear-gradient(to bottom, transparent 0 5px, color-mix(in srgb, var(--week-primary) 30%, transparent) 5px 6px, transparent 6px 9px);
  pointer-events: none;
}
.choice-card[data-background-family="glass"] .swatch-block {
  background: var(--glass-coat, none), linear-gradient(135deg, var(--glass-reflection), transparent 70%), var(--glass-surface);
  border: 1px solid var(--glass-edge);
  box-shadow: inset 0 1px 0 var(--glass-reflection);
}
/* A classic thumbnail must not inherit the palette of the currently active
   modern theme. Its little sample uses the same rectangular legacy controls. */
.choice-card[data-background-family="flat"],
.choice-card[data-background-family="flat"] .background-swatch,
.choice-card[data-background-family="flat"] :is(.swatch-block,.swatch-accent) { border-radius: 5px; }
.choice-card[data-week-background="classic"] {
  --week-canvas: #fff; --week-surface: #f4f4f4; --week-ink: #212529; --week-spark: #44617d;
}
.dark-theme .choice-card[data-week-background="classic"] {
  --week-canvas: #13171d; --week-surface: #21262d; --week-ink: #c9d1d9; --week-spark: #527397;
}
.choice-card[data-background-family="flat"] .background-swatch {
  background-color: var(--week-canvas, #fff);
}
.dark-theme .choice-card[data-background-family="flat"] .background-swatch {
  background-color: var(--week-canvas, #13171d);
}
.choice-card[data-background-family="flat"] .swatch-block {
  background: var(--week-surface, #e5e6ec);
}
.choice-title {
  display: block;
  margin-top: 4px;
  font-size: 0.75rem;
  line-height: 1.2;
}
</style>
