<template>
  <comfirm-modal :id="'clearListModal'" :title="$t('ui.clearList')" :text="$t('ui.clearListConfirm')" :ico="'bi-trash'"
    :okText="$t('ui.clear')" @on-ok="clearList">
  </comfirm-modal>
</template>

<script>
import { Toast } from "bootstrap";
import toDoListRepository from "../../repositories/toDoListRepository";
import { waitForTaskMutations } from "../../helpers/taskMutationQueue.mjs";
import comfirmModal from "../../components/comfirmModal.vue";
import notifications from "../../helpers/notifications";

export default {
  name: "clearListModal",
  components: {
    comfirmModal
  },
  data: () => ({ clearingIds: new Set() }),
  methods: {
    async clearList() {
      const listId = this.$store.getters.listToClearId;
      if (!listId || this.clearingIds.has(listId)) return;
      this.clearingIds.add(listId);
      const reportFailure = () => Toast.getOrCreateInstance(document.getElementById("taskCompletionSaveError")).show();
      try {
        await waitForTaskMutations(this.$store, [listId]);
        const result = await toDoListRepository.clearList(listId);
        if (result === "missing") {
          this.$store.commit("removeCustomTodoList", { id: listId });
          reportFailure();
          return;
        }
        this.$store.commit("clearTodoList", listId);
        notifications.refreshDayNotifications(this, listId);
      } catch {
        reportFailure();
      } finally {
        this.clearingIds.delete(listId);
      }
    }
  }
}
</script>