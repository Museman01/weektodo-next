const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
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
  assert.match(await syntheticDetail.getAttribute("aria-description"),/0 of 8 subtasks complete/);
  await page.evaluate(()=>{
    const original=Array.prototype.filter;window.cardMetadataFilters=0;
    const originalRect=Element.prototype.getBoundingClientRect;window.reducedMotionRects=0;
    Element.prototype.getBoundingClientRect=function(...args){if(this.classList.contains("phone-task"))window.reducedMotionRects++;return originalRect.apply(this,args);};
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
  assert.ok(filters>0,"published baseline must repeat child metadata counts");
  console.log("PUBLISHED_CARD_METADATA_FILTERS "+filters);
  const rects=await page.evaluate(()=>window.reducedMotionRects);assert.ok(rects>0);console.log("PUBLISHED_REDUCED_MOTION_ROW_RECTS "+rects);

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
  assert.ok(linear>0,"published baseline searches selected arrays");
  console.log("PUBLISHED_BATCH_LINEAR_LOOKUPS "+linear);
  await batch.getByRole("button",{name:"Cancel",exact:true}).tap();await batch.waitFor({state:"hidden"});
  assert.equal(await mobile.locator(".phone-task").count(),80);


  await syntheticDetail.tap();const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
  await detail.locator(".task-subtask-hit").first().tap();
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtasks-progress")?.textContent.trim()==="1/8");
  await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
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
  console.log("PUBLISHED_RICH_LIST_MOVE_UNDO_SERIALIZATIONS "+serializations);



  assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
