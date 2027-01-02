<template>
  <input class="hidden-input-for-focus" type="text" />
  <div v-show="compatible" id="app-container" class="app-container" :class="{ 'dark-theme': darkTheme, 'divider-dragging': dividerDragging }"
    :data-task-density="$store.getters.config.taskDensity"
    :data-ui-font="uiFont" :data-task-font="taskFont"
    :data-week-background="backgroundName" :data-background-family="backgroundFamily" :style="backgroundStyle">
    <div class="app-body" :class="{ 'web-planner': !isDesktop }" :style="{ zoom: `${zoom}%` }">
      <splash-screen v-if="isDesktop" ref="splash"></splash-screen>
      <mobile-planner v-if="!isDesktop && (mobileViewport || mobileComposerActive)" ref="mobilePlanner"
        :ready="initialLoadCompleted" :composer-only="!mobileViewport" @composer-active="onMobileComposerActive"
        @composer-return-focus="restoreDesktopComposerFocus" @quick-add="openQuickAdd" @search="openGlobalSearch" />
      <div class="desktop-planner h-100">
        <side-bar ref="desktopSideBar" @change-date="setSelectedDate" @search="openGlobalSearch"
          :quick-add-ready="initialLoadCompleted" :shortcut-modifier="shortcutModifier"></side-bar>
        <main class="h-100 d-flex flex-column" :class="{ 'workspace-empty-lists': compactCustomPanel }">
        <header v-if="showCalendar" class="workspace-week-toolbar">
          <div class="workspace-week-heading">
            <span class="workspace-week-kicker">{{ $t("overview.schedule") }}</span>
            <h1 class="workspace-week-range" aria-live="polite">{{ visibleDateCaption }}</h1>
          </div>
          <button class="workspace-today-button" type="button" @click="setSelectedDate(momentToday(), false)">
            <i class="bi-calendar-check" aria-hidden="true"></i><span>{{ $t("overview.backToday") }}</span>
          </button>
        </header>
        <div
          v-show="showCalendar"
          class="todo-lists-container dated-panel"
          :style="resizableStyle"
          ref="calendarContainer"
          :class="{
            'full-screen': !showCustomList,
            'hidden-lists-container': hideTopListContainer,
            'full-screen-divider': hideBottomListContainer,
          }"
        >
          <button type="button" class="week-day-arrow" :aria-label="$t('pwa.previousDay')"
            :title="$t('pwa.previousDay')" aria-controls="desktop-week-rail" @click="weekMoveLeft">
            <i class="bi-chevron-left" aria-hidden="true"></i>
          </button>
          <div id="desktop-week-rail" class="todo-slider weekdays" ref="weekListContainer">
            <to-do-list
              v-for="date in dates_array"
              ref="desktopDayLists"
              :key="date"
              :id="date"
              :headless="!isDesktop && mobileViewport"
              :today-id="plannerTodayId"
              :visible-columns="visibleColumns"
              :showCustomList="showCustomList"
              @todo-list-mounted="todoListMounted"
            >
            </to-do-list>
          </div>
          <button type="button" class="week-day-arrow" :aria-label="$t('pwa.nextDay')"
            :title="$t('pwa.nextDay')" aria-controls="desktop-week-rail" @click="weekMoveRight">
            <i class="bi-chevron-right" aria-hidden="true"></i>
          </button>
        </div>

        <div
          v-show="showCustomList && showCalendar && !compactCustomPanel"
          class="main-horizontal-divider"
          id="resizer"
          :class="mainDividerPositionClass"
          @mousedown="resizerMouseDownHandler"
          @dblclick="resizerDblClick"
        >
          <div class="inner-main-horizontal-divider"></div>
          <div class="divider-icons-container">
            <i
              class="bi-chevron-up move-to-center-up divider-icons"
              @click="setDividerPosition(1)"
              :title="$t('ui.restorePanel')"
            ></i>
            <i
              class="bi-chevron-up move-to-corner-up divider-icons"
              @click="setDividerPosition(2)"
              :title="$t('ui.maximizeListPanel')"
            ></i>
            <i
              class="bi-chevron-down move-to-center-down divider-icons"
              @click="setDividerPosition(1)"
              :title="$t('ui.restorePanel')"
            ></i>
            <i
              class="bi-chevron-down move-to-corner-down divider-icons"
              @click="setDividerPosition(0)"
              :title="$t('ui.maximizeCalendarPanel')"
            ></i>
          </div>
        </div>

        <div
          v-show="showCustomList"
          class="todo-lists-container custom-panel"
          :class="{
            'full-screen': !showCalendar,
            'flex-grow-1': showCalendar && !compactCustomPanel,
            'empty-custom-panel': !cTodoList.length,
            'hidden-lists-container': hideBottomListContainer,
          }"
        >
          <button v-show="cTodoList.length" type="button" class="week-day-arrow" :aria-label="$t('pwa.previousList')"
            :title="$t('pwa.previousList')" aria-controls="desktop-custom-rail" @click="customMoveLeft"
            :disabled="cTodoList.length <= visibleCustomColumns">
            <i class="bi-chevron-left" aria-hidden="true"></i>
          </button>
          <div v-show="cTodoList.length" id="desktop-custom-rail" class="todo-slider slides" ref="customListContainer">
            <to-do-list
              v-for="(cTodoList, index) in cTodoList"
              ref="desktopCustomLists"
              :key="cTodoList.listId"
              :id="cTodoList.listId"
              :headless="!isDesktop && mobileViewport"
              :customTodoList="true"
              :visible-columns="visibleCustomColumns"
              :cTodoListIndex="index"
              :showCustomList="showCustomList"
              @todo-list-mounted="todoListMounted"
              @missing-list="discardMissingCustomList"
            ></to-do-list>
          </div>
          <button v-show="cTodoList.length" type="button" class="week-day-arrow" :aria-label="$t('pwa.nextList')"
            :title="$t('pwa.nextList')" aria-controls="desktop-custom-rail" @click="customMoveRight"
            :disabled="cTodoList.length <= visibleCustomColumns">
            <i class="bi-chevron-right" aria-hidden="true"></i>
          </button>
          <div v-if="!cTodoList.length" class="workspace-empty-list">
            <i class="bi-list-check workspace-empty-list-icon" aria-hidden="true"></i>
            <div class="workspace-empty-list-copy">
              <strong>{{ $t("overview.noLists") }}</strong><small>{{ $t("overview.noListsHint") }}</small>
            </div>
            <button type="button" class="workspace-today-button" @click="$refs.desktopSideBar.newCustomTodoList()">
              <i class="bi-plus-lg" aria-hidden="true"></i><span>{{ $t("ui.newCustomList") }}</span>
            </button>
          </div>
        </div>

        <div v-show="!showCustomList && !showCalendar" style="margin: auto">
          <img v-if="darkTheme" src="img/WeekToDoDarkLogo.webp" />
          <img v-else src="img/WeekToDoLightLogo.webp" />
        </div>
        </main>
        <div class="desktop-corner-actions">
          <button v-if="initialLoadCompleted" type="button" class="desktop-quick-add"
            :title="$t('quickCapture.title') + ' (' + shortcutModifier + '+Shift+Enter)'"
            aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter" @click="openQuickAdd">
            <i class="bi-plus-lg" aria-hidden="true"></i><span>{{ $t('pwa.addTask') }}</span>
          </button>
          <aside v-if="demoMode" class="desktop-demo-label">{{ $t(nextReviewPreview ? "phone.nextReviewPreviewLabel" : "sync.demoLabel") }} <a href="/">{{ $t("sync.exitDemo") }}</a></aside>
        </div>
      </div>

      <remove-custom-list></remove-custom-list>
      <config-modal @change-columns="weekResetScroll" :configProp="$store.getters.config"></config-modal>
      <clear-data-modal></clear-data-modal>
      <clear-list-modal></clear-list-modal>
      <about-modal :desktop-zoom="isDesktop || !mobileViewport ? Number(zoom) / 100 : 1"></about-modal>
      <donate-modal v-if="isDesktop"></donate-modal>
      <welcome-modal></welcome-modal>
      <tips-modal :modifier="shortcutModifier" :desktop-zoom="isDesktop || !mobileViewport ? Number(zoom) / 100 : 1"></tips-modal>
      <to-do-modal ref="taskDetails" :selectedTodo="selectedTodo" @missing-list="discardMissingCustomList"></to-do-modal>
      <active-to-do :activeTodo="activeTodo"> </active-to-do>
      <task-undo-notice />
      <global-search ref="globalSearch" :visible="globalSearchVisible" :lists="globalSearchLists" :modifier="shortcutModifier" :mobile="!isDesktop && mobileViewport" :scope="globalSearchScope"
        @close="globalSearchVisible = false" @navigate="goToSearchResult" />
      <quick-add :mobile="!isDesktop && mobileViewport" :visible="quickAddVisible" :busy="quickAddSaving" :error="quickAddError" :context="quickAddContext" :lists="quickAddLists"
        :modifier="shortcutModifier" :capture-revision="quickAddRevision" :continued-feedback="quickAddInlineFeedback" @submit="saveQuickTask" @cancel="closeQuickAdd" @destination-change="quickAddError = false" />
      <div ref="quickCaptureFeedback" :class="['quick-capture-feedback', { 'has-feedback': quickAddFeedback, 'quick-capture-phone': !isDesktop && mobileViewport, 'quick-capture-actionable': quickAddTarget && !isDesktop && mobileViewport }]"
        @focusin="pauseQuickFeedback" @focusout="resumeQuickFeedback">
        <span role="status" aria-live="polite">{{ quickAddFeedback }}</span>
        <button v-if="quickAddTarget && !isDesktop && mobileViewport" type="button" class="quick-capture-open" @click="openCapturedTask">
          {{ $t("quickCapture.openTask") }}
        </button>
      </div>
      <recurrent-events-modal :desktop-zoom="isDesktop || !mobileViewport ? Number(zoom) / 100 : 1"></recurrent-events-modal>
      <importing-modal :id="'importingModal'" :text="$t('settings.importing')"></importing-modal>
      <importing-modal :id="'exportingModal'" :text="$t('settings.exporting')"></importing-modal>

      <reorder-custom-lists-modal @reset-custom-list="resetCustomList"></reorder-custom-lists-modal>
    </div>
    <div class="position-fixed bottom-0 end-0 p-3" :class="{ 'desktop-release-notice': isDesktop || !mobileViewport }" style="z-index: 1056">
      <toast-message
        id="versionChanges"
        :text="$t('ui.softwareUpdated')"
        :sub-text="$t('ui.seeChanges')"
        @subTextClick="seeChangeLog"
      ></toast-message>

      <toast-message
        id="newVersionAvailable"
        :text="$t('ui.newVersionAvailable')"
        :sub-text="$t('ui.download')"
        @subTextClick="downloadNewVersion"
      ></toast-message>

      <toast-message id="taskCompletionSaveError" :text="$t('phone.saveError')"></toast-message>
      <toast-message v-if="isDesktop" id="copiedAddress" :text="$t('donate.copiedAddres')"></toast-message>
    </div>
  </div>
  <div v-if="!compatible" class="compatible d-flex flex-column justify-content-center align-items-center p-5">
    <i class="bi-exclamation-diamond mb-4" style="font-size: 100px"></i>
    <h3 style="text-align: center">{{ $t("ui.compatible") }}</h3>
  </div>
