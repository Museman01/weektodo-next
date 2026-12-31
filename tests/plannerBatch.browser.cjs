const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
    const page=await context.newPage(), errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");
    await welcome.getByRole("button",{name:/Next/}).waitFor();
    await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
    await page.locator('#app-container[data-background-family="m3e"]').waitFor();
    for(let i=0;i<2;i++) await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();
    await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"), form=page.locator(".quick-add");
    for(const title of ["BatchFirst","BatchSecond","BatchCompleted"]) {
      await mobile.locator(".phone-add").click();
      await form.locator("#quick-add-title").fill(title);
      await form.locator(".quick-add-submit").click();
      await form.waitFor({state:"hidden"});
      await mobile.getByText(title,{exact:true}).waitFor();
    }
    await page.locator(".quick-capture-feedback.has-feedback").waitFor();
    await mobile.getByRole("checkbox",{name:"Toggle completion for BatchCompleted"}).click();
    await page.locator(".quick-capture-feedback.has-feedback").waitFor({state:"detached"});
    await mobile.locator(".phone-completed summary").click();
    await mobile.locator(".phone-completed").getByText("BatchCompleted",{exact:true}).waitFor({state:"visible"});
    const dismiss=page.locator(".task-undo-notice .task-undo-close");
    if(await dismiss.isVisible()) await dismiss.click();
    const start=mobile.getByRole("button",{name:"Select tasks",exact:true});
    const batch=mobile.locator(".batch-form");
    const firstRow=mobile.locator(".phone-task-detail").filter({hasText:"BatchFirst"});
    // A second finger outside the task, movement, release outside the task,
    // capture loss and window blur all cancel a pending hold.
    const press=()=>firstRow.dispatchEvent("pointerdown",{pointerType:"touch",pointerId:101,isPrimary:true,clientX:50,clientY:50});
    for(const [type,init] of [
      ["pointerdown",{pointerType:"touch",pointerId:102,isPrimary:false}],
      ["pointermove",{pointerType:"touch",pointerId:101,clientX:75,clientY:50}],
      ["pointerup",{pointerType:"touch",pointerId:101}],
      ["pointercancel",{pointerType:"touch",pointerId:101}],
      ["lostpointercapture",{pointerType:"touch",pointerId:101}],
      ["blur",null],
    ]) {
      await press();
      if(init) await mobile.dispatchEvent(type,init);
      else await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
      await page.waitForTimeout(550);
      assert.equal(await batch.isVisible(),false,type+" should cancel the hold");
    }
    // Real mobile touch input: a long hold selects once and its release
    // cannot undo selection or open the task drawer.
    const cdp=await context.newCDPSession(page);
    await firstRow.scrollIntoViewIfNeeded();
    const box=await firstRow.boundingBox();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    await batch.waitFor({state:"visible"});
    assert.equal(await batch.getByRole("status").textContent(),"1 selected");
    assert.equal(await page.evaluate(()=>document.activeElement?.closest(".batch-form")!==null),false);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    assert.equal(await batch.getByRole("status").textContent(),"1 selected");
    assert.equal(await mobile.getByRole("checkbox",{name:"Select BatchFirst"}).isChecked(),true);
    assert.equal(await mobile.getByRole("checkbox",{name:"Select BatchSecond"}).isChecked(),false);
    await mobile.locator(".phone-task-detail").filter({hasText:"BatchSecond"}).tap();
    assert.equal(await batch.getByRole("status").textContent(),"2 selected");
    await batch.getByRole("button",{name:"Cancel"}).click();
    await start.click();
    const all=batch.getByRole("button",{name:"Select all unfinished"});
    const clear=batch.getByRole("button",{name:"Clear",exact:true});
    const count=batch.locator(".batch-selection-tools").getByRole("status");
    await all.click();
    assert.equal(await count.textContent(),"2 selected");
    assert.equal(await mobile.getByRole("checkbox",{name:"Select BatchFirst"}).isChecked(),true);
    assert.equal(await mobile.getByRole("checkbox",{name:"Select BatchSecond"}).isChecked(),true);
    await clear.click();
    assert.equal(await count.textContent(),"0 selected");
    await all.click();
    await mobile.getByRole("checkbox",{name:"Select BatchSecond"}).uncheck();
    assert.equal(await count.textContent(),"1 selected");
    await batch.getByRole("button",{name:"Cancel"}).click();
    await page.waitForFunction(()=>document.activeElement?.classList.contains("batch-start"));
    await start.click();
    await all.click();
    assert.equal(await count.textContent(),"2 selected");
    const dateTrigger=batch.locator(".date-field-trigger");
    const originalDate=await dateTrigger.getAttribute("data-selected-value");
    await dateTrigger.click();const dateDialog=batch.locator(".app-date-dialog");await dateDialog.waitFor({state:"visible"});
    const dateInput=dateDialog.locator(".date-field-entry input");
    await dateInput.focus();
    await page.evaluate(()=>{
      const vv=window.visualViewport;
      for(const [key,value] of Object.entries({height:252,offsetTop:38,scale:1}))Object.defineProperty(vv,key,{configurable:true,value});
      vv.dispatchEvent(new Event("resize"));
    });
    await page.waitForFunction(()=>{
      const dialog=document.querySelector(".app-date-dialog[open]"),field=document.activeElement;
      const a=dialog.getBoundingClientRect(),b=field.getBoundingClientRect();
      return a.top>=37&&a.bottom<=291&&dialog.contains(field)&&b.top>=a.top-1&&b.bottom<=a.bottom+1;
    });
    await page.evaluate(()=>{const vv=window.visualViewport;for(const k of ["height","offsetTop","scale"])delete vv[k];vv.dispatchEvent(new Event("resize"));});
    // IME confirmation must never accept a date or close the editor.
    await dateInput.fill("2030-05-12");await dateInput.focus();
    await dateInput.dispatchEvent("compositionstart",{data:""});
    await page.keyboard.press("Enter");await page.keyboard.press("Escape");
    await dateDialog.dispatchEvent("cancel",{cancelable:true});
    assert.ok(await dateDialog.isVisible());assert.equal(await dateInput.inputValue(),"2030-05-12");
    assert.equal(await dateTrigger.getAttribute("data-selected-value"),originalDate);
    await dateInput.dispatchEvent("compositionend",{data:""});
    for(const key of ["Enter","Escape"]){
      assert.equal(await dateInput.evaluate((el,key)=>el.dispatchEvent(new KeyboardEvent("keydown",{key,keyCode:229,bubbles:true,cancelable:true})),key),false);
      assert.ok(await dateDialog.isVisible());
    }
    await page.keyboard.press("Escape");await dateDialog.waitFor({state:"hidden"});
    assert.equal(await dateTrigger.getAttribute("data-selected-value"),originalDate);
    assert.equal(await count.textContent(),"2 selected");
    await dateTrigger.click();await dateDialog.waitFor({state:"visible"});
    const cells=await dateDialog.locator(".planner-date-weekdays span").count();assert.equal(cells,7);
    // A source-day choice is not a move; explain why save is unavailable
    // without clearing the selection or moving any task.
    await dateDialog.getByRole("button",{name:"Today",exact:true}).click();
    await dateDialog.waitFor({state:"hidden"});
    const sameDateError=batch.locator(".batch-date-error");
    await sameDateError.waitFor();
    assert.equal(await sameDateError.textContent(),"Choose a date different from the current task date.");
    assert.equal(await dateTrigger.getAttribute("aria-invalid"),"true");
    assert.equal(await dateTrigger.getAttribute("aria-describedby"),await sameDateError.getAttribute("id"));
    assert.equal(await batch.getByRole("button",{name:"Reschedule"}).isDisabled(),true);
    assert.equal(await count.textContent(),"2 selected");
    assert.ok(await mobile.getByText("BatchFirst",{exact:true}).isVisible());
    await dateTrigger.click();await dateDialog.waitFor({state:"visible"});
    await dateDialog.locator(".date-field-entry input").fill(originalDate);
    await dateDialog.getByRole("button",{name:"Done",exact:true}).click();await dateDialog.waitFor({state:"hidden"});
    assert.equal(await dateTrigger.getAttribute("data-selected-value"),originalDate);
    assert.equal(await dateTrigger.getAttribute("aria-invalid"),null);
    assert.equal(await dateTrigger.getAttribute("aria-describedby"),null);
    assert.equal(await sameDateError.count(),0);
    assert.ok(await batch.getByRole("button",{name:"Reschedule"}).isEnabled());
    assert.equal(await count.textContent(),"2 selected");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const retainedCompleted=await mobile.locator(".phone-completed").getByText("BatchCompleted",{exact:true}).elementHandle();
    // Simulate another tab inserting a task ahead of the selected rows.
    await page.evaluate(()=>new Promise((resolve,reject)=>{
      const now=new Date(),id=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("");
      const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),get=store.get(id);
        tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
        get.onsuccess=()=>{const rows=get.result;rows.unshift({...rows[0],text:"Unseen batch source",checked:false,subTaskList:[]});store.put(rows,id)};
      };
    }));
    await batch.getByRole("button",{name:"Reschedule"}).click();
    const undo=page.locator(".task-undo-notice .task-undo-apply");
    await undo.waitFor({state:"visible"});
    await mobile.getByText("BatchFirst",{exact:true}).waitFor({state:"detached"});
    await mobile.getByText("BatchSecond",{exact:true}).waitFor({state:"detached"});
    // The explicitly excluded completed item remains on the source date.
    await mobile.locator(".phone-completed").getByText("BatchCompleted",{exact:true}).waitFor({state:"attached"});
    await mobile.getByText("Unseen batch source",{exact:true}).waitFor();
    assert.ok(await retainedCompleted.evaluate(el=>el.isConnected));
    const retainedUnseen=await mobile.getByText("Unseen batch source",{exact:true}).elementHandle();
    await undo.click();
    await mobile.getByText("Unseen batch source",{exact:true}).waitFor();
    await mobile.getByText("BatchFirst",{exact:true}).waitFor();
    await mobile.getByText("BatchSecond",{exact:true}).waitFor();
    assert.ok(await retainedCompleted.evaluate(el=>el.isConnected));
    assert.ok(await retainedUnseen.evaluate(el=>el.isConnected));
    // A deliberate horizontal swipe reveals actions but does not delete or
    // move a task; reverse swipe, the explicit menu, and Escape close it.
    const swipeRow=mobile.locator(".phone-task").filter({hasText:"BatchFirst"});
    const detail=swipeRow.locator(".phone-task-detail"),more=swipeRow.locator(".phone-row-action-toggle"),actions=swipeRow.locator(".phone-row-actions");
    async function swipe(dx,dy,multitouch=false,normalMotion=false) {
      await detail.scrollIntoViewIfNeeded();
      const rect=await detail.boundingBox(),x=rect.x+rect.width*.6,y=rect.y+rect.height/2;
      const step=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
      await step("touchStart",[{x,y,id:1}]);
      await step("touchMove",[{x:x+dx/2,y:y+dy/2,id:1}]);
      if(!multitouch&&Math.abs(dx)>=45&&Math.abs(dx)>=Math.abs(dy)*1.5){
        await page.waitForFunction(el=>el.hasAttribute("data-phone-swipe-preview"),await swipeRow.elementHandle());
        assert.equal(await actions.isVisible(),dx>0,"shortcut must not open or close before release");
        const offset=await swipeRow.evaluate(el=>parseFloat(el.style.getPropertyValue("--phone-task-swipe-offset")));
        assert.ok(normalMotion?Math.abs(offset)>0:offset===0,JSON.stringify({normalMotion,offset}));
      }
      if(multitouch)await step("touchStart",[{x:x+dx/2,y:y+dy/2,id:1},{x:x+20,y:y+80,id:2}]);
      await step("touchMove",multitouch?[{x:x+dx,y:y+dy,id:1},{x:x+20,y:y+80,id:2}]:[{x:x+dx,y:y+dy,id:1}]);
      await step("touchEnd",[]);
      await page.waitForFunction(el=>!el.hasAttribute("data-phone-swipe-preview"),await swipeRow.elementHandle());
    }
    await swipe(-65,1,true);assert.equal(await actions.isVisible(),false,"pinch must not reveal actions");
    await swipe(2,60);assert.equal(await actions.isVisible(),false,"vertical scroll must not reveal actions");
    await swipe(-65,1);await actions.waitFor({state:"visible"});
    assert.equal(await more.getAttribute("aria-expanded"),"true");
    assert.equal(await mobile.getByText("BatchFirst",{exact:true}).count(),1);
    assert.equal(await page.locator("#toDoModal.show").count(),0);
    assert.equal(await batch.isVisible(),false);
    const hitTargets=await actions.locator("button").evaluateAll(els=>els.every(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth}));
    assert.ok(hitTargets);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await swipe(65,1);await actions.waitFor({state:"hidden"});
    // Normal-motion mode follows the finger by a bounded displacement;
    // reduced-motion mode changes only the action's visual emphasis.
    const reducedRow=await swipeRow.elementHandle();
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(el=>!el.isConnected,reducedRow);
    await swipe(-65,1,false,true);await actions.waitFor({state:"visible"});
    await page.waitForFunction(el=>!el.classList.contains("phone-actions-enter-active"),await actions.elementHandle());
    async function traceMenuHeight() {
      return swipeRow.evaluate(async el=>{
        const start=performance.now(),heights=[el.getBoundingClientRect().height];el.querySelector(".phone-row-action-toggle").click();
        do{await new Promise(r=>requestAnimationFrame(r));heights.push(el.getBoundingClientRect().height)}while(performance.now()-start<400);
        const lo=Math.min(...heights),hi=Math.max(...heights);
        return {start:heights[0],end:heights.at(-1),middle:heights.filter(h=>h>lo+1&&h<hi-1).length};
      });
    }
    const collapsed=await traceMenuHeight();await actions.waitFor({state:"hidden"});
    assert.ok(collapsed.start-collapsed.end>=44&&collapsed.middle>=3,JSON.stringify(collapsed));
    const expanded=await traceMenuHeight();await actions.waitFor({state:"visible"});
    assert.ok(expanded.end-expanded.start>=44&&expanded.middle>=3,JSON.stringify(expanded));
    console.log("Mobile action row continuous collapse/expand "+JSON.stringify({collapsed,expanded}));
    await swipe(65,1,false,true);await actions.waitFor({state:"hidden"});
    const animatedRow=await swipeRow.elementHandle();
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(el=>!el.isConnected,animatedRow);
    console.log("Mobile task swipe previews direction while dragging, settles and opens on release; reduced motion stays stationary.");
    await more.focus();await page.keyboard.press("Enter");await actions.waitFor({state:"visible"});
    await actions.locator(".phone-row-action-danger").focus();await page.keyboard.press("Escape");await actions.waitFor({state:"hidden"});
    await page.waitForFunction(el=>document.activeElement===el,await more.elementHandle());
    // Failed delete remains visible and retry is explicit. A rapid repeat
    // activation is guarded, the database transaction supports Undo.
    await more.click();await actions.waitFor({state:"visible"});
    await page.evaluate(()=>{
      const original=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){
        if(this.name==="todo_lists"&&Array.isArray(value)&&!value.some(x=>x.text==="BatchFirst")){
          IDBObjectStore.prototype.put=original;
          throw new DOMException("Injected delete failure","QuotaExceededError");
        }
        return original.call(this,value,key);
      };
    });
    const remove=actions.locator(".phone-row-action-danger");
    await remove.click();await actions.getByRole("alert").waitFor();
    assert.equal(await mobile.getByText("BatchFirst",{exact:true}).count(),1);
    await remove.evaluate(el=>{el.click();el.click()});
    await swipeRow.waitFor({state:"detached"});await undo.waitFor({state:"visible"});await undo.click();
    await swipeRow.waitFor({state:"visible"});
    assert.equal(await mobile.getByText("BatchFirst",{exact:true}).count(),1);
    // Quick rescheduling uses the same atomic move/Undo as the task editor.
    await more.click();await actions.waitFor({state:"visible"});
    assert.equal(await actions.getByRole("button",{name:"Move to today",exact:true}).count(),0);
    await actions.getByRole("button",{name:"Move to tomorrow",exact:true}).click();
    await swipeRow.waitFor({state:"detached"});await undo.waitFor({state:"visible"});await undo.click();
    await swipeRow.waitFor({state:"visible"});
    assert.equal(await mobile.getByText("BatchFirst",{exact:true}).count(),1);
    // View jumps to the exact moved task without opening an inspector;
    // Undo remains available on the destination page.
    await more.tap();await actions.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();
    await swipeRow.waitFor({state:"detached"});await undo.waitFor({state:"visible"});
    const notice=page.locator(".task-undo-notice");
    await notice.getByText("Moved to tomorrow",{exact:true}).waitFor();
    const viewMoved=notice.getByRole("button",{name:"View moved task",exact:true});
    const noticeFit=await notice.evaluate(el=>({
      fits:el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth,
      targets:[...el.querySelectorAll("button")].every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44),
    }));assert.ok(noticeFit.fits&&noticeFit.targets,JSON.stringify(noticeFit));
    await viewMoved.tap();await swipeRow.waitFor({state:"visible"});
    assert.equal(await mobile.getAttribute("data-phone-view"),"week");
    await page.waitForFunction(el=>document.activeElement===el,await detail.elementHandle());
    assert.equal(await page.locator("#toDoModal.show").count(),0);
    assert.equal(await undo.isVisible(),true);await undo.tap();await swipeRow.waitFor({state:"detached"});
    const tabs=mobile.locator(".phone-dock-destinations button");
    if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").tap();
    await tabs.nth(0).tap();await swipeRow.waitFor({state:"visible"});
    await more.tap();await actions.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();
    await swipeRow.waitFor({state:"detached"});await viewMoved.waitFor();await viewMoved.tap();await swipeRow.waitFor({state:"visible"});
    await notice.locator(".task-undo-close").tap();
    await more.tap();await actions.waitFor({state:"visible"});
    assert.equal(await actions.getByRole("button",{name:"Move to tomorrow",exact:true}).count(),0);
    assert.equal(await actions.getByRole("button",{name:"Move to today",exact:true}).innerText(),"Today");
    await actions.getByRole("button",{name:"Move to today",exact:true}).tap();
    await swipeRow.waitFor({state:"detached"});await notice.getByText("Moved to today",{exact:true}).waitFor();
    await viewMoved.tap();await swipeRow.waitFor({state:"visible"});
    assert.equal(await mobile.getAttribute("data-phone-view"),"today");
    await page.waitForFunction(el=>document.activeElement===el,await detail.elementHandle());
    assert.equal(await undo.isVisible(),true);
    await notice.locator(".task-undo-close").tap();
    assert.equal(await mobile.getByText("BatchFirst",{exact:true}).count(),1);
    console.log("Mobile quick move feedback names today/tomorrow, View locates exact row and preserves Undo at 320px.");
    await page.reload();await mobile.getByText("BatchFirst",{exact:true}).waitFor();
    assert.equal(await mobile.getByText("BatchFirst",{exact:true}).count(),1);
    console.log("320px mobile task swipe reveals explicit actions, vertical/multitouch cancel, keyboard menu/Escape, delete failure/retry, move and Undo verified.");
    // Reproduce batch-selection friction near the bottom of a long phone
    // list: the selection controls must never require a trip to the top.
    await page.setViewportSize({width:320,height:560});
    await mobile.locator(".phone-add").tap();
    for(let i=0;i<22;i++){
      await form.locator("#quick-add-title").fill("Long batch "+i);
      if(i<21){
        await form.locator(".quick-add-continue").tap();
        await page.waitForFunction(()=>document.querySelector("#quick-add-title").value==="");
      }else await form.locator(".quick-add-submit").tap();
    }
    await form.waitFor({state:"hidden"});
    const longRow=n=>mobile.locator(".phone-task-detail").filter({has:page.getByText("Long batch "+n,{exact:true})});
    const hold=async target=>{
      await target.evaluate(el=>window.scrollTo(0,window.scrollY+el.getBoundingClientRect().top-280));
      await page.waitForFunction(()=>window.scrollY>400);
      // The gesture intentionally cancels on any scroll event. Let the
      // programmatic positioning, Vue render and dock update settle first,
      // then check the actual hit target before delivering a stationary hold.
      await target.evaluate(el=>new Promise(resolve=>{
        let timer;
        const settled=()=>{clearTimeout(timer);timer=setTimeout(()=>{
          window.removeEventListener("scroll",settled,true);resolve();
        },100)};
        window.addEventListener("scroll",settled,true);settled();
      }));
      const rect=await target.boundingBox();
      assert.ok(await target.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),JSON.stringify(rect));
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
      await batch.waitFor({state:"visible"});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    };
    const toolbar=mobile.locator(".batch-controls-active");
    const checkToolbar=async()=>{
      const bounds=await toolbar.boundingBox();
      assert.ok(bounds.y>=0&&bounds.y<=10&&bounds.y+bounds.height<230,JSON.stringify(bounds));
      const controls=await toolbar.locator("button:not(.date-field-close):not(.date-field-done)").evaluateAll(els=>els.filter(el=>el.getClientRects().length).map(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height,left:r.left,right:r.right}}));
      assert.ok(controls.every(r=>r.h>=44&&r.left>=0&&r.right<=320),JSON.stringify(controls));
      assert.equal(await count.textContent(),"1 selected");
    };
    await hold(longRow(15));await checkToolbar();
    // The two-digit count used to push Clear onto its own 44px row.
    // Exercise the actual select-all state and restore the initial selection.
    await all.tap();
    assert.match(await count.textContent(), /^\d{2} selected$/);
    const selectionLayout=await batch.locator(".batch-selection-tools").evaluate(el=>{
      const bounds=el.getBoundingClientRect();
      const controls=[...el.querySelectorAll("button")].map(button=>{
        const r=button.getBoundingClientRect();
        return {top:r.top,left:r.left,right:r.right,w:r.width,h:r.height,inside:r.left>=bounds.left-1&&r.right<=bounds.right+1};
      });
      return {family:document.querySelector("#app-container").dataset.backgroundFamily,height:bounds.height,controls};
    });
    assert.equal(selectionLayout.family,"m3e");
    assert.ok(selectionLayout.height<=48,JSON.stringify(selectionLayout));
    assert.ok(selectionLayout.controls.every(r=>r.h>=44&&r.w>=44&&r.inside),JSON.stringify(selectionLayout));
    assert.ok(Math.abs(selectionLayout.controls[0].top-selectionLayout.controls[1].top)<1,JSON.stringify(selectionLayout));
    await clear.tap();
    await longRow(15).tap();
    assert.equal(await count.textContent(),"1 selected");
    // At extreme landscape height the dock used to cover the focused row.
    // Select the invalid source date to exercise the taller toolbar, then
    // use keyboard focus while preserving the selected task and scroll area.
    await page.setViewportSize({width:667,height:300});
    await batch.locator(".date-field-trigger").click();
    await batch.locator(".app-date-dialog").getByRole("button",{name:"Today",exact:true}).click();
    await batch.locator(".batch-date-error").waitFor();
    await batch.locator(".app-date-dialog").waitFor({state:"hidden"});
    await page.keyboard.press("Tab");
    const keyboardRow=longRow(16);
    await keyboardRow.evaluate(el=>{
      window.scrollBy({top:el.getBoundingClientRect().top-(innerHeight-50),behavior:"instant"});
      el.focus({preventScroll:true});
    });
    const focusClear=()=>page.waitForFunction(()=>{
      const active=document.activeElement,toolbar=document.querySelector(".batch-controls-active"),dock=document.querySelector(".phone-bottom");
      if(!active?.closest(".phone-task")||!toolbar||!dock)return false;
      const r=active.getBoundingClientRect();
      return r.top>=toolbar.getBoundingClientRect().bottom-1&&r.bottom<=dock.getBoundingClientRect().top+1;
    });
    await focusClear();
    await page.keyboard.press("Tab");await focusClear();
    await page.keyboard.press("Shift+Tab");await focusClear();
    assert.equal(await count.textContent(),"1 selected");
    await batch.getByRole("button",{name:"Next Monday"}).tap();
    await page.setViewportSize({width:320,height:560});
    await checkToolbar();
    await page.evaluate(()=>scrollBy(0,100));
    await checkToolbar();
    await longRow(17).evaluate(el=>el.focus({preventScroll:true}));
    await page.keyboard.press("Escape");
    await batch.waitFor({state:"hidden"});
    assert.ok(await page.evaluate(()=>scrollY)>400,"selection cancellation must preserve the reading area");
    assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains("phone-task-detail")));
    await hold(longRow(14));await checkToolbar();
    await batch.getByRole("button",{name:"Next Monday"}).tap();
    await batch.getByRole("button",{name:"Reschedule"}).tap();
    await longRow(14).waitFor({state:"detached"});await undo.waitFor({state:"visible"});
    assert.ok(await page.evaluate(()=>scrollY)>400,"batch move must not jump to the top");
    await undo.tap();await longRow(14).waitFor({state:"visible"});
    await page.reload();await longRow(14).waitFor({state:"visible"});assert.equal(await longRow(14).count(),1);
    console.log("Long 320x560 phone list: sticky batch controls stay reachable after hold/scroll, Escape and reschedule keep reading area, Undo persists.");
    assert.deepEqual(errors,[]);
    console.log("320px batch selection, partial deselection, cancel focus, reschedule excluding completed and undo passed.");
    await context.close();

    // Fresh profiles emulate a year boundary and exercise auto-sort using real
    // UI actions, including subsequent quick captures in both affected days.
    for(const style of ["lagoon"])for(const motion of ["reduce","no-preference"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:motion}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),section=mobile.locator(".phone-tasks"),batch=mobile.locator(".batch-form");
    const notice=page.locator(".task-undo-notice:visible"),apply=notice.locator(".task-undo-apply");
    const read=async id=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>fail(r.error)});return rows.filter(t=>t.text.startsWith("Batch audit")).map(t=>({text:t.text,time:t.time??null,checked:t.checked,listId:t.listId}))}finally{db.close()}},id);
    const titles=async id=>(await read(id)).map(t=>t.text);
    const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
    const choose=async date=>{await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).tap();await mobile.locator(`.phone-week-grid button[data-week-day="${date}"]`).tap();await page.waitForFunction(date=>document.querySelector(".phone-tasks")?.dataset.taskListId===date,date)};
    const visible=()=>section.locator(":scope > .phone-task-list .task-title-ink").allTextContents();
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();await settings.locator("#setting-autoReorderTasks").check();await settings.locator("#setting-moveOldTasks").uncheck();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    stage="capture timed and untimed rows";
    await add("Batch audit Alpha 08:00");await add("Batch audit Beta 12:00");await add("Batch audit Gamma tomorrow 16:00");await add("Batch audit Delta tomorrow");
    await mobile.getByText("Batch audit Alpha",{exact:true}).waitFor();check("initial source order",await titles("20261231"),["Batch audit Alpha","Batch audit Beta"]);check("initial target order",await titles("20270101"),["Batch audit Gamma","Batch audit Delta"]);
    stage="batch move to next day";
    await mobile.getByRole("button",{name:"Select tasks",exact:true}).tap();await batch.getByRole("button",{name:"Select all unfinished"}).tap();check("selected two",await batch.locator(".batch-selection-tools").getByRole("status").innerText(),"2 selected");await batch.getByRole("button",{name:"Reschedule"}).tap();await apply.waitFor();check("source empty",await titles("20261231"),[]);
    const expected=["Batch audit Alpha","Batch audit Beta","Batch audit Gamma","Batch audit Delta"];
    check("destination saved in time order",await titles("20270101"),expected);
    await choose("20270101");await mobile.getByText("Batch audit Delta",{exact:true}).waitFor();check("visible target in time order",await visible(),expected);
    stage="capture new rows while batch undo is available";
    await add("Batch audit Epsilon 10:00");await add("Batch audit Zeta 11:00 today");await mobile.getByText("Batch audit Epsilon",{exact:true}).waitFor();check("target still sorted after capture",await titles("20270101"),["Batch audit Alpha","Batch audit Epsilon","Batch audit Beta","Batch audit Gamma","Batch audit Delta"]);check("new source only",await titles("20261231"),["Batch audit Zeta"]);
    stage="undo batch across views";
    await apply.tap();await notice.getByText("Undone",{exact:true}).waitFor();
    const expectedSource=["Batch audit Alpha","Batch audit Zeta","Batch audit Beta"],expectedTarget=["Batch audit Epsilon","Batch audit Gamma","Batch audit Delta"];
    check("undo source sorted and preserves new task",await titles("20261231"),expectedSource);
    check("undo dest retains new and existing rows",await titles("20270101"),expectedTarget);
    await mobile.getByText("Batch audit Alpha",{exact:true}).waitFor({state:"detached"});await mobile.getByText("Batch audit Beta",{exact:true}).waitFor({state:"detached"});check("visible target after undo",await visible(),expectedTarget);
    await mobile.locator(".phone-dock-destinations button").filter({hasText:"Today"}).tap();await mobile.getByText("Batch audit Zeta",{exact:true}).waitFor();check("visible source after undo",await visible(),expectedSource);
    await page.reload();await mobile.getByText("Batch audit Zeta",{exact:true}).waitFor();check("source after reload",await titles("20261231"),expectedSource);check("destination after reload",await titles("20270101"),expectedTarget);
    check("source exact data",await read("20261231"),[{text:"Batch audit Alpha",time:"08:00",checked:false,listId:"20261231"},{text:"Batch audit Zeta",time:"11:00",checked:false,listId:"20261231"},{text:"Batch audit Beta",time:"12:00",checked:false,listId:"20261231"}]);
    check("target exact data",await read("20270101"),[{text:"Batch audit Epsilon",time:"10:00",checked:false,listId:"20270101"},{text:"Batch audit Gamma",time:"16:00",checked:false,listId:"20270101"},{text:"Batch audit Delta",time:null,checked:false,listId:"20270101"}]);check("no page errors",errors,[]);
    console.log("Automatic sorting survives batch reschedule, later captures to both dates, Undo and reload",motion);
    }catch(e){console.error("Batch sort regression",style,motion,stage);throw e;}finally{await ctx.close()}
    }

    // A batch Undo can be used from a task opened after the move. Preserve
    // the moved owner's pending child atomically; leave an unrelated editor alone.
    for(const style of ["lagoon"])for(const scenario of ["moved","unrelated"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),batch=mobile.locator(".batch-form"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),owner=scenario==="moved"?"Batch draft Alpha":"Batch draft Beta";
    const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Batch draft")).map(t=>({text:t.text,listId:t.listId,children:t.subTaskList?.map(s=>s.text)||[]})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
    const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();await settings.locator("#setting-moveOldTasks").uncheck();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    await add("Batch draft Alpha");await add("Batch draft Beta tomorrow");await mobile.getByText("Batch draft Alpha",{exact:true}).waitFor();
    await mobile.getByRole("button",{name:"Select tasks",exact:true}).tap();await batch.getByRole("button",{name:"Select all unfinished"}).tap();await batch.getByRole("button",{name:"Reschedule"}).tap();await notice.locator(".task-undo-apply").waitFor();
    await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).tap();await mobile.locator('.phone-week-grid button[data-week-day="20270101"]').tap();await mobile.getByText(owner,{exact:true}).waitFor();
    stage="open task and enter unsaved child";
    await mobile.locator(".phone-task-detail").filter({has:page.getByText(owner,{exact:true})}).tap();await modal.waitFor({state:"visible"});await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Unsubmitted child");
    check("draft before undo",await modal.locator("#new-sub-task").inputValue(),"Unsubmitted child");check("editor correct owner",await modal.locator(".task-title-display").textContent(),owner);
    await modal.locator(".task-undo-notice .task-undo-apply").waitFor();
    stage="undo batch while child draft is active";
    await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>{const n=document.querySelector(".task-undo-notice");return n&&n.querySelector(".task-undo-apply--spacer")});
    await page.waitForTimeout(120);
    const rows=await read(),visible=await modal.isVisible(),child=visible&&await modal.locator("#new-sub-task").isVisible()?await modal.locator("#new-sub-task").inputValue():null;
    const actualOwner=visible?await modal.locator(".task-title-display").textContent():null;
    const saved=rows.find(t=>t.text===owner)?.children.includes("Unsubmitted child")||false;
    console.log("UX_BATCH_DRAFT_AFTER",JSON.stringify({style,scenario,visible,child,actualOwner,rows,notice:await notice.innerText()}));
    check("draft safe in correct editor or persisted",saved||(visible&&actualOwner===owner&&child==="Unsubmitted child"),true);
    if(visible){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}
    const persisted=await read();check("child saved exactly once to intended owner",persisted.find(t=>t.text===owner)?.children,["Unsubmitted child"]);check("other task never receives draft",persisted.find(t=>t.text!==owner)?.children,[]);check("only two tasks",persisted.length,2);check("no page errors",errors,[]);
    console.log("Batch undo protects an unsubmitted child draft on the moved or unrelated task",scenario);
    }catch(e){console.error("Batch editor draft regression",style,scenario,stage);throw e;}finally{await ctx.close()}
    }

    // Fresh profiles exercise the two single-task undo paths with a dirty editor.
    for(const style of ["lagoon"])for(const scenario of ["moved","unrelated"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),batch=mobile.locator(".batch-form"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),owner=scenario==="moved"?"Quick move draft Alpha":"Quick move draft Beta";
    const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Quick move draft")).map(t=>({text:t.text,listId:t.listId,children:t.subTaskList?.map(s=>s.text)||[]})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
    const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();await settings.locator("#setting-moveOldTasks").uncheck();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    await add("Quick move draft Alpha");await add("Quick move draft Beta tomorrow");await mobile.getByText("Quick move draft Alpha",{exact:true}).waitFor();
    const sourceRow=mobile.locator(".phone-task").filter({has:page.getByText("Quick move draft Alpha",{exact:true})});await sourceRow.locator(".phone-row-action-toggle").tap();await sourceRow.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();await notice.locator(".task-undo-apply").waitFor();
    await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).tap();await mobile.locator('.phone-week-grid button[data-week-day="20270101"]').tap();await mobile.getByText(owner,{exact:true}).waitFor();
    stage="open task and enter unsaved child";
    await mobile.locator(".phone-task-detail").filter({has:page.getByText(owner,{exact:true})}).tap();await modal.waitFor({state:"visible"});await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Unsubmitted child");
    check("draft before undo",await modal.locator("#new-sub-task").inputValue(),"Unsubmitted child");check("editor correct owner",await modal.locator(".task-title-display").textContent(),owner);
    await modal.locator(".task-undo-notice .task-undo-apply").waitFor();
    stage="undo batch while child draft is active";
    await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>{const n=document.querySelector(".task-undo-notice");return n&&n.querySelector(".task-undo-apply--spacer")});
    await page.waitForTimeout(120);
    const rows=await read(),visible=await modal.isVisible(),child=visible&&await modal.locator("#new-sub-task").isVisible()?await modal.locator("#new-sub-task").inputValue():null;
    const actualOwner=visible?await modal.locator(".task-title-display").textContent():null;
    const saved=rows.find(t=>t.text===owner)?.children.includes("Unsubmitted child")||false;
    console.log("UX_QUICK_MOVE_DRAFT_AFTER",JSON.stringify({style,scenario,visible,child,actualOwner,rows,notice:await notice.innerText()}));
    check("draft safe in correct editor or persisted",saved||(visible&&actualOwner===owner&&child==="Unsubmitted child"),true);
    if(visible){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}
    const persisted=await read();check("child saved exactly once to intended owner",persisted.find(t=>t.text===owner)?.children,["Unsubmitted child"]);check("other task never receives draft",persisted.find(t=>t.text!==owner)?.children,[]);check("only two tasks",persisted.length,2);check("no page errors",errors,[]);
    console.log("Quick move undo retains pending drafts for the moved and unrelated task",scenario);
     }catch(e){console.error("Quick move undo retains pending drafts for the moved and unrelated task",style,scenario,stage);throw e;}finally{await ctx.close()}
    }
    for(const style of ["lagoon"])for(const scenario of ["same","unrelated"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),a="Completion draft Alpha",b="Completion draft Beta",owner=scenario==="same"?a:b;
    const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Completion draft")).map(t=>({text:t.text,checked:t.checked,children:t.subTaskList?.map(c=>c.text)||[]})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
    const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
    const open=async name=>{await mobile.locator(".phone-task-detail").filter({has:page.getByText(name,{exact:true})}).tap();await modal.waitFor({state:"visible"})};
    await add(a);await add(b);await mobile.getByText(a,{exact:true}).waitFor();
    if(scenario==="same"){
    await open(a);const hit=await modal.locator("#todo-header").boundingBox();await page.touchscreen.tap(hit.x+hit.width/2,hit.y+hit.height/2);await notice.locator(".task-undo-apply").waitFor();check("A completed",await modal.locator("#todo-header").isChecked(),true);
    }else{
    await mobile.locator(".phone-task").filter({has:page.getByText(a,{exact:true})}).locator(".phone-check input").tap();await notice.locator(".task-undo-apply").waitFor();await open(b);
    }
    stage="enter new child draft";
    await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Unsubmitted completion child");check("pre-undo owner",await modal.locator(".task-title-display").textContent(),owner);check("pre-undo draft",await modal.locator("#new-sub-task").inputValue(),"Unsubmitted completion child");
    await modal.locator(".task-undo-notice .task-undo-apply").waitFor();
    stage="undo completion";
    await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>document.querySelector(".task-undo-notice .task-undo-apply--spacer"));
    const rows=await read(),visible=await modal.isVisible(),child=visible&&await modal.locator("#new-sub-task").isVisible()?await modal.locator("#new-sub-task").inputValue():null,actualOwner=visible?await modal.locator(".task-title-display").textContent():null,saved=rows.find(t=>t.text===owner)?.children.includes("Unsubmitted completion child")||false;
    console.log("UX_COMPLETE_DRAFT_AFTER",JSON.stringify({style,scenario,visible,child,actualOwner,rows,notice:await notice.innerText()}));
    check("undo restores unchecked A",rows.find(t=>t.text===a)?.checked,false);check("correct detail remains",visible&&actualOwner===owner,true);check("draft safe",saved||(visible&&actualOwner===owner&&child==="Unsubmitted completion child"),true);
    if(visible){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}
    const expected=[{text:a,checked:false,children:scenario==="same"?["Unsubmitted completion child"]:[]},{text:b,checked:false,children:scenario==="unrelated"?["Unsubmitted completion child"]:[]}];
    check("exact records after Back",await read(),expected);await page.reload();await mobile.getByText(a,{exact:true}).waitFor();check("exact reload",await read(),expected);check("no page errors",errors,[]);
    console.log("Completion undo retains pending drafts for its own and unrelated task",scenario);
     }catch(e){console.error("Completion undo retains pending drafts for its own and unrelated task",style,scenario,stage);throw e;}finally{await ctx.close()}
    }

    // Undoing a deletion can restore an exact twin of the active survivor.
    // The surviving editor must stay bound to its precise existing row.
    for(const style of ["lagoon"])for(const scenario of ["duplicate","distinct"]){
    const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
    try{
    await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),a="Delete draft Alpha",b=scenario==="duplicate"?a:"Delete draft Beta";
    const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get("20261231");r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>fail(r.error)});return rows.filter(t=>t.text.startsWith("Delete draft")).map(t=>({text:t.text,listId:t.listId,children:t.subTaskList?.map(c=>c.text)||[]}))}finally{db.close()}});
    const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
    await add(a);await add("Delete draft Anchor");await add(b);await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===3);
    const first=mobile.locator(".phone-tasks > .phone-task-list .phone-task").first();await first.locator(".phone-row-action-toggle").tap();
    await first.locator(".phone-row-action-danger").tap();await notice.locator(".task-undo-apply").waitFor();
    await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===2);
    check("remaining before undo",(await read()).map(t=>t.text),["Delete draft Anchor",b]);
    stage="open surviving task and enter child draft";
    await mobile.locator(".phone-task-detail").filter({has:page.getByText(b,{exact:true})}).tap();await modal.waitFor({state:"visible"});await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Child belongs only to survivor");
    check("draft before undo",await modal.locator("#new-sub-task").inputValue(),"Child belongs only to survivor");
    await modal.locator(".task-undo-notice .task-undo-apply").waitFor();stage="undo delete while editing survivor";
    await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>document.querySelector(".task-undo-notice .task-undo-apply--spacer"));await page.waitForTimeout(120);
    const rows=await read(),visible=await modal.isVisible(),child=visible&&await modal.locator("#new-sub-task").isVisible()?await modal.locator("#new-sub-task").inputValue():null;
    console.log("UX_DELETE_DRAFT_AFTER",JSON.stringify({style,scenario,visible,child,rows,notice:await notice.innerText()}));
    check("undo restores original three rows",rows.map(t=>t.text),[a,"Delete draft Anchor",b]);
    check("dirty survivor kept",child==="Child belongs only to survivor"||rows[2]?.children.includes("Child belongs only to survivor"),true);
    if(scenario==="duplicate"){
    check("surviving editor rebound and remains open",visible,true);
    await modal.getByText("Child belongs only to survivor",{exact:true}).waitFor();
    if(!await modal.locator("#new-sub-task").isVisible())await modal.locator(".task-add-subtask").tap();
    await modal.locator("#new-sub-task").fill("Second survivor child");
    }
    if(visible){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}
    const expected=[{text:a,listId:"20261231",children:[]},{text:"Delete draft Anchor",listId:"20261231",children:[]},{text:b,listId:"20261231",children:scenario==="duplicate"?["Child belongs only to survivor","Second survivor child"]:["Child belongs only to survivor"]}];check("only original survivor saves draft",await read(),expected);
    await page.reload();await mobile.getByText("Delete draft Anchor",{exact:true}).waitFor();check("reload exact identities and order",await read(),expected);check("no page errors",errors,[]);
    console.log("Undo deletion preserves the surviving task editor despite an identical restored row",scenario);
    }catch(e){console.error("Delete undo draft regression",style,scenario,stage);throw e;}finally{await ctx.close()}
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
