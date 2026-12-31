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
    const empty=mobile.locator(".phone-task-empty");
    const add=mobile.locator(".phone-add");
    await empty.waitFor();
    assert.equal(await empty.locator("strong").textContent(),"No tasks scheduled for today");
    assert.equal(await mobile.locator(".phone-summary").count(),0);
    for(const viewport of [{width:320,height:820},{width:390,height:840},{width:667,height:375}]){
      await page.setViewportSize(viewport);
      const layout=await empty.evaluate(el=>{
        const r=el.getBoundingClientRect(),icon=el.querySelector("i").getBoundingClientRect(),copy=el.querySelector(".phone-empty-copy").getBoundingClientRect(),
          add=document.querySelector(".phone-add").getBoundingClientRect(),dock=document.querySelector(".phone-bottom").getBoundingClientRect();
        return {height:r.height,overflow:el.scrollWidth-el.clientWidth,iconRight:icon.right,copyLeft:copy.left,
          bottom:r.bottom,dockTop:dock.top,addWidth:add.width,addHeight:add.height,iconSize:icon.width};
      });
      assert.ok(layout.height<=85&&layout.overflow<=1&&layout.iconRight<=layout.copyLeft&&layout.bottom<=layout.dockTop&&
        layout.addWidth>=44&&layout.addHeight>=44&&layout.iconSize===40,JSON.stringify(layout));
      assert.equal(await add.count(),1,"empty view retains a single persistent Add action");
    }
    await page.setViewportSize({width:390,height:840});
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
    const searchDialog=page.locator(".global-search");
    await searchDialog.locator("input").fill("zzzz-no-task-20261230");
    await searchDialog.getByText("No matches",{exact:true}).waitFor();
    assert.equal(await searchDialog.locator(".search-footer").count(),0,"no misleading tap-result hint for zero matches");
    await searchDialog.locator(".search-close").click();await searchDialog.waitFor({state:"hidden"});
    const titleInput=form.locator("#quick-add-title");
    const dateButton=form.locator(".quick-add-chip").first().locator("button").first();
    const dateEditor=form.locator("#quick-add-date-editor");
    // Native mobile backdrop taps close nested controls without losing
    // a draft, and only explicitly closing the capture discards its input.
    await begin("Protected capture draft");
    await dateButton.tap();await dateEditor.waitFor({state:"visible"});
    const outside=await form.boundingBox();assert.ok(outside.y>4,"tap must land outside the native sheet");
    await page.touchscreen.tap(2,2);await dateEditor.waitFor({state:"hidden"});
    assert.ok(await form.isVisible());assert.equal(await titleInput.inputValue(),"Protected capture draft");
    await page.touchscreen.tap(2,2);
    assert.ok(await form.isVisible());assert.equal(await titleInput.inputValue(),"Protected capture draft");
    await form.getByRole("status").filter({hasText:"Draft not saved. Use Close to discard."}).waitFor();
    await form.locator(".quick-add-close").tap();await form.waitFor({state:"hidden"});
    assert.equal(await mobile.getByText("Protected capture draft",{exact:true}).count(),0);
    await begin("");await page.touchscreen.tap(2,2);await form.waitFor({state:"hidden"});
    console.log("Mobile backdrop taps protect unsaved task and nested date editor; explicit close and empty backdrop still dismiss.");
    await begin("IME draft");
    await dateButton.click();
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
    // Clearing a date started from the calendar still creates an undated
    // inbox draft, without changing its title.
    await begin("Clear scheduled date");
    await form.getByRole("button",{name:"Remove date",exact:true}).tap();
    assert.equal(await destination.getAttribute("data-selected-value"),"list:weektodo-inbox");
    assert.equal(await titleInput.inputValue(),"Clear scheduled date");
    await form.locator(".quick-add-close").tap();await form.waitFor({state:"hidden"});
    await begin("ContextTodayUnique");
    assert.equal(await destination.getAttribute("data-selected-value"), "date:");
    await titleInput.press("Enter");
    await form.waitFor({state:"hidden"});
    await mobile.getByText("ContextTodayUnique", { exact: true }).waitFor();
    await page.setViewportSize({width:320,height:820});
    const captureFeedback=page.locator(".quick-capture-feedback.has-feedback");
    await captureFeedback.waitFor();
    const checkFeedbackPosition=async()=>{
      const layout=await captureFeedback.evaluate(el=>{
        const r=el.getBoundingClientRect(),header=document.querySelector(".phone-top").getBoundingClientRect(),
          dock=document.querySelector(".phone-bottom").getBoundingClientRect(),span=el.querySelector("span"),sr=span.getBoundingClientRect();
        return {header:header.bottom,top:r.top,bottom:r.bottom,dock:dock.top,left:r.left,right:r.right,
          width:innerWidth,spanHeight:sr.height,scroll:el.scrollWidth,client:el.clientWidth};
      });
      assert.ok(layout.top>layout.header&&layout.bottom<=layout.dock-1&&layout.left>=0&&layout.right<=layout.width&&layout.scroll<=layout.client+1,JSON.stringify(layout));
      return layout;
    };
    assert.ok((await checkFeedbackPosition()).spanHeight<=25,"short confirmation should fit one line");
    await page.setViewportSize({width:390,height:840});
    assert.equal(await empty.count(),0);
    assert.match(await mobile.locator(".phone-summary strong").textContent(),/0 of 1 complete/);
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
    await empty.waitFor();
    assert.equal(await empty.locator("strong").textContent(),"No tasks scheduled for this date");
    assert.equal(await mobile.locator(".phone-day-workload").count(),0);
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
    await empty.waitFor();
    assert.equal(await empty.locator("strong").textContent(),"This list is empty");
    assert.equal(await empty.locator("i.bi-list-task").count(),1);
    await begin("ContextListTaskUnique");
    assert.match(await destination.getAttribute("data-selected-value"), /^list:/);
    assert.equal(await destination.locator("span").textContent(), "ContextListUnique");
    await save();
    await mobile.getByText("ContextListTaskUnique", { exact: true }).waitFor();
    assert.equal(await empty.count(),0);
    console.log("320/390/667 mobile empty states: compact contextual message, single 44px Add, no false 0/0 or search tap hints, correct date/list destination and progress after first task.");
    const openCapture=page.locator(".quick-capture-open");
    assert.equal(await openCapture.count(),0,"same visible destination needs no extra action");
    await page.setViewportSize({width:320,height:820});
    async function captureIntoInbox(){
      await begin("ContextInboxUnique tomorrow");
      assert.equal(await destination.getAttribute("data-selected-value"), "date:");
      await destination.click();await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).click();
      assert.equal(await destination.getAttribute("data-selected-value"),"list:weektodo-inbox");
      await save();
      await openCapture.waitFor();
      await checkFeedbackPosition();
      assert.match(await page.locator(".quick-capture-feedback").innerText(),/Added to Inbox/);
      const r=await openCapture.evaluate(el=>{const b=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();return {w:b.width,h:b.height,x:b.x,right:b.right,viewport:innerWidth,parent:{left:parent.left,right:parent.right},style:getComputedStyle(el).minHeight};});
      assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.right<=321,JSON.stringify(r));
    }
    await captureIntoInbox();
    await openCapture.tap();
    await page.locator("#toDoModal.show").waitFor();
    assert.equal(await page.locator(".task-title-display").textContent(),"ContextInboxUnique");
    assert.equal(await mobile.locator(".phone-tasks").getAttribute("data-task-list-id"),"weektodo-inbox");
    assert.equal(await openCapture.count(),0);
    // Bootstrap activates the focus trap after the opening transition.
    await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
    await page.keyboard.press("Escape");
    await page.locator("#toDoModal").waitFor({ state: "hidden" });
    await search("ContextListUnique");
    await mobile.locator(".phone-section-title h2").getByText("ContextListUnique").waitFor();
    // Identical task contents do not make the just-saved object ambiguous
    // while its actual row is still in the store.
    await captureIntoInbox();
    await openCapture.press("Enter");
    await page.locator("#toDoModal.show").waitFor();
    const identical=mobile.locator(".phone-task-detail").filter({hasText:"ContextInboxUnique"});
    assert.equal(await identical.count(),2);
    await page.locator("#toDoModal .task-details-close").click();
    await page.locator("#toDoModal").waitFor({state:"hidden"});
    await page.waitForFunction(el=>document.activeElement===el,await identical.last().elementHandle());
    console.log("320px cross-destination capture opens exact saved task by touch or keyboard, duplicate titles retain row identity and focus; same-list capture remains compact.");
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
    // Temporarily parsing/choosing a date in a custom-list draft must not
    // erase the original list destination. Explicitly selecting a different
    // list changes the fallback for that draft, not the next new task.
    await begin("Keep original list tomorrow");
    assert.equal(await destination.getAttribute("data-selected-value"),"date:");
    await form.getByRole("button",{name:"Remove date",exact:true}).tap();
    assert.equal(await titleInput.inputValue(),"Keep original list");
    assert.equal(await destination.locator("span").textContent(),"ContextListUnique");
    await destination.tap();
    await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).tap();
    await dateButton.tap();await dateEditor.waitFor({state:"visible"});
    await dateEditor.getByRole("button",{name:"Tomorrow",exact:true}).tap();await dateEditor.waitFor({state:"hidden"});
    await form.getByRole("button",{name:"Remove date",exact:true}).tap();
    assert.equal(await destination.getAttribute("data-selected-value"),"list:weektodo-inbox");
    assert.equal(await titleInput.inputValue(),"Keep original list");
    await form.locator(".quick-add-close").tap();await form.waitFor({state:"hidden"});
    console.log("Removing a temporary date restores the previous custom list or explicit Inbox, title unchanged.");
    // The phone composer opens within thumb reach and remains above a
    // keyboard that reduces only the visual viewport, without losing input.
    await begin("Keyboard viewport draft");
    const sheet=await form.elementHandle();
    // Mobile capture's typography, shared leading icon column and action
    // hierarchy match the phone list/detail at portrait and landscape sizes.
    for(const viewport of [{width:320,height:820},{width:390,height:840},{width:667,height:375}]){
      await page.setViewportSize(viewport);
      await page.waitForFunction(el=>el.classList.contains("quick-add-mobile"),sheet);
      const layout=await form.evaluate(el=>{
        const box=s=>el.querySelector(s).getBoundingClientRect(),style=s=>getComputedStyle(el.querySelector(s)),
          midpoint=s=>{const b=box(s);return b.left+b.width/2;};
        const add=box(".quick-add-submit"),again=box(".quick-add-continue"),
          controls=["#quick-add-title","#quick-add-destination",".quick-add-header button",".quick-add-chip button",".quick-add-continue",".quick-add-submit"].map(box);
        return {title:parseFloat(style("#quick-add-title").fontSize),heading:parseFloat(style("#quick-add-heading").fontSize),
          iconCenters:[midpoint(".planner-select-leading"),midpoint(".quick-add-chip:first-child button i")],
          hits:controls.every(b=>b.height>=44&&b.width>=44&&b.left>=-1&&b.right<=innerWidth+1),
          addWidth:add.width,againWidth:again.width,aligned:Math.abs(add.top-again.top)<=1,
          overflow:el.scrollWidth>el.clientWidth+1};
      });
      assert.ok(layout.title>=18&&layout.heading>=20&&layout.hits&&layout.addWidth>=layout.againWidth&&layout.aligned&&!layout.overflow,JSON.stringify(layout));
      assert.ok(Math.abs(layout.iconCenters[0]-layout.iconCenters[1])<=2,JSON.stringify(layout));
    }
    await page.setViewportSize({width:320,height:820});
    assert.equal(await destination.locator(".planner-select-leading").getAttribute("aria-hidden"),"true");
    assert.match(await destination.getAttribute("aria-label"),/^Add to: /);
    console.log("320/390 portrait and 667x375 landscape quick-add: larger title, aligned destination/date icons, 44px controls and full-width primary/continue actions passed.");
    await page.waitForFunction(el=>Math.abs(el.getBoundingClientRect().bottom-(innerHeight-8))<=2,sheet);
    assert.equal(await titleInput.inputValue(),"Keyboard viewport draft");
    await page.evaluate(()=>{
      const vv=window.visualViewport;
      Object.defineProperty(vv,"height",{configurable:true,value:320});
      Object.defineProperty(vv,"offsetTop",{configurable:true,value:36});
      vv.dispatchEvent(new Event("resize"));
    });
    await page.waitForFunction(el=>{
      const r=el.getBoundingClientRect(),field=el.querySelector("#quick-add-title").getBoundingClientRect();
      return r.top>=36&&Math.abs(r.bottom-348)<=2&&field.top>=r.top&&field.bottom<=r.bottom;
    },sheet);
    assert.equal(await titleInput.inputValue(),"Keyboard viewport draft");
    assert.ok(await sheet.evaluate(el=>el.open&&el===document.querySelector(".quick-add")));
    await page.evaluate(()=>{
      const vv=window.visualViewport;delete vv.height;delete vv.offsetTop;vv.dispatchEvent(new Event("resize"));
    });
    await page.waitForFunction(el=>Math.abs(el.getBoundingClientRect().bottom-(innerHeight-8))<=2,sheet);
    // Also exercise actual layout-viewport resizing (mobile browser keyboard
    // resizing the whole viewport or a short landscape/split-screen window).
    await page.setViewportSize({width:320,height:390});
    await page.waitForFunction(el=>el.getBoundingClientRect().top>=0&&Math.abs(el.getBoundingClientRect().bottom-(innerHeight-8))<=2,sheet);
    await form.locator(".quick-add-chip").first().locator("button").first().click();
    await form.locator("#quick-add-date-editor").waitFor({state:"visible"});
    await form.locator(".quick-add-continue").scrollIntoViewIfNeeded();
    await form.locator(".quick-add-continue").click();
    await page.waitForFunction(el=>el.value===""&&document.activeElement===el,await titleInput.elementHandle());
    assert.equal(await form.evaluate(el=>el.scrollTop),0);
    assert.equal(await destination.locator("span").textContent(),"ContextListUnique");
    await form.locator(".quick-add-close").click();await form.waitFor({state:"hidden"});
    await page.setViewportSize({width:320,height:820});
    await mobile.getByText("Keyboard viewport draft",{exact:true}).waitFor();
    await begin("Sequential timed tomorrow at 3 pm");
    const originalDialog=await form.elementHandle();
    assert.equal(await destination.getAttribute("data-selected-value"),"date:");
    assert.equal(await destination.locator(".planner-select-leading.bi-calendar3").count(),1);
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
    // Review the tasks in their actual visible order without returning to the list.
    const completedTask=mobile.locator(".phone-task").filter({hasText:"Keyboard viewport draft"});
    await completedTask.locator(".phone-check input").click();
    await mobile.locator(".phone-completed").waitFor({state:"visible"});
    await completedTask.waitFor({state:"detached"});
    const rows=mobile.locator(".phone-tasks > .phone-task-list .phone-task-detail");
    // The list is slotted into the task batch component; its rows remain direct children.
    const order=await rows.locator(".task-title-ink").allTextContents();
    assert.equal(order.length,3);
    const modal=page.locator("#toDoModal"),previous=modal.getByRole("button",{name:"Previous task"}),next=modal.getByRole("button",{name:"Next task"});
    const position=modal.locator(".task-detail-position"),title=modal.locator(".task-title-display");
    await rows.first().click();await modal.waitFor({state:"visible"});
    await position.waitFor();
    assert.equal(await title.textContent(),order[0]);assert.equal(await position.textContent(),"1/3");
    assert.equal(await previous.getAttribute("aria-disabled"),"true");
    assert.equal(await next.getAttribute("aria-disabled"),"false");
    const fit=await modal.locator(".task-details-header").evaluate(el=>{
      const controls=[...el.querySelectorAll(".task-detail-nav-button,.task-details-close,.task-menu-trigger")].map(node=>node.getBoundingClientRect());
      return controls.every(r=>r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth)&&el.scrollWidth<=el.clientWidth+1;
    });assert.ok(fit,"320px header navigation must fit without reducing touch targets");
    // An unsubmitted child draft is committed to the original task on moving next,
    // exactly like the existing Back action, and does not leak into the next task.
    await modal.locator(".task-add-subtask").click();
    const childField=modal.locator("#new-sub-task");
    await childField.fill("Browse draft child");
    const setDetailViewport=async (height,offsetTop,scale=1)=>page.evaluate(({height,offsetTop,scale})=>{
      const vv=window.visualViewport;
      for(const [key,value] of Object.entries({height,offsetTop,scale}))Object.defineProperty(vv,key,{configurable:true,value});
      vv.dispatchEvent(new Event("resize"));
    },{height,offsetTop,scale});
    const resetDetailViewport=async()=>page.evaluate(()=>{
      const vv=window.visualViewport;
      for(const key of ["height","offsetTop","scale"])delete vv[key];
      vv.dispatchEvent(new Event("resize"));
    });
    await setDetailViewport(252,38);
    await page.waitForFunction(()=>{
      const modal=document.querySelector("#toDoModal"),r=modal.getBoundingClientRect(),
        body=modal.querySelector(".modal-body").getBoundingClientRect(),
        field=modal.querySelector("#new-sub-task").getBoundingClientRect(),
        close=modal.querySelector(".task-details-close").getBoundingClientRect();
      return Math.abs(r.top-38)<=2&&Math.abs(r.bottom-290)<=2&&
        field.top>=body.top-1&&field.bottom<=body.bottom+1&&close.top>=r.top&&close.bottom<=body.top;
    });
    assert.equal(await childField.inputValue(),"Browse draft child");
    await setDetailViewport(252,38,2);
    await page.waitForFunction(()=>document.querySelector("#toDoModal").style.getPropertyValue("--task-viewport-height")==="");
    await resetDetailViewport();
    await page.waitForFunction(()=>Math.abs(document.querySelector("#toDoModal").getBoundingClientRect().bottom-innerHeight)<=2);
    await next.click();await page.waitForFunction(el=>el.textContent==="2/3",await position.elementHandle());
    assert.equal(await title.textContent(),order[1]);
    assert.equal(await modal.getByText("Browse draft child",{exact:true}).count(),0);
    await next.focus();await page.keyboard.press("Enter");
    await page.waitForFunction(el=>el.textContent==="3/3",await position.elementHandle());
    assert.equal(await title.textContent(),order[2]);
    assert.equal(await next.getAttribute("aria-disabled"),"true");
    await next.evaluate(el=>el.click());assert.equal(await title.textContent(),order[2]);
    assert.equal(await previous.getAttribute("aria-disabled"),"false");
    await previous.click();await page.waitForFunction(el=>el.textContent==="2/3",await position.elementHandle());
    await previous.click();await page.waitForFunction(el=>el.textContent==="1/3",await position.elementHandle());
    await modal.getByText("Browse draft child",{exact:true}).waitFor();
    await next.click();await page.waitForFunction(el=>el.textContent==="2/3",await position.elementHandle());
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    await page.waitForFunction(el=>document.activeElement===el,await rows.nth(1).elementHandle());
    await page.reload();await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
    if(await listCard.isVisible())await listCard.click();
    await rows.first().click();await modal.waitFor({state:"visible"});
    await modal.getByText("Browse draft child",{exact:true}).waitFor();
    // Open notes near the bottom of a longer task, then emulate the mobile
    // keyboard shrinking and shifting only visualViewport.
    await modal.locator(".task-add-subtask").tap();
    for(let i=0;i<5;i++){
      await childField.fill("Viewport child "+ i);
      await childField.press("Enter");
      await modal.getByText("Viewport child "+i,{exact:true}).waitFor();
    }
    await modal.locator(".task-note-summary").tap();
    const noteField=modal.locator("#task-note-field");
    await noteField.fill("Draft retained above keyboard");
    await modal.locator(".modal-body").evaluate(el=>{el.scrollTop=0;});
    await setDetailViewport(290,35);
    await page.waitForFunction(()=>{
      const modal=document.querySelector("#toDoModal"),r=modal.getBoundingClientRect(),
        body=modal.querySelector(".modal-body"),br=body.getBoundingClientRect(),
        field=modal.querySelector("#task-note-field").getBoundingClientRect();
      return Math.abs(r.top-35)<=2&&Math.abs(r.bottom-325)<=2&&
        body.scrollTop>0&&field.top>=br.top-1&&field.bottom<=br.bottom+1;
    });
    assert.equal(await noteField.inputValue(),"Draft retained above keyboard");
    assert.equal(await noteField.evaluate(el=>document.activeElement===el),true);
    await resetDetailViewport();
    await page.setViewportSize({width:320,height:390});
    await page.waitForFunction(()=>Math.abs(document.querySelector("#toDoModal").getBoundingClientRect().bottom-innerHeight)<=2);
    assert.equal(await noteField.inputValue(),"Draft retained above keyboard");
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    assert.equal(await modal.evaluate(el=>el.style.getPropertyValue("--task-viewport-height")),"");
    await page.setViewportSize({width:320,height:820});
    await rows.first().click();await modal.waitFor({state:"visible"});
    assert.match(await modal.locator(".task-note-summary").innerText(),/Draft retained above keyboard/);
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    console.log("320px mobile task editor tracks shifted keyboard viewport, scrolls focused child/notes within body, preserves drafts, ignores pinch zoom, restores full height and removes tracking on close.");
    await mobile.locator(".phone-completed summary").click();
    await mobile.locator(".phone-completed .phone-task-detail").click();await modal.waitFor({state:"visible"});
    assert.equal(await modal.locator(".task-detail-navigation").count(),0,"single completed task must not show navigation");
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    console.log("320px task detail navigation stays within pending/completed groups, preserves drafts, fits touch targets, returns to latest row, and persists across reload.");
    // A move has a View/Undo notice; a subsequent cross-list capture has
    // its own Open task action. On very narrow screens the first notice may
    // wrap, so fixed stack spacing previously overlapped the cards.
    await tabs.nth(0).click();
    await page.setViewportSize({width:320,height:560});
    await begin("Stacked notice 0");
    for(let i=0;i<10;i++){
      await titleInput.fill("Stacked notice "+i);
      if(i<9){
        await continueButton.tap();
        await page.waitForFunction(el=>el.value==="",await titleInput.elementHandle());
      }else await save();
    }
    const movedRow=mobile.locator(".phone-task").filter({has:page.getByText("Stacked notice 0",{exact:true})});
    await movedRow.locator(".phone-row-action-toggle").tap();
    await movedRow.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();
    const stackedUndo=page.locator(".task-undo-notice");
    await stackedUndo.getByText("Moved to tomorrow",{exact:true}).waitFor();
    await begin("Stacked capture destination");
    await destination.click();
    await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).tap();
    await save();await openCapture.waitFor();await openCapture.focus();
    for(const viewport of [{width:280,height:480},{width:667,height:300}]){
      await page.setViewportSize(viewport);
      // Let wrapping and ResizeObserver-driven scroll clearance settle.
      await page.evaluate(async()=>{
        for(let i=0;i<3;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
        scrollTo(0,document.scrollingElement.scrollHeight);
      });
      await page.waitForFunction(()=>{
        const u=document.querySelector(".task-undo-notice"),c=document.querySelector(".quick-capture-feedback.has-feedback"),
          last=[...document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task-detail")].at(-1);
        if(!u||!c||!last)return false;
        const ar=u.getBoundingClientRect(),br=c.getBoundingClientRect(),r=last.getBoundingClientRect();
        const hit=e=>{const b=e.getBoundingClientRect();return b.width>=44&&b.height>=44&&e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};
        return ar.top-br.bottom>=7&&r.bottom<=br.top-4&&[...u.querySelectorAll("button"),...c.querySelectorAll("button")].every(hit);
      });
    }
    await stackedUndo.locator(".task-undo-apply").tap();
    await stackedUndo.getByText("Undone",{exact:true}).waitFor();
    await movedRow.waitFor({state:"visible"});
    await openCapture.tap();await modal.waitFor({state:"visible"});
    await page.waitForFunction(el=>el.textContent==="Stacked capture destination",await title.elementHandle());
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    console.log("Stacked phone feedback: measured card gaps and last-row clearance at 280px/short landscape, independent Undo and Open task work.");
    assert.ok(pickedLabel);
    assert.deepEqual(errors, []);
    console.log("Mobile UI contextual capture, explicit selection, task/list search navigation passed.");
    await context.close();

    // Fresh profiles: completion changes the navigation group while its rows
    // remain collapsed. Undoing the previous task must keep the latest editor
    // and return focus to the completed summary instead of a pending row.
    for(const style of ["lagoon"])for(const reducedMotion of ["reduce","no-preference"]){
    const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(8000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
    const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),title=modal.locator(".task-title-display");
    const row=name=>mobile.locator(".phone-task").filter({has:page.getByText(name,{exact:true})});
    const notice=page.locator(".task-undo-notice:visible"),apply=notice.locator(".task-undo-apply"),close=notice.locator(".task-undo-close");
    const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Adjacent audit")).map(t=>({text:t.text,checked:t.checked,children:t.subTaskList?.map(c=>c.text)||[]})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
    for(const name of ["Adjacent audit A","Adjacent audit B","Adjacent audit D"]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(name);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await row(name).waitFor({state:"visible"});}
    stage="prepare completed group";
    await row("Adjacent audit D").locator(".phone-check input").tap();await apply.waitFor();await close.tap();await notice.waitFor({state:"hidden"});await row("Adjacent audit D").waitFor({state:"hidden"});
    const completed=mobile.locator(".phone-completed"),summary=completed.locator("summary");check("completed section collapsed",await completed.evaluate(el=>el.open),false);
    stage="finish A in detail then navigate within completed group";
    await row("Adjacent audit A").locator(".phone-task-detail").tap();await modal.waitFor({state:"visible"});check("initial owner",await title.textContent(),"Adjacent audit A");
    const checkBox=modal.locator("#todo-header");const hit=await checkBox.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,tag:document.elementFromPoint(x,y)?.tagName,label:document.elementFromPoint(x,y)?.getAttribute("for")}});console.log("UX_ADJACENT_CHECKBOX_HIT",JSON.stringify(hit));await page.touchscreen.tap(hit.x,hit.y);await apply.waitFor();check("completed A",await modal.locator("#todo-header").isChecked(),true);
    const prev=modal.getByRole("button",{name:"Previous task"}),next=modal.getByRole("button",{name:"Next task"}),position=modal.locator(".task-detail-position");
    await position.waitFor();const direction=await prev.getAttribute("aria-disabled")==="false"?prev:next;
    await direction.tap();await page.waitForFunction(()=>document.querySelector("#toDoModal .task-title-display")?.textContent==="Adjacent audit D");check("navigated owner",await title.textContent(),"Adjacent audit D");check("D checked",await modal.locator("#todo-header").isChecked(),true);
    stage="draft in D and undo A";
    await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Child belongs to D");
    await apply.tap();await notice.getByText("Undone",{exact:true}).waitFor();check("undo does not switch editor",await title.textContent(),"Adjacent audit D");check("draft retained",await modal.locator("#new-sub-task").inputValue(),"Child belongs to D");check("D stays checked",await modal.locator("#todo-header").isChecked(),true);
    await close.tap();await notice.waitFor({state:"hidden"});
    stage="return from hidden completed row";
    await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});await page.waitForFunction(()=>document.activeElement?.matches(".phone-completed summary"));
    const focused=await page.evaluate(()=>{const e=document.activeElement;return {summary:e?.matches(".phone-completed summary"),row:e?.closest(".phone-task")?.querySelector(".task-title-ink")?.textContent||null,section:e?.closest(".phone-tasks")?.dataset.taskListId||null}});console.log("UX_ADJACENT_UNDO_RETURN",JSON.stringify({style,reducedMotion,focused}));check("focus restored to completed group when D hidden",focused.summary,true);
    const expected=[{text:"Adjacent audit A",checked:false,children:[]},{text:"Adjacent audit B",checked:false,children:[]},{text:"Adjacent audit D",checked:true,children:["Child belongs to D"]}];
    check("persisted task identities",await read(),expected);await page.reload();await row("Adjacent audit A").waitFor({state:"visible"});check("after reload",await read(),expected);check("no page errors",errors,[]);
    console.log("Adjacent detail navigation returns to the collapsed completed section after undo, with correct draft and task identity",reducedMotion);
    }catch(e){console.error("Adjacent navigation regression",stage,reducedMotion);throw e;}finally{await ctx.close()}
    }


    // A real second desktop tab can delete the list while a phone capture
    // is open. The draft must never recreate the removed list's record.
    for(const style of ["lagoon"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add");
    await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Capture deleted list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
    const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id");console.log("UX_CAPTURE_DELETED_LIST_ID",style,id);
    await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("Unsubmitted capture after list removal");check("original destination",await form.locator("#quick-add-destination").getAttribute("data-selected-value"),"list:"+id);
    stage="delete list in another actual desktop tab";
    const other=await ctx.newPage();other.setDefaultTimeout(9000);other.on("pageerror",e=>errors.push(e.message));await other.setViewportSize({width:1440,height:850});await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const list=other.locator(`#list${id}`);await list.waitFor({state:"visible"});const trigger=list.locator(".list-menu-button");await trigger.click();
    console.log("UX_CAPTURE_DELETED_LIST_MENU",JSON.stringify(await list.evaluate(el=>({menu:[...el.querySelectorAll(".dropdown-menu")].map(n=>({cls:n.className,text:n.textContent,visible:!!n.getClientRects().length})),expanded:el.querySelector(".list-menu-button")?.getAttribute("aria-expanded"),buttons:[...el.querySelectorAll("[data-bs-target]")].map(n=>({text:n.textContent,target:n.dataset.bsTarget,visible:!!n.getClientRects().length}))}))));
    const remove=list.locator('button[data-bs-target="#customListRemoveModal"]');
    if(!await remove.isVisible()){await trigger.focus();await other.keyboard.press("Enter");}
    await remove.click();
    const confirm=other.locator("#customListRemoveModal");await confirm.waitFor({state:"visible"});await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});await list.waitFor({state:"detached"});
    const read=async id=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
    await page.waitForTimeout(120);check("deleted destination storage empty",await read(id),null);
    stage="try submitting stale destination";
    await form.locator(".quick-add-submit").tap();await page.waitForTimeout(200);
    const visible=await form.isVisible(),draft=visible?await form.locator("#quick-add-title").inputValue():null,orphan=await read(id);
    console.log("UX_CAPTURE_DELETED_LIST_AFTER",JSON.stringify({style,visible,draft,orphan}));
    check("no orphan write",orphan,null);check("draft retained for correction",draft,"Unsubmitted capture after list removal");if(visible){check("unavailable destination explicitly shown",await form.locator("#quick-add-destination span").textContent(),"List no longer available");check("cannot retry missing destination",await form.locator(".quick-add-submit").isDisabled(),true);}
    if(visible){await form.locator("#quick-add-destination").tap();await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).tap();await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});const inbox=await read("weektodo-inbox");check("recovery saves to Inbox exactly once",inbox?.filter(t=>t.text==="Unsubmitted capture after list removal").length||0,1);check("deleted list never recreated",await read(id),null);await mobile.locator(".phone-list-card").filter({hasText:"Inbox"}).waitFor();check("stale list card removed",await mobile.locator(".phone-list-card").filter({hasText:"Capture deleted list"}).count(),0);}
    check("no page errors",errors,[]);console.log("Quick capture rejects a list deleted in another tab and saves the retained draft only to the chosen surviving destination");
    }catch(e){console.error("Cross-tab deleted destination regression",style,stage);throw e;}finally{await ctx.close()}
    }

    // A phone can remain on a stale list while another actual desktop tab
    // renames or creates a list and adds a task. Search must use latest data.
    for(const style of ["lagoon"])for(const scenario of ["existing","new"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner");
    await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Search original list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
    const section=mobile.locator(".phone-tasks");await section.waitFor();const originalId=await section.getAttribute("data-task-list-id");
    stage="add task in real desktop tab";
    const other=await ctx.newPage();other.setDefaultTimeout(9000);other.on("pageerror",e=>errors.push(e.message));await other.setViewportSize({width:1440,height:850});await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    let id=originalId,name="Search renamed list";const original=other.locator(`#list${originalId}`);await original.waitFor({state:"visible"});
    if(scenario==="existing"){await original.locator(".custom-list-heading").dblclick();const input=original.locator(".custom-todo-input");await input.fill(name);await input.press("Enter");await original.getByText(name,{exact:true}).waitFor();}
    else{name="Search new remote list";await other.locator(".rail-new-list").click();const input=other.locator(".custom-todo-input:visible");await input.waitFor();await input.fill(name);await input.press("Enter");await other.locator(".custom-list-name").filter({hasText:name}).waitFor();id=await other.evaluate(name=>JSON.parse(localStorage.getItem("customTodoListIds")).find(l=>l.listName===name)?.listId,name);}
    const target=other.locator(`#list${id}`),entry=target.locator(".new-todo-input");await entry.fill("Cross tab unique task");await entry.press("Enter");await target.getByText("Cross tab unique task",{exact:true}).waitFor();
    stage="search in already open phone tab";
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();const search=page.locator(".global-search");const query=search.getByRole("combobox");await query.fill("Cross tab unique task");await search.getByText("Reading tasks…",{exact:true}).waitFor({state:"hidden"});await page.waitForTimeout(120);
    const result=search.locator(".search-result").filter({has:page.getByText("Cross tab unique task",{exact:true})});
    const visible=await result.isVisible();check("fresh task found",visible,true);
    if(visible){check("context uses authoritative name",await result.locator(".search-copy small").first().innerText().then(x=>x.includes(name)),true);await result.tap();await search.waitFor({state:"hidden"});const modal=page.locator("#toDoModal");const opened=await modal.waitFor({state:"visible",timeout:3500}).then(()=>true,()=>false);console.log("UX_SEARCH_CROSS_TAB_NAV",JSON.stringify({style,scenario,opened,mobileView:await mobile.getAttribute("data-phone-view"),section:await mobile.locator(".phone-tasks").getAttribute("data-task-list-id").catch(()=>null)}));check("opens exact fresh task",opened,true);if(opened){check("task title correct",await modal.locator(".task-title-display").textContent(),"Cross tab unique task");await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});check("correct list remains selected",await mobile.locator(".phone-tasks").getAttribute("data-task-list-id"),id);}}
    check("no page errors",errors,[]);
    console.log("Search uses latest cross-tab list metadata and opens the newly stored task",scenario);
    }catch(e){console.error("Cross-tab search regression",style,scenario,stage);throw e;}finally{await ctx.close()}
    }

    // A stale search result that was originally duplicated may not select
    // the sole surviving twin. Refreshing the query can open the survivor.
    for(const style of ["lagoon"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
    await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
    const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),twin="Search identical row";
    for(const title of [twin,"Anchor between rows",twin]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});}
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();await search.getByRole("combobox").fill(twin);await search.getByText("Reading tasks…",{exact:true}).waitFor({state:"hidden"});const results=search.locator(".search-result").filter({has:page.getByText(twin,{exact:true})});await results.first().waitFor();check("two identical hits before delete",await results.count(),2);
    stage="delete first identical task in real other tab";
    const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const otherMobile=other.locator(".phone-planner");await otherMobile.locator(".phone-add").waitFor();if(!await otherMobile.locator(".phone-tasks").isVisible()||await otherMobile.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await otherMobile.locator(".phone-dock-destinations button").nth(2).tap();const card=otherMobile.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
    const otherRows=otherMobile.locator(".phone-tasks > .phone-task-list .phone-task");await otherRows.first().waitFor();check("external list initially three",await otherRows.count(),3);
    await otherRows.first().locator(".phone-row-action-toggle").tap();await otherRows.first().locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();await other.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===2);
    const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>t.text));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
    check("other tab deleted first row",await read(),["Anchor between rows",twin]);
    stage="click stale first hit";
    await results.first().tap();await search.waitFor({state:"hidden"});await page.waitForTimeout(250);const opened=await modal.isVisible();console.log("UX_SEARCH_DELETED_TWIN_AFTER",JSON.stringify({style,opened,owner:opened?await modal.locator(".task-title-display").textContent():null,rows:await read()}));
    check("deleted hit does not open surviving twin",opened,false);
    if(opened){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}else{check("clear disappearance feedback",await page.locator(".quick-capture-feedback.has-feedback").isVisible(),true);}
    check("no writes to surviving row",await read(),["Anchor between rows",twin]);
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();await search.getByRole("combobox").fill(twin);await search.getByText("Reading tasks…",{exact:true}).waitFor({state:"hidden"});await results.first().waitFor();check("fresh search has one remaining hit",await results.count(),1);await results.first().tap();await modal.waitFor({state:"visible"});check("fresh hit opens survivor",await modal.locator(".task-title-display").textContent(),twin);await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});check("final records",await read(),["Anchor between rows",twin]);check("no page errors",errors,[]);
    console.log("Stale search hit for a deleted twin refuses to open its surviving duplicate, fresh search succeeds");
    }catch(e){console.error("Deleted duplicate search regression",style,stage);throw e;}finally{await ctx.close()}
    }

    // A stale primary row action must not alter a surviving identical task.
    for(const style of ["lagoon"])for(const action of ["delete","move","complete"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),twin="Search identical row";
for(const title of [twin,"Anchor between rows",twin]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});}
const rows=mobile.locator(".phone-tasks > .phone-task-list .phone-task");await rows.first().waitFor();check("three original rows",await rows.count(),3);
if(action!=="complete")await rows.first().locator(".phone-row-action-toggle").tap();
stage="delete first identical task in real other tab";
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
const otherMobile=other.locator(".phone-planner");await otherMobile.locator(".phone-add").waitFor();if(!await otherMobile.locator(".phone-tasks").isVisible()||await otherMobile.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await otherMobile.locator(".phone-dock-destinations button").nth(2).tap();const card=otherMobile.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
const otherRows=otherMobile.locator(".phone-tasks > .phone-task-list .phone-task");await otherRows.first().waitFor();check("external list initially three",await otherRows.count(),3);
await otherRows.first().locator(".phone-row-action-toggle").tap();await otherRows.first().locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();await other.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===2);
const read=async(key=id)=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,checked:t.checked})));r.onerror=()=>fail(r.error)})}finally{db.close()}},key);
const retained=[{text:"Anchor between rows",checked:false},{text:twin,checked:false}];check("external deletion committed",await read(),retained);
stage="try original stale action";
if(action!=="complete"&&!await rows.first().locator(".phone-row-action-danger").isVisible())await rows.first().locator(".phone-row-action-toggle").tap();
if(action==="delete")await rows.first().locator(".phone-row-action-danger").tap();
if(action==="move")await rows.first().locator(".phone-row-action").filter({hasText:"Today"}).tap();
if(action==="complete")await rows.first().getByRole("checkbox").tap();
if(action==="complete"){await page.locator("#taskCompletionSaveError.show").waitFor();check("optimistic check rolls back",await rows.first().getByRole("checkbox").isChecked(),false);}else await rows.first().locator(".phone-error").waitFor();
check("stale action cannot mutate remaining twin",await read(),retained);
const today=await page.evaluate(()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Shanghai"}).format(new Date()).replaceAll("-",""));
check("no stale move to today",(await read(today)).filter(t=>t.text===twin).length,0);
check("no page errors",errors,[]);
console.log("Stale deleted twin cannot mutate the surviving task",action);
}catch(e){console.error("Stale twin action regression",style,action,stage);throw e}finally{await ctx.close()}
}

    // A removed list cannot remain available after selecting its stale search hit.
    for(const style of ["lagoon"])for(const kind of ["task","list"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Deleted search list audit");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),title="Unique task for stale search";
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();
const query=kind==="task"?title:"Deleted search list audit";
const launch=()=>mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();
await launch();await search.getByRole("combobox").fill(query);await search.getByText("Reading tasks…",{exact:true}).waitFor({state:"hidden"});const allHits=search.locator(".search-result"),hits=kind==="list"?allHits.filter({has:page.locator(".bi-list-task")}):allHits.filter({has:page.locator(".search-copy strong").filter({hasText:title})});await hits.first().waitFor();check("one original hit",await hits.count(),1);
stage="other desktop deletes list";const other=await ctx.newPage();other.setDefaultTimeout(9000);other.on("pageerror",e=>errors.push(e.message));await other.setViewportSize({width:1440,height:850});await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
const list=other.locator(`#list${id}`);await list.waitFor({state:"visible"});const trigger=list.locator(".list-menu-button");await trigger.click();const remove=list.locator('button[data-bs-target="#customListRemoveModal"]');if(!await remove.isVisible()){await trigger.focus();await other.keyboard.press("Enter");}await remove.click();
const confirm=other.locator("#customListRemoveModal");await confirm.waitFor({state:"visible"});await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});await list.waitFor({state:"detached"});
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
await page.waitForTimeout(100);check("external list record deleted",await read(),null);
stage="select stale search hit";await hits.first().tap();await search.waitFor({state:"hidden"});await page.waitForTimeout(200);check("stale hit does not open task editor",await modal.isVisible(),false);check("feedback about moved result",await page.locator(".quick-capture-feedback.has-feedback").isVisible(),true);check("no orphan record",await read(),null);
check("no longer in deleted list",await mobile.locator(`.phone-tasks[data-task-list-id="${id}"]`).isVisible(),false);
if(await mobile.locator(`.phone-tasks[data-task-list-id="${id}"]`).isVisible()){const back=mobile.locator(".phone-section-title .bi-arrow-left");if(await back.isVisible())await back.tap();}
check("no stale list card",await mobile.locator(`.phone-list-card[data-list-id="${id}"]`).count(),0);
await launch();await search.getByRole("combobox").fill(query);await search.getByText("Reading tasks…",{exact:true}).waitFor({state:"hidden"});await page.waitForTimeout(400);check("fresh search no hit",await allHits.count(),0);await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});check("list record still absent",await read(),null);check("no page errors",errors,[]);
console.log("Deleted list search rejects stale hit and discards stale local view",kind);
}catch(e){console.error("Deleted list search regression",style,kind,stage);throw e}finally{await ctx.close()}
}
    // Moving a task into a removed custom list keeps the draft at source.
    for(const style of ["lagoon"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("Existing Inbox seed");await form.locator("#quick-add-destination").tap();await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).tap();await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Deleted search list audit");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),title="Keep task when destination removed";
await mobile.locator(".phone-dock-destinations button").nth(0).tap();await mobile.locator(".phone-tasks").waitFor();const sourceId=await mobile.locator(".phone-tasks").getAttribute("data-task-list-id");
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).tap();await modal.waitFor({state:"visible"});
await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Pending child must survive");const schedule=modal.locator(".task-schedule-summary .task-section-trigger"),picker=modal.locator("#task-destination"),options=modal.locator("#task-destination-options");if(await schedule.getAttribute("aria-expanded")==="false")await schedule.tap();await picker.tap();await options.getByRole("option",{name:"Deleted search list audit",exact:true}).waitFor();
check("original task editor open",await modal.locator(".task-title-display").textContent(),title);
stage="other desktop deletes list";const other=await ctx.newPage();other.setDefaultTimeout(9000);other.on("pageerror",e=>errors.push(e.message));await other.setViewportSize({width:1440,height:850});await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
const list=other.locator(`#list${id}`);await list.waitFor({state:"visible"});const trigger=list.locator(".list-menu-button");await trigger.click();const remove=list.locator('button[data-bs-target="#customListRemoveModal"]');if(!await remove.isVisible()){await trigger.focus();await other.keyboard.press("Enter");}await remove.click();
const confirm=other.locator("#customListRemoveModal");await confirm.waitFor({state:"visible"});await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});await list.waitFor({state:"detached"});
const read=async(key=id)=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>fail(r.error)})}finally{db.close()}},key);
await page.waitForTimeout(100);check("external list record deleted",await read(),null);
stage="choose deleted destination";if(!await options.isVisible())await picker.tap();await options.getByRole("option",{name:"Deleted search list audit",exact:true}).tap();await page.waitForTimeout(450);
check("no orphan record",await read(),null);check("task remains in original list",(await read(sourceId)||[]).filter(x=>x.text===title).length,1);check("editor still active",await modal.isVisible(),true);
check("pending child remains editable",await modal.locator("#new-sub-task").inputValue().catch(()=>null),"Pending child must survive");
check("move failure feedback",await modal.locator("p[role=alert]").isVisible(),true);
console.log("UX_MOVE_DELETED_LIST_AFTER",JSON.stringify({style,source:await read(sourceId),target:await read(),schedule:await schedule.textContent()}));
check("specific missing-list feedback",await modal.locator("p[role=alert]").textContent(),"This list was removed. Choose another destination to save your draft.");
stage="recover to existing Inbox";if(await schedule.getAttribute("aria-expanded")==="false")await schedule.tap();await picker.tap();await options.waitFor({state:"visible"});check("deleted destination no longer selectable",await options.getByRole("option",{name:"Deleted search list audit",exact:true}).count(),0);
await options.getByRole("option",{name:"Inbox",exact:true}).tap();await schedule.getByText("Inbox",{exact:true}).waitFor();await modal.getByText("Pending child must survive",{exact:true}).waitFor();
const inbox=(await read("weektodo-inbox")||[]).filter(x=>x.text===title);check("one recovered task in Inbox",inbox.length,1);check("draft child preserved",inbox[0]?.subTaskList?.map(x=>x.text),["Pending child must survive"]);check("removed from source only after successful recovery",(await read(sourceId)||[]).filter(x=>x.text===title).length,0);
check("removed destination remains absent",await read(),null);await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
await page.reload();await mobile.locator(".phone-add").waitFor();check("recovered task persisted", (await read("weektodo-inbox")||[]).filter(x=>x.text===title).length,1);
check("no page errors",errors,[]);
console.log("Moving to removed destination keeps original task and pending draft, recovery saves exactly once");
}catch(e){console.error("Deleted destination move regression",style,stage);throw e}finally{await ctx.close()}
}
    // The capture receipt must not open a row deleted since it was saved.
    for(const style of ["lagoon"])for(const mode of ["unique","twin","unchanged"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),twin="Captured task link",anchor=mode==="unique"?"Anchor remains":twin;
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(anchor);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");await other.locator(".phone-add").waitFor();
await page.bringToFront();await mobile.locator(".phone-dock-destinations button").nth(0).tap();await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(twin);await form.locator("#quick-add-destination").tap();
await form.locator("#quick-add-destination-options").getByRole("option",{name:"Twin search audit list",exact:true}).tap();await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
const link=page.locator(".quick-capture-open");await link.waitFor();await link.focus();
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>t.text));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
check("two original captured tasks",await read(),[anchor,twin]);
if(mode!=="unchanged"){
stage="other tab deletes just-captured target";await other.reload();const om=other.locator(".phone-planner");await om.locator(".phone-add").waitFor();if(!await om.locator(".phone-tasks").isVisible()||await om.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await om.locator(".phone-dock-destinations button").nth(2).tap();const card=om.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
const rows=om.locator(".phone-tasks > .phone-task-list .phone-task");await rows.last().waitFor();check("other tab sees two",await rows.count(),2);await rows.last().locator(".phone-row-action-toggle").tap();await rows.last().locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();check("storage contains only original",await read(),[anchor]);
}
stage="select link from first tab";await page.bringToFront();await link.tap();if(mode==="unchanged")await modal.waitFor({state:"visible"});else await page.locator(".quick-capture-feedback.has-feedback").waitFor();
const opened=await modal.isVisible();check("link opens only if exact captured row still exists",opened,mode==="unchanged");
if(mode==="unchanged"&&opened){check("exact task title",await modal.locator(".task-title-display").textContent(),twin);await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});const last=mobile.locator(".phone-task-detail").last();await page.waitForFunction(el=>document.activeElement===el,await last.elementHandle());check("focus exact newly captured duplicate",await last.evaluate(el=>document.activeElement===el),true);}
if(mode!=="unchanged"){if(opened){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}check("clear missing-task feedback",await page.locator(".quick-capture-feedback.has-feedback").isVisible(),true);}
check("records unchanged after clicking link",await read(),mode==="unchanged"?[anchor,twin]:[anchor]);check("no page errors",errors,[]);
console.log("Capture link verifies exact persisted row, never opens deleted task",mode);
}catch(e){console.error("Capture link stale task regression",style,mode,stage);throw e}finally{await ctx.close()}
}

    // The quick move View receipt must not navigate to a disappeared task.
    for(const style of ["lagoon"])for(const mode of ["unique","twin","unchanged"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
const twin="Moved task link",anchor=mode==="unique"?"Anchor stays":twin;await mobile.locator(".phone-dock-destinations button").nth(0).tap();await mobile.locator(".phone-tasks").waitFor();const target=await mobile.locator(".phone-tasks").getAttribute("data-task-list-id");
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(anchor);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await mobile.getByText(anchor,{exact:true}).waitFor();
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id");
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(twin);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");await other.locator(".phone-add").waitFor();await page.bringToFront();
const row=mobile.locator(".phone-tasks > .phone-task-list .phone-task").filter({hasText:twin});await row.locator(".phone-row-action-toggle").tap();await row.getByRole("button",{name:"Move to today",exact:true}).tap();const notice=page.locator(".task-undo-notice"),link=notice.locator(".task-undo-reveal");await link.waitFor();await link.focus();
const read=async(key=target)=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>t.text));r.onerror=()=>fail(r.error)})}finally{db.close()}},key);
check("target contains both before deletion",await read(),[anchor,twin]);check("source empty after move",await read(id),[]);
if(mode!=="unchanged"){
stage="other tab deletes moved target";await other.reload();const om=other.locator(".phone-planner");await om.locator(".phone-add").waitFor();await om.locator(".phone-dock-destinations button").nth(0).tap();const rows=om.locator(".phone-tasks > .phone-task-list .phone-task");await rows.last().waitFor();check("other tab sees two",await rows.count(),2);await rows.last().locator(".phone-row-action-toggle").tap();await rows.last().locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();check("storage contains only original",await read(),[anchor]);
}
stage="select moved-task View link";await page.bringToFront();await link.tap();if(mode==="unchanged")await page.waitForFunction(id=>document.querySelector(".phone-tasks")?.dataset.taskListId===id,target);else await notice.getByText("Could not locate task",{exact:true}).waitFor();
const error=(await notice.textContent()).includes("Could not locate task");check("View reports disappearance when moved task gone",error,mode!=="unchanged");check("active list stays source on missing target",await mobile.locator(".phone-tasks").getAttribute("data-task-list-id"),mode==="unchanged"?target:id);
if(mode==="unchanged"){const last=mobile.locator(".phone-task-detail").last();await page.waitForFunction(el=>document.activeElement===el,await last.elementHandle());check("focus exact moved twin",await last.evaluate(el=>document.activeElement===el),true);}
check("target persisted data unchanged",await read(),mode==="unchanged"?[anchor,twin]:[anchor]);check("source remains empty",await read(id),[]);check("no page errors",errors,[]);
console.log("Moved-task View verifies latest storage and retains exact valid twin",mode);
}catch(e){console.error("Moved View stale task regression",style,mode,stage);throw e}finally{await ctx.close()}
}

    // Closing or switching a detail editor preserves unrelated additions.
    for(const style of ["lagoon"])for(const mode of ["child","title","adjacent"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),title="Draft original task",neighbor="Existing neighbor",newTitle="Draft original edited",remote="Newly added in other tab";
for(const name of [title,neighbor]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(name);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});}
const row=mobile.locator(".phone-task-detail").filter({hasText:title});await row.tap();await modal.waitFor({state:"visible"});
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const om=other.locator(".phone-planner"),of=other.locator(".quick-add");await om.locator(".phone-add").waitFor();if(!await om.locator(".phone-tasks").isVisible()||await om.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await om.locator(".phone-dock-destinations button").nth(2).tap();const card=om.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
stage="add unrelated task in other real tab";await om.locator(".phone-add").tap();await of.locator("#quick-add-title").fill(remote);await of.locator(".quick-add-submit").tap();await of.waitFor({state:"hidden"});await om.getByText(remote,{exact:true}).waitFor();
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,children:t.subTaskList?.map(x=>x.text)||[]})));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
check("other tab insertion committed",(await read()).map(x=>x.text),[title,neighbor,remote]);
stage="edit original draft then close or navigate";await page.bringToFront();if(mode==="title"){await modal.locator(".task-title-display").tap();await modal.locator("#task-title-field").fill(newTitle);}else{await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Pending child preserved");}
if(mode==="adjacent"){await modal.getByRole("button",{name:"Next task",exact:true}).tap();await page.waitForFunction(()=>document.querySelector(".task-title-display")?.textContent==="Existing neighbor");check("next editor is correct",await modal.locator(".task-title-display").textContent(),neighbor);}
await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});await page.waitForTimeout(350);
const expected=[{text:mode==="title"?newTitle:title,children:mode==="title"?[]:["Pending child preserved"]},{text:neighbor,children:[]},{text:remote,children:[]}];
check("both edits persist with correct row identity",await read(),expected);await page.reload();await mobile.locator(".phone-add").waitFor();check("both edits still present after reload",await read(),expected);check("no page errors",errors,[]);
console.log("Detail editor saves its own task without replacing unseen tasks",mode);
}catch(e){console.error("Cross-tab detail draft regression",style,mode,stage);throw e}finally{await ctx.close()}
}

    // A conflicting edit remains open for retry, copy or explicit discard.
    for(const style of ["lagoon"])for(const mode of ["child","title","adjacent","deleted"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),title="Draft original task",neighbor="Existing neighbor",newTitle="Draft original edited",remote="Newly added in other tab";
for(const name of [title,neighbor]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(name);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});}
const row=mobile.locator(".phone-task-detail").filter({hasText:title});await row.tap();await modal.waitFor({state:"visible"});
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const om=other.locator(".phone-planner"),of=other.locator(".quick-add");await om.locator(".phone-add").waitFor();if(!await om.locator(".phone-tasks").isVisible()||await om.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await om.locator(".phone-dock-destinations button").nth(2).tap();const card=om.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
stage="change selected row in real other tab";const remoteTitle="Remote changed original";
const otherRow=om.locator(".phone-task").filter({has:other.getByText(title,{exact:true})});await otherRow.waitFor();
if(mode==="deleted"){await otherRow.locator(".phone-row-action-toggle").tap();await otherRow.locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();}else{await otherRow.locator(".phone-task-detail").tap();const ed=other.locator("#toDoModal");await ed.waitFor({state:"visible"});await ed.locator(".task-title-display").tap();await ed.locator("#task-title-field").fill(remoteTitle);await ed.locator(".task-details-close").tap();await ed.waitFor({state:"hidden"});}
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,children:t.subTaskList?.map(x=>x.text)||[]})));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
const remoteExpected=mode==="deleted"?[{text:neighbor,children:[]}]:[{text:remoteTitle,children:[]},{text:neighbor,children:[]}];await page.waitForTimeout(250);check("external change committed",await read(),remoteExpected);
stage="attempt locally conflicting draft";await page.bringToFront();if(mode==="title"){await modal.locator(".task-title-display").tap();await modal.locator("#task-title-field").fill(newTitle);}else{await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Pending local draft");}
if(mode==="adjacent"){await modal.getByRole("button",{name:"Next task",exact:true}).tap();}else await modal.locator(".task-details-close").tap();
await page.waitForTimeout(400);
check("remote data not overwritten",await read(),remoteExpected);
const open=await modal.isVisible();check("editor remains open on conflicting save",open,true);
if(open){const text=await modal.locator(".task-title-display:visible").textContent().catch(()=>null);if(mode==="title"){const field=modal.locator("#task-title-field:visible");const value=await field.isVisible()?await field.inputValue():text;check("local title draft retained",value,newTitle);}else{const val=await modal.locator("#new-sub-task").inputValue().catch(()=>null);const child=await modal.getByText("Pending local draft",{exact:true}).count();check("local child remains available",val==="Pending local draft"||child>0,true);if(mode==="adjacent")check("not switched to neighboring task",text,title);}
const alert=modal.locator("p[role=alert]");check("clear save failure in editor",await alert.isVisible(),true);
stage="explicit retry cannot overwrite other tab";await modal.getByRole("button",{name:"Retry save",exact:true}).tap();await page.waitForTimeout(250);check("retry still leaves remote data intact",await read(),remoteExpected);check("retry leaves draft editor open",await modal.isVisible(),true);
stage="discard failed draft and refresh actual list";await modal.getByRole("button",{name:"Discard draft",exact:true}).tap();await modal.waitFor({state:"hidden"});check("discard never writes stale row",await read(),remoteExpected);if(mode!=="deleted"){await mobile.getByText(remoteTitle,{exact:true}).waitFor();check("latest remote task displayed",await mobile.getByText(remoteTitle,{exact:true}).count(),1);}else check("deleted task not resurrected in UI",await mobile.getByText(title,{exact:true}).count(),0);
await page.reload();await mobile.locator(".phone-add").waitFor();check("remote data preserved after reload",await read(),remoteExpected);
}
check("no page errors",errors,[]);
console.log("Conflicting edit keeps draft, rejects retry and discards without overwriting latest data",mode);
}catch(e){console.error("Editor conflict regression",style,mode,stage);throw e}finally{await ctx.close()}
}

    // Undo must wait for all queued optimistic detail edits before proving identity.
    for(const style of ["lagoon"])for(const mode of ["normal","reduce"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:mode==="reduce"?"reduce":"no-preference"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),title="Draft original task",neighbor="Existing neighbor",newTitle="Draft original edited",remote="Newly added in other tab";
for(const name of [title,neighbor]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(name);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});}
const row=mobile.locator(".phone-task-detail").filter({hasText:title});await row.tap();await modal.waitFor({state:"visible"});
stage="complete original inside editor";const box=await modal.locator("#todo-header").boundingBox();await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);const notice=page.locator(".task-undo-notice:visible");await notice.locator(".task-undo-apply").waitFor();
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,checked:t.checked,children:t.subTaskList?.map(x=>x.text)||[]})));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
check("completion initially persisted",(await read()).find(x=>x.text===title)?.checked,true);
stage="hold real IndexedDB write transaction";await page.evaluate(id=>new Promise((resolve,reject)=>{window.__releaseEditLock=false;const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists");tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();let first=true;const again=()=>{const q=store.get(id);q.onsuccess=()=>{if(first){first=false;resolve()}if(!window.__releaseEditLock)again()}};again();};}),id);
stage="enqueue title and child edits then click Undo";await modal.locator(".task-title-display").tap();await modal.locator("#task-title-field").fill(newTitle);await modal.locator("#task-title-field").press("Enter");await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Queued child");await modal.locator("#new-sub-task").press("Enter");await modal.getByText("Queued child",{exact:true}).waitFor();await notice.locator(".task-undo-apply").tap();await page.waitForTimeout(100);await page.evaluate(()=>window.__releaseEditLock=true);
await notice.getByText("Undone",{exact:true}).waitFor();const restored=(await notice.textContent()).includes("Undone");check("Undo waited for queued task edits",restored,true);const expected=[{text:newTitle,checked:false,children:["Queued child"]},{text:neighbor,checked:false,children:[]}];check("edits and Undo persisted exactly",await read(),expected);check("editor still correct",await modal.locator(".task-title-display").textContent(),newTitle);
await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});await page.reload();await mobile.locator(".phone-add").waitFor();check("after reload exact state",await read(),expected);check("no page errors",errors,[]);
console.log("Undo waits for pending editor title and child writes",mode);
}catch(e){console.error("Pending editor Undo regression",style,mode,stage);throw e}finally{await ctx.close()}
}

    // Desktop inline capture must preserve deleted-list drafts and queued detail edits.
    for(const style of ["lagoon"])for(const mode of ["enter","details"]){
const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const name="Inline stale list",title="Pending inline draft";await page.locator(".rail-new-list").click();const naming=page.locator(".custom-todo-input:visible");await naming.waitFor();await naming.fill(name);await naming.press("Enter");await page.locator(".custom-list-name").filter({hasText:name}).waitFor();const id=await page.evaluate(name=>JSON.parse(localStorage.getItem("customTodoListIds")).find(l=>l.listName===name)?.listId,name);
const list=page.locator(`#list${id}`),entry=list.locator(".new-todo-input"),modal=page.locator("#toDoModal");await entry.waitFor();
const other=await ctx.newPage();other.setDefaultTimeout(9000);other.on("pageerror",e=>errors.push(e.message));await other.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const ol=other.locator(`#list${id}`);await ol.waitFor();const trigger=ol.locator(".list-menu-button");await trigger.click();const remove=ol.locator('button[data-bs-target="#customListRemoveModal"]');if(!await remove.isVisible()){await trigger.focus();await other.keyboard.press("Enter");}await remove.click();const confirm=other.locator("#customListRemoveModal");await confirm.waitFor({state:"visible"});await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});await ol.waitFor({state:"detached"});
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
check("remote custom list removed",await read(),null);stage="submit inline draft to deleted list";await page.bringToFront();await entry.fill(title);if(mode==="enter")await entry.press("Enter");else await list.locator(".task-entry-details").click();await page.waitForTimeout(350);check("no orphan persisted",await read(),null);check("draft retained",await entry.inputValue(),title);check("error visible",await list.locator("p[role=alert]").isVisible(),true);check("no ghost task editor",await modal.isVisible(),false);check("specific unavailable feedback",await list.locator("p[role=alert]").textContent(),"This list was removed. Copy the draft to another list, or press Esc to discard it.");stage="explicitly discard stale view and recover copied task";const retained=await entry.inputValue();await entry.press("Escape");await list.waitFor({state:"detached"});check("removed stale list view after discard",await list.count(),0);await page.locator(".desktop-quick-add").click();const form=page.locator(".quick-add");await form.locator("#quick-add-title").fill(retained);await form.locator("#quick-add-destination").click();await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).click();await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});const inbox=await page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get("weektodo-inbox");r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>fail(r.error)})}finally{db.close()}});check("recovered copied draft once",inbox.filter(x=>x.text===title).length,1);check("deleted record stays absent",await read(),null);check("no page errors",errors,[]);
console.log("Stale desktop inline capture retains draft and never recreates deleted list",mode);
}catch(e){console.error("Stale desktop inline capture retains draft and never recreates deleted list regression",style,mode,stage);throw e}finally{await ctx.close()}
}
for(const style of ["lagoon"])for(const mode of ["normal","reduce"]){
const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:mode==="reduce"?"reduce":"no-preference"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const name="Queued desktop list",title="Original desktop task",edited="Edited desktop title",neighbor="Unrelated original task",appended="New inline task";await page.locator(".rail-new-list").click();const naming=page.locator(".custom-todo-input:visible");await naming.waitFor();await naming.fill(name);await naming.press("Enter");await page.locator(".custom-list-name").filter({hasText:name}).waitFor();const id=await page.evaluate(name=>JSON.parse(localStorage.getItem("customTodoListIds")).find(l=>l.listName===name)?.listId,name);
const list=page.locator(`#list${id}`),entry=list.locator(".new-todo-input"),modal=page.locator("#toDoModal");await entry.waitFor();
for(const n of [title,neighbor]){await entry.fill(n);await entry.press("Enter");await list.getByText(n,{exact:true}).waitFor();}
await list.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details").focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});check("drawer is desktop panel",await modal.evaluate(el=>el.classList.contains("task-details-panel")),true);
stage="hold database and queue two edits";await page.evaluate(id=>new Promise((resolve,reject)=>{window.__releaseEditLock=false;const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists");tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();let first=true;const again=()=>{const q=store.get(id);q.onsuccess=()=>{if(first){first=false;resolve()}if(!window.__releaseEditLock)again()}};again();};}),id);
await modal.locator("#task-title-field").fill(edited);await modal.locator("#task-title-field").press("Enter");await modal.locator("#new-sub-task").fill("Pending desktop child");await modal.locator("#new-sub-task").press("Enter");await modal.getByText("Pending desktop child",{exact:true}).waitFor();
stage="submit independent inline task before queued edits commit";await entry.fill(appended);await entry.press("Enter");await page.waitForTimeout(150);await page.evaluate(()=>window.__releaseEditLock=true);await page.waitForTimeout(500);
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,children:t.subTaskList?.map(x=>x.text)||[]})));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
const expected=[{text:edited,children:["Pending desktop child"]},{text:neighbor,children:[]},{text:appended,children:[]}];check("all writes persisted in order",await read(),expected);check("editor remains open",await modal.isVisible(),true);if(await modal.isVisible()){check("correct original editor retained",await modal.locator("#task-title-field").inputValue(),edited);check("queued child visible in editor",await modal.getByText("Pending desktop child",{exact:true}).isVisible(),true);await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});}await page.reload();await list.waitFor();check("all writes survived reload",await read(),expected);check("no page errors",errors,[]);
console.log("Desktop inline capture waits for prior queued detail edits and preserves editor",mode);
}catch(e){console.error("Desktop inline capture waits for prior queued detail edits and preserves editor regression",style,mode,stage);throw e}finally{await ctx.close()}
}
    // Later queued edits must not be replaced by an earlier append response.
    for(const style of ["lagoon"])for(const mode of ["normal","reduce"]){
const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:mode==="reduce"?"reduce":"no-preference"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const name="Queued desktop list",title="Original desktop task",edited="Edited desktop title",neighbor="Unrelated original task",appended="New inline task";await page.locator(".rail-new-list").click();const naming=page.locator(".custom-todo-input:visible");await naming.waitFor();await naming.fill(name);await naming.press("Enter");await page.locator(".custom-list-name").filter({hasText:name}).waitFor();const id=await page.evaluate(name=>JSON.parse(localStorage.getItem("customTodoListIds")).find(l=>l.listName===name)?.listId,name);
const list=page.locator(`#list${id}`),entry=list.locator(".new-todo-input"),modal=page.locator("#toDoModal");await entry.waitFor();
for(const n of [title,neighbor]){await entry.fill(n);await entry.press("Enter");await list.getByText(n,{exact:true}).waitFor();}
await list.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details").focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});check("drawer is desktop panel",await modal.evaluate(el=>el.classList.contains("task-details-panel")),true);
stage="hold database and queue two edits";await page.evaluate(id=>new Promise((resolve,reject)=>{window.__releaseEditLock=false;const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists");tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();let first=true;const again=()=>{const q=store.get(id);q.onsuccess=()=>{if(first){first=false;resolve()}if(!window.__releaseEditLock)again()}};again();};}),id);
stage="submit inline task first while database held";await entry.fill(appended);await entry.press("Enter");await page.waitForTimeout(100);
stage="queue title and child edits afterwards";await modal.locator("#task-title-field").fill(edited);await modal.locator("#task-title-field").press("Enter");await modal.locator("#new-sub-task").fill("Pending desktop child");await modal.locator("#new-sub-task").press("Enter");await modal.getByText("Pending desktop child",{exact:true}).waitFor();await page.evaluate(()=>window.__releaseEditLock=true);await page.waitForTimeout(500);
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,children:t.subTaskList?.map(x=>x.text)||[]})));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
const expected=[{text:edited,children:["Pending desktop child"]},{text:neighbor,children:[]},{text:appended,children:[]}];check("all writes persisted in order",await read(),expected);check("editor remains open",await modal.isVisible(),true);if(await modal.isVisible()){check("correct original editor retained",await modal.locator("#task-title-field").inputValue(),edited);check("queued child visible in editor",await modal.getByText("Pending desktop child",{exact:true}).isVisible(),true);await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});}await page.reload();await list.waitFor();check("all writes survived reload",await read(),expected);check("no page errors",errors,[]);
console.log("Desktop capture reconciles later queued drawer edits without closing editor",mode);
}catch(e){console.error("Desktop capture then edit regression",style,mode,stage);throw e}finally{await ctx.close()}
}
    // Conflict recovery must retain adequate touch targets and scroll space.
    for(const style of ["glassClear"])for(const locale of ["en","zh"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),settings=page.locator("#configModal");
if(locale==="zh"){await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();await settings.locator("#config-display-tab").tap();await settings.locator("#setting-darkTheme").check();await settings.locator(".settings-back").tap();await settings.locator("#config-language-tab").tap();await settings.locator('input[name="settings-language"][value="zh_cn"]').check();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});}
await mobile.locator(".phone-dock-destinations button").nth(0).tap();await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("Conflict layout task");await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await mobile.getByText("Conflict layout task",{exact:true}).tap();await modal.waitFor({state:"visible"});const id=await mobile.locator(".phone-tasks").getAttribute("data-task-list-id");
await page.evaluate(id=>{const original=IDBObjectStore.prototype.put;let armed=true;IDBObjectStore.prototype.put=function(value,key){if(armed&&this.name==="todo_lists"&&key===id&&Array.isArray(value)){armed=false;throw new DOMException("Synthetic one-time write abort","AbortError");}return original.call(this,value,key)};},id);
await modal.locator(".task-title-display").tap();await modal.locator("#task-title-field").fill("Unsaved conflict task");await modal.locator(".task-details-close").tap();const alert=modal.locator(".task-edit-conflict");await alert.waitFor({state:"visible"});
stage="measure responsive conflict banner";
const measure=async tag=>{await page.waitForTimeout(100);const v=await modal.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.querySelector(".modal-body").getBoundingClientRect(),a=el.querySelector(".task-edit-conflict").getBoundingClientRect(),head=el.querySelector(".task-details-header").getBoundingClientRect(),p=el.querySelector(".task-edit-conflict p"),pr=p.getBoundingClientRect(),buttons=[...el.querySelectorAll(".task-conflict-button")],abs=buttons.map(x=>{const t=x.getBoundingClientRect(),s=getComputedStyle(x);return {x:t.x,y:t.y,w:t.width,h:t.height,right:t.right,bottom:t.bottom,hit:x.contains(document.elementFromPoint(t.x+t.width/2,t.y+t.height/2)),bg:s.backgroundColor,image:s.backgroundImage}}),vv=visualViewport;const range=document.createRange();range.selectNodeContents(p);return {modal:{top:r.top,bottom:r.bottom,left:r.left,right:r.right,h:r.height},body:{h:b.height,top:b.top,bottom:b.bottom,scroll:el.querySelector(".modal-body").scrollHeight},alert:{top:a.top,bottom:a.bottom,h:a.height,right:a.right,left:a.left},head:{top:head.top,bottom:head.bottom},textFits:[...range.getClientRects()].every(x=>x.left>=pr.left-1&&x.right<=pr.right+1),buttons:abs,viewport:{w:innerWidth,h:innerHeight,vh:vv?.height,top:vv?.offsetTop||0},scrollX:document.documentElement.scrollWidth};});
console.log("UX_CONFLICT_LAYOUT_MEASURE",JSON.stringify({style,locale,tag,...v}));check(tag+" 44px visible button hits",v.buttons.every(x=>x.h>=43.8&&x.w>=43.8&&x.hit&&x.x>=-1&&x.right<=v.viewport.w+1&&x.y>=v.modal.top-1&&x.bottom<=v.modal.bottom+1),true);check(tag+" text and buttons within modal",v.textFits&&v.alert.left>=v.modal.left-1&&v.alert.right<=v.modal.right+1&&v.alert.top>=v.head.bottom-1&&v.body.top>=v.alert.bottom-1,true);check(tag+" scrollable body at least 44px",v.body.h>=44,true);if(process.env.SCREEN_DIR)await page.screenshot({path:process.env.SCREEN_DIR+"/conflict-"+style+"-"+locale+"-"+tag+".png"});};
for(const [w,h] of [[390,820],[320,570],[280,480],[667,300]]){await page.setViewportSize({width:w,height:h});await measure(w+"x"+h)}
for(const width of [320,280]){await page.setViewportSize({width,height:700});await page.evaluate(()=>{const v=visualViewport;for(const [key,value] of Object.entries({height:240,offsetTop:30,scale:1}))Object.defineProperty(v,key,{configurable:true,value});v.dispatchEvent(new Event("resize"))});await measure("keyboard240-"+width);}check("no page errors",errors,[]);
console.log("Conflict banner preserves 44px touch controls and scroll area across viewports",locale);
}catch(e){console.error("Conflict banner layout regression",style,locale,stage);throw e}finally{await ctx.close()}
}
    // Keyboard conflict recovery keeps focus in the visible editor.
    for(const style of ["glassClear"])for(const mode of ["phone","desktop"]){
const phone=mode==="phone",ctx=await browser.newContext({viewport:{width:phone?390:1440,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:phone,hasTouch:phone,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),title="Conflict keyboard task",edited="Conflict keyboard edited";let id;
if(phone){await mobile.locator(".phone-dock-destinations button").nth(0).tap();await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});const row=mobile.locator(".phone-task-detail").filter({has:page.getByText(title,{exact:true})});await row.focus();await page.keyboard.press("Enter");id=await mobile.locator(".phone-tasks").getAttribute("data-task-list-id");}
else{const list=page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=list.locator(".new-todo-input");await entry.fill(title);await entry.press("Enter");await list.getByText(title,{exact:true}).waitFor();const dots=list.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");await dots.focus();await page.keyboard.press("Enter");id=(await list.getAttribute("id")).slice(4);}
await modal.waitFor({state:"visible"});
await page.evaluate(id=>{const original=IDBObjectStore.prototype.put;let armed=true;IDBObjectStore.prototype.put=function(value,key){if(armed&&this.name==="todo_lists"&&key===id&&Array.isArray(value)){armed=false;throw new DOMException("Synthetic one-time write abort","AbortError");}return original.call(this,value,key)};},id);
if(phone)await modal.locator(".task-title-display").tap();await modal.locator("#task-title-field").fill(edited);const close=modal.locator(".task-details-close");await close.focus();await page.keyboard.press("Enter");const conflict=modal.locator(".task-edit-conflict");await conflict.waitFor({state:"visible"});
const focus=()=>page.evaluate(()=>{const e=document.activeElement;return {tag:e?.tagName,cls:e?.className,aria:e?.getAttribute("aria-label"),text:e?.textContent?.trim().slice(0,50),inside:!!e?.closest("#toDoModal"),disabled:!!e?.disabled,visible:!!e?.getClientRects().length,interactive:e?.matches("button,input,textarea,select,a[href]")||false}});
await page.waitForFunction(()=>{const e=document.activeElement;return e?.closest("#toDoModal")&&e.matches("button,input,textarea,select,a[href]")&&!e.disabled&&e.getClientRects().length},{},{timeout:3000});const failed=await focus();console.log("UX_CONFLICT_FOCUS_RESULT",JSON.stringify({style,mode,phase:"failed",...failed}));check("keyboard focus stays on an actionable editor control",failed.inside&&failed.interactive&&!failed.disabled&&failed.visible,true);
stage="retry using keyboard";await conflict.getByRole("button",{name:"Retry save",exact:true}).focus();await page.keyboard.press("Enter");await conflict.waitFor({state:"hidden"});await page.waitForFunction(()=>{const e=document.activeElement;return e?.closest("#toDoModal")&&e.matches("button,input,textarea,select,a[href]")&&!e.disabled&&e.getClientRects().length},{},{timeout:3000});const saved=await focus();console.log("UX_CONFLICT_FOCUS_RESULT",JSON.stringify({style,mode,phase:"retry-succeeded",...saved}));check("retry success restores actionable editor focus",saved.inside&&saved.interactive&&!saved.disabled&&saved.visible,true);
await close.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"hidden"});const after=await focus();check("closing returns focus outside editor to visible control",!after.inside&&after.interactive&&after.visible,true);check("no page errors",errors,[]);
console.log("Conflict and retry preserve actionable keyboard focus",mode);
}catch(e){console.error("Conflict keyboard focus regression",style,mode,stage);throw e}finally{await ctx.close()}
}  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
