<template>
  <div class="modal fade" id="RecurrentEventsModal" ref="managerDialog" tabindex="-1" aria-labelledby="recurring-title" aria-hidden="true"
    :data-recurring-layout-zoomed="desktopZoom > 1.01 ? 'true' : undefined" :style="{ '--recurring-layout-zoom': desktopZoom }">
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
import { requestModalClose, cancelPendingModalClose } from "../helpers/modalClose.js";
import repeatingEventHelper from "../helpers/repeatingEvents.js";
import comfirmModal from "../components/comfirmModal.vue";
import moment from "moment";
import plannerSelect from "../components/plannerSelect.vue";
import { recurringOptions } from "../helpers/recurringOptions.mjs";

export default {
  name: "RecurrentEventsModal",
  props: { desktopZoom: { type: Number, default: 1 } },
  components: {
    comfirmModal, plannerSelect,
  },
  data() {
    return {
      index: 0,
      idToRemove: null,
      removePending: false,
      pendingConfirmation: null,
      managerCloseRequested: false,
      repeatingType: "all",
    };
  },
  mounted() {
    this.$refs.managerDialog.addEventListener("show.bs.modal", this.resetManagerArrival);
  },
  beforeUnmount() {
    const dialog = this.$refs.managerDialog;
    this.cancelPendingConfirmation();
    cancelPendingModalClose(dialog);
    dialog.removeEventListener("show.bs.modal", this.resetManagerArrival);
  },
  methods: {
    resetManagerArrival() {
      this.cancelPendingConfirmation();
      this.managerCloseRequested = false;
    },
    cancelPendingConfirmation() {
      if (!this.pendingConfirmation) return;
      this.$refs.managerDialog.removeEventListener("hidden.bs.modal", this.pendingConfirmation);
      this.pendingConfirmation = null;
      this.removePending = false;
      this.idToRemove = null;
    },
    closeRecurringManager() {
      // A separate explicit dismissal supersedes a queued confirmation.
      this.managerCloseRequested = true;
      this.cancelPendingConfirmation();
      requestModalClose(this.$refs.managerDialog);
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
      const current = this.$refs.managerDialog;
      if (this.removePending || this.managerCloseRequested || !current?.classList.contains("show")) return;
      this.removePending = true;
      this.idToRemove = id;
      const confirmation = document.getElementById("removeReModal");
      // Open only after the previous backdrop finishes leaving, unless
      // the user explicitly dismisses the manager before that handoff.
      this.pendingConfirmation = () => {
        this.pendingConfirmation = null;
        Modal.getOrCreateInstance(confirmation, { backdrop: "static" }).show();
      };
      current.addEventListener("hidden.bs.modal", this.pendingConfirmation, { once: true });
      requestModalClose(current);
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

// Fit the manager to the physical viewport under desktop application zoom.
// Its header and picker remain outside the independently scrolling task table.
// Keep Bootstrap's live modal classes across responsive zoom changes.
[data-recurring-layout-zoomed="true"] {
  --dialog-offset: 0px;
  .modal-dialog {
    max-width: min(800px, calc(100vw / var(--recurring-layout-zoom) - 24px));
    min-height: calc(100dvh / var(--recurring-layout-zoom) - 24px);
    margin: 12px auto;
  }
  .modal-content {
    max-height: calc(100dvh / var(--recurring-layout-zoom) - 24px);
    min-height: 0;
  }
  .modal-header { flex-shrink: 0; }
  .modal-body { min-height: 0; flex: 1 1 auto; }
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
