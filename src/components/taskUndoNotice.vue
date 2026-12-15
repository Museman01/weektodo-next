<template>
  <Teleport v-if="host" :to="host">
    <Transition name="undo-notice">
      <aside v-if="action || pending || feedback" class="task-undo-notice" @pointerenter="pause" @pointerleave="resume"
        @focusin="pause" @focusout="resume">
        <span role="status">{{ $t(feedback || action?.label || pending?.label) }}</span>
        <button type="button" class="task-undo-apply" :class="{ 'task-undo-apply--spacer': !!feedback }"
          :aria-hidden="feedback ? 'true' : undefined" :tabindex="feedback ? -1 : undefined"
          :aria-disabled="pending ? 'true' : undefined" @click="undo">{{ $t("ui.undo") }}</button>
        <button type="button" class="task-undo-close" :aria-label="$t('phone.close')" @click="dismiss">
          <i class="bi-x-lg" aria-hidden="true"></i>
        </button>
      </aside>
    </Transition>
  </Teleport>
</template>

<script>
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { taskUndo } from "../helpers/taskUndo.js";

export default {
  setup() {
    const host = ref(null);
    const feedback = ref("");
    const pending = shallowRef(null);
    let timeout;
    let hover = false;
    let alive = true;
    const updateHost = () => {
      host.value = [...document.querySelectorAll(".modal.show")].pop() || document.getElementById("app-container");
    };
    const dismiss = () => {
      taskUndo.value = null;
      pending.value = null;
      feedback.value = "";
      clearTimeout(timeout);
    };
    const resume = () => {
      hover = false;
      clearTimeout(timeout);
      if (taskUndo.value || feedback.value) timeout = setTimeout(dismiss, feedback.value ? 3600 : 8000);
    };
    const pause = () => { hover = true; clearTimeout(timeout); };
    const undo = async () => {
      const action = taskUndo.value;
      if (!action || pending.value) return;
      pending.value = action;
      taskUndo.value = null;
      clearTimeout(timeout);
      let success = false;
      try { success = await action.restore(); } catch { /* The notice below reports an unsuccessful undo. */ }
      if (!alive || pending.value !== action) return;
      feedback.value = success ? "undo.restored" : "undo.failed";
      pending.value = null;
      if (!hover) resume();
    };
    watch(taskUndo, (action) => {
      if (action) pending.value = null;
      feedback.value = "";
      if (!hover) resume();
    }, { flush: "sync" });
    onMounted(() => {
      updateHost();
      document.addEventListener("shown.bs.modal", updateHost);
      document.addEventListener("hidden.bs.modal", updateHost);
    });
    onBeforeUnmount(() => {
      alive = false;
      clearTimeout(timeout);
      document.removeEventListener("shown.bs.modal", updateHost);
      document.removeEventListener("hidden.bs.modal", updateHost);
    });
    return { host, action: taskUndo, pending, feedback, dismiss, pause, resume, undo };
  },
};
</script>

<style scoped>
.task-undo-notice {
  position: fixed; z-index: 1090; inset-inline-start: 50%; translate: -50% 0;
  bottom: max(17px, env(safe-area-inset-bottom)); width: max-content; max-width: calc(100vw - 22px);
  display: flex; align-items: center; gap: 9px; padding: 4px 7px 4px 14px;
  color: var(--week-ink, #263748); background: var(--week-raised, #fbfcfd);
  border: 1px solid var(--week-line, #bbc7d0); border-radius: 18px;
  box-shadow: 0 5px 20px #0002; font-size: .91rem;
}
.dark-theme .task-undo-notice { color: var(--week-ink, #e3e9ee); background: var(--week-raised, #242c35); border-color: var(--week-line, #475360); }
.task-undo-notice button { color: inherit; background: transparent; border: 0; min-height: 44px; padding: 0 9px; border-radius: 12px; }
.task-undo-notice button:focus-visible { outline: 2px solid var(--week-primary, #377295); }
.task-undo-notice .task-undo-apply { background: var(--week-petal, #dce8f0); color: var(--week-onPetal, #24435a); font-weight: 700; }
.task-undo-notice .task-undo-apply[aria-disabled="true"] { opacity: .65; cursor: wait; }
.task-undo-notice .task-undo-apply--spacer { visibility: hidden; }
.task-undo-close { min-width: 40px; }
.undo-notice-enter-active { transition: opacity 245ms cubic-bezier(.24,.24,.36,1), transform 280ms cubic-bezier(.25,.44,.33,1.07); }
.undo-notice-leave-active { transition: opacity 200ms cubic-bezier(.37,.05,.58,1), transform 200ms cubic-bezier(.37,.05,.58,1); }
.undo-notice-enter-from { opacity: 0; transform: translateY(10px); }
.undo-notice-leave-to { opacity: 0; transform: translateY(4px); }
@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  .task-undo-notice { bottom: calc(82px + env(safe-area-inset-bottom)); }
  .modal .task-undo-notice { bottom: max(12px, env(safe-area-inset-bottom)); }
}
@media (prefers-reduced-motion: reduce) { .undo-notice-enter-active, .undo-notice-leave-active { transition: none; } }
</style>
