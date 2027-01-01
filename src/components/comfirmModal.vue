<template>
  <div ref="dialog" class="modal fade" :id="id" tabindex="-1" :aria-labelledby="id + '-title'"
    :aria-describedby="id + '-description'" aria-hidden="true"
    :data-settings-confirm-zoomed="settingsConfirmZoom > 1.01 ? 'true' : undefined"
    :style="{ '--settings-confirm-zoom': settingsConfirmZoom }" @focusin="rememberArrivalFocus">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-body">
          <div class="d-flex flex-row">
            <i :class="ico" aria-hidden="true" class="main-icon" style="font-size: 38px; margin-right: 30px"></i>
            <div style="margin-top: 2px">
              <h6 :id="id + '-title'" class="modal-title">{{ title }}</h6>
              <p :id="id + '-description'" class="modal-title mb-0" style="font-size: 0.9rem">
                {{ text }}
              </p>
            </div>
          </div>
        </div>
        <div class="horizontal-divider"></div>
        <div class="modal-footer d-flex">
          <button ref="cancel" type="button" class="btn flex-fill" @click="onCancel"> {{ $t("ui.cancel") }} </button>
          <button type="button" class="btn flex-fill" @click="onOk"> {{
              okText
          }} </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { Modal } from "bootstrap";
import { mobilePlannerQuery } from "../helpers/plannerLayout.mjs";

export default {
  name: "comfirmModal",
  props: {
    id: { required: true },
    title: { required: true },
    text: { required: true },
    okText: { required: true },
    ico: { required: true },
  },
  data() { return { settingsConfirmNarrow: window.matchMedia(mobilePlannerQuery).matches }; },
  computed: {
    isSettingsConfirmation() { return this.id === "restoreBackupModal" || this.id === "clearDataModal"; },
    settingsConfirmZoom() {
      return this.isSettingsConfirmation && !this.settingsConfirmNarrow
        ? (Number(this.$store.getters.config.zoom) || 100) / 100 : 1;
    },
  },
  mounted() {
    if (this.isSettingsConfirmation) {
      this.confirmViewport = window.matchMedia(mobilePlannerQuery);
      this.confirmViewport.addEventListener?.("change", this.updateConfirmationViewport);
      document.addEventListener("keydown", this.onArrivalEscape, true);
      this.$refs.dialog.addEventListener("mousedown", this.onArrivalMouseDown, true);
      this.$refs.dialog.addEventListener("click", this.onArrivalBackdrop, true);
    }
    const dialog = this.$refs.dialog;
    this.settled = true;
    dialog.addEventListener("show.bs.modal", this.onShow);
    dialog.addEventListener("shown.bs.modal", this.onShown);
    dialog.addEventListener("hide.bs.modal", this.onHide);
    dialog.addEventListener("hidden.bs.modal", this.onHidden);
  },
  beforeUnmount() {
    this.confirmViewport?.removeEventListener?.("change", this.updateConfirmationViewport);
    const dialog = this.$refs.dialog;
    if (this.isSettingsConfirmation) {
      document.removeEventListener("keydown", this.onArrivalEscape, true);
      dialog.removeEventListener("mousedown", this.onArrivalMouseDown, true);
      dialog.removeEventListener("click", this.onArrivalBackdrop, true);
    }
    dialog.removeEventListener("show.bs.modal", this.onShow);
    dialog.removeEventListener("shown.bs.modal", this.onShown);
    dialog.removeEventListener("hide.bs.modal", this.onHide);
    dialog.removeEventListener("hidden.bs.modal", this.onHidden);
  },
  methods: {
    updateConfirmationViewport() { this.settingsConfirmNarrow = this.confirmViewport.matches; },
    isVisibleArrival() {
      return this.arrivalPending && this.$refs.dialog?.classList.contains("show");
    },
    onArrivalEscape(event) {
      // Bootstrap's focus trap and hide() become ready only after entrance.
      // Honor a real first cancellation even while focus is on the opener.
      if (event.key !== "Escape" || !this.isVisibleArrival()) return;
      event.preventDefault();
      event.stopPropagation();
      this.onCancel();
    },
    onArrivalMouseDown(event) {
      this.arrivalBackdropDown = this.isVisibleArrival() && event.target === this.$refs.dialog;
    },
    onArrivalBackdrop(event) {
      // Preserve Bootstrap's no-dismiss behavior for a drag from the content.
      const fromBackdrop = this.arrivalBackdropDown;
      this.arrivalBackdropDown = false;
      if (!fromBackdrop || !this.isVisibleArrival() || event.target !== this.$refs.dialog) return;
      event.preventDefault();
      event.stopPropagation();
      this.onCancel();
    },
    onShow(event) {
      if (event.target !== this.$refs.dialog) return;
      // Stay active until Bootstrap has released the backdrop and body lock.
      this.$refs.dialog.dataset.confirmActive = "true";
      const trigger = event.relatedTarget || document.activeElement;
      const menu = trigger?.closest?.(".dropdown-menu");
      this.returnTarget = menu ? document.getElementById(menu.getAttribute("aria-labelledby")) : trigger;
      this.settled = false;
      this.arrivalPending = true;
      this.arrivalFocus = null;
      this.closeAfterArrival = false;
      this.arrivalBackdropDown = false;
    },
    rememberArrivalFocus(event) {
      const target = event.target;
      if (this.arrivalPending && target !== this.$refs.dialog && this.$refs.dialog?.contains(target)) this.arrivalFocus = target;
    },
    onShown(event) {
      if (event.target !== this.$refs.dialog) return;
      const focus = this.arrivalFocus;
      this.arrivalPending = false;
      this.arrivalFocus = null;
      if (this.closeAfterArrival) { Modal.getInstance(this.$refs.dialog)?.hide(); return; }
      // Destructive action is never the default keyboard selection.
      const target = focus?.isConnected && focus.getClientRects().length ? focus : this.$refs.cancel;
      target?.focus({ preventScroll: true });
    },
    onHide(event) {
      if (event.target !== this.$refs.dialog || this.settled) return;
      // Escape or a backdrop dismissal is cancellation, not consent.
      this.settled = true;
      this.$emit("onCancel");
    },
    onHidden(event) {
      if (event.target !== this.$refs.dialog) return;
      delete this.$refs.dialog.dataset.confirmActive;
      const target = this.returnTarget;
      this.returnTarget = null;
      this.arrivalPending = false;
      this.settled = true;
      if (target?.isConnected && target.getClientRects().length && !target.disabled && !document.querySelector(".modal.show, dialog[open]")) {
        target.focus({ preventScroll: true });
      }
    },
    settle(event) {
      if (this.settled) return;
      this.settled = true;
      // Own dismissal here: Bootstrap's delegated dismiss listener runs
      // before Vue's button callback and would revoke the intended action.
      if (this.arrivalPending) this.closeAfterArrival = true;
      this.$emit(event);
      if (!this.arrivalPending) Modal.getInstance(this.$refs.dialog)?.hide();
    },
    onOk() { this.settle("onOk"); },
    onCancel() { this.settle("onCancel"); }
  }
};
</script>

