/* Disposable browser profiles only. Verify safe destructive confirmation
 * controls, one-shot semantics, and exact persisted list identity. */
const assert = require("node:assert/strict");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:8765/";
const listOf = (page, name) => page.locator(".desktop-planner .to-do-list-container")
  .filter({ has: page.locator(".custom-list-name").getByText(name, { exact: true }) });

async function onboard(page, theme = "classic") {
  await page.goto(base);
  const welcome = page.locator("#welcomeModal");
  await welcome.getByRole("button", { name: /Next/ }).waitFor();
  await welcome.getByRole("button", { name: /Next/ }).click();
  await welcome.locator('.welcome-style-card[data-style="' + theme + '"]').click();
  for (let i = 0; i < 2; i++) await welcome.getByRole("button", { name: /Next/ }).click();
  await welcome.getByRole("button", { name: "Start planning" }).click();
  await welcome.waitFor({ state: "hidden" });
}

async function createList(page, name, task) {
  const desktop = page.locator(".desktop-planner");
  await desktop.locator(".rail-new-list").click();
  const editor = desktop.locator(".custom-todo-input:visible");
  await editor.fill(name);
  await editor.press("Enter");
  await editor.waitFor({ state: "hidden" });
  const list = listOf(page, name);
  await list.waitFor();
  await list.locator(".new-todo-input").fill(task);
  await list.locator(".new-todo-input").press("Enter");
  await list.getByText(task, { exact: true }).waitFor();
  return { list, id: (await list.getAttribute("id")).slice(4) };
}

async function openListConfirmation(list, id) {
  const trigger = list.locator(".list-menu-button");
  await trigger.click();
  const action = list.locator('[data-bs-target="#' + id + '"]');
  if (!(await action.isVisible())) { await trigger.focus(); await trigger.press("Enter"); }
  await action.click();
}

async function checkFocus(page, locator) {
  await page.waitForFunction(el => document.activeElement === el, await locator.elementHandle(), { timeout: 3000 });
}

async function checkLabelsAndCancel(browser, engine) {
  for (const theme of ["classic", "lagoon", "glassClear"]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US", serviceWorkers: "block", reducedMotion });
      try {
        const page = await ctx.newPage(), errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await onboard(page, theme);
        const { list } = await createList(page, "Safe confirmation list", "Keep this synthetic task");
        const listMenu = list.locator(".list-menu-button");
        const settings = page.locator("#configModal");
        const cases = [
          ["clearListModal", "Clear List", () => openListConfirmation(list, "clearListModal")],
          ["customListRemoveModal", "Delete List", () => openListConfirmation(list, "customListRemoveModal")],
          ["clearDataModal", "Clear data", async () => {
            await page.locator('.side-bar [data-bs-target="#configModal"]').click();
            await settings.locator("#config-data-tab").click();
            await settings.locator("#clear-data-btn").click();
          }],
        ];
        for (const [id, title, open] of cases) {
          await open();
          const dialog = page.locator("#" + id);
          await dialog.waitFor({ state: "visible" });
          const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
          await checkFocus(page, cancel);
          assert.equal(await page.getByRole("dialog", { name: title, exact: true }).count(), 1);
          const described = await dialog.evaluate(el => {
            const id = el.getAttribute("aria-describedby");
            return !!id && !!document.getElementById(id)?.textContent.trim();
          });
          assert.ok(described, "destructive confirmation must expose its explanation");
          // Enter on the initially focused control cancels, never confirms.
          await page.keyboard.press("Enter");
          await dialog.waitFor({ state: "hidden" });
          if (id !== "clearDataModal") await checkFocus(page, listMenu);
          await list.getByText("Keep this synthetic task", { exact: true }).waitFor();
          console.log("Confirmation safe focus/label/cancel", engine, theme, reducedMotion, id);
        }
        await page.reload();
        await list.getByText("Keep this synthetic task", { exact: true }).waitFor();
        assert.deepEqual(errors, []);
      } finally { await ctx.close(); }
    }
  }
}

async function checkListDeleteSafety(browser, engine) {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    for (const scenario of ["doubleConfirm", "cancelThenConfirm", "externalList", "alreadyDeleted"]) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US", serviceWorkers: "block", reducedMotion });
      try {
        const page = await ctx.newPage(), errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await onboard(page, "glassClear");
        const target = await createList(page, "Target for review", "Target synthetic task");
        const keep = await createList(page, "Other list to keep", "Independent synthetic task");
        await openListConfirmation(target.list, "customListRemoveModal");
        const confirm = page.locator("#customListRemoveModal");
        await confirm.waitFor({ state: "visible" });
        await checkFocus(page, confirm.getByRole("button", { name: "Cancel", exact: true }));
        let external;
        if (scenario === "externalList" || scenario === "alreadyDeleted") {
          const other = await ctx.newPage();
          other.on("pageerror", error => errors.push(error.message));
          await other.goto(page.url());
          await listOf(other, "Target for review").waitFor();
          external = await createList(other, "External list to keep", "External synthetic task");
          if (scenario === "alreadyDeleted") {
            await openListConfirmation(listOf(other, "Target for review"), "customListRemoveModal");
            const otherConfirm = other.locator("#customListRemoveModal");
            await otherConfirm.getByRole("button", { name: "Delete", exact: true }).click();
            await otherConfirm.waitFor({ state: "hidden" });
            await listOf(other, "Target for review").waitFor({ state: "detached" });
          }
          await other.close();
          await page.bringToFront();
        }
        if (scenario === "doubleConfirm" || scenario === "cancelThenConfirm") {
          // A queued second event before the visual exit ends must be harmless.
          await confirm.evaluate((el, scenario) => {
            const buttons = el.querySelectorAll(".modal-footer button");
            buttons[scenario === "doubleConfirm" ? 1 : 0].click();
            buttons[1].click();
          }, scenario);
        } else {
          await confirm.getByRole("button", { name: "Delete", exact: true }).click();
        }
        await confirm.waitFor({ state: "hidden" });
        if (scenario !== "cancelThenConfirm") await target.list.waitFor({ state: "detached" });
        const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem("customTodoListIds")));
        const ids = persisted.map(list => list.listId);
        assert.ok(ids.includes(keep.id), "independent list must remain after " + scenario);
        if (external) assert.ok(ids.includes(external.id), "newer external list must remain after " + scenario);
        assert.equal(ids.includes(target.id), scenario === "cancelThenConfirm");
        await page.reload();
        await listOf(page, "Other list to keep").getByText("Independent synthetic task", { exact: true }).waitFor();
        if (external) await listOf(page, "External list to keep").getByText("External synthetic task", { exact: true }).waitFor();
        if (scenario === "cancelThenConfirm") {
          await listOf(page, "Target for review").getByText("Target synthetic task", { exact: true }).waitFor();
        } else {
          assert.equal(await listOf(page, "Target for review").count(), 0);
        }
        assert.deepEqual(errors, []);
        console.log("List deletion safety", engine, reducedMotion, scenario);
      } finally { await ctx.close(); }
    }
  }
}

