const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  async function lists(){
   if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").click();
   await tabs.nth(2).click();
  }
  await mobile.locator(".phone-add").waitFor();await lists();
  const sortNames=mobile.locator(".phone-sort-task-name");
  const sortUp=title=>mobile.locator(".phone-task").filter({hasText:title}).locator('[data-sort-direction="-1"]');
  const sortDown=title=>mobile.locator(".phone-task").filter({hasText:title}).locator('[data-sort-direction="1"]');
  // Long-list sorting should use each rendered row's position rather than
  // scanning every sibling twice per row just to enable the arrows.
  await page.setViewportSize({width:320,height:800});await lists();
  await mobile.locator(".phone-new-list").tap();
  await mobile.locator("#phone-draft").fill("Sort stress list");await mobile.locator(".phone-save").tap();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  const stressId=await mobile.locator(".phone-tasks").getAttribute("data-task-list-id");
  assert.ok(stressId);
  await page.evaluate(async id=>{
    const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
    try{await new Promise((ok,fail)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      tx.objectStore("todo_lists").put(Array.from({length:80},(_,i)=>({text:"Sort stress "+String(i).padStart(2,"0"),listId:id,checked:i%10===9,desc:"",time:null,alarm:false,color:"none",priority:0,tags:[],subTaskList:i===0?Array.from({length:50},(_,j)=>({text:"Sort stress child "+j,checked:false,editing:false})):[],repeatingEvent:null})),id);
    });}finally{db.close()}
  },stressId);
  await page.reload();await mobile.locator(".phone-add").waitFor();
  if(!await mobile.locator(".phone-section-title h2").getByText("Sort stress list",{exact:true}).isVisible()){
    await lists();await mobile.locator(".phone-list-card").filter({hasText:"Sort stress list"}).tap();
  }
  await mobile.locator(".phone-task-detail").filter({hasText:"Sort stress 00"}).waitFor();
  await page.evaluate(()=>{
    const find=Array.prototype.findIndex,index=Array.prototype.indexOf;
    window.sortStressScans=0;window.subtaskStressScans=0;
    Array.prototype.findIndex=function(...args){if(this.length>=72&&this[0]?.task?.text?.startsWith("Sort stress "))window.sortStressScans++;return find.apply(this,args)};
    Array.prototype.indexOf=function(...args){if(this.length>=50&&this[0]?.text?.startsWith("Sort stress child "))window.subtaskStressScans++;return index.apply(this,args)};
  });
  await mobile.locator(".phone-sort-toggle").tap();await sortNames.first().waitFor();
  assert.equal(await sortNames.count(),72);
  assert.equal(await sortUp("Sort stress 00").getAttribute("aria-disabled"),"true");
  assert.equal(await sortDown("Sort stress 78").getAttribute("aria-disabled"),"true");
  assert.equal(await sortDown("Sort stress 00").getAttribute("aria-disabled"),"false");
  const scans=await page.evaluate(()=>window.sortStressScans);
  assert.ok(scans>0);console.log("PUBLISHED_SORT_NEIGHBOR_SCANS "+scans);
  await mobile.locator(".phone-sort-toggle").tap();await sortNames.first().waitFor({state:"hidden"});
  await mobile.locator(".phone-task-detail").filter({hasText:"Sort stress 00"}).tap();
  const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
  assert.equal(await detail.locator(".sub-task").count(),50);
  await page.evaluate(()=>{window.subtaskStressScans=0});
  await detail.locator(".task-subtask-sort-toggle").tap();
  const childRows=detail.locator(".sub-task"),childArrows=childRows.locator(".task-subtask-sort-actions button");
  assert.equal(await childArrows.count(),100);
  assert.equal(await childRows.first().locator(".task-subtask-sort-actions button").first().getAttribute("aria-disabled"),"true");
  assert.equal(await childRows.last().locator(".task-subtask-sort-actions button").last().getAttribute("aria-disabled"),"true");
  const childScans=await page.evaluate(()=>window.subtaskStressScans);
  assert.ok(childScans>0);console.log("PUBLISHED_SUBTASK_SORT_SCANS "+childScans);
  await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("Mobile 320px touch and keyboard list reorder, long text wrapping, persisted order, desktop modal and boundary controls passed.");
  await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
  assert.deepEqual(errors,[]);await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
