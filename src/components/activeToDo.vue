<template>
  <div id="todo-item-active" class="todo-item task-pill" ref="currentTodo" draggable="true"
    @dragstart="startDrag($event)" @dragend="endDrag()"
    :class="{ 'dragging': todoDragging, 'task-pill--completed': activeTodo.toDo.checked }" @mouseleave="hideToDoItem">
    <div class="d-flex">
      <span class="noselect item-text desktop-task-card-text" :class="{ 'checked-todo': activeTodo.toDo.checked, 'compact-view': compactView }"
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
        <span class="desktop-task-card-content">
        <span class="task-title-ink" :title="activeTodo.toDo.text" :class="{ 'task-title-ink--done': activeTodo.toDo.checked, 'task-title-ink--sweeping': activeTodo.toDo.checked && isTaskStriking(activeTodo.toDo) }" v-html="todoText"></span>
        <task-card-meta :task="activeTodo.toDo" :show-alarm="notificationIndicator" />
        </span>
      </span>
      <button type="button" class="todo-item-menu" :aria-label="$t('pwa.taskDetails', { task: activeTodo.toDo.text })"
        @click="showToDoDetails"><i class="bi-three-dots" aria-hidden="true"></i></button>
    </div>

    <div v-if="activeTodo.toDo.subTaskList && activeTodo.toDo.subTaskList.length > 0" class="todo-item-sub-tasks" @wheel.stop>
      <ul class="sub-tasks">
        <li v-for="subTask in activeTodo.toDo.subTaskList" :key="subtaskKey(subTask)" class="sub-task">
          <div class="d-flex flex-row mt-1" :class="{ 'checked-sub-task': subTask.checked }">
            <input class="form-check-input" type="checkbox" :id="subtaskKey(subTask)" :checked="subTask.checked"
              :aria-label="$t('pwa.completeTask', { task: subTask.text })" @change="checkSubTask(subTask, $event)" />
            <label class="form-check-label" :for="subtaskKey(subTask)">
              <span v-html="linkifyText(subTask.text)"></span>
            </label>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script>
import { taskPosition, taskUndoInProgress } from "../helpers/taskUndo.js";
import { persistQuickCompletion } from "../helpers/quickTaskCompletion.js";
import { isTaskStriking } from "../helpers/taskStrike.js";
import { completionCue } from "../helpers/uiMotion.mjs";
import { toggleDesktopTask } from "../helpers/desktopTaskCompletion.js";
import { Modal } from "bootstrap";
import { canUseTaskPanel } from "../helpers/taskDetailsLayout.mjs";
import { shouldCompleteParent } from "../helpers/subtaskCompletion.mjs";
import taskCardMeta from "./taskCardMeta.vue";
import linkifyStr from 'linkify-string';

