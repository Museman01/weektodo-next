const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(), errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add");
  await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(0).click();
  await mobile.locator(".phone-add").click();
  assert.equal(await form.locator("#quick-add-destination").getAttribute("data-selected-value"),"date:");
  await form.locator("#quick-add-title").fill("CustomRepeatTest");
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  await mobile.getByRole("button",{name:"Details for CustomRepeatTest",exact:true}).click();
  const modal=page.locator("#toDoModal");
  await modal.waitFor({state:"visible"});
  await modal.locator(".task-title-display").getByText("CustomRepeatTest",{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
  async function openRepeat() {
    await modal.locator("#btnTaskOptionMenu").click();
    await modal.locator(".dropdown-menu.show").getByText("Recurring tasks",{exact:true}).click({timeout:10000}).catch(async e=>{console.log("Task menu state",await modal.innerText(),errors);throw e;});
    const panel=modal.locator(".task-extra-panel");
    await panel.waitFor({state:"visible"});return panel;
  }
  const panel=await openRepeat();
  await panel.locator("#task-repeat-frequency").click();
  await panel.getByRole("option",{name:"Custom Weekdays",exact:true}).click();
  const done=panel.getByRole("button",{name:"Done",exact:true});
  assert.equal(await done.isDisabled(),true);
  const weekdayError=panel.locator("#repeat-weekday-error");
  await weekdayError.waitFor();
  assert.equal(await weekdayError.textContent(),"Choose at least one weekday.");
  const weekdayGroup=panel.locator(".weekDays-selector");
  assert.equal(await weekdayGroup.getAttribute("aria-invalid"),"true");
  assert.equal(await weekdayGroup.getAttribute("aria-describedby"),"repeat-weekday-error");
  const tue=panel.getByRole("checkbox",{name:"Tuesday",exact:true}),thu=panel.getByRole("checkbox",{name:"Thursday",exact:true});
  await tue.focus();await page.keyboard.press("Space");assert.ok(await tue.isChecked());
  await thu.focus();await page.keyboard.press("Space");assert.ok(await thu.isChecked());
  assert.equal(await weekdayError.count(),0);
  assert.equal(await weekdayGroup.getAttribute("aria-invalid"),null);
  assert.equal(await done.isEnabled(),true);
  const sizes=await panel.locator(".weekday-grid label").evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height,right:n.getBoundingClientRect().right})));
  assert.equal(sizes.length,7);
  assert.ok(sizes.every(r=>r.h>=44&&r.w>=40&&r.right<=321),JSON.stringify(sizes));
  const interval=panel.locator("#repeat-interval");
  await page.setViewportSize({width:667,height:375});
  await interval.fill("0");assert.ok(await done.isDisabled());
  const intervalError=panel.locator("#repeat-interval-error");
  assert.equal(await interval.getAttribute("aria-invalid"),"true");
  assert.equal(await interval.getAttribute("aria-describedby"),"repeat-interval-error");
  assert.equal(await intervalError.getAttribute("role"),"alert");
  assert.equal(await intervalError.textContent(),"Enter a positive whole-number interval.");
  const gap=await interval.evaluate(el=>document.getElementById("repeat-interval-error").getBoundingClientRect().top-el.getBoundingClientRect().bottom);
  assert.ok(gap>=0&&gap<=12,"interval error directly follows field: "+gap);
  await interval.fill("1");assert.ok(await done.isEnabled());
  assert.equal(await interval.getAttribute("aria-invalid"),null);
  assert.equal(await interval.getAttribute("aria-describedby"),null);
  assert.equal(await intervalError.count(),0);
  await page.setViewportSize({width:320,height:800});
  await panel.locator("#task-repeat-end").click();
  await panel.getByRole("option",{name:"Occurrences",exact:true}).click();
  const count=panel.getByRole("spinbutton",{name:"Occurrences",exact:true});
  await count.fill("0");assert.ok(await done.isDisabled());
  assert.equal(await count.getAttribute("aria-invalid"),"true");
  assert.equal(await count.getAttribute("aria-describedby"),"repeat-count-error");
  assert.equal(await panel.locator("#repeat-count-error").getAttribute("role"),"alert");
  await count.fill("3");assert.ok(await done.isEnabled());
  assert.equal(await count.getAttribute("aria-invalid"),null);
  assert.equal(await panel.locator("#repeat-count-error").count(),0);
  await done.click();await panel.waitFor({state:"hidden"});
  const saved=await openRepeat();
  assert.ok(await saved.getByRole("checkbox",{name:"Tuesday",exact:true}).isChecked());
  assert.ok(await saved.getByRole("checkbox",{name:"Thursday",exact:true}).isChecked());
  assert.ok(await saved.getByRole("checkbox",{name:"Monday",exact:true}).isDisabled());
  assert.ok(!(await saved.getByRole("checkbox",{name:"Monday",exact:true}).isChecked()));
  await saved.locator(".task-extra-heading button").click();await saved.waitFor({state:"hidden"});
  // A real recurring task with several properties should still read like a
  // task, not a cluster of competing badges. Use actual editors, not DOM mocks.
  const title="整理本周会议纪要并核对各项任务进度"+"UnbrokenTitle".repeat(5);
  await modal.locator(".task-title-display").click();
  await modal.locator("#task-title-field").fill(title);await modal.locator("#task-title-field").press("Enter");
  await modal.locator(".task-note-summary").click();
  const note=modal.locator("#task-note-field");
  await note.fill("周五核对数据");await note.press("Control+Enter");await note.waitFor({state:"hidden"});
  await modal.locator(".task-add-subtask").click();
  const child=modal.locator("#new-sub-task");
  await child.fill("First step");await child.press("Enter");
  await child.fill("Second step");await child.press("Enter");
  await modal.locator(".new-sub-task").getByRole("button",{name:"Done",exact:true}).click();
  await modal.locator(".sub-task").filter({hasText:"First step"}).locator("label.task-subtask-hit").click();
  await modal.locator(".task-schedule-summary button").click();
  await modal.locator("#task-time-field").click();
  const time=modal.locator("#task-time-field-chooser input");
  await time.fill("09:30");await time.press("Enter");
  await modal.locator("#task-time-field-chooser").waitFor({state:"hidden"});
  await modal.locator(".task-alarm-button").click();
  await modal.locator("#btnTaskOptionMenu").click();
  await modal.getByRole("menuitem",{name:"Color",exact:true}).click();
  await modal.locator(".task-palette").getByRole("button",{name:"#06b6d4",exact:true}).click();
  await modal.locator(".task-extra-panel").waitFor({state:"hidden"});
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  const row=mobile.locator(".phone-task").filter({hasText:title}),
    detail=row.locator(".phone-task-detail"),meta=row.locator(".task-card-meta");
  await row.waitFor();
  assert.ok(await meta.locator(".task-card-color").isVisible());
  assert.equal(await meta.locator(".task-card-meta-part").count(),5);
  assert.match(await detail.getAttribute("aria-description"),/Time: 09:30.*1 of 2 subtasks complete.*Reminder set.*Recurring task.*Has notes/);
  for(const viewport of [{width:320,height:800},{width:390,height:840},{width:667,height:375}]){
    await page.setViewportSize(viewport);
    const layout=await row.evaluate(el=>{
      const r=el.getBoundingClientRect(),check=el.querySelector(".phone-check").getBoundingClientRect(),
        detail=el.querySelector(".phone-task-detail"),b=detail.getBoundingClientRect(),heading=detail.querySelector(".task-title-ink"),
        title=heading.getBoundingClientRect(),meta=el.querySelector(".task-card-meta"),m=meta.getBoundingClientRect(),
        end=el.querySelector(".phone-task-chevron").getBoundingClientRect();
      return {rowRight:r.right,viewport:innerWidth,checkWidth:check.width,checkRight:check.right,detailLeft:b.left,detailRight:b.right,
        detailHeight:b.height,titleBottom:title.bottom,metaTop:m.top,metaSize:parseFloat(getComputedStyle(meta).fontSize),
        titleSize:parseFloat(getComputedStyle(heading).fontSize),endLeft:end.left,overflow:detail.scrollWidth-detail.clientWidth,
        partsFit:[...meta.children].every(part=>{const p=part.getBoundingClientRect();return p.left>=b.left-1&&p.right<=b.right+1&&p.bottom<=m.bottom+1})};
    });
    assert.ok(layout.rowRight<=layout.viewport+1&&layout.checkWidth>=44&&layout.detailHeight>=44&&layout.checkRight<=layout.detailLeft&&
      layout.detailRight<=layout.endLeft+1&&layout.metaTop>=layout.titleBottom-1&&layout.titleSize===16&&layout.metaSize===12&&
      layout.overflow<=1&&layout.partsFit,JSON.stringify(layout));
  }
  await page.setViewportSize({width:320,height:800});
  await row.locator(".phone-check input").check();
  await mobile.locator(".phone-completed .phone-task").filter({hasText:title}).waitFor();
  assert.equal(await row.locator(".task-title-ink--done").count(),1);
  assert.equal(await row.locator(".task-card-meta-part").count(),5);
  await row.locator(".phone-check input").click();
  await mobile.locator(".phone-tasks > .phone-task-list .phone-task").filter({hasText:title}).waitFor();
  await detail.click();await modal.waitFor({state:"visible"});
  await modal.locator(".task-note-summary").click();await note.fill("   ");await note.press("Control+Enter");
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  assert.equal(await row.locator(".task-card-meta-part .bi-card-text").count(),0);
  assert.equal(await row.locator(".task-card-meta-part .bi-arrow-repeat").count(),1);
  console.log("320/390/667 recurring row: long Chinese and unbroken title, 16px/12px hierarchy, clock, steps, alarm, note, repeat, color, completion and note removal verified.");
  assert.deepEqual(errors,[]);
  console.log("Mobile recurring weekdays keyboard selection, 44px targets, invalid rules disabled and persisted custom schedule verified.");
  await context.close();
  // A new task with no saved recurrence must not inherit the unfinished
  // form of a previous task which also has no saved recurrence ID.
  const wide=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
  try {
    const p=await wide.newPage(),wideErrors=[];p.on("pageerror",e=>wideErrors.push(e.message));
    await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const m=p.locator("#toDoModal"),day=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input"),a="Repeat isolation A",b="Repeat isolation B";
    for(const title of [a,b]){await entry.fill(title);await entry.press("Enter");await day.getByText(title,{exact:true}).waitFor();}
    const form=m.locator(".repeating-event-dropdown"),frequency=form.locator("#task-repeat-frequency"),interval=form.locator("#repeat-interval"),end=form.locator("#task-repeat-end");
    const open=async title=>{
      const dots=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");await dots.focus();await p.keyboard.press("Enter");
      await p.waitForFunction(t=>document.querySelector("#task-title-field")?.value===t,title);
      await m.locator("#reDropDown").click();await form.locator(":scope.show").waitFor();
    };
    const close=async()=>{await m.locator(".task-details-close").click();await m.waitFor({state:"hidden"});};
    const choose=async(picker,label)=>{await picker.click();await form.getByRole("option",{name:label,exact:true}).click();};
    await open(a);await choose(frequency,"Days of Month");await form.locator(".day-of-month").fill("3,17,-1");await interval.fill("4");await choose(end,"Occurrences");await form.locator(".last-input").fill("5");
    await p.setViewportSize({width:701,height:400});
    await p.waitForFunction(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;},await form.elementHandle());
    const draftDone=form.getByRole("button",{name:"Done",exact:true});
    await draftDone.scrollIntoViewIfNeeded();
    assert.equal(await draftDone.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
    assert.equal(await form.locator(".last-input").inputValue(),"5");
    await p.setViewportSize({width:1440,height:850});
    await form.waitFor({state:"visible"});
    // Responsive replacement of the popup/inline editor must not discard an
    // unfinished recurrence, or accidentally persist it during the resize.
    await p.setViewportSize({width:390,height:840});
    const inline=m.locator(".task-extra-panel");
    await inline.waitFor({state:"visible"});
    await p.waitForFunction(()=>document.querySelector("#repeat-interval")?.value==="4");
    assert.equal(await inline.locator("#task-repeat-frequency").getAttribute("data-selected-value"),"6");
    assert.equal(await inline.locator(".day-of-month").inputValue(),"3,17,-1");
    assert.equal(await inline.locator(".last-input").inputValue(),"5");
    const mobileEnd=inline.locator("#task-repeat-end");
    await mobileEnd.click();await inline.getByRole("option",{name:"Until Date",exact:true}).click();
    await inline.locator("#repeat-until-date-trigger").click();
    let dateDialog=m.locator("#repeat-until-date-dialog");
    await dateDialog.waitFor({state:"visible"});await dateDialog.locator("input").fill("2030-03-");
    await dateDialog.locator("input").evaluate(el=>el.setSelectionRange(5,7));
    await p.setViewportSize({width:1440,height:850});
    await form.locator(":scope.show").waitFor();
    await dateDialog.waitFor({state:"visible"});
    await p.waitForFunction(()=>document.querySelector("#repeat-until-date-input")?.value==="2030-03-");
    await p.waitForFunction(()=>document.activeElement?.id==="repeat-until-date-input");
    assert.deepEqual(await dateDialog.locator("input").evaluate(el=>[el.selectionStart,el.selectionEnd]),[5,7]);
    assert.equal(await form.locator("#task-repeat-frequency").getAttribute("data-selected-value"),"6");
    assert.equal(await form.locator(".day-of-month").inputValue(),"3,17,-1");
    assert.equal(await form.locator("#repeat-interval").inputValue(),"4");
    assert.equal(await form.locator("#repeat-until-date-trigger").getAttribute("data-selected-value"),"");
    await dateDialog.locator("input").fill("2030-03-15");
    await dateDialog.locator("input").evaluate(el=>el.setSelectionRange(8,10));
    await p.setViewportSize({width:390,height:840});await inline.waitFor({state:"visible"});await dateDialog.waitFor({state:"visible"});
    await p.waitForFunction(()=>document.querySelector("#repeat-until-date-input")?.value==="2030-03-15");
    await p.waitForFunction(()=>document.activeElement?.id==="repeat-until-date-input");
    assert.deepEqual(await dateDialog.locator("input").evaluate(el=>[el.selectionStart,el.selectionEnd]),[8,10]);
    // Browsing the calendar is independent from the typed value. Neither
    // changing layout nor opening the month grid implicitly applies it.
    const calendar=dateDialog.locator(".planner-date-popover"),heading=calendar.locator(".planner-date-heading");
    await calendar.getByRole("button",{name:"Next period"}).click();
    await heading.click();
    const month=calendar.locator(".planner-date-periods button:not(:disabled)").nth(7);
    await month.focus();
    const period=await month.getAttribute("data-period"),browsed=await heading.innerText();
    await p.setViewportSize({width:1440,height:850});await form.locator(":scope.show").waitFor();await dateDialog.waitFor({state:"visible"});
    await p.waitForFunction(value=>document.activeElement?.dataset.period===value,period);
    assert.equal(await heading.innerText(),browsed);
    assert.equal(await dateDialog.locator("input").inputValue(),"2030-03-15");
    assert.equal(await form.locator("#repeat-until-date-trigger").getAttribute("data-selected-value"),"");
    await p.setViewportSize({width:390,height:840});await inline.waitFor({state:"visible"});await dateDialog.waitFor({state:"visible"});
    await p.waitForFunction(value=>document.activeElement?.dataset.period===value,period);
    assert.equal(await heading.innerText(),browsed);
    await dateDialog.getByRole("button",{name:"Done",exact:true}).click();await dateDialog.waitFor({state:"hidden"});
    assert.equal(await inline.locator("#repeat-until-date-trigger").getAttribute("data-selected-value"),"2030-03-15");
    await p.setViewportSize({width:1440,height:850});await form.locator(":scope.show").waitFor();
    assert.equal(await form.locator("#repeat-until-date-trigger").getAttribute("data-selected-value"),"2030-03-15");
    await close();await open(b);assert.equal(await frequency.getAttribute("data-selected-value"),"");assert.equal(await interval.count(),0);
    await choose(frequency,"Daily");await interval.fill("2");await choose(end,"Occurrences");await form.locator(".last-input").fill("2");
    await form.getByRole("button",{name:"Done",exact:true}).click();await form.waitFor({state:"hidden"});await close();
    await open(a);assert.equal(await frequency.getAttribute("data-selected-value"),"");assert.equal(await interval.count(),0);await close();
    await open(b);assert.equal(await interval.inputValue(),"2");assert.equal(await form.locator(".last-input").inputValue(),"2");assert.ok(await frequency.isDisabled());await close();
    const persisted=await p.evaluate(async()=>{
      const db=await new Promise((res,rej)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
      try{return (await new Promise((res,rej)=>{const q=db.transaction("todo_lists").objectStore("todo_lists").getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})).flat().filter(t=>t.text==="Repeat isolation A"||t.text==="Repeat isolation B");}finally{db.close();}
    });
    assert.equal(persisted.filter(t=>t.text===a).length,1);assert.equal(persisted.find(t=>t.text===a).repeatingEvent,null);
    assert.ok(persisted.filter(t=>t.text===b).length>0&&persisted.filter(t=>t.text===b).every(t=>!!t.repeatingEvent));assert.deepEqual(wideErrors,[]);
    console.log("Responsive recurrence draft, unconfirmed date, task isolation and explicit-save persistence verified.");
  } finally {await wide.close();}
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
