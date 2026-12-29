/* Real phone capture destinations, global search navigation and explicit selection.
 * PREVIEW_URL=http://127.0.0.1:8080/ node tests/contextCapture.browser.cjs
 * PLAYWRIGHT_MODULE and CHROMIUM_PATH optionally select a local install. */
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 840 }, isMobile: true, hasTouch: true, locale: "en-US",
      serviceWorkers: "block", reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:8080/");
    const mobile = page.locator(".phone-planner");
    const tabs = mobile.locator(".phone-dock-destinations button");
    const welcome = page.locator("#welcomeModal");
    await mobile.locator(".phone-add").waitFor();
    if (await welcome.isVisible()) {
      for (let n = 0; n < 3; n++) await welcome.getByRole("button", { name: /Next/ }).click();
      await welcome.getByRole("button", { name: "Start planning" }).click();
      await welcome.waitFor({ state: "hidden" });
    }
    const form = page.locator(".quick-add");
    const destination = form.locator("#quick-add-destination");
    async function begin(title) {
      await mobile.locator(".phone-add").click();
      await form.waitFor({ state: "visible" });
      await form.locator("#quick-add-title").fill(title);
    }
    async function save() {
      await form.locator(".quick-add-submit").click();
      await form.waitFor({ state: "hidden" });
    }
    async function search(title) {
      await mobile.locator(".phone-toolbar button", { has: page.locator(".bi-search") }).click();
      const modal = page.locator(".global-search");
      await modal.locator("input").fill(title);
      const result = modal.locator(".search-result").filter({ hasText: title }).first();
      await result.click();
      await modal.waitFor({ state: "hidden" });
    }
    await tabs.nth(0).click();
    await begin("IME draft");
    const titleInput=form.locator("#quick-add-title");
    const dateButton=form.locator(".quick-add-chip").first().locator("button").first();
    await dateButton.click();
    const dateEditor=form.locator("#quick-add-date-editor");
    await dateEditor.waitFor({state:"visible"});
    await titleInput.focus();
    await titleInput.dispatchEvent("compositionstart",{data:""});
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    assert.equal(await form.isVisible(),true,"IME Enter/Escape must not submit or dismiss");
    assert.equal(await dateEditor.isVisible(),true,"IME Escape must not dismiss the date editor");
    assert.equal(await titleInput.inputValue(),"IME draft");
    await titleInput.dispatchEvent("compositionend",{data:""});
    // Legacy IME key events report 229 even if isComposing is false.
    assert.equal(await titleInput.evaluate(node=>node.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",keyCode:229,bubbles:true,cancelable:true}))),false);
    assert.equal(await titleInput.evaluate(node=>node.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",keyCode:229,bubbles:true,cancelable:true}))),false);
    assert.equal(await dateEditor.isVisible(),true);
    await page.keyboard.press("Escape");
    await dateEditor.waitFor({state:"hidden"});
    assert.equal(await form.isVisible(),true);
    await titleInput.focus();
    await titleInput.dispatchEvent("compositionstart",{data:""});
    // Without a nested editor, Escape would otherwise trigger native dialog cancel.
    await page.keyboard.press("Escape");
    assert.equal(await form.isVisible(),true);
    await form.dispatchEvent("cancel",{cancelable:true});
    assert.equal(await form.isVisible(),true);
    await titleInput.dispatchEvent("compositionend",{data:""});
    await page.keyboard.press("Escape");
    await form.waitFor({state:"hidden"});
    assert.equal(await mobile.getByText("IME draft",{exact:true}).count(),0);
    await begin("ContextTodayUnique");
    assert.equal(await destination.getAttribute("data-selected-value"), "date:");
    await titleInput.press("Enter");
    await form.waitFor({state:"hidden"});
    await mobile.getByText("ContextTodayUnique", { exact: true }).waitFor();
    const existingRow=await mobile.locator(".phone-task").filter({hasText:"ContextTodayUnique"}).elementHandle();
    await begin("AnotherContextToday");await save();
    await mobile.getByText("AnotherContextToday",{exact:true}).waitFor();
    assert.equal(await mobile.locator(".phone-task").filter({hasText:"ContextTodayUnique"}).count(),1);
    assert.ok(await existingRow.evaluate(el=>el.isConnected),"quick add should retain existing mobile card");
    await mobile.getByRole("button", { name: /Select tasks/i }).click();
    await mobile.getByRole("checkbox", { name: "Select ContextTodayUnique" }).waitFor();
    await mobile.getByRole("button", { name: "Cancel", exact: true }).click();

    await tabs.nth(1).click();
    // Select a different date via next week, capture, then reopen that task through global search from Today.
    await mobile.locator(".phone-week-heading button").last().click();
    await begin("ContextWeekUnique");
    assert.equal(await destination.getAttribute("data-selected-value"), "date:");
    const pickedLabel = await destination.locator("span").textContent();
    const continueButton=form.locator(".quick-add-continue");
    await continueButton.click();
    await page.waitForFunction(el=>el.value===""&&document.activeElement===el,await titleInput.elementHandle());
    assert.equal(await form.isVisible(),true);
    assert.equal(await destination.locator("span").textContent(),pickedLabel);
    await titleInput.fill("ContextWeekSecond");
    await save();
    await mobile.getByText("ContextWeekUnique", { exact: true }).waitFor();
    await mobile.getByText("ContextWeekSecond", { exact: true }).waitFor();
    await tabs.nth(0).click();
    await search("ContextWeekUnique");
    await page.locator("#toDoModal.show").waitFor();
    assert.equal(await mobile.locator(".phone-week").count(), 1);
    // Bootstrap activates the focus trap after the opening transition.
    await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
    await page.keyboard.press("Escape");
    await page.locator("#toDoModal").waitFor({ state: "hidden" });

    await tabs.nth(2).click();
    await mobile.locator(".phone-new-list").click();
    await mobile.locator("#phone-draft").fill("ContextListUnique");
    await mobile.locator(".phone-save").click();
    await mobile.locator(".phone-composer").waitFor({ state: "hidden" });
    await begin("ContextListTaskUnique");
    assert.match(await destination.getAttribute("data-selected-value"), /^list:/);
    assert.equal(await destination.locator("span").textContent(), "ContextListUnique");
    await save();
    await mobile.getByText("ContextListTaskUnique", { exact: true }).waitFor();
    await begin("ContextInboxUnique tomorrow");
    assert.equal(await destination.getAttribute("data-selected-value"), "date:");
    await destination.click();await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).click();
    assert.equal(await destination.getAttribute("data-selected-value"),"list:weektodo-inbox");
    await save();
    await search("ContextInboxUnique");
    await page.locator("#toDoModal.show").waitFor();
    // Bootstrap activates the focus trap after the opening transition.
    await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
    await page.keyboard.press("Escape");
    await page.locator("#toDoModal").waitFor({ state: "hidden" });
    await search("ContextListUnique");
    await mobile.locator(".phone-section-title h2").getByText("ContextListUnique").waitFor();
    await mobile.getByText("ContextListTaskUnique", { exact: true }).waitFor();
    // Three entries, one opening. A date/time override is local to the
    // current task; the next entry returns to the original list context.
    await page.setViewportSize({width:320,height:820});
    await begin("Sequential timed tomorrow at 3 pm");
    const originalDialog=await form.elementHandle();
    assert.equal(await destination.getAttribute("data-selected-value"),"date:");
    assert.match(await form.locator(".quick-add-chip").nth(1).innerText(),/15:00/);
    const box=await continueButton.boundingBox();assert.ok(box.height>=44);
    assert.ok(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    // Both immediate activations share one submission, and the open
    // dialog's title regains focus once the saved task is committed.
    await continueButton.evaluate(button=>{button.click();button.click();});
    await page.waitForFunction(el=>el.value===""&&document.activeElement===el,await titleInput.elementHandle());
    assert.ok(await originalDialog.evaluate(el=>el.open&&el===document.querySelector(".quick-add")));
    assert.equal(await destination.locator("span").textContent(),"ContextListUnique");
    assert.equal(await form.locator(".quick-add-chip").nth(1).innerText(),"Time");
    await form.locator(".quick-add-saved").waitFor();
    await titleInput.fill("Sequential list two");
    // Simulate one failed task-store save: keep the sheet and the draft,
    // do not clear a task simply because the user clicked continue.
    await page.evaluate(()=>{
      const old=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){
        if(this.name==="todo_lists"&&Array.isArray(value)&&value.some(x=>x.text==="Sequential list two")){
          IDBObjectStore.prototype.put=old;
          throw new DOMException("Injected write failure","QuotaExceededError");
        }
        return old.call(this,value,key);
      };
    });
    await continueButton.click();
    await form.getByRole("alert").filter({hasText:"Could not add the task. Try again."}).waitFor();
    assert.equal(await titleInput.inputValue(),"Sequential list two");
    assert.equal(await form.isVisible(),true);
    assert.equal(await destination.locator("span").textContent(),"ContextListUnique");
    await titleInput.focus();await titleInput.dispatchEvent("compositionstart",{data:""});
    await titleInput.press("Enter");
    await titleInput.press("Control+Enter");
    assert.equal(await titleInput.inputValue(),"Sequential list two");
    assert.equal(await form.isVisible(),true);
    await titleInput.dispatchEvent("compositionend",{data:""});
    await continueButton.click();
    await page.waitForFunction(el=>el.value===""&&document.activeElement===el,await titleInput.elementHandle());
    assert.equal(await form.getByRole("alert").count(),0);
    await titleInput.fill("Sequential list three");
    await titleInput.press("Enter"); // regular Enter still saves and closes
    await form.waitFor({state:"hidden"});
    await mobile.getByText("Sequential list two",{exact:true}).waitFor();
    await mobile.getByText("Sequential list three",{exact:true}).waitFor();
    const captured=await page.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      try{return (await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})).flat().filter(x=>x.text.startsWith("Sequential "));}
      finally{db.close();}
    });
    assert.equal(captured.length,3);
    const timed=captured.find(x=>x.text==="Sequential timed");
    assert.equal(timed.time,"15:00");
    const second=captured.find(x=>x.text==="Sequential list two"),third=captured.find(x=>x.text==="Sequential list three");
    assert.equal(second.listId,third.listId);assert.notEqual(second.listId,timed.listId);
    assert.equal(second.time,null);assert.equal(third.time,null);
    await page.reload();await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
    const listCard=mobile.locator(".phone-list-card").filter({hasText:"ContextListUnique"});
    if(await listCard.isVisible())await listCard.click();
    await mobile.getByText("Sequential list two",{exact:true}).waitFor();
    await mobile.getByText("Sequential list three",{exact:true}).waitFor();
    console.log("320px repeat capture saves three tasks with one opening, resets overrides, restores focus, survives failure, IME and rapid taps.");
    assert.ok(pickedLabel);
    assert.deepEqual(errors, []);
    console.log("Mobile UI contextual capture, explicit selection, task/list search navigation passed.");
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
