<template>
  <div class="modal fade" id="RecurrentEventsModal" tabindex="-1" aria-labelledby="recurring-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header">
          <div class="recurring-toolbar">
            <h5 class="modal-title" id="recurring-title">{{ $t("ui.recurringTasks") }}</h5>

            <planner-select class="recurring-filter" id="recurring-filter" :label="$t('todoDetails.repeatFrequency')"
              v-model="repeatingType" :options="frequencies" />
          </div>
          <button type="button" class="recurring-close close-modal" @click="closeRecurringManager" :aria-label="$t('phone.close')">
            <i class="bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>
        <div class="modal-body">
          <p v-if="!recurringTasks.length" class="recurring-empty" role="status">{{ $t('todoDetails.emptyRecurring') }}</p>
          <table v-else class="table table-hover">
            <thead>
              <tr>
                <th  class="recurrent-heading" scope="col">{{ $t("ui.task") }}</th>
                <th  class="recurrent-heading" scope="col">{{ $t("ui.Frecuency") }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="task in recurringTasks" :key="task.id">
                <td class="reccurent-items">{{ task.data.text }}</td>
                <td class="recurring-freq">{{ frecuency(task) }}</td>
                <td>
                  <button type="button" class="recurring-remove"
                    :aria-label="$t('ui.remove') + ': ' + task.data.text"
                    :title="$t('ui.remove')" @click="removeRecurringTask(task.id)">
                    <i class="bi-trash" aria-hidden="true"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>

  <comfirm-modal
    :id="'removeReModal'"
    :title="$t('ui.removeRepeatingTask')"
    :text="$t('ui.repeatingTaskRemoveConfirm')"
    :ico="'bi-x-circle'"
    :okText="$t('ui.remove')"
    @on-ok="removeRepeatingTaskComfirmed"
    @on-cancel="removeRepeatingTaskCanceled"
  ></comfirm-modal>
</template>

<script>
import { Toast, Modal } from "bootstrap";
import repeatingEventHelper from "../helpers/repeatingEvents.js";
import comfirmModal from "../components/comfirmModal.vue";
import moment from "moment";
import plannerSelect from "../components/plannerSelect.vue";
import { recurringOptions } from "../helpers/recurringOptions.mjs";

export default {
  name: "RecurrentEventsModal",
  components: {
    comfirmModal, plannerSelect,
  },
  data() {
    return {
      index: 0,
      idToRemove: null,
      removePending: false,
      repeatingType: "all",
    };
  },
  methods: {
    closeRecurringManager() {
      const dialog = document.getElementById("RecurrentEventsModal");
      const close = () => Modal.getInstance(dialog)?.hide();
      // Bootstrap ignores hide during its opening transition. Queue the
      // first close request rather than requiring another click.
      dialog.addEventListener("shown.bs.modal", close, {once:true});
      dialog.addEventListener("hide.bs.modal", () => dialog.removeEventListener("shown.bs.modal", close), {once:true});
      close();
    },
    frecuency: function (task) {
      switch (task.type) {
        case "0":
          return this.$t("todoDetails.yearly") + " / " + moment(task.start_date).locale(this.language).format("MMM Do");
        case "1":
          return this.$t("todoDetails.monthly") + " / " + moment(task.start_date).locale(this.language).format("Do");
        case "2":
          return this.$t("todoDetails.weekly") + " / " + moment(task.start_date).locale(this.language).format("dddd");
        case "3":
          return this.$t("todoDetails.daily");
        case "4":
          return this.$t("todoDetails.weekdays");
        case "5":
          return this.$t("todoDetails.customWeekdays");
        case "6":
          return this.$t("todoDetails.daysOfMonth") + " / " + task.repeating_rule.split("BYMONTHDAY=")[1];
      }
    },
    removeRecurringTask: function (id) {
      if (this.removePending) return;
      this.removePending = true;
      this.idToRemove = id;
      const current = document.getElementById("RecurrentEventsModal");
      const confirmation = document.getElementById("removeReModal");
      const close = () => Modal.getInstance(current)?.hide();
      // A confirmation opened while the previous modal is leaving loses
      // Bootstrap's body scroll lock when that old backdrop finishes hiding.
      current.addEventListener("hidden.bs.modal", () => {
        Modal.getOrCreateInstance(confirmation, { backdrop: "static" }).show();
      }, { once: true });
      current.addEventListener("shown.bs.modal", close, { once: true });
      current.addEventListener("hide.bs.modal", () => current.removeEventListener("shown.bs.modal", close), { once: true });
      close();
    },
    async removeRepeatingTaskComfirmed() {
      const id = this.idToRemove;
      try {
        await repeatingEventHelper.deleteRecurringSeries(id, this);
        Toast.getOrCreateInstance(document.getElementById("recurrentTaskRemoved")).show();
      } catch {
        Toast.getOrCreateInstance(document.getElementById("taskCompletionSaveError")).show();
      } finally { this.returnToRecurringList(); }
    },
    removeRepeatingTaskCanceled: function () {
      this.returnToRecurringList();
    },
    returnToRecurringList() {
      const confirm = document.getElementById("removeReModal");
      const reopen = () => {
        this.removePending = false;
        if (!document.querySelector(".modal.show, dialog[open]")) {
          Modal.getOrCreateInstance(document.getElementById("RecurrentEventsModal")).show();
        }
      };
      if (confirm.dataset.confirmActive === "true") {
        confirm.addEventListener("hidden.bs.modal", reopen, { once: true });
      } else reopen();
    },
  },
  computed: {
    frequencies() { return recurringOptions(this.$t, { value: "all", label: this.$t("ui.showAll") }); },
    recurringTasks: function () {
      let tasks = [];
      for (const key in this.$store.getters.repeatingEventList) {
        if (this.repeatingType == "all" || this.repeatingType == this.$store.getters.repeatingEventList[key].type)
          tasks.push(this.$store.getters.repeatingEventList[key]);
      }
      return tasks;
    },
    language: function () {
      return this.$store.getters.config.language;
    },
  },
  watch: {},
};
</script>

<style scoped lang="scss">
.modal-dialog {
  max-width: 800px;
}

.modal-body {
  height: 400px;
  overflow: auto;
  margin-bottom: 0;
}

 .recurring-toolbar { display: flex; align-items: center; gap: 8px 16px; flex-wrap: wrap; min-width: 0; }
.recurring-filter { width: clamp(130px,27vw,208px); max-width: 100%; }
.recurring-close { border: 0; border-radius: 14px; min-width: 44px; min-height: 44px; color: inherit; background: var(--week-petal, #e6ecf4); flex-shrink: 0; }
.recurring-close:focus-visible { outline: 2px solid var(--week-primary, currentColor); }
.recurring-empty { padding: 22px 12px; text-align: center; border-radius: 16px; border: 1px solid var(--week-line, #c7d2de); color: var(--week-muted, inherit); }
.table {
  color: var(--week-ink, #253447);
  border-color: var(--week-line, #c7d2de);
  --bs-table-bg: transparent;
  --bs-table-color: var(--week-ink, #253447);
  --bs-table-hover-bg: var(--week-petal, #e5edf5);
  --bs-table-hover-color: var(--week-onPetal, #253447);
}
.table thead { background: var(--week-surface, #eef2f6); }
.table th:first-child { border-start-start-radius: 12px; }
.table th:last-child { border-start-end-radius: 12px; }
.dark-theme .table {
  color: var(--week-ink, #edf2fc);
  --bs-table-color: var(--week-ink, #edf2fc);
  --bs-table-hover-bg: var(--week-petal, #34475a);
  --bs-table-hover-color: var(--week-onPetal, #edf2fc);
  border-color: var(--week-line, #445467);
}
.dark-theme .table thead { background: var(--week-surface, #283340); }
.recurring-remove {
  border: 0; background: transparent; color: inherit;
  min-width: 44px; min-height: 44px; border-radius: 12px;
}
.recurring-remove:focus-visible { outline: 2px solid var(--week-primary, currentColor); }
.bi-trash {
  cursor: pointer;

  &:hover {
    color: black;
  }

  .dark-theme & {
    color: #babbbe;

    &:hover {
      color: white;
    }
  }
}
.recurrent-heading{
  .dark-theme & {
       color:rgb(222, 222, 222);
  }
 
}

.reccurent-items , .recurring-freq{
    .dark-theme & {
    color: #babbbe;
  }
}

</style>