</template>

<script>
import { calendarColumnLimit, fittedCalendarColumns, fittedColumns, mobilePlannerQuery } from "./helpers/plannerLayout.mjs";
import { plannerDateRange, compactListsPanel } from "./helpers/plannerOverview.mjs";
import { desktopStartup, visibleViews } from "./helpers/startupView.mjs";
import { demoMode, nextReviewPreview, profileStorage } from "./platform/workspaceProfile.js";
import { normalizeUiFont, normalizeTaskFont } from "./helpers/fontPreferences.mjs";
import { backgroundTokens, getBackgroundFamily, getBackgroundName } from "./helpers/backgroundThemes.mjs";
import toDoList from "./components/toDoList";
import moment from "moment";
import { recurrenceHasEnded } from "./helpers/recurrenceWindow.mjs";
import sideBar from "./components/layout/sideBar";
import { installPressFeedback } from "./helpers/pressFeedback.mjs";
import mobilePlanner from "./components/mobilePlanner.vue";
import customToDoListIdsRepository from "./repositories/customToDoListIdsRepository";
import removeCustomList from "./components/comfirmModals/removeCustomList";
import configModal from "./views/configModal";
import splashScreen from "./components/splashScreen";
import configRepository from "./repositories/configRepository";
import aboutModal from "./views/aboutModal";
import donateModal from "./views/donateModal";
import welcomeModal from "./views/welcomeModal";
import toDoModal from "./views/toDoModal/toDoModal";
import tipsModal from "./views/tipsModal";
import { Modal, Toast } from "bootstrap";
import migrations from "./migrations/migrations";
import version_json from "../public/version.json";
import isElectron from "is-electron";
import taskHelper from "./helpers/tasksHelper";
import notifications from "./helpers/notifications";
import clearDataModal from "./components/comfirmModals/clearDataModal.vue";
import clearListModal from "./components/comfirmModals/clearListModal.vue";
import importingModal from "./views/importingModal.vue";
import RecurrentEventsModal from "./views/RecurrentEventsModal.vue";
import repeatingEventRepository from "./repositories/repeatingEventRepository";
import toDoListRepository from "./repositories/toDoListRepository";
import { withDb } from "./repositories/withDb.js";
import ReorderCustomListsModal from "./views/ReorderCustomListsModal.vue";
import toastMessage from "./components/toastMessage";
import activeToDo from "./components/activeToDo.vue";
import tasksHelper from "./helpers/tasksHelper";
import taskUndoNotice from "./components/taskUndoNotice.vue";
import { taskUndo, taskUndoInProgress } from "./helpers/taskUndo.js";
import { pendingTaskCompletion } from "./helpers/quickTaskCompletion.js";
import { waitForTaskMutations } from "./helpers/taskMutationQueue.mjs";
import { settleTaskAppend } from "./helpers/settleTaskAppend.mjs";
import quickAdd from "./components/quickAdd.vue";
import globalSearch from "./components/globalSearch.vue";
import { findSearchTaskIndex, isSearchDay, plannerShortcut, readStoredTaskList } from "./helpers/globalSearch.mjs";
import { reuseRowsAfterAppend, reuseUnchangedTaskRows } from "./helpers/taskUndoPlan.mjs";
import { inboxId, quickCaptureTask, withInbox } from "./helpers/quickCapture.mjs";

