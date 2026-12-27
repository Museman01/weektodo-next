import { test } from "node:test";
import assert from "node:assert/strict";
import { listTasksText } from "../src/helpers/listTasksText.mjs";

test("list copy preserves task ordering and scheduled times without including notes or changing tasks", () => {
  const tasks = [
    { text: "第一项", time: "09:30", note: "private", subTaskList: [{ text: "private child" }] },
    { text: "Done", checked: true, description: "private description" }
  ];
  const before = JSON.stringify(tasks);
  assert.equal(listTasksText(tasks), "- 第一项 [09:30]\n- Done");
  assert.equal(JSON.stringify(tasks), before);
  assert.equal(listTasksText([]), "");
  assert.equal(listTasksText(null), "");
});
