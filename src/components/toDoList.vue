<template>
  <div v-if="!headless" :id="'list' + id" class="to-do-list-container d-flex flex-column" ref="listContainer" :class="{
    'old-date': !customTodoList && id < todayId,
  }" :style="`flex: 0 0 ${100 / visibleColumns}%;`">
    <div v-if="loading" class="loading-spinner">
      <loading-indicator :label="$t('phone.loading')" />
    </div>

    <task-batch-selection :id="id" :tasks="toDoListState || []" :enabled="!customTodoList && !loading"
      menu-entry @return-focus="$refs.listHeader?.focusMenu()">
      <template #entry="{ canStart, begin }">
        <list-header ref="listHeader" :id="id" :customTodoList="customTodoList" :cTodoListIndex="cTodoListIndex"
          :today-id="todayId" :toDoList="toDoListState" :batch-available="canStart" @begin-batch="begin" />
      </template>
      <template #default="{ active, isSelected, toggle, eligible, pending, cancel }">
        <TransitionGroup tag="ul" name="week-row" class="to-do-list" @keydown.esc="active && cancel()"
          @before-enter="prepareDesktopRow"
          @before-leave="retireDesktopRow" @after-leave="finishDesktopLeave">
          <li v-for="(toDo, index) in toDoListState" :key="itemKey(toDo)" :data-desktop-row-index="index" :class="{ 'batch-row': active && eligible(toDo) }">
            <label v-if="active && eligible(toDo)" class="batch-pick">
              <input type="checkbox" :checked="isSelected(toDo)" :disabled="pending"
                :aria-label="$t('batch.pick', { task: toDo.text })" @change="toggle(toDo)" />
            </label>
            <div class="drop-zone" @drop="onDrop($event, id, toDo)" @dragover.prevent @dragenter.prevent>
              <to-do-item :to-do="toDo" :index="index" :to-do-list-id="id"></to-do-item>
            </div>
          </li>
        </TransitionGroup>
      </template>
    </task-batch-selection>
    <div class="fake-drop-zone flex-grow-1 margin-bottom-2" @drop="onDropAtEnd($event, id)"
      @dragenter.self="onDragenter" @dragleave.self="onDragleave" @dragover.prevent
      :class="{ 'fake-drag-hover': fakeItemsDragHover }">
      <div class="todo-item-container task-pill task-pill--entry" @focusout="submitEntryOnExit" @click.self="$refs.newToDoInput.focus()">
        <i class="bi-plus-lg task-entry-icon" aria-hidden="true"></i>
        <input class="todo-input new-todo-input" type="text" :aria-label="$t('pwa.addTask')" :placeholder="$t('pwa.addTask')" ref="newToDoInput" v-model="newToDo.text"
          @keydown.enter="submitEntry" @keydown.esc="cancelEntry"
          @compositionstart="entryComposing = true" @compositionend="entryComposing = false" @blur="entryComposing = false" />
        <button v-if="newToDo.text.trim()" class="task-entry-details" type="button"
          :aria-label="$t('todoDetails.addWithDetails')" :title="$t('todoDetails.addWithDetails')"
          @click="addToDo(true)"><i class="bi-sliders" aria-hidden="true"></i></button>
      </div>
      <p v-if="entryError || moveError" class="small mb-1" role="alert">{{ $t(entryError === "unavailable" ? "quickAdd.inlineListUnavailable" : "phone.saveError") }}</p>
      <div class="fake-lines" :class="{ 'custom-list': customTodoList }" @click="$refs.newToDoInput.focus()"></div>
    </div>
  </div>
</template>

