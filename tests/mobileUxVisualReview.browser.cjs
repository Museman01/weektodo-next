const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const action of ["delete","move","complete"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_STALE_TWIN_ACTION_STEP",JSON.stringify({style,action,...result}))};
try{
await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),twin="Search identical row";
for(const title of [twin,"Anchor between rows",twin]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});}
const rows=mobile.locator(".phone-tasks > .phone-task-list .phone-task");await rows.first().waitFor();check("three original rows",await rows.count(),3);
if(action!=="complete")await rows.first().locator(".phone-row-action-toggle").tap();
stage="delete first identical task in real other tab";
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto("http://127.0.0.1:8765/");
const otherMobile=other.locator(".phone-planner");await otherMobile.locator(".phone-add").waitFor();if(!await otherMobile.locator(".phone-tasks").isVisible()||await otherMobile.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await otherMobile.locator(".phone-dock-destinations button").nth(2).tap();const card=otherMobile.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
const otherRows=otherMobile.locator(".phone-tasks > .phone-task-list .phone-task");await otherRows.first().waitFor();check("external list initially three",await otherRows.count(),3);
await otherRows.first().locator(".phone-row-action-toggle").tap();await otherRows.first().locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();await other.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===2);
const read=async(key=id)=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>({text:t.text,checked:t.checked})));r.onerror=()=>fail(r.error)})}finally{db.close()}},key);
const retained=[{text:"Anchor between rows",checked:false},{text:twin,checked:false}];check("external deletion committed",await read(),retained);
stage="try original stale action";
if(action!=="complete"&&!await rows.first().locator(".phone-row-action-danger").isVisible())await rows.first().locator(".phone-row-action-toggle").tap();
if(action==="delete")await rows.first().locator(".phone-row-action-danger").tap();
if(action==="move")await rows.first().locator(".phone-row-action").filter({hasText:"Today"}).tap();
if(action==="complete")await rows.first().getByRole("checkbox").tap();
await page.waitForTimeout(600);
check("stale action cannot mutate remaining twin",await read(),retained);
const today=await page.evaluate(()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Shanghai"}).format(new Date()).replaceAll("-",""));
check("no stale move to today",(await read(today)).filter(t=>t.text===twin).length,0);
check("no page errors",errors,[]);
console.log("UX_STALE_TWIN_ACTION",JSON.stringify({style,action,checks}));if(checks.some(c=>!c.pass))failures.push({style,action,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_STALE_TWIN_ACTION_ERROR",JSON.stringify({style,action,stage,error:String(e)}));failures.push({style,action,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
