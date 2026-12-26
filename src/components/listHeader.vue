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
        <h4 v-show="!editing" @dblclick="editToDoListName">
          {{ todo_list_name }}
          <span class="list-progress">
            <span aria-hidden="true">({{ progress.completed }}/{{ progress.total }})</span>
            <span class="visually-hidden">{{ $t("ui.listProgress", progress) }}</span>
          </span>
        </h4>
        <input class="custom-todo-input" v-show="editing" type="text" v-model="name" ref="cTodoInput" @blur="doneEdit()"
          @keyup.enter="doneEdit()" @keyup.esc="cancelEdit()" />
      </div>
    </div>
    <button v-show="!editing" :id="'list-menu-' + id" ref="listMenu" type="button" class="header-menu-icons list-menu-button"
      :aria-label="$t('ui.listActions', { list: customTodoList ? todo_list_name : moments(id).locale(language).format('LL') })"
      data-bs-toggle="dropdown" aria-expanded="false">
      <i class="bi-three-dots-vertical" aria-hidden="true"></i>
    </button>
    <ul class="dropdown-menu" :aria-labelledby="'list-menu-' + id">
      <li>
        <button class="dropdown-item" type="button" @click="newTask">
          <i class="bi-plus-lg"></i> <span>{{ $t('ui.newTask') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.completeAll">
        <button class="dropdown-item" type="button" @click="check_all_items">
          <i class="bi-check2-all"></i> <span>{{ $t('ui.completeAll') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.reorder">
        <button class="dropdown-item" type="button" @click="sortItems">
          <i class="bi-sort-down"></i> <span>{{ $t('ui.reorder') }}</span>
        </button>
      </li>
      <li v-if="batchAvailable">
        <button class="dropdown-item" type="button" @click="$emit('begin-batch')">
          <i class="bi-calendar-event" aria-hidden="true"></i> <span>{{ $t('batch.select') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.postpone">
        <button class="dropdown-item" type="button" @click="moveUndoneItems" :disabled="postponing">
          <i class="bi-reply-all"></i> <span>{{ $t('ui.postpone') }}</span>
        </button>
      </li>
      <li v-if="menuAvailability.copy">
        <button class="dropdown-item" type="button" @click="copyListTasksToClipboard">
          <i class="bi-clipboard"></i> <span>{{ $t('ui.copyTasks') }}</span>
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
    <span v-if="postponeError" class="small" role="alert">{{ $t("phone.saveError") }}</span>
  </div>
</template>

<script>
import { listMenuAvailability } from "../helpers/taskCardPresentation.mjs";
import { listProgress } from "../helpers/listProgress.mjs";
import moment from "moment";
import toDoListRepository from "../repositories/toDoListRepository";
import customToDoListIdsRepository from "../repositories/customToDoListIdsRepository";
import notifications from "../helpers/notifications";
import tasksHelper from "../helpers/tasksHelper";
import { Dropdown, Toast } from 'bootstrap';

export default {
  components: {},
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
      name: "",
    };
  },
  mounted() {
    this.menuDropdown = Dropdown.getOrCreateInstance(this.$refs.listMenu, {
      popperConfig: (defaults) => ({ ...defaults, strategy: "fixed" }),
    });
    if (this.customTodoList) {
      if (this.$store.getters.actions.cListCreated) {
        this.$store.commit("actionsCListCreatedUpdate", false);
        this.editing = true;
        this.$nextTick(function () {
          this.$refs.cTodoInput.focus();
          this.$refs.cTodoInput.select();
        });
      }
    }
  },
  beforeUnmount() { this.menuDropdown?.dispose(); },
  methods: {
    focusMenu() { this.$refs.listMenu?.focus(); },
    check_all_items: function () {
      this.$store.commit("checkAllItems", this.id);
      this.updateTodoList(this.id, this.$store.getters.todoLists[this.id]);
    },
    async moveUndoneItems() {
      if (this.postponing) return;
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
    updateTodoList: function (todoListId, TodoList) {
      notifications.refreshDayNotifications(this, todoListId);
      toDoListRepository.update(todoListId, TodoList);
    },
    editToDoListName: function () {
      this.name = this.$store.getters.cTodoListIds[this.cTodoListIndex].listName;
      this.editing = true;
      this.$nextTick(function () {
        this.$refs.cTodoInput.focus();
        this.$refs.cTodoInput.select();
      });
    },
    doneEdit: function () {
      this.editing = false;
      this.$store.commit("updateCustomTodoList", {
        index: this.cTodoListIndex, name: this.name,
      });
      customToDoListIdsRepository.update(this.$store.getters.cTodoListIds);
    },
    cancelEdit: function () {
      this.name = this.$store.getters.cTodoListIds[this.cTodoListIndex].listName || "";
      this.editing = false;
    },
    removeList: function () {
      this.$store.commit("actionsCListToRmvUpdate", {
        id: this.id,
        index: this.cTodoListIndex,
        name: this.$store.getters.cTodoListIds[this.cTodoListIndex].listName,
      });
    },
    sortItems: function () {
      toDoListRepository.update(this.id, tasksHelper.reorderTasksList(this.toDoList));
    },
    clearList: function () {
      this.$store.commit("setListToClear", this.id);
    },
    copyListTasksToClipboard: async function () {
      await navigator.clipboard.writeText(this.todoListToString());
      let toast = new Toast(document.getElementById("copiedTaskToClipboard"));
      toast.show();
    },
    todoListToString: function () {
      return this.toDoList.map((x) => {
        let task = `- ${x.text}`;
        if (x.time) task += ` [${x.time}]`;
        return task;
      }).join('\n')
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
      return this.$store.getters.cTodoListIds[this.cTodoListIndex].listName;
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

.custom-todo-input {
  font-size: 1.25rem;
  width: 100%;
}

.custom-todo-input:focus {
  outline: black auto 1px;
}

.dark-theme .custom-todo-input:focus {
  color: white;
  outline: #13171d auto 1px;
}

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

.dropdown-toggle-split {
  padding: 0px;
}

.bi-reply-all,
.bi-files {
  transform: scaleX(-1);
}
</style>