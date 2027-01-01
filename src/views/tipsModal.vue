<template>
  <div ref="modal" class="modal fade week-tips" id="tipsModal" tabindex="-1" aria-labelledby="tips-title" aria-hidden="true"
    :data-tips-layout-zoomed="desktopZoom > 1.01 ? 'true' : undefined" :style="{ '--tips-layout-zoom': desktopZoom }">
    <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
      <div class="modal-content">
        <header class="modal-header">
          <div><h2 class="modal-title" id="tips-title">{{ $t('tips.tips') }}</h2>
            <p v-if="reference" class="tips-summary">{{ $t('tips.total', { count: total }) }}</p></div>
          <button class="tips-close" type="button" @click="closeTips" :aria-label="$t('phone.close')">
            <i class="bi-x-lg" aria-hidden="true"></i>
          </button>
        </header>
        <div class="modal-body">
          <div class="help-modes" role="group" :aria-label="$t('tips.tips')">
            <button type="button" :aria-pressed="!reference" @click="reference = false">{{ $t('helpGuide.guide') }}</button>
            <button type="button" :aria-pressed="reference" @click="reference = true">{{ $t('helpGuide.reference') }}</button>
          </div>
          <section v-if="!reference" class="guide-step" aria-labelledby="guide-title">
            <div class="guide-progress">
              <span>{{ $t('welcome.step', { current: step + 1, total: steps.length }) }}</span>
              <span class="guide-progress-bars" aria-hidden="true">
                <span v-for="(_, i) in steps" :key="i" :class="{ 'guide-progress-filled': i <= step }"></span>
              </span>
            </div>
            <div :key="activeStep.key" class="guide-example">
              <span class="guide-icon"><i :class="activeStep.icon" aria-hidden="true"></i></span>
              <div>
                <span class="guide-example-label">{{ $t('helpGuide.example') }}</span>
                <strong>{{ $t(activeStep.example) }}</strong>
              </div>
            </div>
            <h3 id="guide-title" ref="stepTitle" tabindex="-1">{{ $t('helpGuide.' + activeStep.key + '.title') }}</h3>
            <p>{{ $t('helpGuide.' + activeStep.key + '.body') }}</p>
            <kbd v-if="activeStep.shortcut">{{ activeStep.shortcut }}</kbd>
          </section>
          <template v-else>
            <div class="tips-categories" role="group" :aria-label="$t('tips.categories')">
              <button v-for="group in groups" :key="group.key" type="button" :aria-pressed="group.key === currentGroup.key"
                @click="choose(group.key)">
                {{ $t('tips.groups.' + group.key) }} <span class="tips-count">{{ group.items.length }}</span>
              </button>
            </div>
            <section class="tips-content" role="status" aria-atomic="true">
              <h3>{{ $t('tips.groups.' + currentGroup.key) }}
                <span class="tips-position">{{ $t('tips.position', { current: safeIndex + 1, total: currentGroup.items.length }) }}</span>
              </h3>
              <p>{{ $t('tips.' + currentGroup.items[safeIndex]) }}</p>
            </section>
          </template>
        </div>
        <footer v-if="!reference" class="modal-footer">
          <button v-if="step > 0" class="tips-nav" type="button" @click="move(-1)">
            <i class="bi-chevron-left" aria-hidden="true"></i> {{ $t('welcome.back') }}
          </button>
          <span v-else></span>
          <button v-if="step < steps.length - 1" class="tips-nav guide-next" type="button" @click="move(1)">
            {{ $t('welcome.next') }} <i class="bi-chevron-right" aria-hidden="true"></i>
          </button>
          <button v-else class="tips-nav guide-next" type="button" @click="closeTips">{{ $t('helpGuide.done') }}</button>
        </footer>
        <footer v-else class="modal-footer">
          <button class="tips-nav" type="button" :disabled="safeIndex === 0" @click="index = safeIndex - 1">
            <i class="bi-chevron-left" aria-hidden="true"></i> {{ $t('tips.back') }}
          </button>
          <button class="tips-nav" type="button" :disabled="safeIndex >= currentGroup.items.length - 1" @click="index = safeIndex + 1">
            {{ $t('tips.next') }} <i class="bi-chevron-right" aria-hidden="true"></i>
          </button>
        </footer>
      </div>
    </div>
  </div>
