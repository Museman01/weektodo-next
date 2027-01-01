<template>
  <dialog ref="dialog" class="list-clipboard-dialog app-native-dialog" :aria-label="$t(labelKey)" @close="restore" @cancel.prevent="close" @keydown.esc.stop>
    <div class="list-clipboard-heading">
      <h2>{{ $t(labelKey) }}</h2>
      <button type="button" class="list-order-control" :aria-label="$t('phone.close')" @click="close"><i class="bi-x-lg" aria-hidden="true"></i></button>
    </div>
    <p>{{ $t('ui.copyTasksManual') }}</p>
    <textarea ref="text" readonly :value="text" :aria-label="$t(labelKey)" rows="7"></textarea>
    <button type="button" class="list-clipboard-select" @click="selectText">{{ $t('ui.selectTaskText') }}</button>
  </dialog>
</template>

<script>
import { listTasksText } from "../helpers/listTasksText.mjs";
import { closeNativeDialog, cancelNativeDialogExit, waitForNativeDialogPaint } from "../helpers/nativeDialogMotion.mjs";
export default {
  props: { labelKey: { type: String, default: "ui.copyTasks" } },
  data() { return { text: "", origin: null, copyRequest: 0 }; },
  beforeUnmount() {
    cancelNativeDialogExit(this.$refs.dialog);
    this.stopZoomTracking();
  },
  methods: {
    copy(tasks, origin, isCurrent) {
      return this.copyText(listTasksText(tasks), origin, isCurrent);
    },
    async copyText(text, origin, isCurrent = () => true) {
      if (!text) return false;
      const request = ++this.copyRequest;
      const active = () => request === this.copyRequest && this.$refs.dialog?.isConnected &&
        origin?.isConnected && origin.getClientRects().length > 0 && isCurrent();
      try {
        await navigator.clipboard.writeText(text);
        return active();
      } catch {
        // A browser may deny clipboard access; show the same text locally.
        if (!active()) return false;
        // Permission prompts can settle after the user has navigated or
        // opened another modal. Do not put an obsolete copy on top of it.
        const dialog = this.$refs.dialog;
        if ([...document.querySelectorAll("dialog[open], .modal.show")].some(
          surface => surface !== dialog && !surface.contains(origin))) return false;
        if (document.body.classList.contains("modal-open") && !origin.closest(".modal.show")) return false;
        this.origin = origin;
        this.text = text;
        cancelNativeDialogExit(dialog);
        // Set the desktop zoom cap before the first top-layer frame.
        this.trackZoom();
        if (!this.$refs.dialog.open) this.$refs.dialog.showModal();
        await this.$nextTick();
        if (active() && dialog.open) this.selectText();
        return false;
      }
    },
    updateDialogZoom() {
      const dialog = this.$refs.dialog;
      if (!dialog) return;
      const root = dialog.closest(".app-body");
      const zoom = (root ? parseFloat(getComputedStyle(root).zoom) : Number(dialog.currentCSSZoom)) || 1;
      if (zoom > 1.01) {
        dialog.style.setProperty("--clipboard-layout-zoom", zoom);
        dialog.classList.add("clipboard-zoomed");
      } else {
        dialog.style.removeProperty("--clipboard-layout-zoom");
        dialog.classList.remove("clipboard-zoomed");
      }
    },
    trackZoom() {
      if (!this.clipboardZoomTracking) {
        window.addEventListener("resize", this.updateDialogZoom);
        this.clipboardZoomTracking = true;
      }
      this.updateDialogZoom();
    },
    stopZoomTracking() {
      if (this.clipboardZoomTracking) window.removeEventListener("resize", this.updateDialogZoom);
      this.clipboardZoomTracking = false;
      this.$refs.dialog?.style.removeProperty("--clipboard-layout-zoom");
      this.$refs.dialog?.classList.remove("clipboard-zoomed");
    },
    dismiss() {
      this.copyRequest++;
      if (this.$refs.dialog?.open) {
        cancelNativeDialogExit(this.$refs.dialog);
        this.origin = null;
        this.$refs.dialog.close();
      }
    },
    close() { closeNativeDialog(this.$refs.dialog); },
    selectText() {
      this.$refs.text?.focus();
      this.$refs.text?.select();
    },
    async restore() {
      if (this.$refs.dialog?.open) return;
      this.stopZoomTracking();
      const origin = this.origin;
      const request = this.copyRequest;
      this.origin = null;
      if (origin?.isConnected) origin.focus();
      await waitForNativeDialogPaint(this.$refs.dialog);
      if (!this.$refs.dialog?.open && request === this.copyRequest) this.text = "";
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
.list-clipboard-dialog.clipboard-zoomed {
  width: min(440px, calc(100vw / var(--clipboard-layout-zoom) - 12px));
  max-height: calc(100dvh / var(--clipboard-layout-zoom) - 12px);
  overscroll-behavior: contain;
}
.list-clipboard-dialog.clipboard-zoomed textarea {
  max-height: calc(45dvh / var(--clipboard-layout-zoom));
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
