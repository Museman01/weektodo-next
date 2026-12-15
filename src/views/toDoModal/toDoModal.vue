<template>
  <div class="modal fade" :class="{ 'fullscreen': fullscreenToDoModal }" @keydown.esc="pressEsc" id="toDoModal"
    ref="taskDialog" tabindex="-1" aria-labelledby="task-title-label" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header task-details-header">
          <div class="todo-list-selector">
            <div class="d-flex align-items-center">
              <planner-calendar v-if="showingCalendar" id="task-date-popup" v-model="pickedDate"
                :week-starts-on="weekStartOnMonday" />
              <div v-show="!showingCalendar" class="align-items-center date-picker-btn">
                <div class="align-items-center date-picker-btn py-2" id="customListDropDown" data-bs-toggle="dropdown">
                  <i class="bi-view-list mx-2"></i>
                  <div id="todo-list-select">{{ pickedCListName }}</div>
                </div>
                <ul class="dropdown-menu" aria-labelledby="customListDropDown">
                  <li v-for="option in cListOptions" :key="option.listId" :value="option.listId">
                    <button class="dropdown-item" type="button" @click="pickedCList = option.listId">
                      <i class="bi-check2" :style="{
                        visibility: option.listId == pickedCList ? 'visible' : 'hidden',
                      }"></i>
                      <span>{{ option.listName }}</span>
                    </button>
                  </li>
                </ul>
              </div>
              <div v-if="showCL && showCal" class="d-flex align-items-center">
                <div class="selector-divider"></div>
                <i id="btnGroupDrop1" class="bi-chevron-down p-2" type="button" data-bs-toggle="dropdown"></i>
                <ul class="dropdown-menu" aria-labelledby="btnGroupDrop1">
                  <li>
                    <button class="dropdown-item" type="button" @click="showingCalendar = true">
                      <i class="bi-calendar-check"></i>
                      <span>{{ $t("settings.calendar") }}</span>
                    </button>
                  </li>
                  <li>
                    <button class="dropdown-item" type="button" @click="showingCalendar = false">
                      <i class="bi-view-list"></i>
                      <span>{{ $t("settings.customLists") }}</span>
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>
          <div class="task-header-actions">
            <repeating-event v-if="showingCalendar" :repeatingEvent="todo.repeatingEvent" :todo="todo"
              @repeatingEventSelected="changeRepeatingEvent"></repeating-event>
            <color-picker :color="todo.color" @color-selected="changeColor"></color-picker>
            <button id="btnTaskOptionMenu" class="task-menu-trigger task-editor-action" type="button"
              data-bs-toggle="dropdown" :aria-label="$t('todoDetails.actions')">
              <i class="bi-three-dots-vertical" aria-hidden="true"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end" aria-labelledby="btnTaskOptionMenu">
              <li>
                <button class="dropdown-item" type="button" @click="copyTodo">
                  <i class="bi-clipboard"></i>
                  <span>{{ $t("donate.copy") }}</span>
                </button>
              </li>
              <li>
                <button class="dropdown-item" type="button" @click="duplicateTodo" data-bs-dismiss="modal">
                  <i class="bi-back"></i>
                  <span>{{ $t("todoDetails.duplicate") }}</span>
                </button>
              </li>
              <li>
                <hr class="dropdown-divider" />
              </li>
              <li>
                <button class="dropdown-item" type="button" @click="removeTodo" data-bs-dismiss="modal">
                  <i class="bi-trash"></i> <span>{{ $t("ui.remove") }}</span>
                </button>
              </li>
              <li v-if="todo.repeatingEvent">
                <button class="dropdown-item" type="button" @click="removeAll" data-bs-dismiss="modal">
                  <i class="bi-trash"></i> <span>{{ $t("ui.removeAll") }}</span>
                </button>
              </li>
            </ul>
          </div>
          <button type="button" class="close-modal task-details-close" ref="closeModal" data-bs-dismiss="modal"
            :aria-label="$t('todoDetails.close')">
            <i class="bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>
        <div class="modal-body">
          <div class="task-edit-row">
            <div class="task-completion">
              <label for="todo-header" class="visually-hidden">{{ $t("pwa.completeTask", { task: titleDraft }) }}</label>
              <input class="form-check-input" type="checkbox" id="todo-header" v-model="todo.checked"
                @change="onTaskCheckbox($event)" />
            </div>
            <div class="title-container">
              <label for="task-title-field" id="task-title-label" class="task-title-label">{{ $t("todoDetails.taskTitle") }}</label>
              <textarea v-if="narrowTask" id="task-title-field" class="task-title-editor" rows="2" v-model="titleDraft"
                :placeholder="$t('todoDetails.taskTitle')" enterkeyhint="done"
                @blur="saveTextEdits" @keydown.enter="commitTitle"></textarea>
              <input v-else id="task-title-field" class="todo-title-input task-title-editor" type="text" v-model="titleDraft"
                :placeholder="$t('todoDetails.taskTitle')" autocomplete="off" enterkeyhint="done"
                @blur="saveTextEdits" @keydown.enter="commitTitle">
              <time-picker :key="'task-time-' + editorRevision" id="task-time-field" :time="todo.time" :compact="narrowTask"
                @time-selected="changeTime" />
              <button v-if="todo.time && showingCalendar" type="button" class="task-editor-action task-alarm-button"
                :aria-pressed="!!todo.alarm" @click="changeAlarm">
                <i :class="todo.alarm ? 'bi-bell-fill' : 'bi-bell'" aria-hidden="true"></i>
                {{ $t('todoDetails.alarm') }}
              </button>
              <description-text-area :key="editorRevision" v-model="notesDraft" @commit="saveTextEdits" />
            </div>
          </div>
          <section class="task-subtasks-section" aria-labelledby="task-subtasks-label">
          <h3 id="task-subtasks-label" class="task-subtasks-heading">{{ $t('todoDetails.subtasks') }}</h3>
          <ul class="sub-tasks">
            <li v-for="(subTask, index) in todo.subTaskList" :key="index" class="sub-task">
              <div v-show="!subTask.editing" draggable="true" @dragstart="startDrag($event, index)" @dragover.prevent>
                <div class="task-subtask-row" :class="{ checked: subTask.checked }">
                  <input class="form-check-input task-subtask-check" type="checkbox" v-model="subTask.checked"
                    :id="'sub-task-' + index" @change="onSubtaskCheckbox(index, $event)" />
                  <label class="form-check-label" :for="'sub-task-' + index" @dragenter.self="onDragenter($event)"
                    @dragleave.self="onDragleave($event)" @drop="onDrop($event, index)" @dragover.prevent>
                    <span v-html="linkifyText(subTask.text)"></span>
                  </label>
                  <button class="task-editor-action" type="button" :aria-label="$t('todoDetails.editSubTask')" @click="editSubTask(index)">
                    <i class="bi-pencil" aria-hidden="true"></i>
                  </button>
                  <button class="task-editor-action" type="button" :aria-label="$t('ui.remove')" @click="removeSubTask(index)">
                    <i class="bi-trash" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
              <input v-show="subTask.editing" :aria-label="$t('todoDetails.editSubTask')" v-model="subTask.text" @blur="doneEditSubTask(index)"
                @keydown.enter="finishSubTask($event, index)" @keydown.esc.stop="cancelEditSubTask(index)" :ref="'subTaskEdit' + index" class="edit-sub-task" />
            </li>
          </ul>
          <form class="new-sub-task d-flex align-items-center" @submit.prevent="addSubTask">
            <label for="new-sub-task" class="visually-hidden">{{ $t('todoDetails.addSubTask') }}</label>
            <input type="text" id="new-sub-task" :placeholder="$t('todoDetails.addSubTask')" autocomplete="off"
              enterkeyhint="done" v-model="newSubTask.text" ref="newSubTask" />
            <button class="task-editor-action" type="submit" :disabled="!newSubTask.text.trim()" :aria-label="$t('todoDetails.addSubTask')">
              <i class="bi-plus-lg" aria-hidden="true"></i>
            </button>
          </form>
          </section>
        </div>
      </div>
    </div>
  </div>

  <div class="position-fixed bottom-0 end-0 p-3" style="z-index: 1056">
    <toast-message id="copiedTaskToClipboard" :text="$t('todoDetails.copiedTaskToClipboard')"></toast-message>
    <toast-message id="recurrentTaskRemoved" :text="$t('todoDetails.recurrentTaskRemoved')"></toast-message>
    <toast-message id="taskDuplicated" :text="$t('todoDetails.taskDuplicated')"></toast-message>
  </div>

  <comfirm-modal :id="'removeReModalToDoDetails'" :title="$t('ui.removeRepeatingTask')"
    :text="$t('ui.repeatingTaskRemoveConfirm')" :ico="'bi-x-circle'" :okText="$t('ui.remove')" @on-ok="removeAllComfirmed"
    @on-cancel="removeAllCanceled"></comfirm-modal>
