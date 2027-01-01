import dbRepository from "./dbRepository";
import { withDb } from "./withDb.js";
import { removeRecurringSeries } from "./removeRecurringSeries.mjs";
import { saveRecurringDefinition, syncRecurringDate } from "./syncRecurringDate.mjs";

export default {
  saveDefinition(event, date, source) {
    return withDb(db => saveRecurringDefinition(db, event, date, source));
  },
  syncDate(date, requestedIds, today, reorder) {
    return withDb(db => syncRecurringDate(db, date, requestedIds, today, reorder));
  },
  update(repeatingEventId, repeatingEvent) {
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      let db = event.target.result;
      dbRepository.update(db, "repeating_events", repeatingEventId, repeatingEvent);
    };
  },
  removeSeries(repeatingEventId, today, affectedListIds, retain) {
    return withDb(db => removeRecurringSeries(db, repeatingEventId, today, affectedListIds, retain));
  },
  remove(repeatingEventId) {
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      let db = event.target.result;
      dbRepository.delete(db, "repeating_events", repeatingEventId);
    };
  },
};
