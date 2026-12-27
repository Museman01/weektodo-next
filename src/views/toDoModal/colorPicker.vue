<template>
  <div class="dropdown-center">
    <button v-if="!inline" id="btnTaskColorPicker" class="header-menu-icons color-trigger" type="button"
      data-bs-toggle="dropdown" :aria-label="$t('todoDetails.color')">
      <i :class="color && color !== 'none' ? 'bi-circle-fill' : 'bi-circle'"
        :style="color && color !== 'none' ? {color} : null" aria-hidden="true"></i>
    </button>
    <div class="task-palette" :class="{ 'dropdown-menu color-picker-dropdown': !inline }"
      :aria-label="$t('todoDetails.color')">
      <button v-for="shade in shades" :key="shade" class="colors-menu-icons"
        type="button" :aria-pressed="(color || 'none') === shade"
        :aria-label="shade === 'none' ? $t('todoDetails.noColor') : shade"
        @click="$emit('colorSelected', shade)">
        <i :class="shade === 'none' ? 'bi-circle' : 'bi-circle-fill'"
          :style="shade === 'none' ? null : { color: shade }" aria-hidden="true"></i>
      </button>
    </div>
  </div>
</template>

<script>
export default {
  name: "colorPicker",
  emits: ["colorSelected"],
  props: { color: { type: String, default: null }, inline: Boolean },
  data() {
    return { shades: ["none", "#77e785", "#06b6d4", "#5e6ef2", "#8b5cf6", "#ed56a1", "#ed544b", "#f97316", "#f9d54a", "#ba7956", "#6b7280", "#030712"] };
  },
};
</script>

<style scoped>
.color-trigger, .colors-menu-icons {
  background: transparent; border: 0; color: inherit; padding: 0;
  min-width: 33px; min-height: 33px; border-radius: 50%;
}
.color-trigger:focus-visible, .colors-menu-icons:focus-visible { outline: 2px solid var(--week-primary, #397899); }
.colors-menu-icons[aria-pressed="true"] { background: var(--week-petal, rgba(128,128,128,.18)); }
.task-palette:not(.dropdown-menu), .task-palette.show {
  display: grid; grid-template-columns: repeat(4, 44px); justify-content: start; gap: 3px; padding: 4px;
}
.colors-menu-icons { display: grid; place-items: center; width: 44px; height: 44px; }
</style>
