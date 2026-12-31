<template>
  <comfirm-modal :id="'customListRemoveModal'" :title="$t('ui.rmList')" :text="$t('ui.rmListConfirm') +' '+ listId+ '?'"
    :ico="'bi-x-circle'" :okText="$t('ui.remove')" @on-ok="removeCustomList">
  </comfirm-modal>
</template>

<script>
import { Modal } from 'bootstrap'
import customToDoListIdsRepository from "../../repositories/customToDoListIdsRepository";
import toDoListRepository from "../../repositories/toDoListRepository";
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
  methods: {
    removeCustomList: function () {
      const id = this.$store.getters.actions.cListToRmv?.id;
      if (customToDoListIdsRepository.remove(this.$store, id)) toDoListRepository.remove(id);
      Modal.getInstance(document.getElementById('customListRemoveModal'))?.hide();
    }
  }
}
</script>