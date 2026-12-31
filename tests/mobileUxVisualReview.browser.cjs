const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{
const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const motion of ["reduce","no-preference"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:motion}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_BATCH_SORT_STEP",JSON.stringify({style,motion,...result}))};
try{
await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto("http://127.0.0.1:8765/");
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
console.log("UX_BATCH_SORT",JSON.stringify({style,motion,checks}));if(checks.some(c=>!c.pass))failures.push({style,motion,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_BATCH_SORT_ERROR",JSON.stringify({style,motion,stage,error:String(e)}));failures.push({style,motion,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
