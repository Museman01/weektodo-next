import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { plannerDateRange, compactListsPanel, readWeekSummaries, dayWorkload } from "../src/helpers/plannerOverview.mjs";

test("desktop caption follows fitted visible dates, including previous-day and year boundaries", () => {
  assert.equal(plannerDateRange("20261227", 1, false, "en-US"), "Dec 27, 2026");
  assert.match(plannerDateRange("20261229", 6, false, "en-US"), /2026.*2027/);
  assert.match(plannerDateRange("20261229", 6, true, "en-US"), /28/);
  assert.equal(plannerDateRange("not-a-date", 6, false), "");
  assert.equal(plannerDateRange("20260231", 1, false), "");
});

test("compact empty lists only when both sections are visible and no lists exist", () => {
  assert.equal(compactListsPanel(true, true, 0), true);
  for (const args of [[true,true,1],[true,false,0],[false,true,0]]) assert.equal(compactListsPanel(...args), false);
});

test("week workload preserves completed tasks and predicts recurring instances without duplicating", () => {
  const tasks = [{checked:true,repeatingEvent:"a"},{checked:false,text:"ordinary"}];
  const schedule = ["a","a","b","c","removed"];
  const known = {a:{}, b:{}, c:{}};
  assert.deepEqual(dayWorkload(tasks,schedule,{c:true},known), {completed:1,total:3,pending:2});
  assert.deepEqual(dayWorkload([],[],{},{}), {completed:0,total:0,pending:0});
});

test("reading a seven-day overview does not generate or update stored tasks", async () => {
  const db = await new Promise((resolve, reject) => {
    const req = new IDBFactory().open("week");
    req.onupgradeneeded = () => {
      req.result.createObjectStore("todo_lists");
      req.result.createObjectStore("repeating_events_by_date");
    };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
  await new Promise((resolve,reject) => {
    const tx = db.transaction(["todo_lists","repeating_events_by_date"], "readwrite");
    tx.objectStore("todo_lists").put([{text:"sample",checked:false}], "20261227");
    tx.objectStore("repeating_events_by_date").put({r:true},"20261227");
    tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
  });
  const result = await readWeekSummaries(db, ["20261227","20261228"]);
  assert.equal(result["20261227"].tasks[0].text, "sample");
  assert.deepEqual(result["20261227"].occurrences, {r:true});
  assert.deepEqual(result["20261228"], {tasks:[],occurrences:{}});
  const count = await new Promise(resolve => {
    const req=db.transaction("todo_lists").objectStore("todo_lists").count();
    req.onsuccess=()=>resolve(req.result);
  });
  assert.equal(count, 1); db.close();
});