</template>

<script>
import { completionCue } from "../../helpers/uiMotion.mjs";
import { markTaskStrike } from "../../helpers/taskStrike.js";
import { mobilePlannerQuery } from "../../helpers/plannerLayout.mjs";
import plannerCalendar from "../../components/plannerCalendar.vue";
import toDoListRepository from "../../repositories/toDoListRepository";
import moment from "moment";
import { offerTaskUndo, taskPosition, taskUndo } from "../../helpers/taskUndo.js";
import { Toast, Modal } from "bootstrap";
import toastMessage from "../../components/toastMessage";
import colorPicker from "./colorPicker";
import timePicker from "./timePicker";
import repeatingEvent from "./repeatingEvent";
import notifications from "../../helpers/notifications";
import repeatingEventHelper from "../../helpers/repeatingEvents.js";
import repeatingEventRepository from "../../repositories/repeatingEventRepository";
import comfirmModal from "../../components/comfirmModal.vue";
import linkifyStr from 'linkify-string';
import ClickHandler from "@manuelernestog/click-handler";
import tasksHelper from "../../helpers/tasksHelper";
import descriptionTextArea from './descriptionTextArea.vue'

export default {
  name: "toDoModal",
  data() {
    return {
      narrowTask: window.matchMedia(mobilePlannerQuery).matches,
      pickedDate: new Date(),
      pickedCList: "",
      pickedCListName: "",
      cListOptions: [],
      todo: {
        text: "",
        checked: false,
        desc: "",
        subTaskList: [],
        alarm: false,
      },
      todoList: null,
      index: 0,
      newSubTask: { text: "", checked: false, editing: false },
      titleDraft: "",
      notesDraft: "",
      editorRevision: 0,
      moveRevision: 0,
      rebindingTask: false,
      tempSubTask: "",
      showingCalendar: true,
      loadingView: false,
      options: { target: '_blank', defaultProtocol: 'https' },
      clickhandler: new ClickHandler(),
    }
  },
  props: {
    selectedTodo: { required: true, type: Object },
  },
  components: {
    colorPicker,
    plannerCalendar,
    toastMessage,
    timePicker,
    repeatingEvent,
    comfirmModal,
    descriptionTextArea
  },
  mounted() {
    this.taskViewport = window.matchMedia(mobilePlannerQuery);
    this.taskViewport.addEventListener?.("change", this.updateTaskViewport);
    this.$refs.taskDialog.addEventListener("hide.bs.modal", this.saveTaskEdits);
  },
  beforeUnmount() {
    this.taskViewport?.removeEventListener?.("change", this.updateTaskViewport);
    this.$refs.taskDialog?.removeEventListener("hide.bs.modal", this.saveTaskEdits);
  },
  methods: {
    updateTaskViewport() { this.narrowTask = this.taskViewport.matches; },
    removeSubTask: function (index) {
      this.todo.subTaskList.splice(index, 1);
      this.updateTodo();
    },
    saveTaskEdits() {
      this.saveTextEdits();
      this.addSubTask();
    },
    addSubTask() {
      const text = this.newSubTask.text.trim();
      if (!text || !this.todoList?.includes(this.todo)) return;
      this.todo.subTaskList.push({ text, checked: false, editing: false });
      this.newSubTask.text = "";
      this.updateTodo(false);
    },
    cancelAddSubTask: function () {
      this.newSubTask.text = "";
      this.$refs["newSubTask"].blur();
    },
    editSubTask: function (index) {
      this.todo.subTaskList[index].editing = true;
      this.$nextTick(function () {
        this.$refs["subTaskEdit" + index][0].focus();
        this.$refs["subTaskEdit" + index][0].select();
        this.tempSubTask = this.todo.subTaskList[index].text;
      });
    },
    doneEditSubTask: function (index) {
      if (!this.todo.subTaskList[index]?.editing) return;
      this.todo.subTaskList[index].text = this.todo.subTaskList[index].text.trim() || this.tempSubTask;
      this.todo.subTaskList[index].editing = false;
      this.updateTodo(false);
    },
    finishSubTask(event) {
      if (event.isComposing) return;
      event.preventDefault();
      event.currentTarget.blur();
    },
    cancelEditSubTask: function (index) {
      this.todo.subTaskList[index].text = this.tempSubTask;
      this.$refs["subTaskEdit" + index][0].blur();
    },
    commitTitle(event) {
      if (event.isComposing) return;
      event.preventDefault();
      this.saveTextEdits();
      event.currentTarget.blur();
    },
    saveTextEdits() {
      if (!this.todoList?.includes(this.todo) || !this.todo?.listId) return;
      const name = this.titleDraft.replace(/[\r\n]+/g, " ").trim() || this.todo.text || "";
      const notes = this.notesDraft;
      if (this.todo.text !== name || this.todo.desc !== notes) {
        this.todo.text = name;
        this.todo.desc = notes;
        this.updateTodo(false);
      }
      this.titleDraft = name;
    },
    startDrag: function (event, index) {
      event.dataTransfer.setData("index", index);
    },
    onDragenter: function (event) {
      event.target.parentElement.classList.add("drag-hover");
    },
    onDragleave: function (event) {
      event.target.parentElement.classList.remove("drag-hover");
    },
    onDrop: function (event, to_index) {
      let from_index = event.dataTransfer.getData("index");
      let sub_task = this.todo.subTaskList.splice(parseInt(from_index), 1)[0];
      this.todo.subTaskList.splice(to_index, 0, sub_task);
      event.target.parentElement.classList.remove("drag-hover");
      this.updateTodo();
    },
    onSubtaskCheckbox(index, event) {
      if (event.target.checked) completionCue(event.target);
      this.changeSubTaskClickhandler(index);
    },
    onTaskCheckbox(event) {
      this.saveTextEdits();
      const task = this.todo;
      const listId = task.listId;
      const tasks = this.$store.getters.todoLists[listId];
      const index = tasks?.indexOf(task) ?? -1;
      const before = taskPosition(tasks, index, !event.target.checked);
      if (!before) return;
      if (task.checked) {
        markTaskStrike(task);
        completionCue(event.target);
        if (this.$store.getters.config.moveCompletedTaskToBottom) {
          this.$store.commit("moveTodoToEnd", { toDoListId: listId, index });
        }
      }
      this.updateTodoWithReorder(false);
      this.index = this.todoList.indexOf(task);
      offerTaskUndo(this, "checked", before, listId, listId, task, this.rebindUndoTask);
    },
    rebindUndoTask(previous, restored, index) {
      if (this.todo !== previous || !this.$refs.taskDialog.classList.contains("show")) return;
      this.rebindingTask = true;
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: restored, index });
    },
    updateTodo: function (resetRepeatinEvent = true) {
      if (resetRepeatinEvent) {
        this.todo.repeatingEvent = null;
      }
      this.updateTodoList(this.todo.listId, this.todoList);
    },
    updateTodoWithReorder: function (resetRepeatinEvent = true) {
      if (resetRepeatinEvent) {
        this.todo.repeatingEvent = null;
      }

      if (this.$store.getters.config.autoReorderTasks) {
        this.updateTodoList(this.todo.listId, tasksHelper.reorderTasksList(this.todoList));
      } else {
        this.updateTodoList(this.todo.listId, this.todoList);
      }
    },
    updateTodoList: function (todoListId, TodoList) {
      notifications.refreshDayNotifications(this, todoListId);
      toDoListRepository.update(todoListId, TodoList);
    },
    getCListOptions: function () {
      this.cListOptions = this.$store.getters.cTodoListIds;
    },
    async moveToTodoList(newListID) {
      const revision = ++this.moveRevision;
      const task = this.todo;
      const oldId = task?.listId;
      if (!newListID || newListID === "Invalid date" || !oldId || newListID === oldId) return;
      this.saveTextEdits();
      let lists = this.$store.getters.todoLists;
      if (!lists[newListID]) await this.$store.dispatch("loadTodoLists", newListID);
      if (revision !== this.moveRevision || this.todo !== task) return;
      lists = this.$store.getters.todoLists;
      const index = lists[oldId]?.indexOf(task) ?? -1;
      const before = taskPosition(lists[oldId], index);
      if (!before || !lists[newListID]) return;
      lists[oldId].splice(index, 1);
      task.listId = newListID;
      task.repeatingEvent = null;
      const updated = lists[newListID];
      updated.push(task);
      if (this.$store.getters.config.autoReorderTasks) tasksHelper.reorderTasksList(updated);
      this.todoList = updated;
      this.index = updated.indexOf(task);
      this.updateTodoList(oldId, lists[oldId]);
      this.updateTodoList(newListID, updated);
      this.rebindingTask = true;
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: task, index: this.index });
      offerTaskUndo(this, "moved", before, oldId, newListID, task, this.rebindUndoTask);
    },
    removeTodo() {
      this.saveTextEdits();
      const { listId } = this.todo;
      const tasks = this.$store.getters.todoLists[listId];
      const index = tasks?.indexOf(this.todo) ?? -1;
      const before = taskPosition(tasks, index);
      if (!before) return;
      this.$store.commit("removeTodo", { toDoListId: listId, index });
      this.updateTodoList(listId, tasks);
      offerTaskUndo(this, "deleted", before, listId);
    },
    removeAll: function () {
      let modal = new Modal(document.getElementById("removeReModalToDoDetails"), { backdrop: "static", });
      modal.show();
    },
    removeAllComfirmed() {
      taskUndo.value = null;
      repeatingEventRepository.remove(this.todo.repeatingEvent);
      this.$store.commit("removeRepeatingEvent", this.todo.repeatingEvent);
      this.$store.getters.selectedDates.forEach((date) => {
        repeatingEventHelper.removeGeneratedRepeatingEvents(date, this);
      });
      this.$store.commit("resetRepeatingEventDateCache");
      this.$store.commit("loadRepeatingEventDateCache", this.$store.getters.repeatingEventList);
      let toast = new Toast(document.getElementById("recurrentTaskRemoved"));
      toast.show();
    },
    removeAllCanceled() {
      let modal = new Modal(document.getElementById("toDoModal"));
      modal.show();
    },
    duplicateTodo: function () {
      var newTodo = {
        text: this.todo.text,
        checked: this.todo.checked,
        listId: this.todo.listId,
        desc: this.todo.desc,
        subTaskList: this.todo.subTaskList,
        color: this.todo.color,
        priority: 0,
        tags: [],
        time: this.todo.time,
        alarm: this.todo.alarm,
        repeatingEvent: null,
      };
      this.$store.commit("addTodo", newTodo);

      if (this.$store.getters.config.autoReorderTasks) {
        this.updateTodoList(this.todo.listId, tasksHelper.reorderTasksList(this.$store.getters.todoLists[this.todo.listId]));
      } else {
        this.updateTodoList(this.todo.listId, this.$store.getters.todoLists[this.todo.listId]);
      }

      let toast = new Toast(document.getElementById("taskDuplicated"));
      toast.show();
    },
    async copyTodo() {
      await navigator.clipboard.writeText(this.todoToString());
      let toast = new Toast(document.getElementById("copiedTaskToClipboard"));
      toast.show();
    },
    todoToString() {
      var text = "";
      text += this.todo.text;
      if (this.todo.desc != "") {
        text += "\n\n";
        text += this.$t("todoDetails.notes") + ":\n\n";
        text += this.todo.desc;
      }
      if (this.todo.subTaskList.length > 0) {
        text += "\n\n";
        text += this.$t("todoDetails.subtasks") + ":\n\n";
        this.todo.subTaskList.forEach(function (task) {
          text += "- " + task.text + "\n";
        });
      }
      return text;
    },
    changeColor(color) {
      this.todo.color = color;
      this.updateTodo();
    },
    changeTime(time) {
      if (!this.todoList?.includes(this.todo)) return;
      this.todo.time = time;
      if (!time) {
        this.todo.alarm = false;
      }
      this.updateTodoWithReorder(false);
      this.index = this.todoList.indexOf(this.todo);
    },
    changeAlarm() {
      if (this.todo.time) {
        this.todo.alarm = this.todo.alarm ? false : true;
        this.updateTodo(false);
      }
    },
    changeRepeatingEvent(repeatingEvent) {
      this.todo.repeatingEvent = repeatingEvent;
      this.updateTodo(false);
    },
    changeSubTaskClickhandler: function (index) {
      this.clickhandler.handle(function () { this.changeSubTask(index) }.bind(this), function () { this.editSubTask(index) }.bind(this), index);
    },
    changeSubTask: function (index) {
      if (this.todo.subTaskList[index].checked && this.moveSubtaskToBotttom) {
        this.todo.subTaskList.push(this.todo.subTaskList.splice(index, 1)[0]);
      }
      this.updateTodo();
    },
    linkifyText: function (text) {
      return linkifyStr(text, this.options);
    },
    pressEsc: function () {
      if (document.activeElement.id == "toDoModal") {
        this.$refs.closeModal.click();
      }
    }
  },
  watch: {
    selectedTodo: function (newVal) {
      if (!newVal?.toDo) return;
      if (!this.rebindingTask) this.saveTaskEdits();
      this.rebindingTask = false;
      this.newSubTask.text = "";
      this.todoList = this.$store.getters.todoLists[newVal.toDo.listId];
      this.index = this.todoList?.indexOf(newVal.toDo) ?? -1;
      if (this.index < 0) return;
      this.todo = this.todoList[this.index];
      if (this.todo["desc"] == undefined) {
        this.todo["desc"] = "";
        this.todo["subTaskList"] = [];
        this.todo["color"] = "none";
        this.todo["priority"] = 0;
        this.todo["tags"] = [];
        this.todo["time"] = null;
        this.todo["alarm"] = false;
        this.todo["repeatingEvent"] = null;
      }
      this.titleDraft = this.todo.text || "";
      this.notesDraft = this.todo.desc || "";
      this.editorRevision++;
      this.showingCalendar = moment(this.todo.listId, "YYYYMMDD", true).isValid();
      this.getCListOptions();
      this.loadingView = true;
      if (this.showingCalendar) {
        this.pickedDate = moment(this.todo.listId).toDate();
        this.pickedCList = "";
        this.pickedCListName = "";
      } else {
        this.cListOptions.forEach((x) => {
          if (x.listId == this.todo.listId) {
            this.pickedCListName = x.listName;
          }
        });
        this.pickedCList = this.todo.listId;
        this.pickedDate = null;
      }
      this.$nextTick(function () {
        this.loadingView = false;
      });
    },
    pickedDate: function (newVal) {
      if (this.loadingView) return;

      var newListId = moment(newVal).format("YYYYMMDD");
      if (newListId != this.todo.listId) {
        this.moveToTodoList(newListId);
      }
    },
    pickedCList: function (newVal) {
      if (this.loadingView) return;

      if (newVal && newVal !== this.todo.listId) this.moveToTodoList(newVal);
    }
  },
  computed: {
    showCL: function () {
      return this.$store.getters.config.customList;
    },
    showCal: function () {
      return this.$store.getters.config.calendar;
    },
    fullscreenToDoModal: function () {
      return this.$store.getters.config.fullscreenToDoModal;
    },
    moveSubtaskToBotttom: function () {
      return this.$store.getters.config.moveCompletedSubTaskToBottom;
    },
    weekStartOnMonday: function () {
      return this.$store.getters.config.weekStartOnMonday ? 1 : 0;
    }
  },
};
</script>

