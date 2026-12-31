const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:8765/";
const launch = { executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"] };
async function onboard(page) {
  await page.goto(base);
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
}
async function focused(locator) {
  await locator.waitFor({state:"visible"});
  const target=await locator.elementHandle();
  await locator.page().waitForFunction(el=>document.activeElement===el,target);
}
async function quickAdd(page, trigger, title) {
  await trigger.click();
  const form=page.locator(".quick-add");
  await form.locator("#quick-add-title").fill(title);
  await form.locator(".quick-add-submit").click();
  await form.waitFor({state:"hidden"});
}
async function search(page, title, mobile=false) {
  if(mobile) await page.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  else {
    // Global shortcuts deliberately leave focused text editors untouched.
    await page.locator(".rail-search").focus();
    await page.keyboard.press("Control+k");
  }
  const search=page.locator(".global-search");
  await search.locator("input").fill(title);
  await search.locator(".search-result").filter({hasText:title}).first().waitFor();
  await search.locator("input").press("Enter");
  await search.waitFor({state:"hidden"});
}
(async()=>{
  const browser=await chromium.launch(launch);
  try {
    for(const width of [1024,1440]) {
      const context=await browser.newContext({viewport:{width,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
      const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await onboard(page);
      // Complete an entire capture session without moving to the mouse.
      await page.locator(".rail-search").focus();
      await page.keyboard.press("Control+Shift+Enter");
      const quick=page.locator(".quick-add"), input=quick.locator("#quick-add-title");
      await focused(input);
      assert.equal(await quick.locator(".quick-add-continue").getAttribute("aria-keyshortcuts"),"Control+Enter Meta+Enter");
      await input.fill("Keyboard capture one");
      await input.dispatchEvent("compositionstart",{data:""});
      await input.press("Control+Enter");
      assert.equal(await input.inputValue(),"Keyboard capture one");
      await input.dispatchEvent("compositionend",{data:""});
      await input.evaluate(el=>el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",ctrlKey:true,repeat:true,bubbles:true,cancelable:true})));
      assert.equal(await input.inputValue(),"Keyboard capture one");
      await input.press("Control+Enter");
      await page.waitForFunction(el=>el.value===""&&document.activeElement===el,await input.elementHandle());
      await input.fill("Keyboard capture two");
      await page.evaluate(()=>{
        const old=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(value,key){
          if(this.name==="todo_lists"&&Array.isArray(value)&&value.some(x=>x.text==="Keyboard capture two")){
            IDBObjectStore.prototype.put=old;
            throw new DOMException("Injected write failure","QuotaExceededError");
          }
          return old.call(this,value,key);
        };
      });
      await input.press("Meta+Enter");
      await quick.getByRole("alert").waitFor();
      await focused(input);
      assert.equal(await input.inputValue(),"Keyboard capture two");
      await input.press("Meta+Enter");
      await page.waitForFunction(el=>el.value===""&&document.activeElement===el,await input.elementHandle());
      await input.fill("Keyboard capture three");
      await input.press("Enter");
      await quick.waitFor({state:"hidden"});
      const captures=await page.evaluate(async()=>{
        const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        try{return (await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})).flat().filter(x=>x.text.startsWith("Keyboard capture ")).map(x=>x.text).sort();}
        finally{db.close();}
      });
      assert.deepEqual(captures,["Keyboard capture one","Keyboard capture three","Keyboard capture two"]);
      console.log("Desktop "+width+"px keyboard-only capture: Ctrl/Meta+Enter continues, Enter closes, IME/repeat/failure safe.");
      // Exact dated list via current visible day, rather than relying on the
      // desktop quick-add default Inbox destination.
      const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
      const entry=today.locator(".new-todo-input");
      await entry.fill("KeyboardFocusTask");
      await entry.press("Enter");
      const detailButton=today.locator(".inline-todo-item").filter({hasText:"KeyboardFocusTask"}).locator(".inline-task-details");
      await detailButton.waitFor();
      await search(page,"KeyboardFocusTask");
      await focused(detailButton);
      await page.keyboard.press("Enter");
      const modal=page.locator("#toDoModal");
      await modal.waitFor({state:"visible"});
      assert.equal(await modal.evaluate(el=>el.classList.contains("task-details-panel")),width===1440);
      await modal.locator(".task-details-close").click();
      await modal.waitFor({state:"hidden"});
      await focused(detailButton);
      // Bootstrap's .show class is absent while its backdrop arrives or
      // departs. Neither global shortcut may stack another native dialog.
      await page.emulateMedia({reducedMotion:"no-preference"});
      const settings=page.locator("#configModal"),global=page.locator(".global-search");
      const settingsButton=page.locator(".desktop-planner .side-bar [data-bs-target='#configModal']");
      await settingsButton.click();await page.keyboard.press("Control+k");
      await settings.waitFor({state:"visible"});await page.waitForTimeout(380);
      assert.ok(await global.isHidden()&&await quick.isHidden());
      await settings.locator(".settings-close").click();await page.keyboard.press("Control+Shift+Enter");
      await settings.waitFor({state:"hidden"});await page.waitForFunction(()=>!document.querySelector(".modal-backdrop"));
      assert.ok(await global.isHidden()&&await quick.isHidden());
      await page.keyboard.press("Control+k");await global.waitFor({state:"visible"});
      await global.locator(".search-close").click();await global.waitFor({state:"hidden"});
      await detailButton.focus();await page.keyboard.press("Enter");
      if(width===1440){
        // Custom wide details are nonmodal: keep the workspace shortcut.
        await modal.waitFor({state:"visible"});
        await page.keyboard.press("Control+k");await global.waitFor({state:"visible"});
        await global.locator(".search-close").click();await global.waitFor({state:"hidden"});
        assert.ok(await modal.isVisible());
      }else{
        await page.keyboard.press("Control+Shift+Enter");await modal.waitFor({state:"visible"});
        await page.waitForTimeout(380);assert.ok(await quick.isHidden());
      }
      await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
      await page.waitForFunction(()=>!document.querySelector(".modal-backdrop"));
      console.log("Global shortcuts respect arriving/departing modal and nonmodal desktop drawer: "+width);
      // A remote deletion before the selected search hit can leave an
      // outgoing DOM row during animation. Selecting by raw child position
      // would focus the previous survivor and let Enter edit the wrong task.
      const prior=["Leave during search","Surviving predecessor","Exact animation search hit"];
      for(const name of prior){await entry.fill(name);await entry.press("Enter");await today.getByText(name,{exact:true}).waitFor();}
      const exact=today.locator(".inline-todo-item").filter({hasText:prior[2]}).locator(".inline-task-details");
      await page.locator(".rail-search").click();await global.locator("input").fill(prior[2]);
      await global.getByRole("option").filter({hasText:prior[2]}).waitFor();
      const dateId=(await today.getAttribute("id")).slice(4);
      await page.evaluate(({id,name})=>new Promise((resolve,reject)=>{
        const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
          const db=req.result,tx=db.transaction("todo_lists","readwrite"),os=tx.objectStore("todo_lists"),q=os.get(id);
          q.onsuccess=()=>os.put(q.result.filter(t=>t.text!==name),id);
          tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};
        };
      }),{id:dateId,name:prior[0]});
      await global.getByRole("option").filter({hasText:prior[2]}).click();await global.waitFor({state:"hidden"});
      await focused(exact);
      await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
      assert.equal(await modal.locator("#task-title-field").inputValue(),prior[2]);
      await modal.locator("#task-title-field").fill("Renamed exact animation search hit");
      await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
      assert.ok(await today.getByText("Renamed exact animation search hit",{exact:true}).isVisible());
      assert.ok(await today.getByText(prior[1],{exact:true}).isVisible());
      assert.equal(await today.getByText(prior[0],{exact:true}).count(),0);
      console.log("Animated remote removal never directs search or edit to the wrong surviving row: "+width);
      if(width===1440){
        // A search hit in the last custom column is covered by the old
        // right-hand drawer unless we save and retire that drawer first.
        const desktop=page.locator(".desktop-planner"),rail=desktop.locator("#desktop-custom-rail");
        for(let n=1;n<=4;n++){
          await desktop.locator(".rail-new-list").click();
          const rename=desktop.locator(".custom-todo-input:visible");
          await rename.waitFor();await rename.fill("Search right list "+n);await rename.press("Enter");
          const list=rail.locator(".to-do-list-container").filter({has:page.locator(".custom-list-name").getByText("Search right list "+n,{exact:true})});
          const input=list.locator(".new-todo-input");await input.fill("Search right task "+n);await input.press("Enter");
          await list.getByText("Search right task "+n,{exact:true}).waitFor();
        }
        await rail.evaluate(el=>el.scrollLeft=el.scrollWidth);
        const destination=rail.locator(".inline-todo-item").filter({hasText:"Search right task 4"}).locator(".inline-task-details");
        const sourceId=(await today.getAttribute("id")).slice(4), child="Pending child before searching right";
        const saved=()=>page.evaluate(id=>new Promise((resolve,reject)=>{
          const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
            const db=req.result,q=db.transaction("todo_lists").objectStore("todo_lists").get(id);
            q.onsuccess=()=>{db.close();resolve(q.result.find(t=>t.text==="KeyboardFocusTask"));};q.onerror=()=>reject(q.error);
          };
        }),sourceId);
        await detailButton.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
        await modal.locator("#new-sub-task").fill(child);
        await page.evaluate(({id,child})=>{
          const put=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=function(value,key){
            if(this.name==="todo_lists"&&key===id&&Array.isArray(value)&&value.some(t=>t.subTaskList?.some(x=>x.text===child))){
              IDBObjectStore.prototype.put=put;throw new DOMException("Injected write failure","QuotaExceededError");
            }
            return put.call(this,value,key);
          };
        },{id:sourceId,child});
        await search(page,"Search right task 4");
        const conflict=modal.locator(".task-edit-conflict"),retry=conflict.locator(".task-conflict-button").first();
        await conflict.waitFor({state:"visible"});await focused(retry);
        assert.equal(await modal.locator("#task-title-field").inputValue(),"KeyboardFocusTask");
        assert.ok(await modal.getByText(child,{exact:true}).isVisible());
        assert.deepEqual((await saved()).subTaskList,[]);
        assert.ok(await destination.evaluate(el=>document.activeElement!==el));
        await retry.click();await conflict.waitFor({state:"hidden"});
        await search(page,"Search right task 4");await modal.waitFor({state:"hidden"});await focused(destination);
        assert.ok(await destination.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
        await destination.click();await modal.waitFor({state:"visible"});
        assert.equal(await modal.locator("#task-title-field").inputValue(),"Search right task 4");
        assert.equal(await modal.locator("#new-sub-task").inputValue(),"");
        assert.deepEqual((await saved()).subTaskList.map(x=>x.text),[child]);
        await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
        console.log("Covered search result is revealed after saving old drawer; failing save preserves draft and retry focus.");
      }
      assert.deepEqual(errors,[]);
      await context.close();
      console.log("Desktop "+width+"px search focuses real task button and details returns focus.");
    }
    const context=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
    const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await onboard(page);
    const mobile=page.locator(".phone-planner");
    await quickAdd(page,mobile.locator(".phone-add"),"FocusPendingTask");
    await quickAdd(page,mobile.locator(".phone-add"),"FocusCompletedTask");
    const completed=mobile.locator(".phone-task").filter({hasText:"FocusCompletedTask"});
    await completed.locator("input[type=checkbox]").click();
    await mobile.locator(".phone-completed summary").waitFor();
    await completed.waitFor({state:"detached"});
    const notice=page.locator(".task-undo-notice .task-undo-close");if(await notice.isVisible()) await notice.click();
    const pendingButton=mobile.locator(".phone-task-detail").filter({hasText:"FocusPendingTask"});
    await pendingButton.click();
    const modal=page.locator("#toDoModal");
    await modal.waitFor({state:"visible"});
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    await focused(pendingButton);
    const disclosure=mobile.locator(".phone-completed");
    if(await disclosure.getAttribute("open")!==null) await disclosure.locator("summary").click();
    await search(page,"FocusCompletedTask",true);
    await modal.waitFor({state:"visible"});
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    assert.notEqual(await disclosure.getAttribute("open"),null);
    await focused(disclosure.locator(".phone-task-detail").filter({hasText:"FocusCompletedTask"}));
    // Long list: Back retains the reading position; completing or deleting
    // a task focuses its surviving neighbour rather than the distant heading.
    await page.setViewportSize({width:320,height:560});
    await mobile.locator(".phone-add").tap();
    const capture=page.locator(".quick-add");
    for(let i=0;i<22;i++){
      await capture.locator("#quick-add-title").fill("Return position "+i);
      if(i<21){
        await capture.locator(".quick-add-continue").tap();
        await page.waitForFunction(()=>document.querySelector("#quick-add-title").value==="");
      }else await capture.locator(".quick-add-submit").tap();
    }
    await capture.waitFor({state:"hidden"});
    const row=n=>mobile.locator(".phone-task-detail").filter({has:page.getByText("Return position "+n,{exact:true})});
    const center=async target=>target.evaluate(el=>window.scrollTo(0,window.scrollY+el.getBoundingClientRect().top-180));
    const top=async target=>(await target.boundingBox()).y;
    const atReadingPosition=async(target,expected)=>{
      await focused(target);
      const actual=await top(target);
      assert.ok(Math.abs(actual-expected)<5,JSON.stringify({actual,expected}));
      const dock=await mobile.locator(".phone-bottom").boundingBox();
      assert.ok(actual>=0&&actual+(await target.boundingBox()).height<dock.y,JSON.stringify({actual,dock}));
    };
    await center(row(13));
    const originalTop=await top(row(13));
    assert.ok(await page.evaluate(()=>scrollY)>400);
    await row(13).tap();await modal.waitFor({state:"visible"});
    await modal.locator(".task-title-display").tap();
    await modal.locator(".task-title-editor").fill("Return position edited");
    await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
    const edited=mobile.locator(".phone-task-detail").filter({hasText:"Return position edited"});
    await atReadingPosition(edited,originalTop);
    // The pending task leaves the group. Do not jump to collapsed Completed.
    await edited.tap();await modal.waitFor({state:"visible"});
    await modal.locator(".task-completion label").tap();
    await page.waitForFunction(()=>document.querySelector("#todo-header").checked);
    await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
    await atReadingPosition(row(14),originalTop);
    // Deleting uses a fresh persisted list; match the surviving neighbour
    // by record identity, not the old numeric array index.
    await row(14).tap();await modal.waitFor({state:"visible"});
    await modal.locator("#btnTaskOptionMenu").tap();
    await modal.locator("#task-actions-menu").getByRole("menuitem",{name:"Delete",exact:true}).tap();
    await modal.waitFor({state:"hidden"});
    await atReadingPosition(row(15),originalTop);
    // Search result well outside the current viewport still becomes visible.
    await search(page,"Return position 0",true);await modal.waitFor({state:"visible"});
    await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
    await focused(row(0));
    const first=await row(0).boundingBox(),dock=await mobile.locator(".phone-bottom").boundingBox();
    assert.ok(first.y>=0&&first.y+first.height<=dock.y,JSON.stringify({first,dock}));
    assert.deepEqual(errors,[]);
    await context.close();
    console.log("Mobile task details restores origin and reveals completed search result for return focus; long list edit/complete/delete keeps reading position and offscreen search shows the row.");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
