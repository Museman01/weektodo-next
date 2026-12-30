const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  async function lists(){
   if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").click();
   await tabs.nth(2).click();
  }
  await mobile.locator(".phone-add").waitFor();await lists();
  const longName="LongList"+"1234567890".repeat(10);
  for(const name of ["First list",longName,"Third list"]){
   await mobile.locator(".phone-new-list").click();
   await mobile.locator("#phone-draft").fill(name);await mobile.locator(".phone-save").click();
   await mobile.locator(".phone-composer").waitFor({state:"hidden"});
   await mobile.locator(".phone-section-title .bi-arrow-left").click();
  }
  const cards=mobile.locator(".phone-list-card strong");
  const initial=await cards.allTextContents();
  assert.deepEqual(initial.slice(-3),["First list",longName,"Third list"]);
  await mobile.locator(".phone-reorder-lists").click();
  const modal=page.locator("#ReorderCustomListsModal");await modal.waitFor({state:"visible"});
  const rows=modal.locator(".custom-list"),names=modal.locator(".list-order-name");
  assert.equal(await rows.first().locator('[data-direction="-1"]').isDisabled(),true);
  assert.equal(await rows.last().locator('[data-direction="1"]').isDisabled(),true);
  const third=rows.filter({hasText:"Third list"}),up=third.locator('[data-direction="-1"]');
  const rect=await up.boundingBox();assert.ok(rect.width>=44&&rect.height>=44&&rect.x+rect.width<=321,JSON.stringify(rect));
  await up.click();assert.equal(await names.nth(initial.length-2).textContent(),"Third list");
  await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Move Third list up");
  await page.keyboard.press("Enter");
  const expected=[...initial];expected.splice(expected.length-3,0,expected.pop());
  assert.deepEqual(await names.allTextContents(),expected);
  assert.ok(await modal.locator(".modal-body").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await modal.getByRole("button",{name:"Close",exact:true}).click();await modal.waitFor({state:"hidden"});
  assert.deepEqual(await cards.allTextContents(),expected);
  // Reordering actual tasks inside a list is separate from reordering
  // the list index. No always-visible row arrows or completion conflict.
  await mobile.locator(".phone-list-card").filter({hasText:"Third list"}).tap();
  const quick=page.locator(".quick-add");
  for(const title of ["Sort task first","Sort task second","Sort task third","Sort task completed"]){
   await mobile.locator(".phone-add").click();await quick.locator("#quick-add-title").fill(title);
   await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
  }
  await mobile.locator(".phone-task").filter({hasText:"Sort task completed"}).locator('input[type="checkbox"]').click();
  await mobile.locator(".phone-completed").waitFor();
  const sort=mobile.locator(".phone-sort-toggle"),sortNames=mobile.locator(".phone-sort-task-name");
  assert.equal(await sortNames.count(),0);
  const shortHeader=await mobile.locator(".phone-section-title").evaluate(el=>{
   const name=el.querySelector(".phone-section-name").getBoundingClientRect(),tools=el.querySelector(".phone-section-tools").getBoundingClientRect();
   const title=el.querySelector("h2"),range=document.createRange();range.selectNodeContents(title);
   return {sameRow:Math.abs(name.top+name.height/2-tools.top-tools.height/2)<=2,head:el.getBoundingClientRect().height,tools:tools.width,
    headWidth:el.clientWidth,nameWidth:name.width,nameBasis:getComputedStyle(el.querySelector(".phone-section-name")).flexBasis,
    titleFont:getComputedStyle(title).fontSize,textWidth:range.getBoundingClientRect().width};
  });
  console.log("Short list header",JSON.stringify(shortHeader));
  assert.ok(shortHeader.sameRow&&shortHeader.head<=50,JSON.stringify(shortHeader));
  await sort.tap();await sortNames.first().waitFor();
  assert.equal(await mobile.locator(".phone-task-detail").count(),0);
  const sorted=()=>sortNames.allTextContents();
  const sortUp=title=>mobile.locator(".phone-task").filter({hasText:title}).locator('[data-sort-direction="-1"]');
  const sortDown=title=>mobile.locator(".phone-task").filter({hasText:title}).locator('[data-sort-direction="1"]');
  assert.deepEqual(await sorted(),["Sort task first","Sort task second","Sort task third"]);
  assert.equal(await sortUp("Sort task first").getAttribute("aria-disabled"),"true");
  assert.equal(await sortDown("Sort task third").getAttribute("aria-disabled"),"true");
  const touch=await context.newCDPSession(page);
  const send=(type,touchPoints)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints});
  const dragHandle=title=>mobile.locator(".phone-task").filter({hasText:title}).locator(".phone-sort-handle");
  const dragRow=title=>mobile.locator(".phone-task").filter({hasText:title});
  async function beginDrag(title,target,after=false) {
    const handle=await dragHandle(title).boundingBox(), row=await dragRow(target).boundingBox();
    assert.ok(handle.width>=44&&handle.height>=44&&handle.x>=0&&handle.x+handle.width<=321,JSON.stringify(handle));
    const x=handle.x+handle.width/2,y=handle.y+handle.height/2,to=row.y+row.height*(after ? .8 : .2);
    await send("touchStart",[{x,y,id:1}]);await send("touchMove",[{x,y:(y+to)/2,id:1}]);
    await send("touchMove",[{x,y:to,id:1}]);
    await page.waitForFunction(({target,after})=>[...document.querySelectorAll(".phone-task[data-sort-drop]")].some(r=>r.textContent.includes(target)&&r.dataset.sortDrop===(after?"after":"before")),{target,after});
    assert.equal(await mobile.locator(".phone-task[data-sort-dragging]").count(),1);
  }
  await beginDrag("Sort task third","Sort task first");
  assert.deepEqual(await sorted(),["Sort task first","Sort task second","Sort task third"],"drag preview never reorders stored rows");
  await send("touchEnd",[]);
  await page.waitForFunction(()=>document.querySelector(".phone-sort-task-name")?.textContent==="Sort task third");
  assert.deepEqual(await sorted(),["Sort task third","Sort task first","Sort task second"]);
  assert.equal(await mobile.locator("[data-sort-drop],[data-sort-dragging]").count(),0);
  const dragUndo=page.locator(".task-undo-notice .task-undo-apply");
  await dragUndo.click();await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
  assert.deepEqual(await sorted(),["Sort task first","Sort task second","Sort task third"]);
  await page.locator(".task-undo-notice .task-undo-close").click();
  await beginDrag("Sort task first","Sort task third",true);await send("touchCancel",[]);
  assert.deepEqual(await sorted(),["Sort task first","Sort task second","Sort task third"]);
  assert.equal(await mobile.locator("[data-sort-drop],[data-sort-dragging]").count(),0);
  console.log("Real touch drag previews insertion, commits once on release, Undo restores original order and cancelled drag does not alter tasks.");
  const control=await sortUp("Sort task third").boundingBox();
  assert.ok(control.height>=44&&control.width>=44&&control.x+control.width<=321);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      if(this.name==="todo_lists"&&Array.isArray(value)&&value.some(x=>x.text==="Sort task third")){
        IDBObjectStore.prototype.put=put;
        throw new DOMException("Injected sort failure","QuotaExceededError");
      }
      return put.call(this,value,key);
    };
  });
  await sortUp("Sort task third").tap();
  await mobile.getByRole("alert").waitFor();
  assert.deepEqual(await sorted(),["Sort task first","Sort task second","Sort task third"]);
  await sortUp("Sort task third").evaluate(el=>{el.click();el.click();});
  await page.waitForFunction(()=>document.querySelectorAll(".phone-sort-task-name")[1]?.textContent==="Sort task third");
  assert.deepEqual(await sorted(),["Sort task first","Sort task third","Sort task second"]);
  await sortUp("Sort task third").focus();await page.keyboard.press("Enter");
  await page.waitForFunction(()=>document.querySelector(".phone-sort-task-name")?.textContent==="Sort task third");
  assert.equal(await sortUp("Sort task third").getAttribute("aria-disabled"),"true");
  await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Move Sort task third up");
  const undo=page.locator(".task-undo-notice .task-undo-apply");
  await undo.click();await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
  assert.deepEqual(await sorted(),["Sort task first","Sort task third","Sort task second"]);
  await sortUp("Sort task third").focus();await page.keyboard.press("Escape");
  await page.waitForFunction(()=>document.activeElement?.classList.contains("phone-sort-toggle"));
  assert.equal(await sortNames.count(),0);
  assert.deepEqual(await mobile.locator(".phone-task-list").first().locator(".task-title-ink").allTextContents(),["Sort task first","Sort task third","Sort task second"]);
  await mobile.locator(".phone-completed summary").click();
  await mobile.locator(".phone-completed .phone-task").filter({hasText:"Sort task completed"}).waitFor({state:"visible"});
  assert.equal(await mobile.locator(".phone-completed .phone-task").count(),1);
  assert.ok(await mobile.locator(".phone-completed input[type=checkbox]").isChecked());
  await page.reload();await mobile.locator(".phone-add").waitFor();
  if(!await mobile.locator(".phone-section-title h2").getByText("Third list",{exact:true}).isVisible()){
   await lists();
   await mobile.locator(".phone-list-card").filter({hasText:"Third list"}).tap();
  }
  await mobile.locator(".phone-task-detail").filter({hasText:"Sort task third"}).waitFor();
  assert.deepEqual(await mobile.locator(".phone-task-list").first().locator(".task-title-ink").allTextContents(),["Sort task first","Sort task third","Sort task second"]);
  await mobile.locator(".phone-completed summary").click();
  await mobile.locator(".phone-completed .phone-task").filter({hasText:"Sort task completed"}).waitFor({state:"visible"});
  assert.equal(await mobile.locator(".phone-completed .phone-task").count(),1);
  assert.ok(await mobile.locator(".phone-completed input[type=checkbox]").isChecked());
  await lists();assert.deepEqual(await cards.allTextContents(),expected);
  console.log("320px task sorting mode: touch, keyboard, boundary, failure rollback/retry, rapid click, undo, completed task preservation and reload passed.");
  // Switching the same workspace to the desktop layout preserves order and list identities.
  await page.setViewportSize({width:1440,height:900});
  await page.locator(".desktop-planner .side-bar [data-bs-target='#ReorderCustomListsModal']").click();
  await modal.waitFor({state:"visible"});assert.deepEqual(await names.allTextContents(),expected);
  const other=await context.newPage();other.on("pageerror",e=>errors.push(e.message));
  await other.setViewportSize({width:1440,height:900});await other.goto(page.url());
  const otherDesktop=other.locator(".desktop-planner"),otherEditor=otherDesktop.locator(".custom-todo-input:visible");
  await otherDesktop.getByText("Third list",{exact:true}).waitFor();
  await otherDesktop.locator(".rail-new-list").click();await otherEditor.fill("Other tab list");await otherEditor.press("Enter");
  await otherEditor.waitFor({state:"hidden"});
  const added=otherDesktop.locator(".to-do-list-container").filter({has:other.locator(".custom-list-name").getByText("Other tab list",{exact:true})});
  await added.locator(".new-todo-input").fill("Other tab task");await added.locator(".new-todo-input").press("Enter");
  await added.getByText("Other tab task",{exact:true}).waitFor();
  await page.bringToFront();
  // The open modal's cached order does not include the list just added.
  await third.locator('[data-direction="1"]').click();
  const finalOrder=[...expected],index=finalOrder.indexOf("Third list");
  [finalOrder[index],finalOrder[index+1]]=[finalOrder[index+1],finalOrder[index]];
  assert.deepEqual(await names.allTextContents(),finalOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")).map(l=>l.listName)),[...finalOrder,"Other tab list"]);
  // The second tab sees the previous order. Its conflicting reorder must stop.
  await other.bringToFront();
  await otherDesktop.locator(".side-bar [data-bs-target='#ReorderCustomListsModal']").click();
  const otherModal=other.locator("#ReorderCustomListsModal");
  await otherModal.waitFor({state:"visible"});
  await otherModal.locator(".custom-list").filter({hasText:"Other tab list"}).locator('[data-direction="-1"]').click();
  await otherModal.getByText("List order changed elsewhere. Refresh before reordering.",{exact:true}).waitFor();
  assert.deepEqual(await other.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")).map(l=>l.listName)),[...finalOrder,"Other tab list"]);
  await other.reload();await added.getByText("Other tab task",{exact:true}).waitFor();
  await otherDesktop.locator(".side-bar [data-bs-target='#ReorderCustomListsModal']").click();
  await otherModal.waitFor({state:"visible"});
  assert.deepEqual(await otherModal.locator(".list-order-name").allTextContents(),[...finalOrder,"Other tab list"]);
  await other.close();
  await modal.getByRole("button",{name:"Close",exact:true}).click();await modal.waitFor({state:"hidden"});
  // Long-list sorting should use each rendered row's position rather than
  // scanning every sibling twice per row just to enable the arrows.
  await page.setViewportSize({width:320,height:800});await lists();
  await mobile.locator(".phone-new-list").tap();
  await mobile.locator("#phone-draft").fill("Sort stress list");await mobile.locator(".phone-save").tap();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  const stressId=await mobile.locator(".phone-tasks").getAttribute("data-task-list-id");
  assert.ok(stressId);
  await page.evaluate(async id=>{
    const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
    try{await new Promise((ok,fail)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      tx.objectStore("todo_lists").put(Array.from({length:80},(_,i)=>({text:"Sort stress "+String(i).padStart(2,"0"),listId:id,checked:i%10===9,desc:"",time:null,alarm:false,color:"none",priority:0,tags:[],subTaskList:i===0?Array.from({length:50},(_,j)=>({text:"Sort stress child "+j,checked:false,editing:false})):[],repeatingEvent:null})),id);
    });}finally{db.close()}
  },stressId);
  await page.reload();await mobile.locator(".phone-add").waitFor();
  if(!await mobile.locator(".phone-section-title h2").getByText("Sort stress list",{exact:true}).isVisible()){
    await lists();await mobile.locator(".phone-list-card").filter({hasText:"Sort stress list"}).tap();
  }
  await mobile.locator(".phone-task-detail").filter({hasText:"Sort stress 00"}).waitFor();
  await page.evaluate(()=>{
    const find=Array.prototype.findIndex,index=Array.prototype.indexOf;
    window.sortStressScans=0;window.subtaskStressScans=0;
    Array.prototype.findIndex=function(...args){if(this.length>=72&&this[0]?.task?.text?.startsWith("Sort stress "))window.sortStressScans++;return find.apply(this,args)};
    Array.prototype.indexOf=function(...args){if(this.length>=50&&this[0]?.text?.startsWith("Sort stress child "))window.subtaskStressScans++;return index.apply(this,args)};
  });
  await mobile.locator(".phone-sort-toggle").tap();await sortNames.first().waitFor();
  assert.equal(await sortNames.count(),72);
  assert.equal(await sortUp("Sort stress 00").getAttribute("aria-disabled"),"true");
  assert.equal(await sortDown("Sort stress 78").getAttribute("aria-disabled"),"true");
  assert.equal(await sortDown("Sort stress 00").getAttribute("aria-disabled"),"false");
  const scans=await page.evaluate(()=>window.sortStressScans);
  assert.equal(scans,0);console.log("MOBILE_SORT_NEIGHBOR_SCANS "+scans);
  const start=await dragHandle("Sort stress 00").boundingBox(),x=start.x+start.width/2,y=start.y+start.height/2;
  const edge=await mobile.locator(".phone-bottom").evaluate(el=>el.getBoundingClientRect().top-14);
  await send("touchStart",[{x,y,id:1}]);
  await send("touchMove",[{x,y:edge,id:1}]);
  await page.waitForFunction(()=>window.scrollY>100);
  // CDP can coalesce touch moves onto the following compositor frame.
  // Wait for the actual final PointerEvent, and record the displayed marker
  // in the capture phase of the actual release (before the app removes it).
  await page.evaluate(()=>{
    window.sortLastPointerY=null;window.sortReleaseMarker=null;
    document.addEventListener("pointermove",e=>{window.sortLastPointerY=e.clientY},{capture:true,once:true});
    document.addEventListener("pointerup",()=>{
      const el=document.querySelector(".phone-task[data-sort-drop]");
      window.sortReleaseMarker=el?{title:el.querySelector(".phone-sort-task-name").textContent,side:el.dataset.sortDrop}:null;
    },{capture:true,once:true});
  });
  await send("touchMove",[{x,y:edge-90,id:1}]);
  await page.waitForFunction(y=>Math.abs(window.sortLastPointerY-y)<2,edge-90);
  await page.waitForFunction(()=>document.querySelector(".phone-task[data-sort-drop]"));
  await send("touchEnd",[]);
  const drop=await page.evaluate(()=>window.sortReleaseMarker);
  assert.ok(drop,"a visible insertion marker must exist at release");
  await page.waitForFunction(()=>document.querySelector(".phone-sort-task-name")?.textContent!=="Sort stress 00");
  const reordered=await sorted(),from=reordered.indexOf("Sort stress 00"),at=reordered.indexOf(drop.title);
  assert.ok(from>0&&from===at+(drop.side==="after"?1:-1),JSON.stringify({drop,from,at}));
  assert.equal(reordered.length,72);
  await dragUndo.click();await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
  assert.equal((await sorted())[0],"Sort stress 00");
  await page.locator(".task-undo-notice .task-undo-close").click();
  await page.evaluate(()=>scrollTo(0,0));
  console.log("Long-list handle drag scrolls the actual page, makes one safe reorder near the release target, and supports Undo.");
  await mobile.locator(".phone-sort-toggle").tap();await sortNames.first().waitFor({state:"hidden"});
  await mobile.locator(".phone-task-detail").filter({hasText:"Sort stress 00"}).tap();
  const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
  assert.equal(await detail.locator(".sub-task").count(),50);
  await page.evaluate(()=>{window.subtaskStressScans=0});
  await detail.locator(".task-subtask-sort-toggle").tap();
  const childRows=detail.locator(".sub-task"),childArrows=childRows.locator(".task-subtask-sort-actions button");
  assert.equal(await childArrows.count(),100);
  assert.equal(await childRows.first().locator(".task-subtask-sort-actions button").first().getAttribute("aria-disabled"),"true");
  assert.equal(await childRows.last().locator(".task-subtask-sort-actions button").last().getAttribute("aria-disabled"),"true");
  const childScans=await page.evaluate(()=>window.subtaskStressScans);
  assert.equal(childScans,0);console.log("MOBILE_SUBTASK_SORT_SCANS "+childScans);
  // Long subtask drag must scroll the editor's body, not the planner
  // behind the modal, and commit exactly the visible marker at release.
  const childName=()=>detail.locator(".task-subtask-label > span").allTextContents();
  const originalChildren=await childName();
  const body=detail.locator(".modal-body"),firstGrip=childRows.first().locator(".task-subtask-sort-handle");
  await firstGrip.scrollIntoViewIfNeeded();
  const grip=await firstGrip.boundingBox(),b=await body.boundingBox();
  const childX=grip.x+grip.width/2,childY=grip.y+grip.height/2,childEdge=b.y+b.height-16;
  const startBody=await body.evaluate(el=>el.scrollTop),startWindow=await page.evaluate(()=>scrollY);
  await send("touchStart",[{x:childX,y:childY,id:1}]);
  await send("touchMove",[{x:childX,y:childEdge,id:1}]);
  await page.waitForFunction(start=>document.querySelector("#toDoModal .modal-body").scrollTop>start+80,startBody);
  await page.evaluate(()=>{
    window.childPointerY=null;window.childDrop=null;
    document.addEventListener("pointermove",e=>{window.childPointerY=e.clientY},{capture:true,once:true});
    document.addEventListener("pointerup",()=>{
      const el=document.querySelector("#toDoModal .sub-task[data-sort-drop]");
      window.childDrop=el?{title:el.querySelector(".task-subtask-label > span").textContent,side:el.dataset.sortDrop}:null;
    },{capture:true,once:true});
  });
  await send("touchMove",[{x:childX,y:childEdge-90,id:1}]);
  await page.waitForFunction(y=>Math.abs(window.childPointerY-y)<2,childEdge-90);
  await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task[data-sort-drop]"));
  await send("touchEnd",[]);
  const childDrop=await page.evaluate(()=>window.childDrop);
  assert.ok(childDrop);
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-label > span")?.textContent!=="Sort stress child 0");
  const afterChildren=await childName(),movedIndex=afterChildren.indexOf("Sort stress child 0"),anchorIndex=afterChildren.indexOf(childDrop.title);
  assert.ok(movedIndex>0&&movedIndex===anchorIndex+(childDrop.side==="after"?1:-1)&&afterChildren.length===50,JSON.stringify({childDrop,movedIndex,anchorIndex}));
  assert.equal(await page.evaluate(()=>scrollY),startWindow,"nested drag must not scroll underlying planner");
  const childUndo=detail.locator(".task-undo-notice");
  await childUndo.getByText("Subtask order changed",{exact:true}).waitFor();await childUndo.locator(".task-undo-apply").tap();
  await childUndo.getByText("Undone",{exact:true}).waitFor();
  assert.deepEqual(await childName(),originalChildren);
  await childUndo.locator(".task-undo-close").tap();
  console.log("50-subtask direct drag scrolls only the editor body, exact release marker and undo preserve all children.");
  await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("Mobile 320px touch and keyboard list reorder, long text wrapping, persisted order, desktop modal and boundary controls passed.");
  await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