<style scoped lang="scss">
@import "/src/assets/style/globalVars.scss";

.modal-dialog {
  max-height: 80%;

  .modal-content {
    height: 100%;

    .modal-body {
      overflow-x: hidden;
      overflow-y: auto;
      max-height: calc(100vh - 180px);
      ;
      margin: 16px 0px 16px 0px;
      padding: 0px 16px 0px 16px;
    }
  }
}

#toDoModal.fullscreen {
  .modal-dialog {
    position: absolute;
    inset: 0;
    margin: auto;
    height: 85%;
    width: 90%;
    min-height: 0;
    max-height: none;
    max-width: none;

    .modal-content { min-height: 0; }
    .modal-body { max-height: none; min-height: 0; }
    .sub-tasks {
      max-height: unset;
    }
  }
}

.todo-list-selector .bi-chevron-down {
  @include btn-icon;
}

.todo-list-selector .date-picker-btn {
  display: flex;
  @include btn-icon;
  padding: 0px;

  #todo-list-select {
    font-size: 15px;
  }
}

.todo-list-selector .selector-divider {
  height: 21px;
  width: 1px;
  background-color: #b9b9b9;
  margin: 0px 4px 0px 4px;
}

.todo-title {
  font-size: 18px;
  font-weight: 500;
  line-height: 22px;
  border: 2px solid transparent;
  padding: 1px 2px 1px 2px;
}

