const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
  await page.locator('#app-container[data-background-family="m3e"]').waitFor();
  for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button"),quick=page.locator(".quick-add"),add=mobile.locator(".phone-add");
  await add.waitFor();await tabs.nth(0).click();
  for(let i=0;i<12;i++){
   await add.click();await quick.locator("#quick-add-title").fill("Task compact "+i);await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
   await mobile.getByText("Task compact "+i,{exact:true}).waitFor();
  }
  // Mobile must not construct the invisible desktop list/row trees. Keep
  // their loaders alive, then prove the same tasks reappear after widening
  // without losing the current day, task data, or desktop draft capability.
  const counts=()=>page.evaluate(()=>{
    const desktop=document.querySelector(".desktop-planner"),phone=document.querySelector(".phone-planner");
    return {total:document.querySelectorAll("*").length,desktopElements:desktop.querySelectorAll("*").length,
      desktopLists:desktop.querySelectorAll(".to-do-list-container").length,desktopRows:desktop.querySelectorAll(".inline-todo-item").length,
      phoneRows:phone?.querySelectorAll(".phone-task").length||0};
  });
  const narrow=await counts();
  assert.equal(narrow.desktopLists,0);assert.equal(narrow.desktopRows,0);assert.equal(narrow.phoneRows,12);
  await page.setViewportSize({width:1440,height:900});
  const desktop=page.locator(".desktop-planner");
  await desktop.locator(".inline-todo-item").filter({hasText:"Task compact 0"}).waitFor();
  const wide=await counts();
  assert.ok(wide.desktopLists>0&&wide.desktopRows>=12&&wide.desktopElements>narrow.desktopElements);
  await page.setViewportSize({width:390,height:800});
  await mobile.locator(".phone-task-detail").filter({hasText:"Task compact 0"}).waitFor();
  const restored=await counts();assert.equal(restored.desktopLists,0);assert.equal(restored.desktopRows,0);assert.equal(restored.phoneRows,12);
  console.log("Responsive render budget",JSON.stringify({narrow,wide,restored}));
  for(const width of [390,320]){
   await page.setViewportSize({width,height:800});await page.evaluate(()=>scrollTo(0,0));
   const toggle=mobile.locator(".phone-dock-toggle");
   if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
   await tabs.nth(0).click();
   const m=await mobile.evaluate(el=>{
    const box=s=>el.querySelector(s).getBoundingClientRect(),bottom=box(".phone-bottom");
    return {top:box(".phone-top").height,title:box(".phone-title").height,summary:box(".phone-summary").height,
      row:box(".phone-task").height,detail:box(".phone-task-detail").height,check:box(".phone-check").height,
      dock:bottom.height,visible:[...el.querySelectorAll(".phone-task")].filter(r=>r.getBoundingClientRect().bottom<=bottom.top).length,
      add:box(".phone-add").width,tab:box(".phone-dock-destinations button").width,tabHeight:box(".phone-dock-destinations button").height,
      addLeft:box(".phone-add").left, navRight:box(".phone-navigation").right, width:innerWidth};
   });
   console.log("Compact portrait",width,JSON.stringify(m));
   const syncIndicator=mobile.locator("#phone-sync-status-host .sync-indicator");await syncIndicator.waitFor();
   const titleAndSync=await mobile.locator(".phone-heading-row").evaluate(el=>{
     const t=el.querySelector(".phone-title").getBoundingClientRect(),s=el.querySelector(".sync-indicator").getBoundingClientRect(),r=el.getBoundingClientRect();
     return {height:r.height,overlap:Math.min(t.bottom,s.bottom)-Math.max(t.top,s.top),separate:t.right<=s.left+1,hit:s.height>=44,aria:el.querySelector(".sync-indicator").getAttribute("aria-label")};
   });
   assert.ok(titleAndSync.height<=65&&titleAndSync.overlap>0&&titleAndSync.separate&&titleAndSync.hit&&titleAndSync.aria,JSON.stringify(titleAndSync));
   const selectionLayout=async()=>mobile.locator(".phone-tasks").evaluate(el=>{
     const title=el.querySelector(".phone-section-title").getBoundingClientRect(),button=el.querySelector(".batch-start").getBoundingClientRect(),row=el.querySelector(".phone-task").getBoundingClientRect();
     return {separate:title.right<=button.left+1,overlap:Math.min(title.bottom,button.bottom)-Math.max(title.top,button.top),hit:button.height>=44&&button.width>=44,nextRow:row.top>=Math.max(title.bottom,button.bottom)-1};
   });
   const todaySelection=await selectionLayout();
   assert.ok(todaySelection.separate&&todaySelection.overlap>0&&todaySelection.hit&&todaySelection.nextRow,JSON.stringify(todaySelection));
   assert.ok(m.top<=54&&m.title<=55&&m.summary<=48&&m.title+m.summary<=100&&m.row<=55&&m.detail>=44&&m.check>=44&&m.dock<=72&&m.visible>=9&&m.add>=44&&m.tab>=44&&m.tabHeight>=44&&m.addLeft>=m.navRight,JSON.stringify(m));
   const appearance=await mobile.evaluate(el=>{
    const title=el.querySelector(".phone-title h1"),date=el.querySelector(".phone-kicker"),rows=el.querySelectorAll(".phone-task");
    const check=el.querySelector(".phone-check input[data-completion-index]"),cs=getComputedStyle(check);
    return {titleSize:parseFloat(getComputedStyle(title).fontSize),dateBelow:date.getBoundingClientRect().top>=title.getBoundingClientRect().bottom-1,
      circular:parseFloat(cs.borderRadius)>=50,custom:cs.appearance==="none",gap:parseFloat(getComputedStyle(el.querySelector(".phone-task-list")).rowGap),
      rowRadius:getComputedStyle(rows[1]).borderRadius};
   });
   assert.ok(appearance.titleSize>=28&&appearance.dateBelow&&appearance.circular&&appearance.custom,JSON.stringify(appearance));
   // The standard theme groups list rows; glass deliberately remains translucent.
   if(await page.locator("#app-container").getAttribute("data-background-family")!=="glass") assert.ok(appearance.gap===0&&appearance.rowRadius==="0px",JSON.stringify(appearance));
   await tabs.nth(1).click();
   await mobile.locator(".phone-week").waitFor();
   await mobile.locator(".phone-task").first().waitFor();
   const weekSelection=await selectionLayout();
   assert.ok(weekSelection.separate&&weekSelection.overlap>0&&weekSelection.hit&&weekSelection.nextRow,JSON.stringify(weekSelection));
   console.log("Compact selection entry",width,JSON.stringify({today:todaySelection,week:weekSelection}));
   if(width===320){
    await page.waitForFunction(()=>{
      const title=document.querySelector(".phone-brand span");
      return title&&document.querySelector(".phone-planner")?.dataset.phoneView==="week"&&title.getBoundingClientRect().height<=21&&title.scrollWidth<=title.clientWidth+1;
    });
    const heading=await mobile.locator(".phone-top").evaluate(el=>{
      const title=el.querySelector(".phone-brand span"),r=title.getBoundingClientRect(),
        actions=[...el.querySelectorAll(".phone-toolbar button")].map(b=>b.getBoundingClientRect());
      return {height:r.height,scroll:title.scrollWidth,client:title.clientWidth,hits:actions.every(b=>b.width>=44&&b.height>=44&&b.left>=0&&b.right<=innerWidth)};
    });
    assert.ok(heading.height<=21&&heading.scroll<=heading.client+1&&heading.hits,JSON.stringify(heading));
   }
   const week=await mobile.locator(".phone-week").evaluate(el=>({height:el.getBoundingClientRect().height,targets:[...el.querySelectorAll(".phone-week-grid button")].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}))}));
   console.log("Compact week",width,JSON.stringify(week));assert.ok(week.height<=155&&week.targets.every(t=>t.w>=43.8&&t.h>=44),JSON.stringify(week));
   await tabs.nth(0).click();
  }
  await tabs.nth(2).click();await mobile.locator(".phone-new-list").click();
  await mobile.locator("#phone-draft").fill("Compact list");await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  // Both scheduling actions fit compactly on a custom-list task and preserve
  // its list membership after Undo.
  await add.tap();await quick.locator("#quick-add-title").fill("Custom quick date");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
  const customTask=mobile.locator(".phone-task").filter({hasText:"Custom quick date"});
  await customTask.waitFor();
  const listSync=mobile.locator("#phone-sync-status-host .sync-indicator");
  await listSync.waitFor();
  const statusHost=await listSync.elementHandle();
  for(const width of [280,320,390]){
    await page.setViewportSize({width,height:800});await page.evaluate(()=>scrollTo(0,0));
    const header=await mobile.locator(".phone-header-stack").evaluate(el=>{
      const br=el.querySelector(".phone-brand span"),brand=br.getBoundingClientRect(),
        toolbar=el.querySelector(".phone-toolbar").getBoundingClientRect(),status=el.querySelector(".sync-indicator"),
        sync=status.getBoundingClientRect(),row=el.getBoundingClientRect(),title=document.querySelector(".phone-section-title").getBoundingClientRect();
      return {height:row.height,overlap:Math.min(toolbar.bottom,sync.bottom)-Math.max(toolbar.top,sync.top),
        separate:brand.right<=toolbar.left+1&&toolbar.right<=sync.left+1,hit:sync.height>=44&&sync.width>=44,
        brandFits:br.scrollWidth<=br.clientWidth+1,brandHeight:brand.height,titleGap:title.top-row.bottom,
        inside:sync.right<=innerWidth+1&&sync.left>=0,label:status.getAttribute("aria-label"),
        copy:getComputedStyle(status.querySelector(".sync-indicator-copy")).display};
    });
    assert.ok(header.height<=64&&header.overlap>0&&header.separate&&header.hit&&header.brandFits&&header.inside&&header.label&&header.titleGap<=16&&header.titleGap>=-1,JSON.stringify(header));
    if(width>=320)assert.ok(header.brandHeight<=21,JSON.stringify(header));
    assert.equal(header.copy==="none",width<=360);
    console.log("Compact selected list header",width,JSON.stringify(header));
  }
  await page.setViewportSize({width:320,height:800});
  await listSync.tap();const syncModal=page.locator("#configModal");await syncModal.waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector(".sync-settings")?.open);
  await syncModal.locator(".settings-close").tap();await syncModal.waitFor({state:"hidden"});
  assert.ok(await listSync.evaluate((el,original)=>el===original,statusHost),"sync button stays the same live control");
  await customTask.locator(".phone-row-action-toggle").tap();
  const dateActions=customTask.locator(".phone-row-actions");await dateActions.waitFor({state:"visible"});
  const compactButtons=await dateActions.locator("button").evaluateAll(els=>els.map(el=>{
    const r=el.getBoundingClientRect();return {top:r.top,height:r.height,left:r.left,right:r.right,text:el.textContent.trim()};
  }));
  assert.equal(compactButtons.length,3);assert.ok(compactButtons.every(b=>b.height>=44&&b.left>=0&&b.right<=320&&Math.abs(b.top-compactButtons[0].top)<1),JSON.stringify(compactButtons));
  assert.equal(compactButtons[0].text,"Today");assert.equal(compactButtons[1].text,"Tomorrow");
  await dateActions.getByRole("button",{name:"Move to today",exact:true}).tap();await customTask.waitFor({state:"detached"});
  const customUndo=page.locator(".task-undo-notice .task-undo-apply");await customUndo.waitFor();await customUndo.tap();await customTask.waitFor();
  await mobile.locator(".phone-section-title .bi-arrow-left").click();
  console.log("320px custom-list Today/Tomorrow/Delete fit one row and Move to today Undo restores list.");
  const list=mobile.locator(".phone-list-card").filter({hasText:"Compact list"});const rect=await list.boundingBox();assert.ok(rect.height>=44&&rect.height<=59,JSON.stringify(rect));
  // Finish with the real touch gesture; native momentum must not race a
  // subsequent dock-tab click in the unrelated compact layout checks.
  if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").click();
  await tabs.nth(0).click();
  await mobile.locator(".phone-task-detail").filter({hasText:"Task compact 0"}).waitFor();
  await mobile.locator(".phone-task-detail").filter({hasText:"Task compact 0"}).tap();
  const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
  await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
  await page.evaluate(()=>scrollTo(0,0));
  // A document-level pointerdown outside an expanded row menu used to
  // collapse it before touchend/click, retargeting every lower row.
  const menuSession=await ctx.newCDPSession(page);
  const menuRows=mobile.locator(".phone-tasks > .phone-task-list .phone-task");
  const clearMenuNotice=async()=>{const close=page.locator(".task-undo-notice .task-undo-close");if(await close.isVisible()){await close.tap();await page.locator(".task-undo-notice").waitFor({state:"detached"})}};
  await clearMenuNotice();
  for(const motion of ["reduce","no-preference"]){
    await page.emulateMedia({reducedMotion:motion});
    for(const kind of ["detail","menu","check"]){
      await page.evaluate(()=>scrollTo(0,0));
      const first=menuRows.first(),target=menuRows.nth(2);
      const expected=await target.locator(".task-title-ink").innerText();
      await first.locator(".phone-row-action-toggle").tap();
      await first.locator(".phone-row-actions").waitFor();
      await page.waitForFunction(()=>!document.querySelector(".phone-actions-enter-active,.phone-actions-leave-active"));
      const control=target.locator(kind==="detail"?".phone-task-detail":kind==="menu"?".phone-row-action-toggle":".phone-check input");
      await control.scrollIntoViewIfNeeded();const box=await control.boundingBox(),point={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
      assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest(".phone-task")?.querySelector(".task-title-ink")?.textContent,point),expected);
      await menuSession.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});await page.waitForTimeout(80);
      await menuSession.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      if(kind==="detail"){
        await detail.waitFor({state:"visible"});assert.equal((await detail.locator(".task-title-display").innerText()).trim(),expected);
        await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
      }else if(kind==="menu"){
        const open=mobile.locator(".phone-task-actions-open");await open.waitFor();assert.equal(await open.locator(".task-title-ink").innerText(),expected);
        await mobile.locator(".phone-summary").tap();await open.waitFor({state:"detached"});
      }else{
        await menuRows.getByText(expected,{exact:true}).waitFor({state:"detached"});
        assert.equal(await menuRows.count(),11);
        await customUndo.tap();await menuRows.getByText(expected,{exact:true}).waitFor();await page.waitForFunction(()=>!document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active"));
        assert.equal(await menuRows.count(),12);await clearMenuNotice();
      }
      await page.waitForFunction(()=>!document.querySelector(".phone-actions-enter-active,.phone-actions-leave-active"));
    }
  }
  const animatedMenuRow=await menuRows.first().elementHandle();
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(el=>!el.isConnected,animatedMenuRow);
  await menuRows.nth(3).waitFor({state:"visible"});
  await page.evaluate(()=>scrollTo(0,0));
  console.log("Actual touch while an upper task menu is open selects the exact lower title, menu, or checkbox under both motion preferences; outside dismissal and Undo preserved.");
  // A real touch start / vertical move must not allocate a live ripple on
  // a scrolling task row; ordinary taps still open the existing inspector.
  const session=await ctx.newCDPSession(page),row=mobile.locator(".phone-task-detail").nth(3);
  await row.waitFor({state:"visible"});
  const rowBox=await row.boundingBox(),x=Math.round(rowBox.x+rowBox.width/2),y=Math.round(rowBox.y+rowBox.height/2);
  await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
  assert.equal(await row.locator(".week-press-layer").count(),0);
  await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-60}]});
  await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  assert.equal(await mobile.locator(".week-press-layer").count(),0);
  // Populate a fresh synthetic list with rich metadata. Reopening actions
  // must not recompute accessible text for all the unrelated rows.
  await page.evaluate(async()=>{
    const d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");
    const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
    try{await new Promise((ok,fail)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      tx.objectStore("todo_lists").put(Array.from({length:80},(_,i)=>({text:"Metadata task "+String(i).padStart(2,"0"),listId:date,checked:false,desc:"Reference note",time:"09:30",alarm:false,color:"none",subTaskList:Array.from({length:8},(_,j)=>({text:"Metadata fixture child "+i+" "+j,checked:false,editing:false})),repeatingEvent:null})),date);
    });}finally{db.close()}
  });
  await page.reload();await mobile.locator(".phone-add").waitFor();await tabs.nth(0).click();await page.evaluate(()=>scrollTo(0,0));
  const synthetic=mobile.locator(".phone-task").filter({hasText:"Metadata task 00"}),syntheticDetail=synthetic.locator(".phone-task-detail");
  await synthetic.waitFor();assert.equal(await mobile.locator(".phone-task").count(),80);
  // The bottom navigation must not carry an unrelated scroll offset into
  // a new page, yet restores the reading position when revisiting a page.
  const dockToggle=mobile.locator(".phone-dock-toggle");
  async function tapTab(index){
    if(await dockToggle.getAttribute("aria-expanded")==="false")await dockToggle.tap();
    await tabs.nth(index).tap();
  }
  const scrollAt=async y=>{await page.evaluate(y=>window.scrollTo({top:y,behavior:"instant"}),y);await page.waitForFunction(y=>Math.abs(window.scrollY-y)<=2,y)};
  const expectScroll=async y=>page.waitForFunction(y=>Math.abs(window.scrollY-y)<=2,y);
  await scrollAt(720);await tapTab(1);
  await mobile.locator(".phone-week").waitFor();await synthetic.waitFor();await expectScroll(0);
  await scrollAt(320);await tapTab(0);await synthetic.waitFor();await expectScroll(720);
  await tapTab(1);await mobile.locator(".phone-week").waitFor();await expectScroll(320);
  await tapTab(1);await expectScroll(0);
  await tapTab(0);await expectScroll(720);
  await tapTab(0);await expectScroll(0);
  assert.equal(await dockToggle.getAttribute("aria-expanded"),"true");
  console.log("Bottom navigation starts new page at top, restores independent Today/Week positions, reselect scrolls to top.");
  assert.match(await syntheticDetail.getAttribute("aria-description"),/0 of 8 subtasks complete/);
  await page.evaluate(()=>{
    const original=Array.prototype.filter;window.cardMetadataFilters=0;
    const originalRect=Element.prototype.getBoundingClientRect;window.reducedMotionRects=0;
    Element.prototype.getBoundingClientRect=function(...args){
      if(this.classList.contains("phone-task"))window.reducedMotionRects++;
      return originalRect.apply(this,args);
    };
    Array.prototype.filter=function(...args){
      if(typeof this[0]?.text==="string"&&this[0].text.startsWith("Metadata fixture child "))window.cardMetadataFilters++;
      return original.apply(this,args);
    };
  });
  const more=synthetic.locator(".phone-row-action-toggle"),actions=synthetic.locator(".phone-row-actions");
  for(let i=0;i<3;i++){
    await more.tap();await actions.waitFor({state:"visible"});
    await more.tap();await actions.waitFor({state:"hidden"});
  }
  const filters=await page.evaluate(()=>window.cardMetadataFilters);
  assert.equal(filters,0,"opening and closing actions must not repeat all child metadata counts");
  console.log("MOBILE_CARD_METADATA_FILTERS "+filters);
  const rects=await page.evaluate(()=>window.reducedMotionRects);
  assert.equal(rects,0,"reduced motion list must not measure every unchanged row");
  console.log("REDUCED_MOTION_ROW_RECTS "+rects);
  // Switching the system motion preference keeps the same focused control.
  await more.focus();const plainRow=await synthetic.elementHandle();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.waitForFunction(el=>!el.isConnected,plainRow);
  await page.waitForFunction(()=>document.activeElement?.classList.contains("phone-row-action-toggle"));
  const animatedRow=await synthetic.elementHandle();
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(el=>!el.isConnected,animatedRow);
  await page.waitForFunction(()=>document.activeElement?.classList.contains("phone-row-action-toggle"));
  await syntheticDetail.tap();await detail.waitFor({state:"visible"});
  await detail.locator(".task-subtask-hit").first().tap();
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtasks-progress")?.textContent.trim()==="1/8");
  await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
  assert.match(await syntheticDetail.getAttribute("aria-description"),/1 of 8 subtasks complete/);
  // Select all 80 tasks, then toggle one in and out. Membership checks must
  // no longer scan the entire selected task array for every checkbox.
  await mobile.locator(".batch-start").tap();
  const batch=mobile.locator(".batch-controls-active"),selectedCount=batch.locator("[role=status]");
  await batch.getByRole("button",{name:"Select all unfinished",exact:true}).tap();
  await page.waitForFunction(el=>el.textContent.trim()==="80 selected",await selectedCount.elementHandle());
  await page.evaluate(()=>{
    const original=Array.prototype.includes;window.batchLinearLookups=0;
    Array.prototype.includes=function(...args){
      if(this.length>=78&&typeof this[0]?.text==="string"&&this[0].text.startsWith("Metadata task "))window.batchLinearLookups++;
      return original.apply(this,args);
    };
  });
  const picked=synthetic.locator(".phone-check input");
  assert.equal(await picked.isChecked(),true);await picked.tap();
  await page.waitForFunction(el=>el.textContent.trim()==="79 selected",await selectedCount.elementHandle());
  assert.equal(await picked.isChecked(),false);await picked.tap();
  await page.waitForFunction(el=>el.textContent.trim()==="80 selected",await selectedCount.elementHandle());
  assert.equal(await picked.isChecked(),true);
  const linear=await page.evaluate(()=>window.batchLinearLookups);
  assert.equal(linear,0,"large batch selection must not repeatedly search task arrays");
  console.log("MOBILE_BATCH_LINEAR_LOOKUPS "+linear);
  await batch.getByRole("button",{name:"Cancel",exact:true}).tap();await batch.waitFor({state:"hidden"});
  assert.equal(await mobile.locator(".phone-task").count(),80);
  // Rich-list move and undo must keep unrelated row identities, including
  // when cached signatures reconcile the persisted copies.
  const peer=await mobile.locator(".phone-task").filter({hasText:"Metadata task 01"}).elementHandle();
  await page.evaluate(()=>{
    const original=JSON.stringify;window.richRowSerializations=0;
    JSON.stringify=function(value,...args){if(value?.text?.startsWith("Metadata task "))window.richRowSerializations++;return original(value,...args)};
  });
  await more.tap();await actions.waitFor({state:"visible"});
  await actions.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();
  await synthetic.waitFor({state:"detached"});assert.ok(await peer.evaluate(el=>el.isConnected));
  const undo=page.locator(".task-undo-notice .task-undo-apply");await undo.waitFor();await undo.tap();
  await synthetic.waitFor();assert.equal(await mobile.locator(".phone-task").count(),80);
  assert.ok(await peer.evaluate(el=>el.isConnected));
  assert.match(await syntheticDetail.getAttribute("aria-description"),/1 of 8 subtasks complete/);
  const serializations=await page.evaluate(()=>window.richRowSerializations);
  console.log("RICH_LIST_MOVE_UNDO_SERIALIZATIONS "+serializations);


  assert.deepEqual(errors,[]);
  console.log("Compact 320/390px portrait and week layout, 44px touch controls, task visibility and list-card size verified.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