export default {
  name: "App",
  components: {
    donateModal,
    configModal,
    toDoList,
    sideBar,
    mobilePlanner,
    removeCustomList,
    splashScreen,
    aboutModal,
    welcomeModal,
    tipsModal,
    toDoModal,
    clearDataModal,
    RecurrentEventsModal,
    importingModal,
    ReorderCustomListsModal,
    clearListModal,
    toastMessage,
    activeToDo,
    taskUndoNotice,
    quickAdd,
    globalSearch,
  },
  data() {
    return {
      demoMode, nextReviewPreview,
      selected_date: null,
      plannerTodayId: moment().format("YYYYMMDD"),
      plannerDayTimer: 0,
      mobileViewport: window.matchMedia(mobilePlannerQuery).matches,
      mobileComposerActive: false,
      cTodoList: this.$store.getters.cTodoListIds,
      calendarHeight: "calc(50% - 50px)",
      ipcRenderer: null,
      isDesktop: isElectron(),
      initialLoadCompleted: false,
      globalSearchVisible: false,
      globalSearchScope: null,
      globalSearchLists: [],
      globalSearchNavigating: false,
      searchReveal: "",
      shortcutModifier: /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform) ? "⌘" : "Ctrl",
      quickAddVisible: false,
      quickAddContext: {},
      quickAddLists: [],
      quickAddSaving: false,
      quickAddError: false,
      quickAddRevision: 0,
      quickAddInlineFeedback: "",
      quickAddFeedback: "",
      quickAddTarget: null,
      quickAddFeedbackTimer: 0,
      dividerDragging: false,
      weekMotionFrame: null,
      weekJumpMotion: null,
      initialListToLoad: 0,
      initialListLoaded: 0,
      weekRailWidth: 0,
      customRailWidth: 0,
    };
  },
  beforeCreate() {
    let config = configRepository.load();
    if (version_json.version != config.version) {
      migrations.migrate();
    }

    if (typeof Notification !== "undefined" && isElectron() && Notification.permission === "default") {
      Notification.requestPermission();
    }
    this.$store.commit("loadCustomTodoListsIds", customToDoListIdsRepository.load());
    this.$store.commit("loadConfig", configRepository.load());
    this.$i18n.locale = this.$store.getters.config.language;

    this.$store.dispatch("loadAllRepeatingEvent").then(
      function () {
        let totalDaysCount = calendarColumnLimit(this.$store.getters.config) + 2;
        let totalCustomListCount = this.$store.getters.cTodoListIds.length;
        this.initialListToLoad = totalDaysCount + totalCustomListCount;
        this.deleteOldRepeatingEvents();
        const date = moment().format("YYYYMMDD");
        this.selected_date = desktopStartup(this.$store.getters.config, profileStorage.getItem("desktop-last-date"),
          date, (value) => typeof value === "string" && moment(value, "YYYYMMDD", true).isValid());
        this.$nextTick(() => {
          this.weekResetScroll();
        });
        this.$store.commit("loadRepeatingEventDateCache", this.$store.getters.repeatingEventList);
      }.bind(this)
    );
  },
  watch: {
    activeTaskUndo(action) {
      // A new task action supersedes an earlier quick-capture confirmation.
      // Keep its Undo available and avoid competing notifications.
      if (action) this.clearQuickFeedback();
    },
    usesOptionalFont: {
      immediate: true,
      handler(active) {
        if (!active || document.getElementById("planner-cjk-fonts")) return;
        const link = document.createElement("link");
        link.id = "planner-cjk-fonts";
        link.rel = "stylesheet";
        link.href = process.env.BASE_URL + "fonts/planner-cjk.css";
        link.addEventListener("error", () => link.remove(), { once: true });
        document.head.append(link);
      },
    },
    quickAddFeedback: { flush: "post", handler() { this.measureQuickFeedback(); } },
    mobileViewport: { flush: "post", handler() { this.measureQuickFeedback(); } },
    configuredSearchViews() { this.searchReveal = ""; },
    visibleColumns() { this.$nextTick(this.weekResetScroll); },
    visibleCustomColumns() { this.$nextTick(this.keepCustomPosition); },
    selected_date(date) {
      if ((this.isDesktop || !this.mobileViewport) && date) profileStorage.setItem("desktop-last-date", date);
    },
  },
  mounted() {
    this.pressFeedbackCleanup = installPressFeedback(document.getElementById("app-container"));
    this.$refs.weekListContainer.scrollLeft = this.todoListWidth();
    this.calendarHeight = this.$store.getters.config.calendarHeight;
    window.addEventListener("resize", this.handlePlannerResize);
    window.addEventListener("keydown", this.onPlannerShortcut);
    this.measureRails();
    if ("ResizeObserver" in window) {
      this.railObserver = new ResizeObserver(this.measureRails);
      this.railObserver.observe(this.$refs.weekListContainer);
      this.railObserver.observe(this.$refs.customListContainer);
      this.quickCaptureObserver = new ResizeObserver(this.measureQuickFeedback);
      this.quickCaptureObserver.observe(this.$refs.quickCaptureFeedback);
    }
    if (this.isDesktop) {
      const { ipcRenderer } = require("electron");
      this.ipcRenderer = ipcRenderer;
      if (this.$store.getters.config.firstTimeOpen) this.ipcRenderer.send("show-current-window");
      this.ipcRenderer.send("match-open-on-startup", this.$store.getters.config.openOnStartup);
      if (document.readyState === "complete") {
        setTimeout(this.hideSplash, 4500);
      } else {
        window.addEventListener("load", () => setTimeout(this.hideSplash, 4500), { once: true });
      }
    } else {
      this.hideSplash();
    }

    if (this.$store.getters.config.importing) {
      this.$store.commit("updateConfig", { val: false, key: "importing" });
      configRepository.update(this.$store.getters.config);
      if (isElectron()) {
        this.syncElectronConfig();
      }
    }

    this.refreshPlannerDay();
    window.addEventListener("focus", this.refreshPlannerDay);
    document.addEventListener("visibilitychange", this.refreshPlannerDay);
  },
  beforeUnmount() {
    clearTimeout(this.quickAddFeedbackTimer);
    clearTimeout(this.plannerDayTimer);
    window.removeEventListener("focus", this.refreshPlannerDay);
    document.removeEventListener("visibilitychange", this.refreshPlannerDay);
    this.pressFeedbackCleanup?.();
    this.weekJumpMotion?.cancel();
    if (this.weekMotionFrame !== null) window.cancelAnimationFrame(this.weekMotionFrame);
    this.railObserver?.disconnect();
    this.quickCaptureObserver?.disconnect();
    document.getElementById("app-container")?.style.removeProperty("--phone-capture-height");
    window.removeEventListener("resize", this.handlePlannerResize);
    window.removeEventListener("keydown", this.onPlannerShortcut);
  },
  methods: {
    momentToday() { return moment().format("YYYYMMDD"); },
    onPlannerShortcut(event) {
      if (!(this.isDesktop || !this.mobileViewport) || !this.initialLoadCompleted || this.quickAddVisible ||
        this.globalSearchVisible || document.body.classList.contains("modal-open") ||
        document.querySelector(".modal.show, dialog[open]")) return;
      const action = plannerShortcut(event);
      if (!action) return;
      event.preventDefault();
      if (action === "search") this.openGlobalSearch();
      else this.openQuickAdd();
    },
    openGlobalSearch() {
      if (!this.initialLoadCompleted || this.quickAddVisible || this.globalSearchVisible || this.globalSearchNavigating) return;
      // The index already reads latest task records; use the matching
      // persisted list descriptors rather than stale tab-local labels.
      let descriptorsRead = false;
      try { this.globalSearchLists = customToDoListIdsRepository.load(); descriptorsRead = true; }
      catch { this.globalSearchLists = []; }
      const scope = !this.isDesktop && this.mobileViewport ? this.$refs.mobilePlanner?.searchScope() || null : null;
      const descriptor = scope && !scope.dated ? this.globalSearchLists.find(list => list.listId === scope.id) : null;
      this.globalSearchScope = scope?.dated ? scope : descriptor ? { ...scope, label: descriptor.listName } : null;
      if (descriptorsRead && scope && !scope.dated && !descriptor) this.discardMissingCustomList(scope.id, this.globalSearchLists);
      this.globalSearchVisible = true;
    },
    publishCustomListDescriptor(descriptor) {
      const custom = this.$store.getters.cTodoListIds;
      const index = custom.findIndex(item => item.listId === descriptor.listId);
      if (index < 0) {
        if (descriptor.listId === inboxId) custom.unshift(descriptor);
        else custom.push(descriptor);
      } else if (custom[index].listName !== descriptor.listName) {
        this.$store.commit("updateCustomTodoList", { index, name: descriptor.listName });
      }
    },
    async prepareStoredSearchResult(result, stillActive = () => this.globalSearchVisible) {
      const id = result.id, dated = isSearchDay(id);
      const descriptor = () => {
        const lists = customToDoListIdsRepository.load();
        const found = lists.find(list => list.listId === id);
        if (!found) this.discardMissingCustomList(id, lists);
        return found;
      };
      if (!dated && !descriptor()) return false;
      await pendingTaskCompletion(this.$store, id);
      if (!stillActive() || taskUndoInProgress.value) return false;
      const before = JSON.stringify(this.$store.getters.todoLists[id]);
      // A search hit comes from storage, so an already loaded list can
      // still lack the new row. Read its current records before opening it.
      const fresh = result.kind === "task" ? await withDb(db => readStoredTaskList(db, id)) : null;
      if (!stillActive()) return false;
      const latest = dated ? null : descriptor();
      if (!dated && !latest) return false;
      if (result.kind === "task" && findSearchTaskIndex(fresh, result) < 0) return false;
      if (latest) this.publishCustomListDescriptor(latest);
      // Mounting a newly discovered custom list initializes its local
      // array. Publish the read-only snapshot after that render, not before.
      await this.$nextTick();
      if (!stillActive() || taskUndoInProgress.value || (!dated && !descriptor())) return false;
      if (fresh) {
        const previous = this.$store.getters.todoLists[id];
        const current = JSON.stringify(previous);
        // Never overwrite a newer local mutation that occurred during the read.
        if (before !== undefined && current !== before && current !== JSON.stringify(fresh)) return false;
        if (current !== JSON.stringify(fresh))
          this.$store.commit("loadTodoLists", { todoListId: id, todoList: reuseUnchangedTaskRows(previous, fresh) });
      }
      return true;
    },
    async goToSearchResult(result) {
      if (!this.globalSearchVisible || this.globalSearchNavigating) return;
      this.globalSearchNavigating = true;
      try {
        const ready = await this.prepareStoredSearchResult(result);
        if (!this.globalSearchVisible) return;
        this.globalSearchVisible = false;
        await this.$nextTick();
        await this.$refs.globalSearch?.waitForClose();
        if (this.globalSearchVisible) return;
        if (!ready) return this.reportSearchMoved();
        await this.navigateStoredSearchResult(result);
      } catch {
        if (this.globalSearchVisible) this.globalSearchVisible = false;
        this.reportSearchMoved();
      } finally { this.globalSearchNavigating = false; }
    },
    async navigateStoredSearchResult(result) {
      if (!this.isDesktop && this.mobileViewport && this.$refs.mobilePlanner) {
        try {
          if (!await this.$refs.mobilePlanner.navigateSearchResult(result)) this.reportSearchMoved();
        } catch { this.reportSearchMoved(); }
        return;
      }
      const isDay = isSearchDay(result.id);
      const exists = isDay || this.cTodoList.some(list => list.listId === result.id);
      if (!exists) return this.reportSearchMoved();
      this.searchReveal = isDay ? "day" : "list";
      if (isDay) this.selected_date = result.id;
      await this.$nextTick();
      const list = document.getElementById("list" + result.id);
      if (!list) return this.reportSearchMoved();
      let index = -1;
      if (result.kind === "task") {
        index = findSearchTaskIndex(this.$store.getters.todoLists[result.id], result);
        if (index < 0 && list.querySelector(".loading-spinner")) {
          await this.$store.dispatch("loadTodoLists", result.id);
          await this.$nextTick();
          index = findSearchTaskIndex(this.$store.getters.todoLists[result.id], result);
        }
        if (index < 0) return this.reportSearchMoved();
      }
      // Let the date rail settle and resolve the exact row again after any
      // awaited edit. The old overlay must not hide a newly selected result.
      const task = result.kind === "task" ? this.$store.getters.todoLists[result.id]?.[index] : null;
      const locate = () => {
        const current = document.getElementById("list" + result.id);
        if (!current) return {};
        const rows = this.$store.getters.todoLists[result.id];
        let position = task ? rows?.indexOf(task) ?? -1 : -1;
        if (result.kind === "task" && position < 0) position = findSearchTaskIndex(rows, result);
        // TransitionGroup retains departing rows until their animation
        // ends. Use the live list index, not the DOM's child position.
        const row = result.kind === "task"
          ? current.querySelector(`.to-do-list > li[data-desktop-row-index="${position}"]:not([inert]):not(.week-row-leave-active)`)
          : current;
        const target = result.kind === "task" ? row?.querySelector(".inline-task-details") : current.querySelector(".new-todo-input");
        return { row, target };
      };
      await new Promise(resolve => requestAnimationFrame(resolve));
      let { row, target } = locate();
      if (!target?.isConnected) return this.reportSearchMoved();
      row.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
      const panel = document.querySelector("#toDoModal.task-details-panel:not(.task-details-leaving)");
      if (panel) {
        const box = target.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        if (hit && panel.contains(hit)) {
          // Saving a dirty drawer can fail. Keep its recovery controls open
          // instead of discarding the draft or focusing a covered row.
          if (!await this.$refs.taskDetails.closeDetails(false, true)) return;
          await this.$nextTick();
          ({ row, target } = locate());
          if (!target?.isConnected) return this.reportSearchMoved();
          row.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
        }
      }
      if (document.querySelector(".modal.show, dialog[open]")) return;
      target.classList.add("workspace-search-hit");
      target.focus({ preventScroll: true });
      target.addEventListener("blur", () => target.classList.remove("workspace-search-hit"), { once: true });
    },
    measureQuickFeedback() {
      const el = this.$refs.quickCaptureFeedback;
      if (el?.classList.contains("quick-capture-phone") && el.classList.contains("has-feedback")) {
        document.getElementById("app-container")?.style.setProperty("--phone-capture-height", Math.ceil(el.offsetHeight) + "px");
      }
    },
    clearQuickFeedback() {
      clearTimeout(this.quickAddFeedbackTimer);
      this.quickAddFeedback = "";
      this.quickAddTarget = null;
    },
    pauseQuickFeedback() { clearTimeout(this.quickAddFeedbackTimer); },
    resumeQuickFeedback(event) {
      if (event.currentTarget.contains(event.relatedTarget) || !this.quickAddFeedback) return;
      this.quickAddFeedbackTimer = setTimeout(this.clearQuickFeedback, this.quickAddTarget ? 6000 : 2800);
    },
    async openCapturedTask() {
      const target = this.quickAddTarget, phone = this.$refs.mobilePlanner;
      this.clearQuickFeedback();
      if (!target || !phone || !this.mobileViewport || this.isDesktop) return;
      const revision = phone.dockNavigationRevision;
      const stillActive = () => this.$refs.mobilePlanner === phone && phone.dockNavigationRevision === revision &&
        !this.quickAddVisible && !this.globalSearchVisible && !taskUndoInProgress.value;
      try {
        // A link can outlive the row in another tab. Verify the persisted
        // occurrence before opening an editor on stale local task objects.
        const ready = await this.prepareStoredSearchResult(target, stillActive);
        if (!stillActive()) return;
        if (!ready || !await phone.navigateSearchResult(target)) this.reportSearchMoved();
      } catch { if (stillActive()) this.reportSearchMoved(); }
    },
    reportSearchMoved() {
      this.clearQuickFeedback();
      this.quickAddFeedback = this.$t("workspaceSearch.moved");
      this.quickAddFeedbackTimer = setTimeout(this.clearQuickFeedback, 3200);
    },
    refreshQuickAddLists(candidate) {
      const lists = customToDoListIdsRepository.load();
      this.quickAddLists = lists;
      this.discardMissingCustomList(candidate, lists);
    },
    discardMissingCustomList(candidate, lists) {
      if (!candidate || candidate === inboxId || isSearchDay(candidate) || lists.some(list => list.listId === candidate)) return;
      // A list confirmed deleted in storage must not remain an actionable
      // stale card in this workspace. Only remove its local view/state.
      const index = this.cTodoList.findIndex(list => list.listId === candidate);
      if (index >= 0) this.$store.commit("removeCustomTodoList", { id: candidate, index });
      const phone = this.$refs.mobilePlanner;
      if (phone?.pickedList === candidate) phone.pickedList = "";
    },
    openQuickAdd(context) {
      if (!this.initialLoadCompleted || this.quickAddSaving) return;
      this.clearQuickFeedback();
      this.quickAddError = false;
      this.quickAddInlineFeedback = "";
      // Desktop shortcut and global action remain context-free.
      this.quickAddContext = context?.date || context?.listId ? context : {};
      // Read descriptors from storage rather than a stale workspace array.
      try { this.refreshQuickAddLists(this.quickAddContext.listId); }
      catch { this.quickAddLists = this.cTodoList.slice(); }
      this.quickAddVisible = true;
    },
    closeQuickAdd() {
      if (!this.quickAddSaving) this.quickAddVisible = false;
    },
    async saveQuickTask(payload) {
      if (!this.quickAddVisible || this.quickAddSaving) return;
      this.quickAddSaving = true;
      this.quickAddError = false;
      let task;
      try {
        task = quickCaptureTask(payload);
        let destination, validateDestination;
        if (!isSearchDay(task.listId)) {
          const existing = customToDoListIdsRepository.load();
          const lists = task.listId === inboxId ? withInbox(existing, this.$t("quickCapture.inbox")) : existing;
          if (lists !== existing) customToDoListIdsRepository.update(lists);
          this.quickAddLists = lists;
          validateDestination = () => customToDoListIdsRepository.load().find(list => list.listId === task.listId);
          const descriptor = validateDestination();
          if (!descriptor) throw new Error("The selected list no longer exists");
          destination = descriptor.listName;
        } else {
          const locale = this.$i18n.locale === "zh_cn" ? "zh-CN" : "en";
          destination = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" })
            .format(moment(task.listId, "YYYYMMDD", true).toDate());
        }
        await waitForTaskMutations(this.$store, [task.listId]);
        const beforeAppend = JSON.stringify(this.$store.getters.todoLists[task.listId]);
        let saved = await toDoListRepository.append(task.listId, task,
          this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined, validateDestination);
        saved = await settleTaskAppend(this.$store, task.listId, saved, beforeAppend, () => withDb(db => readStoredTaskList(db, task.listId)));
        if (validateDestination) {
          // If a concurrent delete was queued after the append, do not
          // close the capture with a false success. The draft can be saved
          // to a surviving destination instead.
          const descriptor = validateDestination();
          if (!descriptor) throw new Error("The selected list no longer exists");
          destination = descriptor.listName;
          this.quickAddLists = customToDoListIdsRepository.load();
          this.publishCustomListDescriptor(descriptor);
        }
        const previous = this.$store.getters.todoLists[task.listId];
        this.$store.commit("loadTodoLists", { todoListId: task.listId, todoList: saved.index >= 0
          ? reuseRowsAfterAppend(previous, saved) : reuseUnchangedTaskRows(previous, saved.list) });
        notifications.refreshDayNotifications(this, task.listId);
        const feedback = this.$t("quickCapture.saved", { destination });
        if (payload.continueCapture === true) {
          this.quickAddInlineFeedback = feedback;
          this.quickAddRevision++;
        } else {
          this.quickAddVisible = false;
          this.clearQuickFeedback();
          this.quickAddFeedback = feedback;
          const phone = !this.isDesktop && this.mobileViewport ? this.$refs.mobilePlanner : null;
          const live = this.$store.getters.todoLists[task.listId];
          // Only offer navigation when capture saved outside the visible
          // destination. Keep the exact appended object and prior list for
          // safe matching, even when two tasks have identical titles.
          if (phone && phone.activeId !== task.listId && live?.[saved.index] &&
              (isSearchDay(task.listId) ? phone.availableViews.calendar : phone.availableViews.customList)) {
            this.quickAddTarget = {
              kind: "task", id: task.listId, captureIndex: saved.index,
              captureRow: JSON.parse(JSON.stringify(live[saved.index])), captureSnapshot: JSON.stringify(live),
            };
          }
          this.quickAddFeedbackTimer = setTimeout(this.clearQuickFeedback, this.quickAddTarget ? 6000 : 2800);
        }
      } catch {
        // Refresh the available destinations, not the unsaved task.
        try { this.refreshQuickAddLists(task?.listId); } catch { /* Keep current options. */ }
        this.quickAddError = true;
      } finally {
        this.quickAddSaving = false;
      }
    },
    onMobileComposerActive(active) {
      if (this.mobileComposerActive === active) return;
      this.mobileComposerActive = active;
      if (!active && !this.mobileViewport) {
        const focused = document.activeElement;
        if (!focused?.getClientRects().length || focused === document.body || focused === document.documentElement ||
            focused.closest(".phone-planner")) this.restoreDesktopComposerFocus();
      }
    },
    restoreDesktopComposerFocus() {
      // Restore keyboard focus as soon as the wide native dialog closes,
      // without waiting for its visual departure or stealing later focus.
      this.$nextTick(() => {
        if (this.mobileViewport || document.querySelector("dialog[open], .modal.show")) return;
        const rail = this.$refs.desktopSideBar?.$el;
        const target = rail?.querySelector(".rail-new-list") || rail?.querySelector(".rail-today");
        if (target?.getClientRects().length) target.focus({ preventScroll: true });
      });
    },
    handlePlannerResize() {
      const mobile = window.matchMedia(mobilePlannerQuery).matches;
      let draft = null, entry = null;
      if (!this.isDesktop && mobile && !this.mobileViewport && !this.mobileComposerActive) {
        for (const list of this.$refs.desktopCustomLists || []) {
          draft = list.takeRenameDraft();
          if (draft) break;
        }
        if (!draft && this.initialLoadCompleted && !this.quickAddVisible && !this.globalSearchVisible) {
          for (const list of [...(this.$refs.desktopDayLists || []), ...(this.$refs.desktopCustomLists || [])]) {
            entry = list.takeEntryDraft();
            if (entry) break;
          }
        }
      }
      if (draft) this.mobileComposerActive = true;
      this.mobileViewport = mobile;
      if (draft) this.$nextTick(async () => {
        if (!await this.$refs.mobilePlanner?.restoreDesktopRename(draft)) this.mobileComposerActive = false;
      });
      if (entry) {
        const destination = isSearchDay(entry.id) ? { date: moment(entry.id, "YYYYMMDD", true).format("YYYY-MM-DD") } : { listId: entry.id };
        this.openQuickAdd({ ...destination, inlineDraft: entry });
      }
      this.$nextTick(() => { this.measureRails(); this.weekResetScroll(); });
    },
    measureRails() {
      const week = this.$refs.weekListContainer?.clientWidth;
      const custom = this.$refs.customListContainer?.clientWidth;
      if (week) this.weekRailWidth = week;
      if (custom) this.customRailWidth = custom;
    },
    keepCustomPosition() {
      const rail = this.$refs.customListContainer;
      if (rail) rail.scrollLeft = Math.min(rail.scrollLeft, Math.max(0, rail.scrollWidth - rail.clientWidth));
    },
    weekMoveLeft() {
      this.moveWeekBy(-1);
    },
    weekMoveRight() {
      this.moveWeekBy(1);
    },
    moveWeekBy(direction) {
      this.weekJumpMotion?.cancel();
      this.selected_date = moment(this.selected_date).add(direction, "d").format("YYYYMMDD");
      if (!this.isDesktop && this.mobileViewport) return;
      this.$nextTick(() => {
        if (this.weekMotionFrame !== null) window.cancelAnimationFrame(this.weekMotionFrame);
        const rail = this.$refs.weekListContainer;
        const middle = this.todoListWidth();
        const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) {
          rail.scrollLeft = middle;
          this.weekMotionFrame = null;
          return;
        }
        // Reposition on the newly rendered columns before animating one day's distance.
        rail.scrollLeft = direction < 0 ? middle * 2 : 0;
        this.weekMotionFrame = window.requestAnimationFrame(() => {
          this.weekMotionFrame = null;
          if (rail === this.$refs.weekListContainer) rail.scroll({ left: middle, top: 0, behavior: "smooth" });
        });
      });
    },
    deleteOldRepeatingEvents: function () {
      for (const event of Object.entries(this.$store.getters.repeatingEventList)) {
        if (recurrenceHasEnded(event[1].end_date)) {
          repeatingEventRepository.remove(event[0]);
          this.$store.commit("removeRepeatingEvent", event[0]);
        }
      }
    },
    weekResetScroll: function () {
      const rail = this.$refs.weekListContainer;
      if (rail) rail.scrollLeft = !this.isDesktop && this.mobileViewport ? 0 : this.todoListWidth();
    },
    customMoveRight: function () {
      this.$refs.customListContainer.scrollLeft =
        this.$refs.customListContainer.scrollLeft + this.customTodoListWidth() - 13;
    },
    customMoveLeft: function () {
      this.$refs.customListContainer.scrollLeft = this.$refs.customListContainer.scrollLeft - this.customTodoListWidth();
    },
    resetCustomList: function () {
      this.$nextTick(function () {
        if (this.$refs.customListContainer) this.$refs.customListContainer.scrollLeft = 0;
      });
    },
    todoListWidth: function () {
      return this.$refs.weekListContainer.clientWidth / this.visibleColumns;
    },
    customTodoListWidth: function () {
      return this.$refs.customListContainer.clientWidth / this.visibleCustomColumns;
    },
    setSelectedDate: function (date, focus = true) {
      this.searchReveal = "";
      const previousDate = this.selected_date;
      this.selected_date = date;
      if (this.isDesktop || !this.mobileViewport) {
        this.$nextTick(() => {
          const rail = this.$refs.weekListContainer;
          if (!rail || this.selected_date !== date) return;
          if (previousDate !== date) {
            if (this.weekMotionFrame !== null) window.cancelAnimationFrame(this.weekMotionFrame);
            this.weekMotionFrame = null;
            rail.scrollLeft = this.todoListWidth();
            this.weekJumpMotion?.cancel();
            if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && rail.animate) {
              this.weekJumpMotion = rail.animate([
                { opacity: .8, transform: `translateX(${date > previousDate ? 8 : -8}px)` },
                { opacity: 1, transform: "none" },
              ], { duration: 240, easing: "cubic-bezier(.2,.7,.25,1)" });
            }
          }
          if (focus) document.getElementById("list" + date)?.querySelector(".new-todo-input")?.focus({ preventScroll: true });
        });
      }
    },
    isElectron: function () {
      let isElectron = require("is-electron");
      return isElectron();
    },
    hideSplash: function () {
      if (this.isDesktop && this.ipcRenderer.sendSync("is-windows-visible")) {
        this.$refs.splash.hideSplash();
      }
      this.checksOnLoadApp();
      const introUrl = process.env.VUE_APP_ISOLATED_PREVIEW === "1" ? new URL(window.location.href) : null;
      const showPreviewIntro = introUrl?.searchParams.get("intro") === "1";
      if (showPreviewIntro) {
        introUrl.searchParams.delete("intro");
        window.history.replaceState(window.history.state, "", introUrl);
      }
      if (this.$store.getters.config.firstTimeOpen || showPreviewIntro) {
        this.showWelcomeModal();
      }
    },
    showWelcomeModal: function () {
      let modal = new Modal(document.getElementById("welcomeModal"), {
        backdrop: "static",
      });
      modal.show();
    },
    compatible: function () {
      return window.IndexedDB;
    },
    resizerDblClick: function () {
      if (this.$store.getters.config.mainDividerPosition != 1) return;

      this.calendarHeight = "calc(50% - 50px)";
      this.$store.commit("updateConfig", {
        val: this.calendarHeight,
        key: "calendarHeight",
      });
      configRepository.update(this.$store.getters.config);
    },
    resizerMouseDownHandler: function (e) {
      if (this.$store.getters.config.mainDividerPosition != 1) return;

      this.dividerDragging = true;
      this.resizerY = e.clientY - 50;
      document.addEventListener("mousemove", this.resizerMouseMoveHandler);
      document.addEventListener("mouseup", this.resizerMouseUpHandler);
    },
    resizerMouseMoveHandler: function (e) {
      this.calendarHeight = `${((e.clientY - 50) * 100) / this.zoom}px`;
    },
    resizerMouseUpHandler: function () {
      this.dividerDragging = false;
      document.removeEventListener("mousemove", this.resizerMouseMoveHandler);
      document.removeEventListener("mouseup", this.resizerMouseUpHandler);
      this.$store.commit("updateConfig", {
        val: this.calendarHeight,
        key: "calendarHeight",
      });
      configRepository.update(this.$store.getters.config);
    },
    refreshTodayNotifications: function () {
      notifications.refreshDayNotifications(this, moment().format("YYYYMMDD"));
    },
    todoListMounted: function () {
      this.methodsAfterInitialLoad();
    },
    methodsAfterInitialLoad: function () {
      if (!this.initialLoadCompleted) {
        this.initialListLoaded++;
        if (this.initialListLoaded == this.initialListToLoad) {
          this.initialLoadCompleted = true;
          if (this.$store.getters.config.moveOldTasks) {
            this.moveOldTasksToToday().then(() => {
              this.refreshTodayNotifications();
              this.$store.commit("updateConfig", { val: moment().format("YYYYMMDD"), key: "lastDayOpened" });
              configRepository.update(this.$store.getters.config);
              if (isElectron()) this.showInitialNotification();
            }).catch(() => {
              this.refreshTodayNotifications();
              const error = document.getElementById("taskCompletionSaveError");
              if (error) Toast.getOrCreateInstance(error).show();
            });
          } else {
            this.refreshTodayNotifications();
            if (isElectron()) this.showInitialNotification();
            this.$store.commit("updateConfig", { val: moment().format("YYYYMMDD"), key: "lastDayOpened" });
            configRepository.update(this.$store.getters.config);
          }
        }
      }
    },
    showInitialNotification: function () {
      if (!(this.$store.getters.config.notificationOnStartup && !this.$store.getters.config.firstTimeOpen)) return;
      setTimeout(
        function () {
          new Notification("WeekToDo", {
            body: this.initialNotificationText(),
            icon: "/favicon.ico",
            silent: true,
          }).onclick = () => {
            this.ipcRenderer.send("show-current-window");
            setTimeout(() => {
              if (document.getElementById("splashScreen")) {
                document.getElementById("splashScreen").classList.add("hiddenSplashScreen");
              }
            }, 3000);
          };
          notifications.playNotificationSound(this.$store.getters.config.notificationSound);
        }.bind(this),
        2000
      );
    },
    initialNotificationText: function () {
      let yesterdayTasks = this.$store.getters.todoLists[moment().subtract(1, "d").format("YYYYMMDD")];
      let todayTasks = this.$store.getters.todoLists[moment().format("YYYYMMDD")];

      let yesterayPendingTasksCount = taskHelper.pendingTasksCount(yesterdayTasks);
      let todayPendingTasksCount = taskHelper.pendingTasksCount(todayTasks);

      if (yesterayPendingTasksCount == 0 && todayPendingTasksCount == 0) {
        return this.$t("notifications.noPendingTasksToday");
      } else if (yesterayPendingTasksCount == 0) {
        return this.$t("notifications.pendingTasksToday", [todayPendingTasksCount]);
      } else if (todayPendingTasksCount == 0) {
        return this.$t("notifications.pendingTasksYesterday", [yesterayPendingTasksCount]);
      } else {
        return this.$t("notifications.pendingTasksYesterdayAndToday", [yesterayPendingTasksCount, todayPendingTasksCount]);
      }
    },
    refreshPlannerDay() {
      const now = moment();
      const id = now.format("YYYYMMDD");
      const changed = id !== this.plannerTodayId;
      if (changed) {
        this.plannerTodayId = id;
        // A visible planner retains its selected date and any unsaved input.
        // Electron may retain its background refresh behavior when hidden.
        if (isElectron() && this.ipcRenderer && !this.ipcRenderer.sendSync("is-windows-visible")) {
          window.location.reload();
          return;
        }
        this.refreshTodayNotifications();
      }
      clearTimeout(this.plannerDayTimer);
      const untilMidnight = now.clone().add(1, "day").startOf("day").diff(now);
      this.plannerDayTimer = setTimeout(this.refreshPlannerDay, Math.max(1, untilMidnight + 50));
    },
    moveOldTasksToToday: async function () {
      const today = moment().startOf("day"), todayListId = today.format("YYYYMMDD");
      const last = moment(this.$store.getters.config.lastDayOpened, ["YYYYMMDD", "YYYY-MM-DD"], true);
      const elapsed = last.isValid() ? today.diff(last.startOf("day"), "days") : 0;
      const oldest = today.clone().subtract(elapsed > 0 ? elapsed : 7, "days").format("YYYYMMDD");
      const store = this.$store;
      await waitForTaskMutations(store, Object.keys(store.getters.todoLists));
      const before = Object.fromEntries(Object.entries(store.getters.todoLists).map(([id, rows]) => [id, JSON.stringify(rows)]));
      const saved = await toDoListRepository.postponeOld(oldest, todayListId,
        store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined);
      if (!saved.changed) return;
      for (const {id, list} of [...saved.sources, {id: todayListId, list: saved.destination}]) {
        const current = store.getters.todoLists[id];
        if (JSON.stringify(current) !== before[id]) continue;
        store.commit("loadTodoLists", {todoListId:id, todoList:reuseUnchangedTaskRows(current, list)});
      }
    },
    setDividerPosition: function (position) {
      this.$nextTick(function () {
        document.getElementById("app-container").classList.add("scrolling");
        setTimeout(() => {
          document.getElementById("app-container").classList.remove("scrolling");
        }, 400);
        this.$store.commit("updateConfig", { val: position, key: "mainDividerPosition" });
        configRepository.update(this.$store.getters.config);
      });
    },
    checkVersion: function () {
      if (version_json.version != this.$store.getters.config.version) {
        this.$store.commit("updateConfig", { val: version_json.version, key: "version" });
        configRepository.update(this.$store.getters.config);
        var toast = new Toast(document.getElementById("versionChanges"));
        toast.show();
      }
    },
    checkForUpdates: function () {
      if (this.isElectron() && this.$store.getters.config.checkUpdates) {
        const axios = require("axios").default;
        axios
          .get("https://app.weektodo.me/version.json")
          .then((response) => this.showNewVersionToast(response))
          .catch((error) => console.log(error.message));
      }
    },
    checksOnLoadApp: function () {
      if (this.isElectron()) {
        require("electron").ipcRenderer.on("initial-checks", () => {
          this.checkVersion();
          this.checkForUpdates();
        });
      } else {
        this.checkVersion();
      }
    },
    showNewVersionToast: function (response) {
      if (response.data.version != version_json.version) {
        var toast = new Toast(document.getElementById("newVersionAvailable"));
        toast.show();
      }
    },
    downloadNewVersion: function () {
      let isElectron = require("is-electron");
      if (isElectron()) {
        require("electron").shell.openExternal("https://weektodo.me", "_blank");
      } else {
        window.open("https://weektodo.me", "_blank");
      }
    },
    seeChangeLog: function () {
      window.open("https://github.com/Museman01/weektodo-next/releases", "_blank", "noopener,noreferrer");
    },
    syncElectronConfig: function () {
      const { ipcRenderer } = require("electron");
      ipcRenderer.send("set-tray-context-menu-label", { open: this.$t("ui.open"), quit: this.$t("ui.quit") });
      ipcRenderer.send("set-open-on-startup", this.$store.getters.config.openOnStartup);
      ipcRenderer.send("set-run-in-background", this.$store.getters.config.runInBackground);
      ipcRenderer.send("set-dark-tray-icon", this.$store.getters.config.darkTrayIcon);
    },
  },
  computed: {
    activeTaskUndo() { return taskUndo.value; },
    backgroundName() {
      return getBackgroundName(this.$store.getters.config.backgroundTheme);
    },
    backgroundFamily() {
      return getBackgroundFamily(this.backgroundName);
    },
    uiFont() { return normalizeUiFont(this.$store.getters.config.uiFont); },
    taskFont() { return normalizeTaskFont(this.$store.getters.config.taskFont); },
    usesOptionalFont() { return this.uiFont === "plannerSans" || this.taskFont === "plannerSerif"; },
    backgroundStyle() {
      return backgroundTokens(this.backgroundName, this.darkTheme);
    },

    dates_array: function () {
      if (!this.selected_date) return [];
      var dates_array = [moment(this.selected_date).subtract(1, "d").format("YYYYMMDD"), this.selected_date];

      for (let i = 1; i < this.columns; i++) {
        dates_array.push(moment(this.selected_date).add(i, "d").format("YYYYMMDD"));
      }

      if (this.$store.getters.config.startCalendarYesterday) {
        dates_array.unshift(moment(this.selected_date).subtract(2, "d").format("YYYYMMDD"));
      } else {
        dates_array.push(moment(this.selected_date).add(this.columns, "d").format("YYYYMMDD"));
      }

      this.$store.commit("updateSelectedDates", dates_array);
      return dates_array;
    },
    configuredSearchViews() {
      const { calendar, customList, mainDividerPosition } = this.$store.getters.config;
      return [calendar, customList, mainDividerPosition].join(":");
    },
    showCustomList: function () {
      return this.searchReveal === "list" || visibleViews(this.$store.getters.config).customList;
    },
    showCalendar: function () {
      return this.searchReveal === "day" || visibleViews(this.$store.getters.config).calendar;
    },
    compactCustomPanel() {
      return compactListsPanel(this.showCalendar, this.showCustomList, this.cTodoList.length);
    },
    visibleDateCaption() {
      const locale = this.$i18n.locale === "zh_cn" ? "zh-CN" : "en";
      return plannerDateRange(this.selected_date, this.visibleColumns,
        this.$store.getters.config.startCalendarYesterday, locale);
    },
    columns() {
      return calendarColumnLimit(this.$store.getters.config);
    },
    customColumns: function () {
      return this.$store.getters.config.customColumns;
    },
    visibleColumns() {
      return fittedCalendarColumns(this.weekRailWidth, this.$store.getters.config);
    },
    visibleCustomColumns() {
      return fittedColumns(this.customRailWidth, this.customColumns);
    },
    zoom: function () {
      return this.$store.getters.config.zoom;
    },
    darkTheme: function () {
      return this.$store.getters.config.darkTheme;
    },
    resizableStyle: function () {
      if (this.showCalendar && this.showCustomList && !this.compactCustomPanel) {
        return { height: this.calendarHeight };
      } else {
        return {};
      }
    },
    selectedTodo: function () {
      if (this.$store.getters.actions.selectedTodo) {
        return this.$store.getters.actions.selectedTodo;
      }
      return null;
    },
    activeTodo: function () {
      if (this.$store.getters.activeTodo) {
        return this.$store.getters.activeTodo;
      }
      return null;
    },
    mainDividerPositionClass: function () {
      if (this.$store.getters.config.mainDividerPosition == 0) {
        return "on-bottom";
      } else if (this.$store.getters.config.mainDividerPosition == 1) {
        return "on-center";
      } else {
        return "on-top";
      }
    },
    hideTopListContainer: function () {
      if (this.searchReveal === "day" || this.compactCustomPanel) return false;
      if (!this.$store.getters.config.customList || !this.$store.getters.config.calendar) return false;

      return this.$store.getters.config.mainDividerPosition == 2 ? true : false;
    },
    hideBottomListContainer: function () {
      if (this.searchReveal === "list" || this.compactCustomPanel) return false;
      if (!this.$store.getters.config.customList || !this.$store.getters.config.calendar) return false;

      return this.$store.getters.config.mainDividerPosition == 0 ? true : false;
    },
  },
};
</script>

