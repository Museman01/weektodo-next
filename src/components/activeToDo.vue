<template>
  <div id="todo-item-active" class="todo-item task-pill" ref="currentTodo" draggable="true"
    @dragstart="startDrag($event, activeTodo.toDo, activeTodo.index)" @dragend="endDrag()" @wheel="movingWheel"
    :class="{ 'dragging': todoDragging, 'task-pill--completed': activeTodo.toDo.checked }" @mouseleave="hideToDoItem">
    <div class="d-flex">
      <span class="noselect item-text" :class="{ 'checked-todo': activeTodo.toDo.checked }"
        @click="activateTask" @click.middle="showToDoDetails">
        <button type="button" class="task-completion-target" :aria-label="$t('pwa.completeTask', { task: activeTodo.toDo.text })"
          :aria-pressed="!!activeTodo.toDo.checked" @click.stop="checkTodoClickhandler">
        <span v-if="activeTodo.toDo.color && activeTodo.toDo.color !== 'none'" class="cicle-icon" :style="'color: ' + activeTodo.toDo.color" :class="{
          'bi-check-circle-fill': activeTodo.toDo.checked,
          'bi-circle-fill': !activeTodo.toDo.checked,
        }"></span>
        <span v-else class="cicle-icon"
          :class="{ 'bi-check-circle': activeTodo.toDo.checked, 'bi-circle': !activeTodo.toDo.checked, }"></span>
        </button>
        <span class="task-title-ink" :title="activeTodo.toDo.text" :class="{ 'task-title-ink--done': activeTodo.toDo.checked, 'task-title-ink--sweeping': activeTodo.toDo.checked && isTaskStriking(activeTodo.toDo) }" v-html="todoText"></span>
        <task-card-meta class="active-card-meta" :task="activeTodo.toDo" :show-alarm="notificationIndicator" />
      </span>
      <button type="button" class="todo-item-menu" :aria-label="$t('pwa.taskDetails', { task: activeTodo.toDo.text })"
        @click="showToDoDetails"><i class="bi-three-dots" aria-hidden="true"></i></button>
      <button type="button" class="todo-item-remove" :aria-label="$t('taskCard.delete', { task: activeTodo.toDo.text })"
        @click="removeTodo"><i class="bi-x" aria-hidden="true"></i></button>
    </div>

    <div v-if="activeTodo.toDo.subTaskList && activeTodo.toDo.subTaskList.length > 0" class="todo-item-sub-tasks">
      <ul class="sub-tasks">
        <li v-for="(subTask, index) in activeTodo.toDo.subTaskList" :key="index" class="sub-task">
          <div class="d-flex flex-row mt-1" :class="{ 'checked-sub-task': subTask.checked }">
            <input class="form-check-input" type="checkbox" v-model="subTask.checked"
              @change="checkSubTask(subTask, index, $event)" />
            <label class="form-check-label" @click="checkSubTask(subTask, index, $event)">
              <span v-html="linkifyText(subTask.text)"></span>
            </label>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script>
import toDoListRepository from "../repositories/toDoListRepository";
import { isTaskStriking } from "../helpers/taskStrike.js";
import { completionCue } from "../helpers/uiMotion.mjs";
import { toggleDesktopTask } from "../helpers/desktopTaskCompletion.js";
import { Modal } from "bootstrap";
import { canUseTaskPanel } from "../helpers/taskDetailsLayout.mjs";
import { shouldCompleteParent } from "../helpers/subtaskCompletion.mjs";
import { offerTaskUndo, taskPosition } from "../helpers/taskUndo.js";
import taskCardMeta from "./taskCardMeta.vue";
import notifications from "../helpers/notifications";
import linkifyStr from 'linkify-string';