<style scoped>
/* Long data replacement warnings must fit the physical viewport at desktop
   zoom, with their action row always visible and the warning scrollable. */
[data-settings-confirm-zoomed="true"] { --dialog-offset: 0px; }
[data-settings-confirm-zoomed="true"] .modal-dialog {
  max-width: min(500px, calc(100vw / var(--settings-confirm-zoom) - 24px));
  min-height: calc(100dvh / var(--settings-confirm-zoom) - 24px);
  margin: 12px auto;
}
[data-settings-confirm-zoomed="true"] .modal-content {
  max-height: calc(100dvh / var(--settings-confirm-zoom) - 24px);
  min-height: 0; overflow: hidden;
}
[data-settings-confirm-zoomed="true"] .modal-body { min-height: 0; flex: 1 1 auto; overflow: auto; }
[data-settings-confirm-zoomed="true"] .modal-footer,
[data-settings-confirm-zoomed="true"] .horizontal-divider { flex-shrink: 0; }
.modal-content {
  border: none;
  border-radius: 0.4rem;
  padding: 10px 20px;
}

.dark-theme .modal-content {
  background-color: #21262d;
  border: 1px solid #30363d;
}

.main-icon {
  margin-top: 5px;
  background: -webkit-linear-gradient(180deg,
      rgba(89, 66, 141, 1) 0%,
      rgba(114, 78, 156, 1) 90%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.dark-theme .main-icon {
  background: -webkit-linear-gradient(180deg,
      rgb(115, 75, 176) 0%,
      rgb(147, 110, 203) 90%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}
</style>