<style lang="scss">
@import "/src/assets/style/globalVars.scss";

#app-container .workspace-search-hit:focus {
  outline: 2px solid var(--week-primary, #315e79);
  outline-offset: -2px;
  border-radius: 12px;
}

#app-container { --planner-serif: "Planner Serif SC", "Songti SC", STSong, SimSun, serif; }
#app-container[data-ui-font="googleSans"] { font-family: "Google Sans", var(--bs-body-font-family, system-ui); }
#app-container[data-ui-font="plannerSans"] { font-family: "Planner Sans SC", var(--bs-body-font-family, system-ui); }
#app-container[data-task-font="plannerSerif"] :is(
  .item-text, .new-todo-input, .phone-task-detail > span:first-child, .phone-task-draft,
  #phone-draft-notes, .task-title-editor, .todo-description, .todo-description-textarea,
  .sub-task label, .edit-sub-task, #new-sub-task, .task-font-sample
) { font-family: var(--planner-serif); }

@import "/src/assets/style/backgroundThemes.scss";
@import "/src/assets/style/taskPills.scss";
@import "/src/assets/style/pressFeedback.scss";
@import "/src/assets/style/mobilePlanner.scss";
@import "/src/assets/style/desktopRail.scss";
@import "/src/assets/style/motion.scss";
@import "/src/assets/style/materialMotionTokens.scss";
@import "/src/assets/style/plannerCalendar.scss";
@import "/src/assets/style/menuMotion.scss";
@import "/src/assets/style/liquidGlass.scss";
@import "/src/assets/style/classicAppearance.scss";

