<template>
  <div class="item-drop-zone" @dragenter.self="onDragenter" @dragleave.self="onDragleave" @drop="onDragleave"
    :class="[{ 'drag-hover': todoDragHover }]">
    <div class="todo-item-container task-pill" :class="{ 'compact-view': compactView, 'task-pill--completed': toDo.checked }" ref="itemContainer">
      <div v-if="!editing" class="inline-todo-item d-flex flex-column" @mouseenter="showToDoItem" tabindex="0" :aria-label="$t('pwa.taskDetails', { task: toDo.text })"
        @keydown.enter.self.prevent="openDetailsFromKeyboard">
        <div class="d-flex">
          <span class="noselect item-text" :class="{ 'checked-todo': toDo.checked, 'compact-view': compactView }"
            style="flex-grow: 1">
            <button type="button" class="inline-task-check" :aria-label="$t('pwa.completeTask', { task: toDo.text })"
              :aria-pressed="!!toDo.checked" @click.stop="completeInline">
            <span v-if="toDo.color && toDo.color !== 'none'" class="cicle-icon" :style="'color: ' + toDo.color" :class="{
              'bi-check-circle-fill': toDo.checked,
              'bi-circle-fill': !toDo.checked,
            }"></span>
            <span v-else class="cicle-icon"
              :class="{ 'bi-check-circle': toDo.checked, 'bi-circle': !toDo.checked, }"></span>
            </button>
            <span class="task-card-content">
              <span class="task-title-ink" :class="{ 'task-title-ink--done': toDo.checked, 'task-title-ink--sweeping': toDo.checked && isTaskStriking(toDo) }" v-html="todoText"></span>
              <task-card-meta :task="toDo" :show-alarm="notificationIndicator" />
            </span>
          </span>
          <button type="button" class="inline-task-details" :aria-label="$t('pwa.taskDetails', { task: toDo.text })"
            @click.stop="openDetailsFromKeyboard"><i class="bi-three-dots" aria-hidden="true"></i></button>
        </div>
      </div>
      <input v-show="editing" class="edit todo-input" type="text" v-model="text" ref="toDoEditInput" @blur="doneEdit()"
        @keyup.enter="doneEdit()" @keyup.esc="cancelEdit()" />
    </div>
  </div>
</template>

<script>
import { Modal } from "bootstrap";
import toDoListRepository from "../repositories/toDoListRepository";
import { toggleDesktopTask } from "../helpers/desktopTaskCompletion.js";
import { isTaskStriking } from "../helpers/taskStrike.js";
import taskCardMeta from "./taskCardMeta.vue";
import linkifyStr from 'linkify-string';

export default {
  components: { taskCardMeta },
  props: {
    toDo: { required: true, type: Object },
    index: { required: true, type: Number },
    toDoListId: { required: true, type: String },
  },
  data() {
    return {
      editing: false,
      text: this.toDo.text,
      todoDragHover: false,
      options: { target: '_blank', defaultProtocol: 'https' }
    };
  },
  methods: {
    isTaskStriking,
    completeInline(event) {
      const origin = event.currentTarget.querySelector(".cicle-icon") || event.currentTarget;
      toggleDesktopTask(this, this.toDoListId, this.toDo, origin, event, () => {
        const overlay = document.getElementById("todo-item-active");
        if (overlay) overlay.style.display = "none";
      });
    },
    openDetailsFromKeyboard(event) {
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: this.toDo, index: this.index });
      Modal.getOrCreateInstance(document.getElementById("toDoModal"), { keyboard: false }).show(event?.currentTarget);
    },
    editToDo: function () {
      this.text = this.toDo.text;
      this.editing = true;
      this.$nextTick(function () {
        this.$refs.toDoEditInput.focus();
        this.$refs.toDoEditInput.select();
      });
      document.getElementById("todo-item-active").style.display = 'none';
    },
    doneEdit: function () {
      this.editing = false;
      this.$store.commit("updateTodo", {
        toDoListId: this.toDoListId,
        index: this.index,
        text: this.text,
      });
      toDoListRepository.update(this.toDoListId, this.$store.getters.todoLists[this.toDoListId]);
    },
    cancelEdit: function () {
      this.text = this.toDo.text;
      this.editing = false;
    },
    onDragenter: function () {
      this.todoDragHover = true;
    },
    onDragleave: function () {
      this.todoDragHover = false;
    },
    showToDoItem: function (event) {
      // Hovering the stable inline three-dot button must not swap its target.
      const controls = this.$refs.itemContainer?.querySelectorAll(".inline-task-details,.inline-task-check");
      if (event && [...(controls || [])].some(control => {
        const rect = control.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom;
      })) return;
      var activeTodo = {
        toDo: this.toDo,
        index: this.index,
        toDoListId: this.toDoListId,
        edit: this.editToDo,
        container: this.$refs.itemContainer
      };
      this.$store.commit('setActiveTodo', activeTodo);

      const activeTodoItem = document.getElementById("todo-item-active");
      this.$nextTick(function () {
        const anchor = this.$refs.itemContainer;
        if (!anchor?.isConnected || this.$store.getters.activeTodo.container !== anchor || !activeTodoItem) return;
        const bounding = anchor.getBoundingClientRect();
        activeTodoItem.style.width = `${bounding.width}px`;
        activeTodoItem.style.top = `${bounding.y}px`;
        activeTodoItem.style.left = `${bounding.x}px`;
        // Keep the overlay's first row anchored: a preview with subtasks
        // scrolls its extra content rather than shifting every hit target.
        activeTodoItem.style.setProperty("--active-anchor-height", `${bounding.height}px`);
        activeTodoItem.style.setProperty("--active-subtask-space", `${Math.max(0, window.innerHeight - bounding.bottom - 10)}px`);
        activeTodoItem.style.display = `block`;
      });
    },
  },
  computed: {
    todoText: function () {
      return linkifyStr(this.toDo.text, this.options);
    },
    compactView: function () {
      return this.$store.getters.config.compactView;
    },
    notificationIndicator: function () {
      return this.$store.getters.config.notificationIndicator;
    }
  }
};
</script>

