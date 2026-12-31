const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{
const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const scenario of ["detail","capture"])for(const moveOld of [false,true]){
const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
try{
await page.clock.install({time:new Date("2026-12-31T15:55:00Z")});await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),title=form.locator("#quick-add-title"),dest=form.locator("#quick-add-destination"),modal=page.locator("#toDoModal"),section=mobile.locator(".phone-tasks");
await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();const settings=page.locator("#configModal");await settings.locator("#config-behavior-tab").tap();const carry=settings.locator("#setting-moveOldTasks");await carry.setChecked(moveOld);await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_YEAR_ROLLOVER_STEP",JSON.stringify({style,scenario,moveOld,...result}))};
const begin=async name=>{await mobile.locator(".phone-add").tap();await title.fill(name)};
const save=async()=>{await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"})};
const tomorrow=async()=>{await form.locator(".quick-add-chip").first().locator("button").first().tap();const date=form.locator("#quick-add-date-editor");await date.getByRole("button",{name:"Tomorrow",exact:true}).tap();await date.waitFor({state:"hidden"})};
const persisted=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Year boundary")).map(t=>({text:t.text,listId:t.listId,checked:t.checked})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
await section.waitFor();check("pre-midnight active date",await section.getAttribute("data-task-list-id"),"20261231");
await begin("Year boundary old");await save();await mobile.getByText("Year boundary old",{exact:true}).waitFor();
await begin("Year boundary new");await tomorrow();await save();
stage="open editor before midnight";
if(scenario==="detail"){
await mobile.locator(".phone-task-detail").filter({hasText:"Year boundary old"}).tap();await modal.locator(".task-title-display").tap();await modal.locator("#task-title-field").fill("Year boundary old edited");
}else{
await begin("Year boundary pending draft");await tomorrow();check("explicitly picked tomorrow before midnight",await dest.getAttribute("data-selected-value"),"date:");
}
stage="local midnight";
await page.clock.fastForward(6*60*1000);
await page.waitForFunction(()=>document.querySelector(".phone-tasks")?.dataset.taskListId==="20270101");
if(scenario==="detail"){
check("old owner draft remains",await modal.locator("#task-title-field").inputValue(),"Year boundary old edited");await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
}else{
check("capture draft survives",await title.inputValue(),"Year boundary pending draft");check("explicit date remains",await dest.getAttribute("data-selected-value"),"date:");await save();
}
stage="after midnight current work";
await mobile.getByText("Year boundary new",{exact:true}).waitFor();check("old task no longer in Today",await mobile.getByText(scenario==="detail"?"Year boundary old edited":"Year boundary old",{exact:true}).count(),0);
await begin("Year boundary fresh Alpha");console.log("UX_YEAR_POST_MIDNIGHT_DEST",await dest.locator("span").textContent(),await page.evaluate(()=>new Date().toString()));await save();console.log("UX_YEAR_POST_MIDNIGHT_ROWS",JSON.stringify(await persisted()));await mobile.getByText("Year boundary fresh Alpha",{exact:true}).waitFor();
await begin("Year boundary fresh Beta");await tomorrow();await save();
const expected=[{text:"Year boundary fresh Alpha",listId:"20270101",checked:false},{text:"Year boundary fresh Beta",listId:"20270102",checked:false},{text:"Year boundary new",listId:"20270101",checked:false},{text:scenario==="detail"?"Year boundary old edited":"Year boundary old",listId:"20261231",checked:false}];if(scenario==="capture")expected.push({text:"Year boundary pending draft",listId:"20270101",checked:false});expected.sort((a,b)=>a.text.localeCompare(b.text));check("exact tasks before reload",await persisted(),expected);
await page.reload();await mobile.getByText("Year boundary fresh Alpha",{exact:true}).waitFor();
const oldName=scenario==="detail"?"Year boundary old edited":"Year boundary old";
if(moveOld){await mobile.getByText(oldName,{exact:true}).waitFor();expected.find(t=>t.text===oldName).listId="20270101";}
check("exact persisted tasks after reload with carry setting",await persisted(),expected);check("page errors",errors,[]);
console.log("UX_YEAR_ROLLOVER",JSON.stringify({style,scenario,moveOld,checks}));if(checks.some(c=>!c.pass))failures.push({style,scenario,moveOld,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_YEAR_ROLLOVER_ERROR",JSON.stringify({style,scenario,moveOld,stage,error:String(e)}));failures.push({style,scenario,moveOld,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});


