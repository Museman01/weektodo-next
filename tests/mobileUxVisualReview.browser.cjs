const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const desktop=page.locator(".desktop-planner"),day=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
   await day.waitFor();
   const today=(await day.getAttribute("id")).slice(4);
   const d=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(4,6))-1,Number(today.slice(6,8))+1,12));
   const tomorrow=d.toISOString().slice(0,10).replaceAll("-","");
   const tomorrowOf=p=>p.locator("#list"+tomorrow);
   await tomorrowOf(page).waitFor();
   const title="Recurring generation target",unseen="Independent tomorrow task";
   async function add(list,text){const input=list.locator(".new-todo-input");await input.fill(text);await input.press("Enter");await list.getByText(text,{exact:true}).waitFor();}
   await add(day,title);
   const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));await other.goto(page.url());await tomorrowOf(other).waitFor();await add(tomorrowOf(other),unseen);await other.close();await page.bringToFront();
   assert.equal(await tomorrowOf(page).getByText(unseen,{exact:true}).count(),0,"first planner has a stale tomorrow list");
   const trigger=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
   await trigger.focus();await page.keyboard.press("Enter");const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
   await detail.locator("#reDropDown").click();const repeat=detail.locator(".repeating-event-dropdown.show");await repeat.locator("#task-repeat-frequency").click();await repeat.getByRole("option",{name:"Daily",exact:true}).click();
   await repeat.getByRole("button",{name:"Done",exact:true}).click();await repeat.waitFor({state:"hidden"});await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
   await tomorrowOf(page).getByText(title,{exact:true}).waitFor();
   await page.waitForTimeout(300);
   const result=await page.evaluate(async id=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{return await new Promise((resolve,reject)=>{const tx=db.transaction(["todo_lists","repeating_events_by_date"]),rows=tx.objectStore("todo_lists").get(id),markers=tx.objectStore("repeating_events_by_date").get(id);tx.oncomplete=()=>resolve({rows:(rows.result||[]).map(t=>({text:t.text,repeatingEvent:t.repeatingEvent||null})),markers:markers.result});tx.onabort=()=>reject(tx.error)})}finally{db.close()}
   },tomorrow);
   if(!(result.rows.length===2&&result.rows.some(t=>t.text===unseen&&!t.repeatingEvent)&&result.rows.some(t=>t.text===title&&t.repeatingEvent&&result.markers?.[t.repeatingEvent]))){console.error("RECURRENCE GENERATION SAFETY FAILURE",engine,JSON.stringify(result));throw Error("independent future task was lost or recurrence marker inconsistent")}
   await page.reload();await tomorrowOf(page).getByText(unseen,{exact:true}).waitFor();await tomorrowOf(page).getByText(title,{exact:true}).waitFor();assert.equal(await tomorrowOf(page).getByText(title,{exact:true}).count(),1);
   assert.deepEqual(errors,[]);console.log("RECURRENCE GENERATION SAFETY PASS",engine);
  }finally{await ctx.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
