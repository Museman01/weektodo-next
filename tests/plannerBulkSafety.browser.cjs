/* Actual two-tab bulk operations with disposable lists. */
const assert = require("node:assert/strict");

async function readRows(page, id) {
  return page.evaluate(async id => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("weekToDo", 4);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction("todo_lists").objectStore("todo_lists").get(id);
        request.onsuccess = () => resolve(request.result === undefined ? null :
          request.result.map(task => ({ text: task.text, checked: !!task.checked })));
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  }, id);
}

async function expectStored(page, id, predicate) {
  for (let i = 0; i < 30; i++) {
    const rows = await readRows(page, id);
    if (predicate(rows)) return rows;
    await page.waitForTimeout(50);
  }
  throw Error("Expected task state did not reach storage: " + JSON.stringify(await readRows(page, id)));
}

async function reviewBulkSafety(browser, engine) {
  const cases = ["complete", "reorder", "changedVisible", "aborted", "ambiguousDuplicates", "deletedList"];
  for (const reducedMotion of ["no-preference", "reduce"]) {
    for (const scenario of cases) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US", serviceWorkers: "block", reducedMotion });
      try {
        const page = await context.newPage(), errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:8765/");
        const welcome = page.locator("#welcomeModal");
        await welcome.getByRole("button", { name: /Next/ }).waitFor();
        for (let i = 0; i < 3; i++) await welcome.getByRole("button", { name: /Next/ }).click();
        await welcome.getByRole("button", { name: "Start planning" }).click();
        await welcome.waitFor({ state: "hidden" });
        const desktop = page.locator(".desktop-planner");
        const listOf = p => p.locator(".desktop-planner .to-do-list-container")
          .filter({ has: p.locator(".custom-list-name").getByText("Bulk safety scratch", { exact: true }) });
        await desktop.locator(".rail-new-list").click();
        const edit = desktop.locator(".custom-todo-input:visible");
        await edit.fill("Bulk safety scratch"); await edit.press("Enter"); await edit.waitFor({ state: "hidden" });
        const list = listOf(page), alpha = "Visible alpha", beta = scenario === "ambiguousDuplicates" ? alpha : "Visible beta";
        async function add(target, title) {
          const entry = target.locator(".new-todo-input");
          await entry.fill(title); await entry.press("Enter");
          await target.getByText(title, { exact: true }).last().waitFor();
        }
        await add(list, alpha); await add(list, beta);
        const id = (await list.getAttribute("id")).slice(4);
        await expectStored(page, id, rows => rows?.length === 2);

        if (scenario === "aborted") {
          await page.evaluate(id => {
            const original = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (rows, key) {
              const request = original.call(this, rows, key);
              if (this.name === "todo_lists" && key === id && rows.some(t => t.checked)) {
                const tx = this.transaction;
                request.addEventListener("success", () => queueMicrotask(() => { try { tx.abort(); } catch { /* already settled */ } }), { once: true });
              }
              return request;
            };
          }, id);
        } else {
          const other = await context.newPage();
          other.on("pageerror", error => errors.push(error.message));
          await other.goto(page.url());
          const remote = listOf(other);
          await remote.getByText(beta, { exact: true }).last().waitFor();
          if (scenario === "deletedList") {
            await remote.locator(".list-menu-button").click();
            await remote.locator('[data-bs-target="#customListRemoveModal"]').click();
            const confirm = other.locator("#customListRemoveModal");
            await confirm.getByRole("button", { name: "Delete", exact: true }).click();
            await confirm.waitFor({ state: "hidden" });
            await remote.waitFor({ state: "detached" });
            await expectStored(other, id, rows => rows === null);
          } else {
            await add(remote, scenario === "ambiguousDuplicates" ? alpha : "Unseen addition");
            await expectStored(other, id, rows => rows?.length === 3);
            if (scenario === "changedVisible") {
              const trigger = remote.locator(".inline-todo-item").filter({ hasText: alpha }).locator(".inline-task-details");
              await trigger.focus(); await other.keyboard.press("Enter");
              const details = other.locator("#toDoModal"), title = details.locator("#task-title-field");
              await title.waitFor();
              await title.fill("Renamed elsewhere"); await title.press("Enter");
              await details.locator(".task-details-close").click(); await details.waitFor({ state: "hidden" });
              await expectStored(other, id, rows => rows.some(t => t.text === "Renamed elsewhere"));
            }
            if (scenario === "reorder") {
              const check = remote.locator(".inline-todo-item").filter({ hasText: beta }).locator(".inline-task-check");
              await check.click();
              await expectStored(other, id, rows => rows.some(t => t.text === beta && t.checked));
            }
          }
          await other.close(); await page.bringToFront();
        }

        const before = await readRows(page, id);
        const action = scenario === "reorder" ? "Reorder" : "Complete All";
        await list.locator(".list-menu-button").click();
        await list.locator(".dropdown-menu").getByText(action, { exact: true }).click();
        if (scenario === "complete" || scenario === "reorder") {
          await list.getByText("Unseen addition", { exact: true }).waitFor();
          const expected = scenario === "complete"
            ? [{ text: alpha, checked: true }, { text: beta, checked: true }, { text: "Unseen addition", checked: false }]
            : [{ text: alpha, checked: false }, { text: "Unseen addition", checked: false }, { text: beta, checked: true }];
          assert.deepEqual(await readRows(page, id), expected, "bulk action must preserve exact stored task identity");
          await page.reload();
          await list.getByText("Unseen addition", { exact: true }).waitFor();
        } else {
          const warning = list.locator(".weekly-to-do-header [role=alert]");
          await warning.waitFor({ state: "visible" });
          assert.match(await warning.innerText(), scenario === "aborted" ? /save.*try again/i : /changed elsewhere.*Refresh/i);
          assert.deepEqual(await readRows(page, id), before, "rejected or aborted bulk action must not mutate persisted rows");
          if (scenario === "aborted") {
            assert.equal(await list.locator(".inline-task-check[aria-pressed=true]").count(), 0);
            await page.reload();
            await list.getByText(beta, { exact: true }).waitFor();
            await list.locator(".list-menu-button").click();
            await list.locator(".dropdown-menu").getByText("Complete All", { exact: true }).click();
            await expectStored(page, id, rows => rows.length === 2 && rows.every(t => t.checked));
          }
        }
        assert.deepEqual(errors, []);
        console.log("BULK SAFETY PASS", engine, reducedMotion, scenario);
      } finally { await context.close(); }
    }
  }
}
module.exports = { reviewBulkSafety };
if (require.main === module) {
  const { chromium, firefox } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
  const engine = process.env.BROWSER_ENGINE || "chromium";
  (async () => {
    const browser = engine === "firefox" ? await firefox.launch() :
      await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    try { await reviewBulkSafety(browser, engine); }
    finally { await browser.close(); }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
