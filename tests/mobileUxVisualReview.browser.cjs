const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const scenario of ["abort","ambiguous"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_BATCH_DRAFT_FAILURE_STEP",JSON.stringify({style,scenario,...result}))};
try{
await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),batch=mobile.locator(".batch-form"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),a=scenario==="abort"?"Batch guard Alpha":"Batch guard Twin",b=scenario==="abort"?"Batch guard Beta":"Batch guard Twin";
const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{let out={};for(const id of ["20261231","20270101"]){const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>fail(r.error)});out[id]=rows.filter(t=>t.text.startsWith("Batch guard")).map(t=>({text:t.text,listId:t.listId,children:t.subTaskList?.map(s=>s.text)||[]}))}return out}finally{db.close()}});
const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();await settings.locator("#setting-moveOldTasks").uncheck();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
await add(a);await add(b+" tomorrow");await mobile.getByText(a,{exact:true}).waitFor();
await mobile.getByRole("button",{name:"Select tasks",exact:true}).tap();await batch.getByRole("button",{name:"Select all unfinished"}).tap();await batch.getByRole("button",{name:"Reschedule"}).tap();await notice.locator(".task-undo-apply").waitFor();
await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).tap();await mobile.locator('.phone-week-grid button[data-week-day="20270101"]').tap();await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task-detail").length===2);
const before=await read();check("two tasks on destination",before["20270101"].map(t=>t.text),[b,a]);
stage="open exact dirty editor";
const row=mobile.locator(".phone-tasks > .phone-task-list .phone-task-detail").nth(scenario==="abort"?1:0);
await row.tap();await modal.waitFor({state:"visible"});await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Retained child");
check("draft before undo",await modal.locator("#new-sub-task").inputValue(),"Retained child");
await modal.locator(".task-undo-notice .task-undo-apply").waitFor();
if(scenario==="abort")await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;window.abortCount=0;IDBObjectStore.prototype.put=function(value,key){const result=original.call(this,value,key);if(!window.abortCount&&this.name==="todo_lists"&&key==="20270101"){window.abortCount++;this.transaction.abort()}return result}});
stage="failed batch undo";
await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>{const n=document.querySelector(".task-undo-notice");return n&&n.querySelector(".task-undo-apply--spacer")});
console.log("UX_BATCH_DRAFT_FAILURE_NOTICE",style,scenario,await notice.innerText());
if(scenario==="abort")check("forced abort occurred",await page.evaluate(()=>window.abortCount),1);
check("editor stays open",await modal.isVisible(),true);check("draft survives failed undo",await modal.locator("#new-sub-task").inputValue(),"Retained child");
check("failed undo rolls back both days",await read(),before);
check("editor unlocked",await modal.locator(".modal-body").evaluate(el=>el.inert),false);check("close enabled",await modal.locator(".task-details-close").isEnabled(),true);
await modal.locator("#new-sub-task").fill("Retained child after failure");
await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
const expected=JSON.parse(JSON.stringify(before));expected["20270101"][scenario==="abort"?1:0].children=["Retained child after failure"];
check("saved once to intended owner",await read(),expected);
await page.reload();await mobile.locator(".phone-add").waitFor();check("reload exact records",await read(),expected);check("no page errors",errors,[]);
console.log("UX_BATCH_DRAFT_FAILURE",JSON.stringify({style,scenario,checks}));if(checks.some(c=>!c.pass))failures.push({style,scenario,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_BATCH_DRAFT_FAILURE_ERROR",JSON.stringify({style,scenario,stage,error:String(e)}));failures.push({style,scenario,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