<script>
import { Modal } from "bootstrap";
import loadingIndicator from "./loadingIndicator.vue";
import { microFeedback } from "../helpers/uiMotion.mjs";
import toDoItem from "./toDoItem";
import taskBatchSelection from "./taskBatchSelection.vue";
import moment from "moment";
import toDoListRepository from "../repositories/toDoListRepository";
import customToDoListIdsRepository from "../repositories/customToDoListIdsRepository";
import { waitForTaskMutations } from "../helpers/taskMutationQueue.mjs";
import { settleTaskAppend } from "../helpers/settleTaskAppend.mjs";
import { readStoredTaskList } from "../helpers/globalSearch.mjs";
import { withDb } from "../repositories/withDb.js";
import { offerTaskUndo, taskPosition } from "../helpers/taskUndo.js";
import { reuseUnchangedTaskRows, reuseRowsAfterAppend } from "../helpers/taskUndoPlan.mjs";
import listHeader from "./listHeader";
import notifications from "../helpers/notifications";
import repeatingEventHelper from "../helpers/repeatingEvents.js";
import tasksHelper from "../helpers/tasksHelper";

export default {
  components: {
    listHeader,
    loadingIndicator,
    toDoItem,
    taskBatchSelection,
  },
  props: {
    id: { required: false, type: String },
    headless: { type: Boolean, default: false },
    todayId: { type: String, default: () => moment().format("YYYYMMDD") },
    visibleColumns: { type: Number, default: 1 },
    customTodoList: { required: false, default: false, type: Boolean },
    cTodoListIndex: { required: false, type: Number },
    showCustomList: { required: false, type: Boolean },
  },
  data() {
    return {
      newToDo: { text: "", checked: false },
      itemKeys: new WeakMap(),
      fakeItemCounts: 6,
      fakeItemsDragHover: false,
      loading: false,
      entryError: false,
      entryComposing: false,
      movingTask: false,
      moveError: false,
    };
  },
  mounted() {
    // On phones the desktop list still performs its existing data and
    // recurrence initialization, but it must not mount duplicate row trees
    // or do layout reads on resize. The phone owns the visible presentation.
    if (!this.headless) this.startListLayout();
    let listId = this.id;
    this.loading = true;
    this.$store.dispatch("loadTodoLists", listId).then(() => {
      this.clearRemovedRepeatingEvents();
      this.$store.dispatch("loadRepeatingEventGeneratedByDate", listId).then(() => {
        this.loading = false;
        repeatingEventHelper.generateRepeatingEventsIntances(listId, this);
        this.$emit("todoListMounted", listId);
      });
    });
  },
  unmounted() {
    window.removeEventListener("resize", this.setTodoListHeight);
  },
  beforeCreate() {
    let listId = this.id;
    this.$store.commit("loadTodoLists", { todoListId: listId, todoList: [] });
  },
  methods: {
    startListLayout() {
      this.setTodoListHeight();
      window.addEventListener("resize", this.setTodoListHeight);
    },
    clearDesktopRowHandoff(row) {
      row.style.removeProperty("--desktop-row-restore-opacity");
      row.style.removeProperty("--desktop-row-restore-offset");
    },
    prepareDesktopRow(row) {
      row.inert = false;
      row.removeAttribute("aria-hidden");
      this.clearDesktopRowHandoff(row);
      // Undo can recreate a task before the old visual row has left. Hand
      // its rendered opacity and offset to the returning row, rather than
      // cross-fading two offset copies of the same title.
      const title = row.querySelector(".task-title-ink")?.title;
      if (!title) return;
      const matches = [...(this.retiringDesktopRows || [])].filter(previous =>
        previous.isConnected && previous.dataset.desktopRowIndex === row.dataset.desktopRowIndex &&
        previous.querySelector(".task-title-ink")?.title === title);
      const visible = matches.map(previous => ({ previous, style: getComputedStyle(previous) }))
        .filter(({ style }) => style.visibility !== "hidden").sort((a, b) => Number(b.style.opacity) - Number(a.style.opacity));
      const source = visible[0];
      if (!source) return;
      const offset = Number.parseFloat(source.style.translate.split(/\s+/)[1]) || 0;
      row.style.setProperty("--desktop-row-restore-opacity", source.style.opacity);
      row.style.setProperty("--desktop-row-restore-offset", offset + "px");
      // This affects only the obsolete visual copy, never stored task data.
      for (const previous of matches) {
        previous.style.setProperty("transition", "none", "important");
        previous.style.setProperty("opacity", "0", "important");
        previous.style.visibility = "hidden";
      }
    },
    retireDesktopRow(row) {
      row.inert = true;
      row.setAttribute("aria-hidden", "true");
      if (!this.retiringDesktopRows) this.retiringDesktopRows = new Set();
      this.retiringDesktopRows.add(row);
    },
    finishDesktopLeave(row) { this.retiringDesktopRows?.delete(row); },
    itemKey(task) {
      if (!this.itemKeys.has(task)) this.itemKeys.set(task, Symbol());
      return this.itemKeys.get(task);
    },
    composingEntry(event) { return this.entryComposing || event.isComposing || event.keyCode === 229; },
    submitEntry(event) {
      event.preventDefault();
      if (this.composingEntry(event)) { event.stopPropagation(); return; }
      this.addToDo(event.shiftKey);
    },
    cancelEntry(event) {
      if (this.composingEntry(event)) { event.preventDefault(); event.stopPropagation(); return; }
      if (!this.newToDo.text) return;
      event.preventDefault();
      event.stopPropagation();
      this.cancelAdd();
    },
    submitEntryOnExit(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) this.addToDo();
    },
    async addToDo(openDetails = false) {
      const draft = this.newToDo.text;
      const text = draft.trim();
      if (!text) return;
      const id = this.id;
      const isAvailable = () => !this.customTodoList || customToDoListIdsRepository.load().some(list => list.listId === id);
      try {
        if (!isAvailable()) { this.entryError = "unavailable"; return; }
      } catch { this.entryError = true; return; }
      const newTodo = {
        text, checked: false, listId: id, desc: "", subTaskList: [], color: "none",
        priority: 0, tags: [], time: null, alarm: false, repeatingEvent: null,
      };
      this.newToDo.text = "";
      this.entryError = false;
      let saved;
      try {
        // A drawer can have several optimistic edits still queued while
        // an inline capture is submitted. Do not publish an older row
        // snapshot that would detach that open editor.
        await waitForTaskMutations(this.$store, [id]);
        const beforeAppend = JSON.stringify(this.$store.getters.todoLists[id]);
        saved = await toDoListRepository.append(id, newTodo);
        saved = await settleTaskAppend(this.$store, id, saved, beforeAppend, () => withDb(db => readStoredTaskList(db, id)));
        if (!isAvailable()) throw new Error("Removed list");
      } catch {
        if (!this.newToDo.text) this.newToDo.text = draft;
        this.entryError = true;
        try { if (!isAvailable()) this.entryError = "unavailable"; }
        catch { /* A failed read is not confirmation that the list is gone. */ }
        return;
      }
      const previous = this.$store.getters.todoLists[id];
      this.$store.commit("loadTodoLists", { todoListId: id, todoList: saved.index >= 0
        ? reuseRowsAfterAppend(previous, saved) : reuseUnchangedTaskRows(previous, saved.list) });
      notifications.refreshDayNotifications(this, id);
      microFeedback(this.$refs.newToDoInput?.parentElement);
      const task = this.$store.getters.todoLists[id][saved.index];
      if (openDetails && task) {
        this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: task, index: saved.index });
        this.$nextTick(() => Modal.getOrCreateInstance(document.getElementById("toDoModal"), { keyboard: false }).show(this.$refs.newToDoInput));
      }
    },
    cancelAdd: function () {
      this.newToDo.text = "";
      if (this.entryError === "unavailable") {
        try {
          const lists = customToDoListIdsRepository.load();
          if (!lists.some(list => list.listId === this.id)) this.$emit("missing-list", this.id, lists);
        } catch { /* Keep the local view if storage cannot be read. */ }
      }
      this.entryError = false;
    },
    moments: function (date) {
      return moment(date);
    },
    onDrop(event, destination, anchor) {
      this.moveDroppedTask(event, destination, anchor);
    },
    onDropAtEnd(event, destination) {
      this.moveDroppedTask(event, destination);
      this.fakeItemsDragHover = false;
    },
    async moveDroppedTask(event, destination, anchor) {
      const lists = this.$store.getters.todoLists;
      const drag = event.dataTransfer.getData("item");
      const dragIndex = event.dataTransfer.getData("index");
      if (!drag || dragIndex === "") return;
      let snapshot;
      try { snapshot = JSON.parse(drag); } catch { return; }
      const source = snapshot?.listId;
      const fromIndex = Number(dragIndex);
      if (!Number.isInteger(fromIndex) || fromIndex < 0 || !lists[destination] || this.movingTask) return;
      const newIndex = anchor == null ? null : lists[destination].indexOf(anchor);
      if (newIndex === -1) return;
      const before = taskPosition(lists[source], fromIndex);
      if (!before || JSON.stringify(before.task) !== JSON.stringify(snapshot)) return;
      if (source === destination && (newIndex === fromIndex ||
          (newIndex == null && fromIndex === lists[source].length - 1))) return;
      if (source !== destination) {
        const sourceSignature = JSON.stringify(lists[source]);
        const request = { task: before.task, draft: null, finish: null };
        if (!document.dispatchEvent(new CustomEvent("task-drag-move-draft", { cancelable: true, detail: request }))) {
          this.moveError = true;
          return;
        }
        this.movingTask = true;
        this.moveError = false;
        let committed = false;
        try {
          await waitForTaskMutations(this.$store, [source, destination]);
          const moved = await toDoListRepository.move(source, destination, before, {
            sourceSignature,
            draft: request.draft,
            anchor,
            reorder: this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
          });
          committed = true;
          this.$store.commit("loadTodoLists", { todoListId: source, todoList: moved.source });
          this.$store.commit("loadTodoLists", { todoListId: destination, todoList: moved.target });
          notifications.refreshDayNotifications(this, source);
          notifications.refreshDayNotifications(this, destination);
          offerTaskUndo(this, "moved", moved.before, source, destination, lists[destination][moved.index]);
        } catch { this.moveError = true; }
        finally {
          request.finish?.(committed);
          this.movingTask = false;
        }
        return;
      }
      this.movingTask = true;
      this.moveError = false;
      try {
        const sourceSignature = JSON.stringify(lists[source]);
        const moved = await toDoListRepository.reorderTask(source, before, {
          sourceSignature, anchor: anchor == null ? undefined : JSON.parse(JSON.stringify(anchor)), anchorIndex: newIndex,
          afterAnchor: newIndex != null && fromIndex < newIndex,
          reorder: this.$store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
        });
        const merged = reuseUnchangedTaskRows(lists[source], moved.list);
        // Exact selected row is known after commit, including identical tasks.
        if (lists[source].includes(before.task) && JSON.stringify(before.task) === JSON.stringify(moved.list[moved.index])) merged[moved.index] = before.task;
        this.$store.commit("loadTodoLists", { todoListId: source, todoList: merged });
        const current = lists[source];
        const undoBefore = { ...moved.before, task: current[moved.index],
          previous: current[moved.previousIndex], next: current[moved.nextIndex] };
        notifications.refreshDayNotifications(this, source);
        offerTaskUndo(this, "moved", undoBefore, source, destination, current[moved.index]);
      } catch { this.moveError = true; } finally { this.movingTask = false; }
    },
    setTodoListHeight: function () {
      if (this.headless || !this.$refs.listContainer) return;
      if (this.showCustomList) {
        this.fakeItemCounts = Math.floor(this.$refs.listContainer.clientHeight / 40);
      } else {
        this.fakeItemCounts = Math.floor(this.$refs.listContainer.clientHeight / 34);
      }
    },
    onDragenter: function () {
      this.fakeItemsDragHover = true;
    },
    onDragleave: function () {
      this.fakeItemsDragHover = false;
    },
    clearRemovedRepeatingEvents: function () {
      if (this.customTodoList) return;
      repeatingEventHelper.removeGeneratedRepeatingEvents(this.id, this);
    },
  },
  watch: {
    headless(value) {
      if (value) window.removeEventListener("resize", this.setTodoListHeight);
      else this.$nextTick(() => { if (!this.headless) this.startListLayout(); });
    },
    showCustomList: function () {
      this.$nextTick(function () {
        this.setTodoListHeight();
      });
    },
  },
  computed: {
    toDoListState: function () {
      return this.$store.getters.todoLists[this.id];
    },
  },
};
</script>

