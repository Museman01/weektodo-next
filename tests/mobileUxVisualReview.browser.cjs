const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{const failures=[];
for(const style of ["lagoon","glassClear","classic"]){
const ctx=await browser.newContext({viewport:{width:390,height:820},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_CAPTURE_PENDING_DELETE_STEP",JSON.stringify({style,...result}))};
try{
await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add");
await mobile.locator(".phone-dock-destinations button").nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("Capture deleted list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
const section=mobile.locator(".phone-tasks");await section.waitFor();const id=await section.getAttribute("data-task-list-id");console.log("UX_CAPTURE_PENDING_DELETE_ID",style,id);
await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("Unsubmitted capture after list removal");check("original destination",await form.locator("#quick-add-destination").getAttribute("data-selected-value"),"list:"+id);
stage="hold a real earlier write transaction in second tab";
const other=await ctx.newPage();other.setDefaultTimeout(9000);other.on("pageerror",e=>errors.push(e.message));await other.setViewportSize({width:1440,height:850});await other.goto("http://127.0.0.1:8765/");
await other.evaluate(id=>new Promise((resolve,reject)=>{
window.releaseCaptureLock=false;const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);
req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),table=tx.objectStore("todo_lists");let first=true;tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();
const loop=()=>{const r=table.get(id);r.onsuccess=()=>{if(first){first=false;resolve()}if(!window.releaseCaptureLock)loop();else{const key="customTodoListIds",lists=JSON.parse(localStorage.getItem(key));localStorage.setItem(key,JSON.stringify(lists.filter(l=>l.listId!==id)));table.delete(id)}}};loop();}
}),id);
stage="start capture before deletion while write is queued";
await form.locator(".quick-add-submit").tap();await page.waitForFunction(()=>document.querySelector(".quick-add-panel")?.getAttribute("aria-busy")==="true");
check("capture busy while destination still valid",await form.locator("#quick-add-title").isDisabled(),true);
await other.evaluate(()=>{window.releaseCaptureLock=true});await page.waitForFunction(()=>document.querySelector(".quick-add-panel")?.getAttribute("aria-busy")==="false");
const read=async id=>page.evaluate(async id=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{return await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>fail(r.error)})}finally{db.close()}},id);
stage="verify rejection after transaction resumes";
const visible=await form.isVisible(),draft=visible?await form.locator("#quick-add-title").inputValue():null,orphan=await read(id);
console.log("UX_CAPTURE_PENDING_DELETE_AFTER",JSON.stringify({style,visible,draft,orphan}));
check("no orphan write",orphan,null);check("draft retained for correction",draft,"Unsubmitted capture after list removal");if(visible){check("unavailable destination explicitly shown",await form.locator("#quick-add-destination span").textContent(),"List no longer available");check("cannot retry missing destination",await form.locator(".quick-add-submit").isDisabled(),true);}
if(visible){await form.locator("#quick-add-destination").tap();await form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true}).tap();await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});const inbox=await read("weektodo-inbox");check("recovery saves to Inbox exactly once",inbox?.filter(t=>t.text==="Unsubmitted capture after list removal").length||0,1);check("deleted list never recreated",await read(id),null);await mobile.locator(".phone-list-card").filter({hasText:"Inbox"}).waitFor();check("stale list card removed",await mobile.locator(".phone-list-card").filter({hasText:"Capture deleted list"}).count(),0);}
check("no page errors",errors,[]);console.log("UX_CAPTURE_PENDING_DELETE",JSON.stringify({style,checks}));if(checks.some(c=>!c.pass))failures.push({style,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_CAPTURE_PENDING_DELETE_ERROR",JSON.stringify({style,stage,error:String(e)}));failures.push({style,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
