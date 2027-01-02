<template>
  <div class="modal fade" :class="{ show: bootstrapShown, fullscreen: fullscreenToDoModal && !panelOpen, 'narrow-task': narrowTask, 'task-details-panel': panelOpen || panelLeaving, 'task-details-leaving': panelLeaving, 'task-layout-zoomed': desktopTaskZoom > 1.01 }" :style="{ '--task-layout-zoom': desktopTaskZoom }" @keydown.capture="guardComposingKey" @keydown.esc="pressEsc"
    @focusin="onTaskFocusIn" @compositionstart.capture="beginComposition" @compositionend.capture="endComposition" @focusout.capture="endComposition" id="toDoModal"
    ref="taskDialog" :inert="panelLeaving" :aria-busy="actionPending || movingTask || closePending" tabindex="-1" aria-labelledby="task-title-label" :role="panelOpen ? 'complementary' : undefined" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header task-details-header">
          <div class="task-header-actions">
            <!-- Unsaved recurrence fields belong only to the current editor,
                 even when both tasks have no saved repeating-event ID. -->
            <repeating-event ref="desktopRepeat" v-if="!narrowTask && showingCalendar" :key="'task-repeat-' + editorRevision" :repeatingEvent="todo.repeatingEvent" :todo="todo"
              @repeatingEventSelected="changeRepeatingEvent"></repeating-event>
            <color-picker v-if="!narrowTask" :color="todo.color" @color-selected="changeColor"></color-picker>

            <button id="btnTaskOptionMenu" ref="taskMenu" class="task-menu-trigger task-editor-action" type="button"
              data-bs-toggle="dropdown" aria-haspopup="menu" aria-expanded="false" aria-controls="task-actions-menu" :disabled="actionPending || movingTask || undoDraftPending"
              @click="focusTaskMenuOnKeyboard" :aria-label="$t('todoDetails.actions')">
              <i class="bi-three-dots-vertical" aria-hidden="true"></i>
            </button>
            <ul id="task-actions-menu" ref="taskActions" class="dropdown-menu dropdown-menu-end task-action-menu" role="menu" aria-labelledby="btnTaskOptionMenu">
              <li role="none" v-if="narrowTask && showingCalendar">
                <button class="dropdown-item" role="menuitem" tabindex="-1" type="button" @click="openExtraTool('repeat')">
                  <i class="bi-arrow-repeat" aria-hidden="true"></i><span>{{ $t("ui.recurringTasks") }}</span>
                </button>
              </li>
              <li role="none" v-if="narrowTask">
                <button class="dropdown-item" role="menuitem" tabindex="-1" type="button" @click="openExtraTool('color')">
                  <i class="bi-palette" aria-hidden="true"></i><span>{{ $t("todoDetails.color") }}</span>
                </button>
              </li>
              <li role="none">
                <button class="dropdown-item" role="menuitem" tabindex="-1" type="button" @click="copyTodo">
                  <i class="bi-clipboard" aria-hidden="true"></i>
                  <span>{{ $t("donate.copy") }}</span>
                </button>
              </li>
              <li role="none">
                <button class="dropdown-item" role="menuitem" tabindex="-1" type="button" :disabled="!!editFailure" @click="duplicateAndClose">
                  <i class="bi-back" aria-hidden="true"></i>
                  <span>{{ $t("todoDetails.duplicate") }}</span>
                </button>
              </li>
              <li role="none">
                <hr class="dropdown-divider" role="separator" />
              </li>
              <li role="none">
                <button class="dropdown-item" role="menuitem" tabindex="-1" type="button" :disabled="!!editFailure" @click="removeAndClose">
                  <i class="bi-trash" aria-hidden="true"></i> <span>{{ $t("ui.remove") }}</span>
                </button>
              </li>
              <li role="none" v-if="todo.repeatingEvent">
                <button class="dropdown-item" role="menuitem" tabindex="-1" type="button" :disabled="!!editFailure" @click="removeAll">
                  <i class="bi-trash" aria-hidden="true"></i> <span>{{ $t("ui.removeAll") }}</span>
                </button>
              </li>
            </ul>
          </div>
          <div v-if="narrowTask && adjacentTasks.length > 1 && adjacentIndex >= 0" class="task-detail-navigation" role="group"
            :aria-label="$t('todoDetails.taskNavigation')">
            <button v-for="direction in [-1, 1]" :key="direction" type="button" class="task-editor-action task-detail-nav-button"
              :data-task-direction="direction" :aria-label="$t(direction < 0 ? 'todoDetails.previousTask' : 'todoDetails.nextTask')"
              :aria-disabled="navigationPending || actionPending || movingTask || undoPending || editFailure || !adjacentTasks[adjacentIndex + direction]"
              @click="navigateTask(direction)">
              <i :class="direction < 0 ? 'bi-chevron-left' : 'bi-chevron-right'" aria-hidden="true"></i>
            </button>
            <span class="task-detail-position" role="status" aria-live="polite" :aria-label="$t('todoDetails.taskPosition', { current: adjacentIndex + 1, total: adjacentTasks.length })">{{ adjacentIndex + 1 }}/{{ adjacentTasks.length }}</span>
          </div>
          <button type="button" class="close-modal task-details-close" ref="closeModal" :disabled="actionPending || undoDraftPending || closePending" @click="closeDetails()"
            :aria-label="$t(narrowTask ? 'todoDetails.back' : 'todoDetails.close')">
            <i :class="narrowTask ? 'bi-arrow-left' : 'bi-x-lg'" aria-hidden="true"></i>
          </button>
        </div>
        <div v-if="editFailure" class="task-edit-conflict mx-3 my-2">
          <p class="small mb-2" role="alert">{{ $t("todoDetails.editConflict") }}</p>
          <div class="task-conflict-actions">
            <button class="task-editor-action task-conflict-button" ref="editRetry" type="button" :disabled="closePending" @click="retryFailedEdit">{{ $t("todoDetails.retryEdit") }}</button>
            <button class="task-editor-action task-conflict-button" type="button" :disabled="closePending" @click="discardFailedEdit">{{ $t("todoDetails.discardEdit") }}</button>
          </div>
        </div>
        <p v-else-if="moveError" class="small mx-3 my-2" role="alert">{{ $t(moveError === "destinationUnavailable" ? "quickAdd.destinationUnavailable" : "phone.saveError") }}</p>
        <div class="modal-body" :inert="actionPending || undoDraftPending || closePending || navigationPending" @touchmove.passive="cancelCalendarReveal" @wheel.passive="cancelCalendarReveal">
          <Transition name="task-disclosure" :css="narrowTask" @before-leave="retireSection" @after-leave="restoreExtraToolPosition">
          <div v-if="narrowTask && extraTool" class="task-disclosure">
          <div>
          <section class="task-extra-panel" aria-labelledby="task-extra-heading">
            <div class="task-extra-heading">
              <h3 id="task-extra-heading">{{ $t(extraTool === 'repeat' ? 'ui.recurringTasks' : 'todoDetails.color') }}</h3>
              <button class="task-editor-action" type="button" ref="extraToolClose" :aria-label="$t('todoDetails.close')" @click="closeExtraTool">
                <i class="bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>
            <repeating-event ref="inlineRepeat" v-if="extraTool === 'repeat'" :key="'task-repeat-inline-' + editorRevision" inline :repeatingEvent="todo.repeatingEvent" :todo="todo"
              @repeatingEventSelected="changeRepeatingEvent" />
            <color-picker v-else inline :color="todo.color" @color-selected="changeColor" />
          </section>
          </div>
          </div>
          </Transition>
          <div class="task-edit-row">
            <div class="task-completion" @click.self="$refs.taskDone?.click()">
              <label for="todo-header" class="visually-hidden">{{ $t("pwa.completeTask", { task: titleDraft }) }}</label>
              <input class="form-check-input" type="checkbox" id="todo-header" ref="taskDone" :checked="todo.checked"
                @change="onTaskCheckbox($event)" />
            </div>
            <div class="title-container">
              <label for="task-title-field" id="task-title-label" class="task-title-label" :class="{ 'visually-hidden': narrowTask }">{{ $t("todoDetails.taskTitle") }}</label>
              <button v-if="narrowTask && !editingTitle" type="button" class="task-title-display" :class="{ 'task-title-display--completed': todo.checked }" ref="taskTitleButton"
                @click="beginTitle">{{ titleDraft || $t('todoDetails.taskTitle') }}</button>
              <textarea v-if="narrowTask && editingTitle" ref="taskTitleInput" id="task-title-field" class="task-title-editor" rows="2" v-model="titleDraft"
                :placeholder="$t('todoDetails.taskTitle')" enterkeyhint="done"
                @blur="finishTitle" @keydown.enter="commitTitle" @keydown.esc.stop="cancelTitle"></textarea>
              <input v-if="!narrowTask" id="task-title-field" class="todo-title-input task-title-editor" type="text" v-model="titleDraft"
                :placeholder="$t('todoDetails.taskTitle')" autocomplete="off" enterkeyhint="done"
                @blur="saveTextEdits" @keydown.enter="commitTitle" @keydown.esc="cancelTitle">
            </div>
          </div>
          <div v-if="narrowTask" class="task-schedule-summary">
            <button type="button" class="task-section-trigger" ref="scheduleTrigger" :aria-expanded="scheduleOpen"
              aria-controls="task-schedule-content" @click="toggleSchedule">
              <i :class="showingCalendar ? 'bi-calendar3' : 'bi-list-task'" aria-hidden="true"></i>
              <span>{{ scheduleSummary }}</span>
              <i class="bi-chevron-down task-disclosure-chevron" aria-hidden="true"></i>
            </button>
          </div>
          <Transition v-if="!narrowTask || scheduleOpen || scheduleLeaving" :css="false" @enter="enterSchedule" @leave="leaveSchedule" @after-leave="finishScheduleLeave" appear>
          <div id="task-schedule-content" ref="scheduleContent" v-show="!narrowTask || scheduleOpen"
            :inert="narrowTask && !scheduleOpen" :aria-hidden="narrowTask && !scheduleOpen ? 'true' : undefined" class="task-disclosure">
          <div>
          <div class="task-schedule-content">
          <div v-if="narrowTask && (showCal || showingCalendar) && !todo.repeatingEvent" class="task-quick-dates" role="group" :aria-label="$t('todoDetails.quickDates')">
            <button v-for="offset in [0, 1]" :key="offset" type="button" class="task-editor-action task-quick-date"
              :aria-disabled="movingTask || actionPending || relativeTaskDate(offset) === todo.listId"
              @click="moveToRelativeDate(offset)">
              {{ $t(offset === 0 ? 'todoDetails.moveToday' : 'todoDetails.moveTomorrow') }}
            </button>
          </div>
          <div class="todo-list-selector">
            <planner-select v-if="destinationChoices.length > 1 || !showingCalendar"
              id="task-destination" class="task-destination-picker"
              :label="$t('todoDetails.destination')" :model-value="destinationValue"
              :options="destinationChoices" :disabled="movingTask" :leading-icon="narrowTask ? (showingCalendar ? 'bi-calendar3' : 'bi-list-task') : ''"
              @update:model-value="chooseTaskDestination" />
            <planner-calendar v-if="showingCalendar" id="task-date-popup" :key="editorRevision" v-model="pickedDate"
              :week-starts-on="weekStartOnMonday" @open-change="onTaskCalendarOpen" @layout-ready="onTaskCalendarLayout" />
          </div>
              <time-picker :key="'task-time-' + editorRevision" id="task-time-field" :time="todo.time" :compact="narrowTask"
                @time-selected="changeTime" />
              <button v-if="todo.time && showingCalendar" type="button" class="task-editor-action task-alarm-button"
                :aria-pressed="!!todo.alarm" @click="changeAlarm">
                <i :class="todo.alarm ? 'bi-bell-fill' : 'bi-bell'" aria-hidden="true"></i>
                {{ $t('todoDetails.alarm') }}
              </button>
          </div>
          </div>
          </div>
          </Transition>
          <section class="task-subtasks-section" aria-labelledby="task-subtasks-label">
          <div class="task-subtasks-header">
            <h3 id="task-subtasks-label" class="task-subtasks-heading">{{ $t('todoDetails.subtasks') }}
              <span v-if="narrowTask && subtaskProgress.total" class="task-subtasks-progress" role="status"
                :aria-label="$t('phone.progress', subtaskProgress)">{{ subtaskProgress.completed }}/{{ subtaskProgress.total }}</span>
            </h3>
            <button v-if="todo.subTaskList?.length > 1" ref="subtaskSortToggle" type="button" class="task-editor-action task-subtask-sort-toggle"
              :aria-pressed="sortingSubtasks" :aria-disabled="actionPending || movingTask" @click="toggleSubtaskSort" @keydown.esc="exitSubtaskSort">
              <i :class="sortingSubtasks ? 'bi-check-lg' : 'bi-arrow-down-up'" aria-hidden="true"></i>
              {{ $t(sortingSubtasks ? 'todoDetails.done' : 'ui.reorder') }}
            </button>
          </div>
          <ul class="sub-tasks" @click.capture="guardSubtaskMotionClick">
            <li v-for="(subTask, subTaskPosition) in todo.subTaskList" :key="subtaskKey(subTask)" class="sub-task"
              :data-subtask-sort-index="narrowTask && sortingSubtasks ? subTaskPosition : undefined">
              <div v-show="editingSubtask !== subTask" :draggable="!narrowTask || !sortingSubtasks" @dragstart="startDrag($event, subTask)" @dragend="endSubtaskDrag">
                <div class="task-subtask-row" :class="{ checked: subTask.checked, 'sort-subtasks': sortingSubtasks }"
                  @dragenter="onDragenter" @dragleave="onDragleave" @dragover.prevent @drop.prevent="onDrop($event, subTask)">
                  <button v-if="narrowTask && sortingSubtasks" type="button" class="task-editor-action task-subtask-sort-handle"
                    :aria-label="$t('phone.dragTask', { task: subTask.text })" :title="$t('phone.dragTask', { task: subTask.text })"
                    :aria-disabled="actionPending || movingTask || undoPending" aria-keyshortcuts="ArrowUp ArrowDown"
                    @pointerdown="startSubtaskPointerDrag($event, subTask)" @pointermove="moveSubtaskPointerDrag"
                    @pointerup="finishSubtaskPointerDrag" @pointercancel="cancelSubtaskPointerDrag" @lostpointercapture="cancelSubtaskPointerDrag"
                    @keydown.up.prevent.stop="moveSubtask(subTask, -1, $event)"
                    @keydown.down.prevent.stop="moveSubtask(subTask, 1, $event)" @keydown.esc="exitSubtaskSort">
                    <i class="bi-grip-vertical" aria-hidden="true"></i>
                  </button>
                  <div v-else class="task-subtask-completion">
                  <input class="form-check-input task-subtask-check" type="checkbox" :checked="subTask.checked"
                    :id="subtaskKey(subTask)" :disabled="sortingSubtasks" :aria-label="$t('pwa.completeTask', { task: subTask.text })" @change="onSubtaskCheckbox(subTask, $event)" />
                  <label v-if="narrowTask" class="task-subtask-hit" :for="subtaskKey(subTask)" aria-hidden="true"></label>
                  </div>
                  <label v-if="!narrowTask" class="form-check-label" :for="subtaskKey(subTask)">
                    <span v-html="subtaskMarkup.get(subTask.text)"></span>
                  </label>
                  <div v-else class="task-subtask-label">
                    <span v-html="subtaskMarkup.get(subTask.text)" @click="openSubtaskText($event, subTask)"></span>
                    <button v-if="!sortingSubtasks" class="subtask-keyboard-edit visually-hidden-focusable" type="button"
                      @click="editSubTask(subTask)">{{ $t('todoDetails.editSubTask') }}</button>
                  </div>
                  <div v-if="sortingSubtasks" class="task-subtask-sort-actions" @keydown.esc="exitSubtaskSort">
                    <button v-for="direction in [-1, 1]" :key="direction" type="button" class="task-editor-action"
                      :aria-label="$t(direction < 0 ? 'ui.moveListUp' : 'ui.moveListDown', { list: subTask.text })"
                      :aria-disabled="actionPending || movingTask || undoPending || !todo.subTaskList[subTaskPosition + direction]"
                      @click="moveSubtask(subTask, direction, $event)">
                      <i :class="direction < 0 ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true"></i>
                    </button>
                  </div>
                  <button v-if="!narrowTask && !sortingSubtasks" class="task-editor-action" type="button"
                    :aria-label="$t('todoDetails.editSubTask')" @click="editSubTask(subTask)">
                    <i class="bi-pencil" aria-hidden="true"></i>
                  </button>
                  <button v-if="!narrowTask && !sortingSubtasks" class="task-editor-action" type="button"
                    :aria-label="$t('ui.remove')" @click="removeSubTask(subTask)">
                    <i class="bi-trash" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
              <div v-if="editingSubtask === subTask" class="task-subtask-edit" @focusout="leaveSubtaskEditor($event, subTask)">
                <input :aria-label="$t('todoDetails.editSubTask')" :value="subtaskDraft"
                  @input="updateSubtaskDraft(subTask, $event)" @keydown.enter="finishSubTask($event, subTask)" @keydown.esc.stop="cancelEditSubTask($event, subTask)"
                  :ref="subtaskKey(subTask) + '-edit'" class="edit-sub-task" />
                <button v-if="narrowTask" class="task-editor-action" type="button"
                  :aria-label="$t('ui.remove')" @pointerdown.prevent @click="removeMobileSubtask(subTask)">
                  <i class="bi-trash" aria-hidden="true"></i>
                </button>
              </div>
            </li>
          </ul>
          <button v-if="narrowTask && !addingSubtask && !sortingSubtasks" class="task-section-trigger task-add-subtask" type="button" ref="addSubtaskButton"
            @click="beginSubtask">
            <i class="bi-plus-lg" aria-hidden="true"></i><span>{{ $t('todoDetails.addSubTask') }}</span>
          </button>
          <Transition name="task-local" :css="narrowTask" @before-leave="retireSection">
          <form v-if="!narrowTask || (addingSubtask && !sortingSubtasks)" class="new-sub-task d-flex align-items-center" @submit.prevent="submitSubtask">
            <label for="new-sub-task" class="visually-hidden">{{ $t('todoDetails.addSubTask') }}</label>
            <input type="text" id="new-sub-task" :placeholder="$t('todoDetails.addSubTask')" autocomplete="off"
              enterkeyhint="done" v-model="newSubTask.text" ref="newSubTask" @keydown.esc="cancelAddSubTask" />
            <button class="task-editor-action task-child-submit" type="submit" :disabled="actionPending || (!narrowTask && !newSubTask.text.trim())"
              :aria-label="$t(narrowTask && !newSubTask.text.trim() ? 'todoDetails.done' : 'todoDetails.addSubTask')"
              :title="$t(narrowTask && !newSubTask.text.trim() ? 'todoDetails.done' : 'todoDetails.addSubTask')">
              <i :class="narrowTask && !newSubTask.text.trim() ? 'bi-check-lg' : 'bi-plus-lg'" aria-hidden="true"></i>
            </button>
          </form>
          </Transition>
          </section>
          <description-text-area ref="noteEditor" :key="editorRevision" :compact="narrowTask" :saved-value="todo.desc || ''" v-model="notesDraft" @commit="saveTextEdits" />
          <list-clipboard ref="taskClipboard" label-key="donate.copy" />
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
import { celebrateToday } from "../../helpers/dailyConfetti.mjs";
import { allowsMotion, completionCue } from "../../helpers/uiMotion.mjs";
import { markTaskStrike } from "../../helpers/taskStrike.js";
import { persistQuickCompletion, persistQuickEdit, pendingTaskCompletion } from "../../helpers/quickTaskCompletion.js";
import { findLiveTaskIndex } from "../../helpers/liveTaskSelection.mjs";
import { canUseTaskPanel, taskPanelQuery } from "../../helpers/taskDetailsLayout.mjs";
import { mobilePlannerQuery } from "../../helpers/plannerLayout.mjs";
import { captureViewport } from "../../helpers/captureViewport.mjs";
import plannerCalendar from "../../components/plannerCalendar.vue";
import plannerSelect from "../../components/plannerSelect.vue";
import listClipboard from "../../components/listClipboard.vue";
import toDoListRepository from "../../repositories/toDoListRepository";
import customToDoListIdsRepository from "../../repositories/customToDoListIdsRepository";
import { withDb } from "../../repositories/withDb.js";
import { isSearchDay, readStoredTaskList } from "../../helpers/globalSearch.mjs";
import moment from "moment";
import { shouldCompleteParent } from "../../helpers/subtaskCompletion.mjs";
import { reuseUnchangedTaskRows } from "../../helpers/taskUndoPlan.mjs";
import { taskEditorMoveDraft, subtaskMarkupMap } from "../../helpers/taskEditorDraft.mjs";
import { offerTaskUndo, offerSubtaskOrderUndo, taskPosition, taskUndo, taskUndoInProgress } from "../../helpers/taskUndo.js";
import { createPointerReorder, reorderDestination } from "../../helpers/pointerReorder.mjs";
import { Toast, Modal, Dropdown } from "bootstrap";
import toastMessage from "../../components/toastMessage";
import colorPicker from "./colorPicker";
import timePicker from "./timePicker";
import repeatingEvent from "./repeatingEvent";
import notifications from "../../helpers/notifications";
import repeatingEventHelper from "../../helpers/repeatingEvents.js";
import comfirmModal from "../../components/comfirmModal.vue";
import linkifyStr from 'linkify-string';
import tasksHelper from "../../helpers/tasksHelper";
import descriptionTextArea from './descriptionTextArea.vue'

