import { withDb } from "../repositories/withDb.js";
import { profileStorage } from "../platform/workspaceProfile.js";
import { withSyncLock } from "../platform/syncClient.js";
import { Toast, Modal } from "bootstrap";
import isElectron from "is-electron";
import { rrulestr } from "rrule";
import { clearProfileData, parseBackup, readBackup, restoreBackup } from "./backupData.mjs";

function showError(id) {
  new Toast(document.getElementById(id)).show();
}

function closeModal(id) {
  const modal = Modal.getInstance(document.getElementById(id));
  if (modal) modal.hide();
}

export default {
  async export() {
    try {
      const data = await withDb((db) => readBackup(db, profileStorage));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "WeekToDoBackup.wtdb";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      showError("backupError");
    } finally {
      closeModal("exportingModal");
    }
  },
  async import(file) {
    let backup;
    try {
      backup = parseBackup(await file.text(), rrulestr);
    } catch (error) {
      closeModal("importingModal");
      showError("invalidFile");
      return;
    }
    try {
      await withSyncLock(() => withDb((db) => restoreBackup(db, profileStorage, backup)));
      location.reload();
    } catch (error) {
      closeModal("importingModal");
      showError("backupError");
    }
  },
  async clear() {
    try {
      await withSyncLock(() => withDb(db => clearProfileData(db, profileStorage)));
      if (isElectron()) {
        const { ipcRenderer } = require("electron");
        ipcRenderer.send("clear-config");
        ipcRenderer.send("set-tray-context-menu-label", { open: "Open", quit: "Quit" });
        ipcRenderer.send("set-dark-tray-icon", false);
      }
      location.reload();
    } catch (error) {
      showError("clearError");
    }
  },
};
