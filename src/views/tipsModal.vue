<template>
  <div class="modal fade week-tips" id="tipsModal" tabindex="-1" aria-labelledby="tips-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
      <div class="modal-content">
        <header class="modal-header">
          <div><h2 class="modal-title" id="tips-title">{{ $t('tips.tips') }}</h2>
            <p class="tips-summary">{{ $t('tips.total', { count: total }) }}</p></div>
          <button class="tips-close" type="button" data-bs-dismiss="modal" :aria-label="$t('phone.close')">
            <i class="bi-x-lg" aria-hidden="true"></i>
          </button>
        </header>
        <div class="modal-body">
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
        </div>
        <footer class="modal-footer">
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
import { mobilePlannerQuery } from "../helpers/plannerLayout.mjs";

export default {
  name: "tipsModal",
  data: () => ({ current: "tasks", index: 0, mobile: false }),
  computed: {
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
    this.viewport.addEventListener?.("change", this.updateViewport);
  },
  beforeUnmount() { this.viewport?.removeEventListener?.("change", this.updateViewport); },
  methods: {
    choose(key) { this.current = key; this.index = 0; },
    updateViewport() { this.mobile = !isElectron() && this.viewport.matches; },
  },
};
</script>

<style scoped>
.modal-dialog { max-width: min(540px, calc(100vw - 24px)); margin-inline: auto; }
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
</style>
