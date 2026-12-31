const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const desktop=page.locator(".desktop-planner"),today=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=today.locator(".new-todo-input");
  for(const title of ["Keep this task","Second task"]){await entry.fill(title);await entry.press("Enter");await today.getByText(title,{exact:true}).waitFor();}
  const item=today.locator(".inline-todo-item").filter({hasText:"Keep this task"}),dots=item.locator(".inline-task-details"),modal=page.locator("#toDoModal"),active=page.locator("#todo-item-active");
  const geometry=()=>desktop.evaluate(el=>{const box=s=>{const e=el.querySelector(s),r=e.getBoundingClientRect();return [r.x,r.width,e.scrollLeft]};return {planner:el.getBoundingClientRect().width,week:box(".dated-panel .todo-slider"),custom:box(".custom-panel .todo-slider"),columns:[...el.querySelectorAll(".dated-panel .to-do-list-container")].map(e=>e.getBoundingClientRect().width)}});
  const before=await geometry();
  await page.mouse.move(0,0);const b=await dots.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  await modal.waitFor({state:"visible"});assert.ok(await modal.evaluate(el=>el.classList.contains("task-details-panel")));
  assert.deepEqual(await geometry(),before,"drawer must not resize or scroll planner");
  const panel=await modal.boundingBox();assert.ok(panel.x+panel.width>=1439&&panel.x<1440);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.mouse.move(0,0);
  // Enter from the title to reveal the hover overlay, then move to the
  // original right-most three-dot coordinate. No destructive action may take over.
  const title=await item.locator(".task-title-ink").boundingBox();await page.mouse.move(title.x+8,title.y+title.height/2);
  await active.waitFor({state:"visible"});
  assert.equal(await active.locator(".todo-item-remove").count(),0);
  assert.ok(await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest(".todo-item-menu,.inline-task-details")),{x:b.x+b.width/2,y:b.y+b.height/2}));
  await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await modal.waitFor({state:"visible"});assert.deepEqual(await geometry(),before);
  // Delete remains intentionally available in the explicit details menu,
  // not via hover. Do not invoke it here; verify both tasks remain.
  await modal.locator("#btnTaskOptionMenu").click();
  await modal.getByRole("menuitem",{name:"Delete",exact:true}).waitFor();
  await modal.locator("#btnTaskOptionMenu").click();
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await today.getByText("Keep this task",{exact:true}).waitFor();await today.getByText("Second task",{exact:true}).waitFor();
  assert.deepEqual(await geometry(),before);
  // A wheel over a task header should dismiss only the transient hover
  // overlay, not lock the original controls pending another mouse move.
  await page.evaluate(()=>{window.__wheelSentinel=()=>{};document.onmousemove=window.__wheelSentinel});
  await page.mouse.move(15,15);
  const wheelTitle=await item.locator(".task-title-ink").boundingBox();
  await page.mouse.move(wheelTitle.x+8,wheelTitle.y+wheelTitle.height/2);
  await active.waitFor({state:"visible"});
  await page.mouse.wheel(0,90);await active.waitFor({state:"hidden"});
  assert.ok(await active.evaluate(el=>el.classList.contains("scrolling")));
  assert.equal(await page.locator("#app-container").evaluate(el=>el.classList.contains("scrolling")),false);
  // Down/up does not move the pointer or retrigger hover.
  await page.mouse.down();await page.mouse.up();
  await modal.waitFor({state:"visible"});
  assert.equal(await modal.locator("#task-title-field").inputValue(),"Keep this task");
  await page.waitForFunction(()=>!document.querySelector("#todo-item-active").classList.contains("scrolling"));
  assert.ok(await page.evaluate(()=>document.onmousemove===window.__wheelSentinel));
  await page.evaluate(()=>{document.onmousemove=null;delete window.__wheelSentinel});
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.mouse.move(15,15);await page.mouse.move(wheelTitle.x+8,wheelTitle.y+wheelTitle.height/2);
  await active.waitFor({state:"visible"});
  await page.mouse.move(15,15);await active.waitFor({state:"hidden"});
  console.log("Wheel dismissal never locks inline clicks or replaces another mousemove handler.");
  // Glass hover card must be translucent but strongly blurred over neighboring text,
  // including after the user completes a child task.
  const settings=page.locator("#configModal");
  await desktop.locator('.side-bar [data-bs-target="#configModal"]').click();
  await settings.locator("#config-display-tab").click();
  const modern=settings.locator(".background-picker .theme-categories button").first();
  if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  await settings.locator('.choice-card[data-week-background="glassJade"]').click();
  await page.waitForFunction(()=>document.querySelector("#app-container")?.dataset.weekBackground==="glassJade");
  await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  await dots.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
  const fullTitle="Keep this task — a deliberately long title for narrow columns";
  await modal.locator("#task-title-field").fill(fullTitle);
  await modal.locator("#task-title-field").press("Enter");
  await modal.locator("#task-time-field-presets").getByRole("button",{name:"09:00",exact:true}).click();
  await modal.locator(".task-alarm-button").click();
  for(const child of ["Child one","Child two","Child three",...Array.from({length:18},(_,i)=>"Extra child "+i)]){
   await modal.locator("#new-sub-task").fill(child);await modal.locator("#new-sub-task").press("Enter");
   await modal.locator(".task-subtask-row").filter({hasText:child}).waitFor();
  }
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.setViewportSize({width:1440,height:600});
  await page.mouse.move(0,0);const anchor=await item.locator(".task-title-ink").boundingBox();
  await page.mouse.move(anchor.x+8,anchor.y+anchor.height/2);await active.waitFor({state:"visible"});
  const alpha=()=>active.evaluate(el=>{
    const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");
    ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);
    return {alpha:ctx.getImageData(0,0,1,1).data[3],wash:getComputedStyle(el).backgroundImage,blur:getComputedStyle(el).backdropFilter};
  });
  let paint=await alpha();assert.ok(paint.alpha>=225&&paint.alpha<255,JSON.stringify(paint));assert.match(paint.blur,/blur\(24px\)/);assert.ok(paint.wash.includes("gradient"));
  const child=active.locator(".sub-task").filter({hasText:"Child one"}).locator("input");
  const hoverListId=(await today.getAttribute("id")).slice(4);
  await page.evaluate(id=>new Promise((resolve,reject)=>{
    const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
      tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
      q.onsuccess=()=>{const rows=q.result;rows.push({...rows[0],text:"Unseen before hover child",checked:false,subTaskList:[],time:null});store.put(rows,id);};
    };
  }),hoverListId);
  await child.click();assert.equal(await child.isChecked(),true);
  await today.getByText("Unseen before hover child",{exact:true}).waitFor();
  paint=await alpha();assert.ok(paint.alpha>=225&&paint.alpha<255,JSON.stringify(paint));assert.match(paint.blur,/blur\(24px\)/);
  // Native labels and stable object keys: a keyboard completion advances to
  // the next unfinished task, not a reused index after completed rows move.
  const second=active.locator(".sub-task").filter({hasText:"Child two"}).locator("input");
  const third=active.locator(".sub-task").filter({hasText:"Child three"}).locator("input");
  assert.ok(await second.evaluate(el=>el.labels.length===1&&el.labels[0].textContent.includes("Child two")&&!!el.getAttribute("aria-label")));
  await page.keyboard.press("Tab");await second.focus();
  assert.ok(await second.evaluate(el=>el.matches(":focus-visible")));
  await page.keyboard.press("Space");
  await page.waitForFunction(el=>document.activeElement===el,await third.elementHandle());
  assert.equal(await second.isChecked(),true);
  assert.equal(await third.isChecked(),false);
  await active.locator(".sub-task").filter({hasText:"Child three"}).locator("label").click();
  assert.equal(await third.isChecked(),true);
  assert.equal(await second.isChecked(),true);
  const checked=active.locator(".sub-task").filter({hasText:"Child one"}).locator(".checked-sub-task");
  const contrast=await checked.evaluate(el=>({color:getComputedStyle(el).color,muted:getComputedStyle(document.querySelector("#app-container")).getPropertyValue("--week-muted").trim()}));
  assert.notEqual(contrast.color,"rgb(196, 196, 196)");
  const region=active.locator(".todo-item-sub-tasks");
  const scroll=await region.evaluate(el=>({height:el.clientHeight,extent:el.scrollHeight}));assert.ok(scroll.extent>scroll.height,JSON.stringify(scroll));
  const rr=await region.boundingBox();await page.mouse.move(rr.x+rr.width/2,rr.y+Math.min(35,rr.height/2));
  await page.mouse.wheel(0,180);await page.waitForFunction(el=>el.scrollTop>0,await region.elementHandle());assert.equal(await active.isVisible(),true);
  await page.mouse.move(0,0);
  await active.waitFor({state:"hidden"});
  // Verify inline and hover cards share identical title, metadata and button
  // coordinates at desktop minimum-width columns, including compact mode.
  const inspect=el=>{
   const anchor=el.getBoundingClientRect(),rect=s=>{const r=el.querySelector(s).getBoundingClientRect();return {x:r.left-anchor.left,y:r.top-anchor.top,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
   const title=rect(".task-title-ink"),meta=rect(".task-card-meta");
   const parts=[...el.querySelectorAll(".task-card-meta-part")].map(part=>{const r=part.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,text:part.textContent.trim()}});
   const menu=rect(".inline-task-details,.todo-item-menu"),check=rect(".inline-task-check,.task-completion-target");
   return {title,meta,parts,menu,check,edge:anchor.right,titleMode:getComputedStyle(el.querySelector(".task-title-ink")).whiteSpace};
  };
  for(const compact of [true,false]){
   await desktop.locator('.side-bar [data-bs-target="#configModal"]').click();
   await settings.locator("#config-display-tab").click();
   await settings.locator("#setting-compactView").setChecked(compact);
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   for(const width of [1440,1100]){
    await page.setViewportSize({width,height:900});await page.mouse.move(0,0);
    // Responsive columns are measured by ResizeObserver. Wait for its real
    // layout, not the transient width inherited from the previous viewport.
    await page.waitForFunction(()=>{
     const rail=document.querySelector("#desktop-week-rail"),col=rail?.querySelector(".to-do-list-container");
     if(!col||!rail.clientWidth)return false;
     const count=Math.min(7,Math.max(1,Math.floor(rail.clientWidth/200)));
     return Math.abs(parseFloat(col.style.flexBasis)-100/count)<.1;
    });
    await item.scrollIntoViewIfNeeded();
    const actualWidth=(await item.boundingBox()).width;
    assert.ok(actualWidth<280,"expected an actual narrow calendar card: "+actualWidth+"px at viewport "+width);
    const row=await item.evaluate(inspect),target=await item.locator(".task-title-ink").boundingBox();
    assert.ok(row.title.w>=30,JSON.stringify(row));
    assert.equal(row.titleMode,compact?"nowrap":"normal");
    assert.equal(row.parts.length,3,JSON.stringify(row));
    assert.ok(row.parts.every(p=>p.right<=row.menu.right-row.menu.w+1&&p.bottom<=row.meta.bottom+1),JSON.stringify(row));
    await page.mouse.move(target.x+Math.min(8,target.width/2),target.y+Math.min(8,target.height/2));
    await active.waitFor({state:"visible"});
    const hover=await active.evaluate(inspect);
    for(const key of ["title","meta","menu","check"]){
     for(const prop of ["x","y","w","h"]) assert.ok(Math.abs(row[key][prop]-hover[key][prop])<=2,JSON.stringify({width,compact,key,prop,row:row[key],hover:hover[key]}));
    }
    assert.equal(hover.parts.length,3);
    assert.ok(hover.parts.every(p=>p.right<=hover.menu.right-hover.menu.w+1&&p.bottom<=hover.meta.bottom+1),JSON.stringify(hover));
    const sameTarget=await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest(".todo-item-menu"),{x:row.menu.right-row.menu.w/2,y:(await item.boundingBox()).y+row.menu.y+row.menu.h/2});
    assert.ok(sameTarget);
    await page.mouse.move(15,15);await active.waitFor({state:"hidden"});
    console.log("Matching inline/hover metadata",width,compact?"compact":"wrapped",Math.round(row.title.w),row.parts.map(p=>p.text));
   }
  }
  // At narrower desktop widths the existing title action is completion,
  // rather than opening the wide drawer. It must also work during suppression.
  const secondRow=today.locator(".inline-todo-item").filter({hasText:"Second task"});
  await secondRow.scrollIntoViewIfNeeded();
  const secondTitle=await secondRow.locator(".task-title-ink").boundingBox();
  await page.mouse.move(secondTitle.x+8,secondTitle.y+secondTitle.height/2);
  await active.waitFor({state:"visible"});
  await page.mouse.wheel(0,60);await active.waitFor({state:"hidden"});
  const completionList=(await today.getAttribute("id")).slice(4);
  await page.evaluate(id=>new Promise((resolve,reject)=>{
    const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
      tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};q.onsuccess=()=>{const list=q.result;list.push({text:"Other tab before desktop completion",listId:id,checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});store.put(list,id);};
    };
  }),completionList);
  await page.mouse.down();await page.mouse.up();
  await page.waitForFunction(el=>el.getAttribute("aria-pressed")==="true",await secondRow.locator(".inline-task-check").elementHandle());
  assert.equal(await modal.isVisible(),false);
  await today.getByText("Other tab before desktop completion",{exact:true}).waitFor();
  await page.waitForFunction(()=>!document.querySelector("#todo-item-active").classList.contains("scrolling"));
  await page.mouse.move(15,15);
  // An unrelated append must retain the existing row and avoid ghosting.
  // The existing hover remains valid, or can dismiss when the pointer leaves.
  await item.scrollIntoViewIfNeeded();
  const oldTitle=await item.locator(".task-title-ink").boundingBox();
  await page.mouse.move(oldTitle.x+Math.min(8,oldTitle.width/2),oldTitle.y+Math.min(8,oldTitle.height/2));
  await active.waitFor({state:"visible"});
  const existingRow=await item.elementHandle();
  const stableKey=await active.locator(".sub-task").filter({hasText:"Child one"}).locator("input").getAttribute("id");
  await entry.fill("Background replacement");await entry.press("Enter");
  await today.getByText("Background replacement",{exact:true}).waitFor();
  assert.equal(await item.count(),1,"unrelated append must not create duplicate cards");
  assert.ok(await existingRow.evaluate(el=>el.isConnected));
  if(await active.isVisible())assert.equal(await active.locator(".sub-task").filter({hasText:"Child one"}).locator("input").getAttribute("id"),stableKey);
  await page.mouse.move(15,15);await active.waitFor({state:"hidden"});
  await page.waitForFunction(()=>!document.querySelector(".week-row-leave-active"));
  await item.scrollIntoViewIfNeeded();
  const freshTitle=await item.locator(".task-title-ink").boundingBox();
  await page.mouse.move(freshTitle.x+Math.min(8,freshTitle.width/2),freshTitle.y+Math.min(8,freshTitle.height/2));
  await active.waitFor({state:"visible"});
  const freshChild=active.locator(".sub-task").filter({has:page.getByText("Extra child 1",{exact:true})}).locator("input");
  await freshChild.click();assert.equal(await freshChild.isChecked(),true);
  console.log("Append preserves unchanged card identity and eliminates duplicate outgoing rows.");
  await page.mouse.move(15,15);await active.waitFor({state:"hidden"});
  await page.reload();await item.waitFor({state:"visible"});
  await item.locator(".inline-task-details").focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
  for(const title of ["Child one","Child two","Child three","Extra child 1"]){
   assert.equal(await modal.locator(".task-subtask-row").filter({has:page.getByText(title,{exact:true})}).locator("input").isChecked(),true);
  }
  // A drawer checkbox must immediately reorder the same child, not wait for a
  // second-click timer that could later target another row at the old index.
  const childRow=name=>modal.locator(".sub-task").filter({has:page.getByText(name,{exact:true})});
  const childCheck=name=>childRow(name).locator(".task-subtask-check");
  const secondDetails=childCheck("Extra child 2"),thirdDetails=childCheck("Extra child 3"),fourthDetails=childCheck("Extra child 4");
  const key=await secondDetails.getAttribute("id");
  // Add something in storage without updating the open list. Rapid checkbox
  // edits must not overwrite it, even when a child moves to the bottom.
  const childListId=(await today.getAttribute("id")).slice(4);
  await page.evaluate(id=>new Promise((resolve,reject)=>{
    const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
      tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
      q.onsuccess=()=>{const list=q.result;list.push({...list[0],text:"Unseen before child checks",checked:false,subTaskList:[]});store.put(list,id);};
    };
  }),childListId);
  await page.keyboard.press("Tab");
  await secondDetails.focus();
  await page.keyboard.press("Space");
  await page.waitForFunction(el=>document.activeElement===el,await thirdDetails.elementHandle());
  assert.equal(await secondDetails.getAttribute("id"),key);
  assert.equal(await secondDetails.isChecked(),true);
  assert.equal(await thirdDetails.isChecked(),false);
  await page.keyboard.press("Space");
  await page.waitForFunction(el=>document.activeElement===el,await fourthDetails.elementHandle());
  assert.equal(await thirdDetails.isChecked(),true);
  assert.equal(await fourthDetails.isChecked(),false);
  await today.getByText("Unseen before child checks",{exact:true}).waitFor();
  // The checkbox and explicit edit action have separate behavior.
  await childRow("Extra child 4").getByRole("button",{name:"Edit subtask",exact:true}).click();
  const editor=modal.locator(".edit-sub-task:visible");
  await editor.fill("Changed but cancelled");await editor.press("Escape");
  await childCheck("Extra child 4").waitFor();
  assert.equal(await childCheck("Extra child 4").isChecked(),false);
  await childRow("Extra child 4").getByRole("button",{name:"Edit subtask",exact:true}).click();
  await editor.fill("Edited child four");await editor.press("Enter");
  await childCheck("Edited child four").waitFor();
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await item.waitFor({state:"visible"});await item.locator(".inline-task-details").focus();await page.keyboard.press("Enter");
  await modal.waitFor({state:"visible"});assert.equal(await childCheck("Extra child 2").isChecked(),true);assert.equal(await childCheck("Extra child 3").isChecked(),true);
  assert.equal(await childCheck("Edited child four").isChecked(),false);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  // Use a separate parent with exactly one child to verify the automatic
  // parent transition and Undo; the earlier stress fixture has 21 children.
  await entry.fill("Final child parent");await entry.press("Enter");
  const finalParent=today.locator(".inline-todo-item").filter({hasText:"Final child parent"});
  await finalParent.locator(".inline-task-details").focus();await page.keyboard.press("Enter");
  await modal.waitFor({state:"visible"});
  await modal.locator("#new-sub-task").fill("Only child");await modal.locator("#new-sub-task").press("Enter");
  await childCheck("Only child").waitFor();
  await childCheck("Only child").focus();await page.keyboard.press("Space");
  const finalState=await page.evaluate(()=>({parent:document.querySelector("#todo-header")?.checked, child:document.querySelector("#toDoModal .task-subtask-check")?.checked, childCount:document.querySelectorAll("#toDoModal .task-subtask-check").length}));
  console.log("Final child immediate state",JSON.stringify(finalState));
  assert.deepEqual(finalState,{parent:true,child:true,childCount:1});
  await page.locator(".task-undo-notice:visible").getByText("Task completed",{exact:true}).waitFor();
  assert.equal(await modal.locator("#todo-header").isChecked(),true);
  assert.ok(await modal.isVisible());
  await page.locator(".task-undo-notice:visible .task-undo-apply").click();
  await page.waitForFunction(()=>!document.querySelector("#todo-header").checked);
  assert.equal(await childCheck("Only child").isChecked(),false);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  console.log("Final child auto-completes parent transactionally; Undo restores both parent and child.");
  await page.mouse.move(15,15);await finalParent.scrollIntoViewIfNeeded();
  const lastTitle=await finalParent.locator(".task-title-ink").boundingBox();
  await page.mouse.move(lastTitle.x+Math.min(8,lastTitle.width/2),lastTitle.y+lastTitle.height/2);
  await active.waitFor({state:"visible"});
  const onlyHover=active.locator(".sub-task").filter({has:page.getByText("Only child",{exact:true})}).locator("input");
  assert.equal(await onlyHover.isChecked(),false);
  await onlyHover.focus();await page.keyboard.press("Space");
  const hoverState=await page.evaluate(()=>({parent:[...document.querySelectorAll(".inline-todo-item")].find(el=>el.textContent.includes("Final child parent"))?.querySelector(".inline-task-check")?.getAttribute("aria-pressed"),child:document.querySelector("#todo-item-active .sub-task input")?.checked,active:document.querySelector("#todo-item-active")?.style.display}));
  console.log("Final hover completion state",JSON.stringify(hoverState));
  assert.equal(hoverState.parent,"true");
  // A stationary pointer may cause a new hover on the reordered list.
  // Move outside the card before asserting dismissal and using Undo.
  await page.mouse.move(15,15);
  await active.waitFor({state:"hidden"});
  await page.locator(".task-undo-notice:visible").getByText("Task completed",{exact:true}).waitFor();
  await page.locator(".task-undo-notice:visible .task-undo-apply").click();
  await page.waitForFunction(()=>[...document.querySelectorAll(".inline-todo-item")].find(el=>el.textContent.includes("Final child parent"))?.querySelector(".inline-task-check")?.getAttribute("aria-pressed")==="false");
  await finalParent.locator(".inline-task-details").focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
  assert.equal(await childCheck("Only child").isChecked(),false);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  console.log("Hover child completion retains unseen rows, and final-child Undo restores the checkbox with the card hidden.");
  console.log("Drawer completion focus, stable child IDs, explicit editing/cancellation and reload persistence passed.");
  // A same-list drop must retain unseen persisted tasks and anchor to the
  // displayed row rather than its potentially stale stored index.
  for (const title of ["Drag first","Drag second","Drag third"]) {
    await entry.fill(title);await entry.press("Enter");await today.getByText(title,{exact:true}).waitFor();
  }
  const listId=(await today.getAttribute("id")).slice(4);
  await page.evaluate(id=>new Promise((resolve,reject)=>{
    const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
      tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
      q.onsuccess=()=>{const list=q.result;list.unshift({text:"Unseen during drag",listId:id,checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});store.put(list,id);};
    };
  }),listId);
  assert.equal(await today.locator(".inline-todo-item").filter({hasText:"Drag first"}).count(),1);
  assert.equal(await today.locator(".inline-todo-item").filter({hasText:"Drag second"}).count(),1);
  const firstDrag=today.locator(".inline-todo-item").filter({hasText:"Drag first"});
  await page.mouse.move(15,15);await firstDrag.scrollIntoViewIfNeeded();
  const dragTitle=await firstDrag.locator(".task-title-ink").boundingBox();
  await page.mouse.move(dragTitle.x+Math.min(8,dragTitle.width/2),dragTitle.y+Math.min(8,dragTitle.height/2));
  await active.waitFor({state:"visible"});
  assert.equal(await active.locator(".task-title-ink").textContent(),"Drag first");
  const transfer=await page.evaluateHandle(()=>new DataTransfer());
  await active.dispatchEvent("dragstart",{dataTransfer:transfer});
  await page.waitForFunction(()=>document.querySelector("#todo-item-active").style.display==="none");
  await today.locator(".drop-zone").filter({has:page.getByText("Drag third",{exact:true})}).dispatchEvent("drop",{dataTransfer:transfer});
  await active.dispatchEvent("dragend",{dataTransfer:transfer});
  await today.getByText("Unseen during drag",{exact:true}).waitFor();
  const order=async()=> (await today.locator(".inline-todo-item .task-title-ink").allTextContents()).filter(t=>t.startsWith("Drag "));
  assert.deepEqual(await order(),["Drag second","Drag third","Drag first"]);
  await page.locator(".task-undo-notice:visible .task-undo-apply").click();
  await page.waitForFunction(id=>Array.from(document.querySelectorAll("#list"+id+" .inline-todo-item .task-title-ink")).filter(e=>e.textContent.startsWith("Drag ")).map(e=>e.textContent).join(",")==="Drag first,Drag second,Drag third",listId);
  await page.reload();await today.getByText("Unseen during drag",{exact:true}).waitFor();
  assert.deepEqual(await order(),["Drag first","Drag second","Drag third"]);
  console.log("Same-list drag follows live anchor, retains unseen stored rows and supports Undo/reload.");
  // Focus and hover pause the toast independently. If one leaves while
  // the other remains, the user still has time to undo.
  await page.clock.install({time:new Date()});
  const undoNotice=page.locator(".task-undo-notice"),undoButton=undoNotice.locator(".task-undo-apply"),closeNotice=undoNotice.locator(".task-undo-close");
  const dragCheck=firstDrag.locator(".inline-task-check");
  await dragCheck.focus();await page.keyboard.press("Space");await undoNotice.waitFor({state:"visible"});
  await undoButton.focus();await undoNotice.hover();await page.mouse.move(15,15);
  await page.clock.fastForward(9000);assert.ok(await undoNotice.isVisible(),"pointer leave must not expire keyboard-focused Undo");
  await undoNotice.hover();await entry.focus();
  await page.clock.fastForward(9000);assert.ok(await undoNotice.isVisible(),"focus leave must not expire hovered Undo");
  await page.mouse.move(15,15);await page.clock.fastForward(9000);await undoNotice.waitFor({state:"hidden"});
  await dragCheck.focus();await page.keyboard.press("Space");await undoNotice.waitFor({state:"visible"});
  await undoButton.focus();await page.keyboard.press("Enter");
  await undoNotice.getByText("Undone",{exact:true}).waitFor();
  await page.waitForFunction(el=>el===document.activeElement,await closeNotice.elementHandle());
  await page.clock.fastForward(5000);assert.ok(await undoNotice.isVisible(),"keyboard-focused feedback should not vanish");
  await entry.focus();await page.clock.fastForward(5000);await undoNotice.waitFor({state:"hidden"});
  console.log("Undo notice independent hover/focus pause, keyboard feedback focus and expiration verified.");
  assert.deepEqual(errors,[]);
  console.log("Accessible hover child labels, keyboard completion focus, stale-list dismissal and persisted child state passed.");
  console.log("Opaque glass hover card retains wash and prevents overlapping task text after child completion.");
  console.log("Hover three dots retain the actual pointer target, deletion remains explicit, overlay drawer preserves desktop column dimensions and scroll.");
  await ctx.close();
  // A previously closed Bootstrap mobile modal leaves an inline display:none.
  // Widening the same workspace must not hide the custom overlay permanently.
  for(const reducedMotion of ["reduce","no-preference"]){
    const phoneContext=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion});
    try{
      const p=await phoneContext.newPage();await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const welcome=p.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
      const mobile=p.locator(".phone-planner"),quick=p.locator(".quick-add"),dialog=p.locator("#toDoModal");
      await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("Cross layout task");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
      await mobile.locator(".phone-task-detail").filter({hasText:"Cross layout task"}).tap();
      await dialog.locator(".task-title-display").waitFor();await dialog.locator(".task-details-close").tap();await dialog.waitFor({state:"hidden"});
      assert.equal(await dialog.evaluate(e=>e.style.display),"none");
      await p.setViewportSize({width:1440,height:850});
      const row=p.locator(".desktop-planner .inline-todo-item").filter({hasText:"Cross layout task"}),trigger=row.locator(".inline-task-details");
      await trigger.waitFor({state:"visible"});await trigger.focus();await p.keyboard.press("Enter");
      await dialog.waitFor({state:"visible"});
      assert.ok(await dialog.evaluate(e=>e.classList.contains("task-details-panel")&&getComputedStyle(e).display==="block"));
      assert.equal(await dialog.locator("#task-title-field").inputValue(),"Cross layout task");
      await dialog.locator(".task-details-close").click();await dialog.waitFor({state:"hidden"});
      await p.setViewportSize({width:390,height:800});await mobile.locator(".phone-task-detail").filter({hasText:"Cross layout task"}).tap();
      await dialog.locator(".task-title-display").waitFor();assert.equal(await dialog.locator(".task-title-display").innerText(),"Cross layout task");
      const taskMenu=dialog.locator("#btnTaskOptionMenu"), menu=dialog.locator("#task-actions-menu");
      async function openTaskMenu() {
        await taskMenu.focus();await p.keyboard.press("Enter");
        await p.waitForFunction(()=>document.querySelector("#task-actions-menu").classList.contains("show") &&
          document.querySelector("#task-actions-menu").contains(document.activeElement));
      }
      async function verifyRetiredMenu() {
        await menu.waitFor({state:"hidden"});
        await p.waitForFunction(()=>document.activeElement===document.querySelector("#btnTaskOptionMenu"));
        assert.equal(await taskMenu.getAttribute("aria-expanded"),"false");
        assert.ok(await dialog.isVisible() && await dialog.evaluate(el=>el.classList.contains("show")),
          "responsive change must preserve the normal modal's open state");
        await openTaskMenu();await p.keyboard.press("Escape");await menu.waitFor({state:"hidden"});
        assert.ok(await dialog.isVisible(),"Escape must dismiss only the reopened menu");
      }
      await openTaskMenu();await p.setViewportSize({width:1440,height:850});
      await dialog.locator("#task-title-field").waitFor();await verifyRetiredMenu();
      assert.equal(await dialog.locator("#task-title-field").inputValue(),"Cross layout task");
      await dialog.locator(".task-details-close").click();await dialog.waitFor({state:"hidden"});
      await trigger.focus();await p.keyboard.press("Enter");await dialog.waitFor({state:"visible"});
      await openTaskMenu();await p.setViewportSize({width:1100,height:850});
      await verifyRetiredMenu();
      assert.equal(await dialog.locator("#task-title-field").inputValue(),"Cross layout task");
      await dialog.locator(".task-details-close").click();await dialog.waitFor({state:"hidden"});
      await p.setViewportSize({width:1440,height:850});
      await trigger.focus();await p.keyboard.press("Enter");await dialog.waitFor({state:"visible"});
      await openTaskMenu();await p.setViewportSize({width:390,height:800});
      await dialog.locator(".task-title-display").waitFor();await verifyRetiredMenu();
      assert.equal(await dialog.locator(".task-title-display").innerText(),"Cross layout task");
      await dialog.locator(".task-details-close").tap();await dialog.waitFor({state:"hidden"});
      if (reducedMotion==="no-preference"){
        async function closeDuringArrival(row, touch) {
          if(touch)await row.tap();else {await row.focus();await p.keyboard.press("Enter");}
          await p.waitForFunction(()=>{
            const el=document.querySelector("#toDoModal .task-details-close"),r=el.getBoundingClientRect();
            return r.width>0&&r.height>0&&Number(getComputedStyle(document.querySelector("#toDoModal")).opacity)>=.35&&
              document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(".task-details-close")===el;
          });
          const box=await dialog.locator(".task-details-close").boundingBox();
          if(touch)await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
          else await p.mouse.click(box.x+box.width/2,box.y+box.height/2);
          await dialog.waitFor({state:"hidden"});
          assert.equal(await dialog.evaluate(el=>el.classList.contains("show")),false);
          await p.waitForFunction(()=>!document.querySelector(".modal-backdrop")&&!document.body.classList.contains("modal-open"));
        }
        await closeDuringArrival(mobile.locator(".phone-task-detail").filter({hasText:"Cross layout task"}),true);
        await p.setViewportSize({width:1100,height:850});await trigger.waitFor({state:"visible"});
        await closeDuringArrival(trigger,false);
      }
      console.log("Responsive modal to desktop overlay and back: correct task, retired popup, usable keyboard focus and early close ("+reducedMotion+").");
    }finally{await phoneContext.close()}
  }

  // Rapid reversals preserve the actual current overlay position.