.todo-title-input {
  font-size: 18px;
  line-height: 22px;
  width: 100%;
  font-weight: 500;
  outline: unset;
  border: 2px solid black;
  border-radius: 3px;

  .dark-theme & {
    border: 1px solid rgba(255, 255, 255, 0.658);
    background-color: unset;
  }
}

.todo-title-empty-title {
  color: grey;
  margin-left: -8px;
}



.dropdown-item {
  color: #3c3c3c;
}

.sub-tasks {
  list-style: none;
  padding: 0px 10px 10px 10px;
  margin: 0px;

  li>div {
    -webkit-user-drag: element;
  }

  .sub-task {
    border-bottom: 1px solid #eaecef;

    .dark-theme & {
      border-bottom: 1px solid #464647;
    }

    label {
      width: 100%;
      padding: 10px 5px 10px 0px;
      min-height: 38px;
      height: auto;
    }

    .form-check-input {
      width: 16px !important;
      height: 16px !important;
      min-width: 16px;
      min-height: 16px;
    }

    i {
      color: #87888a;
      display: none;
      cursor: pointer;

      &:hover {
        color: black;
      }

      .checked & {
        opacity: 1 !important;
      }

      .dark-theme & {
        color: #babbbe;

        &:hover {
          color: white;
        }
      }
    }

    .drag-hover {
      color: rgba(157, 157, 157, 0.43);
      background-color: rgb(250, 249, 249);

      .dark-theme & {
        color: rgb(87, 87, 87);
        background-color: #1f1e20;
      }
    }

    &:hover {
      background-color: $btn-hover-bg-color;

      .dark-theme & {
        background-color: $dt-btn-hover-bg-color;
      }

      i {
        display: block;
      }
    }
  }

  .new-sub-task {
    padding: 0px 5px 0px 0px;
    width: 100%;

    i {
      color: lightgrey;
    }

    input {
      border: none;
      width: 100%;
      height: 38px;
      outline: unset;

      border: 2px solid transparent;

      .dark-theme & {
        background-color: unset;
      }

      &:focus {
        border: 2px solid black;
        border-radius: 3px;

        .dark-theme & {
          border: 1px solid rgba(255, 255, 255, 0.658);
          background-color: #21262d;
        }
      }
    }
  }

  .edit-sub-task {
    outline: unset;
    border: none;
    width: 100%;
    height: 38px;
    width: calc(100% - 48px);
    margin-left: 48px;
    border: 2px solid black;
    border-radius: 3px;

    .dark-theme & {
      border: 2px solid white;
      background-color: #21262d;
    }
  }
}