<style scoped>
.to-do-list {
  list-style: none;
  padding-inline-start: 0px;
  margin-bottom: 0px;
}

.todo-input {
  height: 1.28rem;
  line-height: 1.3rem;
  font-size: 0.865rem;
  margin: 2px 0px 2px 0px;
  padding: 0 6px 0 6px;
}

.to-do-list-container {
  /* Long non-wrapping task titles must never widen a flex calendar column. */
  min-width: 0;
  padding-left: 13px;
  padding-right: 13px;
  scroll-snap-align: start;
  margin-bottom: 5px;
}

.to-do-fake-item {
  height: 1.2rem;
  width: 100%;
}

.weekly-to-do-header h4 {
  margin-bottom: 4px;
}

.weekly-to-do-header span {
  margin-top: 0px;
}

.weekly-to-do-header i {
  color: grey;
}

.weekly-to-do-header i:hover {
  color: black;
}
.weekly-to-do-header i {
  font-size: 1.4rem;
  flex-grow: 0;
  align-self: start;
  cursor: pointer;
}

.fake-item-container {
  border-bottom: 1px solid #eaecef;
  height: 1.6rem;
}

.dark-theme .fake-item-container {
  border-bottom: 1px solid #30363d;
}

.fake-drop-zone * {
  pointer-events: none;
}