async function checkListDeleteRollback(browser, engine) {
  for (const fault of ["transactionAbort", "descriptorWriteFailure"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US", serviceWorkers: "block", reducedMotion: "reduce" });
    try {
      const page = await ctx.newPage(), errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await onboard(page);
      const targetTitle = "Target task must survive failed removal", keepTitle = "Keep independent task";
      const target = await createList(page, "Fault target", targetTitle);
      const keep = await createList(page, "Independent list", keepTitle);
      await page.evaluate(({ id, fault }) => {
        if (fault === "transactionAbort") {
          const original = IDBObjectStore.prototype.delete;
          IDBObjectStore.prototype.delete = function (key) {
            const request = original.call(this, key);
            if (this.name === "todo_lists" && key === id) {
              const tx = this.transaction;
              request.addEventListener("success", () => queueMicrotask(() => { try { tx.abort(); } catch { /* Already settled. */ } }), { once: true });
            }
            return request;
          };
        } else {
          const original = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (key === "customTodoListIds" && !JSON.parse(value).some(list => list.listId === id)) throw Error("Injected metadata write failure");
            return original.call(this, key, value);
          };
        }
      }, { id: target.id, fault });
      const confirm = page.locator("#customListRemoveModal");
      await openListConfirmation(target.list, "customListRemoveModal");
      await confirm.getByRole("button", { name: "Delete", exact: true }).click();
      await confirm.waitFor({ state: "hidden" });
      await page.locator("#taskCompletionSaveError.show").waitFor({ state: "visible" });
      await target.list.getByText(targetTitle, { exact: true }).waitFor();
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("customTodoListIds")));
      assert.ok(saved.some(list => list.listId === target.id) && saved.some(list => list.listId === keep.id));
      const raw = await page.evaluate(async id => {
        const db = await new Promise((resolve, reject) => {
          const request = indexedDB.open("weekToDo", 4);
          request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
        });
        try {
          return await new Promise((resolve, reject) => {
            const request = db.transaction("todo_lists").objectStore("todo_lists").get(id);
            request.onsuccess = () => resolve(request.result?.map(task => task.text) || null); request.onerror = () => reject(request.error);
          });
        } finally { db.close(); }
      }, target.id);
      assert.deepEqual(raw, [targetTitle]);
      await page.reload(); // Remove only the injected fault.
      await target.list.getByText(targetTitle, { exact: true }).waitFor();
      await keep.list.getByText(keepTitle, { exact: true }).waitFor();
      await openListConfirmation(target.list, "customListRemoveModal");
      await confirm.getByRole("button", { name: "Delete", exact: true }).click();
      await confirm.waitFor({ state: "hidden" });
      await target.list.waitFor({ state: "detached" });
      await page.reload();
      await keep.list.getByText(keepTitle, { exact: true }).waitFor();
      assert.equal(await target.list.count(), 0);
      assert.deepEqual(errors, []);
      console.log("List deletion rollback and retry", engine, fault);
    } finally { await ctx.close(); }
  }
}

async function reviewConfirmations(browser, engine) {
  await checkLabelsAndCancel(browser, engine);
  await checkListDeleteSafety(browser, engine);
  await checkListDeleteRollback(browser, engine);
  await require("./plannerRecurringConfirmations.browser.cjs").reviewRecurringConfirmations(browser, engine);
  await require("./plannerClearList.browser.cjs").reviewClearListSafety(browser, engine);
  await require("./plannerBulkSafety.browser.cjs").reviewBulkSafety(browser, engine);
  await require("./plannerRecurrenceDataSafety.browser.cjs").reviewRecurrenceDataSafety(browser, engine);
  await require("./plannerRecurrenceGeneration.browser.cjs").reviewRecurrenceGeneration(browser, engine);
  await require("./plannerAutoPostpone.browser.cjs").reviewAutoPostpone(browser, engine);
  await require("./plannerRecurrenceSplit.browser.cjs").reviewRecurrenceSplit(browser, engine);
  await require("./plannerRecurrenceQueue.browser.cjs").reviewRecurrenceQueue(browser, engine);
}
module.exports = { reviewConfirmations };
if (require.main === module) {
  const { chromium, firefox } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
  const engine = process.env.BROWSER_ENGINE || "chromium";
  (async () => {
    const browser = engine === "firefox" ? await firefox.launch() :
      await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    try { await reviewConfirmations(browser, engine); }
    finally { await browser.close(); }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
