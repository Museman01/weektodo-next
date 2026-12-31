/* Actual recurring-series deletion and rollback, with disposable independent tasks. */
const assert = require("node:assert/strict");
async function reviewRecurrenceDataSafety(browser, engine) {
  const failures=[];
  for(const path of ["manager","inspector","managerAbort","inspectorAbort"]){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const desktop=page.locator(".desktop-planner"),dayOf=p=>p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),day=dayOf(page),detail=page.locator("#toDoModal");
    const target="Recurring series to delete", visible="Visible independent task", unseen="Unseen independent task";
    async function add(list,text){const input=list.locator(".new-todo-input");await input.fill(text);await input.press("Enter");await list.getByText(text,{exact:true}).waitFor();}
    async function openEditor(){
      const trigger=day.locator(".inline-todo-item").filter({hasText:target}).locator(".inline-task-details");await trigger.focus();await page.keyboard.press("Enter");await detail.waitFor({state:"visible"});await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
    }
    async function read(p,id){
      return p.evaluate(async id=>{
        const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        try{return await new Promise((resolve,reject)=>{const tx=db.transaction(["todo_lists","repeating_events"]),row=tx.objectStore("todo_lists").get(id),events=tx.objectStore("repeating_events").getAllKeys();tx.oncomplete=()=>resolve({rows:(row.result||[]).map(t=>({text:t.text,repeatingEvent:t.repeatingEvent||null})),ids:events.result});tx.onabort=()=>reject(tx.error)})}finally{db.close()}
      },id)
    }
    await add(day,visible);await add(day,target);const id=(await day.getAttribute("id")).slice(4);
    await openEditor();await detail.locator("#reDropDown").click();const repeat=detail.locator(".repeating-event-dropdown.show");
    await repeat.locator("#task-repeat-frequency").click();await repeat.getByRole("option",{name:"Daily",exact:true}).click();await repeat.getByRole("button",{name:"Done",exact:true}).click();await repeat.waitFor({state:"hidden"});await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    let saved;for(let i=0;i<20;i++){saved=await read(page,id);if(saved.ids.length&&saved.rows.some(row=>row.text===target&&row.repeatingEvent))break;await page.waitForTimeout(50)}
    assert.equal(saved.ids.length,1,"actual recurrence is persisted before editing from second tab");
    const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));await other.goto(page.url());await dayOf(other).getByText(target,{exact:true}).waitFor();await add(dayOf(other),unseen);
    for(let i=0;i<20;i++){if((await read(other,id)).rows.some(row=>row.text===unseen))break;await other.waitForTimeout(50)}
    await other.close();await page.bringToFront();assert.equal(await day.getByText(unseen,{exact:true}).count(),0);
    const aborting=path.endsWith("Abort");
    if(aborting)await page.evaluate(series=>{
      const original=IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete=function(key){
        const request=original.call(this,key);
        if(this.name==="repeating_events"&&String(key)===String(series)){
          const tx=this.transaction;
          request.addEventListener("success",()=>queueMicrotask(()=>{try{tx.abort()}catch{}}),{once:true});
        }
        return request;
      };
    },saved.ids[0]);
    if(path.startsWith("manager")){
      const manager=page.locator("#RecurrentEventsModal");await desktop.locator('.side-bar [data-bs-target="#RecurrentEventsModal"]').click();await manager.getByText(target,{exact:true}).waitFor();
      await manager.locator("tr").filter({hasText:target}).locator(".bi-trash").click();const confirm=page.locator("#removeReModal");await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});await manager.waitFor({state:"visible"});
      if(aborting)await manager.getByText(target,{exact:true}).waitFor();else await manager.locator(".recurring-empty").waitFor();
      await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
    }else{
      await openEditor();await detail.locator("#btnTaskOptionMenu").click();await detail.getByRole("menuitem",{name:"Delete All",exact:true}).click();const confirm=page.locator("#removeReModalToDoDetails");await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});
      if(aborting){await detail.waitFor({state:"visible"});assert.equal(await detail.locator("#task-title-field").inputValue(),target);await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});}
    }
    if(aborting)await page.locator("#taskCompletionSaveError.show").waitFor({state:"visible"});
    await page.waitForTimeout(500);const after=await read(page,id);
    const okay=(aborting?after.ids.length===1&&after.rows.length===3&&after.rows.some(t=>t.text===target&&t.repeatingEvent):after.ids.length===0&&after.rows.length===2)&&after.rows.some(t=>t.text===visible)&&after.rows.some(t=>t.text===unseen)&&!errors.length;
    if(!okay){const result={path,after,errors};failures.push(result);console.error("RECURRENCE DELETE SAFETY FAILURE",JSON.stringify(result));}
    else{await page.reload();await day.getByText(unseen,{exact:true}).waitFor();await day.getByText(visible,{exact:true}).waitFor();assert.equal(await day.getByText(target,{exact:true}).count(),aborting?1:0);console.log("RECURRENCE DELETE SAFETY PASS",engine,path);}
   }finally{await ctx.close();}
  }
  assert.deepEqual(failures,[]);
}
module.exports = { reviewRecurrenceDataSafety };
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
 const engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewRecurrenceDataSafety(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}
