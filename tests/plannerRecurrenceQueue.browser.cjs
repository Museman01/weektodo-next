/* Disposable real-browser checks for future-date generation, stale rules and
 * interrupted rule creation. */
const assert = require("node:assert/strict");

async function readDate(page, id) {
  return page.evaluate(async id => {
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(["todo_lists","repeating_events_by_date","repeating_events"]);
      const rows=tx.objectStore("todo_lists").get(id),markers=tx.objectStore("repeating_events_by_date").get(id),rules=tx.objectStore("repeating_events").getAllKeys();
      tx.oncomplete=()=>resolve({rows:(rows.result||[]).map(t=>({text:t.text,repeatingEvent:t.repeatingEvent||null})),markers:markers.result||{},rules:rules.result});
      tx.onabort=()=>reject(tx.error);
    })}finally{db.close()}
  },id);
}
async function expectDate(page, id, predicate) {
  for(let i=0;i<40;i++){const result=await readDate(page,id);if(predicate(result))return result;await page.waitForTimeout(50);}
  throw Error("Unexpected recurring date: "+JSON.stringify(await readDate(page,id)));
}
async function reviewRecurrenceQueue(browser,engine) {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
  try{
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const day=page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    await day.waitFor();await day.locator(".loading-spinner").waitFor({state:"hidden"});
    const today=(await day.getAttribute("id")).slice(4),date=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(4,6))-1,Number(today.slice(6,8)),12));
    date.setUTCDate(date.getUTCDate()+1);const tomorrow=date.toISOString().slice(0,10).replaceAll("-","");
    const later=page.locator("#list"+tomorrow),title="Queue recurrence",independent="Complete while recurrence generates";
    await later.waitFor();await later.locator(".loading-spinner").waitFor({state:"hidden"});
    async function add(list,text){const input=list.locator(".new-todo-input");await input.fill(text);await input.press("Enter");await list.getByText(text,{exact:true}).waitFor();}
    await add(day,title);await add(later,independent);
    await expectDate(page,today,r=>r.rows.some(t=>t.text===title));
    await expectDate(page,tomorrow,r=>r.rows.some(t=>t.text===independent));
    await page.evaluate(tomorrow=>{
      const held=new WeakSet(),get=IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get=function(key){
        if(this.name==="todo_lists"&&key===tomorrow&&this.transaction.mode==="readwrite"&&this.transaction.objectStoreNames.contains("repeating_events"))held.add(this.transaction);
        return get.call(this,key);
      };
      const descriptor=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,"oncomplete");
      Object.defineProperty(IDBTransaction.prototype,"oncomplete",{
        ...descriptor,set(handler){
          if(typeof handler!=="function")return descriptor.set.call(this,handler);
          return descriptor.set.call(this,function(event){
            if(held.has(this)&&!window.generationHeld){
              window.generationHeld=true;window.releaseGeneration=()=>handler.call(this,event);
            }else handler.call(this,event);
          });
        }
      });
    },tomorrow);
    const trigger=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
    await trigger.focus();await page.keyboard.press("Enter");const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
    await detail.locator("#reDropDown").click();const repeat=detail.locator(".repeating-event-dropdown.show");
    await repeat.locator("#task-repeat-frequency").click();await repeat.getByRole("option",{name:"Daily",exact:true}).click();await repeat.getByRole("button",{name:"Done",exact:true}).click();await repeat.waitFor({state:"hidden"});
    await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    await page.waitForFunction(()=>window.generationHeld===true);
    const check=later.locator(".inline-todo-item").filter({hasText:independent}).locator(".inline-task-check");
    await check.click();assert.equal(await check.getAttribute("aria-pressed"),"true");
    await page.evaluate(()=>window.releaseGeneration());
    await expectDate(page,tomorrow,r=>r.rows.length===2&&r.rows.some(t=>t.text===title&&t.repeatingEvent));
    await page.waitForFunction(async({tomorrow,independent})=>{
      const db=await new Promise((r,j)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
      try{return await new Promise((r,j)=>{const q=db.transaction("todo_lists").objectStore("todo_lists").get(tomorrow);q.onsuccess=()=>r(q.result.some(t=>t.text===independent&&t.checked));q.onerror=()=>j(q.error)})}finally{db.close()}
    },{tomorrow,independent});
    await later.getByText(title,{exact:true}).waitFor();
    const pressed=await check.getAttribute("aria-pressed");console.log("RECURRENCE QUEUE CHECK",engine,pressed);
    assert.equal(pressed,"true","the optimistic completion must not be visually overwritten by a generated row");
    assert.deepEqual(errors,[]);
    console.log("RECURRENCE QUEUE PASS",engine);
  }finally{await ctx.close()}
}
module.exports={reviewRecurrenceQueue};
if(require.main===module){
  const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
  const engine=process.env.BROWSER_ENGINE||"chromium";
  (async()=>{const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
    try{await reviewRecurrenceQueue(browser,engine)}finally{await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1});
}