export default {
  components: { taskCardMeta },
  props: {
    activeTodo: { required: true, type: Object }
  },
  data() {
    return {
      editing: false,
      todoDragHover: false,
      todoDragging: false,
      options: { target: '_blank', defaultProtocol: 'https' },
      scrollingTimeOut: null
    };
  },
  methods: {
    isTaskStriking,
    removeTodo: function () {
      const { toDoListId, index, toDo } = this.activeTodo;
      const tasks = this.$store.getters.todoLists[toDoListId];
      const before = taskPosition(tasks, index);
      if (!before || before.task !== toDo) return;
      this.$store.commit("removeTodo", { toDoListId, index });
      notifications.refreshDayNotifications(this, toDoListId);
      toDoListRepository.update(toDoListId, tasks);
      offerTaskUndo(this, "deleted", before, toDoListId);
      this.hideToDoItem();
    },
    activateTask(event) {
      if (event.target.closest("a")) return;
      if (canUseTaskPanel(this.$store.getters.config.fullscreenToDoModal)) this.showToDoDetails();
      else this.checkTodoClickhandler(event);
    },
    showToDoDetails: function () {
      this.$store.commit("actionsSelectedTodoIdUpdate", {
        toDo: this.activeTodo.toDo,
        index: this.activeTodo.index,
      });

      const modal = Modal.getOrCreateInstance(document.getElementById("toDoModal"), { keyboard: false });
      modal.show(this.activeTodo.container?.querySelector(".inline-task-details") || document.activeElement);
    },
    checkTodoClickhandler(event) {
      if (event.target.closest("a")) return;
      const { toDoListId: id, toDo } = this.activeTodo;
      const origin = event.currentTarget?.querySelector(".cicle-icon") || event.currentTarget;
      toggleDesktopTask(this, id, toDo, origin, event, this.hideToDoItem);
    },
    startDrag: function (event, item, index) {
      event.dataTransfer.dropEffect = "move";
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("item", JSON.stringify(item));
      event.dataTransfer.setData("index", index);
      event.dataTransfer.setDragImage(this.activeTodo.container, 0, 0);
      setTimeout(() => {
        this.$refs.currentTodo.style.display = `none`;
        this.todoDragging = true;
      }, 40);
      document.getElementById("app-container").classList.add("dragging-item");
    },
    endDrag: function () {
      this.todoDragging = false;
      document.getElementById("app-container").classList.remove("dragging-item");
    },
    onDragenter: function () {
      this.todoDragHover = true;
    },
    onDragleave: function () {
      this.todoDragHover = false;
    },
    checkSubTask: function (subTask, index, e) {
      if (e.target.closest("a")) return;
      if (e.type === "click") subTask.checked = !subTask.checked;
      const { toDoListId: id, toDo } = this.activeTodo;
      const todoList = toDo.subTaskList;
      if (subTask.checked) {
        completionCue(e.currentTarget?.closest(".d-flex")?.querySelector("input") || e.currentTarget);
        if (this.moveSubtaskToBotttom) todoList.push(todoList.splice(index, 1)[0]);
      }
      if (shouldCompleteParent(toDo, subTask) &&
          toggleDesktopTask(this, id, toDo, this.$refs.currentTodo?.querySelector(".cicle-icon"), null, this.hideToDoItem)) return;
      toDoListRepository.update(id, this.$store.getters.todoLists[id]);
    },
    linkifyText: function (text) {
      return linkifyStr(text, this.options);
    },
    hideToDoItem: function () {
      this.$refs.currentTodo.style.display = `none`;
    },
    movingWheel() {
      this.$refs.currentTodo.style.display = `none`;
      this.$refs.currentTodo.classList.add("scrolling");
      document.getElementById("app-container").classList.add("scrolling");
      if (this.scrollingTimeOut != null) return;

      this.scrollingTimeOut = setTimeout(() => {
        this.scrollingTimeOut = null;
        document.onmousemove = function () {
          document.onmousemove = null;
          document.getElementById("todo-item-active").classList.remove("scrolling");
          document.getElementById("app-container").classList.remove("scrolling");
        }
      }, 400);
    }
  },
  computed: {
    todoText: function () {
      return linkifyStr(this.activeTodo.toDo.text, this.options);
    },
    notificationIndicator: function () {
      return this.$store.getters.config.notificationIndicator;
    },
    moveSubtaskToBotttom: function () {
      return this.$store.getters.config.moveCompletedSubTaskToBottom;
    },
  }
};
</script>