.fake-drop-zone:hover * {
  pointer-events: unset;
}

.fake-drag-hover .todo-item-container {
  box-shadow: rgb(244, 243, 243) 0px 0px 4px 1px inset;
  background-color: rgb(250, 249, 249);
}

.dark-theme .fake-drag-hover .todo-item-container {
  box-shadow: #0b0d12 0px 0px 4px 1px inset;
  background-color: #0c0d14;
}

.fake-drag-hover input,
.dark-theme .fake-drag-hover input {
  background-color: unset;
}

.fake-lines {
  background-image: linear-gradient(0deg,
      #ffffff 48.08%,
      #eaecef 48.08%,
      #eaecef 50%,
      #ffffff 50%,
      #ffffff 98.08%,
      #eaecef 98.08%,
      #eaecef 100%);
  background-size: 52px 52px;
  height: calc(100% - 23px);
}

.dark-theme .fake-lines {
  background-image: linear-gradient(0deg,
      #13171d 48.08%,
      #30363d 48.08%,
      #30363d 50%,
      #13171d 50%,
      #13171d 98.08%,
      #30363d 98.08%,
      #30363d 100%);
  background-size: 52px 52px;
}

.fake-lines.custom-list {
  height: calc(100% - 24px);
}

.todo-input {
  line-height: 1.3rem;
  width: 100%;
  border: none;
  font-size: 0.865rem;
}

.todo-input:focus {
  outline: none;
}

.loading-spinner {
  position: relative;
  margin: auto;
  top: 200px;
  height: 0px;
}

.task-pill--entry { display: flex; align-items: center; position: relative; }
.fake-drop-zone .task-pill--entry, .fake-drop-zone .task-pill--entry > * { pointer-events: auto; }
.dragging-item .fake-drop-zone .task-pill--entry, .dragging-item .fake-drop-zone .task-pill--entry > * { pointer-events: none; }
.task-pill--entry > input { flex: 1; min-width: 0; padding-inline: 5px 4px; margin-block: 0; }
.fake-drop-zone .task-pill--entry .task-entry-icon { pointer-events: none; margin-inline-start: 10px; font-size: 13px; color: var(--entry-ink); }
.task-entry-details {
  min-width: 30px; align-self: stretch; border: 0; border-radius: 999px; color: inherit;
  background: transparent;
}
.task-entry-details:hover { background: var(--week-raised, rgba(128,128,128,.22)); }
.task-entry-details:focus-visible { outline: 2px solid var(--week-primary, #397899); }
.todo-item-container {
  border-bottom: 1px solid #eaecef;
  height: 26px;
  z-index: 1;
  margin-bottom: -1px;
}
</style>

<style scoped>
.batch-row { display: flex; align-items: center; gap: 6px; }
.batch-row .drop-zone { flex: 1; min-width: 0; }
.batch-pick { margin-inline-start: 5px; }
</style>