.sub-task .checked input,
.sub-task .checked label {
  opacity: 0.6;
  text-decoration: line-through;
}

.title-container {
  margin-left: 14px;
  margin-top: 1px;
}

.form-check-input {
  width: 1.3em !important;
  height: 1.3em !important;
}

.dark-theme .form-select {
  background-color: #15161e;
  border: 1px solid #30363d;
  color: #c9d1d9;
}

.form-select:focus {
  box-shadow: none;
}

.modal-dialog {
  max-width: 650px;
}

.header-menu-icons {
  margin-left: 6px;
  @include btn-icon;
}

.header-menu-icons.bi-x {
  font-size: 1.9rem;
  padding: 0px;
}

.modal.modal-static .modal-dialog {
  transform: none;
}

#todo-list-select {
  padding: 0px;
  border: none;
  background-color: unset;
  cursor: pointer;
  width: 90px;
  font-size: 15px;
  line-height: 15px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: inline-block;
}

.completed-task {
  text-decoration: line-through;
}
#toDoModal .task-edit-row { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 10px; width: 100%; }
#toDoModal .task-completion { padding-block-start: 28px; }
#toDoModal #todo-header { position: static; float: none; margin: 0; width: 18px; height: 18px; }
#toDoModal .task-edit-row .title-container { min-width: 0; width: 100%; margin: 0; }
#toDoModal .task-title-label { margin-bottom: 3px; font-size: 13px; color: var(--week-muted, inherit); }
#toDoModal .task-title-editor {
  display: block; padding: 6px 9px; width: 100%; min-height: 43px; box-sizing: border-box;
  border: 1px solid var(--week-line, #a8b4c1); border-radius: 12px; background: var(--week-floor, transparent);
  color: inherit; font-size: 17px; user-select: text; -webkit-user-select: text;
}
#toDoModal .task-title-editor:focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 2px; }
</style>

