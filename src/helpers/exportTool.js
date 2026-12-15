import storageRepository from "../repositories/storageRepository";
import dbRepository from "../repositories/dbRepository";
import { Toast, Modal } from "bootstrap";
import isElectron from "is-electron";
import { rrulestr } from "rrule";
import { parseBackup, readBackup, restoreBackup } from "./backupData.mjs";

function withDb(operation) {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = dbRepository.open();
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Database is busy"));
    };
    request.onsuccess = async () => {
      const db = request.result;
      try {
        if (!blocked) resolve(await operation(db));
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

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
      const data = await withDb((db) => readBackup(db, localStorage));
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
      await withDb((db) => restoreBackup(db, localStorage, backup));
      location.reload();
    } catch (error) {
      closeModal("importingModal");
      showError("backupError");
    }
  },
  clear() {
    if (isElectron()) {
      const { ipcRenderer } = require("electron");
      ipcRenderer.send("clear-config");
    }

    storageRepository.clean();
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      var db = event.target.result;
      let request = dbRepository.clear(db, "todo_lists");
      request.onsuccess = function () {
        let request2 = dbRepository.clear(db, "repeating_events");
        request2.onsuccess = function () {
          let request3 = dbRepository.clear(db, "repeating_events_by_date");
          request3.onsuccess = function () {
            location.reload();
          };
        };
      };
    };
  },
};
