<template>
  <div class="modal fade" id="ReorderCustomListsModal" ref="reorderDialog" tabindex="-1" aria-labelledby="reorder-lists-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
      <div class="modal-content">
        <div class="modal-header">
          <h5 id="reorder-lists-title" class="modal-title">{{ $t('ui.reorderCustomLists') }}</h5>
          <button type="button" class="list-order-control" @click="closeReorder" :aria-label="$t('phone.close')"><i class="bi-x-lg" aria-hidden="true"></i></button>
        </div>
        <div class="modal-body">
          <p class="order-hint">{{ $t('ui.reorderListHint') }}</p>
          <ol ref="rows" class="custom-lists">
            <li v-for="(list, index) in customTodoLists" :key="list.listId" :data-list-id="list.listId" class="custom-list"
              :class="{ 'drag-hover': dragTarget === list.listId }"
              @dragover.prevent="dragTarget = list.listId" @dragleave="leaveDrag($event, list.listId)" @drop.prevent="dropList(list.listId)">
              <span class="list-drag-handle" draggable="true" @dragstart="startDrag($event, list.listId)" @dragend="clearDrag"><i class="bi-grip-vertical" aria-hidden="true"></i></span>
              <span class="list-order-name">{{ list.listName || $t('phone.untitled') }}</span>
              <button type="button" class="list-order-control" data-direction="-1" :disabled="index === 0"
                :aria-label="$t('ui.moveListUp', { list: list.listName || $t('phone.untitled') })"
                @click="moveList(list.listId, index - 1, -1)"><i class="bi-chevron-up" aria-hidden="true"></i></button>
              <button type="button" class="list-order-control" data-direction="1" :disabled="index === customTodoLists.length - 1"
                :aria-label="$t('ui.moveListDown', { list: list.listName || $t('phone.untitled') })"
                @click="moveList(list.listId, index + 1, 1)"><i class="bi-chevron-down" aria-hidden="true"></i></button>
            </li>
          </ol>
          <p v-if="error" role="alert">{{ $t(error) }}</p>
          <p class="visually-hidden" role="status">{{ announcement }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import customToDoListIdsRepository from "../repositories/customToDoListIdsRepository";
import { requestModalClose, cancelPendingModalClose } from "../helpers/modalClose.js";

export default {
  name: "ReorderCustomListsModal",
  emits: ["resetCustomList"],
  data() {
    return { dragId: null, dragTarget: null, announcement: "", error: false };
  },
  computed: {
    customTodoLists() { return this.$store.getters.cTodoListIds; },
  },
  beforeUnmount() { cancelPendingModalClose(this.$refs.reorderDialog); },
  methods: {
    closeReorder() { requestModalClose(this.$refs.reorderDialog); },
    startDrag(event, id) {
      this.dragId = id;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", id);
    },
    clearDrag() { this.dragId = null; this.dragTarget = null; },
    leaveDrag(event, id) {
      if (this.dragTarget === id && !event.currentTarget.contains(event.relatedTarget)) this.dragTarget = null;
    },
    dropList(id) {
      const from = this.dragId;
      this.clearDrag();
      if (from !== null) this.moveList(from, this.customTodoLists.findIndex(list => list.listId === id));
    },
    moveList(id, to, direction) {
      const lists = this.customTodoLists;
      const from = lists.findIndex(list => list.listId === id);
      if (from < 0 || to < 0 || to >= lists.length || from === to) return;
      const reordered = [...lists];
      const [list] = reordered.splice(from, 1);
      reordered.splice(to, 0, list);
      this.error = false;
      try {
        if (!customToDoListIdsRepository.reorder(this.$store, reordered)) {
          this.error = "ui.listOrderChangedElsewhere";
          return;
        }
      } catch { this.error = "phone.saveError"; return; }
      this.announcement = this.$t('ui.listPosition', { list: list.listName || this.$t('phone.untitled'), position: to + 1, total: lists.length });
      this.$emit("resetCustomList");
      if (direction) this.$nextTick(() => {
        const row = [...this.$refs.rows.children].find(el => el.dataset.listId === String(id));
        (row?.querySelector(`button[data-direction="${direction}"]:not(:disabled)`) || row?.querySelector("button:not(:disabled)"))?.focus();
      });
    },
  },
};
</script>

<style scoped lang="scss">
.modal-dialog { max-width: 420px; }
.modal-content { background: var(--week-floor, #fff); color: var(--week-ink, #212529); }
.modal-body { padding: 12px 16px 20px; }
.order-hint { font-size: .85rem; color: var(--week-muted, #666); margin: 0 0 10px; }
.custom-lists { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.custom-list { display: flex; align-items: center; gap: 4px; min-height: 58px; border: 1px solid var(--week-line, #dedee2); border-radius: 12px; padding: 5px; }
.list-order-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.list-drag-handle { cursor: grab; padding: 6px; color: var(--week-muted, #666); }
.list-order-control { flex: 0 0 44px; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 10px; background: var(--week-raised, #eee); color: inherit; border: 1px solid var(--week-line, #ddd); }
.list-order-control:disabled { opacity: .35; cursor: default; }
.list-order-control:focus-visible { outline: 2px solid var(--week-primary, #5275ac); outline-offset: 1px; }
.drag-hover { background: var(--week-petal, #eaf0fa); border-color: var(--week-primary, #5275ac); }
@media (pointer: coarse) { .list-drag-handle { display: none; } }
</style>
