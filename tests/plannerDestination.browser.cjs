const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button"),form=page.locator(".quick-add");
  const longName="LongDestination"+"abcdefghijklmnop".repeat(6),taskName="Destination task";
  await mobile.locator(".phone-add").waitFor();
  async function tab(index){
   const toggle=mobile.locator(".phone-dock-toggle");
   if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
   await tabs.nth(index).click();
  }
  await tab(2);
  await mobile.locator(".phone-new-list").click();
  await mobile.locator("#phone-draft").fill(longName);await mobile.locator(".phone-save").click();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  await tab(0);
  await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill(taskName);
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  const row=mobile.locator(".phone-task-detail").filter({hasText:taskName});
  await row.click();const modal=page.locator("#toDoModal");await modal.waitFor({state:"visible"});
  await modal.locator(".task-add-subtask").click();await modal.locator("#new-sub-task").fill("Keep this child");
  await modal.locator("#new-sub-task").press("Enter");await modal.getByText("Keep this child",{exact:true}).waitFor();
  await modal.locator("#new-sub-task").fill("Pending child travels with task");
  const schedule=modal.locator(".task-schedule-summary .task-section-trigger"),picker=modal.locator("#task-destination"),list=modal.locator("#task-destination-options");
  async function openSchedule(){
   if(await schedule.getAttribute("aria-expanded")==="false")await schedule.click();
   await picker.waitFor({state:"visible"});
  }
  async function moveToLongList(){
   await openSchedule();await picker.focus();await page.keyboard.press("ArrowDown");
   await list.waitFor({state:"visible"});
   await page.keyboard.type("LongDestination");
   const option=list.getByRole("option",{name:longName,exact:true});
   await page.waitForFunction(el=>document.activeElement===el,await option.elementHandle());
   const rect=await option.boundingBox();assert.ok(rect.height>=44&&rect.x>=-1&&rect.x+rect.width<=321,JSON.stringify(rect));
   await page.keyboard.press("Enter");
   await schedule.getByText(longName,{exact:true}).waitFor();
   assert.ok(await modal.locator(".modal-body").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await moveToLongList();await modal.getByText("Pending child travels with task",{exact:true}).waitFor();
  const undo=page.locator(".task-undo-notice .task-undo-apply");await undo.waitFor({state:"visible"});await undo.click();
  await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
  await row.waitFor({state:"attached"});
  await modal.getByText("Pending child travels with task",{exact:true}).waitFor();
  assert.equal(await schedule.getByText(longName,{exact:true}).count(),0);
  await moveToLongList();
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await row.waitFor({state:"detached"});
  const dismiss=page.locator(".task-undo-notice .task-undo-close");if(await dismiss.isVisible())await dismiss.click();
  await tab(2);
  const card=mobile.locator(".phone-list-card").filter({hasText:longName});
  if(await card.isVisible()) await card.click();
  await mobile.locator(".phone-section-title h2").getByText(longName,{exact:true}).waitFor();
  assert.equal(await row.count(),1);await row.click();await modal.waitFor({state:"visible"});
  await modal.getByText("Keep this child",{exact:true}).waitFor();
  await openSchedule();
  await picker.focus();await page.keyboard.press("ArrowDown");await list.waitFor({state:"visible"});
  await page.keyboard.press("Home");await page.keyboard.press("Enter");
  // Choosing the calendar is not itself a move.
  await schedule.getByText(longName,{exact:true}).waitFor();
  await modal.locator(".todo-list-selector .planner-date-trigger").click();
  await modal.locator("#task-date-popup").getByRole("button",{name:"Today",exact:true}).click();
  await page.waitForFunction(name=>!document.querySelector(".task-schedule-summary")?.textContent.includes(name),longName);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await row.waitFor({state:"detached"});
  if(await dismiss.isVisible())await dismiss.click();
  await tab(0);await row.waitFor();assert.equal(await row.count(),1);
  await page.reload();await mobile.locator(".phone-add").waitFor();await tab(0);
  assert.equal(await row.count(),1);await row.click();await modal.waitFor({state:"visible"});
  await modal.getByText("Keep this child",{exact:true}).waitFor();
  await modal.getByText("Pending child travels with task",{exact:true}).waitFor();
  // Common rescheduling is now one tap after expanding Schedule.
  await openSchedule();
  const presets=modal.locator(".task-quick-dates");
  const today=presets.getByRole("button",{name:"Move to today"}),tomorrow=presets.getByRole("button",{name:"Move to tomorrow"});
  assert.equal(await today.getAttribute("aria-disabled"),"true");
  assert.ok((await tomorrow.boundingBox()).height>=44);
  await page.evaluate(()=>{
    const old=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      if(this.name==="todo_lists"&&key==="20270101"&&Array.isArray(value)&&value.some(x=>x.text==="Destination task")){
        IDBObjectStore.prototype.put=old;
        throw new DOMException("Injected move failure","QuotaExceededError");
      }
      return old.call(this,value,key);
    };
  });
  await tomorrow.tap();
  await modal.getByRole("alert").waitFor();
  assert.equal(await today.getAttribute("aria-disabled"),"true");
  assert.equal(await row.count(),1);
  await tomorrow.evaluate(button=>{button.click();button.click();});
  await page.waitForFunction(()=>document.querySelector(".task-quick-date:last-child")?.getAttribute("aria-disabled")==="true");
  assert.equal(await row.count(),0);
  await modal.getByText("Keep this child",{exact:true}).waitFor();
  await undo.waitFor({state:"visible"});await undo.click();
  await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
  await row.waitFor({state:"attached"});
  await page.waitForFunction(()=>document.querySelector(".task-quick-date:first-child")?.getAttribute("aria-disabled")==="true");
  // A list task can also be rescheduled without first selecting Calendar.
  await moveToLongList();
  await tomorrow.tap();
  await page.waitForFunction(()=>document.querySelector(".task-quick-date:last-child")?.getAttribute("aria-disabled")==="true");
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  const saved=await page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{return (await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})).flat().filter(t=>t.text==="Destination task");}
    finally{db.close();}
  });
  assert.equal(saved.length,1);assert.equal(saved[0].listId,"20270101");assert.equal(saved[0].subTaskList.length,2);
  await page.reload();await mobile.locator(".phone-add").waitFor();await tab(1);
  const week=mobile.locator(".phone-week");
  await week.locator('[data-week-day="20270101"]').click();
  await row.waitFor();assert.equal(await row.count(),1);
  console.log("320px quick date move crosses year, rollback/retry, rapid double activation, undo, custom list move and persisted subtask identity passed.");
  assert.deepEqual(errors,[]);
  console.log("320px long list destination keyboard selection, wrap, transactional move/undo, calendar choice without move, move back and reload passed.");
  await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
