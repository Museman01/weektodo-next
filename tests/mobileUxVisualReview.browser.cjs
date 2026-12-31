const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const autoSort of [false,true]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_BATCH_IDENTITY_STEP",JSON.stringify({style,autoSort,...result}))};
try{
await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),section=mobile.locator(".phone-tasks"),batch=mobile.locator(".batch-form"),notice=page.locator(".task-undo-notice:visible");
const read=async id=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>fail(r.error)});return rows.filter(t=>t.text.startsWith("Batch identity")).map(t=>({text:t.text,time:t.time,checked:t.checked,listId:t.listId}))}finally{db.close()}},id);
const titles=async id=>(await read(id)).map(t=>t.text);
const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
const rows=section.locator(":scope > .phone-task-list .phone-task");
const selections=()=>rows.evaluateAll(els=>els.map(el=>({title:el.querySelector(".task-title-ink")?.textContent,selected:el.querySelector(".phone-check input")?.checked})));
await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();await settings.locator("#setting-autoReorderTasks").setChecked(autoSort);await settings.locator("#setting-moveOldTasks").uncheck();await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
stage="create duplicates on both dates";
await add("Batch identity Twin 09:00");await add("Batch identity Anchor 09:00");await add("Batch identity Twin 09:00");await add("Batch identity Twin tomorrow 09:00");
await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===3);
check("before selection source",await titles("20261231"),["Batch identity Twin","Batch identity Anchor","Batch identity Twin"]);check("before selection target",await titles("20270101"),["Batch identity Twin"]);
await mobile.getByRole("button",{name:"Select tasks",exact:true}).tap();await rows.nth(2).locator(".phone-task-detail").tap();
const selectedHandle=await rows.nth(2).elementHandle();const selectedExpected=[{title:"Batch identity Twin",selected:false},{title:"Batch identity Anchor",selected:false},{title:"Batch identity Twin",selected:true}];
check("only second duplicate selected",await selections(),selectedExpected);
stage="capture identical task with batch selection open";
await add("Batch identity Twin 09:00");await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===4);
check("new duplicate not selected",await selections(),[...selectedExpected,{title:"Batch identity Twin",selected:false}]);
check("selected row still same DOM",await selectedHandle.evaluate(e=>e.isConnected&&e.querySelector(".phone-check input")?.checked),true);
check("toolbar count",await batch.locator(".batch-selection-tools").getByRole("status").innerText(),"1 selected");
stage="move one exact selected duplicate";
await batch.getByRole("button",{name:"Reschedule"}).tap();await notice.locator(".task-undo-apply").waitFor();
check("source count/order after move",await titles("20261231"),["Batch identity Twin","Batch identity Anchor","Batch identity Twin"]);
check("target count after move",await titles("20270101"),["Batch identity Twin","Batch identity Twin"]);
stage="undo unchanged duplicate target";
await notice.locator(".task-undo-apply").tap();await notice.getByText("Undone",{exact:true}).waitFor();
check("source exact order after undo",await titles("20261231"),["Batch identity Twin","Batch identity Anchor","Batch identity Twin","Batch identity Twin"]);
check("target restored single duplicate",await titles("20270101"),["Batch identity Twin"]);
await page.reload();await mobile.getByText("Batch identity Anchor",{exact:true}).waitFor();check("reloaded source",await titles("20261231"),["Batch identity Twin","Batch identity Anchor","Batch identity Twin","Batch identity Twin"]);check("reloaded target",await titles("20270101"),["Batch identity Twin"]);check("no page errors",errors,[]);
console.log("UX_BATCH_IDENTITY",JSON.stringify({style,autoSort,checks}));if(checks.some(c=>!c.pass))failures.push({style,autoSort,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_BATCH_IDENTITY_ERROR",JSON.stringify({style,autoSort,stage,error:String(e)}));failures.push({style,autoSort,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