<style scoped lang="scss">
.todo-item {
  background-color: #ffffff;
  color: #1e1e1e;
  border-radius: 7px;
  position: relative;
  box-shadow: 0px 2px 13px 0px rgba(0, 0, 0, 0.15);
  z-index: 6;
  position: absolute;
  display: none;

  &:hover {
    display: block;
  }

  * {
    pointer-events: all;
  }

  .dark-theme & {
    box-shadow: 0 0px 0 1px #4c4c4c;
    background-color: #21262d;
    color: #f7f7f7;
    box-shadow: 0px 2px 5px 0px rgba(0, 0, 0, 0.1);
  }

  .item-text {
    display: flex;
    flex: 1 1 0;
    min-width: 0;
    align-items: center;
    height: auto;
    z-index: 1;
  }

  .task-title-ink {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .task-completion-target, .todo-item-menu, .todo-item-remove { flex: none; }
  .active-card-meta { flex: 0 1 auto; margin-inline-start: 5px; }
}

.todo-item.scrolling {
  display: none !important;
}

.item-text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  width: 1rem;
  height: 1.2rem;
  line-height: 1.3rem;
  font-size: 0.865rem;
  margin: 2px 0px 2px 0px;
  padding: 0 3px 0 7px;
}

.item-time {
  height: 1.2rem;
  line-height: 1.3rem;
  font-size: 0.865rem;
  margin: 2px 0px 2px 0px;
  padding: 0 7px 0 0px;
  opacity: 0.6;
}

.item-time.checked-todo {
  opacity: unset;
}

.time-details {
  opacity: 0.6;
  flex: none;
  white-space: nowrap;
  margin-inline-start: 5px;
}

.todo-item.checked-todo .time-details {
  opacity: unset;
}

.checked-todo {
  color: var(--week-muted, #526075);

  .dark-theme & {
    color: var(--week-muted, #a7b6c8);
  }
}

.checked-sub-task {
  color: #c4c4c4;
  text-decoration: line-through;

  .dark-theme & {
    color: #3a3a40;
  }

  input {
    opacity: 0.5;
  }
}

.todo-item-menu, .todo-item-remove { background: none; border: 0; padding: 0; align-self: center; min-width: 26px; min-height: 24px; border-radius: 8px; }
.todo-item-menu:focus-visible, .todo-item-remove:focus-visible { outline: 2px solid var(--week-primary, #377295); outline-offset: -2px; }
.todo-item-remove {
  font-size: 1.3rem;
  cursor: pointer;
  margin-top: 1px;
  margin-left: 5px;
  margin-right: 5px;
  color: grey;
  height: 1.3rem;
  flex-grow: 0;
}

.todo-item-menu {
  font-size: 1rem;
  cursor: pointer;
  margin-top: 3px;
  margin-left: 5px;
  margin-right: 0px;
  color: grey;
  height: 1.1rem;
  flex-grow: 0;
}

.todo-item-remove:hover,
.todo-item-menu:hover {
  color: black;
}

.dark-theme .todo-item-remove,
.dark-theme .todo-item-menu {
  color: #c9d1d9;
}

.dark-theme .todo-item-remove:hover,
.dark-theme .todo-item-menu:hover {
  color: white;
}

.drag-hover {
  color: rgba(157, 157, 157, 0.43);
  box-shadow: rgb(244, 243, 243) 0px 0px 4px 1px inset;
  background-color: rgb(250, 249, 249);
}

.dark-theme .drag-hover {
  color: rgb(69, 69, 69);
  box-shadow: #0b0d12 0px 0px 4px 1px inset;
  background-color: #0c0d14;
}

.dragging.todo-item {
  display: none;
}

.sub-tasks {
  list-style: none;
  padding: 0px;
  font-size: 0.865rem;

  li {
    margin: 0px 10px 0px 10px;
  }

  li:last-child {
    margin: 0px 10px 10px 10px;
  }

  input {
    min-width: 14px;
    width: 14px;
    min-height: 14px;
    height: 14px;
    margin-right: 8px;
  }

  label {
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
}

.cicle-icon {
  font-size: 10px;
  margin-right: 5px;
}

.bi-check-circle-fill,
.bi-check-circle {
  opacity: 0.7;
}
</style>

<style scoped>
.task-completion-target {
  display: inline-grid;
  place-items: center;
  padding: 0;
  min-width: 36px;
  min-height: max(22px, calc(var(--task-row-height, 34px) - 2 * var(--task-row-pad, 3px) - 4px));
  border-radius: 8px;
  cursor: pointer;
  border: none;
  background: none;
  color: inherit;
}
.task-completion-target:hover { background: var(--week-petal, rgba(128,128,128,.16)); }
.task-completion-target .cicle-icon { margin: 0; }
.task-completion-target:focus-visible { outline: 2px solid var(--week-primary, #377295); }
</style>