</template>

<script>
import isElectron from "is-electron";
import { requestModalClose, cancelPendingModalClose } from "../helpers/modalClose.js";
import { mobilePlannerQuery } from "../helpers/plannerLayout.mjs";

export default {
  name: "tipsModal",
  props: { modifier: { type: String, default: "Ctrl" }, desktopZoom: { type: Number, default: 1 } },
  data: () => ({ current: "tasks", index: 0, mobile: false, reference: false, step: 0 }),
  computed: {
    steps() {
      const config = this.$store.getters.config;
      return [
        { key: this.mobile ? "capturePhone" : "capture", icon: "bi-plus-lg", example: "helpGuide.captureSample",
          shortcut: this.mobile ? null : this.modifier + "+Shift+Enter" },
        { key: this.mobile ? (config.calendar ? "planPhone" : "lists") : (config.calendar ? "plan" : "lists"),
          icon: config.calendar ? "bi-calendar-week" : "bi-list-task", example: config.calendar ? "helpGuide.planSample" : "helpGuide.listSample" },
        { key: this.mobile ? "detailsPhone" : "details", icon: "bi-pencil-square", example: "helpGuide.detailsSample" },
        ...(!this.mobile ? [{ key: "search", icon: "bi-search", example: "helpGuide.searchSample", shortcut: this.modifier + "+K" }] : []),
      ];
    },
    activeStep() { return this.steps[this.step]; },
    groups() {
      return [
        { key: "tasks", items: this.mobile
          ? ["addOnPhone", "detailsOnPhone", "tip18"] : ["tip1", "tip2", "tip3", "tip4", "tip7", "tip16", "tip17", "tip18"] },
        { key: "navigation", items: this.mobile ? ["weekOnPhone", "listsOnPhone"] : ["tip6", "tip8", "tip9"] },
        { key: "appearance", items: this.mobile ? ["appearanceDensity"] : ["tip5", "tip14", "tip15", "appearanceDensity"] },
        { key: "data", items: ["tip13", "offlineInstall"] },
      ];
    },
    currentGroup() { return this.groups.find((group) => group.key === this.current) || this.groups[0]; },
    total() { return this.groups.reduce((count, group) => count + group.items.length, 0); },
    safeIndex() { return Math.min(this.index, this.currentGroup.items.length - 1); },
  },
  mounted() {
    this.viewport = window.matchMedia(mobilePlannerQuery);
    this.updateViewport();
    this.$refs.modal.addEventListener("hidden.bs.modal", this.reset);
    this.viewport.addEventListener?.("change", this.updateViewport);
  },
  beforeUnmount() {
    cancelPendingModalClose(this.$refs.modal);
    this.viewport?.removeEventListener?.("change", this.updateViewport);
    this.$refs.modal?.removeEventListener("hidden.bs.modal", this.reset);
  },
  methods: {
    closeTips() { requestModalClose(this.$refs.modal); },
    choose(key) { this.current = key; this.index = 0; },
    async move(offset) {
      this.step = Math.max(0, Math.min(this.steps.length - 1, this.step + offset));
      await this.$nextTick();
      this.$refs.stepTitle?.focus();
    },
    reset() {
      this.reference = false;
      this.step = 0;
      this.choose("tasks");
      if (this.mobile) document.querySelector(".phone-toolbar button")?.focus();
    },
    updateViewport() {
      this.mobile = !isElectron() && this.viewport.matches;
      this.step = Math.min(this.step, this.steps.length - 1);
    },
  },
};
</script>

