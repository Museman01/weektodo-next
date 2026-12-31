const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const scenario of ["batch","quick"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_DUPLICATE_MOVE_DRAFT_STEP",JSON.stringify({style,scenario,...result}))};
try{
await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),batch=mobile.locator(".batch-form"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),owner="Duplicate move draft Alpha";
const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Duplicate move draft")).map(t=>({text:t.text,listId:t.listId,children:t.subTaskList?.map(s=>s.text)||[]})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();await settings.locator("#setting-moveOldTasks").uncheck();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
await add("Duplicate move draft Alpha");await add("Duplicate move draft Alpha tomorrow");await mobile.getByText("Duplicate move draft Alpha",{exact:true}).waitFor();
if(scenario==="batch"){await mobile.getByRole("button",{name:"Select tasks",exact:true}).tap();await batch.getByRole("button",{name:"Select all unfinished"}).tap();await batch.getByRole("button",{name:"Reschedule"}).tap();}else{const source=mobile.locator(".phone-task").filter({has:page.getByText(owner,{exact:true})});await source.locator(".phone-row-action-toggle").tap();await source.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();}await notice.locator(".task-undo-apply").waitFor();
await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).tap();await mobile.locator('.phone-week-grid button[data-week-day="20270101"]').tap();await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task-detail").length===2);
stage="open task and enter unsaved child";
await mobile.locator(".phone-tasks > .phone-task-list .phone-task-detail").nth(1).tap();await modal.waitFor({state:"visible"});await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Unsubmitted child");
check("draft before undo",await modal.locator("#new-sub-task").inputValue(),"Unsubmitted child");check("editor correct owner",await modal.locator(".task-title-display").textContent(),owner);
await modal.locator(".task-undo-notice .task-undo-apply").waitFor();
stage="undo batch while child draft is active";
await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>{const n=document.querySelector(".task-undo-notice");return n&&n.querySelector(".task-undo-apply--spacer")});
await page.waitForTimeout(120);
const rows=await read(),visible=await modal.isVisible(),child=visible&&await modal.locator("#new-sub-task").isVisible()?await modal.locator("#new-sub-task").inputValue():null;
const actualOwner=visible?await modal.locator(".task-title-display").textContent():null;
const saved=rows.find(t=>t.listId==="20261231")?.children.includes("Unsubmitted child")||false;
console.log("UX_DUPLICATE_MOVE_DRAFT_AFTER",JSON.stringify({style,scenario,visible,child,actualOwner,rows,notice:await notice.innerText()}));
check("draft safe in correct editor or persisted",saved||(visible&&actualOwner===owner&&child==="Unsubmitted child"),true);
if(visible){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}
const persisted=await read();check("child saved exactly once to intended restored owner",persisted.find(t=>t.listId==="20261231")?.children,["Unsubmitted child"]);check("destination twin never receives draft",persisted.find(t=>t.listId==="20270101")?.children,[]);check("only two tasks",persisted.length,2);check("no page errors",errors,[]);
console.log("UX_DUPLICATE_MOVE_DRAFT",JSON.stringify({style,scenario,checks}));if(checks.some(c=>!c.pass))failures.push({style,scenario,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_DUPLICATE_MOVE_DRAFT_ERROR",JSON.stringify({style,scenario,stage,error:String(e)}));failures.push({style,scenario,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
