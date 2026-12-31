const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),tabs=mobile.locator(".phone-dock-destinations button");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(0).click();
  await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill("Parent grocery plan");
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  await mobile.locator(".phone-task-detail").filter({hasText:"Parent grocery plan"}).click();
  const modal=page.locator("#toDoModal");
  await modal.waitFor({state:"visible"});
  const waitStoredParent=expected=>page.waitForFunction(async expected=>{
    const id=document.querySelector(".phone-tasks")?.dataset.taskListId;
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try {
      const list=await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists","readonly").objectStore("todo_lists").get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      const parent=list?.find(row=>row.text==="Parent grocery plan");
      return !!parent && (expected.note === undefined || parent.desc === expected.note) &&
        (expected.child === undefined || parent.subTaskList.some(task=>task.text===expected.child)) &&
        (expected.checked === undefined || parent.checked === expected.checked) &&
        (expected.completed === undefined || parent.subTaskList.filter(task=>task.checked).length===expected.completed) &&
        (expected.order === undefined || JSON.stringify(parent.subTaskList.map(task=>task.text))===JSON.stringify(expected.order));
    } finally {db.close();}
  },expected);
  for(const item of ["Buy fresh pears","Pick up basil"]) {
    if(await modal.locator(".task-add-subtask").isVisible()) await modal.locator(".task-add-subtask").click();
    await modal.locator("#new-sub-task").fill(item);
    await modal.locator("#new-sub-task").press("Enter");
    await modal.locator(".task-subtask-row").filter({hasText:item}).waitFor();
  }
  // On a phone, native HTML drag is unreliable. Reveal accessible, finger-sized
  // reorder controls only on demand; the ordinary row remains compact.
  const toggle=modal.locator(".task-subtask-sort-toggle");
  const rows=modal.locator(".task-subtask-row");
  assert.equal(await modal.locator(".task-subtask-sort-actions").count(),0);
  await modal.locator("#new-sub-task").fill("Prepare shopping list");
  await toggle.tap();assert.equal(await toggle.getAttribute("aria-pressed"),"true");
  await rows.filter({hasText:"Prepare shopping list"}).waitFor();
  await waitStoredParent({child:"Prepare shopping list"});
  const leavingAddControls=modal.locator(".task-add-subtask,#new-sub-task");
  if(await leavingAddControls.count()) assert.ok(await leavingAddControls.evaluateAll(els=>els.every(el=>!!el.closest("[inert]"))),
    "the exiting add editor must not accept input");
  await leavingAddControls.waitFor({state:"detached"});
  assert.equal(await leavingAddControls.count(),0,"sorting hides unrelated add controls without losing the draft");
  const handle=modal.getByRole("button",{name:"Drag Pick up basil to reorder",exact:true});
  const cdp=await context.newCDPSession(page);
  const send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
  async function previewDrag(){
    const h=await handle.boundingBox(),r=await rows.first().boundingBox();
    assert.ok(h.width>=44&&h.height>=44&&h.x>=0&&h.x+h.width<=321,JSON.stringify(h));
    const x=h.x+h.width/2,y=h.y+h.height/2,target=r.y+r.height*.2;
    await send("touchStart",[{x,y,id:1}]);await send("touchMove",[{x,y:(y+target)/2,id:1}]);await send("touchMove",[{x,y:target,id:1}]);
    await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task[data-sort-drop=before]")?.textContent.includes("Buy fresh pears"));
    assert.match(await rows.first().innerText(),/Buy fresh pears/,"preview must not reorder child rows");
  }
  const childBefore=await rows.filter({hasText:"Pick up basil"}).elementHandle();
  await previewDrag();await send("touchCancel",[]);
  assert.equal(await modal.locator("[data-sort-drop],[data-sort-dragging]").count(),0);
  assert.match(await rows.first().innerText(),/Buy fresh pears/);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: no-preference)").matches);
  const traceSort=()=>childBefore.evaluate(el=>{
    window.subtaskSortPositions=[];const start=performance.now();
    function frame(){window.subtaskSortPositions.push(el.getBoundingClientRect().top);if(performance.now()-start<480)requestAnimationFrame(frame);}
    frame();
  });
  const assertSortMotion=async()=>{await page.waitForTimeout(500);const points=await page.evaluate(()=>window.subtaskSortPositions);
    const lo=Math.min(...points),hi=Math.max(...points);
    assert.ok(hi-lo>=30&&points.filter(y=>y>lo+1&&y<hi-1).length>=3,JSON.stringify(points));};
  await previewDrag();await traceSort();await send("touchEnd",[]);
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-row")?.textContent.includes("Pick up basil"));
  const undo=modal.locator(".task-undo-notice");
  await undo.getByText("Subtask order changed",{exact:true}).waitFor();
  await assertSortMotion();
  assert.ok(await childBefore.evaluate(el=>el===document.querySelector("#toDoModal .task-subtask-row")));
  await page.evaluate(() => {
    window.__subtaskUndoTrace = [];
    for (const type of ["pointerdown","pointerup","click","focusin"]) document.addEventListener(type, event => {
      const target = event.target?.closest?.("button, [role=button], input") || event.target;
      window.__subtaskUndoTrace.push({type, className: typeof target?.className === "string" ? target.className : "", label: target?.getAttribute?.("aria-label"), text: target?.textContent?.trim().slice(0,80)});
    }, true);
  });
  await traceSort();await undo.locator(".task-undo-apply").tap();
  try {
    await undo.getByText("Undone",{exact:true}).waitFor({timeout:10000});
  } catch (error) {
    console.error("Subtask first undo trace",JSON.stringify(await page.evaluate(() => ({
      events: window.__subtaskUndoTrace, notice: document.querySelector("#toDoModal .task-undo-notice")?.textContent,
      active: document.activeElement?.className, children: [...document.querySelectorAll("#toDoModal .task-subtask-row")].map(row=>row.textContent.trim())
    }))));
    throw error;
  }
  await assertSortMotion();
  assert.match(await rows.first().innerText(),/Buy fresh pears/);
  assert.ok(await childBefore.evaluate(el=>el===document.querySelectorAll("#toDoModal .task-subtask-row")[1]));
  await page.emulateMedia({reducedMotion:"reduce"});await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
  await undo.locator(".task-undo-close").tap();
  console.log("Mobile direct subtask reorder and Undo move the same row through intermediate positions.");
  console.log("Real subtask handle preview and release, cancelled touch, exact undo and live child identity passed.");
  const up=modal.getByRole("button",{name:"Move Pick up basil up",exact:true});
  const box=await up.boundingBox();assert.ok(box.width>=44&&box.height>=44);
  const child=await rows.filter({hasText:"Pick up basil"}).elementHandle();
  await up.tap();
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-row")?.textContent.includes("Pick up basil"));
  assert.equal(await up.getAttribute("aria-disabled"),"true");
  assert.ok(await child.evaluate(el=>el===document.querySelector("#toDoModal .task-subtask-row")));
  assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await toggle.tap();assert.equal(await modal.locator(".task-subtask-sort-actions").count(),0);
  // A later parent note is unrelated to child order. Undo should retain it,
  // but an actual intervening child edit must prevent a stale reversal.
  await undo.getByText("Subtask order changed",{exact:true}).waitFor();
  const notes=modal.locator(".task-note-summary");
  await notes.tap();await modal.locator("#task-note-field").fill("Later parent note");
  await modal.locator(".task-note-actions").getByRole("button",{name:"Done",exact:true}).tap();
  await waitStoredParent({note:"Later parent note"});
  await undo.locator(".task-undo-apply").tap();
  await undo.getByText("Undone",{exact:true}).waitFor();
  assert.match(await rows.first().innerText(),/Buy fresh pears/);
  assert.match(await notes.innerText(),/Later parent note/);
  await undo.locator(".task-undo-close").tap();
  await toggle.tap();await up.tap();
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-row")?.textContent.includes("Pick up basil"));
  await toggle.tap();
  const editPears=async(oldText,newText)=>{
    await rows.filter({hasText:oldText}).locator(".task-subtask-label > span").tap();
    await modal.locator(".edit-sub-task").fill(newText);await modal.locator(".edit-sub-task").press("Enter");
    await modal.locator(".task-subtask-label").getByText(newText,{exact:true}).waitFor();
  };
  await editPears("Buy fresh pears","Buy fresh pears edited");
  await waitStoredParent({child:"Buy fresh pears edited"});
  await undo.locator(".task-undo-apply").tap();
  await undo.getByText("Could not undo because the task or list changed",{exact:true}).waitFor();
  assert.match(await rows.first().innerText(),/Pick up basil/);
  assert.match(await rows.nth(1).innerText(),/Buy fresh pears edited/);
  await undo.locator(".task-undo-close").tap();
  await editPears("Buy fresh pears edited","Buy fresh pears");
  console.log("Subtask order undo preserves later parent notes, rejects an intervening child edit without overwriting it.");
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await mobile.locator(".phone-task-detail").filter({hasText:"Parent grocery plan"}).click();
  await modal.waitFor({state:"visible"});
  assert.match(await rows.first().innerText(),/Pick up basil/);
  assert.equal(await rows.filter({hasText:"Prepare shopping list"}).count(),1);
  assert.equal(await toggle.getAttribute("aria-pressed"),"false");
  console.log("Mobile touch subtask reorder is compact, retains row identity and persists after reload.");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: no-preference)").matches);
  const preCompletionOrder=await modal.locator(".sub-task .task-subtask-label > span").allTextContents();
  const pearRow=modal.locator(".sub-task").filter({hasText:"Buy fresh pears"});
  const pearHit=pearRow.locator(".task-subtask-hit"),pearBox=await pearHit.boundingBox();
  const pearHandle=await pearRow.elementHandle();
  await pearHandle.evaluate(el=>{
    window.subtaskCompletionPositions=[];const start=performance.now();
    function frame(){window.subtaskCompletionPositions.push(el.getBoundingClientRect().top);if(performance.now()-start<540)requestAnimationFrame(frame);}
    frame();
  });
  await pearHit.tap();
  await page.waitForFunction(()=>[...document.querySelectorAll("#toDoModal .sub-task")].some(row=>row.getAnimations().some(a=>a.playState==="running")));
  const px=pearBox.x+pearBox.width/2,py=pearBox.y+pearBox.height/2;
  await send("touchStart",[{x:px,y:py,id:1}]);await send("touchEnd",[]);
  await page.waitForFunction(()=>[...document.querySelectorAll("#toDoModal .sub-task")].every(row=>row.getAnimations().every(a=>a.playState!=="running")));
  await page.waitForTimeout(350);
  const positions=await page.evaluate(()=>window.subtaskCompletionPositions);
  const lo=Math.min(...positions),hi=Math.max(...positions);
  assert.ok(hi-lo>=30&&positions.filter(y=>y>lo+1&&y<hi-1).length>=3,JSON.stringify(positions));
  assert.equal(await modal.locator(".task-subtask-row.checked").count(),1,"a rapid second tap at the old coordinate cannot complete another child");
  assert.ok(await pearHandle.evaluate(el=>el===document.querySelector("#toDoModal .sub-task:last-child")));
  assert.ok(await pearRow.locator("input[type=checkbox]").isChecked());
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
  console.log("Mobile subtask completion slides through intermediate positions and the immediate repeated tap is guarded.");
  await undo.getByText("Subtask completed",{exact:true}).waitFor();
  await modal.locator(".task-add-subtask").tap();
  await modal.locator("#new-sub-task").fill("Unsaved child draft during undo");
  await undo.locator(".task-undo-apply").tap();
  await undo.getByText("Undone",{exact:true}).waitFor();
  await waitStoredParent({completed:0,checked:false,order:preCompletionOrder});
  assert.deepEqual(await modal.locator(".sub-task .task-subtask-label > span").allTextContents(),preCompletionOrder);
  assert.equal(await pearRow.locator("input").isChecked(),false);
  assert.ok(await pearHandle.evaluate(el=>el===Array.from(document.querySelectorAll("#toDoModal .sub-task")).find(row=>row.textContent.includes("Buy fresh pears"))));
  assert.equal(await modal.locator("#new-sub-task").inputValue(),"Unsaved child draft during undo");
  await modal.locator("#new-sub-task").press("Escape");await undo.locator(".task-undo-close").tap();
  await pearHit.tap();await undo.getByText("Subtask completed",{exact:true}).waitFor();
  const completedOrder=await modal.locator(".sub-task .task-subtask-label > span").allTextContents();
  await pearHit.tap();await undo.getByText("Subtask reopened",{exact:true}).waitFor();
  await undo.locator(".task-undo-apply").tap();await undo.getByText("Undone",{exact:true}).waitFor();
  await waitStoredParent({completed:1,checked:false,order:completedOrder});
  assert.ok(await pearRow.locator("input").isChecked());
  assert.deepEqual(await modal.locator(".sub-task .task-subtask-label > span").allTextContents(),completedOrder);
  await undo.locator(".task-undo-close").tap();
  console.log("Standalone subtask completion/reopen undo preserves exact child identity, order, and pending editor draft.");
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  const search=page.locator(".global-search"),input=search.locator("input");
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  await input.fill("fresh pears");
  await search.getByRole("button",{name:"To do: 1",exact:true}).waitFor();
  const row=search.getByRole("option");assert.equal(await row.count(),1);
  assert.match(await row.innerText(),/Parent grocery plan/);
  assert.match(await row.locator(".search-subtask").innerText(),/Completed subtask: Buy fresh pears/);
  await input.fill("grocery basil");
  await row.locator(".search-subtask").getByText("Subtask: Pick up basil",{exact:true}).waitFor();
  assert.ok(await search.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await row.click();await search.waitFor({state:"hidden"});
  await modal.locator(".task-title-display").getByText("Parent grocery plan",{exact:true}).waitFor();
  assert.equal(await modal.locator(".task-subtask-row").filter({hasText:"Buy fresh pears"}).locator("input[type=checkbox]").isChecked(),true);
  const completeChild=async text=>modal.locator(".task-subtask-row").filter({hasText:text}).locator(".task-subtask-hit").tap();
  await completeChild("Pick up basil");await waitStoredParent({completed:2,checked:false});
  const preLast=await modal.locator(".sub-task .task-subtask-label > span").allTextContents();
  await completeChild("Prepare shopping list");await waitStoredParent({completed:3,checked:true});
  assert.ok(await modal.locator("#todo-header").isChecked());
  await undo.getByText("Task completed",{exact:true}).waitFor();
  await notes.tap();await modal.locator("#task-note-field").fill("Note edited after completion");
  await modal.locator(".task-note-actions").getByRole("button",{name:"Done",exact:true}).tap();
  await waitStoredParent({note:"Note edited after completion"});
  await undo.locator(".task-undo-apply").tap();await undo.getByText("Undone",{exact:true}).waitFor();
  await waitStoredParent({note:"Note edited after completion",completed:2,checked:false,order:preLast});
  assert.equal(await modal.locator("#todo-header").isChecked(),false);
  assert.equal(await modal.locator(".task-subtask-row").filter({hasText:"Prepare shopping list"}).locator("input").isChecked(),false);
  assert.deepEqual(await modal.locator(".sub-task .task-subtask-label > span").allTextContents(),preLast);
  console.log("Undo automatic parent completion restores triggering child, exact order and later unrelated note.");
  await undo.locator(".task-undo-close").tap();
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  await input.fill("fresh pears");await search.getByRole("option").locator(".search-subtask").waitFor();
  assert.equal(await search.getByRole("option").count(),1);
  assert.deepEqual(errors,[]);
  console.log("320px subtask search shows matched child and status, opens parent, and persists after reload.");
  // A fixed toolbar remains available while reading a long task. Color
  // and recurrence controls must reveal themselves, then return to the
  // exact previous reading position when closed.
  await search.getByRole("option").first().tap();await modal.waitFor({state:"visible"});
  await modal.locator(".task-add-subtask").tap();
  for(let i=0;i<20;i++){
    await modal.locator("#new-sub-task").fill("Long reading step "+i);await modal.locator("#new-sub-task").press("Enter");
    await modal.locator(".task-subtask-row").filter({hasText:"Long reading step "+i}).last().waitFor();
  }
  await modal.locator("#new-sub-task").press("Escape");
  // Capture a reading position only after the add form has actually left
  // the layout. A retiring 50px field otherwise inflates the scroll range
  // before the toolbar tap, which legitimately captures the settled view.
  await modal.locator("#new-sub-task").waitFor({state:"detached"});
  const detailBody=modal.locator(".modal-body"),toolMenu=modal.locator(".task-menu-trigger"),advanced=modal.locator(".task-extra-panel");
  for(const [width,height,motion] of [[320,800,"no-preference"],[667,375,"reduce"]]){
    await page.setViewportSize({width,height});await page.emulateMedia({reducedMotion:motion});
    await page.waitForFunction(value=>matchMedia("(prefers-reduced-motion: "+value+")").matches,motion);
    for(const name of ["Color","Recurring tasks"]){
      const before=await detailBody.evaluate(async el=>{
        el.scrollTop=el.scrollHeight;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return {scroll:el.scrollTop,offset:el.querySelector(".sub-task:last-child").getBoundingClientRect().top-el.getBoundingClientRect().top,page:scrollY};
      });
      assert.ok(before.scroll>150);
      await toolMenu.tap();await modal.getByRole("menuitem",{name,exact:true}).tap();
      await advanced.waitFor({state:"visible"});
      await page.waitForFunction(()=>{
        const body=document.querySelector("#toDoModal .modal-body"),panel=body.querySelector(".task-extra-panel"),close=panel?.querySelector(".task-extra-heading button");
        if(!close)return false;const a=body.getBoundingClientRect(),r=close.getBoundingClientRect();
        return r.top>=a.top-1&&r.bottom<=a.bottom+1&&document.activeElement===close;
      });
      assert.equal(await page.evaluate(()=>scrollY),before.page);
      await advanced.locator(".task-extra-heading button").tap();await advanced.waitFor({state:"hidden"});
      try {
        await page.waitForFunction(expected=>{
          const body=document.querySelector("#toDoModal .modal-body"),row=body.querySelector(".sub-task:last-child");
          return Math.abs(row.getBoundingClientRect().top-body.getBoundingClientRect().top-expected)<=2;
        },before.offset,{timeout:8000});
      } catch (error) {
        console.error("Advanced editor restoration trace",JSON.stringify({width,height,name,before,
          after:await detailBody.evaluate(el=>({scroll:el.scrollTop,height:el.clientHeight,scrollHeight:el.scrollHeight,offset:el.querySelector(".sub-task:last-child").getBoundingClientRect().top-el.getBoundingClientRect().top,page:scrollY}))}));
        throw error;
      }
      assert.equal(await page.evaluate(()=>scrollY),before.page);
      assert.ok(await toolMenu.evaluate(el=>document.activeElement===el));
    }
    console.log("Advanced mobile task controls visible from long scrolled editor, exact reading position and focus restored",width,height,motion);
  }
  await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
  // Desktop formerly required drag-only reordering. The same on-demand
  // mode must offer a mouse and keyboard alternative without crowding normal rows.
  const wideContext=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const wide=await wideContext.newPage();wide.on("pageerror",e=>errors.push(e.message));
  await wide.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const wideWelcome=wide.locator("#welcomeModal");
  await wideWelcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await wideWelcome.getByRole("button",{name:/Next/}).click();
  await wideWelcome.getByRole("button",{name:"Start planning"}).click();await wideWelcome.waitFor({state:"hidden"});
  const desktop=wide.locator(".desktop-planner");
  const entry=desktop.locator(".to-do-list-container").filter({has:wide.locator(".day-header[aria-current=date]")}).locator(".new-todo-input");
  await entry.fill("Desktop sorting parent");await entry.press("Enter");
  const parent=desktop.locator(".inline-todo-item").filter({hasText:"Desktop sorting parent"});
  await parent.locator(".inline-task-details").focus();await wide.keyboard.press("Enter");
  const drawer=wide.locator("#toDoModal");await drawer.waitFor({state:"visible"});
  const wRows=drawer.locator(".task-subtask-row"),wToggle=drawer.locator(".task-subtask-sort-toggle");
  for(const [i,title] of ["Same child","Same child","Move this child"].entries()){
    await drawer.locator("#new-sub-task").fill(title);await drawer.locator("#new-sub-task").press("Enter");
    await wide.waitForFunction(n=>document.querySelectorAll("#toDoModal .task-subtask-row").length===n,i+1);
  }
  // Check one duplicate and wait for the actual write. The default setting
  // may move it to the bottom, so use the resulting order rather than guessing.
  await wRows.first().locator("input").check();
  await wide.waitForFunction(async()=>{
    const id=document.querySelector(".day-header[aria-current=date]").closest(".to-do-list-container").id.replace(/^list/,"");
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{
      const rows=await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      return rows?.find(r=>r.text==="Desktop sorting parent")?.subTaskList?.filter(r=>r.checked).length===1;
    }finally{db.close();}
  });
  // Put the uniquely named child last if completion sorting moved a duplicate
  // behind it; use the new pointer control to bring it to the end.
  await wToggle.click();
  const uniqueDown=drawer.getByRole("button",{name:"Move Move this child down",exact:true});
  if(await uniqueDown.getAttribute("aria-disabled")==="false"){
    await uniqueDown.click();
    await wide.waitForFunction(()=>[...document.querySelectorAll("#toDoModal .task-subtask-row")].at(-1).textContent.includes("Move this child"));
  }
  await wToggle.click();
  const duplicateStates=[await wRows.nth(0).locator("input").isChecked(),await wRows.nth(1).locator("input").isChecked()];
  assert.notEqual(duplicateStates[0],duplicateStates[1]);
  assert.equal(await drawer.locator(".task-subtask-sort-actions").count(),0);
  assert.equal(await drawer.getByRole("button",{name:"Edit subtask",exact:true}).count(),3);
  await wToggle.focus();await wide.keyboard.press("Enter");
  assert.equal(await wToggle.getAttribute("aria-pressed"),"true");
  assert.equal(await drawer.getByRole("button",{name:"Edit subtask",exact:true}).count(),0);
  assert.equal(await drawer.locator(".task-subtask-check:disabled").count(),3);
  const wUp=drawer.getByRole("button",{name:"Move Move this child up",exact:true});
  const original=await wRows.filter({hasText:"Move this child"}).elementHandle();
  await wUp.focus();await wide.keyboard.press("Enter");
  await wide.waitForFunction(()=>document.querySelectorAll("#toDoModal .task-subtask-row")[1].textContent.includes("Move this child"));
  await wide.waitForFunction(el=>document.activeElement===el,await wUp.elementHandle());
  await wide.keyboard.press("Enter");
  await wide.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-row").textContent.includes("Move this child"));
  await wide.waitForFunction(el=>document.activeElement===el,await wUp.elementHandle());
  assert.equal(await wUp.getAttribute("aria-disabled"),"true");
  assert.ok(await original.evaluate(el=>el===document.querySelector("#toDoModal .task-subtask-row")));
  await wide.keyboard.press("Enter"); // upper boundary is a no-op
  assert.equal(await wRows.first().locator("input").isChecked(),false);
  assert.equal(await wRows.nth(1).locator("input").isChecked(),duplicateStates[0]);
  assert.equal(await wRows.nth(2).locator("input").isChecked(),duplicateStates[1]);
  const wDown=drawer.getByRole("button",{name:"Move Move this child down",exact:true});
  await wDown.click();
  await wide.waitForFunction(()=>document.querySelectorAll("#toDoModal .task-subtask-row")[1].textContent.includes("Move this child"));
  await wDown.focus();await wide.keyboard.press("Escape");
  assert.equal(await wToggle.getAttribute("aria-pressed"),"false");
  await wide.waitForFunction(el=>document.activeElement===el,await wToggle.elementHandle());
  assert.equal(await drawer.locator(".task-subtask-sort-actions").count(),0);
  assert.equal(await drawer.getByRole("button",{name:"Edit subtask",exact:true}).count(),3);
  assert.equal(await drawer.locator(".task-subtask-check:disabled").count(),0);
  assert.ok(await drawer.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await drawer.locator(".task-details-close").click();await drawer.waitFor({state:"hidden"});
  await wide.reload();await parent.locator(".inline-task-details").focus();await wide.keyboard.press("Enter");
  await drawer.waitFor({state:"visible"});
  assert.match(await wRows.nth(1).innerText(),/Move this child/);
  assert.equal(await wRows.first().locator("input").isChecked(),duplicateStates[0]);
  assert.equal(await wRows.nth(2).locator("input").isChecked(),duplicateStates[1]);
  assert.equal(await wToggle.getAttribute("aria-pressed"),"false");
  // Ordinary editing still works outside the sorting mode.
  await wRows.nth(1).getByRole("button",{name:"Edit subtask",exact:true}).click();
  const edit=drawer.locator(".edit-sub-task");
  await edit.fill("Renamed after sorting");await edit.press("Enter");
  await wRows.filter({hasText:"Renamed after sorting"}).waitFor();
  // The always-present desktop add field becomes a disclosure on a phone.
  // Rotation must keep a live, unsaved draft visible and focused without
  // accidentally adding it as a new child.
  const pendingChild=drawer.locator("#new-sub-task"),addChild=drawer.locator(".task-add-subtask");
  await pendingChild.fill("Unsubmitted desktop child");
  await wide.setViewportSize({width:390,height:840});
  await drawer.locator(":scope.narrow-task.show").waitFor();
  await pendingChild.waitFor({state:"visible"});
  await wide.waitForFunction(el=>document.activeElement===el,await pendingChild.elementHandle());
  assert.equal(await pendingChild.inputValue(),"Unsubmitted desktop child");
  assert.equal(await wRows.count(),3);
  await pendingChild.press("Escape");await addChild.waitFor({state:"visible"});
  assert.equal(await wRows.count(),3);
  await addChild.click();await pendingChild.fill("Unsubmitted phone child");
  await wide.setViewportSize({width:1440,height:900});
  await wide.waitForFunction(()=>!document.querySelector("#toDoModal").classList.contains("narrow-task"));
  assert.equal(await pendingChild.inputValue(),"Unsubmitted phone child");
  await wide.setViewportSize({width:390,height:840});await drawer.locator(":scope.narrow-task.show").waitFor();
  await pendingChild.waitFor({state:"visible"});
  assert.equal(await pendingChild.inputValue(),"Unsubmitted phone child");assert.equal(await wRows.count(),3);
  await pendingChild.press("Escape");await addChild.waitFor({state:"visible"});
  assert.equal(await wRows.count(),3);
  console.log("New child draft visibility, focus and explicit-submit behavior survive responsive layout changes.");
  await wideContext.close();
  assert.deepEqual(errors,[]);
  console.log("Desktop click and keyboard subtask reorder, duplicate child identity, boundary focus, Escape and normal editing passed.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
