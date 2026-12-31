const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const scenario of ["standalone","final"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_CHILD_UNDO_DRAFT_STEP",JSON.stringify({style,scenario,...result}))};
try{
await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),notice=page.locator(".task-undo-notice:visible"),field=modal.locator("#new-sub-task");
const read=async()=>page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>t.text==="Child undo draft parent").map(t=>({text:t.text,checked:t.checked,children:t.subTaskList?.map(c=>({text:c.text,checked:c.checked}))||[]}))}finally{db.close()}});
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("Child undo draft parent");await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await mobile.getByText("Child undo draft parent",{exact:true}).waitFor();await mobile.locator(".phone-task-detail").filter({has:page.getByText("Child undo draft parent",{exact:true})}).tap();await modal.waitFor({state:"visible"});
await modal.locator(".task-add-subtask").tap();const children=scenario==="standalone"?["First child","Second child"]:["First child"];
for(const label of children){await field.fill(label);await field.press("Enter");await modal.getByText(label,{exact:true}).waitFor();}
stage="complete child then type new draft";
const before=[{text:"Child undo draft parent",checked:false,children:children.map(text=>({text,checked:false}))}];
check("initial exact records",await read(),before);
const childRow=modal.locator(".task-subtask-row").filter({has:page.getByText("First child",{exact:true})});const hit=await childRow.locator(".task-subtask-check").boundingBox();await page.touchscreen.tap(hit.x+hit.width/2,hit.y+hit.height/2);await notice.locator(".task-undo-apply").waitFor();
check("child checked",await childRow.locator(".task-subtask-check").isChecked(),true);check("parent completion only if final",await modal.locator("#todo-header").isChecked(),scenario==="final");
if(!await field.isVisible())await modal.locator(".task-add-subtask").tap();await field.fill("Draft after child completion");check("draft before undo",await field.inputValue(),"Draft after child completion");
stage="undo child completion";
await notice.locator(".task-undo-apply").tap();await page.waitForFunction(()=>document.querySelector(".task-undo-notice .task-undo-apply--spacer"));
check("parent unchecked restored",await modal.locator("#todo-header").isChecked(),false);check("affected child unchecked",await childRow.locator(".task-subtask-check").isChecked(),false);
const rows=await read(),child=await field.isVisible()?await field.inputValue():null;
console.log("UX_CHILD_UNDO_DRAFT_AFTER",JSON.stringify({style,scenario,child,rows}));
check("draft preserved",child==="Draft after child completion"||rows[0]?.children.some(c=>c.text==="Draft after child completion"),true);
await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
const expected=JSON.parse(JSON.stringify(before));expected[0].children.push({text:"Draft after child completion",checked:false});
check("exact inverse child state/order plus draft",await read(),expected);await page.reload();await mobile.getByText("Child undo draft parent",{exact:true}).waitFor();check("reload exact",await read(),expected);check("no page errors",errors,[]);
console.log("UX_CHILD_UNDO_DRAFT",JSON.stringify({style,scenario,checks}));if(checks.some(c=>!c.pass))failures.push({style,scenario,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_CHILD_UNDO_DRAFT_ERROR",JSON.stringify({style,scenario,stage,error:String(e)}));failures.push({style,scenario,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
