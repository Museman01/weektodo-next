<template>
  <nav class="side-bar" :class="{ 'side-bar--calendar-open': showCalendar && calendarOpen }" :aria-label="$t('phone.planner')">
    <span class="rail-brand" aria-hidden="true">
      <img class="logo" :src="logoBase + 'img/logo-color.svg'" width="36" height="36" alt="">
      <img class="logo logo-white" :src="logoBase + 'img/logo-white.svg'" width="36" height="36" alt="">
    </span>
    <button v-if="showCalendar" class="rail-control rail-today" type="button"
      :title="$t('ui.today')" :aria-label="$t('ui.today')" @click="setTodayDate"><i class="bi bi-house" aria-hidden="true"></i></button>
    <planner-calendar v-if="showCalendar" id="sidebar-date-popup" icon-only
      :model-value="pickedDate" :week-starts-on="weekStartOnMonday" @update:model-value="pickDate" @open-change="calendarOpen = $event" />
    <button v-if="showCalendar" class="rail-control" type="button" data-bs-toggle="modal" data-bs-target="#RecurrentEventsModal"
      :title="$t('ui.recurringTasks')" :aria-label="$t('ui.recurringTasks')"><i class="bi bi-arrow-repeat" aria-hidden="true"></i></button>
    <button class="rail-control rail-search" type="button" :disabled="!quickAddReady"
      :title="$t('workspaceSearch.title') + ' (' + shortcutModifier + '+K)'" :aria-label="$t('workspaceSearch.title')"
      aria-keyshortcuts="Control+K Meta+K" @click="$emit('search')"><i class="bi bi-search" aria-hidden="true"></i></button>
    <button v-if="showCustomList" class="rail-control rail-new-list" type="button"
      :title="$t('ui.newCustomList')" :aria-label="$t('ui.newCustomList')" @click="newCustomTodoList">
      <i class="bi bi-clipboard-plus" aria-hidden="true"></i>
    </button>
    <button v-if="showCustomList" class="rail-control" type="button" data-bs-toggle="modal" data-bs-target="#ReorderCustomListsModal"
      :title="$t('ui.reorderCustomLists')" :aria-label="$t('ui.reorderCustomLists')"><i class="bi bi-arrow-left-right" aria-hidden="true"></i></button>
    <span class="rail-spacer" aria-hidden="true"></span>
    <button class="rail-control" type="button" :title="$t('ui.print')" :aria-label="$t('ui.print')" @click="print">
      <i class="bi bi-printer" aria-hidden="true"></i>
    </button>
    <button class="rail-control" type="button" data-bs-toggle="modal" data-bs-target="#tipsModal"
      :title="$t('tips.tips')" :aria-label="$t('tips.tips')"><i class="bi bi-question-circle" aria-hidden="true"></i></button>
    <button class="rail-control" type="button" data-bs-toggle="modal" data-bs-target="#configModal"
      :title="$t('settings.settings')" :aria-label="$t('settings.settings')"><i class="bi bi-gear" aria-hidden="true"></i></button>
  </nav>
</template>

<script>
import moment from "moment";
import { availableCustomListId } from "../../helpers/customListName.mjs";
import { profileStorage } from "../../platform/workspaceProfile.js";
import customToDoListIdsRepository from "../../repositories/customToDoListIdsRepository";
import toDoListRepository from "../../repositories/toDoListRepository";
import plannerCalendar from "../plannerCalendar.vue";

export default {
  name: "sideBar",
  emits: ["changeDate", "search"],
  props: { quickAddReady: Boolean, shortcutModifier: { type: String, default: "Ctrl" } },
  components: {
    plannerCalendar,
  },
  data() {
    return {
      calendarOpen: false,
      pickedDate: new Date(),
    };
  },
  mounted() {
    window.addEventListener("beforeprint", () => {
      document.getElementById("app-container").classList.add("ready-to-print");
      if (JSON.parse(profileStorage.getItem("config")).darkTheme)
        document.getElementById("app-container").classList.remove("dark-theme");
    });

    window.addEventListener("afterprint", () => {
      document.getElementById("app-container").classList.remove("ready-to-print");
      if (JSON.parse(profileStorage.getItem("config")).darkTheme)
        document.getElementById("app-container").classList.add("dark-theme");
    });
  },
  methods: {
    pickDate(date) {
      this.pickedDate = date;
      this.$emit("changeDate", moment(date).format("YYYYMMDD"));
    },
    setTodayDate: function () {
      this.$emit("changeDate", moment().format("YYYYMMDD"));
    },
    newCustomTodoList: function () {
      const { cTodoListIds, todoLists } = this.$store.getters;
      const listId = availableCustomListId(moment().format("YYYYMMDDTHHmmssSSS"), cTodoListIds, todoLists);
      const customTodoListId = { listId, listName: "" };
      this.$store.commit("actionsCListCreatedUpdate", true);
      this.$store.commit("newCustomTodoList", customTodoListId);
      customToDoListIdsRepository.update(this.$store.getters.cTodoListIds);
      toDoListRepository.update(customTodoListId.listId, this.$store.getters.todoLists[customTodoListId.listId]);
    },
    print: function () {
      window.print();
    },
  },
  watch: { showCalendar(value) { if (!value) this.calendarOpen = false; } },
  computed: {
    logoBase() { return process.env.BASE_URL; },
    showCustomList: function () {
      return this.$store.getters.config.customList;
    },
    showCalendar: function () {
      return this.$store.getters.config.calendar;
    },
    weekStartOnMonday: function () {
      return this.$store.getters.config.weekStartOnMonday ? 1 : 0;
    },
  },
};
</script>

<style scoped>
.side-bar .logo { width: var(--rail-logo-size); height: var(--rail-logo-size); display: block; margin: 0; }
.side-bar .logo-white, .dark-theme .side-bar .logo { display: none; }
.dark-theme .side-bar .logo-white { display: block; }
</style>
