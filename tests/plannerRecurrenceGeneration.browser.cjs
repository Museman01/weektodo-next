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
async function reviewRecurrenceGeneration(browser,engine) {
  for(const scenario of ["futureAddition","definitionAbort","sourceEditAbort","markerAbort"]){
    const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
      const desktop=page.locator(".desktop-planner"),day=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
      await day.waitFor();await day.locator(".loading-spinner").waitFor({state:"hidden"});
      const today=(await day.getAttribute("id")).slice(4);
      const currentDate=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(4,6))-1,Number(today.slice(6,8)),12));
      const next=new Date(currentDate);next.setUTCDate(next.getUTCDate()+1);
      const tomorrow=next.toISOString().slice(0,10).replaceAll("-","");
      const tomorrowOf=p=>p.locator("#list"+tomorrow);
      await tomorrowOf(page).waitFor();
      const title="Recurring generation target",unseen="Independent tomorrow task";
      async function add(list,text){
        const input=list.locator(".new-todo-input");await input.fill(text);await input.press("Enter");await list.getByText(text,{exact:true}).waitFor();
      }
      await add(day,title);
      await expectDate(page,today,r=>r.rows.some(t=>t.text===title));
      if(scenario==="futureAddition"){
        const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));await other.goto(page.url());
        await tomorrowOf(other).waitFor();await add(tomorrowOf(other),unseen);
        await expectDate(other,tomorrow,r=>r.rows.some(t=>t.text===unseen));await other.close();await page.bringToFront();
        assert.equal(await tomorrowOf(page).getByText(unseen,{exact:true}).count(),0);
      }else{
        await page.evaluate(({scenario,today,title})=>{
          for(const method of ["add","put"]){
            const original=IDBObjectStore.prototype[method];
            IDBObjectStore.prototype[method]=function(...args){
              const req=original.apply(this,args),[value,key]=args;
              const fail=(scenario==="definitionAbort"&&method==="add"&&this.name==="repeating_events")||
                (scenario==="sourceEditAbort"&&method==="put"&&this.name==="todo_lists"&&key===today&&Array.isArray(value)&&value.some(t=>t.text===title&&t.repeatingEvent))||
                (scenario==="markerAbort"&&method==="put"&&this.name==="repeating_events_by_date"&&key===today);
              if(fail&&!window.allowRecurrenceRetry){
                const tx=this.transaction;
                req.addEventListener("success",()=>queueMicrotask(()=>{try{tx.abort()}catch{}}),{once:true});
              }
              return req;
            };
          }
        },{scenario,today,title});
      }
      const trigger=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
      await trigger.focus();await page.keyboard.press("Enter");const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
      await detail.locator("#reDropDown").click();const repeat=detail.locator(".repeating-event-dropdown.show");
      await repeat.locator("#task-repeat-frequency").click();await repeat.getByRole("option",{name:"Daily",exact:true}).click();
      await repeat.getByRole("button",{name:"Done",exact:true}).click();
      if(scenario!=="futureAddition"){
        await page.locator("#taskCompletionSaveError.show").waitFor({state:"visible"});
        await expectDate(page,today,r=>r.rules.length===0&&r.rows.some(t=>t.text===title&&!t.repeatingEvent)&&Object.keys(r.markers).length===0);
        assert.equal((await readDate(page,tomorrow)).rows.length,0);
        await repeat.waitFor({state:"visible"});
        const retry=repeat.getByRole("button",{name:"Done",exact:true});
        assert.equal(await retry.isEnabled(),true);
        await page.evaluate(()=>{window.allowRecurrenceRetry=true});
        await retry.click();await repeat.waitFor({state:"hidden"});
        await expectDate(page,today,r=>r.rules.length===1&&r.rows.some(t=>t.text===title&&t.repeatingEvent&&r.markers[t.repeatingEvent]));
        await tomorrowOf(page).getByText(title,{exact:true}).waitFor();
        await expectDate(page,tomorrow,r=>r.rows.length===1&&r.rows.some(t=>t.text===title&&t.repeatingEvent&&r.markers[t.repeatingEvent]));
        await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
        await page.reload();await day.getByText(title,{exact:true}).waitFor();await tomorrowOf(page).getByText(title,{exact:true}).waitFor();
        await tomorrowOf(page).locator(".loading-spinner").waitFor({state:"hidden"});
        assert.equal(await tomorrowOf(page).getByText(title,{exact:true}).count(),1);
        assert.deepEqual(errors,[]);console.log("RECURRENCE GENERATION SAFETY PASS",engine,scenario);
        continue;
      }
      await repeat.waitFor({state:"hidden"});
      await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
      await tomorrowOf(page).getByText(title,{exact:true}).waitFor();await tomorrowOf(page).getByText(unseen,{exact:true}).waitFor();
      const result=await expectDate(page,tomorrow,r=>r.rows.length===2&&r.rows.some(t=>t.text===unseen&&!t.repeatingEvent)&&r.rows.some(t=>t.text===title&&t.repeatingEvent&&r.markers[t.repeatingEvent]));
      assert.equal(result.rules.length,1);
      await page.reload();await tomorrowOf(page).getByText(unseen,{exact:true}).waitFor();await tomorrowOf(page).getByText(title,{exact:true}).waitFor();
      await tomorrowOf(page).locator(".loading-spinner").waitFor({state:"hidden"});
      await expectDate(page,tomorrow,r=>r.rows.length===2&&r.rows.filter(t=>t.text===title).length===1);
      assert.equal(await tomorrowOf(page).getByText(title,{exact:true}).count(),1);

      // The first tab now has the rule cached. Remove it in another tab,
      // then navigate the stale first tab to a date never generated before.
      const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));await other.goto(page.url());
      await other.locator('.desktop-planner .side-bar [data-bs-target="#RecurrentEventsModal"]').click();
      const manager=other.locator("#RecurrentEventsModal");await manager.getByText(title,{exact:true}).waitFor();
      await manager.locator("tr").filter({hasText:title}).locator(".bi-trash").click();
      const confirm=other.locator("#removeReModal");await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});
      await manager.locator(".recurring-empty").waitFor();await other.close();await page.bringToFront();
      const later=new Date(Date.UTC(currentDate.getUTCFullYear(),currentDate.getUTCMonth()+1,15,12));
      const laterId=later.toISOString().slice(0,10).replaceAll("-","");
      const laterKey=[later.getUTCFullYear(),later.getUTCMonth()+1,later.getUTCDate()].join("-");
      await desktop.locator(".side-bar .planner-date-trigger").click();const picker=page.locator("#sidebar-date-popup");
      await picker.waitFor({state:"visible"});await picker.locator(".planner-date-header button").last().click();
      await picker.locator('[data-day="'+laterKey+'"]').click();await picker.waitFor({state:"hidden"});
      const future=page.locator("#list"+laterId);await future.waitFor();await future.locator(".loading-spinner").waitFor({state:"hidden"});
      assert.equal(await future.getByText(title,{exact:true}).count(),0);
      const fresh=await readDate(page,laterId);
      assert.deepEqual(fresh.rules,[]);assert.equal(fresh.rows.some(t=>t.text===title),false);
      await add(future,"Independent later task");
      await expectDate(page,laterId,r=>r.rows.length===1&&r.rows[0].text==="Independent later task");
      assert.deepEqual(errors,[]);console.log("RECURRENCE GENERATION SAFETY PASS",engine,scenario);
    }finally{await ctx.close();}
  }
}
module.exports={reviewRecurrenceGeneration};
if(require.main===module){
  const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
  const engine=process.env.BROWSER_ENGINE||"chromium";
  (async()=>{const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
    try{await reviewRecurrenceGeneration(browser,engine)}finally{await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1});
}
