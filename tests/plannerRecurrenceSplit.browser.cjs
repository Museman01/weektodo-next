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
async function reviewRecurrenceSplit(browser,engine) {
  const failures=[];
  for(const scenario of ["normal","abort"]){
    const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
      const desktop=page.locator(".desktop-planner"),day=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
      await day.waitFor();await day.locator(".loading-spinner").waitFor({state:"hidden"});
      const today=(await day.getAttribute("id")).slice(4),date=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(4,6))-1,Number(today.slice(6,8)),12));
      date.setUTCDate(date.getUTCDate()+1);const tomorrow=date.toISOString().slice(0,10).replaceAll("-","");
      const later=page.locator("#list"+tomorrow),title="Stop repeating but keep this task",unseen="Independent tomorrow item";
      await later.waitFor();await later.locator(".loading-spinner").waitFor({state:"hidden"});
      async function add(list,text){const input=list.locator(".new-todo-input");await input.fill(text);await input.press("Enter");await list.getByText(text,{exact:true}).waitFor();}
      await add(day,title);
      const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));await other.goto(page.url());
      const otherLater=other.locator("#list"+tomorrow);await otherLater.locator(".loading-spinner").waitFor({state:"hidden"});
      await add(otherLater,unseen);await expectDate(other,tomorrow,r=>r.rows.some(t=>t.text===unseen));await other.close();await page.bringToFront();
      assert.equal(await later.getByText(unseen,{exact:true}).count(),0);
      await expectDate(page,today,r=>r.rows.some(t=>t.text===title));
      await expectDate(page,tomorrow,r=>r.rows.some(t=>t.text===unseen));
      const trigger=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
      await trigger.focus();await page.keyboard.press("Enter");const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
      const open=async()=>{await detail.locator("#reDropDown").click();const repeat=detail.locator(".repeating-event-dropdown.show");await repeat.waitFor({state:"visible"});return repeat;};
      let repeat=await open();await repeat.locator("#task-repeat-frequency").click();await repeat.getByRole("option",{name:"Daily",exact:true}).click();
      await repeat.getByRole("button",{name:"Done",exact:true}).click();await repeat.waitFor({state:"hidden"});
      const created=await expectDate(page,today,r=>r.rules.length===1&&r.rows.some(t=>t.text===title&&t.repeatingEvent));
      await expectDate(page,tomorrow,r=>r.rows.length===2&&r.rows.some(t=>t.text===title&&t.repeatingEvent));
      repeat=await open();
      if(scenario==="abort"){
        await page.evaluate(({today,title})=>{
          const fail=v=>Array.isArray(v)&&v.some(t=>t.text===title&&!t.repeatingEvent);
          const abort=(req,tx)=>req.addEventListener("success",()=>queueMicrotask(()=>{try{tx.abort()}catch{}}),{once:true});
          const put=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=function(v,k){const req=put.call(this,v,k);if(!window.allowSplitRetry&&this.name==="todo_lists"&&k===today&&fail(v))abort(req,this.transaction);return req;};
          const update=IDBCursor.prototype.update;
          IDBCursor.prototype.update=function(v){const req=update.call(this,v);if(!window.allowSplitRetry&&this.source.name==="todo_lists"&&this.key===today&&fail(v))abort(req,this.source.transaction);return req;};
        },{today,title});
      }
      await repeat.getByRole("button",{name:/^Split$|Stop repeating/i}).click();
      if(scenario==="abort"){
        await page.locator("#taskCompletionSaveError.show").waitFor({state:"visible"});
        const persisted=await readDate(page,today);
        console.log("SPLIT FAILURE SNAPSHOT",engine,JSON.stringify(persisted));
        assert.deepEqual(persisted.rules,created.rules,"failed stop must retain the rule");
        assert.equal(persisted.rows.find(t=>t.text===title).repeatingEvent,created.rules[0]);
        const following=await readDate(page,tomorrow);
        assert.ok(following.rows.some(t=>t.text===title&&t.repeatingEvent===created.rules[0]));
        await repeat.waitFor({state:"visible"});
        await page.evaluate(()=>{window.allowSplitRetry=true});
        await repeat.getByRole("button",{name:/^Split$|Stop repeating/i}).click();
      }
      {
        await repeat.waitFor({state:"hidden"});
        await expectDate(page,today,r=>r.rules.length===0&&r.rows.some(t=>t.text===title&&!t.repeatingEvent));
        await expectDate(page,tomorrow,r=>r.rows.length===1&&r.rows[0].text===unseen);
        await later.getByText(title,{exact:true}).waitFor({state:"hidden"});
        await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
        await page.reload();await day.getByText(title,{exact:true}).waitFor();await later.getByText(unseen,{exact:true}).waitFor();
        await later.getByText(title,{exact:true}).waitFor({state:"hidden"});
      }
      assert.deepEqual(errors,[]);console.log("RECURRENCE SPLIT SAFETY PASS",engine,scenario);
    }catch(error){failures.push(scenario);console.error("SPLIT CASE FAIL",engine,scenario,error.message);}finally{await ctx.close();}
  }
  assert.deepEqual(failures,[]);
}
module.exports={reviewRecurrenceSplit};
if(require.main===module){
  const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
  const engine=process.env.BROWSER_ENGINE||"chromium";
  (async()=>{const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
    try{await reviewRecurrenceSplit(browser,engine)}finally{await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1});
}
