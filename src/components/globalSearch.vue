<template>
  <dialog ref="dialog" class="global-search app-native-dialog" :class="{ 'search-visual-limited': viewportLimited, 'search-compact': viewportCompact, 'search-tiny': viewportTiny, 'search-mobile': mobile, 'search-zoomed': desktopZoom > 1.01 }"  :style="{ '--search-layout-zoom': desktopZoom }" aria-labelledby="workspace-search-title" @cancel.prevent="cancelFromKeyboard" @click.self="$emit('close')">
    <div class="global-search-panel">
      <div class="search-top">
      <header class="search-heading">
        <h2 id="workspace-search-title">{{ $t("workspaceSearch.title") }}</h2>
        <button v-if="hasScope" type="button" class="search-scope" :aria-pressed="scoped"
          :aria-label="$t('workspaceSearch.scopeLabel', { context: scope.label })" :title="scope.label"
          @click="toggleScope($event)">{{ $t(scope.dated ? "workspaceSearch.thisDate" : "workspaceSearch.thisList") }}</button>
        <button type="button" class="search-close" :aria-label="$t('workspaceSearch.close')" @click="$emit('close')">
          <i class="bi-x-lg" aria-hidden="true"></i>
        </button>
      </header>
      <div class="search-field">
        <i class="bi-search" aria-hidden="true"></i>
        <input ref="input" v-model="query" type="search" autocomplete="off"
          role="combobox" aria-autocomplete="list" :aria-label="$t('workspaceSearch.prompt')"
          :aria-expanded="Boolean(results.length)" aria-controls="workspace-search-results"
          :aria-activedescendant="results[active] ? 'workspace-search-option-' + active : undefined"
          :placeholder="$t(mobile ? 'workspaceSearch.mobilePrompt' : 'workspaceSearch.prompt')" @keydown="onKeydown" @compositionstart="composing = true" @compositionend="composing = false" @blur="composing = false" />
        <button v-if="query" type="button" class="search-clear" :aria-label="$t('workspaceSearch.clear')" @click="clearQuery">
          <i class="bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
      </div>
      <div v-if="query.trim() && !loading && !failed" class="search-filters" role="group" :aria-label="$t('workspaceSearch.filters')">
        <button v-for="option in filters" :key="option.key" type="button" :aria-pressed="filter === option.key"
          :aria-label="$t('workspaceSearch.filterCount', { label: option.label, count: matches.counts[option.key] })"
          @click="chooseFilter(option.key, $event)">
          {{ option.label }} <span aria-hidden="true">{{ matches.counts[option.key] }}</span>
        </button>
      </div>
      <p v-if="failed" class="search-message" role="alert">{{ $t("workspaceSearch.error") }}</p>
      <p v-else-if="loading" class="search-message" role="status">{{ $t("workspaceSearch.loading") }}</p>
      <p v-else-if="query.trim() && !results.length" class="search-message" role="status">{{ $t("workspaceSearch.empty") }}</p>
      <p v-else-if="!query.trim()" class="search-message">{{ $t("workspaceSearch.hint") }}</p>
      <button v-if="mobile && !query.trim() && lastSearch && !failed" type="button" class="search-repeat"
        :aria-label="repeatLabel" :title="repeatLabel" @click="repeatSearch">
        <i class="bi-clock" aria-hidden="true"></i><span>{{ repeatLabel }}</span><i class="bi-chevron-right" aria-hidden="true"></i>
      </button>
      <div class="search-results" id="workspace-search-results" ref="results" role="listbox" :aria-label="$t('workspaceSearch.results')" v-show="results.length">
        <div v-for="(result, i) in results" :id="'workspace-search-option-' + i"
          :key="result.kind + ':' + result.id + ':' + (result.index ?? '')"
          class="search-result" :class="{ 'search-result-completed': result.kind === 'task' && result.checked }" role="option" :aria-selected="active === i" @click="take(result)">
          <i :class="result.kind === 'list' ? 'bi-list-task' : result.checked ? 'bi-check-circle' : 'bi-circle'" aria-hidden="true"></i>
          <div class="search-copy">
            <strong>{{ result.title }}</strong>
            <small>{{ resultContexts[i] }}</small>
            <small v-if="result.teaser" class="search-teaser">{{ result.teaser }}</small>
            <small v-if="result.subtaskTeaser" class="search-teaser search-subtask">
              <i :class="result.subtaskChecked ? 'bi-check-circle' : 'bi-list-check'" aria-hidden="true"></i>
              {{ $t(result.subtaskChecked ? "workspaceSearch.completedSubtask" : "workspaceSearch.subtask") }}: {{ result.subtaskTeaser }}
            </small>
          </div>
        </div>
      </div>
      <footer v-if="!mobile || results.length" class="search-footer">
        <span v-if="matches.pages > 1" class="search-pagination">
          <span role="status">{{ $t("workspaceSearch.range", { first: matches.offset + 1, last: matches.offset + results.length, count: total }) }}</span>
          <span class="search-page-controls">
            <button type="button" :disabled="matches.page === 0" :aria-label="$t('workspaceSearch.previousPage')" @click="changePage(-1, $event)"><i class="bi-chevron-left" aria-hidden="true"></i></button>
            <button type="button" :disabled="matches.page + 1 === matches.pages" :aria-label="$t('workspaceSearch.nextPage')" @click="changePage(1, $event)"><i class="bi-chevron-right" aria-hidden="true"></i></button>
          </span>
        </span>
        <span v-else-if="query.trim() && !loading && !failed && total" role="status">{{ $t("workspaceSearch.matchCount", { count: total }) }}</span>
        <span v-else>{{ $t(mobile ? "workspaceSearch.tapHint" : "workspaceSearch.openHint") }}</span>
        <span v-if="!mobile"><kbd>{{ modifier }}+Shift+Enter</kbd> {{ $t("quickCapture.title") }}</span>
      </footer>
    </div>
  </dialog>
