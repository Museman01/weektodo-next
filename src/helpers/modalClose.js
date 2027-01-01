import { Modal } from "bootstrap";

// Bootstrap ignores hide() while a modal is entering. Preserve one pending
// user dismissal until shown, without touching the animation or private flags.
const pending = new WeakMap();

export function requestModalClose(dialog) {
  if (!dialog?.classList.contains("show") || pending.has(dialog)) return;
  const modal = Modal.getInstance(dialog);
  if (!modal) return;
  const clear = () => {
    dialog.removeEventListener("shown.bs.modal", afterArrival);
    dialog.removeEventListener("hide.bs.modal", clear);
    dialog.removeEventListener("hidden.bs.modal", clear);
    pending.delete(dialog);
  };
  const afterArrival = () => { clear(); modal.hide(); };
  pending.set(dialog, clear);
  dialog.addEventListener("shown.bs.modal", afterArrival);
  dialog.addEventListener("hide.bs.modal", clear);
  dialog.addEventListener("hidden.bs.modal", clear);
  modal.hide();
}

export function cancelPendingModalClose(dialog) {
  pending.get(dialog)?.();
}