<style scoped lang="scss">
.todo-item-container {
  border-bottom: 1px solid #eaecef;
  min-height: 26px;
  z-index: 1;

  .dark-theme & {
    border-bottom: 1px solid #30363d;
  }
}

.dragging-item .item-drop-zone * {
  pointer-events: none;
}

.todo-input {
  line-height: 1.3rem;
  width: 100%;
  border: none;
  font-size: 0.865rem;

  &:focus {
    outline: none;
  }
}

.item-text {
  width: 1rem;
  min-height: 1.2rem;
  line-height: 1.3rem;
  font-size: 0.865rem;
  margin: 2px 0px 2px 0px;
  padding: 0 3px 0 7px;
}

.item-text:not(.compact-view) { overflow-wrap: anywhere; }
.item-text.compact-view {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  height: 1.2rem;
}

.item-time {
  height: 1.2rem;
  line-height: 1.3rem;
  font-size: 0.865rem;
  margin: 2px 0px 2px 0px;
  padding: 0 2px 0 0px;
  opacity: 0.6;
}

.item-time.checked-todo {
  opacity: unset;
}

.time-details {
  opacity: 0.6;
  display: inline;
  margin-left: 5px;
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

.todo-item-container.compact-view {
  min-height: 26px;
}
.inline-todo-item .item-text { display: flex; align-items: center; min-width: 0; height: auto; }
.task-card-content { display: flex; flex: 1 1 0; flex-wrap: wrap; align-items: baseline; gap: 3px 7px; min-width: 0; }
.inline-todo-item .task-title-ink { flex: 1 1 5em; min-width: 0; }
.inline-todo-item .compact-view .task-card-content { flex-wrap: nowrap; }
.inline-todo-item .compact-view .task-title-ink { white-space: nowrap; }
.inline-todo-item .compact-view .task-card-meta { flex: 0 1 auto; }
.inline-task-details { flex: none; align-self: center; min-width: 26px; min-height: 24px; margin-inline-end: 4px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--week-muted, currentColor); }
.inline-task-details:hover { background: var(--week-petal, rgba(128,128,128,.16)); }
.inline-task-details:focus-visible { outline: 2px solid var(--week-primary, #377295); outline-offset: -2px; }
.inline-todo-item .item-text.compact-view .task-title-ink { overflow: hidden; text-overflow: ellipsis; }
.inline-task-check {
  display: inline-grid; place-items: center; vertical-align: middle; min-width: 36px;
  min-height: max(22px, calc(var(--task-row-height, 34px) - 2 * var(--task-row-pad, 3px) - 4px));
  padding: 0; border: 0; border-radius: 8px; background: transparent; color: inherit; cursor: pointer;
}
.inline-task-check .cicle-icon { margin: 0; }
.inline-task-check:hover { background: var(--week-petal, rgba(128,128,128,.16)); }
.inline-task-check:focus-visible { outline: 2px solid var(--week-primary, #377295); outline-offset: -2px; }
</style>