body {
  line-height: unset !important;
}

.todo-lists-container {
  display: flex;
  overflow: auto;
  min-height: 5px;
  height: 5px;
  transition: height 0.15s ease-out 0s;
  margin-top: 20px;
  margin-bottom: 25px;
  // margin-bottom: 5px;
}

.week-day-arrow {
  align-self: center;
  display: grid;
  place-items: center;
  min-width: 38px;
  min-height: 42px;
  flex: 0 0 38px;
  margin-inline: 4px;
  border: 1px solid var(--week-line, #c3cdd4);
  border-radius: 14px;
  color: var(--week-ink, inherit);
  background: var(--week-surface, transparent);
}
.week-day-arrow:hover { background: var(--week-petal, #e3edf2); color: var(--week-onPetal, #1f4356); }
.week-day-arrow:focus-visible { outline: 2px solid var(--week-primary, #397691); outline-offset: 2px; }
.week-day-arrow:disabled { visibility: hidden; }
.todo-lists-container > .todo-slider { min-width: 0; }

.slider-btn {
  padding: 3px;
  font-size: 2rem;
  align-self: center;
  flex-grow: 0;
  margin-left: 6px;
  margin-right: 6px;
  cursor: pointer;
  transition: 0.4s cubic-bezier(0.2, 1, 0.1, 1);
}

.slider-btn:hover {
  border-radius: 6px;
  background-color: #eaecef;
}

.slider-btn:active {
  background-color: #dddfe2;
}

.v3dp__popout {
  border-radius: 7px !important;
}

.side-bar .v3dp__popout {
  margin-left: 72px;
  margin-top: 0px;
}

.todo-slider {
  flex-grow: 1;
  display: flex;
  overflow-x: hidden;
  min-height: -webkit-fill-available;
  min-height: -moz-available;
  height: fit-content;
}

@-moz-document url-prefix() {
  .todo-slider {
    min-height: -moz-available;
    height: unset;
  }
}

.slides {
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
}

@media (prefers-reduced-motion: reduce) {
  .slides { scroll-behavior: auto; }
}

.dark-theme *::-webkit-scrollbar-thumb {
  background: #333940;
  border-radius: 5px;
}

.dark-theme *::-webkit-scrollbar-thumb:hover {
  background: #39484f;
}

.dark-theme *::-webkit-scrollbar-thumb:active {
  background: #51656f;
}

.full-screen {
  height: 100%;
  resize: unset;
}

.full-screen .todo-slider {
  margin-top: 20px;
}

/*----------------Dark Theme------------------*/
.dark-theme {
  background-color: #13171d;
  color: #c9d1d9;
}

.dark-theme input {
  background-color: #13171d;
  color: #c9d1d9;
}

.dark-theme input.form-range {
  background-color: unset;
}

.dark-theme .slider-btn:hover {
  border-radius: 6px;
  background-color: #21262d;
}

.dark-theme .slider-btn:active {
  background-color: #2a2e36;
}

.mobile {
  width: 100%;
  height: 100%;
  z-index: 999;
  position: absolute;
  padding: 20%;
}

.dark-theme .mobile {
  background-color: #13171d;
}

.compatible {
  width: 100%;
  height: 100%;
  z-index: 999;
  /*position: absolute;*/
}

.hidden-input-for-focus {
  position: absolute;
  top: -100px;
}

.main-horizontal-divider {
  z-index: 5;

  &.on-top {
    cursor: unset;

    .inner-main-horizontal-divider {
      display: none;
    }

    .divider-icons-container {
      margin-top: 5px;
      visibility: visible;
      opacity: 0.3;
    }

    .move-to-corner-down,
    .move-to-corner-up,
    .move-to-center-up {
      display: none;
    }
  }

  &.on-bottom {
    cursor: unset;

    .inner-main-horizontal-divider {
      display: none;
    }

    .divider-icons-container {
      margin-top: -25px;
      visibility: visible;
      opacity: 0.3;
    }

    .move-to-corner-up,
    .move-to-corner-down,
    .move-to-center-down {
      display: none;
    }
  }

  &.on-center {
    .move-to-center-down,
    .move-to-center-up {
      display: none;
    }
  }

  &:hover {
    .divider-icons-container {
      visibility: visible;
      opacity: 1;
    }
  }
}

.divider-icons-container {
  visibility: hidden;
  opacity: 0;
  transition: 0.4s cubic-bezier(0.2, 1, 0.1, 1);
  z-index: 6;
  position: absolute;
  right: 70px;
  margin-top: -8px;
}

.divider-icons {
  @include btn-icon;
  padding: 6px;
  background-color: white;

  &:hover {
    opacity: 1;
  }

  .dark-theme & {
    background-color: #13171d;
  }
}

.hidden-lists-container {
  height: 0px !important;
  margin: 0px;
  min-height: 0px;
}

.full-screen-divider {
  height: 100% !important;
}
</style>

<style>
.quick-capture-feedback.has-feedback {
  position: fixed;
  top: max(1.1rem, env(safe-area-inset-top));
  left: 50%;
  z-index: 1090;
  transform: translateX(-50%);
  max-width: calc(100% - 2rem);
  padding: .65rem 1rem;
  border: 1px solid var(--week-theme-border, #7775);
  border-radius: 1.5rem;
  background: var(--bs-body-bg, Canvas);
  color: var(--bs-body-color, CanvasText);
  box-shadow: 0 6px 22px #0003;
  pointer-events: none;
}
.quick-capture-feedback.quick-capture-actionable {
  display: flex; align-items: center; gap: 8px; padding: 4px 5px 4px 14px;
  z-index: 40; left: 12px; right: 12px; margin-inline: auto; transform: none;
  width: fit-content; max-width: min(360px, calc(100vw - 24px)); box-sizing: border-box;
}
/* On phones, show confirmation near the thumb controls, not over the
   header's search/settings buttons. A prior Undo stays visible; a subsequent
   capture confirmation occupies a separate position directly above it. */
.quick-capture-feedback.quick-capture-phone.has-feedback {
  top: auto; bottom: calc(82px + env(safe-area-inset-bottom) + var(--phone-undo-room, 0px));
  z-index: 40; left: 12px; right: 12px; margin-inline: auto; transform: none;
  width: fit-content; max-width: min(360px, calc(100vw - 24px)); box-sizing: border-box;
}
.quick-capture-actionable > span { min-width: 0; overflow-wrap: anywhere; }
.quick-capture-open {
  min-width: 44px; min-height: 44px; height: 44px; padding: 0 11px; flex-shrink: 0; box-sizing: border-box;
  border: 1px solid var(--week-line, #7775); border-radius: 999px;
  color: var(--week-ink, inherit); background: var(--week-petal, #ccc3);
  font-size: 13px; font-weight: 650; pointer-events: auto;
}
.quick-capture-open:focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
</style>