</template>

<script>
import { nextTick, markRaw } from "vue";
import { makeSearchIndexIncremental, readStoredTaskLists, createWorkspaceRanker, filterWorkspaceRanked, workspaceSearchPage, searchContextLabels, SEARCH_PAGE_SIZE } from "../helpers/globalSearch.mjs";
import { withDb } from "../repositories/withDb.js";
import { captureViewport } from "../helpers/captureViewport.mjs";
import { closeNativeDialog, cancelNativeDialogExit, waitForNativeDialogClose, waitForNativeDialogPaint } from "../helpers/nativeDialogMotion.mjs";

export default {
  name: "globalSearch",
  props: { visible: Boolean, mobile: Boolean, lists: { type: Array, default: () => [] }, modifier: { type: String, default: "Ctrl" }, scope: { type: Object, default: null } },
  emits: ["close", "navigate"],
  data: () => ({ ranker: markRaw(createWorkspaceRanker()), composing: false, query: "", lastSearch: null, filter: "all", scoped: false, page: 0, index: [], active: 0, generation: 0, failed: false, loading: false, viewportLimited: false, viewportCompact: false, viewportTiny: false, desktopZoom: 1 }),
  computed: {
    // Scope is captured when search opens. A responsive layout change
    // must not broaden a live query or discard its selected scope. Desktop
    // searches opened normally still have no scope.
    hasScope() { return !!this.scope?.id; },
    scopeId() { return this.hasScope && this.scoped ? this.scope.id : null; },
    repeatLabel() {
      const previous = this.lastSearch;
      if (!previous) return "";
      return this.$t(previous.scopeId && previous.scopeId !== this.scope?.id && !this.scoped ? "workspaceSearch.repeatGlobal" : "workspaceSearch.repeat",
        { query: previous.query });
    },
    filters() { return (this.scopeId ? ["all","pending","completed"] : ["all","pending","completed","lists"])
      .map(key => ({ key, label: this.$t("workspaceSearch." + key) })); },
    rankedAll() { return this.ranker.rank(this.index, this.query, this.scopeId); },
    ranked() { return filterWorkspaceRanked(this.rankedAll, this.filter); },
    matches() { return workspaceSearchPage(this.ranked, this.page); },
    results() { return this.matches.results; },
    total() { return this.matches.total; },
    searchDateFormatter() {
      const locale = this.$i18n.locale === "zh_cn" ? "zh-CN" : "en";
      return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" });
    },
    resultContexts() {
      return searchContextLabels(this.results, date => this.searchDateFormatter.format(date), {
        list: this.$t("workspaceSearch.list"), completed: this.$t("workspaceSearch.completed"), pending: this.$t("workspaceSearch.pending"),
      });
    },
  },
  watch: {
    visible() { this.syncDialog(); },
    query() { this.resetResults(); },
    filter() { this.resetResults(); },
    scopeId() { this.resetResults(); },
    hasScope(value) { if (!value) this.scoped = false; },
    mobile(value) {
      if (this.visible) this.updateDesktopZoom();
      if (value && this.visible) this.startViewportTracking();
      else this.stopViewportTracking();
    },
  },
  mounted() { this.syncDialog(); },
  beforeUnmount() { cancelNativeDialogExit(this.$refs.dialog); this.generation++; this.ranker.clear(); this.stopViewportTracking(); },
  methods: {
    updateDesktopZoom() {
      const root = this.$refs.dialog?.closest(".app-body");
      this.desktopZoom = !this.mobile && root ? Number(root.currentCSSZoom) || parseFloat(getComputedStyle(root).zoom) || 1 : 1;
    },
    clearSearchViewport() {
      const style = this.$refs.dialog?.style;
      for (const property of ["--search-viewport-height", "--search-viewport-top", "--search-viewport-bottom"]) style?.removeProperty(property);
      this.viewportLimited = this.viewportCompact = this.viewportTiny = false;
    },
    updateSearchViewport() {
      if (!this.trackingViewport || !this.mobile || !this.visible) return;
      const dialog = this.$refs.dialog;
      const viewport = window.visualViewport;
      // Pinch zoom is a user-controlled view, not a software keyboard.
      if (viewport?.scale > 1.01) {
        this.clearSearchViewport();
        return;
      }
      const usable = captureViewport(window.innerHeight, viewport?.height, viewport?.offsetTop);
      const top = window.innerHeight - usable.height - usable.bottom;
      dialog.style.setProperty("--search-viewport-height", usable.height + "px");
      dialog.style.setProperty("--search-viewport-top", top + "px");
      dialog.style.setProperty("--search-viewport-bottom", usable.bottom + "px");
      this.viewportLimited = top > 1 || usable.height < window.innerHeight - 1;
      this.viewportCompact = usable.height <= 440;
      this.viewportTiny = usable.height < 220;
      // Keep keyboard navigation's active result visible after the available
      // height changes. A touch reader who has scrolled the results is not
      // snapped back to the first row when the keyboard is dismissed.
      nextTick(() => {
        if (this.trackingViewport && document.activeElement === this.$refs.input) this.ensureActiveVisible();
      });
    },
    startViewportTracking() {
      if (!this.mobile) return;
      if (!this.trackingViewport) {
        this.trackingViewport = true;
        window.addEventListener("resize", this.updateSearchViewport);
        window.visualViewport?.addEventListener("resize", this.updateSearchViewport);
        window.visualViewport?.addEventListener("scroll", this.updateSearchViewport);
      }
      this.updateSearchViewport();
    },
    stopViewportTracking() {
      this.trackingViewport = false;
      window.removeEventListener("resize", this.updateSearchViewport);
      window.visualViewport?.removeEventListener("resize", this.updateSearchViewport);
      window.visualViewport?.removeEventListener("scroll", this.updateSearchViewport);
      this.clearSearchViewport();
    },
    async syncDialog() {
      const dialog = this.$refs.dialog;
      const generation = ++this.generation;
      this.ranker.clear();
      if (!this.visible) {
        if (dialog.open) await closeNativeDialog(dialog);
        await waitForNativeDialogPaint(dialog);
        if (this.visible || generation !== this.generation) return;
        this.stopViewportTracking();
        this.index = [];
        this.loading = false;
        return;
      }
      cancelNativeDialogExit(dialog);
      this.composing = false;
      this.query = "";
      this.filter = "all";
      this.scoped = false;
      this.page = 0;
      this.index = [];
      this.active = 0;
      this.failed = false;
      this.loading = true;
      this.updateDesktopZoom();
      if (!dialog.open) dialog.showModal();
      this.startViewportTracking();
      this.$refs.input.focus();
      try {
        const stored = await withDb(readStoredTaskLists);
        const cancelled = () => !this.visible || generation !== this.generation;
        if (cancelled()) return;
        const index = await makeSearchIndexIncremental(stored, this.lists, { cancelled });
        if (index && !cancelled()) this.index = markRaw(index);
      } catch {
        if (this.visible && generation === this.generation) this.failed = true;
      } finally {
        if (generation === this.generation) this.loading = false;
      }
    },
    waitForClose() { return waitForNativeDialogClose(this.$refs.dialog); },
    scrollToStart() {
      nextTick(() => { if (this.$refs.results) this.$refs.results.scrollTop = 0; });
    },
    clearQuery() {
      this.lastSearch = null;
      this.query = "";
      this.filter = "all";
      this.composing = false;
      this.resetResults();
      nextTick(() => this.$refs.input?.focus({ preventScroll: true }));
    },
    resetResults() {
      this.page = 0;
      this.active = 0;
      this.scrollToStart();
    },
    changePage(direction, event) {
      const page = this.matches.page + direction;
      if (page < 0 || page >= this.matches.pages) return;
      this.page = page;
      this.active = 0;
      this.scrollToStart();
      if (event.detail === 0) this.$refs.input.focus({ preventScroll: true });
    },
    toggleScope(event) {
      if (!this.hasScope) return;
      this.scoped = !this.scoped;
      if (this.scoped && this.filter === "lists") this.filter = "all";
      if (event.detail === 0) this.$refs.input.focus({ preventScroll: true });
    },
    chooseFilter(key, event) {
      this.filter = key;
      this.active = 0;
      if (event.detail === 0) this.$refs.input.focus({ preventScroll: true });
    },
    repeatSearch() {
      const previous = this.lastSearch;
      if (!this.mobile || !previous) return;
      // Recall only a search that was actually used to open an item. The
      // index is always refreshed when opening search; never cache results.
      this.scoped = this.hasScope && (this.scoped || !!previous.scopeId && previous.scopeId === this.scope?.id);
      this.filter = this.scoped && previous.filter === "lists" ? "all" : previous.filter;
      this.query = previous.query;
      this.composing = false;
      this.resetResults();
      nextTick(() => this.$refs.input?.focus({ preventScroll: true }));
    },
    take(result) {
      if (!result) return;
      if (this.mobile && this.query.trim()) {
        // Ephemeral single-use query, no search history or storage writes.
        this.lastSearch = { query: this.query.trim(), scopeId: this.scopeId, filter: this.filter };
      }
      this.$emit("navigate", result);
    },
    async focusMatch(position) {
      if (!this.total) return;
      const index = (position + this.total) % this.total;
      this.page = Math.floor(index / SEARCH_PAGE_SIZE);
      this.active = index % SEARCH_PAGE_SIZE;
      await nextTick();
      this.ensureActiveVisible();
    },
    ensureActiveVisible() {
      const list = this.$refs.results;
      const option = list?.children[this.active];
      if (!option) return;
      // Only the result list scrolls. The search box, filters and page
      // controls stay where the user put them, including on short screens.
      const bounds = list.getBoundingClientRect(), row = option.getBoundingClientRect();
      const zoom = Number(list.currentCSSZoom) || parseFloat(getComputedStyle(list.closest(".app-body") || list).zoom) || 1;
      if (row.top < bounds.top || row.height > bounds.height && row.bottom > bounds.bottom) list.scrollTop += (row.top - bounds.top) / zoom;
      else if (row.bottom > bounds.bottom) list.scrollTop += (row.bottom - bounds.bottom) / zoom;
    },
    cancelFromKeyboard() {
      if (!this.composing) this.$emit("close");
    },
    async onKeydown(event) {
      if (this.composing || event.isComposing || event.keyCode === 229) {
        // Suppress the application's key defaults (including native page
        // scrolling) while the input method owns candidate navigation.
        if (["Enter", "Escape", "ArrowDown", "ArrowUp", "PageDown", "PageUp"].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.$emit("close");
        return;
      }
      if (!this.results.length) return;
      if (event.key === "Enter") {
        event.preventDefault();
        this.take(this.results[this.active]);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        await this.focusMatch(this.matches.offset + this.active + step);
      } else if (event.key === "PageDown" || event.key === "PageUp") {
        event.preventDefault();
        const step = event.key === "PageDown" ? 1 : -1;
        const page = Math.max(0, Math.min(this.matches.pages - 1, this.matches.page + step));
        await this.focusMatch(Math.min(this.total - 1, page * SEARCH_PAGE_SIZE + this.active));
      }
    },
  },
};
</script>

<style scoped>
.global-search {
  --search-ink: var(--week-ink, #233440); --search-bg: var(--week-raised, #f9fbfd);
  --search-muted: var(--week-muted, #516475); --search-line: var(--week-line, #d3dee7);
  --search-accent: var(--week-primary, #315e79); --search-tint: var(--week-petal, #e1edf3);
  inset: 0; margin: auto; width: min(650px, calc(100% - 24px)); max-height: min(80dvh, 650px);
  padding: 0; border: 1px solid var(--search-line); border-radius: 22px;
  background: var(--search-bg); color: var(--search-ink); box-shadow: 0 20px 64px #16273535;
}
.global-search::backdrop { background: #18222b59; }
.global-search-panel { display: grid; gap: 10px; padding: 14px; }
/* CSS zoom enlarges viewport units as well as content. Bound only the
   enlarged desktop dialog in its own local units; preserve mobile and
   ordinary desktop geometry. Keep the heading/footer outside result scroll. */
.global-search.search-zoomed {
  --search-local-height: calc(100dvh / var(--search-layout-zoom) - 16px);
  width: min(650px, calc(100vw / var(--search-layout-zoom) - 24px));
  max-height: min(650px, var(--search-local-height));
}
.global-search.search-zoomed .global-search-panel {
  display: flex; flex-direction: column; box-sizing: border-box;
  max-height: min(648px, calc(var(--search-local-height) - 2px));
}
.global-search.search-zoomed :is(.search-top, .search-filters, .search-footer, .search-message) { flex: 0 0 auto; }
.global-search.search-zoomed .search-results { flex: 1 1 auto; min-height: 53px; max-height: min(48dvh, 420px); }
.search-top { display: grid; gap: inherit; min-width: 0; }
.search-heading, .search-field, .search-result { display: flex; align-items: center; gap: 9px; }
.search-heading { justify-content: space-between; }
.search-heading h2 { flex: 1; min-width: 0; font-size: 18px; font-weight: 670; margin: 0; }
.search-scope { min-height: 44px; min-width: 44px; flex: 0 0 auto; padding: 4px 8px; border: 1px solid var(--search-line); border-radius: 12px; background: transparent; color: inherit; font-size: 12px; white-space: nowrap; }
.search-scope[aria-pressed="true"] { background: var(--search-tint); color: var(--week-onPetal, #193747); border-color: var(--search-accent); font-weight: 650; }
.search-scope:focus-visible { outline: 2px solid var(--search-accent); outline-offset: 2px; }
.search-close { flex: 0 0 44px; min-width: 44px; min-height: 44px; border: 0; border-radius: 13px; background: transparent; color: inherit; }
.search-close, .search-result { transition: color var(--m3-fast-effects-time) var(--m3-fast-effects), background-color var(--m3-fast-effects-time) var(--m3-fast-effects); }
.search-close:hover { background: var(--search-tint); }
.search-field { padding-inline: 12px; border: 1px solid var(--search-line); border-radius: 13px; }
.search-field:focus-within { outline: 2px solid var(--search-accent); }
.search-field i, .search-result > i { color: var(--search-accent); }
.search-field input { border: 0; outline: 0; background: transparent; color: inherit; width: 100%; min-width: 0; flex: 1 1 auto; min-height: 48px; font-size: 16px; }
.search-field input::-webkit-search-cancel-button { appearance: none; display: none; }
.search-field:has(.search-clear) { padding-inline-end: 4px; }
.search-clear { flex: 0 0 44px; min-width: 44px; min-height: 44px; border: 0; border-radius: 12px; background: transparent; color: var(--search-ink); }
.search-clear:hover { background: var(--search-tint); }
.search-clear:focus-visible { outline: 2px solid var(--search-accent); outline-offset: 1px; }
/* The rounded wrapper already supplies the keyboard focus ring. */
.global-search .search-field input:focus-visible { outline: none !important; box-shadow: none !important; }
.search-filters { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }
.search-filters button { min-height: 34px; border-radius: 12px; border: 1px solid var(--search-line); padding: 4px 9px; color: inherit; background: transparent; font-size: 12px; }
.search-filters button[aria-pressed="true"] { background: var(--search-tint); color: var(--week-onPetal, #193747); border-color: var(--search-accent); font-weight: 650; }
.search-filters button:focus-visible { outline: 2px solid var(--search-accent); outline-offset: 2px; }
.search-filters span { font-variant-numeric: tabular-nums; opacity: .85; }
@media (pointer: coarse) { .search-filters button { min-height: 44px; } }
.search-message, .search-footer { font-size: 13px; color: var(--search-muted); margin: 0; }
.search-results:not([style*="display: none"]) { animation: app-state-enter var(--m3-fast-effects-time) var(--m3-fast-effects) both; }
.search-results { max-height: min(48dvh, 420px); overflow: auto; overscroll-behavior: contain; }
.search-result { padding: 8px 9px; min-height: 53px; border-radius: 12px; cursor: pointer; overflow-wrap: anywhere; }
.search-result[aria-selected="true"], .search-result:hover { background: var(--search-tint); color: var(--week-onPetal, #193747); }
.search-repeat {
  display: grid; grid-template-columns: 22px minmax(0, 1fr) 18px; align-items: center; gap: 8px;
  min-height: 44px; min-width: 0; padding: 6px 10px; text-align: start; border: 1px solid var(--search-line);
  border-radius: 12px; color: var(--search-ink); background: transparent; font-size: 14px; flex: 0 0 auto;
}
.search-repeat span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.search-repeat i { color: var(--search-accent); text-align: center; }
.search-repeat:hover { background: var(--search-tint); }
.search-repeat:focus-visible { outline: 2px solid var(--search-accent); outline-offset: 2px; }
.search-copy { display: grid; gap: 2px; }
.search-copy strong { font-size: 14px; }
.search-copy small { font-size: 12px; color: var(--search-muted); }
.search-teaser { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden; }
.search-subtask i { color: var(--search-accent); }
.search-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px; }
.search-pagination { min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex: 1 1 auto; font-variant-numeric: tabular-nums; }
.search-page-controls { display: flex; gap: 4px; flex: none; }
.search-page-controls button { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 0; background: var(--search-tint); color: var(--search-ink); border: 1px solid var(--search-line); border-radius: 12px; }
.search-page-controls button:disabled { opacity: .45; cursor: default; }
.search-page-controls button:focus-visible { outline: 2px solid var(--search-accent); outline-offset: 2px; }
.search-footer kbd { background: var(--search-tint); color: var(--search-ink); }
/* Match the mobile task and list navigation hierarchy without changing
   the desktop search or the glass material of its dialog and controls. */
.search-mobile .search-result {
  display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 8px;
  align-items: start; padding: 8px 6px; min-height: 54px;
}
.search-mobile .search-result > i { font-size: 19px; line-height: 1.2; text-align: center; margin-block-start: 1px; }
.search-mobile .search-copy { min-width: 0; gap: 1px; }
.search-mobile .search-copy strong { font-size: 16px; font-weight: 550; line-height: 1.3; }
.search-mobile .search-result-completed .search-copy strong { text-decoration: line-through; color: var(--search-muted); }
#app-container[data-background-family="m3e"] .search-mobile .search-result:not(:last-child) {
  border-radius: 0; box-shadow: inset 0 -1px 0 var(--search-line);
}
#app-container[data-background-family="m3e"] .search-mobile .search-result[aria-selected="true"] {
  border-radius: 10px;
}
/* On a short screen, spend the available height on results rather than
   scrolling the entire dialog and losing the query, filters and footer. */
@media (min-height: 320px) and (max-height: 500px) and (pointer: coarse) {
  .global-search { max-height: calc(100dvh - 24px); }
  .global-search-panel {
    display: flex; flex-direction: column; gap: 7px; padding: 10px;
    box-sizing: border-box; max-height: calc(100dvh - 26px);
  }
  .search-top, .search-filters, .search-footer, .search-message { flex: 0 0 auto; }
  .search-results { flex: 1 1 auto; min-height: 0; max-height: none; }
}
/* The keyboard may resize only the visual viewport rather than CSS dvh.
   Position the real dialog inside that usable region, not behind the keyboard. */
.global-search.search-visual-limited {
  inset-block-start: var(--search-viewport-top, 0px);
  inset-block-end: var(--search-viewport-bottom, 0px);
  max-height: min(650px, calc(var(--search-viewport-height, 100dvh) - 16px));
}
.global-search.search-visual-limited .global-search-panel,
.global-search.search-compact .global-search-panel {
  display: flex; flex-direction: column; gap: 6px; padding: 10px;
  box-sizing: border-box; max-height: min(648px, calc(var(--search-viewport-height, 100dvh) - 18px));
}
.global-search:is(.search-visual-limited, .search-compact) .search-top,
.global-search:is(.search-visual-limited, .search-compact) .search-filters,
.global-search:is(.search-visual-limited, .search-compact) .search-footer,
.global-search:is(.search-visual-limited, .search-compact) .search-message { flex: 0 0 auto; }
.global-search:is(.search-visual-limited, .search-compact) .search-results { flex: 1 1 auto; min-height: 0; max-height: none; }
.global-search.search-compact { max-height: calc(var(--search-viewport-height, 100dvh) - 16px); }
/* Keep the title available to accessibility APIs, but let the query,
   scope and close share one row when the keyboard leaves little room. */
.search-compact .search-top { display: flex; flex-direction: row-reverse; align-items: center; gap: 4px; }
.search-compact .search-heading { flex: 0 0 auto; gap: 4px; }
.search-compact .search-heading h2 {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap;
}
.search-compact .search-field { flex: 1 1 auto; min-width: 0; padding-inline: 6px; gap: 4px; }
.search-compact .search-field input { min-width: 0; }
.search-compact .search-filters { flex-wrap: nowrap; gap: 4px; }
.search-compact .search-filters button { flex: 1 1 0; min-width: 0; min-height: 44px; padding: 3px; overflow-wrap: anywhere; }
/* At extremely short keyboard heights, allow the dialog itself to scroll
   rather than collapsing its result list to zero height. */
.global-search.search-tiny .global-search-panel { max-height: none; }
.global-search.search-tiny .search-results { flex: 0 0 auto; min-height: 53px; max-height: 100px; }
@media (prefers-reduced-motion: reduce) {
  .search-results:not([style*="display: none"]) { animation: none; }
  .search-close, .search-result { transition: none; }
}
</style>
