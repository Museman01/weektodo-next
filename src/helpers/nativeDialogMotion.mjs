import { allowsMotion } from "./uiMotion.mjs";

const exits = new WeakMap();

export const isNativeDialogExiting = dialog => exits.has(dialog);

export function waitForNativeDialogClose(dialog) {
  return exits.get(dialog)?.promise || Promise.resolve(true);
}

export function cancelNativeDialogExit(dialog) {
  exits.get(dialog)?.cancel();
}

// Some engines support ordinary CSS transitions but not retention in the
// native top layer. Animate before close in that case, keeping the browser
// modal semantics until the departure ends. Never animate reduced motion.
export function closeNativeDialog(dialog, afterClose) {
  if (!dialog?.open) { afterClose?.(); return Promise.resolve(true); }
  if (exits.has(dialog)) return exits.get(dialog).promise;
  const nativeExit = window.CSS?.supports("overlay", "auto") &&
    window.CSS?.supports("transition-behavior", "allow-discrete");
  if (!allowsMotion() || nativeExit || !dialog.animate) {
    dialog.close();
    afterClose?.();
    return Promise.resolve(true);
  }
  const style = getComputedStyle(dialog);
  const from = { opacity: Number(style.opacity), translate: style.translate === "none" ? "0 0" : style.translate };
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  const block = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  for (const event of ["keydown", "click", "cancel", "submit"]) dialog.addEventListener(event, block, true);
  const token = { promise, cancel: () => finish(false) };
  exits.set(dialog, token);
  dialog.classList.add("app-native-dialog-compat-exit");
  const animation = dialog.animate([from, { opacity: 0, translate: "0 5px" }], {
    duration: 175, easing: "cubic-bezier(.25,.65,.35,1)", fill: "forwards",
  });
  const timer = setTimeout(() => finish(true), 250);
  function finish(close) {
    if (exits.get(dialog) !== token) return;
    exits.delete(dialog);
    clearTimeout(timer);
    for (const event of ["keydown", "click", "cancel", "submit"]) dialog.removeEventListener(event, block, true);
    if (close && dialog.open) dialog.close();
    animation.cancel();
    dialog.classList.remove("app-native-dialog-compat-exit");
    if (close) afterClose?.();
    resolve(close);
  }
  animation.finished.then(() => finish(true), () => finish(true));
  return promise;
}

export async function waitForNativeDialogPaint(dialog) {
  if (!dialog?.isConnected) return;
  await new Promise(resolve => requestAnimationFrame(resolve));
  const transitions = dialog.getAnimations?.() || [];
  if (!transitions.length) return;
  await Promise.race([Promise.allSettled(transitions.map(animation => animation.finished)), new Promise(resolve => setTimeout(resolve, 350))]);
}
