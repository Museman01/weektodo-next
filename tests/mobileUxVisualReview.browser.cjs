const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{
const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const reducedMotion of ["reduce","no-preference"]){
const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();
page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
try{
await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),title=form.locator("#quick-add-title"),dest=form.locator("#quick-add-destination"),dateEditor=form.locator("#quick-add-date-editor"),timeEditor=form.locator("#quick-add-time-editor"),timeField=timeEditor.locator("#quick-add-time-editor-manual");
const checks=[],check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_CAPTURE_LAYOUT_STEP",JSON.stringify({style,reducedMotion,...result}))};
const viewport=async(width,height,mobile)=>{await page.setViewportSize({width,height});await page.waitForFunction(m=>document.querySelector(".quick-add").classList.contains("quick-add-mobile")===m,mobile);await form.waitFor({state:"visible"});await page.waitForTimeout(350)};
const geometry=async()=>form.evaluate(e=>{const r=e.getBoundingClientRect();return {fit:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,noHorizontal:e.scrollWidth<=e.clientWidth+1,open:e.open}});
stage="mobile draft destination";
await mobile.locator(".phone-add").tap();await title.fill("Cross screen capture unique");await dest.tap();
await viewport(1024,768,false);
check("draft after widening",await title.inputValue(),"Cross screen capture unique");
check("wide dialog",await geometry(),{fit:true,noHorizontal:true,open:true});
if(await dest.getAttribute("aria-expanded")!=="true")await dest.click();
const inbox=form.locator("#quick-add-destination-options").getByRole("option",{name:"Inbox",exact:true});await inbox.click();check("selected inbox",await dest.locator("span").textContent(),"Inbox");
await viewport(390,800,true);check("destination survives narrow",await dest.locator("span").textContent(),"Inbox");
stage="calendar across layout";
await form.locator(".quick-add-chip").first().locator("button").first().tap();await dateEditor.waitFor();
await viewport(667,375,true);check("date editor remains open",await dateEditor.isVisible(),true);
await viewport(1024,768,false);check("date editor remains open wide",await dateEditor.isVisible(),true);
await dateEditor.getByRole("button",{name:"Tomorrow",exact:true}).click();await dateEditor.waitFor({state:"hidden"});
check("selected date destination",await dest.getAttribute("data-selected-value"),"date:");
stage="time draft across layout";
await form.locator(".quick-add-chip").nth(1).locator("button").first().click();await timeEditor.waitFor();await timeField.fill("17:43");
await viewport(390,800,true);check("time draft survives narrow",await timeField.inputValue(),"17:43");
await viewport(667,375,true);check("time draft survives landscape",await timeField.inputValue(),"17:43");
check("landscape dialog",await geometry(),{fit:true,noHorizontal:true,open:true});
await timeEditor.getByRole("button",{name:"Apply",exact:true}).tap();await timeEditor.waitFor({state:"hidden"});check("time chip",await form.locator(".quick-add-chip").nth(1).innerText(),"17:43");
await viewport(1024,768,false);check("title before save",await title.inputValue(),"Cross screen capture unique");await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
stage="reload verification";
await page.setViewportSize({width:390,height:800});await mobile.waitFor();await page.reload();await mobile.waitFor();
const records=await page.evaluate(async()=>{let d=new Date();d.setDate(d.getDate()+1);const tomorrow=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return {tomorrow,tasks:rows.flat().filter(t=>t.text==="Cross screen capture unique").map(t=>({title:t.text,listId:t.listId,time:t.time}))}}finally{db.close()}});
check("one dated record and exact time",records.tasks,[{title:"Cross screen capture unique",listId:records.tomorrow,time:"17:43"}]);
stage="reopen capture";
await mobile.locator(".phone-add").tap();await title.waitFor();check("new draft blank",await title.inputValue(),"");await form.locator(".quick-add-close").tap();await form.waitFor({state:"hidden"});check("page errors",errors,[]);
console.log("UX_CAPTURE_LAYOUT",JSON.stringify({style,reducedMotion,checks}));if(checks.some(c=>!c.pass))failures.push({style,reducedMotion,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_CAPTURE_LAYOUT_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}));failures.push({style,reducedMotion,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
