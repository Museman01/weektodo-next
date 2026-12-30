const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
process.env.PLAYWRIGHT_MODULE="/tmp/mobile-ux/node_modules/playwright";
execFileSync(process.execPath,["tests/plannerSubtaskSearch.browser.cjs"],{env:process.env,stdio:"inherit"});
execFileSync(process.execPath,["tests/plannerListOrder.browser.cjs"],{env:process.env,stdio:"inherit"});
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const [width,glass] of [[320,false],[390,true]]){
   const ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   try{
    await page.goto("http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
    for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),settings=page.locator("#configModal");
    await mobile.locator(".phone-add").waitFor();await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();
    if(glass){
      await settings.locator("#config-display-tab").tap();
      const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});
      if(await modern.getAttribute("aria-pressed")==="false")await modern.tap();
      await settings.locator('.choice-card[data-week-background="glassSmoke"]').tap();
      await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassSmoke");
      await settings.locator("#setting-darkTheme").check();await settings.locator(".settings-back").tap();
    }
    await settings.locator("#config-language-tab").tap();await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
    await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    const quick=page.locator(".quick-add");
    await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("准备周会");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
    await mobile.locator(".phone-task-detail").filter({hasText:"准备周会"}).tap();
    const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});
    for(const title of ["整理会议资料","确认参会时间","发送议程"]){
      if(await detail.locator(".task-add-subtask").isVisible())await detail.locator(".task-add-subtask").tap();
      await detail.locator("#new-sub-task").fill(title);await detail.locator("#new-sub-task").press("Enter");
      await detail.locator(".task-subtask-row").filter({hasText:title}).waitFor();
    }
    if(await detail.locator(".task-child-submit").isVisible())await detail.locator(".task-child-submit").tap();
    await detail.locator(".task-subtask-sort-toggle").tap();
    assert.equal(await detail.locator(".task-add-subtask,#new-sub-task").count(),0);
    const names=detail.locator(".task-subtask-label > span"),original=await names.allTextContents();
    assert.deepEqual(original,["整理会议资料","确认参会时间","发送议程"]);
    const handle=detail.locator(".sub-task").filter({hasText:"发送议程"}).locator(".task-subtask-sort-handle");
    const target=detail.locator(".sub-task").filter({hasText:"整理会议资料"});
    const h=await handle.boundingBox(),r=await target.boundingBox(),x=h.x+h.width/2,y=h.y+h.height/2,t=r.y+r.height*.2;
    const cdp=await ctx.newCDPSession(page),step=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
    await step("touchStart",[{x,y,id:1}]);await step("touchMove",[{x,y:(y+t)/2,id:1}]);await step("touchMove",[{x,y:t,id:1}]);
    await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task[data-sort-drop=before]")?.textContent.includes("整理会议资料"));
    assert.deepEqual(await names.allTextContents(),original);
    const style=await target.evaluate(el=>({marker:getComputedStyle(el,"::after").height,ink:getComputedStyle(el,"::after").backgroundColor}));
    assert.ok(h.width>=44&&h.height>=44&&style.marker==="3px",JSON.stringify({h,style}));
    console.log("UX_SUBTASK_DRAG "+JSON.stringify({width,glass,handleWidth:h.width,handleHeight:h.height,...style}));
    async function shot(label){const buffer=await page.screenshot({type:"jpeg",quality:75,animations:"disabled"}),base=buffer.toString("base64");for(let i=0;i<base.length;i+=7000)console.log("UX_SCREEN "+width+"-"+label+" "+(i/7000)+" "+base.slice(i,i+7000));}
    await shot("subtask-preview");
    await step("touchEnd",[]);
    await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-label > span")?.textContent==="发送议程");
    const undo=detail.locator(".task-undo-notice");await undo.getByText("已调整子任务顺序",{exact:true}).waitFor();
    await shot("subtask-moved");
    const undoButton=undo.locator(".task-undo-apply");await undoButton.waitFor({state:"visible"});
    await page.waitForFunction(()=>document.querySelector("#toDoModal .task-undo-apply")?.getAttribute("aria-disabled")!=="true");
    await page.evaluate(()=>{window.subUndoEvents=[];for(const type of ["pointerup","touchend","click"])document.addEventListener(type,e=>window.subUndoEvents.push({type,target:e.target.closest?.("button")?.className,active:document.activeElement?.className}),{capture:true,passive:true});});
    await undoButton.tap();
    try{await undo.getByText("已撤销",{exact:true}).waitFor({timeout:8000});}
    catch(e){console.log("UX_SUBTASK_UNDO_FAILURE "+JSON.stringify({width,glass,notice:await undo.innerText().catch(()=>"no notice"),order:await names.allTextContents(),events:await page.evaluate(()=>window.subUndoEvents),errors}));await shot("subtask-undo-failed");throw e;}
    assert.deepEqual(await names.allTextContents(),original);
    console.log("UX_SUBTASK_UNDO "+JSON.stringify({width,glass,order:await names.allTextContents()}));
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});