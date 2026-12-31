const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const mode of ["unique","twin","unchanged"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_CAPTURE_STALE_LINK_STEP",JSON.stringify({style,mode,...result}))};
try{
await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),search=page.locator(".global-search"),modal=page.locator("#toDoModal");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Twin search audit list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id"),twin="Captured task link",anchor=mode==="unique"?"Anchor remains":twin;
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(anchor);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));other.setDefaultTimeout(9000);await other.goto("http://127.0.0.1:8765/");await other.locator(".phone-add").waitFor();
await page.bringToFront();await mobile.locator(".phone-dock-destinations button").nth(0).tap();await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(twin);await form.locator("#quick-add-destination").tap();
await form.locator("#quick-add-destination-options").getByRole("option",{name:"Twin search audit list",exact:true}).tap();await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
const link=page.locator(".quick-capture-open");await link.waitFor();await link.focus();
const read=async()=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok((r.result||[]).map(t=>t.text));r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
check("two original captured tasks",await read(),[anchor,twin]);
if(mode!=="unchanged"){
stage="other tab deletes just-captured target";await other.reload();const om=other.locator(".phone-planner");await om.locator(".phone-add").waitFor();if(!await om.locator(".phone-tasks").isVisible()||await om.locator(".phone-tasks").getAttribute("data-task-list-id")!==id){await om.locator(".phone-dock-destinations button").nth(2).tap();const card=om.locator(`.phone-list-card[data-list-id="${id}"]`);await card.waitFor();await card.tap();}
const rows=om.locator(".phone-tasks > .phone-task-list .phone-task");await rows.last().waitFor();check("other tab sees two",await rows.count(),2);await rows.last().locator(".phone-row-action-toggle").tap();await rows.last().locator(".phone-row-action-danger").tap();await other.locator(".task-undo-notice .task-undo-apply").waitFor();check("storage contains only original",await read(),[anchor]);
}
stage="select link from first tab";await page.bringToFront();await link.tap();await page.waitForTimeout(250);
const opened=await modal.isVisible();check("link opens only if exact captured row still exists",opened,mode==="unchanged");
if(mode==="unchanged"&&opened){check("exact task title",await modal.locator(".task-title-display").textContent(),twin);await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});const last=mobile.locator(".phone-task-detail").last();await page.waitForFunction(el=>document.activeElement===el,await last.elementHandle());check("focus exact newly captured duplicate",await last.evaluate(el=>document.activeElement===el),true);}
if(mode!=="unchanged"){if(opened){await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});}check("clear missing-task feedback",await page.locator(".quick-capture-feedback.has-feedback").isVisible(),true);}
check("records unchanged after clicking link",await read(),mode==="unchanged"?[anchor,twin]:[anchor]);check("no page errors",errors,[]);
console.log("UX_CAPTURE_STALE_LINK",JSON.stringify({style,mode,checks}));if(checks.some(c=>!c.pass))failures.push({style,mode,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_CAPTURE_STALE_LINK_ERROR",JSON.stringify({style,mode,stage,error:String(e)}));failures.push({style,mode,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
