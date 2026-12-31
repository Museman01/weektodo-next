const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{
const failures=[];
for(const style of ["lagoon","glassClear","classic"])for(const reducedMotion of ["reduce","no-preference"]){
const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();
page.setDefaultTimeout(9000);let stage='setup';const errors=[];page.on("pageerror",e=>errors.push(e.message));
try{
await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal"),title=modal.locator("#task-title-field"),display=modal.locator(".task-title-display"),child=modal.locator("#new-sub-task"),note=modal.locator("#task-note-field");
for(const name of ["Draft owner A","Unrelated task B"]){await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill(name);await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});await mobile.getByText(name,{exact:true}).waitFor();}
const checks=[];
const check=(name,actual,wanted)=>{const result={name,actual,wanted,pass:JSON.stringify(actual)===JSON.stringify(wanted)};checks.push(result);console.log("UX_DETAIL_LAYOUT_STEP",JSON.stringify({style,reducedMotion,...result}))};
const viewport=async(width,height,narrow)=>{await page.setViewportSize({width,height});await page.waitForFunction(n=>document.querySelector("#toDoModal").classList.contains("narrow-task")===n,narrow);await modal.waitFor({state:"visible"});await page.waitForTimeout(300)};
stage="mobile title";await mobile.locator(".phone-task-detail").filter({hasText:"Draft owner A"}).tap();await display.waitFor();await display.tap();await title.fill("Renamed owner A");await viewport(1024,768,false);
check("title after narrow to wide",await title.inputValue(),"Renamed owner A");
stage="wide child";await child.fill("New child across resize");await viewport(390,800,true);
if(!await child.isVisible())await modal.locator(".task-add-subtask").tap();
await child.waitFor();check("new child draft after wide to narrow",await child.inputValue(),"New child across resize");await child.press("Enter");await modal.getByText("New child across resize",{exact:true}).waitFor();check("child count",await modal.getByText("New child across resize",{exact:true}).count(),1);
stage="note";await modal.locator(".task-note-summary").tap();await note.fill("Notes across resize\n第二行");
await viewport(1024,768,false);check("note after narrow to wide",await note.inputValue(),"Notes across resize\n第二行");await viewport(390,800,true);if(!await note.isVisible())await modal.locator(".task-note-summary").tap();await note.waitFor();check("note after wide to narrow",await note.inputValue(),"Notes across resize\n第二行");
await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
stage="open desktop overlay after mobile close";await page.setViewportSize({width:1440,height:850});const desktop=page.locator(".desktop-planner"),b=desktop.locator(".inline-todo-item").filter({hasText:"Unrelated task B"}).locator(".inline-task-details");await b.waitFor({state:"visible"});await b.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});check("wide overlay active",await modal.evaluate(e=>e.classList.contains("task-details-panel")),true);
stage="overlay to phone";await child.fill("Child from overlay");await viewport(390,800,true);await display.waitFor();check("owner after overlay to phone",await display.innerText(),"Unrelated task B");
if(await modal.getByText("Child from overlay",{exact:true}).count()===0){if(!await child.isVisible())await modal.locator(".task-add-subtask").tap();await child.waitFor();check("overlay draft",await child.inputValue(),"Child from overlay");await child.press("Enter");}
await modal.getByText("Child from overlay",{exact:true}).waitFor();await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});stage="persisted";await page.reload();await mobile.locator(".phone-task-detail").filter({hasText:"Renamed owner A"}).waitFor();
const saved=await page.evaluate(async()=>{const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const rows=await new Promise((ok,fail)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return rows.flat().filter(t=>["Renamed owner A","Unrelated task B"].includes(t.text)).map(t=>({title:t.text,desc:t.desc||"",children:t.subTaskList.map(c=>c.text)})).sort((a,b)=>a.title.localeCompare(b.title))}finally{db.close()}});
check("persisted exact owners and drafts",saved,[{title:"Renamed owner A",desc:"Notes across resize\n第二行",children:["New child across resize"]},{title:"Unrelated task B",desc:"",children:["Child from overlay"]}]);
check("page errors",errors,[]);console.log("UX_DETAIL_LAYOUT_DRAFT",JSON.stringify({style,reducedMotion,checks}));if(checks.some(c=>!c.pass))failures.push({style,reducedMotion,checks:checks.filter(c=>!c.pass)});
}catch(e){console.log("UX_DETAIL_LAYOUT_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}));failures.push({style,reducedMotion,stage,error:String(e)})}finally{await ctx.close()}
}
if(failures.length)throw Error(JSON.stringify(failures));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});

