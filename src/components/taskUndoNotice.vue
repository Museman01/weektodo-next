<template>
  <Teleport v-if="host" :to="host">
    <Transition name="undo-notice" @before-enter="prepareNotice" @before-leave="retireNotice">
      <aside v-if="action || pending || feedback" ref="notice" class="task-undo-notice" @pointerenter="pointerEnter" @pointerleave="pointerLeave"
        @focusin="focusEnter" @focusout="focusLeave">
        <span role="status">{{ $t(feedback || revealError || action?.label || pending?.label) }}</span>
        <button v-if="action?.reveal && !feedback && !pending" type="button" class="task-undo-reveal"
          :aria-label="$t('undo.revealTask')" :aria-disabled="revealing ? 'true' : undefined" @click="reveal">{{ $t("undo.reveal") }}</button>
        <button ref="applyButton" type="button" class="task-undo-apply" :class="{ 'task-undo-apply--spacer': !!feedback }"
          :aria-hidden="feedback ? 'true' : undefined" :tabindex="feedback ? -1 : undefined"
          :aria-disabled="pending || revealing ? 'true' : undefined" @click="undo">{{ $t("ui.undo") }}</button>
        <button ref="closeButton" type="button" class="task-undo-close" :aria-label="$t('phone.close')" @click="dismiss">
          <i class="bi-x-lg" aria-hidden="true"></i>
        </button>
      </aside>
    </Transition>
  </Teleport>
</template>

<script>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { taskUndo } from "../helpers/taskUndo.js";

