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
  await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
  await page.locator('#app-container[data-background-family="m3e"]').waitFor();
  for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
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
  // The phone detail shares the list-first visual language: circular
  // completion controls, aligned icon columns, section count, and touch hits.
  const stepCount=modal.locator(".task-subtasks-progress");
  assert.equal(await stepCount.innerText(),"0/2");
  for(const viewport of [{width:320,height:800},{width:390,height:840},{width:667,height:375}]){
    await page.setViewportSize(viewport);
    await modal.locator(".task-title-display").waitFor();
    const layout=await modal.evaluate(el=>{
      const box=s=>el.querySelector(s).getBoundingClientRect(),style=s=>getComputedStyle(el.querySelector(s)),
        center=s=>{const r=box(s);return r.left+r.width/2};
      return {title:parseFloat(style(".task-title-display").fontSize),
        parentRadius:style("#todo-header").borderRadius,childRadius:style(".task-subtask-check").borderRadius,
        parent:box(".task-completion"),child:box(".task-subtask-hit"),
        schedule:box(".task-schedule-summary button"),notes:box(".task-note-summary"),
        icons:[center("#todo-header"),center(".task-subtask-check"),center(".task-schedule-summary .bi-calendar3"),center(".task-note-summary .bi-journal-text")],
        width:el.querySelector(".modal-body").clientWidth,scroll:el.querySelector(".modal-body").scrollWidth};
    });
    assert.ok(layout.title>=21&&layout.parentRadius==="50%"&&layout.childRadius==="50%"&&layout.parent.width>=44&&layout.parent.height>=44&&layout.child.width>=44&&layout.child.height>=44&&layout.schedule.height>=44&&layout.notes.height>=44&&layout.scroll<=layout.width+1,JSON.stringify(layout));
    assert.ok(Math.max(...layout.icons)-Math.min(...layout.icons)<=2,JSON.stringify(layout.icons));
  }
  await page.setViewportSize({width:320,height:800});
  const child=modal.locator(".task-subtask-row").filter({hasText:"Keep this child"});
  await child.locator(".task-subtask-hit").tap();
  await page.waitForFunction(el=>el.textContent.trim()==="1/2",await stepCount.elementHandle());
  await child.locator(".task-subtask-hit").tap();
  await page.waitForFunction(el=>el.textContent.trim()==="0/2",await stepCount.elementHandle());
  // Common rescheduling is now one tap after expanding Schedule.
  await openSchedule();
  assert.ok(await picker.locator(".planner-select-leading").isVisible());
  assert.equal(await picker.locator(".planner-select-leading").getAttribute("aria-hidden"),"true");
  console.log("320/390 portrait and 667x375 landscape detail: aligned round checkboxes, 44px hits, live step count and destination icon passed.");
  // A mobile keyboard can shrink only visualViewport while leaving the
  // layout media queries unchanged. Calendar and time must use the editor
  // body's scroll area instead of overlaying/clipping its lower controls.
  const dateTrigger=modal.locator(".todo-list-selector .planner-date-trigger"),
    calendar=modal.locator("#task-date-popup"),timeTrigger=modal.locator("#task-time-field"),
    timePicker=modal.locator("#task-time-field-chooser");
  const viewport=async(height,offsetTop)=>page.evaluate(({height,offsetTop})=>{
    const vv=window.visualViewport;
    for(const [key,value] of Object.entries({height,offsetTop,scale:1}))Object.defineProperty(vv,key,{configurable:true,value});
    vv.dispatchEvent(new Event("resize"));
  },{height,offsetTop});
  const visibleFocus=async()=>{
    try {await page.waitForFunction(()=>{
      const body=document.querySelector("#toDoModal .modal-body"),field=document.activeElement;
      const a=body.getBoundingClientRect(),b=field.getBoundingClientRect();
      return body.contains(field)&&b.top>=a.top-1&&b.bottom<=a.bottom+1;
    },null,{timeout:5000});}
    catch(error){console.log("Schedule focus diagnostic",await page.evaluate(()=>{
      const body=document.querySelector("#toDoModal .modal-body"),field=document.activeElement,
        r=field.getBoundingClientRect(),a=body.getBoundingClientRect();
      return {field:field.outerHTML.slice(0,250),fieldTop:r.top,fieldBottom:r.bottom,bodyTop:a.top,bodyBottom:a.bottom,scroll:body.scrollTop,scrollHeight:body.scrollHeight,clientHeight:body.clientHeight};
    }));throw error;}
  };
  await modal.locator(".task-title-display").click();
  await modal.locator("#task-title-field").fill(taskName);
  await viewport(252,38);await visibleFocus();
  await dateTrigger.tap();await calendar.waitFor({state:"visible"});
  await page.waitForFunction(()=>{
    const p=document.querySelector("#task-date-popup"),t=document.querySelector("#task-time-field"),body=p.closest(".modal-body");
    const a=p.getBoundingClientRect(),b=t.getBoundingClientRect(),c=body.getBoundingClientRect();
    return getComputedStyle(p).position==="relative"&&a.bottom<=b.top&&a.left>=c.left&&a.right<=c.right&&body.scrollWidth<=body.clientWidth+1;
  });
  await visibleFocus();
  await page.keyboard.press("PageUp");await visibleFocus();
  const footer=calendar.getByRole("button",{name:"Today",exact:true});
  await footer.evaluate(el=>el.focus({preventScroll:true}));await visibleFocus();
  await page.keyboard.press("Escape");await calendar.waitFor({state:"hidden"});await visibleFocus();
  assert.ok(await modal.isVisible());
  // Reopening must also keep the selected last-week date in view. Check
  // repeatedly so delayed in-flow entry/retirement cannot defeat focus.
  for(let i=0;i<3;i++){
    await dateTrigger.tap();await calendar.waitFor({state:"visible"});await visibleFocus();
    await page.keyboard.press("Escape");await calendar.waitFor({state:"hidden"});await visibleFocus();
  }
  await timeTrigger.tap();await timePicker.waitFor({state:"visible"});
  const manual=timePicker.locator("input");
  await manual.fill("23:59");await visibleFocus();
  const wheelHeight=await timePicker.locator(".time-options").first().evaluate(el=>el.getBoundingClientRect().height);
  assert.ok(wheelHeight>=88&&wheelHeight<=100,wheelHeight);
  const apply=timePicker.locator(".time-footer button");
  await apply.evaluate(el=>el.focus({preventScroll:true}));await visibleFocus();
  await page.keyboard.press("Escape");await timePicker.waitFor({state:"hidden"});await visibleFocus();
  assert.match(await timeTrigger.innerText(),/--:--/);
  await page.evaluate(()=>{const vv=window.visualViewport;for(const k of ["height","offsetTop","scale"])delete vv[k];vv.dispatchEvent(new Event("resize"));});
  await page.waitForFunction(()=>Math.abs(document.querySelector("#toDoModal").getBoundingClientRect().bottom-innerHeight)<=2);
  // A real landscape resize uses the same in-flow date layout.
  await page.setViewportSize({width:667,height:375});
  await dateTrigger.click();await calendar.waitFor({state:"visible"});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector("#task-date-popup")).position==="relative");
  await footer.click();await calendar.waitFor({state:"hidden"});
  await page.setViewportSize({width:320,height:800});
  console.log("Mobile schedule with shifted 252px visual viewport: calendar in flow, date/footer focus, short time wheels, Escape and landscape selection passed.");
  // The live picker must not be re-created when crossing the mobile
  // breakpoint: the user can rotate/resize while their time is unconfirmed.
  await timeTrigger.click();await manual.waitFor();await manual.fill("23:47");
  const liveInput=await manual.elementHandle();
  for(const size of [{width:1440,height:850},{width:320,height:800}]) {
    await page.setViewportSize(size);
    await page.waitForFunction(narrow=>document.querySelector("#toDoModal").classList.contains("narrow-task")===narrow,size.width===320);
    await manual.waitFor({state:"visible"});
    assert.equal(await manual.inputValue(),"23:47");
    assert.equal(await manual.evaluate((el,original)=>el===original,liveInput),true);
    assert.equal(await manual.evaluate(el=>document.activeElement===el),true);
    assert.deepEqual(await timePicker.locator('[role=option][aria-selected=true]').allTextContents(),["23","47"]);
  }
  await page.keyboard.press("Escape");await timePicker.waitFor({state:"hidden"});
  assert.match(await timeTrigger.innerText(),/--:--/,"resizing must not implicitly save an unconfirmed time");
  console.log("Unapplied time and live focus survive phone-to-desktop round trip; Escape still cancels.");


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
  // A desktop drawer initially has no mobile Schedule-expanded state. A
  // visible time editor must survive conversion to the modal and back.
  const wide=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
  try {
    const p=await wide.newPage(),wideErrors=[];p.on("pageerror",e=>wideErrors.push(e.message));
    await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const day=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),title="Responsive time draft";
    await day.locator(".new-todo-input").fill(title);await day.locator(".new-todo-input").press("Enter");await day.getByText(title,{exact:true}).waitFor();
    const dots=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");await dots.focus();await p.keyboard.press("Enter");
    const m=p.locator("#toDoModal"),time=m.locator("#task-time-field"),wheel=m.locator("#task-time-field-chooser"),input=wheel.locator("input");
    await m.waitFor({state:"visible"});await time.click();await input.fill("05:36");const original=await input.elementHandle();
    await p.setViewportSize({width:390,height:840});
    await m.locator(":scope.narrow-task.show").waitFor();
    await input.waitFor({state:"visible"});await p.waitForFunction(()=>document.activeElement?.id==="task-time-field-chooser-manual");
    await p.waitForTimeout(350); // Bootstrap's final modal focus activation
    assert.equal(await input.evaluate((el,old)=>el===old&&document.activeElement===el,original),true);
    assert.equal(await input.inputValue(),"05:36");
    assert.deepEqual(await wheel.locator('[role=option][aria-selected=true]').allTextContents(),["05","36"]);
    await p.setViewportSize({width:1440,height:850});await p.waitForFunction(()=>!document.querySelector("#toDoModal").classList.contains("narrow-task"));
    assert.equal(await input.inputValue(),"05:36");
    await wheel.locator(".time-footer button").click();await wheel.waitFor({state:"hidden"});
    assert.equal((await time.innerText()).trim(),"05:36");
    await m.locator(".task-details-close").click();await m.waitFor({state:"hidden"});
    await p.reload();await day.getByText(title,{exact:true}).waitFor();await dots.focus();await p.keyboard.press("Enter");await m.waitFor({state:"visible"});
    assert.equal((await time.innerText()).trim(),"05:36");
    // The same responsive Schedule transition must preserve a calendar
    // page already being explored, not reset the selection to today.
    const calendar=m.locator("#task-date-popup"),calendarTrigger=m.locator(".todo-list-selector .planner-date-trigger");
    await calendarTrigger.click();await calendar.waitFor({state:"visible"});
    await calendar.getByRole("button",{name:"Next period"}).click();
    const month=await calendar.locator(".planner-date-heading").innerText(),activeDay=calendar.locator('.planner-date-grid button[tabindex="0"]:not(:disabled)');
    await activeDay.focus();const dayValue=await activeDay.getAttribute("data-day");
    await p.setViewportSize({width:390,height:840});await m.locator(":scope.narrow-task.show").waitFor();
    await calendar.waitFor({state:"visible"});await p.waitForTimeout(350);
    assert.equal(await calendar.locator(".planner-date-heading").innerText(),month);
    assert.equal(await p.evaluate(()=>document.activeElement?.dataset.day),dayValue);
    await p.setViewportSize({width:1440,height:850});await p.waitForFunction(()=>!document.querySelector("#toDoModal").classList.contains("narrow-task"));
    assert.equal(await calendar.locator(".planner-date-heading").innerText(),month);
    await p.keyboard.press("Escape");await calendar.waitFor({state:"hidden"});assert.ok(await m.isVisible());
    // A short desktop window must keep the calendar within the actual
    // scrollable editor, not leave its last week beyond the viewport.
    await p.setViewportSize({width:701,height:400});
    await calendarTrigger.click();await calendar.waitFor({state:"visible"});
    await p.waitForFunction(el=>{const r=el.getBoundingClientRect(),b=el.closest(".modal-body").getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=Math.min(innerHeight,b.bottom)+1&&r.left>=0&&r.right<=innerWidth;},await calendar.elementHandle());
    const todayButton=calendar.getByRole("button",{name:"Today",exact:true});
    await calendar.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await todayButton.scrollIntoViewIfNeeded();
    assert.equal(await todayButton.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
    await todayButton.click();await calendar.waitFor({state:"hidden"});
    await m.locator(".task-details-close").click();await m.waitFor({state:"hidden"});
    const rail=p.locator(".desktop-planner .side-bar .planner-date-trigger"),railCalendar=p.locator("#sidebar-date-popup");
    await rail.click();await railCalendar.waitFor({state:"visible"});
    await p.waitForFunction(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;},await railCalendar.elementHandle());
    const footer=railCalendar.getByRole("button",{name:"Today",exact:true});
    await footer.scrollIntoViewIfNeeded();
    assert.equal(await footer.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
    await p.keyboard.press("Escape");await railCalendar.waitFor({state:"hidden"});
    console.log("Short desktop calendar stays within viewport and editor; footer remains reachable.");
    // After the anchor scrolls completely away, the fitted overlay must
    // dismiss rather than pinning itself over the unrelated notes/children.
    await p.setViewportSize({width:1440,height:700});
    await dots.focus();await p.keyboard.press("Enter");await m.waitFor({state:"visible"});
    const child=m.locator("#new-sub-task"),body=m.locator(".modal-body");
    for(let i=0;i<14;i++){const text="Calendar scroll child "+i;await child.fill(text);await child.press("Enter");await m.getByText(text,{exact:true}).waitFor();}
    await body.evaluate(el=>el.scrollTop=0);await calendarTrigger.click();await calendar.waitFor({state:"visible"});
    const beforeScroll=await calendarTrigger.innerText();
    await body.evaluate(el=>el.scrollTop=el.scrollHeight);
    await p.waitForFunction(el=>{const r=el.getBoundingClientRect(),b=el.closest(".modal-body").getBoundingClientRect();return r.bottom<=b.top||r.top>=b.bottom;},await calendarTrigger.elementHandle());
    await calendar.waitFor({state:"hidden"});
    assert.equal(await calendarTrigger.innerText(),beforeScroll);
    assert.equal(await m.locator(".task-subtask-row").count(),14);
    await body.evaluate(el=>el.scrollTop=0);await calendarTrigger.click();await calendar.waitFor({state:"visible"});await p.keyboard.press("Escape");await calendar.waitFor({state:"hidden"});
    assert.ok(await m.isVisible());
    console.log("Calendar retires when its anchor scrolls offscreen and reopens without changing the task.");
    assert.deepEqual(wideErrors,[]);
    console.log("Desktop-first time and calendar input survive modal conversion, retain focus and page; only Apply saves the chosen time.");
  } finally {await wide.close();}
  await require("./plannerCalendarZoom.browser.cjs").reviewCalendarZoom(browser,"chromium");
  await require("./plannerSelectZoom.browser.cjs").reviewSelectZoom(browser,"chromium");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
