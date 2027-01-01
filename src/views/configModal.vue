<template>
  <div class="modal fade week-settings" id="configModal" ref="settingsModal" tabindex="-1"
    :data-settings-layout-zoomed="desktopSettingsZoom > 1.01 ? 'true' : undefined"
    :data-settings-compact-zoom="desktopSettingsCompact ? 'true' : undefined" :style="{ '--settings-layout-zoom': desktopSettingsZoom }"
    :data-settings-page="activePage" :data-settings-mode="narrow && !mobileDetail ? 'index' : 'detail'"
    aria-labelledby="settings-modal-title" aria-hidden="true" @keydown.esc.capture="handleEscape" @focusin="rememberEntryFocus">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content week-settings-surface">
        <header class="modal-header week-settings-header">
          <button v-if="narrow && mobileDetail" type="button" class="settings-icon-button settings-back"
            :aria-label="$t('settings.backToSettings')" @click="showIndex">
            <i class="bi-arrow-left" aria-hidden="true"></i>
          </button>
          <div class="settings-header-title">
            <span v-if="!narrow" class="settings-app-name">WeekToDo Next</span>
            <h1 id="settings-modal-title" tabindex="-1">{{ narrow && mobileDetail ? $t('settings.' + activePage) : $t('settings.settings') }}</h1>
          </div>
          <button type="button" class="settings-icon-button settings-close" :aria-label="$t('phone.close')"
            @click="closeSettings"><i class="bi-x-lg" aria-hidden="true"></i></button>
        </header>

        <div class="modal-body week-settings-layout">
          <nav id="config-links-menu" class="settings-navigation"
            v-show="!narrow || !mobileDetail" :aria-label="$t('settings.categoryNavigation')">
            <div v-for="group in groups" :key="group.key" class="settings-nav-group">
              <h2>{{ $t('settings.' + group.key) }}</h2>
              <button v-for="entry in group.entries" :key="entry.id" type="button"
                :id="'config-' + entry.id + '-tab'" class="settings-nav-row"
                :aria-current="!narrow && activePage === entry.id ? 'page' : undefined"
                :aria-controls="'config-' + entry.id" @click="openCategory(entry.id)">
                <span class="settings-nav-icon"><i :class="entry.icon" aria-hidden="true"></i></span>
                <span class="settings-nav-copy">
                  <strong>{{ $t('settings.' + entry.id) }}</strong>
                  <small>{{ categoryDescription(entry.id) }}</small>
                </span>
                <i class="bi-chevron-right settings-nav-chevron" aria-hidden="true"></i>
              </button>
            </div>
          </nav>

          <div id="confTab-content" ref="settingsContent" class="settings-content" v-show="!narrow || mobileDetail">
            <section v-for="entry in categories" v-show="activePage === entry.id" :key="entry.id"
              :id="'config-' + entry.id" :aria-labelledby="'settings-heading-' + entry.id" class="settings-panel">
              <div class="settings-category-heading">
                <h2 :id="'settings-heading-' + entry.id" tabindex="-1">{{ $t('settings.' + entry.id) }}</h2>
                <p>{{ categoryDescription(entry.id) }}</p>
              </div>

              <section v-if="entry.id === 'general'" class="settings-group">
                <h3><label for="startup-view">{{ $t('settings.openView') }}</label></h3>
                <planner-select class="settings-startup-picker" id="startup-view" :label="$t('settings.openView')"
                  :model-value="startupSelection"
                  :options="startupOptions.map(value => ({value,label:$t('settings.openViews.' + value)}))"
                  @update:model-value="changeConfig(startupKey, $event)" />
              </section>
              <div v-for="cluster in optionGroups(entry.id)" :key="cluster.title" class="settings-group">
                <h3>{{ $t('settings.' + cluster.title) }}</h3>
                <div class="settings-options">
                  <div v-for="option in cluster.options" :key="option.key" class="settings-row"
                    :class="{ 'settings-row--range': option.type === 'range' }">
                    <label :for="'setting-' + option.key" class="settings-row-label">
                      <span>{{ $t('settings.' + (option.label || option.key)) }}</span>
                      <small v-if="option.hint">{{ $t('settings.' + option.hint) }}</small>
                    </label>
                    <output v-if="option.type === 'range'" :for="'setting-' + option.key" class="settings-value">
                      {{ configData[option.key] }}{{ option.unit || '' }}
                    </output>
                    <input v-if="option.type === 'range'" :id="'setting-' + option.key"
                      type="range" class="form-range" :min="option.min" :max="option.max" :step="option.step || 1"
                      v-model.number="configData[option.key]" @change="applyOption(option)">
                    <div v-else class="form-check form-switch settings-switch">
                      <input :id="'setting-' + option.key" type="checkbox" role="switch" class="form-check-input"
                        :checked="Boolean(configData[option.key])" :disabled="isLastVisibleView(option.key)"
                        :aria-describedby="isLastVisibleView(option.key) ? 'keep-workspace-view' : undefined" @change="applyToggle(option, $event.target.checked)">
                      <span class="settings-switch-track" aria-hidden="true"><span class="settings-switch-thumb">
                        <i class="bi-check2" aria-hidden="true"></i>
                      </span></span>
                    </div>
                  </div>
                </div>
                <p v-if="cluster.title === 'visibleViews' && (!configData.calendar || !configData.customList)"
                  id="keep-workspace-view" class="settings-group-note settings-view-hint">{{ $t('settings.keepOneView') }}</p>
                <section v-if="cluster.title === 'appearanceGroup'" class="settings-card settings-theme-card">
                  <h3>{{ $t('settings.backgroundPick') }}</h3>
                  <background-picker :value="configData.backgroundTheme" :dark="configData.darkTheme" category-picker
                    @select="changeConfig('backgroundTheme', $event)" />
                </section>
              </div>

              <section v-if="entry.id === 'display'" class="settings-group">
                <h3 id="task-density-label">{{ $t('settings.taskDensity') }}</h3>
                <div class="settings-card settings-density-card">
                  <div class="theme-categories task-density-options" role="group" aria-labelledby="task-density-label"
                    :data-group="configData.taskDensity">
                    <button v-for="density in ['comfortable', 'default', 'compact']" :key="density" type="button"
                      :aria-pressed="(configData.taskDensity) === density"
                      @click="changeConfig('taskDensity', density)">
                      <i class="bi-check2 theme-segment-check" aria-hidden="true"></i>{{ $t('settings.density.' + density) }}
                    </button>
                  </div>
                  <p class="settings-group-note">{{ $t('settings.densityHint') }}</p>
                </div>
              </section>

              <section v-if="entry.id === 'display'" class="settings-group">
                <h3>{{ $t('settings.font') }}</h3>
                <div class="settings-card settings-font-card">
                  <label for="ui-font">{{ $t('settings.interfaceFont') }}</label>
                  <planner-select id="ui-font" class="settings-startup-picker" :label="$t('settings.interfaceFont')"
                    :model-value="interfaceFontChoice"
                    :options="[{ value: 'system', label: $t('settings.defaultFont') }, { value: 'googleSans', label: 'Google Sans' },
                      { value: 'plannerSans', label: $t('settings.plannerSans') }]"
                    @update:model-value="changeConfig('uiFont', $event)" />
                  <p class="font-sample interface-font-sample"><span lang="zh-CN">安排本周任务</span><span aria-hidden="true"> · </span><span lang="en">Plan your week</span></p>
                  <label for="task-font">{{ $t('settings.taskFont') }}</label>
                  <planner-select id="task-font" class="settings-startup-picker" :label="$t('settings.taskFont')"
                    :model-value="taskFontChoice"
                    :options="[{ value: 'interface', label: $t('settings.followInterfaceFont') },
                      { value: 'plannerSerif', label: $t('settings.plannerSerif') }]"
                    @update:model-value="changeConfig('taskFont', $event)" />
                  <p class="font-sample task-font-sample"><span lang="zh-CN">整理会议记录</span><span aria-hidden="true"> · </span><span lang="en">Review meeting notes</span></p>
                </div>
              </section>

              <release-update-check v-if="entry.id === 'general'" />

              <section v-if="entry.id === 'general' && !desktop" class="settings-group">
                <pwa-settings />
              </section>

              <section v-if="entry.id === 'general'" class="settings-group">
                <h3>{{ $t("settings.helpAndAbout") }}</h3>
                <div class="settings-options">
                  <button v-if="narrow && !desktop" type="button" class="settings-action-row"
                    @click="nextModal('configModal', 'tipsModal')">
                    <i class="bi-question-circle" aria-hidden="true"></i><span>{{ $t('tips.tips') }}</span><i class="bi-chevron-right" aria-hidden="true"></i>
                  </button>
                  <button type="button" class="settings-action-row" @click="nextModal('configModal', 'aboutModal')">
                    <i class="bi-info-circle" aria-hidden="true"></i><span>{{ $t('about.about') }}</span><i class="bi-chevron-right" aria-hidden="true"></i>
                  </button>
                </div>
              </section>

              <section v-if="entry.id === 'notifications'" class="settings-group">
                <h3>{{ $t('settings.notificationSound') }}</h3>
                <div class="settings-card settings-sound">
                  <label for="notificationSound">{{ $t('settings.chooseSound') }}</label>
                  <planner-select id="notificationSound" :label="$t('settings.chooseSound')" :model-value="configData.notificationSound"
                    :options="sounds.map(value => ({value,label:$t('settings.soundNames.' + value)}))"
                    @update:model-value="changeConfig('notificationSound', $event)" />
                  <button class="settings-icon-button" type="button" :aria-label="$t('settings.previewSound')"
                    @click="playSound"><i class="bi-play-circle" aria-hidden="true"></i></button>
                </div>
              </section>

              <template v-if="entry.id === 'data'">
                <section class="settings-group">
                  <h3>{{ $t('settings.backupGroup') }}</h3>
                  <p class="settings-group-note">{{ $t('settings.backupHelp') }}</p>
                  <div class="settings-options">
                    <button type="button" id="export-data-btn" class="settings-action-row" @click="exportData">
                      <i class="bi-download" aria-hidden="true"></i><span>{{ $t('settings.exportData') }}</span>
                      <i class="bi-chevron-right" aria-hidden="true"></i>
                    </button>
                    <button type="button" id="import-data-btn" class="settings-action-row" @click="pickBackupFile">
                      <i class="bi-upload" aria-hidden="true"></i><span>{{ $t('settings.importData') }}</span>
                      <i class="bi-chevron-right" aria-hidden="true"></i>
                    </button>
                    <input type="file" id="file-selector" class="d-none" accept=".wtdb" ref="loadData" @change="importData">
                  </div>
                </section>
                <section v-if="!demoMode && !desktop" class="settings-group settings-card settings-sync-card">
                  <sync-settings ref="syncSettings" @open-review="openSyncReview" />
                </section>
                <section class="settings-group settings-danger">
                  <h3>{{ $t('settings.dangerGroup') }}</h3>
                  <button id="clear-data-btn" type="button" class="settings-action-row"
                    @click="nextModal('configModal', 'clearDataModal')">
                    <i class="bi-trash3" aria-hidden="true"></i><span>{{ $t('settings.clearData') }}</span>
                    <i class="bi-chevron-right" aria-hidden="true"></i>
                  </button>
                </section>
              </template>

              <section v-if="entry.id === 'language'" class="settings-group">
                <h3>{{ $t('settings.interfaceLanguage') }}</h3>
                <fieldset class="settings-options settings-language-options">
                  <legend class="visually-hidden">{{ $t('settings.interfaceLanguage') }}</legend>
                  <label v-for="option in interfaceLanguages" :key="option.id" class="settings-row">
                    <span>{{ option.name }}</span>
                    <input type="radio" name="settings-language" :value="option.id"
                      v-model="configData.language" @change="setLanguage">
                  </label>
                </fieldset>
              </section>
            </section>
          </div>
        </div>
      </div>
    </div>
  </div>

  <comfirm-modal id="restoreBackupModal" :title="$t('settings.importData')"
    :text="$t('settings.restoreBackupDetails')" ico="bi-cloud-arrow-up"
    :okText="$t('settings.import')" @on-ok="restoreBackup" @on-cancel="pendingBackup = null">
  </comfirm-modal>
  <div class="position-fixed bottom-0 end-0 p-3" style="z-index: 1056">
    <toast-message id="invalidFile" :text="$t('settings.invalidFile')"></toast-message>
    <toast-message id="backupError" :text="$t('settings.backupError')"></toast-message>
    <toast-message id="clearError" :text="$t('settings.clearError')"></toast-message>
  </div>