<style scoped>
.modal-dialog { max-width: min(540px, calc(100vw - 24px)); margin-inline: auto; }
/* Preserve the full header/footer and independent reading area at high zoom. */
[data-tips-layout-zoomed="true"] { --dialog-offset: 0px; }
[data-tips-layout-zoomed="true"] .modal-dialog {
  max-width: min(540px, calc(100vw / var(--tips-layout-zoom) - 24px));
  height: calc(100dvh / var(--tips-layout-zoom) - 24px);
  min-height: calc(100dvh / var(--tips-layout-zoom) - 24px);
  margin: 12px auto;
}
[data-tips-layout-zoomed="true"] .modal-content {
  max-height: calc(100dvh / var(--tips-layout-zoom) - 24px); min-height: 0; overflow: hidden;
}
[data-tips-layout-zoomed="true"] .modal-header,
[data-tips-layout-zoomed="true"] .modal-footer { flex-shrink: 0; }
[data-tips-layout-zoomed="true"] .modal-body { min-height: 0; flex: 1 1 auto; overflow: auto; }
@media (max-height: 560px) {
  [data-tips-layout-zoomed="true"] .modal-content { padding-bottom: 4px; }
  [data-tips-layout-zoomed="true"] .modal-header { padding-block: 5px; }
  [data-tips-layout-zoomed="true"] .modal-footer { padding-block: 3px; }
  [data-tips-layout-zoomed="true"] .modal-body { padding-block: 8px; }
}
.modal-header, .modal-footer { border-color: var(--week-line, #aeb9c1); }
.modal-title { font-size: 1.25rem; font-weight: 700; }
.tips-summary { margin: 3px 0 0; color: var(--week-muted, inherit); font-size: .85rem; }
.tips-categories { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
.tips-categories button, .tips-nav, .tips-close {
  border: 1px solid var(--week-line, #aeb9c1); background: var(--week-raised, transparent); color: inherit;
  min-height: 44px; padding: 7px 11px; border-radius: 14px; font-size: .88rem;
}
.tips-close { width: 44px; padding: 0; }
.tips-categories button[aria-pressed="true"] { background: var(--week-petal, #dce8f0); color: var(--week-onPetal, #33576e); }
.tips-count { margin-inline-start: 2px; font-weight: 700; font-variant-numeric: tabular-nums; }
.tips-content { background: var(--week-surface, transparent); border: 1px solid var(--week-line, #aeb9c1); border-radius: 16px; padding: 14px; min-height: 100px; }
.tips-content h3 { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 10px; font-size: .98rem; }
.tips-position { font-size: .78rem; color: var(--week-muted, inherit); font-variant-numeric: tabular-nums; }
.tips-content p { margin: 8px 0 0; }
.modal-footer { justify-content: space-between; }
.tips-nav:disabled { opacity: .55; }
.help-modes {
  display: inline-flex; gap: 4px; padding: 4px; border-radius: 17px;
  margin-bottom: 18px; background: var(--week-surface, transparent);
  border: 1px solid var(--week-line, #aeb9c1);
}
.help-modes button { border: 0; color: inherit; background: transparent; min-height: 44px; padding: 5px 14px; border-radius: 13px; }
.help-modes button[aria-pressed="true"] { background: var(--week-petal, #dce8f0); color: var(--week-onPetal, #33576e); font-weight: 650; }
.guide-progress { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; justify-content: space-between; font-size: .85rem; color: var(--week-muted, inherit); }
.guide-progress-bars { display: flex; gap: 4px; }
.guide-progress-bars > span { width: 17px; height: 4px; border-radius: 4px; background: var(--week-line, #aeb9c1); }
.guide-progress-bars > .guide-progress-filled { background: var(--week-primary, #33576e); }
.guide-example {
  display: flex; align-items: center; gap: 12px; margin: 12px 0 18px; padding: 14px;
  border: 1px solid var(--week-line, #aeb9c1); border-radius: 20px; background: var(--week-surface, transparent);
}
.guide-icon {
  display: grid; place-items: center; inline-size: 46px; block-size: 46px; flex: 0 0 46px;
  border-radius: 16px; font-size: 19px; color: var(--week-onPetal, #33576e); background: var(--week-petal, #dce8f0);
}
.guide-example-label { display: block; font-size: .78rem; color: var(--week-muted, inherit); }
.guide-step h3 { font-size: 1.13rem; font-weight: 700; }
.guide-step p { margin: 8px 0 10px; }
.guide-step kbd { color: inherit; background: var(--week-raised, transparent); border: 1px solid var(--week-line, #aeb9c1); padding: 4px 8px; border-radius: 8px; }
.guide-next { background: var(--week-primary, #33576e); color: var(--week-onPrimary, white); min-width: 100px; }
</style>
