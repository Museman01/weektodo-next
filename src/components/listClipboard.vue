<template>
  <dialog ref="dialog" class="list-clipboard-dialog" :aria-label="$t('ui.copyTasks')" @close="restore">
    <div class="list-clipboard-heading">
      <h2>{{ $t('ui.copyTasks') }}</h2>
      <button type="button" class="list-order-control" :aria-label="$t('phone.close')" @click="$refs.dialog.close()"><i class="bi-x-lg" aria-hidden="true"></i></button>
    </div>
    <p>{{ $t('ui.copyTasksManual') }}</p>
    <textarea ref="text" readonly :value="text" :aria-label="$t('ui.copyTasks')" rows="7"></textarea>
    <button type="button" class="list-clipboard-select" @click="selectText">{{ $t('ui.selectTaskText') }}</button>
  </dialog>
</template>

<script>
import { listTasksText } from "../helpers/listTasksText.mjs";
export default {
  data() { return { text: "", origin: null }; },
  methods: {
    async copy(tasks, origin) {
      const text = listTasksText(tasks);
      if (!text) return false;
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // A browser may deny clipboard access; show the same text locally.
        if (!this.$refs.dialog?.isConnected) return false;
        this.origin = origin;
        this.text = text;
        if (!this.$refs.dialog.open) this.$refs.dialog.showModal();
        await this.$nextTick();
        this.selectText();
        return false;
      }
    },
    selectText() {
      this.$refs.text?.focus();
      this.$refs.text?.select();
    },
    restore() {
      const origin = this.origin;
      this.text = "";
      this.origin = null;
      if (origin?.isConnected) origin.focus();
    },
  },
};
</script>

<style scoped lang="scss">
.list-clipboard-dialog {
  box-sizing: border-box; width: min(440px, calc(100% - 24px)); max-height: calc(100dvh - 24px);
  border: 1px solid var(--week-line, #ddd); border-radius: 18px; padding: 16px;
  background: var(--week-floor, #fff); color: var(--week-ink, #222);
  overflow-y: auto; box-shadow: 0 14px 42px rgb(0 0 0 / .2);
}
.list-clipboard-dialog::backdrop { background: rgba(9, 16, 25, .48); }
.list-clipboard-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.list-clipboard-heading h2 { margin: 0; font-size: 20px; }
.list-clipboard-dialog p { margin: 8px 0; font-size: 14px; }
.list-clipboard-dialog textarea {
  width: 100%; min-height: 110px; max-height: 45dvh; resize: vertical; font-size: 16px;
  padding: 10px; border-radius: 10px; border: 1px solid var(--week-line, #ddd);
  color: inherit; background: var(--week-raised, #f7f7f7); user-select: text; -webkit-user-select: text;
}
.list-clipboard-dialog button {
  min-width: 44px; min-height: 44px; border-radius: 10px; padding: 6px 12px;
  border: 1px solid var(--week-line, #ddd); background: var(--week-raised, #f7f7f7); color: inherit;
}
.list-clipboard-dialog button:focus-visible { outline: 2px solid var(--week-primary, #5275ac); outline-offset: 2px; }
.list-clipboard-select { margin-top: 8px; width: 100%; }
</style>