let nextHoverSubtaskKey = 0;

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
      scrollingTimeOut: null,
      subtaskKeys: new WeakMap()
    };
  },
  mounted() {
    document.addEventListener("pointermove", this.dismissOutsidePointer, true);
    window.addEventListener("resize", this.hideToDoItem);
    document.addEventListener("scroll", this.dismissOnPageScroll, true);
    document.addEventListener("wheel", this.suppressHoverDuringWheel, { capture: true, passive: true });
  },
  beforeUnmount() {
    document.removeEventListener("pointermove", this.dismissOutsidePointer, true);
    window.removeEventListener("resize", this.hideToDoItem);
    document.removeEventListener("scroll", this.dismissOnPageScroll, true);
    document.removeEventListener("wheel", this.suppressHoverDuringWheel, true);
    clearTimeout(this.scrollingTimeOut);
  },
  methods: {
    isTaskStriking,
    subtaskKey(task) {
      if (!this.subtaskKeys.has(task)) this.subtaskKeys.set(task, "hover-subtask-" + ++nextHoverSubtaskKey);
      return this.subtaskKeys.get(task);
    },
    focusAfterSubtask(origin, target) {
      this.$nextTick(() => {
        // Keep keyboard focus on the next meaningful item after reordering.
        // A later pointer or keyboard action takes precedence.
        if (document.activeElement !== origin && document.activeElement !== document.body) return;
        if (target?.isConnected && target.getClientRects().length) target.focus();
      });
    },
    // A hover overlay is positioned independently of the inline card.
    // If it moves underneath a stationary pointer or appears just after
    // entry, the browser may never deliver a mouseleave event to it.
    dismissOutsidePointer(event) {
      const overlay = this.$refs.currentTodo;
      if (overlay?.style.display !== "block" || this.todoDragging) return;
      const rect = overlay.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) this.hideToDoItem();
    },
    dismissOnPageScroll(event) {
      const overlay = this.$refs.currentTodo;
      if (overlay?.style.display === "block" && !overlay.contains(event.target)) this.hideToDoItem();
    },
    activateTask(event) {
      if (event.target.closest("a")) return;
      if (canUseTaskPanel(this.$store.getters.config.fullscreenToDoModal)) this.showToDoDetails();
      else this.checkTodoClickhandler(event);
    },
    showToDoDetails: function () {
      const index = this.liveTaskIndex;
      if (index < 0) { this.hideToDoItem(); return; }
      this.$store.commit("actionsSelectedTodoIdUpdate", {
        toDo: this.activeTodo.toDo,
        index,
      });

      const modal = Modal.getOrCreateInstance(document.getElementById("toDoModal"), { keyboard: false });
      modal.show(this.activeTodo.container?.querySelector(".inline-task-details") || document.activeElement);
    },
    checkTodoClickhandler(event) {
      if (event.target.closest("a")) return;
      if (this.liveTaskIndex < 0) { this.hideToDoItem(); return; }
      const { toDoListId: id, toDo } = this.activeTodo;
      const origin = event.currentTarget?.querySelector(".cicle-icon") || event.currentTarget;
      if (toggleDesktopTask(this, id, toDo, origin, event, this.hideToDoItem)) this.hideToDoItem();
    },
    startDrag: function (event) {
      const index = this.liveTaskIndex;
      if (index < 0 || !this.activeTodo.container?.isConnected) {
        event.preventDefault(); this.hideToDoItem(); return;
      }
      const item = this.activeTodo.toDo;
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
    checkSubTask(subTask, event) {
      const origin = event.currentTarget;
      const { toDoListId: id, toDo } = this.activeTodo;
      const tasks = this.$store.getters.todoLists[id];
      const todoList = toDo.subTaskList;
      const index = todoList?.indexOf(subTask) ?? -1;
      if (this.liveTaskIndex < 0 || index < 0 || taskUndoInProgress.value) {
        origin.checked = !!subTask.checked;
        this.hideToDoItem();
        return;
      }
      const before = taskPosition(tasks,this.liveTaskIndex);
      const sourceSignature = JSON.stringify(tasks);
      const childrenBefore = [...todoList];
      const restoreChildren = () => {
        const saved = before.before.subTaskList;
        childrenBefore.forEach((child,i) => { child.checked = saved[i].checked; });
        todoList.splice(0,todoList.length,...childrenBefore);
      };
      const keyboard = document.activeElement === origin && origin.matches(":focus-visible");
      subTask.checked = origin.checked;
      let next = subTask;
      if (subTask.checked) {
        completionCue(origin, false, toDo);
        if (this.moveSubtaskToBotttom) {
          next = todoList.slice(index + 1).find(task => !task.checked) ||
            todoList.slice(0, index).reverse().find(task => !task.checked) || subTask;
          todoList.push(todoList.splice(index, 1)[0]);
        }
      }
      const childChange = { index, checked: !!subTask.checked, moveToBottom: this.moveSubtaskToBotttom };
      if (shouldCompleteParent(toDo, subTask) &&
          toggleDesktopTask(this, id, toDo, this.$refs.currentTodo?.querySelector(".cicle-icon"), null, this.hideToDoItem,
            {before,sourceSignature,childChange,restoreChildren})) {
        this.hideToDoItem();
        if (keyboard) this.focusAfterSubtask(origin, this.activeTodo.container?.querySelector(".inline-task-check"));
        return;
      }
      persistQuickCompletion(this,id,before,sourceSignature,this.$store.getters.config,undefined,childChange,restoreChildren);
      if (keyboard) {
        const key = this.subtaskKey(next);
        this.$nextTick(() => this.focusAfterSubtask(origin, document.getElementById(key)));
      }
    },
    linkifyText: function (text) {
      return linkifyStr(text, this.options);
    },
    hideToDoItem: function () {
      if (this.$refs.currentTodo) this.$refs.currentTodo.style.display = `none`;
    },
    suppressHoverDuringWheel(event) {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest(".to-do-list-container, #todo-item-active") ||
          target.closest("#todo-item-active .todo-item-sub-tasks")) return;
      const overlay = this.$refs.currentTodo;
      if (!overlay || this.todoDragging) return;
      // Suppress only the floating preview while scrolling. The original task
      // controls remain clickable and keyboard accessible, even if the pointer
      // never moves again after a wheel gesture.
      this.hideToDoItem();
      overlay.classList.add("scrolling");
      clearTimeout(this.scrollingTimeOut);
      this.scrollingTimeOut = setTimeout(() => {
        this.scrollingTimeOut = null;
        overlay.classList.remove("scrolling");
      }, 220);
    }
  },
  watch: {
    liveTaskIndex() { this.hideToDoItem(); },
  },
  computed: {
    liveTaskIndex() {
      const { toDoListId, toDo } = this.activeTodo;
      return this.$store.getters.todoLists[toDoListId]?.indexOf(toDo) ?? -1;
    },
    todoText: function () {
      return linkifyStr(this.activeTodo.toDo.text, this.options);
    },
    compactView() { return this.$store.getters.config.compactView; },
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

  .task-completion-target, .todo-item-menu { flex: none; }
}

.todo-item.scrolling {
  display: none !important;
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
  color: var(--week-muted, #526075);
  text-decoration: line-through;

  .dark-theme & {
    color: var(--week-muted, #a7b6c8);
  }

  input {
    opacity: 0.5;
  }
}

.todo-item-menu {
  flex: none; align-self: center; min-width: 26px; min-height: 24px;
  margin-inline-end: 4px; padding: 0; border: 0; border-radius: 8px;
  background: transparent; color: var(--week-muted, currentColor); cursor: pointer;
}
.todo-item-menu:hover { background: var(--week-petal, rgba(128,128,128,.16)); }
.todo-item-menu:focus-visible { outline: 2px solid var(--week-primary, #377295); outline-offset: -2px; }
.todo-item-sub-tasks {
  max-height: var(--active-subtask-space, none);
  overflow-y: auto;
  overscroll-behavior: contain;
}
#todo-item-active > .d-flex { box-sizing: border-box; min-height: var(--active-anchor-height, 0px); }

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