let nextDetailSubtaskKey = 0;

export default {
  name: "toDoModal",
  data() {
    return {
      narrowTask: window.matchMedia(mobilePlannerQuery).matches,
      panelOpen: false,
      panelLeaving: false,
      bootstrapShown: false,
      mobileEntryPending: false,
      mobileEntryFocus: null,
      editingTitle: false,
      addingSubtask: false,
      scheduleOpen: false,
      scheduleLeaving: false,
      calendarRevealPending: false,
      extraTool: "",
      pickedDate: new Date(),
      pickedCList: "",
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
      movingTask: false,
      actionPending: false,
      undoDraftPending: false,
      navigationPending: false,
      navigationListId: null,
      moveError: false,
      editFailure: null,
      closePending: false,
      allowDetailsHide: false,
      rebindingTask: false,
      rebindingLiveList: false,
      editingSubtask: null,
      subtaskDraft: "",
      showingCalendar: true,
      loadingView: false,
      options: { target: '_blank', defaultProtocol: 'https' },
      subtaskKeys: new WeakMap(),
      sortingSubtasks: false,
      draggedSubtask: null,
      draggedParent: null,
    }
  },
  props: {
    selectedTodo: { required: true, type: Object },
  },
  components: {
    colorPicker,
    plannerCalendar,
    plannerSelect,
    listClipboard,
    toastMessage,
    timePicker,
    repeatingEvent,
    comfirmModal,
    descriptionTextArea
  },
  mounted() {
    this.subtaskMotionAnimations = new Map();
    this.subtaskPointerController = createPointerReorder({
      enabled: () => this.narrowTask && this.sortingSubtasks && !this.actionPending && !this.movingTask && !this.undoPending &&
        !!this.$refs.taskDialog?.classList.contains("show"),
      context: () => this.todo, rows: () => (this.todo.subTaskList || []).map((task, index) => ({ task, index })),
      rowSelector: ".sub-task[data-subtask-sort-index]", listSelector: ".sub-tasks",
      rowIndex: row => Number(row.dataset.subtaskSortIndex),
      bounds: () => this.subtaskPointerBounds(),
      scrollBy: delta => {
        const body = this.$refs.taskDialog?.querySelector(".modal-body");
        if (!body) return 0;
        const before = body.scrollTop;
        body.scrollTop += delta;
        return body.scrollTop - before;
      },
      drop: (task, target, after, origin) => this.dropSubtaskPointer(task, target.task, after, origin),
    });
    document.addEventListener("touchstart", this.cancelSubtaskMultiTouch, { capture: true, passive: true });
    window.addEventListener("blur", this.cancelSubtaskPointerDrag);
    this.taskViewport = window.matchMedia(mobilePlannerQuery);
    this.panelViewport = window.matchMedia(taskPanelQuery);
    this.panelViewport.addEventListener?.("change", this.updatePanelViewport);
    this.taskViewport.addEventListener?.("change", this.updateTaskViewport);
    this.$refs.taskDialog.addEventListener("show.bs.modal", this.openWideDetails);
    this.$refs.taskDialog.addEventListener("shown.bs.modal", this.onTaskShown);
    document.addEventListener("keydown", this.panelEscape);
    document.addEventListener("click", this.panelOutside);
    document.addEventListener("task-undo-draft", this.captureUndoEditorDraft);
    document.addEventListener("task-drag-move-draft", this.captureDragMoveDraft);
    document.addEventListener("task-undo-draft-restored", this.settleUndoEditorDraft);
    window.addEventListener("keydown", this.onTaskMenuKey, true);
    this.$refs.taskDialog.addEventListener("hide.bs.modal", this.onModalHide);
    this.$refs.taskDialog.addEventListener("hidden.bs.modal", this.onDetailsHidden);
  },
  beforeUnmount() {
    const schedule = this.scheduleMotion;
    this.scheduleMotion = null;
    schedule?.animations.forEach(animation => animation.cancel());
    if (schedule) this.clearSchedulePaint(schedule.el);
    this.clearSubtaskMotion();
    this.cancelSubtaskPointerDrag();
    document.removeEventListener("touchstart", this.cancelSubtaskMultiTouch, true);
    window.removeEventListener("blur", this.cancelSubtaskPointerDrag);
    clearTimeout(this.panelLeaveTimer);
    this.stopTaskViewportTracking();
    this.taskViewport?.removeEventListener?.("change", this.updateTaskViewport);
    this.panelViewport?.removeEventListener?.("change", this.updatePanelViewport);
    this.$refs.taskDialog?.removeEventListener("show.bs.modal", this.openWideDetails);
    this.$refs.taskDialog?.removeEventListener("shown.bs.modal", this.onTaskShown);
    document.removeEventListener("keydown", this.panelEscape);
    document.removeEventListener("click", this.panelOutside);
    document.removeEventListener("task-undo-draft", this.captureUndoEditorDraft);
    document.removeEventListener("task-drag-move-draft", this.captureDragMoveDraft);
    document.removeEventListener("task-undo-draft-restored", this.settleUndoEditorDraft);
    window.removeEventListener("keydown", this.onTaskMenuKey, true);
    this.$refs.taskDialog?.removeEventListener("hide.bs.modal", this.onModalHide);
    this.$refs.taskDialog?.removeEventListener("hidden.bs.modal", this.onDetailsHidden);
  },
  methods: {
    startTaskViewportTracking() {
      if (!this.narrowTask) return;
      if (!this.trackingTaskViewport) {
        this.trackingTaskViewport = true;
        window.addEventListener("resize", this.updateTaskVisualViewport);
        window.visualViewport?.addEventListener("resize", this.updateTaskVisualViewport);
        window.visualViewport?.addEventListener("scroll", this.updateTaskVisualViewport);
      }
      this.updateTaskVisualViewport();
    },
    stopTaskViewportTracking() {
      this.trackingTaskViewport = false;
      window.removeEventListener("resize", this.updateTaskVisualViewport);
      window.visualViewport?.removeEventListener("resize", this.updateTaskVisualViewport);
      window.visualViewport?.removeEventListener("scroll", this.updateTaskVisualViewport);
      cancelAnimationFrame(this.taskViewportFrame);
      this.taskViewportFrame = null;
      const style = this.$refs.taskDialog?.style;
      style?.removeProperty("--task-viewport-height");
      style?.removeProperty("--task-viewport-top");
    },
    updateTaskVisualViewport() {
      const dialog = this.$refs.taskDialog;
      if (!dialog || !this.trackingTaskViewport || !this.narrowTask) return;
      const viewport = window.visualViewport;
      // Pinch zoom intentionally exposes just a portion of the layout;
      // do not resize the editor to the zoomed region.
      if (viewport?.scale > 1.01) {
        dialog.style.removeProperty("--task-viewport-height");
        dialog.style.removeProperty("--task-viewport-top");
        return;
      }
      const usable = captureViewport(window.innerHeight, viewport?.height, viewport?.offsetTop);
      dialog.style.setProperty("--task-viewport-height", usable.height + "px");
      dialog.style.setProperty("--task-viewport-top", (window.innerHeight - usable.height - usable.bottom) + "px");
      this.queueTaskFieldVisibility();
    },
    onTaskFocusIn(event) {
      const dialog = this.$refs.taskDialog;
      if (this.mobileEntryPending && event.target instanceof HTMLElement && event.target !== dialog &&
          dialog?.contains(event.target) && !event.target.closest("[inert]")) {
        this.mobileEntryFocus = event.target;
      }
      this.queueTaskFieldVisibility();
    },
    onTaskShown(event) {
      const dialog = this.$refs.taskDialog, returnMenu = this.returnMenuAfterLayout;
      if (event.target !== dialog || this.panelOpen) return;
      // Vue's responsive class update must not erase Bootstrap's open
      // state. The genuine shown event proves that this modal has arrived.
      this.bootstrapShown = true;
      dialog.classList.add("show");
      this.modalArrivalPending = false;
      const deferredClose = this.closeAfterArrival;
      this.closeAfterArrival = null;
      const focus = returnMenu ? this.$refs.taskMenu : this.mobileEntryFocus;
      const pending = this.mobileEntryPending || returnMenu;
      this.mobileEntryPending = false;
      this.mobileEntryFocus = null;
      this.returnMenuAfterLayout = false;
      // Bootstrap ignores hide() during its arrival transition. Honor an
      // actual early Back/Close request as soon as that same task is shown.
      if (deferredClose?.task === this.todo) {
        this.$nextTick(() => {
          if (this.todo === deferredClose.task && dialog.classList.contains("show") && !this.panelOpen)
            this.closeDetails(deferredClose.restoreFocus);
        });
        return;
      }
      // Bootstrap activates its focus trap at the end of the opening
      // animation. If the person already began editing, do not let that
      // initial focus on the modal root dismiss their live input.
      if (pending && (document.activeElement === dialog || returnMenu && document.activeElement === document.body) && dialog?.classList.contains("show") &&
          focus?.isConnected && dialog.contains(focus) && focus.getClientRects().length &&
          !focus.disabled && !focus.closest("[inert]")) {
        focus.focus({ preventScroll: true });
        this.queueTaskFieldVisibility();
      }
      this.restoreResponsiveRepeat();
      this.restoreResponsiveText();
    },
    entryFocusTransfer(event) {
      return this.mobileEntryPending && event?.relatedTarget === this.$refs.taskDialog;
    },
    cancelCalendarReveal() {
      this.calendarRevealPending = false;
      // A person explicitly scrolling as a tool closes takes precedence
      // over the saved reading position.
      this.extraToolRestorePending = null;
    },
    onTaskCalendarOpen(open) {
      this.calendarRevealPending = !!open && this.narrowTask;
      this.queueTaskFieldVisibility();
    },
    onTaskCalendarLayout() {
      if (!this.calendarRevealPending) { this.queueTaskFieldVisibility(); return; }
      this.calendarRevealPending = false;
      const body = this.$refs.taskDialog?.querySelector(".modal-body");
      const picker = body?.querySelector("#task-date-popup");
      const trigger = body?.querySelector(".planner-date-trigger[aria-expanded=true]");
      if (!this.narrowTask || !body || !picker?.getClientRects().length || !trigger ||
          !picker.contains(document.activeElement) || window.visualViewport?.scale > 1.01) {
        this.queueTaskFieldVisibility();
        return;
      }
      // After focusing the chosen day the calendar can still be cut off at
      // its footer on short touch screens. Reveal the whole picker whenever
      // it fits in the editor, rather than hiding Today/Tomorrow below it.
      const area = body.getBoundingClientRect(), viewport = window.visualViewport;
      const top = Math.max(area.top, viewport?.offsetTop ?? 0) + 8;
      const bottom = Math.min(area.bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight)) - 8;
      const panel = picker.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
      const available = bottom - top;
      if (panel.height > available) { this.queueTaskFieldVisibility(); return; }
      const first = panel.bottom - anchor.top <= available ? anchor.top : panel.top;
      const delta = first < top ? first - top : Math.max(0, panel.bottom - bottom);
      if (Math.abs(delta) > 2) body.scrollBy({ top: delta,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    },
    queueTaskFieldVisibility() {
      if (!this.trackingTaskViewport || this.taskViewportFrame != null) return;
      this.taskViewportFrame = requestAnimationFrame(() => {
        this.taskViewportFrame = null;
        if (!this.trackingTaskViewport || !this.narrowTask || window.visualViewport?.scale > 1.01) return;
        const body = this.$refs.taskDialog?.querySelector(".modal-body");
        const field = document.activeElement;
        if (!body?.contains(field) || !field.getClientRects().length) return;
        // Calendar dates and time controls also receive focus with preventScroll.
        // Keep keyboard navigation inside the visible editor, including when
        // the OS keyboard changes visualViewport but not the layout viewport.
        if (!field.matches("textarea,input:not([type=checkbox]):not([type=radio]),.planner-date button,.task-time-picker button")) return;
        const area = body.getBoundingClientRect(), rect = field.getBoundingClientRect();
        const top = area.top + 8, bottom = area.bottom - 8;
        // Scroll only the editor body, not the planner or visual viewport.
        // A tall textarea uses its own scrolling for the caret.
        if (rect.top < top || rect.height > bottom - top && rect.bottom > bottom) body.scrollTop += rect.top - top;
        else if (rect.bottom > bottom) body.scrollTop += rect.bottom - bottom;
      });
    },
    canShowPanel() {
      return canUseTaskPanel(this.fullscreenToDoModal);
    },
    currentTaskList() {
      const list = this.liveSelectedList;
      if (!Array.isArray(list) || !list.includes(this.todo)) return null;
      this.todoList = list;
      this.index = list.indexOf(this.todo);
      return list;
    },
    reconcileLiveTask() {
      if (this.movingTask || this.actionPending || this.rebindingTask || this.rebindingLiveList || this.editFailure ||
          this.closePending || this.navigationPending || taskUndoInProgress.value ||
          (!this.panelOpen && !this.$refs.taskDialog?.classList.contains("show"))) return;
      if (this.currentTaskList()) return;
      const list = this.liveSelectedList;
      const index = findLiveTaskIndex(list, this.todoList, this.todo);
      if (index < 0) {
        // The list was cleared/deleted or task identity is ambiguous. Never
        // save an obsolete list or hand a pending draft to a different task.
        this.newSubTask.text = "";
        this.clearSubtaskEditor();
        this.closeDetails(false);
        return;
      }
      // The parent matches the previous persisted record exactly; its child
      // at the same position is the same record, even if the UI proxy changed.
      // Carry the local draft separately instead of storing transient UI state.
      const editingIndex = this.todo.subTaskList?.indexOf(this.editingSubtask) ?? -1;
      const hadFocus = this.editingSubtask && document.activeElement === this.$refs[this.subtaskKey(this.editingSubtask) + "-edit"]?.[0];
      this.todoList = list;
      this.index = index;
      this.todo = list[index];
      if (editingIndex >= 0 && this.todo.subTaskList?.[editingIndex]) {
        this.editingSubtask = this.todo.subTaskList[editingIndex];
        if (hadFocus) this.focusSubtaskEditor(this.editingSubtask, false);
      } else this.clearSubtaskEditor();
      this.rebindingLiveList = true;
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: this.todo, index });
    },
    captureDragMoveDraft(event) {
      const request = event.detail, task = this.todo;
      if (request.task !== task || (!this.panelOpen && !this.$refs.taskDialog?.classList.contains("show"))) return;
      if (!this.currentTaskList() || this.actionPending || this.movingTask || this.undoDraftPending ||
          this.composingField || this.editFailure || this.closePending || this.navigationPending) {
        event.preventDefault();
        return;
      }
      const draft = taskEditorMoveDraft(task, {
        title: this.titleDraft, notes: this.notesDraft,
        editingIndex: task.subTaskList?.indexOf(this.editingSubtask) ?? -1,
        subtaskText: this.subtaskDraft, newSubtaskText: this.newSubTask.text,
      });
      if (JSON.stringify({ ...task, ...draft }) === JSON.stringify(task)) return;
      // Cross-list drag has the same save semantics as moving from the
      // editor. Keep its unsubmitted child/text drafts atomic with the move.
      request.draft = draft;
      this.actionPending = true;
      request.finish = committed => {
        this.actionPending = false;
        if (this.todo !== task) return;
        if (committed) {
          this.newSubTask.text = "";
          this.clearSubtaskEditor();
          this.$nextTick(() => this.reconcileLiveTask());
        } else this.moveError = true;
      };
    },
    captureUndoEditorDraft(event) {
      const request = event.detail;
      if ((!this.panelOpen && !this.$refs.taskDialog?.classList.contains("show")) ||
          request.listId !== this.todo?.listId) return;
      const task = this.todo, key = JSON.stringify(task);
      const list = this.currentTaskList();
      if (!list || this.actionPending || this.movingTask || this.composingField || this.editFailure || this.closePending) {
        event.preventDefault();
        return;
      }
      const patch = taskEditorMoveDraft(task, {
        title: this.titleDraft, notes: this.notesDraft,
        editingIndex: task.subTaskList?.indexOf(this.editingSubtask) ?? -1,
        subtaskText: this.subtaskDraft, newSubtaskText: this.newSubTask.text,
      });
      if (JSON.stringify({ ...task, ...patch }) === key) return;
      request.editor = { index: list.indexOf(task), signature: key, sourceSignature: JSON.stringify(list), patch };
      request.editorTask = task;
      // The snapshot is now part of the pending atomic undo. Do not send an
      // independent write from a blur, close or edit while it is in flight.
      this.undoDraftPending = true;
    },
    settleUndoEditorDraft(event) {
      const { previous, restored, index } = event.detail;
      if (this.todo !== previous || restored.listId !== previous.listId ||
          (!this.panelOpen && !this.$refs.taskDialog?.classList.contains("show"))) return;
      // The transaction saved this survivor's precise draft. Rebind to the
      // proven existing row, never the newly restored identical twin.
      this.clearSubtaskEditor();
      this.newSubTask.text = "";
      this.titleDraft = restored.text || "";
      this.notesDraft = restored.desc || "";
      this.rebindingTask = true;
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: restored, index });
    },
    async navigateTask(direction) {
      if (!this.narrowTask || this.navigationPending || this.actionPending || this.movingTask ||
          this.undoPending || this.composingField || this.editFailure || this.closePending || !this.currentTaskList()) return;
      const target = this.adjacentTasks[this.adjacentIndex + direction];
      if (!target) return;
      this.navigationPending = true;
      try {
        // Apply the same draft-commit behavior as Back, without closing the
        // modal or re-rendering the underlying list.
        this.saveTaskEdits();
        await pendingTaskCompletion(this.$store, this.todo.listId);
        if (this.editFailure) return;
        const list = this.currentTaskList();
        const index = list?.indexOf(target) ?? -1;
        if (index < 0) return;
        const originList = document.querySelector(".phone-tasks");
        const visibleList = originList?.dataset.taskListId === this.navigationListId;
        const origin = visibleList
          ? [...originList.querySelectorAll(`.phone-task-detail[data-task-index="${index}"]`)]
            .find(button => !!button.closest(".phone-completed") === !!target.checked &&
              !button.closest("[inert]") && button.getClientRects().length) : null;
        // The adjacent task may belong to a collapsed completed section.
        // Record its identity even without a rendered row; never return to
        // the previous task's pending neighbor after browsing another task.
        this.detailReturnFocus = origin || null;
        this.mobileDetailReturn = visibleList ? this.captureMobileDetailReturn(origin, target, originList) : null;
        this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: target, index });
        await this.$nextTick();
        const body = this.$refs.taskDialog?.querySelector(".modal-body");
        if (body) body.scrollTop = 0;
      } finally {
        this.navigationPending = false;
        if (this.editFailure) this.restoreEditFocus(true);
      }
    },
    panelTravelOffset(dialog = this.$refs.taskDialog) {
      const rect = dialog?.getBoundingClientRect(), parent = dialog?.parentElement?.getBoundingClientRect();
      if (!rect?.width || !parent) return 0;
      // The panel rests against its parent's right edge. Percentage remains
      // accurate even when the planner is zoomed or resized.
      const right = this.desktopTaskZoom > 1.01 ? window.innerWidth : parent.right;
      return Math.max(0, Math.min(100, (rect.right - right) / rect.width * 100));
    },
    openWideDetails(event) {
      const dialog = event.currentTarget;
      // Reverse an in-flight departure from the actual rendered position,
      // not from an abrupt new offscreen starting pose.
      if (this.panelLeaving) {
        const offset = this.panelTravelOffset(dialog);
        dialog.style.setProperty("--task-overlay-arrive-from", offset + "%");
        dialog.style.setProperty("--task-overlay-arrive-duration", Math.max(80, Math.round(285 * offset / 100)) + "ms");
      } else if (!this.panelOpen) {
        dialog.style.removeProperty("--task-overlay-arrive-from");
        dialog.style.removeProperty("--task-overlay-arrive-duration");
      }
      clearTimeout(this.panelLeaveTimer);
      this.panelLeaving = false;
      const origin = event.relatedTarget || document.activeElement;
      if (origin instanceof HTMLElement && !event.currentTarget.contains(origin)) this.detailReturnFocus = origin;
      this.suppressDetailFocus = false;
      this.mobileDetailReturn = this.narrowTask ? this.captureMobileDetailReturn(origin) : null;
      this.navigationListId = this.narrowTask && origin instanceof Element
        ? origin.closest(".phone-tasks")?.dataset.taskListId || null : null;
      this.mobileEntryPending = false;
      this.mobileEntryFocus = null;
      this.closeAfterArrival = null;
      this.modalArrivalPending = !this.canShowPanel();
      if (this.modalArrivalPending) {
        // A responsive drawer-to-modal conversion may be on a narrow
        // desktop window as well as a phone. Preserve a live menu trigger
        // or open schedule field through Bootstrap's final focus trap.
        this.mobileEntryPending = this.narrowTask || !!this.responsiveEntryFocus;
        this.mobileEntryFocus = this.responsiveEntryFocus || null;
        this.startTaskViewportTracking();
        return;
      }
      event.preventDefault();
      if (this.panelOpen) return;
      // Bootstrap leaves display:none inline after a normal modal closes.
      // The wide overlay uses CSS for visibility instead, so clear that
      // stale modal declaration when switching from a narrow layout.
      event.currentTarget.style.removeProperty("display");
      event.currentTarget.removeAttribute("aria-hidden");
      this.panelOpen = true;
      this.$nextTick(() => this.$refs.taskDialog?.focus({ preventScroll: true }));
    },
    captureMobileDetailReturn(origin, logicalTask = null, logicalSection = null) {
      const section = logicalSection || (origin instanceof Element && origin.closest(".phone-tasks"));
      const button = origin instanceof Element && origin.closest(".phone-task-detail");
      const id = section?.dataset.taskListId;
      const list = this.$store.getters.todoLists[id];
      const task = logicalTask || list?.[Number(button?.dataset.taskIndex)];
      if (!section || !Array.isArray(list) || !list.includes(task)) return null;
      const group = list.filter(row => !!row.checked === !!task.checked);
      const at = group.indexOf(task);
      const rect = button ? button.getBoundingClientRect() : null;
      const bottom = document.querySelector(".phone-bottom")?.getBoundingClientRect().top ?? window.innerHeight;
      return {
        id, previous: [...list], task, checked: !!task.checked,
        neighbors: [group[at + 1], group[at - 1]].filter(Boolean),
        // Preserve the on-screen position, not just a task index that may
        // point to a different record after completing, moving or deleting.
        top: rect && rect.top >= 8 && rect.bottom <= bottom - 8 ? rect.top : null,
      };
    },
    restoreMobileDetailReturn(request) {
      const section = document.querySelector(".phone-tasks");
      if (!section || section.dataset.taskListId !== request.id) return false;
      const list = this.$store.getters.todoLists[request.id];
      const usable = el => el?.isConnected && !el.disabled && !el.closest("[inert], details:not([open]) .phone-task") && el.getClientRects().length;
      const buttonFor = (task, checked) => {
        const index = findLiveTaskIndex(list, request.previous, task);
        if (index < 0 || !!list[index].checked !== checked) return null;
        // Outgoing animated rows can still have the same index. Only use
        // a live button in the intended completion group.
        return [...section.querySelectorAll(`.phone-task-detail[data-task-index="${index}"]`)]
          .find(button => !!button.closest(".phone-completed") === checked && usable(button));
      };
      const original = buttonFor(request.task, request.checked);
      const target = original || request.neighbors.map(task => buttonFor(task, request.checked)).find(Boolean) ||
        buttonFor(request.task, !request.checked) ||
        section.querySelector(".phone-completed summary") || section.querySelector(".phone-section-title h2");
      if (!usable(target)) return false;
      target.focus({ preventScroll: true });
      if (document.activeElement !== target) return false;
      const rect = target.getBoundingClientRect();
      const bottom = Math.min(window.innerHeight, document.querySelector(".phone-bottom")?.getBoundingClientRect().top ?? window.innerHeight) - 8;
      const maxTop = Math.max(8, bottom - rect.height);
      // An offscreen search/next task should be brought into view. Ordinary
      // Back, or a removed task with a surviving neighbor, stays at its old
      // reading position rather than scrolling to the top of the list.
      const top = request.top == null ? Math.max(8, Math.min(rect.top, maxTop))
        : Math.max(8, Math.min(request.top, maxTop));
      if (Math.abs(rect.top - top) > 1) window.scrollTo({ top: window.scrollY + rect.top - top, behavior: "instant" });
      return true;
    },
    returnDetailFocus(origin, mobileReturn = null) {
      this.$nextTick(() => {
        // A confirmation or another dialog may have taken over. Do not steal focus.
        if (this.panelOpen || document.querySelector(".modal.show, dialog[open]")) return;
        if (this.narrowTask && mobileReturn && this.restoreMobileDetailReturn(mobileReturn)) return;
        const list = document.getElementById("list" + this.todo?.listId);
        const candidates = [origin, document.querySelector(".phone-section-title h2"),
          list?.querySelector(".new-todo-input"), document.querySelector(".phone-add"), document.querySelector(".desktop-quick-add")];
        for (const el of candidates) {
          if (!el?.isConnected || el === document.body || el === document.documentElement ||
            !el.getClientRects().length || el.disabled || el.closest("[inert]")) continue;
          el.focus?.();
          if (document.activeElement === el) break;
        }
      });
    },
    onDetailsHidden(event) {
      if (event.target !== this.$refs.taskDialog) return;
      this.bootstrapShown = false;
      this.modalArrivalPending = false;
      this.closeAfterArrival = null;
      this.mobileEntryPending = false;
      this.mobileEntryFocus = null;
      this.stopTaskViewportTracking();
      this.endSubtaskDrag();
      const origin = this.detailReturnFocus;
      const restore = !this.suppressDetailFocus;
      const mobileReturn = this.mobileDetailReturn;
      this.mobileDetailReturn = null;
      this.detailReturnFocus = null;
      this.navigationListId = null;
      this.suppressDetailFocus = false;
      this.resetLayout();
      if (restore) this.returnDetailFocus(origin, mobileReturn);
    },
    onModalHide(event) {
      if (event.target !== this.$refs.taskDialog) return;
      if (this.allowDetailsHide) { this.bootstrapShown = false; return; }
      if (this.actionPending || this.undoDraftPending || this.closePending || this.editFailure) {
        event.preventDefault();
        return;
      }
      this.saveTaskEdits();
      const pending = pendingTaskCompletion(this.$store, this.todo?.listId);
      if (pending) {
        event.preventDefault();
        this.finishCloseAfterPending(pending, !this.suppressDetailFocus);
      } else this.bootstrapShown = false;
    },
    closeDetails(restoreFocus = true, animate = restoreFocus) {
      if (this.actionPending || this.undoDraftPending || this.closePending || this.editFailure) return false;
      this.saveTaskEdits();
      const pending = pendingTaskCompletion(this.$store, this.todo?.listId);
      return pending ? this.finishCloseAfterPending(pending, restoreFocus, animate) : this.finishCloseDetails(restoreFocus, animate);
    },
    async finishCloseAfterPending(pending, restoreFocus, animate = restoreFocus) {
      if (this.closePending) return false;
      const task = this.todo;
      this.closePending = true;
      try {
        await pending;
        if (this.editFailure || this.todo !== task) return false;
        return this.finishCloseDetails(restoreFocus, animate);
      } finally {
        this.closePending = false;
        if (this.editFailure) this.restoreEditFocus(true);
      }
    },
    finishCloseDetails(restoreFocus = true, animateDeparture = restoreFocus) {
      const dialog = this.$refs.taskDialog;
      if (!this.panelOpen) {
        if (this.modalArrivalPending) {
          this.closeAfterArrival = { task: this.todo, restoreFocus };
          return true;
        }
        this.suppressDetailFocus = !restoreFocus;
        this.allowDetailsHide = true;
        try { Modal.getInstance(dialog)?.hide(); }
        finally { this.allowDetailsHide = false; }
        return true;
      }
      const origin = this.detailReturnFocus;
      this.detailReturnFocus = null;
      const animate = animateDeparture && this.canShowPanel() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let duration = 245;
      if (animate) {
        // Closing before arrival finishes should not snap back to the edge.
        const offset = this.panelTravelOffset(dialog);
        duration = Math.max(80, Math.round(245 * (100 - offset) / 100));
        dialog.style.setProperty("--task-overlay-depart-from", offset + "%");
        dialog.style.setProperty("--task-overlay-depart-duration", duration + "ms");
      }
      this.panelLeaving = animate;
      this.panelOpen = false;
      if (dialog.contains(document.activeElement)) document.activeElement.blur();
      dialog.setAttribute("aria-hidden", "true");
      if (animate) {
        // Keep the existing content and blur in place throughout the exit.
        clearTimeout(this.panelLeaveTimer);
        this.panelLeaveTimer = setTimeout(() => {
          if (!this.panelLeaving) return;
          this.panelLeaving = false;
          this.resetLayout();
        }, duration + 10);
      } else this.resetLayout();
      if (restoreFocus) this.returnDetailFocus(origin);
      return true;
    },
    closeTaskMenuForLayout() {
      const menu = this.$refs.taskActions, trigger = this.$refs.taskMenu;
      if (!menu?.classList.contains("show") || !trigger) return false;
      const active = document.activeElement;
      const restore = menu.contains(active) || active === trigger || active === this.$refs.taskDialog || active === document.body;
      // Mobile-only menu entries may disappear during a breakpoint change.
      // Retire the anchored popup before changing its DOM or focus trap.
      Dropdown.getInstance(trigger)?.hide();
      if (restore && !trigger.disabled) {
        // Keep logical focus intent, not a DOM node that Vue may replace
        // while rebuilding the responsive header.
        this.returnMenuAfterLayout = true;
        trigger.focus({ preventScroll: true });
        this.$nextTick(() => {
          const dialog = this.$refs.taskDialog, next = this.$refs.taskMenu;
          if (next?.isConnected && !next.disabled &&
              (document.activeElement === dialog || document.activeElement === document.body)) next.focus({ preventScroll: true });
        });
      }
      return restore;
    },
    updatePanelViewport() {
      if (!this.panelOpen || this.canShowPanel()) return;
      const origin = this.detailReturnFocus, trigger = this.$refs.taskMenu;
      const returnMenuFocus = this.closeTaskMenuForLayout() || document.activeElement === trigger;
      const focused = document.activeElement;
      const editorFocus = focused instanceof HTMLElement &&
        (focused.closest("#task-schedule-content") || focused.matches(".new-sub-task input, .task-subtask-edit input, #task-title-field, #task-note-field")) &&
        this.$refs.taskDialog?.contains(focused) ? focused : null;
      const returnFocus = returnMenuFocus ? trigger : editorFocus;
      // Resizing changes presentation, not the open task or its draft.
      this.panelOpen = false;
      this.panelLeaving = false;
      this.$nextTick(() => {
        this.responsiveEntryFocus = returnFocus;
        try { Modal.getOrCreateInstance(this.$refs.taskDialog, { keyboard: false }).show(origin); }
        finally { this.responsiveEntryFocus = null; }
        if (returnFocus?.isConnected && !returnFocus.disabled && !returnFocus.closest("[inert]")) returnFocus.focus({ preventScroll: true });
      });
    },
    panelOutside(event) {
      // Only a genuine click in the left workspace's empty area dismisses the
      // inspector. Task cards, inputs, menus, the rail, and drag handles retain
      // their existing behavior.
      if (!this.panelOpen || this.actionPending || this.undoDraftPending || event.defaultPrevented || event.button !== 0 || !(event.target instanceof Element)) return;
      const target = event.target;
      if (!target.closest(".desktop-planner main") || this.$refs.taskDialog?.contains(target)) return;
      if (target.closest("button,a,input,textarea,label,select,summary,[role=button],[role=menuitem],[contenteditable=true],.task-pill,.inline-todo-item,.item-drop-zone,.weekly-to-do-header,.main-horizontal-divider,.divider-icons-container,.dropdown-menu")) return;
      if (document.querySelector(".modal.show, dialog[open]")) return;
      this.closeDetails();
    },
    beginComposition(event) { this.composingField = event.target; },
    endComposition(event) {
      if (this.composingField === event.target) this.composingField = null;
    },
    guardComposingKey(event) {
      if ((event.key === "Enter" || event.key === "Escape") &&
          (event.isComposing || event.keyCode === 229 || this.composingField === event.target)) {
        // Intercept before field shortcuts, form submission or drawer dismissal.
        event.preventDefault();
        event.stopPropagation();
      }
    },
    panelEscape(event) {
      if (!this.panelOpen || event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (document.querySelector(".modal.show, dialog[open], .dropdown-menu.show")) return;
      this.closeDetails();
    },
    taskMenuItems() {
      return [...(this.$refs.taskActions?.querySelectorAll('button[role="menuitem"]:not(:disabled)') || [])];
    },
    focusTaskMenuItem(index) {
      const items = this.taskMenuItems();
      if (!items.length || !this.$refs.taskActions?.classList.contains("show")) return;
      const item = items[(index + items.length) % items.length];
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    focusTaskMenuOnKeyboard(event) {
      // Bootstrap handles the actual toggle; focus after it updates the menu.
      if (event.detail === 0) this.$nextTick(() => this.focusTaskMenuItem(0));
    },
    onTaskMenuKey(event) {
      const menu = this.$refs.taskActions;
      const trigger = this.$refs.taskMenu;
      if (event.isComposing || !menu || !trigger ||
          (event.target !== trigger && !menu.contains(event.target))) return;
      const open = menu.classList.contains("show");
      // Bootstrap delegates arrows on document capture. Scope this earlier handler
      // to the task menu so its menu-button keyboard contract is consistent.
      if (!open) {
        if (event.target === trigger && ["ArrowDown", "ArrowUp"].includes(event.key)) {
          event.preventDefault(); event.stopPropagation();
          Dropdown.getOrCreateInstance(trigger).show();
          this.$nextTick(() => this.focusTaskMenuItem(event.key === "ArrowDown" ? 0 : this.taskMenuItems().length - 1));
        }
        return;
      }
      const items = this.taskMenuItems();
      const current = items.indexOf(document.activeElement);
      const index = { ArrowDown: current + 1, ArrowUp: current < 0 ? items.length - 1 : current - 1, Home: 0, End: items.length - 1 }[event.key];
      if (index !== undefined) {
        event.preventDefault(); event.stopPropagation();
        this.focusTaskMenuItem(index);
      } else if (event.key === "Escape" || event.key === "Tab") {
        event.stopPropagation();
        if (event.key === "Escape") event.preventDefault();
        Dropdown.getInstance(trigger)?.hide();
        trigger.focus({ preventScroll: true });
      }
    },
    duplicateAndClose() { return this.applyRowAction("duplicate"); },
    removeAndClose() { return this.applyRowAction("delete"); },
    updateTaskViewport() {
      const nextNarrow = this.taskViewport.matches;
      if (nextNarrow === this.narrowTask) return;
      const active = document.activeElement, dialog = this.$refs.taskDialog;
      const textField = active instanceof HTMLElement && dialog?.contains(active) &&
        active.matches("#task-title-field, #task-note-field") ? active : null;
      const priorText = this.responsiveText;
      const textTransfer = textField ? { task: this.todo, revision: this.editorRevision, id: textField.id,
        original: textField, start: textField.selectionStart, end: textField.selectionEnd,
        direction: textField.selectionDirection, scrollTop: textField.scrollTop, scrollLeft: textField.scrollLeft } :
        priorText?.task === this.todo && priorText?.revision === this.editorRevision ? priorText : null;
      this.responsiveText = textTransfer;
      this.$refs.noteEditor?.prepareLayout(nextNarrow, textTransfer?.id === "task-note-field");
      const repeat = this.narrowTask ? this.$refs.inlineRepeat : this.$refs.desktopRepeat;
      const draft = repeat?.captureLayoutDraft();
      const pending = this.responsiveRepeat;
      const transfer = draft ? { revision: this.editorRevision, task: this.todo, draft } :
        pending?.revision === this.editorRevision && pending?.task === this.todo ? pending : null;
      this.responsiveRepeat = transfer;
      // Adopt the class only after Bootstrap has actually made the normal
      // modal visible, even if its arrival animation has not finished yet.
      if (!this.panelOpen && this.$refs.taskDialog?.classList.contains("show")) this.bootstrapShown = true;
      const restoreMenuFocus = this.closeTaskMenuForLayout();
      const keepMenuEntryFocus = this.mobileEntryPending &&
        (restoreMenuFocus || document.activeElement === this.$refs.taskMenu);
      this.extraToolReturn = this.extraToolRestorePending = null;
      this.clearSubtaskMotion();
      // If the modal is still arriving, resizing must not discard the
      // trigger that will regain focus after its focus trap activates.
      this.mobileEntryPending = keepMenuEntryFocus;
      this.mobileEntryFocus = keepMenuEntryFocus ? this.$refs.taskMenu : null;
      this.cancelSubtaskPointerDrag();
      // A responsive change is not the user's request to commit or cancel
      // a field. Leave the actively edited draft in its existing model.
      if (!textTransfer) this.saveTextEdits();
      this.editingTitle = nextNarrow && textTransfer?.id === "task-title-field";
      this.extraTool = nextNarrow && transfer ? "repeat" : "";
      if (nextNarrow && !this.narrowTask) {
        const schedule = this.$refs.taskDialog?.querySelector("#task-schedule-content");
        const active = document.activeElement;
        // The wide editor shows Schedule by default. An in-progress picker
        // or focused field must not implicitly collapse it on the phone.
        if (schedule?.contains(active) || schedule?.querySelector('[aria-expanded="true"]')) this.scheduleOpen = true;
        // The desktop add-child field is always present; the phone must
        // reveal that same live editor before the layout changes.
        if (active === this.$refs.newSubTask || this.newSubTask.text) this.addingSubtask = true;
      }
      this.settleScheduleMotion();
      this.scheduleLeaving = false;
      this.narrowTask = nextNarrow;
      if (!this.narrowTask) this.stopTaskViewportTracking();
      else if (this.$refs.taskDialog?.classList.contains("show")) this.startTaskViewportTracking();
      this.sortingSubtasks = false;
      this.updatePanelViewport();
      if (transfer) this.$nextTick(this.restoreResponsiveRepeat);
      if (textTransfer) this.$nextTick(this.restoreResponsiveText);
    },
    textLayoutBlur(event) {
      const transfer = this.responsiveText;
      return !!transfer && transfer.task === this.todo && transfer.revision === this.editorRevision &&
        event?.type === "blur" && event.target?.id === transfer.id;
    },
    restoreResponsiveText() {
      const transfer = this.responsiveText, dialog = this.$refs.taskDialog;
      if (!transfer) return;
      if (transfer.task !== this.todo || transfer.revision !== this.editorRevision) { this.responsiveText = null; return; }
      const field = dialog?.querySelector("#" + transfer.id);
      if (!field?.getClientRects().length || (!this.panelOpen && !dialog.classList.contains("show"))) return;
      const active = document.activeElement;
      if (active !== field && active !== transfer.original && active !== dialog && active !== document.body &&
          dialog.contains(active) && !active.closest("[inert]")) {
        // A real focus choice before restoration wins over a pending layout.
        this.responsiveText = null;
        this.saveTextEdits();
        if (transfer.id === "task-title-field" && this.narrowTask) this.editingTitle = false;
        return;
      }
      field.focus({ preventScroll: true });
      if (transfer.start != null) field.setSelectionRange?.(transfer.start, transfer.end, transfer.direction || "none");
      field.scrollTop = transfer.scrollTop;
      field.scrollLeft = transfer.scrollLeft;
      this.queueTaskFieldVisibility();
      // Bootstrap's focus trap may activate after the initial visible
      // frame. Keep the transfer until that focus handoff has completed.
      if (!this.modalArrivalPending) this.responsiveText = null;
    },
    restoreResponsiveRepeat() {
      const transfer = this.responsiveRepeat;
      if (!transfer) return;
      if (transfer.revision !== this.editorRevision || transfer.task !== this.todo || !this.showingCalendar) { this.responsiveRepeat = null; return; }
      if (!this.panelOpen && (this.modalArrivalPending || !this.$refs.taskDialog?.classList.contains("show"))) return;
      const repeat = this.narrowTask ? this.$refs.inlineRepeat : this.$refs.desktopRepeat;
      if (!repeat) return;
      this.responsiveRepeat = null;
      repeat.restoreLayoutDraft(transfer.draft);
    },
    resetLayout() {
      this.responsiveRepeat = null;
      this.responsiveText = null;
      this.returnMenuAfterLayout = false;
      this.extraToolReturn = this.extraToolRestorePending = null;
      this.clearSubtaskMotion();
      this.mobileEntryFocus = null;
      this.cancelSubtaskPointerDrag();
      this.composingField = null;
      this.sortingSubtasks = false;
      this.endSubtaskDrag();
      this.$refs.taskClipboard?.dismiss();
      this.clearSubtaskEditor();
      this.settleScheduleMotion();
      this.editingTitle = this.addingSubtask = this.scheduleOpen = this.scheduleLeaving = this.calendarRevealPending = false;
      this.extraTool = "";
      this.$refs.taskDialog?.querySelectorAll('[data-bs-toggle="dropdown"]').forEach(
        trigger => Dropdown.getInstance(trigger)?.hide()
      );
    },
    retireSection(section) {
      section.inert = true;
      section.setAttribute("aria-hidden", "true");
    },
    openExtraTool(tool) {
      const closing = this.extraTool === tool;
      if (closing) { this.closeExtraTool(); return; }
      const body = this.$refs.taskDialog?.querySelector(".modal-body");
      if (!this.extraTool && this.narrowTask && body) {
        const pending = this.extraToolRestorePending;
        if (pending?.task === this.todo && pending.body === body) this.extraToolReturn = pending;
        else {
          const area = body.getBoundingClientRect();
          const anchor = [...body.querySelectorAll(".task-edit-row,.task-schedule-summary,.sub-task,.task-add-subtask,.task-note-summary")]
            .find(el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > area.top && r.top < area.bottom; });
          this.extraToolReturn = { task: this.todo, body, position: body.scrollTop, anchor,
            offset: anchor?.getBoundingClientRect().top - area.top };
        }
      }
      this.extraToolRestorePending = null;
      this.extraTool = tool;
      this.$nextTick(() => {
        if (this.extraTool !== tool || !body?.isConnected) return;
        this.$refs.extraToolClose?.focus({ preventScroll: true });
        // The toolbar is fixed, even far down the editor. Its newly opened
        // panel lives above the title, so reveal it within the body instead
        // of focusing an invisible control at a previous scroll position.
        if (this.narrowTask && body.scrollTop > 1 && !(window.visualViewport?.scale > 1.01)) {
          body.scrollTo({ top: 0, behavior: allowsMotion() ? "smooth" : "instant" });
        }
      });
    },
    closeExtraTool() {
      this.responsiveRepeat = null;
      if (this.extraTool) {
        this.$refs.taskMenu?.focus({ preventScroll: true });
        this.extraToolRestorePending = this.extraToolReturn;
        this.extraToolReturn = null;
      }
      this.extraTool = "";
    },
    restoreExtraToolPosition() {
      const request = this.extraToolRestorePending;
      if (this.extraTool || !request) return;
      this.extraToolRestorePending = null;
      const { task, body, position, anchor, offset } = request;
      if (!this.narrowTask || task !== this.todo || !body.isConnected ||
          !this.$refs.taskDialog?.classList.contains("show") || window.visualViewport?.scale > 1.01) return;
      // The panel has now left the layout. Restore the old visible row's
      // offset, so changing a color or schedule doesn't lose one's place.
      const target = anchor?.isConnected && body.contains(anchor) && Number.isFinite(offset)
        ? body.scrollTop + anchor.getBoundingClientRect().top - body.getBoundingClientRect().top - offset
        : position;
      if (Math.abs(body.scrollTop - target) > 1)
        body.scrollTo({ top: Math.max(0, target), behavior: allowsMotion() ? "smooth" : "instant" });
    },
    clearSchedulePaint(el) {
      for (const name of ["height", "opacity", "translate", "overflow"]) el.style.removeProperty(name);
    },
    settleScheduleMotion() {
      this.scheduleMotion?.finish();
      this.schedulePaintOrigin = null;
    },
    captureScheduleMotion() {
      const el = this.$refs.scheduleContent;
      this.schedulePaintOrigin = null;
      if (!el?.getClientRects().length || getComputedStyle(el).display === "none") return;
      const css = getComputedStyle(el);
      const height = parseFloat(css.height) || 0, opacity = Number(css.opacity);
      const y = parseFloat(css.translate.split(" ")[1]) || 0;
      this.schedulePaintOrigin = {el, height, opacity, y};
      // Preserve the exact live frame before changing the disclosure state.
      // This avoids the old CSS transition running in the wrong direction
      // while Vue waits for another frame to apply its transition classes.
      el.style.height = height + "px";
      el.style.opacity = String(opacity);
      el.style.translate = "0px " + y + "px";
      el.style.overflow = "clip";
      const record = this.scheduleMotion;
      this.scheduleMotion = null;
      record?.animations.forEach(animation => animation.cancel());
    },
    enterSchedule(el, done) { this.animateSchedule(el, true, done); },
    leaveSchedule(el, done) { this.animateSchedule(el, false, done); },
    animateSchedule(el, open, done) {
      const origin = this.schedulePaintOrigin?.el === el ? this.schedulePaintOrigin : null;
      this.schedulePaintOrigin = null;
      const previous = this.scheduleMotion;
      this.scheduleMotion = null;
      previous?.animations.forEach(animation => animation.cancel());
      this.clearSchedulePaint(el);
      // Desktop remains an always-present, immediately laid-out section.
      // A hidden v-show shell can be removed without a duplicate leave.
      if (!this.narrowTask || !allowsMotion() || typeof el.animate !== "function" ||
          !el.getClientRects().length || (!open && getComputedStyle(el).display === "none")) { done(); return; }
      const css = getComputedStyle(el);
      const full = parseFloat(css.height) || 0;
      if (!full) { done(); return; }
      const from = origin || (open ? {height: 0, opacity: 0, y: -4} : {height: full, opacity: 1, y: 0});
      const to = open ? {height: full, opacity: 1, y: 0} : {height: 0, opacity: 0, y: -4};
      const standard = css.getPropertyValue("--motion-standard").trim() || "cubic-bezier(.2,0,0,1)";
      const fade = css.getPropertyValue("--menu-opacity").trim() || "ease";
      el.style.height = from.height + "px";
      el.style.opacity = String(from.opacity);
      el.style.translate = "0px " + from.y + "px";
      el.style.overflow = "clip";
      const run = (frames, duration, easing) => el.animate(frames, {duration: Math.max(40, duration), easing, fill: "both"});
      const animations = [
        run([{height: from.height + "px"}, {height: to.height + "px"}],
          250 * Math.min(1, Math.abs(to.height - from.height) / Math.max(full, from.height, 1)), standard),
        run([{opacity: from.opacity}, {opacity: to.opacity}], 175 * Math.abs(to.opacity - from.opacity), fade),
        run([{translate: "0px " + from.y + "px"}, {translate: "0px " + to.y + "px"}], 220 * Math.abs(to.y - from.y) / 4, standard),
      ];
      const record = {el, animations, finish: () => {
        if (this.scheduleMotion !== record) return;
        this.scheduleMotion = null;
        done();
        animations.forEach(animation => animation.cancel());
        this.clearSchedulePaint(el);
      }};
      this.scheduleMotion = record;
      Promise.allSettled(animations.map(animation => animation.finished)).then(record.finish);
    },
    toggleSchedule() {
      this.captureScheduleMotion();
      if (this.scheduleOpen) this.$refs.scheduleTrigger?.focus({ preventScroll: true });
      // Keep the retiring shell until the leave finishes. A quick reversal
      // continues from the rendered height rather than mounting at zero.
      this.scheduleLeaving = this.scheduleOpen;
      this.scheduleOpen = !this.scheduleOpen;
    },
    finishScheduleLeave() {
      if (!this.scheduleOpen) this.scheduleLeaving = false;
    },
    beginTitle() {
      this.editingTitle = true;
      this.$nextTick(() => this.$refs.taskTitleInput?.focus());
    },
    finishTitle(event) {
      if (this.entryFocusTransfer(event) || this.textLayoutBlur(event)) return;
      this.saveTextEdits();
      this.editingTitle = false;
    },
    returnTitleFocus() {
      this.$nextTick(() => this.$refs.taskTitleButton?.focus({ preventScroll: true }));
    },
    cancelTitle(event) {
      if (event.isComposing) { event.stopPropagation(); return; }
      if (!this.narrowTask && this.titleDraft === (this.todo.text || "")) return;
      event.preventDefault();
      event.stopPropagation();
      this.titleDraft = this.todo.text || "";
      if (this.narrowTask) {
        this.editingTitle = false;
        this.returnTitleFocus();
      }
    },
    beginSubtask() {
      this.addingSubtask = true;
      this.$nextTick(() => this.$refs.newSubTask?.focus());
    },
    openSubtaskText(event, task) {
      if (!this.sortingSubtasks && !event.target.closest("a")) this.editSubTask(task);
    },
    updateSubtaskDraft(task, event) {
      if (this.editingSubtask === task) this.subtaskDraft = event.target.value;
    },
    leaveSubtaskEditor(event, task) {
      if (this.entryFocusTransfer(event)) return;
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) this.doneEditSubTask(task);
    },
    clearSubtaskEditor() {
      this.editingSubtask = null;
      this.subtaskDraft = "";
    },
    removeMobileSubtask(task) {
      this.removeSubTask(task);
      this.$nextTick(() => this.$refs.taskDialog?.focus());
    },
    removeSubTask(task) {
      if (!this.currentTaskList()) return;
      const index = this.todo.subTaskList.indexOf(task);
      if (index < 0) return;
      if (this.editingSubtask === task) this.clearSubtaskEditor();
      this.editTaskFields(["subTaskList"], () => this.todo.subTaskList.splice(index, 1));
      if (this.todo.subTaskList.length < 2) this.sortingSubtasks = false;
    },
    saveTaskEdits(event) {
      if (this.undoDraftPending) { event?.preventDefault?.(); return; }
      if (this.actionPending) return;
      this.saveTextEdits();
      this.doneEditSubTask(this.editingSubtask);
      this.addSubTask();
    },
    submitSubtask(event) {
      if (this.actionPending || this.composingField && event.target?.contains(this.composingField)) return;
      if (this.narrowTask && !this.newSubTask.text.trim()) {
        // Empty input switches the same trailing action to Done: no new row
        // or second button is needed to dismiss consecutive entry on touch.
        this.newSubTask.text = "";
        this.addingSubtask = false;
        this.$nextTick(() => this.$refs.addSubtaskButton?.focus({ preventScroll: true }));
        return;
      }
      this.addSubTask(event);
      if (this.narrowTask && !this.newSubTask.text) {
        this.$nextTick(() => this.$refs.newSubTask?.focus({ preventScroll: true }));
      }
    },
    addSubTask(event) {
      if (event && this.composingField && event.target?.contains(this.composingField)) return;
      const text = this.newSubTask.text.trim();
      if (!text || this.actionPending || this.undoDraftPending || !this.currentTaskList()) return;
      this.editTaskFields(["subTaskList"], () => this.todo.subTaskList.push({ text, checked: false, editing: false }));
      this.newSubTask.text = "";
    },
    cancelAddSubTask(event) {
      if (event.isComposing) { event.stopPropagation(); return; }
      if (!this.narrowTask && !this.newSubTask.text) return;
      event.stopPropagation();
      event.preventDefault();
      this.newSubTask.text = "";
      if (this.narrowTask) {
        this.addingSubtask = false;
        this.$nextTick(() => this.$refs.addSubtaskButton?.focus({ preventScroll: true }));
      }
    },
    focusSubtaskEditor(task, select = true) {
      const key = this.subtaskKey(task) + "-edit";
      this.$nextTick(() => {
        const input = this.$refs[key]?.[0];
        if (this.editingSubtask !== task || !this.todo.subTaskList.includes(task) || !input) return;
        input.focus({ preventScroll: true });
        if (select) input.select();
      });
    },
    editSubTask(task) {
      if (!this.currentTaskList() || !this.todo.subTaskList.includes(task)) return;
      if (this.editingSubtask && this.editingSubtask !== task) this.doneEditSubTask(this.editingSubtask);
      this.editingSubtask = task;
      this.subtaskDraft = task.text || "";
      this.focusSubtaskEditor(task);
    },
    doneEditSubTask(task) {
      if (this.actionPending || this.undoDraftPending || !task || this.editingSubtask !== task) return;
      const text = this.subtaskDraft.trim();
      this.clearSubtaskEditor();
      if (!this.currentTaskList() || !this.todo.subTaskList.includes(task) || !text || text === task.text) return;
      this.editTaskFields(["subTaskList"], () => { task.text = text; });
    },
    focusSubtaskRow(task) {
      const key = this.subtaskKey(task);
      this.$nextTick(() => {
        // Only bring focus back to the original row on keyboard commit/cancel.
        const input = document.getElementById(key);
        if (this.$refs.taskDialog?.contains(input) && input.getClientRects().length) input.focus({ preventScroll: true });
      });
    },
    finishSubTask(event, task) {
      if (event.isComposing || this.editingSubtask !== task) return;
      event.preventDefault();
      this.doneEditSubTask(task);
      this.focusSubtaskRow(task);
    },
    cancelEditSubTask(event, task) {
      if (event.isComposing || this.editingSubtask !== task) return;
      event.preventDefault();
      this.clearSubtaskEditor();
      this.focusSubtaskRow(task);
    },
    commitTitle(event) {
      if (event.isComposing) return;
      event.preventDefault();
      this.saveTextEdits();
      if (this.narrowTask) {
        this.editingTitle = false;
        this.returnTitleFocus();
      } else {
        // Keep a keyboard user in the editor instead of dropping focus to body.
        event.currentTarget.focus({ preventScroll: true });
      }
    },
    saveTextEdits(event) {
      if (event?.type === "blur" && (this.entryFocusTransfer(event) || this.textLayoutBlur(event))) return;
      if (this.actionPending || this.undoDraftPending || !this.currentTaskList() || !this.todo?.listId) return;
      const name = this.titleDraft.replace(/[\r\n]+/g, " ").trim() || this.todo.text || "";
      const notes = this.notesDraft;
      if (this.todo.text !== name || this.todo.desc !== notes) {
        this.editTaskFields(["text", "desc"], () => {
          this.todo.text = name;
          this.todo.desc = notes;
        });
      }
      this.titleDraft = name;
    },
    toggleSubtaskSort() {
      if (this.actionPending || this.movingTask || this.undoPending || this.composingField || this.editFailure) return;
      this.cancelSubtaskPointerDrag();
      this.doneEditSubTask(this.editingSubtask);
      if (!this.sortingSubtasks && this.narrowTask && this.addingSubtask) {
        // Leaving the add editor follows the existing close/navigation
        // draft convention. Finish any nonempty child, hide the keyboard,
        // and keep the sorting surface free of unrelated add controls.
        this.addSubTask();
        if (this.newSubTask.text.trim()) return;
        this.newSubTask.text = "";
        this.addingSubtask = false;
      }
      this.sortingSubtasks = !this.sortingSubtasks;
    },
    exitSubtaskSort(event) {
      if (!this.sortingSubtasks) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.actionPending || this.movingTask || this.undoPending) return;
      if (this.subtaskPointerController?.active) { this.cancelSubtaskPointerDrag(); return; }
      this.sortingSubtasks = false;
      this.$nextTick(() => this.$refs.subtaskSortToggle?.focus({ preventScroll: true }));
    },
    async moveSubtask(child, direction, event) {
      const children = this.todo.subTaskList;
      const index = children?.indexOf(child) ?? -1;
      if (index < 0 || this.actionPending || this.movingTask || this.undoPending || !this.sortingSubtasks || this.subtaskPointerController?.active) return;
      const anchor = children[index + direction];
      if (!anchor) return;
      const control = event?.currentTarget;
      const restoreFocus = control && document.activeElement === control;
      await this.reorderSubtasks(child, anchor);
      await this.$nextTick();
      // Moving a focused row can detach/reinsert its DOM. Restore focus only
      // when the browser lost it, not when the user has already moved elsewhere.
      if (restoreFocus && control.isConnected && this.sortingSubtasks &&
          (document.activeElement === document.body || document.activeElement === this.$refs.taskDialog)) {
        control.focus({ preventScroll: true });
      }
    },
    startSubtaskPointerDrag(event, task) {
      if (allowsMotion() && this.subtaskMotionAnimations?.size) return;
      this.subtaskPointerController?.start(event, task);
    },
    moveSubtaskPointerDrag(event) { this.subtaskPointerController?.move(event); },
    finishSubtaskPointerDrag(event) { return this.subtaskPointerController?.finish(event); },
    cancelSubtaskPointerDrag(event) { return this.subtaskPointerController?.cancel(event); },
    cancelSubtaskMultiTouch(event) { if (event.touches.length !== 1) this.cancelSubtaskPointerDrag(); },
    subtaskPointerBounds() {
      const body = this.$refs.taskDialog?.querySelector(".modal-body")?.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = Math.max(0, body?.top ?? 0, viewport?.offsetTop ?? 0) + 4;
      const bottom = Math.min(innerHeight, body?.bottom ?? innerHeight,
        (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight)) - 4;
      return { top, bottom };
    },
    async dropSubtaskPointer(child, anchor, after, origin) {
      const parent = this.todo, restoreFocus = document.activeElement === origin;
      await this.reorderSubtasks(child, anchor, after);
      await this.$nextTick();
      if (restoreFocus && parent === this.todo && this.sortingSubtasks && origin?.isConnected &&
          (document.activeElement === document.body || document.activeElement === this.$refs.taskDialog)) {
        origin.focus({ preventScroll: true });
      }
    },
    startDrag(event, task) {
      if (this.actionPending || this.movingTask || !this.currentTaskList() ||
          !this.todo.subTaskList.includes(task)) { event.preventDefault(); return; }
      this.draggedSubtask = task;
      this.draggedParent = this.todo;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-weektodo-subtask", this.subtaskKey(task));
    },
    endSubtaskDrag() {
      this.cancelSubtaskPointerDrag();
      this.draggedSubtask = null;
      this.draggedParent = null;
      this.$refs.taskDialog?.querySelectorAll(".drag-hover").forEach(el => el.classList.remove("drag-hover"));
    },
    onDragenter(event) {
      if (this.draggedSubtask && this.draggedParent === this.todo) event.currentTarget.classList.add("drag-hover");
    },
    onDragleave(event) {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove("drag-hover");
    },
    async onDrop(event, anchor) {
      const task = this.todo, dragged = this.draggedSubtask, parent = this.draggedParent;
      const token = event.dataTransfer.getData("application/x-weektodo-subtask");
      this.endSubtaskDrag();
      if (this.actionPending || this.movingTask || !dragged || parent !== task ||
          token !== this.subtaskKey(dragged)) return;
      return this.reorderSubtasks(dragged, anchor);
    },
    async reorderSubtasks(dragged, anchor, after = null, offerUndo = this.narrowTask) {
      if (this.actionPending || this.movingTask || this.undoPending || this.editFailure || this.closePending) return;
      const task = this.todo, list = this.currentTaskList(), children = task.subTaskList;
      const fromIndex = children?.indexOf(dragged) ?? -1, anchorIndex = children?.indexOf(anchor) ?? -1;
      const toIndex = after === null ? anchorIndex : reorderDestination(fromIndex, anchorIndex, after);
      if (!list || fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
      const id = task.listId, before = taskPosition(list, list.indexOf(task));
      if (!before) return;
      const sourceSignature = JSON.stringify(list);
      this.actionPending = true;
      this.moveError = false;
      try {
        await pendingTaskCompletion(this.$store, id);
        const saved = await toDoListRepository.applyRowAction(id, before, "reorder-subtasks", {
          sourceSignature, fromIndex, toIndex,
        });
        const current = this.$store.getters.todoLists[id];
        const merged = reuseUnchangedTaskRows(current, saved.list);
        // Match the exact successful row and retain its actual child
        // objects, so the drawer stays open without rebuilding controls.
        let motion = null;
        if (current?.includes(task) && JSON.stringify(task) === JSON.stringify(before.before)) {
          motion = this.captureSubtaskMotion();
          children.splice(toIndex, 0, children.splice(fromIndex, 1)[0]);
          merged[saved.index] = task;
        }
        this.$store.commit("loadTodoLists",{todoListId:id,todoList:merged});
        notifications.refreshDayNotifications(this,id);
        this.currentTaskList();
        if (offerUndo) offerSubtaskOrderUndo(this, id, this.$store.getters.todoLists[id][saved.index], fromIndex, toIndex);
        if (motion) this.$nextTick(() => this.playSubtaskMotion(task, motion));
      } catch { this.moveError = true; }
      finally { this.actionPending = false; this.$nextTick(this.reconcileLiveTask); }
    },
    subtaskKey(task) {
      if (!this.subtaskKeys.has(task)) this.subtaskKeys.set(task, "detail-subtask-" + ++nextDetailSubtaskKey);
      return this.subtaskKeys.get(task);
    },
    clearSubtaskMotion() {
      const animations = this.subtaskMotionAnimations;
      animations?.forEach(animation => animation.cancel());
      animations?.clear();
    },
    captureSubtaskMotion() {
      if (!this.narrowTask || !allowsMotion()) return null;
      const body = this.$refs.taskDialog?.querySelector(".modal-body");
      const list = body?.querySelector(".sub-tasks");
      if (!body || !list) return null;
      const area = body.getBoundingClientRect();
      const rows = new Map();
      for (const row of list.children) {
        if (!row.animate) continue;
        const r = row.getBoundingClientRect();
        if (r.bottom > area.top && r.top < area.bottom)
          rows.set(row, r.top - area.top + body.scrollTop);
      }
      // A repeated keyboard completion may arrive mid-flight. Begin its new
      // move at the actual visible position, never a stale transform.
      this.clearSubtaskMotion();
      return { body, list, rows };
    },
    playSubtaskMotion(task, snapshot) {
      if (!snapshot || this.todo !== task || !this.narrowTask || !allowsMotion() ||
          !snapshot.list.isConnected || !this.$refs.taskDialog?.classList.contains("show")) return;
      const { body, list, rows } = snapshot, area = body.getBoundingClientRect();
      for (const [row, start] of rows) {
        if (row.parentElement !== list) continue;
        const r = row.getBoundingClientRect();
        if (r.top >= area.bottom || r.bottom <= area.top) continue;
        const delta = start - (r.top - area.top + body.scrollTop);
        if (Math.abs(delta) < 1) continue;
        const animation = row.animate([{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }],
          { duration: 220, easing: "linear" });
        this.subtaskMotionAnimations.set(row, animation);
        const finish = () => {
          if (this.subtaskMotionAnimations.get(row) === animation) this.subtaskMotionAnimations.delete(row);
        };
        animation.onfinish = animation.oncancel = finish;
      }
    },
    guardSubtaskMotionClick(event) {
      // The old checkbox coordinate can now belong to a different child.
      // Guard pointer clicks only during the actual visible movement;
      // keyboard activation, scrolling and the surrounding controls remain live.
      if (!event.detail || !allowsMotion() || !this.subtaskMotionAnimations?.size ||
          !event.target?.closest(".task-subtask-row")) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onSubtaskCheckbox(subtask, event) {
      const origin = event.currentTarget;
      const task = this.todo;
      const list = task.subTaskList;
      const index = list?.indexOf(subtask) ?? -1;
      const tasks = this.currentTaskList();
      if (!tasks || index < 0 || this.actionPending || this.movingTask || this.editFailure || this.closePending || taskUndoInProgress.value) {
        origin.checked = !!subtask.checked;
        return;
      }
      const before = taskPosition(tasks, tasks.indexOf(task));
      const sourceSignature = JSON.stringify(tasks);
      const motion = origin.checked && this.moveSubtaskToBotttom && index < list.length - 1
        ? this.captureSubtaskMotion() : null;
      const childrenBefore = [...list];
      const restoreChildren = () => {
        this.clearSubtaskMotion();
        const saved = before.before.subTaskList;
        childrenBefore.forEach((child,i) => { child.checked = saved[i].checked; });
        list.splice(0,list.length,...childrenBefore);
      };
      const keyboard = document.activeElement === origin && origin.matches(":focus-visible");
      subtask.checked = origin.checked;
      let next = subtask;
      if (subtask.checked) {
        completionCue(origin, false, task);
        if (this.moveSubtaskToBotttom) {
          next = list.slice(index + 1).find(child => !child.checked) ||
            list.slice(0, index).reverse().find(child => !child.checked) || subtask;
          list.push(list.splice(index, 1)[0]);
        }
      }
      // A completion is immediate and bound to its actual object. The
      // explicit edit action stays separate, so rapid completions cannot
      // trigger a delayed edit or persist the wrong child after reordering.
      const childChange = { index, checked: !!subtask.checked, moveToBottom: this.moveSubtaskToBotttom };
      if (shouldCompleteParent(task, subtask)) {
        this.$store.commit("checkTodo", { toDoListId: task.listId, index: before.index });
        this.applyTaskCheckbox(origin, before, sourceSignature, childChange, restoreChildren);
      } else {
        persistQuickCompletion(this,task.listId,before,sourceSignature,this.$store.getters.config,this.rebindUndoTask,childChange,restoreChildren);
      }
      if (keyboard) {
        const key = this.subtaskKey(next);
        this.$nextTick(() => {
          // Don't steal focus if it has already moved to another control.
          if (![origin, document.body].includes(document.activeElement)) return;
          const target = document.getElementById(key);
          if (this.$refs.taskDialog?.contains(target) && target.getClientRects().length) {
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        });
      }
      if (motion) this.$nextTick(() => this.playSubtaskMotion(task, motion));
    },
    onTaskCheckbox(event) {
      if (this.editFailure || this.closePending) { event.target.checked = !!this.todo.checked; return; }
      this.saveTextEdits();
      const task = this.todo;
      const listId = task.listId;
      const tasks = this.$store.getters.todoLists[listId];
      const index = tasks?.indexOf(task) ?? -1;
      const before = taskPosition(tasks, index);
      if (!before || this.actionPending || this.movingTask || taskUndoInProgress.value) {
        event.target.checked = !!task.checked;
        return;
      }
      const sourceSignature = JSON.stringify(tasks);
      task.checked = event.target.checked;
      this.applyTaskCheckbox(event.target, before, sourceSignature);
    },
    applyTaskCheckbox(origin, before, sourceSignature, childChange, restoreChildren) {
      const task = before.task;
      const listId = task.listId;
      const index = before.index;
      const tasks = this.$store.getters.todoLists[listId];
      if (task.checked) {
        markTaskStrike(task);
        completionCue(origin, false, task);
        if (this.$store.getters.config.moveCompletedTaskToBottom) {
          this.$store.commit("moveTodoToEnd", { toDoListId: listId, index });
        }
      }
      const config = this.$store.getters.config;
      if (config.autoReorderTasks) tasksHelper.reorderTasksList(tasks);
      persistQuickCompletion(this, listId, before, sourceSignature, config, this.rebindUndoTask, childChange, restoreChildren);
      this.index = this.todoList.indexOf(task);
      celebrateToday({
        enabled: this.$store.getters.config.dailyConfetti,
        listId, tasks, task, wasChecked: before.before.checked,
      });
    },
    rebindUndoTask(previous, restored, index) {
      if (this.todo !== previous || (!this.panelOpen && !this.$refs.taskDialog.classList.contains("show"))) return;
      this.rebindingTask = true;
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: restored, index });
    },
    restoreEditFocus(force = false) {
      this.$nextTick(() => {
        const dialog = this.$refs.taskDialog;
        if (!dialog || (!this.panelOpen && !dialog.classList.contains("show")) || this.closePending || this.navigationPending) return;
        const active = document.activeElement;
        const actionable = node => node?.matches?.("button,input,textarea,select,a[href]") &&
          !node.disabled && !node.closest("[inert]") && node.getClientRects().length;
        // Do not steal focus from another deliberate edit or interaction.
        if (actionable(active) && (dialog.contains(active) || !force)) return;
        const target = this.editFailure ? this.$refs.editRetry : this.$refs.closeModal;
        if (actionable(target)) target.focus({ preventScroll: true });
      });
    },
    onEditFailure(task, before, sourceSignature, reorder) {
      if (this.todo !== task) return;
      if (!this.editFailure) this.editFailure = { task, before, sourceSignature, reorder };
      this.moveError = false;
      this.restoreEditFocus();
    },
    async retryFailedEdit() {
      const failure = this.editFailure, task = this.todo;
      if (!failure || failure.task !== task || this.closePending) return;
      // Flush any further typed fields only into the visibly unsaved draft.
      this.saveTaskEdits();
      const fields = ["text", "desc", "subTaskList", "color", "time", "alarm", "repeatingEvent"];
      const patch = Object.fromEntries(fields.filter(key => JSON.stringify(task[key]) !== JSON.stringify(failure.before.before[key]))
        .map(key => [key, task[key]]));
      if (!Object.keys(patch).length) return;
      this.closePending = true;
      try {
        const saved = await persistQuickEdit(this, task.listId, failure.before, failure.sourceSignature, patch, failure.reorder);
        if (saved && this.todo === task) this.editFailure = null;
      } finally {
        this.closePending = false;
        this.restoreEditFocus(true);
      }
    },
    async discardFailedEdit() {
      const failure = this.editFailure, task = this.todo;
      if (!failure || failure.task !== task || this.closePending) return;
      this.closePending = true;
      try {
        const id = task.listId;
        await pendingTaskCompletion(this.$store, id);
        const before = JSON.stringify(this.$store.getters.todoLists[id]);
        const fresh = await withDb(db => readStoredTaskList(db, id));
        if (this.todo !== task || JSON.stringify(this.$store.getters.todoLists[id]) !== before) return;
        const lists = isSearchDay(id) ? null : customToDoListIdsRepository.load();
        if (lists && !lists.some(list => list.listId === id)) this.$emit("missing-list", id, lists);
        else this.$store.commit("loadTodoLists", { todoListId: id, todoList: reuseUnchangedTaskRows(this.$store.getters.todoLists[id], fresh || []) });
        this.editFailure = null;
        this.newSubTask.text = "";
        this.clearSubtaskEditor();
        this.finishCloseDetails();
      } catch { this.moveError = true; }
      finally { this.closePending = false; }
    },
    editTaskFields(fields, mutate, reorder = false) {
      const list = this.currentTaskList(), task = this.todo;
      // A conflicting editor remains available to copy the draft, but no
      // further change may silently write back to the stale task.
      if (this.editFailure?.task === task) { mutate(); return; }
      const before = taskPosition(list, list?.indexOf(task) ?? -1);
      if (!before) return;
      const sourceSignature = JSON.stringify(list);
      mutate();
      const draft = Object.fromEntries(fields.filter(key => JSON.stringify(task[key]) !== JSON.stringify(before.before[key]))
        .map(key => [key, task[key]]));
      if (!Object.keys(draft).length) return;
      const sort = reorder && this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined;
      sort?.(list);
      return persistQuickEdit(this, task.listId, before, sourceSignature, draft, sort);
    },
    getCListOptions: function () {
      this.cListOptions = this.$store.getters.cTodoListIds;
    },
    chooseTaskDestination(value) {
      if (this.movingTask || this.actionPending || this.editFailure || this.closePending) return;
      if (value === "date:") {
        this.showingCalendar = true;
        // Choosing the calendar only reveals the date picker; it does not move the task.
        return;
      }
      if (!value.startsWith("list:")) return;
      const id = value.slice(5);
      if (!this.cListOptions.some(list => list.listId === id)) return;
      this.showingCalendar = false;
      this.pickedCList = id;
    },
    relativeTaskDate(offset) { return moment().add(offset, "day").format("YYYYMMDD"); },
    moveToRelativeDate(offset) {
      if (!(this.showCal || this.showingCalendar) || this.todo.repeatingEvent || this.movingTask || this.actionPending) return;
      return this.moveToTodoList(this.relativeTaskDate(offset));
    },
    async moveToTodoList(newListId) {
      const task = this.todo;
      const oldId = task?.listId;
      if (this.movingTask || this.actionPending || this.editFailure || this.closePending || !newListId || newListId === "Invalid date" || !oldId || newListId === oldId) return;
      const lists = this.$store.getters.todoLists;
      const original = lists[oldId];
      const before = taskPosition(original, original?.indexOf(task) ?? -1);
      if (!before) return;
      const draft = taskEditorMoveDraft(task, {
        title: this.titleDraft, notes: this.notesDraft,
        editingIndex: task.subTaskList?.indexOf(this.editingSubtask) ?? -1,
        subtaskText: this.subtaskDraft, newSubtaskText: this.newSubTask.text,
      });
      const sourceSignature = JSON.stringify(original);
      this.movingTask = true;
      this.moveError = false;
      try {
        await Promise.all([pendingTaskCompletion(this.$store, oldId), pendingTaskCompletion(this.$store, newListId)]);
        const saved = await toDoListRepository.move(oldId, newListId, before, {
          sourceSignature,
          draft,
          reorder: this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
        });
        this.$store.commit("loadTodoLists", { todoListId: oldId, todoList: saved.source });
        this.$store.commit("loadTodoLists", { todoListId: newListId, todoList: saved.target });
        notifications.refreshDayNotifications(this, oldId);
        notifications.refreshDayNotifications(this, newListId);
        const moved = lists[newListId][saved.index];
        if (this.todo === task) {
          this.clearSubtaskEditor();
          this.rebindingTask = true;
          this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: moved, index: saved.index });
        }
        offerTaskUndo(this, "moved", saved.before, oldId, newListId, moved, this.rebindUndoTask);
      } catch {
        if (this.todo === task) {
          this.moveError = true;
          if (!moment(newListId, "YYYYMMDD", true).isValid()) {
            try {
              const lists = customToDoListIdsRepository.load();
              if (!lists.some(list => list.listId === newListId)) {
                this.moveError = "destinationUnavailable";
                this.$emit("missing-list", newListId, lists);
                this.cListOptions = this.$store.getters.cTodoListIds;
              }
            } catch { /* A read failure is not confirmation of deletion. */ }
          }
          this.loadingView = true;
          this.showingCalendar = moment(oldId, "YYYYMMDD", true).isValid();
          this.pickedDate = this.showingCalendar ? moment(oldId, "YYYYMMDD").toDate() : null;
          this.pickedCList = this.showingCalendar ? "" : oldId;
          this.$nextTick(() => { this.loadingView = false; });
        }
      } finally { this.movingTask = false; }
    },
    async applyRowAction(action) {
      if (this.actionPending || this.movingTask || this.editFailure || this.closePending) return;
      const task = this.todo;
      const list = this.currentTaskList();
      const before = taskPosition(list, list?.indexOf(task) ?? -1);
      if (!before) return;
      const id = task.listId;
      const draft = taskEditorMoveDraft(task, {
        title: this.titleDraft, notes: this.notesDraft,
        editingIndex: task.subTaskList?.indexOf(this.editingSubtask) ?? -1,
        subtaskText: this.subtaskDraft, newSubtaskText: this.newSubTask.text,
      });
      const sourceSignature = JSON.stringify(list);
      this.actionPending = true;
      this.moveError = false;
      try {
        await pendingTaskCompletion(this.$store, id);
        const saved = await toDoListRepository.applyRowAction(id, before, action, {
          sourceSignature, draft,
          reorder: this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
        });
        const sameEditor = this.todo === task;
        if (sameEditor) {
          this.clearSubtaskEditor();
          this.newSubTask.text = "";
          this.titleDraft = draft.text;
          this.notesDraft = draft.desc;
        }
        this.$store.commit("loadTodoLists", { todoListId: id, todoList: saved.list });
        notifications.refreshDayNotifications(this, id);
        if (action === "delete") offerTaskUndo(this, "deleted", saved.before, id);
        else new Toast(document.getElementById("taskDuplicated")).show();
        this.actionPending = false;
        if (sameEditor) this.closeDetails();
      } catch {
        if (this.todo === task) {
          this.moveError = true;
          this.$nextTick(() => {
            if (this.editingSubtask) this.focusSubtaskEditor(this.editingSubtask, false);
            else this.$refs.taskMenu?.focus({ preventScroll: true });
          });
        }
      } finally {
        this.actionPending = false;
      }
    },
    async removeAll() {
      if (this.editFailure || this.closePending) return;
      const dialog = this.$refs.taskDialog;
      const showConfirmation = () => Modal.getOrCreateInstance(document.getElementById("removeReModalToDoDetails"), { backdrop: "static" }).show();
      if (this.panelOpen) {
        if (await this.closeDetails(false)) showConfirmation();
      } else {
        dialog.addEventListener("hidden.bs.modal", showConfirmation, { once: true });
        if (!await this.closeDetails(false)) dialog.removeEventListener("hidden.bs.modal", showConfirmation);
      }
    },
    async removeAllComfirmed() {
      const id = this.todo.repeatingEvent;
      try {
        await repeatingEventHelper.deleteRecurringSeries(id, this);
        taskUndo.value = null;
        Toast.getOrCreateInstance(document.getElementById("recurrentTaskRemoved")).show();
      } catch {
        Toast.getOrCreateInstance(document.getElementById("taskCompletionSaveError")).show();
        if (this.todo.repeatingEvent === id) this.removeAllCanceled();
      }
    },
    removeAllCanceled() {
      const confirmDialog = document.getElementById("removeReModalToDoDetails");
      const reopen = () => {
        if (!document.querySelector(".modal.show, dialog[open]")) Modal.getOrCreateInstance(this.$refs.taskDialog, { keyboard: false }).show();
      };
      if (confirmDialog.dataset.confirmActive === "true") {
        confirmDialog.addEventListener("hidden.bs.modal", reopen, { once: true });
      } else reopen();
    },
    async copyTodo() {
      if (!this.currentTaskList() && !this.editFailure) return;
      if (!this.editFailure) this.saveTaskEdits();
      const task = this.todo;
      // The conflicting task may no longer be live; copy the unsaved
      // editor values directly rather than attempting to persist them.
      const copy = this.editFailure ? { ...task, ...taskEditorMoveDraft(task, {
        title: this.titleDraft, notes: this.notesDraft,
        editingIndex: task.subTaskList?.indexOf(this.editingSubtask) ?? -1,
        subtaskText: this.subtaskDraft, newSubtaskText: this.newSubTask.text,
      }) } : task;
      const trigger = this.$refs.taskMenu;
      Dropdown.getInstance(trigger)?.hide();
      trigger?.focus({ preventScroll: true });
      const copied = await this.$refs.taskClipboard.copyText(this.todoToString(copy), trigger, () =>
        this.todo === task && (this.panelOpen || this.$refs.taskDialog?.classList.contains("show")));
      if (copied) new Toast(document.getElementById("copiedTaskToClipboard")).show();
    },
    todoToString(todo = this.todo) {
      var text = "";
      text += todo.text;
      if (todo.desc) {
        text += "\n\n";
        text += this.$t("todoDetails.notes") + ":\n\n";
        text += todo.desc;
      }
      if (todo.subTaskList?.length > 0) {
        text += "\n\n";
        text += this.$t("todoDetails.subtasks") + ":\n\n";
        todo.subTaskList.forEach(function (task) {
          text += "- " + task.text + "\n";
        });
      }
      return text;
    },
    changeColor(color) {
      this.closeExtraTool();
      this.editTaskFields(["color"], () => { this.todo.color = color; });
    },
    changeTime(time) {
      if (!this.currentTaskList()) return;
      this.editTaskFields(["time", "alarm"], () => {
        this.todo.time = time;
        if (!time) this.todo.alarm = false;
      }, true);
      this.index = this.todoList.indexOf(this.todo);
    },
    changeAlarm() {
      if (this.todo.time) {
        this.editTaskFields(["alarm"], () => { this.todo.alarm = !this.todo.alarm; });
      }
    },
    changeRepeatingEvent(repeatingEvent, persisted = false) {
      this.closeExtraTool();
      if (persisted) return;
      this.editTaskFields(["repeatingEvent"], () => { this.todo.repeatingEvent = repeatingEvent; });
    },
    pressEsc: function () {
      if (!this.panelOpen && document.activeElement.id == "toDoModal") {
        this.$refs.closeModal.click();
      }
    }
  },
  watch: {
    undoPending(pending) {
      if (!pending) {
        this.undoDraftPending = false;
        this.$nextTick(this.reconcileLiveTask);
      }
    },
    liveSelectedList() { this.$nextTick(this.reconcileLiveTask); },
    liveTaskPresent(present) { if (!present) this.$nextTick(this.reconcileLiveTask); },
    fullscreenToDoModal() { this.updatePanelViewport(); },
    selectedTodo: async function (newVal) {
      if (!newVal?.toDo) return;
      if (this.rebindingLiveList) {
        this.rebindingLiveList = false;
        if (newVal.toDo === this.todo) return;
      }
      if (!this.rebindingTask) {
        const previous = this.todo;
        this.saveTaskEdits();
        const pending = pendingTaskCompletion(this.$store, previous?.listId);
        if (pending) await pending;
        if (this.selectedTodo?.toDo !== newVal.toDo) return;
        if (this.editFailure && previous !== newVal.toDo) {
          const index = this.$store.getters.todoLists[previous.listId]?.indexOf(previous) ?? -1;
          if (index >= 0) {
            this.rebindingLiveList = true;
            this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: previous, index });
          }
          this.restoreEditFocus(true);
          return;
        }
        this.resetLayout();
      }
      this.rebindingTask = false;
      this.moveError = false;
      this.clearSubtaskEditor();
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
      } else {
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
    undoPending() { return taskUndoInProgress.value; },
    liveSelectedList() { return this.$store.getters.todoLists[this.todo?.listId]; },
    liveTaskPresent() { return this.liveSelectedList?.includes(this.todo) ?? false; },
    adjacentTasks() {
      if (!this.liveTaskPresent || this.navigationListId !== this.todo.listId) return [];
      // The phone list displays pending and completed tasks separately;
      // navigation stays within the group the user is currently reviewing.
      return this.liveSelectedList.filter(task => !!task.checked === !!this.todo.checked);
    },
    adjacentIndex() { return this.adjacentTasks.indexOf(this.todo); },
    destinationValue() { return this.showingCalendar ? "date:" : "list:" + this.pickedCList; },
    destinationChoices() {
      const choices = [];
      if (this.showCal || this.showingCalendar) choices.push({ value: "date:", label: this.$t("todoDetails.calendarDestination") });
      if (this.showCL || !this.showingCalendar) {
        for (const list of this.cListOptions) choices.push({ value: "list:" + list.listId, label: list.listName });
      }
      return choices;
    },
    subtaskMarkup() { return subtaskMarkupMap(this.todo?.subTaskList, text => linkifyStr(text, this.options)); },
    subtaskProgress() {
      const steps = this.todo?.subTaskList || [];
      return { total: steps.length, completed: steps.filter(step => step.checked).length };
    },
    scheduleSummary() {
      const actual = moment(this.todo.listId, "YYYYMMDD", true);
      const location = actual.isValid()
        ? new Intl.DateTimeFormat(this.$i18n.locale === "zh_cn" ? "zh-CN" : "en", { year: "numeric", month: "short", day: "numeric" }).format(actual.toDate())
        : this.cListOptions.find(list => list.listId === this.todo.listId)?.listName;
      return [location, this.todo.time].filter(Boolean).join(" · ") || this.$t("todoDetails.schedule");
    },
    showCL: function () {
      return this.$store.getters.config.customList;
    },
    showCal: function () {
      return this.$store.getters.config.calendar;
    },
    desktopTaskZoom() {
      return this.narrowTask ? 1 : (Number(this.$store.getters.config.zoom) || 100) / 100;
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

// In the centered desktop fallback, CSS zoom enlarges body lengths
// even though the Bootstrap modal's viewport dimensions are already
// correct. Bound the content to a local viewport-height flex column.
#toDoModal.task-layout-zoomed:not(.task-details-panel):not(.fullscreen) {
  .modal-dialog {
    width: min(650px, calc(100vw / var(--task-layout-zoom) - 24px));
    height: calc(100dvh / var(--task-layout-zoom) - 24px);
    min-height: 0;
    max-height: none;
    margin: 12px auto;
    .modal-content {
      height: 100%;
      min-height: 0;
      max-height: 100%;
      .modal-body {
        flex: 1 1 auto;
        min-height: 0;
        max-height: none;
      }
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
      // Keep the glass surface and text contrast intact while marking the target.
      box-shadow: inset 0 0 0 2px var(--week-primary, #377295);
      border-radius: 9px;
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

.completed-task {
  text-decoration: line-through;
}
#toDoModal .task-edit-row { display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 10px; width: 100%; }
#toDoModal .task-completion { display: grid; place-items: start center; min-width: 36px; padding-block-start: 28px; cursor: pointer; }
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
#toDoModal .task-action-menu {
  max-width: calc(100dvw - 24px);
  max-height: min(340px, calc(var(--task-viewport-height, 100dvh) - 84px));
  overflow-y: auto; overscroll-behavior: contain;
}
#toDoModal .task-action-menu .dropdown-item {
  display: flex; align-items: center; white-space: normal; overflow-wrap: anywhere;
}
#toDoModal .task-action-menu .dropdown-item i { flex: none; }
#toDoModal .task-action-menu .dropdown-item:focus-visible {
  outline: 2px solid var(--week-primary, #315e79); outline-offset: -3px;
}
@media (pointer: coarse) {
  #toDoModal .task-action-menu .dropdown-item { min-height: 44px; }
}
#toDoModal .todo-list-selector { display: flex; align-items: flex-start; gap: 8px; min-width: 0; flex-wrap: wrap; }
#toDoModal .task-conflict-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
#toDoModal .task-edit-conflict .task-conflict-button { min-height: 44px; min-width: 44px; width: auto; max-width: 100%; padding-inline: 10px; margin: 0; }
#toDoModal .task-destination-picker { flex: 1 1 190px; width: 100%; max-width: 100%; min-width: 0; }
#toDoModal .task-destination-picker :deep(.planner-select-trigger) { min-height: 44px; }
@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  #toDoModal .todo-list-selector { display: grid; grid-template-columns: minmax(0, 1fr); }
  #toDoModal .todo-list-selector :deep(.planner-date-trigger) { width: 100%; }
}
#toDoModal .task-header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 4px; margin-inline-start: auto; }
#toDoModal .task-details-close {
  display: grid; place-items: center; width: 44px; height: 44px; flex: 0 0 44px; border: 0; border-radius: 14px;
  padding: 0; color: var(--week-onPetal, inherit); background: var(--week-petal, rgba(128,128,128,.13));
}
#toDoModal .task-details-close i { font-size: 19px; line-height: 1; }
#toDoModal .task-details-close:focus-visible { outline: 2px solid var(--week-primary, #397899); outline-offset: 1px; }
#toDoModal .task-subtasks-section { border-block-start: 1px solid var(--week-line, #a8b4c1); padding-block-start: 11px; margin-block-start: 15px; }
#toDoModal .task-subtasks-heading { font-size: 13px; margin: 0 0 5px; }
#toDoModal .task-subtasks-header { display: flex; align-items: center; justify-content: space-between; }
#toDoModal .task-subtask-sort-toggle { font-size: 13px; }
#toDoModal .task-subtask-sort-toggle[aria-pressed="true"] { color: var(--week-primary, inherit); }
#toDoModal .task-subtask-sort-actions { display: flex; gap: 0; }
#toDoModal .task-subtask-sort-actions .task-editor-action[aria-disabled="true"] { opacity: .4; cursor: default; }
#toDoModal .sub-tasks { padding: 0; }
#toDoModal .task-subtask-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto auto; gap: 7px; align-items: center; min-height: 48px; }
#toDoModal .task-subtask-row.sort-subtasks { grid-template-columns: 24px minmax(0, 1fr) auto; }
#toDoModal .task-subtask-completion { display: grid; place-items: center; position: relative; }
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

#toDoModal .task-schedule-content { padding-block: 10px 0; }
#toDoModal .task-quick-dates { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 5px; }
#toDoModal .task-quick-date { min-height: 44px; flex: 1 1 0; border-color: var(--week-line, #9aa7b5); font-size: 13px; }
#toDoModal .task-quick-date[aria-disabled="true"] { opacity: .5; cursor: default; }
#toDoModal .task-quick-date[aria-disabled="true"]:hover { background: transparent; }
#toDoModal .task-extra-panel {
  padding: 5px 12px 12px; margin-block: 0 10px; border-radius: 14px;
  background: var(--week-raised, rgba(128,128,128,.10));
}
#toDoModal .task-extra-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
#toDoModal .task-extra-heading h3 { font-size: 16px; margin: 0; }
@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  #toDoModal.narrow-task:not(.task-details-panel) {
    top: var(--task-viewport-top, 0px);
    height: var(--task-viewport-height, 100dvh);
    overflow: hidden;
  }
  #toDoModal .modal-dialog, #toDoModal.fullscreen .modal-dialog {
    display: flex; align-items: stretch; position: relative; inset: auto;
    width: 100%; max-width: none; min-height: 0; max-height: none; height: 100%; margin: 0; padding: 0;
  }
  #app-container #toDoModal.narrow-task .modal-content {
    max-height: 100%; min-height: 0; height: 100%; padding: 0; margin: 0;
    border: 0; border-radius: 0; box-shadow: none; background: var(--week-floor, #fff);
    -webkit-backdrop-filter: none; backdrop-filter: none;
  }
  #toDoModal .task-details-header {
    display: flex; justify-content: space-between; padding: max(6px, env(safe-area-inset-top)) 12px 4px;
    margin: 0; gap: 4px; align-items: center; flex-shrink: 0; border: 0;
  }
  #toDoModal .task-header-actions { order: 2; margin: 0; min-height: 44px; }
  #toDoModal .task-detail-navigation {
    order: 1; display: flex; align-items: center; gap: 0; min-width: 0;
  }
  #toDoModal .task-detail-nav-button { min-width: 44px; min-height: 44px; border-radius: 50%; }
  #toDoModal .task-detail-nav-button[aria-disabled="true"] { opacity: .38; cursor: default; }
  #toDoModal .task-detail-nav-button[data-task-direction="-1"] { order: -1; }
  #toDoModal .task-detail-nav-button[data-task-direction="1"] { order: 1; }
  #toDoModal .task-detail-position { order: 0; color: var(--week-muted, inherit); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; margin-inline-end: 3px; }
  #app-container #toDoModal.narrow-task .task-details-close, #toDoModal .task-menu-trigger {
    min-width: 44px; min-height: 44px; border-radius: 100%; background: transparent; color: inherit;
  }
  #toDoModal .modal-body {
    flex: 1 1 0; max-height: none; overflow-y: auto; min-height: 0; overscroll-behavior: contain; overflow-anchor: none;
    padding: 6px clamp(14px, 4vw, 34px) max(18px, env(safe-area-inset-bottom)); margin: 0;
  }
  #toDoModal .task-edit-row { grid-template-columns: 44px minmax(0, 1fr); gap: 6px; align-items: start; }
  #toDoModal .task-completion { display: grid; place-items: center; min-height: 44px; padding: 0; position: relative; }
  #toDoModal .task-completion label {
    position: absolute !important; inset: 0; width: 100% !important; height: 100% !important;
    margin: 0 !important; clip: auto !important; clip-path: none; opacity: 0;
  }
  #toDoModal .task-title-display, #toDoModal .task-title-editor {
    width: 100%; min-height: 44px; font-size: clamp(21px, 5.5vw, 26px); font-weight: 700; line-height: 1.25;
    padding: 6px 1px; display: block; color: inherit; text-align: start; overflow-wrap: anywhere;
  }
  #toDoModal .task-title-display { border: 0; border-radius: 8px; background: none; }
  #toDoModal .task-title-display--completed { text-decoration: line-through; color: var(--week-muted, inherit); }
  #toDoModal .task-title-editor {
    resize: none; field-sizing: content; max-height: 10em; border: 0; border-radius: 8px;
    background: var(--week-raised, rgba(128,128,128,.12));
  }
  #toDoModal .task-title-display:focus-visible, #toDoModal .task-section-trigger:focus-visible {
    outline: 2px solid var(--week-primary, #397899); outline-offset: 1px;
  }
  #toDoModal .task-section-trigger {
    width: 100%; min-height: 48px; display: grid; grid-template-columns: 44px minmax(0,1fr) 20px;
    gap: 6px; align-items: center; border: 0; border-radius: 10px; padding: 5px 4px 5px 0;
    color: inherit; background: none; text-align: start;
  }
  #toDoModal .task-section-trigger span { overflow-wrap: anywhere; }
  #toDoModal .task-section-trigger > i:first-child { justify-self: center; font-size: 18px; color: var(--week-primary, inherit); }
  #toDoModal .task-section-trigger > i:last-child:not(:first-child) { justify-self: center; color: var(--week-muted, inherit); }
  #toDoModal .task-schedule-summary { margin-top: 10px; border-top: 1px solid var(--week-line, #a8b4c1); padding-top: 3px; }
  #toDoModal .task-schedule-summary .task-section-trigger { color: var(--week-ink, inherit); font-weight: 550; }
  #toDoModal .task-schedule-content { padding: 4px 0 8px; }
  #toDoModal .todo-list-selector :deep(.planner-select-trigger), #toDoModal .todo-list-selector :deep(.planner-date-trigger) { border-radius: 10px; min-height: 44px; }
  #toDoModal .todo-list-selector :deep(.planner-date-trigger) { white-space: nowrap; padding-inline: 7px; }
  /* In the narrow editor, the calendar is an in-flow disclosure: the
     body owns scrolling, and the last week/footer never cover other controls.
     This also works when a keyboard changes only visualViewport height. */
  #app-container #toDoModal.narrow-task :deep(#task-date-popup) {
    position: relative; inset: auto; margin-block: 5px;
    width: 100%; max-width: 100%; max-block-size: none;
    overflow: visible;
  }
  #toDoModal.narrow-task :deep(.task-time-picker .time-options) {
    height: clamp(88px, calc(var(--task-viewport-height, 100dvh) / 5), 142px);
  }
}
@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  #toDoModal .task-subtasks-section { margin-top: 5px; padding-top: 8px; }
  #toDoModal .task-subtasks-heading { font-size: 15px; font-weight: 680; margin: 0; display: flex; align-items: baseline; gap: 8px; }
  #toDoModal .task-subtasks-progress { font-size: 12px; font-weight: 550; color: var(--week-muted, inherit); font-variant-numeric: tabular-nums; }
  #toDoModal .task-subtask-row { grid-template-columns: 44px minmax(0, 1fr); gap: 6px; min-height: 46px; }
  #toDoModal .task-subtask-row.sort-subtasks { grid-template-columns: 44px minmax(0, 1fr) auto; }
  #toDoModal .task-subtask-sort-actions .task-editor-action { width: 44px; height: 44px; }
  #toDoModal .task-subtask-sort-handle { width: 44px; height: 44px; touch-action: none; cursor: grab; }
  #toDoModal .task-subtask-sort-handle:active { cursor: grabbing; scale: none !important; }
  #toDoModal .sub-task[data-sort-dragging] { opacity: .72; }
  #toDoModal .sub-task[data-sort-drop] { position: relative; }
  #toDoModal .sub-task[data-sort-drop]::after {
    content: ""; position: absolute; inset-inline: 4px; height: 3px; border-radius: 2px;
    background: var(--week-primary, #315e79); pointer-events: none; z-index: 2;
  }
  #toDoModal .sub-task[data-sort-drop="before"]::after { top: 0; }
  #toDoModal .sub-task[data-sort-drop="after"]::after { bottom: 0; }
  #toDoModal .task-subtask-completion { min-height: 44px; }
  @media not (forced-colors: active) {
    #app-container:not([data-background-family="flat"]) #toDoModal #todo-header, #app-container:not([data-background-family="flat"]) #toDoModal .task-subtask-row .task-subtask-check {
      appearance: none; -webkit-appearance: none; display: grid; place-items: center;
      border: 1.5px solid var(--week-muted, #64748b); border-radius: 50%;
      background: transparent; color: var(--week-onPrimary, white); box-shadow: none;
    }
    #app-container:not([data-background-family="flat"]) #toDoModal #todo-header { width: 24px !important; height: 24px !important; }
    #app-container:not([data-background-family="flat"]) #toDoModal .task-subtask-row .task-subtask-check { width: 20px !important; height: 20px !important; }
    #app-container:not([data-background-family="flat"]) #toDoModal #todo-header:checked, #app-container:not([data-background-family="flat"]) #toDoModal .task-subtask-row .task-subtask-check:checked {
      border-color: var(--week-primary, #315e79); background: var(--week-primary, #315e79); opacity: 1;
    }
    #app-container:not([data-background-family="flat"]) #toDoModal #todo-header:checked::after, #app-container:not([data-background-family="flat"]) #toDoModal .task-subtask-row .task-subtask-check:checked::after {
      content: ""; width: 6px; height: 10px; border: solid currentColor; border-width: 0 2px 2px 0;
      transform: translateY(-1px) rotate(45deg);
    }
    #app-container:not([data-background-family="flat"]) #toDoModal #todo-header:focus-visible, #app-container:not([data-background-family="flat"]) #toDoModal .task-subtask-check:focus-visible {
      outline: 2px solid var(--week-primary, #397899); outline-offset: 3px;
    }
  }

  #toDoModal .sub-task .task-subtask-hit { position: absolute; inset: 0; margin: 0; padding: 0; cursor: pointer; }
  #toDoModal .task-subtask-label { min-width: 0; overflow-wrap: anywhere; }
  #toDoModal .task-subtask-label > span { display: block; padding-block: 11px; cursor: text; }
  #toDoModal .task-subtask-row.sort-subtasks .task-subtask-label > span { cursor: default; }
  #toDoModal .task-subtask-row.checked .task-subtask-label > span { opacity: .66; text-decoration: line-through; }
  #toDoModal .task-subtask-edit { display: flex; align-items: center; gap: 3px; }
  #toDoModal .edit-sub-task { flex: 1; min-width: 0; margin-inline-start: 50px; font-size: 16px; }
  #toDoModal .task-add-subtask { color: var(--week-primary, inherit); }
  #toDoModal .new-sub-task input, #toDoModal .edit-sub-task { min-height: 44px; font-size: 16px; }
  #toDoModal .task-child-submit { flex: 0 0 44px; width: 44px; height: 44px; }
  #toDoModal .task-child-submit i { color: inherit; }
  #app-container[data-background-family="m3e"] #toDoModal.narrow-task .task-quick-date {
    border: 0; border-radius: 8px; background: var(--week-petal, rgba(128,128,128,.13)); color: var(--week-onPetal, inherit);
  }
  #app-container[data-background-family="m3e"] #toDoModal.narrow-task .task-quick-date[aria-disabled="true"] { opacity: .48; }
  #app-container[data-background-family="m3e"] #toDoModal.narrow-task .task-subtask-row:hover { background: transparent; }
}
</style>

