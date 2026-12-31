<template>
  <comfirm-modal :id="'customListRemoveModal'" :title="$t('ui.rmList')" :text="$t('ui.rmListConfirm') +' '+ listId+ '?'"
    :ico="'bi-x-circle'" :okText="$t('ui.remove')" @on-ok="removeCustomList">
  </comfirm-modal>
</template>

<script>
import { Toast } from 'bootstrap'
import customToDoListIdsRepository from "../../repositories/customToDoListIdsRepository";
import comfirmModal from "../../components/comfirmModal.vue";

export default {
  name: "removeCustomList",
  components: {
    comfirmModal
  },
  computed: {
    listId: function () {
      if (this.$store.getters.actions.cListToRmv) {
        return this.$store.getters.actions.cListToRmv.name;
      }
      return null;
    }
  },
  data: () => ({ removingIds: new Set() }),
  methods: {
    async removeCustomList() {
      const id = this.$store.getters.actions.cListToRmv?.id;
      if (!id || this.removingIds.has(id)) return;
      this.removingIds.add(id);
      try {
        await customToDoListIdsRepository.remove(this.$store, id);
      } catch {
        Toast.getOrCreateInstance(document.getElementById("taskCompletionSaveError")).show();
      } finally {
        this.removingIds.delete(id);
      }
    }
  }
}
</script>