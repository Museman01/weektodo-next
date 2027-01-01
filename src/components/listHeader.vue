<template>
  <div class="weekly-to-do-header d-flex" :class="{ 'day-header': !customTodoList, 'day-header-today': is_today && !customTodoList }" :aria-current="is_today && !customTodoList ? 'date' : undefined">
    <span v-show="!editing" class="header-menu-spacer" aria-hidden="true"></span>
    <div class="noselect list-heading-content">
      <div v-if="!customTodoList" class="day-heading-content">
        <h4 :class="{ 'today-date': is_today }" class="day-name" :title="moments(id).locale(language).format('dddd')">
          {{ moments(id).locale(language).format("dddd") }}
        </h4>
        <span class="weekly-to-do-subheader day-date" :title="moments(id).locale(language).format('LL')">
          {{ moments(id).locale(language).format("MMM D") }}
          <span v-if="is_today" class="today-label">{{ $t("ui.today") }}</span>
        </span>
        <span class="list-progress day-progress">
          <span aria-hidden="true">{{ progress.completed }}/{{ progress.total }}</span>
          <span class="visually-hidden">{{ $t("ui.listProgress", progress) }}</span>
        </span>
      </div>
      <div v-else>
        <h4 v-show="!editing" class="custom-list-heading" @dblclick="editToDoListName" :title="todo_list_name || $t('phone.untitled')">
          <span class="custom-list-name">{{ todo_list_name || $t('phone.untitled') }}</span>
          <span class="list-progress">
            <span aria-hidden="true">({{ progress.completed }}/{{ progress.total }})</span>
            <span class="visually-hidden">{{ $t("ui.listProgress", progress) }}</span>
          </span>
        </h4>
        <input class="custom-todo-input" v-show="editing" type="text" v-model="name" ref="cTodoInput"
          :aria-label="$t('phone.listName')" :maxlength="maxListNameLength" :placeholder="$t('phone.listName')"
          :aria-invalid="renameError ? 'true' : undefined" @input="renameError = ''" @blur="doneEdit(false)" @keydown="editNameKeys"
          @compositionstart="nameComposing = true" @compositionend="nameComposing = false" />
        <p v-if="editing && renameError" class="list-name-error" role="alert">{{ $t(renameError) }}</p>
      </div>
    </div>
    <button v-show="!editing" :id="'list-menu-' + id" ref="listMenu" type="button" class="header-menu-icons list-menu-button"
      :aria-label="$t('ui.listActions', { list: customTodoList ? (todo_list_name || $t('phone.untitled')) : moments(id).locale(language).format('LL') })"
      data-bs-toggle="dropdown" aria-expanded="false">
      <i class="bi-three-dots-vertical" aria-hidden="true"></i>
    </button>
    <ul class="dropdown-menu" :aria-labelledby="'list-menu-' + id">
      <li>
        <button class="dropdown-item" type="button" @click="newTask">
          <i class="bi-plus-lg"></i> <span>{{ $t('ui.newTask') }}</span>
        </button>
      </li>
      <li v-if="customTodoList">
        <button class="dropdown-item" type="button" @click="editToDoListName">
          <i class="bi-pencil" aria-hidden="true"></i> <span>{{ $t('phone.renameList') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.completeAll">
        <button class="dropdown-item" type="button" :disabled="bulkWorking || postponing" @click="check_all_items">
          <i class="bi-check2-all"></i> <span>{{ $t('ui.completeAll') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.reorder">
        <button class="dropdown-item" type="button" :disabled="bulkWorking || postponing" @click="sortItems">
          <i class="bi-sort-down"></i> <span>{{ $t('ui.reorder') }}</span>
        </button>
      </li>
      <li v-if="batchAvailable">
        <button class="dropdown-item" type="button" @click="$emit('begin-batch')">
          <i class="bi-calendar-event" aria-hidden="true"></i> <span>{{ $t('batch.select') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.postpone">
        <button class="dropdown-item" type="button" @click="moveUndoneItems" :disabled="postponing || bulkWorking">
          <i class="bi-reply-all"></i> <span>{{ $t('ui.postpone') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.copy">
        <button class="dropdown-item" type="button" @click="copyListTasksToClipboard">
          <i class="bi-clipboard" aria-hidden="true"></i> <span>{{ $t('ui.copyTasks') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.clear || menuAvailability.remove">
        <hr class="dropdown-divider" />
      </li>
      <li v-if="menuAvailability.clear">
        <button class="dropdown-item" type="button" @click="clearList" data-bs-toggle="modal"
          data-bs-target="#clearListModal">
          <i class="bi-trash"></i> <span>{{ $t('ui.clearList') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.remove">
        <button class="dropdown-item" type="button" data-bs-dismiss="modal" @click="removeList" data-bs-toggle="modal"
          data-bs-target="#customListRemoveModal">
          <i class="bi-x-circle"></i> <span>{{ $t('ui.removeList') }}</span>
        </button>
      </li>
    </ul>
    <list-clipboard ref="listClipboard" />
    <span v-if="postponeError || bulkError" class="small" role="alert">{{ $t(bulkError || "phone.saveError") }}</span>
  </div>
</template>

<script>
import listClipboard from "./listClipboard.vue";
import { normalizedListName, MAX_LIST_NAME_LENGTH } from "../helpers/customListName.mjs";
import { listMenuAvailability } from "../helpers/taskCardPresentation.mjs";
import { listProgress } from "../helpers/listProgress.mjs";
import { mobilePlannerQuery } from "../helpers/plannerLayout.mjs";
import isElectron from "is-electron";
import moment from "moment";
import toDoListRepository from "../repositories/toDoListRepository";
import customToDoListIdsRepository from "../repositories/customToDoListIdsRepository";
import notifications from "../helpers/notifications";
import tasksHelper from "../helpers/tasksHelper";
import { enqueueTaskMutation } from "../helpers/taskMutationQueue.mjs";
import { Dropdown, Toast } from 'bootstrap';

export default {
  components: { listClipboard },
  emits: ["begin-batch"],
  props: {
    id: { required: false, type: String },
    todayId: { type: String, default: () => moment().format("YYYYMMDD") },
    customTodoList: { required: false, default: false, type: Boolean },
    cTodoListIndex: { required: false, type: Number },
    toDoList: { required: false, type: Array },
    batchAvailable: Boolean,
  },
  data() {
    return {
      editing: false,
      postponing: false,
      postponeError: false,
      bulkWorking: false, bulkError: "",
      name: "", nameComposing: false, maxListNameLength: MAX_LIST_NAME_LENGTH, renameError: "",
    };
  },
  mounted() {
    this.menuDropdown = Dropdown.getOrCreateInstance(this.$refs.listMenu, {
      popperConfig: (defaults) => ({
        ...defaults, strategy: "fixed",
        modifiers: [...defaults.modifiers, {
          name: "fitListActionsZoom", enabled: true, phase: "afterWrite",
          fn: ({ state }) => this.fitListMenu(state.elements.popper),
        }],
      }),
    });
    this.listMenuElement = this.$refs.listMenu.nextElementSibling;
    this.listMenuElement?.addEventListener("transitionend", this.onListMenuMotionEnd);
    this.listMenuElement?.addEventListener("animationend", this.onListMenuMotionEnd);
    if (this.customTodoList) {
      if (this.$store.getters.actions.cListCreated) {
        this.$store.commit("actionsCListCreatedUpdate", false);
        this.editToDoListName();
      }
    }
  },
  beforeUnmount() {
    this.listMenuElement?.removeEventListener("transitionend", this.onListMenuMotionEnd);
    this.listMenuElement?.removeEventListener("animationend", this.onListMenuMotionEnd);
    this.menuDropdown?.dispose();
  },
  methods: {
    onListMenuMotionEnd(event) {
      if (event.target !== this.listMenuElement ||
          (event.type === "transitionend" && !["scale", "translate"].includes(event.propertyName))) return;
      this.fitListMenu(this.listMenuElement);
    },
    fitListMenu(menu) {
      if (!menu?.classList.contains("show")) return;
      const zoom = parseFloat(getComputedStyle(menu.closest(".app-body") || menu).zoom) || 1;
      const style = menu.style;
      if (zoom <= 1.01) {
        for (const key of ["--list-menu-zoom", "--list-menu-x", "--list-menu-y"]) style.removeProperty(key);
        return;
      }
      style.setProperty("--list-menu-zoom", zoom);
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop || 0, bottom = Math.min(innerHeight, top + (viewport?.height || innerHeight));
      const left = viewport?.offsetLeft || 0, right = Math.min(innerWidth, left + (viewport?.width || innerWidth));
      // Popper viewport rectangles are magnified; keep the existing menu
      // motion by deriving the unanimated box rather than overriding it.
      const css = getComputedStyle(menu), r = menu.getBoundingClientRect();
      const scale = css.scale.split(" ").map(Number.parseFloat);
      const sx = scale[0] || 1, sy = scale[1] || sx;
      const [ox = 0, oy = 0] = css.transformOrigin.split(" ").map(Number.parseFloat);
      const translate = css.translate.split(" ").map(Number.parseFloat);
      const tx = translate[0] || 0, ty = translate[1] || 0;
      const popper = css.transform === "none" ? null : new DOMMatrixReadOnly(css.transform);
      const oldX = parseFloat(style.getPropertyValue("--list-menu-x")) || 0;
      const oldY = parseFloat(style.getPropertyValue("--list-menu-y")) || 0;
      const x = r.left - (oldX + tx + (1 - sx) * (ox - (popper?.m41 || 0))) * zoom;
      const y = r.top - (oldY + ty + (1 - sy) * (oy - (popper?.m42 || 0))) * zoom;
      const width = r.width / sx, height = r.height / sy;
      style.setProperty("--list-menu-x", (Math.max(left + 8, Math.min(x, right - 8 - width)) - x) / zoom + "px");
      style.setProperty("--list-menu-y", (Math.max(top + 8, Math.min(y, bottom - 8 - height)) - y) / zoom + "px");
    },
    focusMenu() { this.$refs.listMenu?.focus(); },
    check_all_items() { return this.applyBulkAction("complete"); },
    async applyBulkAction(action) {
      if (this.bulkWorking || this.postponing) return;
      const id = this.id, signature = JSON.stringify(this.toDoList || []);
      this.bulkWorking = true;
      this.bulkError = "";
      try {
        await enqueueTaskMutation(this.$store, id, async () => {
          const list = await toDoListRepository.bulkListAction(id, action, signature, tasksHelper.reorderTasksList);
          this.$store.commit("loadTodoLists", { todoListId: id, todoList: list });
          notifications.refreshDayNotifications(this, id);
        });
      } catch (error) {
        this.bulkError = error?.code === "listChangedElsewhere" ? "ui.listChangedElsewhere" : "phone.saveError";
      } finally {
        this.bulkWorking = false;
      }
    },
    async moveUndoneItems() {
      if (this.postponing || this.bulkWorking) return;
      const from = this.id;
      const date = moment(from, "YYYYMMDD", true);
      if (!date.isValid()) return;
      const to = date.add(1, "day").format("YYYYMMDD");
      this.postponing = true;
      this.postponeError = false;
      try {
        const result = await toDoListRepository.postpone(
          from, to, this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
        );
        if (!result.changed) return;
        this.$store.commit("loadTodoLists", { todoListId: from, todoList: result.source });
        this.$store.commit("loadTodoLists", { todoListId: to, todoList: result.destination });
        notifications.refreshDayNotifications(this, from);
        notifications.refreshDayNotifications(this, to);
      } catch {
        this.postponeError = true;
      } finally {
        this.postponing = false;
      }
    },
    moments: function (date) {
      return moment(date);
    },
    editToDoListName() {
      if (this.editing) return;
      this.menuDropdown?.hide();
      this.name = this.todo_list_name || "";
      this.renameError = "";
      this.editing = true;
      this.$nextTick(() => {
        this.$refs.cTodoInput?.focus();
        this.$refs.cTodoInput?.select();
      });
    },
    editNameKeys(event) {
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (this.nameComposing || event.isComposing || event.keyCode === 229) return;
        if (event.key === "Enter") this.doneEdit(true);
        else this.cancelEdit(true);
      }
    },
    doneEdit(restoreFocus = false) {
      if (!this.editing) return;
      // Hiding the desktop editor at the phone breakpoint is not a
      // deliberate blur/save. App transfers this live draft to its dialog.
      if (!restoreFocus && !isElectron() && window.matchMedia(mobilePlannerQuery).matches) return;
      if (this.name === this.todo_list_name) { this.cancelEdit(restoreFocus); return; }
      if (!normalizedListName(this.name)) {
        if (restoreFocus) this.renameError = "ui.invalidListName";
        else this.cancelEdit(false);
        return;
      }
      try {
        if (!customToDoListIdsRepository.rename(this.$store, this.id, this.name)) {
          this.renameError = "ui.listChangedElsewhere";
          return;
        }
      } catch { this.renameError = "phone.saveError"; return; }
      this.cancelEdit(restoreFocus);
    },
    cancelEdit(restoreFocus = false) {
      this.editing = false;
      this.nameComposing = false;
      this.renameError = "";
      this.name = this.todo_list_name || "";
      if (restoreFocus) this.$nextTick(() => this.focusMenu());
    },
    takeRenameDraft() {
      const input = this.$refs.cTodoInput;
      if (!this.customTodoList || !this.editing || !input) return null;
      const state = { id: this.id, draft: input.value, start: input.selectionStart,
        end: input.selectionEnd, direction: input.selectionDirection, error: this.renameError };
      this.cancelEdit(false);
      return state;
    },
    removeList: function () {
      this.$store.commit("actionsCListToRmvUpdate", {
        id: this.id,
        index: this.cTodoListIndex,
        name: this.$store.getters.cTodoListIds[this.cTodoListIndex].listName,
      });
    },
    sortItems() { return this.applyBulkAction("reorder"); },
    clearList: function () {
      this.$store.commit("setListToClear", this.id);
    },
    copyListTasksToClipboard: async function () {
      if (await this.$refs.listClipboard.copy(this.toDoList, this.$refs.listMenu)) {
        let toast = new Toast(document.getElementById("copiedTaskToClipboard"));
        toast.show();
      }
    },
    newTask: function () {
      this.$nextTick(function () {
        document
          .getElementById("list" + this.id)
          .getElementsByClassName("new-todo-input")[0]
          .focus();
      });
    }
  },
  computed: {
    menuAvailability() { return listMenuAvailability(this.toDoList, this.customTodoList); },
    progress() {
      return listProgress(this.toDoList);
    },
    is_today: function () {
      return this.todayId === this.id;
    },
    todo_list_name: function () {
      return this.$store.getters.cTodoListIds.find(list => list.listId === this.id)?.listName || "";
    },
    language: function () {
      return this.$store.getters.config.language;
    },
  },
};
</script>

<style scoped lang="scss">
.weekly-to-do-header {
  text-align: center;
  margin-bottom: 23px;
  margin-top: 10px;
  display: flex;
  font-size: 0.8rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.list-heading-content { min-width: 0; flex: 1; }
.day-heading-content {
  display: grid; grid-template-rows: 26px 22px 20px; align-items: center;
  justify-items: center; min-width: 0; width: 100%; padding: 2px 0;
}
.weekly-to-do-header.day-header { min-height: 84px; align-items: flex-start; padding-block: 5px; }
.weekly-to-do-header .day-name {
  width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0;
  font-size: 17px; font-weight: 650; line-height: 26px;
}
.day-heading-content .day-date {
  display: flex; align-items: center; justify-content: center; gap: 4px;
  white-space: nowrap; max-width: 100%; min-width: 0; font-size: 11px;
}
.day-heading-content .day-progress {
  margin-inline-start: 0; line-height: 18px; font-size: 12px;
}
.today-date { text-decoration: none; color: var(--week-primary, #245b75); }
.day-header-today { box-shadow: inset 0 -2px 0 var(--week-primary, #245b75); border-radius: 10px; }
.today-label {
  font-size: 10px; line-height: 16px; padding: 0 4px; border-radius: 6px;
  font-weight: 650; color: var(--week-onPetal, #1f4356); background: var(--week-petal, #dceaf1);
}
@media print { .day-header-today { box-shadow:none; } }

.weekly-to-do-header h4 {
  margin-bottom: 4px;
  font-size: 21px;
  text-transform: capitalize;
  min-height: 25px;
}

.list-progress {
  position: relative;
  margin-inline-start: 0.25em;
  font-size: 0.72em;
  font-weight: normal;
  color: #666;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.dark-theme .list-progress {
  color: #aeb8c2;
}

.weekly-to-do-subheader {
  margin-top: 0px;
  font-size: 12px;
  color: grey;
}

.weekly-to-do-header .list-menu-button {
  display: grid; place-items: center;
  width: 30px; height: 34px; flex: 0 0 30px;
  border: 0; border-radius: 9px; background: transparent;
  visibility: visible; opacity: 1;
  color: var(--week-muted, #59656d);
}
.weekly-to-do-header .list-menu-button:focus-visible { outline: 2px solid var(--week-primary, #397691); outline-offset: 1px; }
.weekly-to-do-header .header-menu-spacer { flex: 0 0 30px; }

.weekly-to-do-header .header-menu-icons {
  color: grey;
}

.dark-theme .weekly-to-do-header .header-menu-icons {
  color: #c9d1d9;
}

.weekly-to-do-header .header-menu-icons:hover {
  color: black;
}

.dark-theme .weekly-to-do-header .header-menu-icons:hover {
  color: white;
}

.weekly-to-do-header .header-menu-icons {
  font-size: 20px;
  flex-grow: 0;
  align-self: start;
  cursor: pointer;
  visibility: visible;
  opacity: 1;
  transition: 0.4s cubic-bezier(0.2, 1, 0.1, 1);
}

.custom-list-heading { text-transform: none !important; min-width: 0; }
.custom-list-name { overflow-wrap: anywhere; }
.custom-todo-input {
  font-size: 1rem; width: 100%; min-width: 0; padding: 7px 8px;
  border-radius: 10px; border: 1px solid var(--week-line, #ddd);
  background: var(--week-raised, #fff); color: var(--week-ink, #222); user-select: text;
}
.custom-todo-input:focus-visible { outline: 2px solid var(--week-primary, #397691); outline-offset: 1px; }
.list-name-error { font-size: 12px; overflow-wrap: anywhere; margin: 4px 0 0; }

.weekly-to-do-header:hover .header-menu-icons,
.header-menu-icons.show {
  visibility: visible;
  opacity: 1;
}

.dropdown-menu {
  font-size: 0.865rem;
  min-width: unset;
  border-radius: 8px;
  box-shadow: 0 2px 10px 0 rgba(0, 0, 0, .20);
  border: none;
  color: #3c3c3c;

  .dropdown-item {
    padding: .4rem 1.9rem .4rem .65rem;
  }

  .dropdown-divider {
    margin: .3rem;
  }

  i {
    font-size: 0.99rem;
    margin-right: 11px;
    display: inline-block;
  }
}

.dropdown-menu[style*="--list-menu-zoom"] {
  max-height: calc((100dvh - 16px) / var(--list-menu-zoom));
  max-width: calc((100vw - 16px) / var(--list-menu-zoom));
  overflow: auto;
  overscroll-behavior: contain;
  margin-left: var(--list-menu-x, 0px) !important;
  margin-top: var(--list-menu-y, 0px) !important;
}

.dropdown-toggle-split {
  padding: 0px;
}

.bi-reply-all,
.bi-files {
  transform: scaleX(-1);
}
</style>
