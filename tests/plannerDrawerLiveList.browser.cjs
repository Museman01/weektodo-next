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
  const modal=page.locator("#toDoModal"),title=modal.locator("#task-title-field");
  async function add(text){await entry.fill(text);await entry.press("Enter");await today.getByText(text,{exact:true}).waitFor();}
  async function open(text){const b=today.locator(".inline-todo-item").filter({hasText:text}).locator(".inline-task-details");await b.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});}
  await add("Existing task");await open("Existing task");
  const listId=(await today.getAttribute("id")).slice(4);
  const newChild=modal.locator("#new-sub-task");
  const savedTask=async name=>page.evaluate(({listId,name})=>new Promise((resolve,reject)=>{
   const request=indexedDB.open("weekToDo",4);request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{const db=request.result,query=db.transaction("todo_lists").objectStore("todo_lists").get(listId);
    query.onsuccess=()=>{const value=query.result?.find(task=>task.text===name);db.close();resolve(value||null)};
    query.onerror=()=>{db.close();reject(query.error)};
   };
  }),{listId,name});
  for(const child of ["Original child","Another child"]){
   await newChild.fill(child);await newChild.press("Enter");
   await modal.getByText(child,{exact:true}).waitFor();
  }
  for(let n=0;n<30;n++){if((await savedTask("Existing task"))?.subTaskList.length===2)break;await page.waitForTimeout(50);}
  assert.equal((await savedTask("Existing task")).subTaskList.length,2);
  const childRow=label=>modal.locator(".sub-task").filter({has:page.getByText(label,{exact:true})});
  // Drop anywhere on the child row, preserving unseen additions to the
  // parent list and the identity of each already-rendered child.
  await page.evaluate(id=>new Promise((resolve,reject)=>{
    const r=indexedDB.open("weekToDo",4);r.onerror=()=>reject(r.error);r.onsuccess=()=>{
      const db=r.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
      tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
      q.onsuccess=()=>{const rows=q.result;rows.push({...rows[0],text:"Unseen during child drag",subTaskList:[]});store.put(rows,id)};
    };
  }),listId);
  const oldChild=await childRow("Original child").locator(".task-subtask-check").elementHandle();
  async function dragChild(from,to){
    const transfer=await page.evaluateHandle(()=>new DataTransfer());
    const draggable=childRow(from).locator('[draggable="true"]');
    await draggable.dispatchEvent("dragstart",{dataTransfer:transfer});
    await childRow(to).locator(".task-subtask-row").dispatchEvent("dragenter",{dataTransfer:transfer});
    assert.ok(await childRow(to).locator(".drag-hover").count());
    await childRow(to).locator(".task-subtask-row").dispatchEvent("drop",{dataTransfer:transfer});
    await draggable.dispatchEvent("dragend",{dataTransfer:transfer});
  }
  await dragChild("Original child","Another child");
  await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task .task-subtask-row")?.textContent.includes("Another child"));
  await today.getByText("Unseen during child drag",{exact:true}).waitFor();
  assert.ok(await oldChild.evaluate(el=>el.isConnected));
  assert.deepEqual((await savedTask("Existing task")).subTaskList.map(c=>c.text),["Another child","Original child"]);
  await dragChild("Original child","Another child");
  await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task .task-subtask-row")?.textContent.includes("Original child"));
  assert.deepEqual((await savedTask("Existing task")).subTaskList.map(c=>c.text),["Original child","Another child"]);
  assert.equal(await modal.locator(".drag-hover").count(),0);
  console.log("Subtask drag targets the live row, preserves its DOM identity and retains unseen storage additions.");

  await childRow("Original child").getByRole("button",{name:"Edit subtask",exact:true}).click();
  const editor=modal.locator(".edit-sub-task:visible");
  await editor.fill("Uncommitted child draft");
  assert.equal((await savedTask("Existing task")).subTaskList[0].text,"Original child");
  // Trigger the real background append handler without moving keyboard focus
  // out of the editor; unchanged task and draft editor identities must survive.
  const originalEditor=await editor.elementHandle();
  await entry.evaluate(el=>{el.value="New task from background";el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));});
  await today.getByText("New task from background",{exact:true}).waitFor();
  await editor.waitFor({state:"visible"});
  await page.waitForFunction(()=>document.activeElement?.classList.contains("edit-sub-task"));
  assert.equal(await editor.inputValue(),"Uncommitted child draft");
  assert.ok(await originalEditor.evaluate(el=>el.isConnected&&el===document.activeElement));
  const saved=await savedTask("Existing task");assert.equal(saved.subTaskList[0].text,"Original child");assert.equal(saved.subTaskList[0].editing,false);
  await editor.press("Escape");await childRow("Original child").waitFor();
  await page.waitForFunction(()=>document.activeElement?.classList.contains("task-subtask-check"));
  assert.equal((await savedTask("Existing task")).subTaskList[0].text,"Original child");
  await childRow("Original child").getByRole("button",{name:"Edit subtask",exact:true}).click();
  await editor.fill("Saved renamed child");await editor.press("Enter");
  await childRow("Saved renamed child").waitFor();
  await title.waitFor({state:"visible"});assert.equal(await title.inputValue(),"Existing task");
  await title.fill("Renamed existing task");await title.press("Enter");
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await today.getByText("Renamed existing task",{exact:true}).waitFor();
  await today.getByText("New task from background",{exact:true}).waitFor();
  await open("Renamed existing task");
  await childRow("Saved renamed child").waitFor();assert.equal(await childRow("Another child").count(),1);
  // Leave a pending new subtask draft, then clear its list from the background.
  await modal.locator("#new-sub-task").fill("Must not resurrect");
  const header=today.locator(".weekly-to-do-header");await header.locator(".list-menu-button").click();
  await header.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Clear List"}).click();
  const confirm=page.locator("#clearListModal");await confirm.waitFor({state:"visible"});
  await confirm.getByRole("button",{name:"Clear",exact:true}).click();await confirm.waitFor({state:"hidden"});
  await modal.waitFor({state:"hidden"});
  await today.locator(".inline-todo-item").first().waitFor({state:"detached"});
  assert.equal(await today.locator(".inline-todo-item").count(),0);
  await page.reload();await entry.waitFor({state:"visible"});
  await page.waitForFunction(()=>!document.querySelector(".day-header[aria-current=date]")?.closest(".to-do-list-container")?.querySelector(".loading-spinner"));
  assert.equal(await today.locator(".inline-todo-item").count(),0);
  // Dragging a task to a different day should save the same pending
  // child draft as moving via its details. Failed movement retains the
  // draft and source, while Undo restores the moved task with the new child.
  const draftTask="Dragged task with pending child", draftChild="Unsubmitted child";
  await add(draftTask);await open(draftTask);
  await newChild.fill(draftChild);
  const otherId=await desktop.locator(".dated-panel .to-do-list-container").evaluateAll((els,id)=>els.find(e=>e.id!=="list"+id)?.id.slice(4),listId);
  const destination=desktop.locator("#list"+otherId), targetZone=destination.locator(".fake-drop-zone");
  async function dragWithDraft() {
    await page.mouse.move(20,20);
    const rect=await today.locator(".inline-todo-item").filter({hasText:draftTask}).boundingBox();
    await page.mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.5);
    const hover=page.locator("#todo-item-active");await hover.waitFor({state:"visible"});
    assert.equal(await hover.locator(".task-title-ink").innerText(),draftTask);
    const transfer=await page.evaluateHandle(()=>new DataTransfer());
    await hover.dispatchEvent("dragstart",{dataTransfer:transfer});
    await page.waitForTimeout(60);
    await targetZone.dispatchEvent("drop",{dataTransfer:transfer});
    await hover.dispatchEvent("dragend",{dataTransfer:transfer});
  }
  await page.evaluate(({listId,draftTask})=>{
    const original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      if(this.name==="todo_lists"&&key===listId&&Array.isArray(value)&&!value.some(task=>task.text===draftTask)){
        IDBObjectStore.prototype.put=original;throw new DOMException("Injected move failure","QuotaExceededError");
      }
      return original.call(this,value,key);
    };
  },{listId,draftTask});
  await dragWithDraft();await modal.getByRole("alert").waitFor();
  assert.equal(await newChild.inputValue(),draftChild,"failure must retain the unsubmitted child");
  assert.equal((await savedTask(draftTask)).subTaskList.length,0,"failed move writes neither source nor child");
  await dragWithDraft();await modal.waitFor({state:"hidden"});
  await destination.getByText(draftTask,{exact:true}).waitFor();
  assert.equal(await savedTask(draftTask),null,"committed move removes exact source");
  await page.locator(".task-undo-notice:visible .task-undo-apply").click();
  await today.getByText(draftTask,{exact:true}).waitFor();
  assert.deepEqual((await savedTask(draftTask)).subTaskList.map(s=>s.text),[draftChild],"Undo retains newly saved draft");
  console.log("Cross-list drag commits a pending new child atomically, failed move retains the local draft, and Undo restores the child.");
  assert.deepEqual(errors,[]);
  console.log("Overlay drawer rebinds uniquely after background append, preserves an isolated child draft and focus, cancels without persisting it, saves explicit edits, closes safely after clear, and never resurrects deleted rows on reload.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
