const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{
const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const reducedMotion of ["reduce","no-preference"]){
const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(8000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_ADJACENT_UNDO_STEP",JSON.stringify({style,reducedMotion,...result}))};
try{
await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),title=modal.locator(".task-title-display");
const row=name=>mobile.locator(".phone-task").filter({has:page.getByText(name,{exact:true})});
const notice=page.locator(".task-undo-notice:visible"),apply=notice.locator(".task-undo-apply"),close=notice.locator(".task-undo-close");
const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text.startsWith("Adjacent audit")).map(t=>({text:t.text,checked:t.checked,children:t.subTaskList?.map(c=>c.text)||[]})).sort((a,b)=>a.text.localeCompare(b.text))}finally{db.close()}});
for(const name of ["Adjacent audit A","Adjacent audit B","Adjacent audit D"]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(name);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await row(name).waitFor({state:"visible"});}
stage="prepare completed group";
await row("Adjacent audit D").locator(".phone-check input").tap();await apply.waitFor();await close.tap();await notice.waitFor({state:"hidden"});await row("Adjacent audit D").waitFor({state:"hidden"});
const completed=mobile.locator(".phone-completed"),summary=completed.locator("summary");check("completed section collapsed",await completed.evaluate(el=>el.open),false);
stage="finish A in detail then navigate within completed group";
await row("Adjacent audit A").locator(".phone-task-detail").tap();await modal.waitFor({state:"visible"});check("initial owner",await title.textContent(),"Adjacent audit A");
const checkBox=modal.locator("#todo-header");const hit=await checkBox.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,tag:document.elementFromPoint(x,y)?.tagName,label:document.elementFromPoint(x,y)?.getAttribute("for")}});console.log("UX_ADJACENT_CHECKBOX_HIT",JSON.stringify(hit));await page.touchscreen.tap(hit.x,hit.y);await apply.waitFor();check("completed A",await modal.locator("#todo-header").isChecked(),true);
const prev=modal.getByRole("button",{name:"Previous task"}),next=modal.getByRole("button",{name:"Next task"}),position=modal.locator(".task-detail-position");
await position.waitFor();const direction=await prev.getAttribute("aria-disabled")==="false"?prev:next;
await direction.tap();await page.waitForFunction(()=>document.querySelector("#toDoModal .task-title-display")?.textContent==="Adjacent audit D");check("navigated owner",await title.textContent(),"Adjacent audit D");check("D checked",await modal.locator("#todo-header").isChecked(),true);
stage="draft in D and undo A";
await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Child belongs to D");
await apply.tap();await notice.getByText("Undone",{exact:true}).waitFor();check("undo does not switch editor",await title.textContent(),"Adjacent audit D");check("draft retained",await modal.locator("#new-sub-task").inputValue(),"Child belongs to D");check("D stays checked",await modal.locator("#todo-header").isChecked(),true);
await close.tap();await notice.waitFor({state:"hidden"});
stage="return from hidden completed row";
await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});await page.waitForTimeout(150);
const focused=await page.evaluate(()=>{const e=document.activeElement;return {summary:e?.matches(".phone-completed summary"),row:e?.closest(".phone-task")?.querySelector(".task-title-ink")?.textContent||null,section:e?.closest(".phone-tasks")?.dataset.taskListId||null}});console.log("UX_ADJACENT_UNDO_RETURN",JSON.stringify({style,reducedMotion,focused}));check("focus restored to completed group when D hidden",focused.summary,true);
const expected=[{text:"Adjacent audit A",checked:false,children:[]},{text:"Adjacent audit B",checked:false,children:[]},{text:"Adjacent audit D",checked:true,children:["Child belongs to D"]}];
check("persisted task identities",await read(),expected);await page.reload();await row("Adjacent audit A").waitFor({state:"visible"});check("after reload",await read(),expected);check("no page errors",errors,[]);
console.log("UX_ADJACENT_UNDO",JSON.stringify({style,reducedMotion,checks}));if(checks.some(c=>!c.pass))failures.push({style,reducedMotion,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_ADJACENT_UNDO_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}));failures.push({style,reducedMotion,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