<style lang="scss">
#app-container .app-body:has(> #toDoModal.task-details-panel) {
  position: relative;
  overflow-x: clip;
  --task-details-panel-width: clamp(345px, 29%, 420px);

  // The editor overlays the planner rather than reserving a new column.
  > #toDoModal.task-details-panel {
    display: block;
    position: absolute;
    inset: 0 0 0 auto;
    width: var(--task-details-panel-width);
    height: 100%;
    opacity: 1;
    overflow: visible;
    z-index: 50;
    animation: task-overlay-arrive var(--task-overlay-arrive-duration, 285ms) cubic-bezier(.22,.8,.25,1);
    &.task-details-leaving { pointer-events: none; animation: task-overlay-depart var(--task-overlay-depart-duration, 245ms) cubic-bezier(.45,0,.65,1) both; }
    // At large zoom the planner may scroll vertically; the overlay is
    // still a viewport-side editor, not a panel attached to that scroll.
    &.task-layout-zoomed { position: fixed; }

    .modal-dialog {
      height: 100%;
      min-height: 0;
      max-height: none;
      max-width: none;
      margin: 0;
      transform: none;
      pointer-events: auto;
    }
    .modal-content {
      height: 100%;
      min-height: 0;
      border-radius: 0;
      border-width: 0 0 0 1px;
      box-shadow: -4px 0 20px #0001;
    }
    .modal-body { min-height: 0; max-height: none; overscroll-behavior: contain; }
  }
}
// The whole panel travels as an overlay. No opacity animation on the
// wrapper: a translucent ancestor would interrupt glass backdrop sampling.
@keyframes task-overlay-arrive { from { translate: var(--task-overlay-arrive-from, 100%) 0; } to { translate: 0 0; } }
@keyframes task-overlay-depart { from { translate: var(--task-overlay-depart-from, 0%) 0; } to { translate: 100% 0; } }
@media (prefers-reduced-motion: reduce) {
  #app-container .app-body:has(> #toDoModal.task-details-panel) > #toDoModal.task-details-panel,
  #app-container .app-body:has(> #toDoModal.task-details-panel) > #toDoModal.task-details-panel.task-details-leaving { animation: none; }
}
</style>