for(const style of ["glassClear"])for(const mode of ["button","outside","escape"]){
const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"no-preference"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const name="Drawer motion QA",a="Task A",b="Task B",modal=page.locator("#toDoModal");await page.locator(".rail-new-list").click();const naming=page.locator(".custom-todo-input:visible");await naming.waitFor();await naming.fill(name);await naming.press("Enter");await page.locator(".custom-list-name").filter({hasText:name}).waitFor();const id=await page.evaluate(name=>JSON.parse(localStorage.getItem("customTodoListIds")).find(l=>l.listName===name)?.listId,name);
const list=page.locator(`#list${id}`),entry=list.locator(".new-todo-input");for(const n of [a,b]){await entry.fill(n);await entry.press("Enter");await list.getByText(n,{exact:true}).waitFor();}
const rect=()=>modal.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {x:r.x,right:r.right,w:r.width,op:Number(s.opacity),leaving:el.classList.contains("task-details-leaving"),title:el.querySelector("#task-title-field")?.value}});
const geo=()=>page.locator(".desktop-planner").evaluate(el=>{const box=s=>{const x=el.querySelector(s),r=x.getBoundingClientRect();return [r.x,r.width,x.scrollLeft]};return {week:box(".dated-panel .todo-slider"),custom:box(".custom-panel .todo-slider")}});
const initial=await geo();const dots=t=>list.locator(".inline-todo-item").filter({hasText:t}).locator(".inline-task-details");await dots(a).focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});await page.waitForFunction(()=>Math.abs(document.querySelector("#toDoModal").getBoundingClientRect().right-innerWidth)<2);
check("drawer open original task",await modal.locator("#task-title-field").inputValue(),a);
stage="close actual drawer then reopen during departure";
if(mode==="button")await modal.locator(".task-details-close").click();else if(mode==="escape")await page.keyboard.press("Escape");else{const blank=await page.evaluate(()=>{const panel=document.querySelector("#toDoModal").getBoundingClientRect();for(let y=220;y<innerHeight-30;y+=10)for(let x=180;x<panel.left-10;x+=10){const e=document.elementFromPoint(x,y);if(e?.closest(".desktop-planner main")&&!e.closest("button,a,input,textarea,label,select,summary,[role=button],[role=menuitem],[contenteditable=true],.task-pill,.inline-todo-item,.item-drop-zone,.weekly-to-do-header,.main-horizontal-divider,.divider-icons-container,.dropdown-menu"))return {x,y}}});if(!blank)throw Error("No blank hit");await page.mouse.click(blank.x,blank.y);}
await modal.locator(":scope.task-details-leaving").waitFor();await page.waitForTimeout(45);await dots(b).focus();const before=await rect();check("departure still in progress",before.leaving&&before.x<1440,true);
await page.keyboard.press("Enter");await page.waitForFunction(()=>document.querySelector("#toDoModal .task-details-header")&&document.querySelector("#toDoModal #task-title-field")?.value==="Task B");const first=await rect();const frames=await page.evaluate(()=>new Promise(resolve=>{let i=0,rows=[];const tick=()=>{const el=document.querySelector("#toDoModal"),r=el.getBoundingClientRect();rows.push({x:r.x,opacity:Number(getComputedStyle(el).opacity),leaving:el.classList.contains("task-details-leaving")});if(++i<12)requestAnimationFrame(tick);else resolve(rows)};requestAnimationFrame(tick)}));
console.log("UX_DRAWER_REOPEN_MOTION",JSON.stringify({style,mode,before,first,frames}));check("no offscreen jump when reversing departure",first.x<=before.x+40,true);check("wrapper opacity stays one",frames.every(f=>f.opacity===1),true);await page.waitForTimeout(350);const final=await rect();check("reopened drawer stable correct title",final.title,b);check("no stale departure timer",!final.leaving&&Math.abs(final.right-1440)<2,true);check("planner geometry unchanged",await geo(),initial);await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});check("no page errors",errors,[]);
console.log("Drawer reverses departure without jumping offscreen",mode);
}catch(e){console.error("Drawer reverses departure without jumping offscreen regression",style,mode,stage);throw e}finally{await ctx.close()}
}
for(const style of ["glassClear"])for(const mode of ["escape"]){
const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"no-preference"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>assert.deepEqual(actual,wanted,name);
try{
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const name="Drawer motion QA",a="Task A",b="Task B",modal=page.locator("#toDoModal");await page.locator(".rail-new-list").click();const naming=page.locator(".custom-todo-input:visible");await naming.waitFor();await naming.fill(name);await naming.press("Enter");await page.locator(".custom-list-name").filter({hasText:name}).waitFor();const id=await page.evaluate(name=>JSON.parse(localStorage.getItem("customTodoListIds")).find(l=>l.listName===name)?.listId,name);
const list=page.locator(`#list${id}`),entry=list.locator(".new-todo-input");for(const n of [a,b]){await entry.fill(n);await entry.press("Enter");await list.getByText(n,{exact:true}).waitFor();}
const rect=()=>modal.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {x:r.x,right:r.right,w:r.width,op:Number(s.opacity),leaving:el.classList.contains("task-details-leaving"),title:el.querySelector("#task-title-field")?.value}});
const geo=()=>page.locator(".desktop-planner").evaluate(el=>{const box=s=>{const x=el.querySelector(s),r=x.getBoundingClientRect();return [r.x,r.width,x.scrollLeft]};return {week:box(".dated-panel .todo-slider"),custom:box(".custom-panel .todo-slider")}});
const initial=await geo();const dots=t=>list.locator(".inline-todo-item").filter({hasText:t}).locator(".inline-task-details");await dots(a).focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});await page.waitForTimeout(30);const before=await rect();check("arrival still in progress",before.x>1440-before.w+15,true);
stage="Escape during arrival";await page.evaluate(()=>window.addEventListener("keydown",e=>{if(e.key==="Escape")window.__drawerMotionAtEscape=document.querySelector("#toDoModal").getBoundingClientRect().x},{capture:true,once:true}));await page.keyboard.press("Escape");await modal.locator(":scope.task-details-leaving").waitFor();const first=await rect();const frames=await page.evaluate(()=>new Promise(resolve=>{let i=0,rows=[];const tick=()=>{const el=document.querySelector("#toDoModal"),r=el.getBoundingClientRect();rows.push({x:r.x,opacity:Number(getComputedStyle(el).opacity),leaving:el.classList.contains("task-details-leaving")});if(++i<9)requestAnimationFrame(tick);else resolve(rows)};requestAnimationFrame(tick)}));
console.log("UX_DRAWER_CLOSE_DURING_ARRIVAL_MOTION",JSON.stringify({style,mode,before,first,frames}));const atEscape=await page.evaluate(()=>window.__drawerMotionAtEscape);check("Escape hit while still arriving",atEscape>1440-before.w+10,true);check("no inward jump when closing during arrival",first.x>=atEscape-3,true);check("wrapper opacity stays one while departing",frames.filter(x=>x.leaving).every(f=>f.opacity===1),true);await modal.waitFor({state:"hidden"});check("planner geometry unchanged",await geo(),initial);check("no page errors",errors,[]);
console.log("Closing during arrival does not jump inward",mode);
}catch(e){console.error("Closing during arrival does not jump inward regression",style,mode,stage);throw e}finally{await ctx.close()}
} }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