</template>

<script>
import { normalizeUiFont, normalizeTaskFont } from "../helpers/fontPreferences.mjs";
import { cancelThemeTransition, fadeColorMode } from "../helpers/themeReveal.mjs";
import { mobilePlannerQuery } from "../helpers/plannerLayout.mjs";
import { interfaceLanguages } from "../helpers/interfaceLanguage.mjs";
import backgroundPicker from "../components/backgroundPicker.vue";
import releaseUpdateCheck from "../components/releaseUpdateCheck.vue";
import plannerSelect from "../components/plannerSelect.vue";
import pwaSettings from "../components/pwaSettings.vue";
import syncSettings from "../components/syncSettings.vue";
import { demoMode } from "../platform/workspaceProfile.js";
import configRepository from "../repositories/configRepository";
import comfirmModal from "../components/comfirmModal.vue";
import toastMessage from "../components/toastMessage";
import exportTool from "../helpers/exportTool";
import notifications from "../helpers/notifications";
import { Modal } from "bootstrap";
import isElectron from "is-electron";

export default {
  name: "configModal",
  emits: ["change-columns"],
  components: { toastMessage, comfirmModal, backgroundPicker, pwaSettings, syncSettings, plannerSelect, releaseUpdateCheck },
  props: {
    configProp: { required: true },
  },
  data() {
    return {
      interfaceLanguages, demoMode, desktop: isElectron(),
      activePage: "general", mobileDetail: false, narrow: window.matchMedia(mobilePlannerQuery).matches,
      settingsViewportWidth: window.innerWidth,
      sounds: ["none", "pop", "bell", "soft-bell", "soft", "tiny", "piano", "loud-bell", "metal"],
      groups: [
        { key: "workspaceGroup", entries: [
          { id: "general", icon: "bi-sliders" }, { id: "display", icon: "bi-palette" },
          { id: "behavior", icon: "bi-list-check" },
        ] },
        { key: "appGroup", entries: [
          { id: "notifications", icon: "bi-bell" }, { id: "data", icon: "bi-shield-check" },
          { id: "language", icon: "bi-globe2" },
        ] },
      ],
      configData: this.$store.getters.config,
      pendingBackup: null,
      reportingAvailable: Boolean(process.env.VUE_APP_SENTRY_DNS),
    };
  },
  computed: {
    desktopSettingsZoom() {
      return this.narrow ? 1 : (Number(this.$store.getters.config.zoom) || 100) / 100;
    },
    desktopSettingsCompact() {
      return !this.narrow && this.desktopSettingsZoom > 1.01 && this.settingsViewportWidth / this.desktopSettingsZoom <= 500;
    },
    interfaceFontChoice() { return normalizeUiFont(this.configData.uiFont); },
    taskFontChoice() { return normalizeTaskFont(this.configData.taskFont); },
    startupKey() { return this.narrow && !this.desktop ? "mobileStartupView" : "desktopStartupView"; },
    startupOptions() {
      if (this.startupKey === "desktopStartupView") return ["today", "last"];
      return [
        ...(this.configData.calendar === false ? [] : ["today", "week"]),
        ...(this.configData.customList === false ? [] : ["lists"]),
        "last",
      ];
    },
    startupSelection() {
      const saved = this.configData[this.startupKey];
      return this.startupOptions.includes(saved) ? saved : this.startupOptions[0];
    },
    categories() { return this.groups.flatMap((group) => group.entries); },
  },
  watch: {
    configProp(value) { this.configData = value; },
  },
  mounted() {
    this.viewport = window.matchMedia(mobilePlannerQuery);
    this.viewport.addEventListener?.("change", this.updateViewport);
    window.addEventListener("resize", this.updateSettingsWidth);
    this.$refs.settingsModal.addEventListener("show.bs.modal", this.onShow);
    this.$refs.settingsModal.addEventListener("shown.bs.modal", this.onShown);
    this.$refs.settingsModal.addEventListener("hide.bs.modal", this.onSettingsHide);
  },
  beforeUnmount() {
    this.cancelSettingsHandoff();
    this.viewport?.removeEventListener?.("change", this.updateViewport);
    window.removeEventListener("resize", this.updateSettingsWidth);
    this.$refs.settingsModal.removeEventListener("show.bs.modal", this.onShow);
    this.$refs.settingsModal.removeEventListener("shown.bs.modal", this.onShown);
    this.$refs.settingsModal.removeEventListener("hide.bs.modal", this.onSettingsHide);
  },
  methods: {
    updateSettingsWidth() {
      if (this.$refs.settingsModal?.classList.contains("show")) cancelThemeTransition();
      this.settingsViewportWidth = window.innerWidth;
    },
    updateViewport() {
      if (this.$refs.settingsModal?.classList.contains("show")) cancelThemeTransition();
      const editingDetail = this.$refs.settingsContent?.contains(document.activeElement);
      this.narrow = this.viewport.matches;
      // A focused setting must not disappear when the desktop layout
      // becomes the phone's navigation/detail layout.
      this.mobileDetail = this.narrow && !!editingDetail;
    },
    onShow(event) {
      if (event.target !== this.$refs.settingsModal) return;
      this.cancelSettingsHandoff();
      this.settingsArrivalPending = true;
      this.settingsEntryFocus = null;
      this.settingsCloseAfterArrival = false;
      this.mobileDetail = false;
      if (this.$refs.settingsContent) this.$refs.settingsContent.scrollTop = 0;
    },
    rememberEntryFocus(event) {
      const dialog = this.$refs.settingsModal, target = event.target;
      if (this.settingsArrivalPending && target instanceof HTMLElement && target !== dialog &&
          dialog?.contains(target) && !target.closest("[inert]")) this.settingsEntryFocus = target;
    },
    onShown(event) {
      const dialog = this.$refs.settingsModal;
      if (event.target !== dialog) return;
      const focus = this.settingsEntryFocus, close = this.settingsCloseAfterArrival;
      this.settingsArrivalPending = false;
      this.settingsEntryFocus = null;
      this.settingsCloseAfterArrival = false;
      // Bootstrap's focus trap starts after the transition. Preserve a
      // control used while entering, or honor the user's first Close tap.
      if (close) { Modal.getInstance(dialog)?.hide(); return; }
      if (focus?.isConnected && dialog.contains(focus) && focus.getClientRects().length &&
          !focus.disabled && !focus.closest("[inert]")) {
        focus.focus({ preventScroll: true });
      } else if (this.narrow && this.mobileDetail) document.getElementById("settings-modal-title")?.focus({ preventScroll: true });
      else this.focusOnShow();
    },
    onSettingsHide(event) {
      if (event.target === this.$refs.settingsModal) cancelThemeTransition();
    },
    closeSettings() {
      // An explicit Close cancels any not-yet-completed navigation.
      this.cancelSettingsHandoff();
      if (this.settingsArrivalPending) { this.settingsCloseAfterArrival = true; return; }
      Modal.getInstance(this.$refs.settingsModal)?.hide();
    },
    focusOnShow() {
      const el = document.getElementById("config-" + this.activePage + "-tab");
      el?.focus({ preventScroll: true });
    },
    openSyncReview() {
      const current = this.$refs.settingsModal;
      if (document.querySelector(".modal.show:not(#configModal)")) return;
      Modal.getOrCreateInstance(current).show();
      this.openCategory("data");
      const sync = Array.isArray(this.$refs.syncSettings) ? this.$refs.syncSettings[0] : this.$refs.syncSettings;
      sync?.reveal();
    },
    openCategory(id) {
      if (!this.categories.some((entry) => entry.id === id)) return;
      const changed = id !== this.activePage || this.narrow && !this.mobileDetail;
      this.activePage = id;
      this.mobileDetail = true;
      if (!changed) return;
      this.$nextTick(() => {
        this.$refs.settingsContent.scrollTop = 0;
        const target = document.getElementById("config-" + id);
        target?.getAnimations?.().forEach((anim) => { if (anim.animationName === "settings-content-in") { anim.cancel(); anim.play(); } });
        if (this.narrow) document.getElementById("settings-modal-title")?.focus({ preventScroll: true });
      });
    },
    showIndex() {
      this.mobileDetail = false;
      this.$nextTick(this.focusOnShow);
    },
    handleEscape(event) {
      // Let the topmost native confirmation dismiss itself before navigating
      // the underlying phone settings page.
      if (event.target.closest?.("dialog[open], [data-picker-open]")) return;
      if (!this.narrow || !this.mobileDetail) {
        if (this.settingsArrivalPending) {
          event.preventDefault();
          event.stopPropagation();
          this.closeSettings();
        }
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      this.showIndex();
    },
    categoryDescription(id) {
      if (this.narrow && !this.desktop && id === "general") return this.$t("settings.mobileGeneralDetail");
      return this.$t("settings.categoryDetails." + id);
    },
    isLastVisibleView(key) {
      if (key === "calendar") return this.configData.customList === false;
      if (key === "customList") return this.configData.calendar === false;
      return false;
    },
    optionGroups(id) {
      const groups = {
        general: [
          { title: "visibleViews", options: [{ key: "calendar", label: "showCalendar" }, { key: "customList", label: "showCustomLists" }] },
          { title: "startupGroup", options: [
            { key: "checkUpdates", desktop: true }, { key: "openOnStartup", desktop: true, handler: "setOpenOnStart" },
            { key: "runInBackground", desktop: true, handler: "setRunInBackground", hint: "runInBackgroundInfo" },
          ] },
          { title: "diagnosticsGroup", options: [{ key: "reportErrors", diagnostic: true, handler: "setSendErrors" }] },
        ],
        behavior: [
          { title: "calendarGroup", options: [
            { key: "weekStartOnMonday", hint: "weekStartHint" }, { key: "startCalendarYesterday", wide: true, hint: "startYesterdayHint" }, { key: "moveOldTasks", hint: "moveOldTasksHint" },
          ] },
          { title: "orderingGroup", options: [
            { key: "autoReorderTasks", hint: "autoSortHint" }, { key: "moveCompletedTaskToBottom", wide: true }, { key: "moveCompletedSubTaskToBottom" },
          ] },
          { title: "completionGroup", options: [{ key: "dailyConfetti", hint: "dailyConfettiHint" }] },
        ],
        display: [
          { title: "appearanceGroup", options: [{ key: "darkTheme" }, { key: "darkTrayIcon", desktop: true, handler: "setDarkTrayIcon" }] },
          { title: "layoutGroup", options: [
            { key: "autoCalendarColumns", hint: "autoCalendarColumnsHint", wide: true },
            { key: "columns", label: "calendarColumns", type: "range", min: 1, max: 12, wide: true, manualColumns: true },
            { key: "customColumns", label: "listColumns", type: "range", min: 1, max: 12, wide: true },
            { key: "zoom", type: "range", min: 50, max: 200, step: 5, unit: "%", wide: true },
            { key: "compactView", wide: true, hint: "compactViewHint" }, { key: "fullscreenToDoModal", hint: "largerTaskHint" },
          ] },
        ],
        notifications: [{ title: "reminderGroup", options: [
          { key: "notificationOnStartup", desktop: true }, { key: "notificationIndicator", wide: true },
        ] }],
      };
      return (groups[id] || []).map((group) => ({
        ...group,
        options: group.options.filter((item) => (!item.desktop || this.desktop) &&
          (!item.wide || !this.narrow || this.desktop) && (!item.diagnostic || this.reportingAvailable) &&
          (!item.manualColumns || !this.configData.autoCalendarColumns)),
      })).filter((group) => group.options.length);
    },
    applyToggle(option, value) {
      if (option.key === "darkTheme") {
        return fadeColorMode(() => this.changeConfig(option.key, value));
      }
      this.configData[option.key] = value;
      this.applyOption(option);
    },
    applyOption(option) {
      if (option.handler) this[option.handler]();
      else this.changeConfig(option.key, this.configData[option.key]);
    },
    changeConfig: function (key, val) {
      return this.$nextTick(function () {
        this.$store.commit("updateConfig", { val: val, key: key });
        configRepository.update(this.$store.getters.config);
        if (key === "language") this.$i18n.locale = this.configData.language;
        if (key === "columns") {
          setTimeout(
            function () {
              this.$emit("changeColumns");
            }.bind(this),
            50
          );
        }
      });
    },
    nextModal: function (currentId, nextId, whenShown) {
      const current = document.getElementById(currentId);
      const next = document.getElementById(nextId);
      const showNext = () => {
        if (whenShown) next.addEventListener("shown.bs.modal", whenShown, { once: true });
        // Progress dialogs must keep their static behavior. A destructive
        // confirmation, however, may be dismissed without granting consent.
        const cancellableConfirmation = nextId === "restoreBackupModal" || nextId === "clearDataModal";
        Modal.getOrCreateInstance(next, {
          backdrop: cancellableConfirmation ? true : "static",
          keyboard: cancellableConfirmation || nextId === "tipsModal",
        }).show();
      };
      if (current === this.$refs.settingsModal) {
        // Use the existing arrival-aware settings close path. Bootstrap
        // otherwise ignores hide() while entering and the listener would
        // open the next modal after an unrelated future close.
        if (!current.classList.contains("show") || this.settingsHandoff) return;
        const afterHidden = () => {
          this.settingsHandoff = null;
          showNext();
        };
        this.settingsHandoff = { current, afterHidden, nextId };
        current.addEventListener("hidden.bs.modal", afterHidden, { once: true });
        if (this.settingsArrivalPending) this.settingsCloseAfterArrival = true;
        else Modal.getInstance(current)?.hide();
        return;
      }
      current.addEventListener("hidden.bs.modal", showNext, { once: true });
      Modal.getInstance(current).hide();
    },
    cancelSettingsHandoff() {
      const pending = this.settingsHandoff;
      if (!pending) return;
      pending.current.removeEventListener("hidden.bs.modal", pending.afterHidden);
      this.settingsHandoff = null;
      if (pending.nextId === "restoreBackupModal") this.pendingBackup = null;
    },
    exportData: function () {
      this.nextModal("configModal", "exportingModal", () => exportTool.export());
    },
    pickBackupFile() {
      const file = Array.isArray(this.$refs.loadData) ? this.$refs.loadData[0] : this.$refs.loadData;
      file?.click();
    },
    importData: function (event) {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      this.pendingBackup = file;
      this.nextModal("configModal", "restoreBackupModal");
    },
    restoreBackup: function () {
      const file = this.pendingBackup;
      this.pendingBackup = null;
      if (file) this.nextModal("restoreBackupModal", "importingModal", () => exportTool.import(file));
    },
    isElectron: function () {
      let isElectron = require("is-electron");
      return isElectron();
    },
    setOpenOnStart: function () {
      this.changeConfig("openOnStartup", this.configData.openOnStartup);
      this.$nextTick(function () {
        if (this.isElectron()) {
          const { ipcRenderer } = require('electron');
          ipcRenderer.send('set-open-on-startup', this.configData.openOnStartup);
        }
      });
    },
    setRunInBackground: function () {
      this.changeConfig("runInBackground", this.configData.runInBackground);
      this.$nextTick(function () {
        if (this.isElectron()) {
          const { ipcRenderer } = require('electron');
          ipcRenderer.send('set-run-in-background', this.configData.runInBackground);
        }
      });
    },
    setLanguage: function () {
      this.changeConfig('language', this.configData.language);
      this.$nextTick(function () {
        if (this.isElectron()) {
          const { ipcRenderer } = require('electron');
          ipcRenderer.send('set-tray-context-menu-label', { open: this.$t("ui.open"), quit: this.$t("ui.quit") });
        }
      });
    },
    setSendErrors: function () {
      this.changeConfig('reportErrors', this.configData.reportErrors);
    },
    setDarkTrayIcon: function () {
      this.changeConfig('darkTrayIcon', this.configData.darkTrayIcon);
      this.$nextTick(function () {
        const { ipcRenderer } = require('electron');
        ipcRenderer.send('set-dark-tray-icon', this.configData.darkTrayIcon);
      });
    },
    playSound: function () {
      notifications.playNotificationSound(
        this.$store.getters.config.notificationSound
      );
    },
  },
};
</script>

<style lang="scss" src="../assets/style/settingsMenu.scss"></style>