<style scoped>
#toDoModal .task-editor-action {
  flex: 0 0 auto; min-height: 34px; min-width: 34px; padding: 3px 7px; border-radius: 12px;
  border: 1px solid transparent; background: transparent; color: inherit; cursor: pointer;
}
#toDoModal .task-editor-action:hover:not(:disabled) { background: var(--week-raised, rgba(128,128,128,.18)); }
#toDoModal .task-editor-action:disabled { opacity: .45; cursor: default; }
#toDoModal .task-editor-action:focus-visible { outline: 2px solid var(--week-primary, #397899); }
#toDoModal .task-alarm-button { border-color: var(--week-line, #9aa7b5); font-size: 13px; margin-bottom: 3px; }
#toDoModal .task-alarm-button[aria-pressed="true"] { background: var(--week-primary, #315e79); color: var(--week-onPrimary, white); }
#toDoModal .task-details-header { gap: 6px; }
#toDoModal .task-header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 4px; margin-inline-start: auto; }
#toDoModal .task-details-close {
  display: grid; place-items: center; width: 44px; height: 44px; flex: 0 0 44px; border: 0; border-radius: 14px;
  padding: 0; color: var(--week-onPetal, inherit); background: var(--week-petal, rgba(128,128,128,.13));
}
#toDoModal .task-details-close i { font-size: 19px; line-height: 1; }
#toDoModal .task-details-close:focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
#toDoModal .task-subtasks-section { border-block-start: 1px solid var(--week-line, #a8b4c1); padding-block-start: 11px; margin-block-start: 15px; }
#toDoModal .task-subtasks-heading { font-size: 13px; margin: 0 0 5px; }
#toDoModal .sub-tasks { padding: 0; }
#toDoModal .task-subtask-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto auto; gap: 7px; align-items: center; min-height: 48px; }
#toDoModal .task-subtask-row .task-subtask-check { width: 18px !important; height: 18px !important; margin: 0; justify-self: center; }
#toDoModal .sub-task .task-editor-action i { display: inline-block; }
#toDoModal .sub-task .form-check-label { width: auto; margin: 0; padding: 7px 0; }
#toDoModal form.new-sub-task { padding: 0; margin-block-start: 6px; }
#toDoModal .new-sub-task input {
  border: 1px solid var(--week-line, #a8b4c1); border-radius: 12px;
  padding: 6px 9px; min-height: 42px; background: var(--week-floor, transparent);
}
#toDoModal .new-sub-task input:focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
#toDoModal .edit-sub-task { margin-inline-start: 31px; width: calc(100% - 31px); padding: 6px 9px; border: 1px solid var(--week-line, #a8b4c1); border-radius: 12px; }

