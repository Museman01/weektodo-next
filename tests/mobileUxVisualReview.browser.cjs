const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const scenario of ["duplicate","distinct"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_DELETE_DRAFT_STEP",JSON.stringify({style,scenario,...result}))};
try{
await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),a="Delete draft Alpha",b=scenario==="duplicate"?a:"Delete draft Beta";
const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get("20261231");r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>fail(r.error)});return rows.filter(t=>t.text.startsWith("Delete draft")).map(t=>({text:t.text,listId:t.listId,children:t.subTaskList?.map(c=>c.text)||[]}))}finally{db.close()}});
const add=async raw=>{await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(raw);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});};
await add(a);await add("Delete draft Anchor");await add(b);await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===3);
const first=mobile.locator(".phone-tasks > .phone-task-list .phone-task").first();await first.locator(".phone-row-action-toggle").tap();
await first.locator(".phone-row-action-danger").tap();await notice.locator(".task-undo-apply").waitFor();
await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===2);
check("remaining before undo",(await read()).map(t=>t.text),["Delete draft Anchor",b]);
stage="open surviving task and enter child draft";
await mobile.locator(".phone-task-detail").filter({has:page.getByText(b,{exact:true})}).tap();await modal.waitFor({state:"visible"});await modal.locator(".task-add-subtask").tap();await modal.locator("#new-sub-task").fill("Child belongs only to survivor");
check("draft before undo",await modal.locator("#new-sub-task").inputValue(),"Child belongs only to survivor");
await modal.locator(".task-undo-notice .task-undo-apply").waitFor();stage="undo delete while editing survivor";
await modal.locator(".task-undo-notice .task-undo-apply").tap();await page.waitForFunction(()=>document.querySelector(".task-undo-notice .task-undo-apply--spacer"));await page.waitForTimeout(120);
const rows=await read(),visible=await modal.isVisible(),child=visible&&await modal.locator("#new-sub-task").isVisible()?await modal.locator("#new-sub-task").inputValue():null;
console.log("UX_DELETE_DRAFT_AFTER",JSON.stringify({style,scenario,visible,child,rows,notice:await notice.innerText()}));
check("undo restores original three rows",rows.map(t=>t.text),[a,"Delete draft Anchor",b]);
check("dirty survivor kept",child==="Child belongs only to survivor"||rows[2]?.children.includes("Child belongs only to survivor"),true);
if(scenario==="duplicate"){
check("surviving editor rebound and remains open",visible,true);
await modal.getByText("Child belongs only to survivor",{exact:true}).waitFor();
if(!await modal.locator("#new-sub-task").isVisible())await modal.locator(".task-add-subtask").tap();
await modal.locator("#new-sub-task").fill("Second survivor child");
}
if(visible){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}
const expected=[{text:a,listId:"20261231",children:[]},{text:"Delete draft Anchor",listId:"20261231",children:[]},{text:b,listId:"20261231",children:scenario==="duplicate"?["Child belongs only to survivor","Second survivor child"]:["Child belongs only to survivor"]}];check("only original survivor saves draft",await read(),expected);
await page.reload();await mobile.getByText("Delete draft Anchor",{exact:true}).waitFor();check("reload exact identities and order",await read(),expected);check("no page errors",errors,[]);
console.log("UX_DELETE_DRAFT",JSON.stringify({style,scenario,checks}));if(checks.some(c=>!c.pass))failures.push({style,scenario,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_DELETE_DRAFT_ERROR",JSON.stringify({style,scenario,stage,error:String(e)}));failures.push({style,scenario,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