export default {
  setup() {
    const host = ref(null);
    const feedback = ref("");
    const pending = shallowRef(null), revealing = shallowRef(null);
    const revealError = ref("");
    const notice = ref(null), applyButton = ref(null), closeButton = ref(null);
    let timeout, noticeObserver;
    let hovered = false, focused = false, focusOrigin = null;
    let alive = true;
    const updateHost = () => {
      const modal = [...document.querySelectorAll(".modal.show")].pop();
      // On a phone, keep the notice in the task editor's flex layout. Its
      // body then retains a separate scroll area even when the keyboard opens.
      const content = modal?.matches("#toDoModal.narrow-task:not(.task-details-panel)")
        ? modal.querySelector(".modal-content") : null;
      host.value = content || modal || document.getElementById("app-container");
    };
    const resizeHost = () => nextTick(() => { if (alive) updateHost(); });
    // The page notice is fixed, so its actual height is otherwise absent
    // from the phone's scrollable area. Measure only while mounted, including
    // wrapped translations and the optional View action. Modal notices keep
    // their independent in-flow footer and do not reserve page space.
    watch([notice, host], ([el]) => {
      noticeObserver?.disconnect();
      if (!el) return;
      const root = document.getElementById("app-container");
      const measure = () => {
        if (root && el.parentElement === root) {
          root.style.setProperty("--phone-undo-height", Math.ceil(el.offsetHeight) + "px");
        }
      };
      measure();
      if (typeof ResizeObserver !== "undefined") {
        noticeObserver = new ResizeObserver(measure);
        noticeObserver.observe(el);
      }
    }, { flush: "post" });
    const dismiss = () => {
      const origin = focused ? focusOrigin : null;
      taskUndo.value = null;
      pending.value = null;
      revealing.value = null;
      revealError.value = feedback.value = "";
      hovered = false;
      focused = false;
      focusOrigin = null;
      clearTimeout(timeout);
      if (origin?.isConnected && origin.getClientRects().length) origin.focus({ preventScroll: true });
    };
    const updateTimer = () => {
      clearTimeout(timeout);
      if (!hovered && !focused && !revealing.value && (taskUndo.value || feedback.value))
        timeout = setTimeout(dismiss, feedback.value ? 3600 : 8000);
    };
    const pointerEnter = () => { hovered = true; updateTimer(); };
    const pointerLeave = () => { hovered = false; updateTimer(); };
    const focusEnter = event => {
      if (!focused) focusOrigin = event.relatedTarget;
      focused = true;
      updateTimer();
    };
    const focusLeave = event => {
      if (notice.value?.contains(event.relatedTarget)) return;
      focused = false;
      focusOrigin = null;
      updateTimer();
    };
    const prepareNotice = el => { el.inert = false; el.removeAttribute("aria-hidden"); };
    const retireNotice = el => { el.inert = true; el.setAttribute("aria-hidden", "true"); };
    const reveal = async () => {
      const action = taskUndo.value;
      if (!action?.reveal || pending.value || revealing.value) return;
      revealing.value = action;
      revealError.value = "";
      clearTimeout(timeout);
      let success = false;
      try { success = await action.reveal(); } catch { /* Keep Undo available even if navigation fails. */ }
      if (!alive || revealing.value !== action || taskUndo.value !== action) return;
      revealing.value = null;
      if (!success) revealError.value = "undo.revealFailed";
      updateTimer();
    };
    const undo = async event => {
      const action = taskUndo.value;
      if (!action || pending.value || revealing.value) return;
      pending.value = action;
      taskUndo.value = null;
      clearTimeout(timeout);
      let success = false;
      try { success = await action.restore(); } catch { /* The notice below reports an unsuccessful undo. */ }
      if (!alive || pending.value !== action) return;
      const returnFocus = event?.detail === 0 && document.activeElement === applyButton.value;
      feedback.value = success ? "undo.restored" : "undo.failed";
      pending.value = null;
      if (returnFocus) {
        await nextTick();
        closeButton.value?.focus({ preventScroll: true });
      }
      updateTimer();
    };
    watch(taskUndo, (action) => {
      if (action) pending.value = null;
      revealing.value = null;
      revealError.value = feedback.value = "";
      updateTimer();
    }, { flush: "sync" });
    onMounted(() => {
      updateHost();
      document.addEventListener("shown.bs.modal", updateHost);
      document.addEventListener("hidden.bs.modal", updateHost);
      window.addEventListener("resize", resizeHost);
    });
    onBeforeUnmount(() => {
      alive = false;
      noticeObserver?.disconnect();
      document.getElementById("app-container")?.style.removeProperty("--phone-undo-height");
      clearTimeout(timeout);
      document.removeEventListener("shown.bs.modal", updateHost);
      document.removeEventListener("hidden.bs.modal", updateHost);
      window.removeEventListener("resize", resizeHost);
    });
    return { host, action: taskUndo, pending, revealing, revealError, feedback, notice, applyButton, closeButton, dismiss, reveal,
      pointerEnter, pointerLeave, focusEnter, focusLeave, prepareNotice, retireNotice, undo };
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
.task-undo-notice .task-undo-reveal { color: var(--week-primary, #285d7e); font-weight: 650; }
.task-undo-notice :is(.task-undo-apply, .task-undo-reveal)[aria-disabled="true"] { opacity: .65; cursor: wait; }
.task-undo-notice .task-undo-apply--spacer { visibility: hidden; }
.task-undo-close { min-width: 40px; }
.undo-notice-enter-active { transition: opacity 245ms cubic-bezier(.24,.24,.36,1), transform 280ms cubic-bezier(.25,.44,.33,1.07); }
.undo-notice-leave-active { transition: opacity 200ms cubic-bezier(.37,.05,.58,1), transform 200ms cubic-bezier(.37,.05,.58,1); }
.undo-notice-enter-from { opacity: 0; transform: translateY(10px); }
.undo-notice-leave-to { opacity: 0; transform: translateY(4px); }
@media (max-width: 700px), (max-width: 960px) and (max-height: 600px) and (pointer: coarse) {
  .task-undo-notice { bottom: calc(82px + env(safe-area-inset-bottom)); gap: 6px; padding-inline: 10px 5px; }
  .task-undo-notice > span { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .task-undo-notice button { flex: 0 0 auto; min-width: 44px; min-height: 44px; }
  .modal .task-undo-notice { bottom: max(12px, env(safe-area-inset-bottom)); }
  #toDoModal.narrow-task .modal-content > .task-undo-notice {
    position: relative; inset: auto; translate: none; flex: 0 0 auto;
    align-self: center; margin: 4px auto max(8px, env(safe-area-inset-bottom));
    max-width: calc(100% - 24px);
  }
  /* The in-flow footer fades within its reserved space instead of sliding
     into the viewport edge (even during the first reduced-motion frame). */
  #toDoModal.narrow-task .modal-content > .task-undo-notice.undo-notice-enter-from,
  #toDoModal.narrow-task .modal-content > .task-undo-notice.undo-notice-leave-to { transform: none; }
}
@media (prefers-reduced-motion: reduce) { .undo-notice-enter-active, .undo-notice-leave-active { transition: none; } }
</style>