#toDoModal .sub-task .form-check-label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
#toDoModal .new-sub-task { gap: 5px; }
#toDoModal .new-sub-task input { min-width: 0; flex: 1; }
@media (pointer: coarse) { #toDoModal .task-editor-action { min-height: 44px; min-width: 44px; } }

@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  #toDoModal .modal-dialog, #toDoModal.fullscreen .modal-dialog {
    display: flex; align-items: center; position: relative; inset: auto; width: auto;
    max-width: 560px; min-height: 0; max-height: none; height: calc(100dvh - 16px); margin: 8px auto; padding-inline: 8px;
  }
  #toDoModal .modal-content { max-height: 100%; min-height: 0; height: auto; padding: 0; margin: 0; }
  #toDoModal .task-details-header {
    display: grid; grid-template-columns: minmax(0, 1fr) 44px; grid-template-areas: "date close" "actions actions";
    padding: 9px 13px 6px; margin: 0; gap: 1px 5px; align-items: center; flex-shrink: 0;
  }
  #toDoModal .todo-list-selector { grid-area: date; min-width: 0; }
  #toDoModal .todo-list-selector :deep(.planner-date-trigger) { white-space: nowrap; padding-inline: 7px; }
  #toDoModal .selector-divider { margin-inline: 1px; }
  #toDoModal .task-header-actions { grid-area: actions; margin: 0; gap: 4px; min-height: 44px; }
  #toDoModal .task-details-close { grid-area: close; justify-self: end; }
  #toDoModal .modal-body {
    max-height: none; overflow-y: auto; min-height: 0; overscroll-behavior: contain;
    padding: 14px 15px max(16px, env(safe-area-inset-bottom)); margin: 0;
  }
  #toDoModal .task-edit-row {
    grid-template-columns: 29px minmax(0, 1fr); grid-template-areas: "label label" "check title";
    gap: 7px 8px; align-items: start;
  }
  #toDoModal .task-edit-row .title-container { display: contents; }
  #toDoModal .task-title-label { grid-area: label; margin: 0; }
  #toDoModal .task-completion { grid-area: check; display: grid; place-items: center; min-height: 45px; padding: 0; }
  #toDoModal .task-title-editor {
    grid-area: title; min-height: 45px; max-height: 7em; resize: none; overflow-y: auto;
    padding: 8px 10px; line-height: 1.35; field-sizing: content; font-size: 16px;
  }
  #toDoModal .task-edit-row :deep(.task-time-picker), #toDoModal .task-alarm-button,
  #toDoModal .task-edit-row :deep(.task-notes-editor) { grid-column: 1 / -1; }
  #toDoModal .task-edit-row :deep(.task-time-picker) { margin-block: 3px 0; }
  #toDoModal .task-alarm-button { justify-self: start; margin: 0; }
  #toDoModal .task-edit-row :deep(.todo-description-textarea) { resize: none; min-height: 92px; }
  #toDoModal .task-subtask-row { min-height: 49px; grid-template-columns: 25px minmax(0, 1fr) 42px 42px; gap: 4px; }
  #toDoModal .sub-task .task-editor-action { width: 42px; min-width: 42px; }
  #toDoModal .sub-task .form-check-label { padding-block: 6px; min-height: 0; }
  #toDoModal .edit-sub-task { margin-inline-start: 29px; width: calc(100% - 29px); }
}
</style>
