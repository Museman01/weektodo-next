const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const failures=[],errors=[];
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const mobile=p.locator(".phone-planner"),quick=p.locator(".quick-add"),modal=p.locator("#toDoModal");
    await mobile.locator(".phone-dock-destinations button").nth(0).click();
    const add=async title=>{await mobile.locator(".phone-add").click();await quick.locator("#quick-add-title").fill(title);await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();};
    await add("Swipe pending task");await add("Swipe complete task");
    const pendingRow=title=>mobile.locator(".phone-tasks > .phone-task-list .phone-task").filter({has:p.getByText(title,{exact:true})});
    const row=title=>title.includes("complete")?mobile.locator(".phone-completed .phone-task").filter({has:p.getByText(title,{exact:true})}):pendingRow(title);
    await pendingRow("Swipe complete task").locator(".phone-check input").check();
    await pendingRow("Swipe complete task").waitFor({state:"detached"});
    const summary=mobile.locator(".phone-completed summary");await summary.waitFor();if(await summary.getAttribute("aria-expanded")==="false")await summary.click();
    await row("Swipe complete task").waitFor();
    const cdp=await ctx.newCDPSession(p);
    const settle=el=>el.evaluate(e=>Promise.all(e.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
    const swipe=async(detail,delta)=>{await detail.scrollIntoViewIfNeeded();const b=await detail.boundingBox(),x=b.x+b.width*.6,y=b.y+b.height/2;
     const hit=await detail.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y});assert.ok(hit);
     await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:1}]});
     await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+delta/2,y,id:1}]});
     await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+delta,y,id:1}]});
     await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    };
    for(const title of ["Swipe pending task","Swipe complete task"])for(const open of [true,false]){
     const r=row(title),detail=r.locator(".phone-task-detail"),more=r.locator(".phone-row-action-toggle"),actions=r.locator(".phone-row-actions");
     await r.waitFor();await settle(r);
     if((await more.getAttribute("aria-expanded")==="true")===open){await more.click();await settle(r);}
     await p.evaluate(()=>{window.__rowTrace=[];window.__rowTraceLog=e=>{if(e.isTrusted)window.__rowTrace.push({type:e.type,time:performance.now(),ptr:e.pointerType,detail:e.detail,task:e.target.closest?.(".phone-task-detail")?.innerText||"",target:e.target.tagName});};for(const t of ["pointerdown","pointerup","click"])document.addEventListener(t,window.__rowTraceLog,true)});
     await swipe(detail,open?-65:65);
     await p.waitForFunction(({el,open})=>el.getAttribute("aria-expanded")===String(open),{el:await more.elementHandle(),open},{timeout:3000,polling:"raf"});
     await settle(r);
     // Mouse on same task's current title is a new action, not the old
     // swipe click. It must close quick actions and open the exact editor.
     const box=await detail.boundingBox(),pos={x:box.x+box.width*.4,y:box.y+box.height/2};
     assert.ok(await detail.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),pos));
     await p.mouse.click(pos.x,pos.y);
     const shown=await modal.waitFor({state:"visible",timeout:1400}).then(()=>true,()=>false);
     const trace=await p.evaluate(()=>{for(const t of ["pointerdown","pointerup","click"])document.removeEventListener(t,window.__rowTraceLog,true);return window.__rowTrace;});
     assert.ok(trace.some(e=>e.type==="click"&&e.ptr==="mouse"&&e.task.includes(title)),JSON.stringify(trace));
     const current=shown?await modal.locator(".task-title-display").textContent():null;
     const pass=shown&&current===title;
     const rec={width,title,open,pass,shown,current,trace};console.log("ROW SWIPE FIRST CLICK",JSON.stringify(rec));if(!pass)failures.push(rec);
     if(!shown){await p.mouse.click(pos.x,pos.y);await modal.waitFor({state:"visible"});}
     assert.equal(await modal.locator(".task-title-display").textContent(),title);
     await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
     assert.equal(await r.locator(".phone-check input").isChecked(),title.includes("complete"));
     await r.waitFor();
    }
    for(const title of ["Swipe pending task","Swipe complete task"]){
     const r=row(title),detail=r.locator(".phone-task-detail"),more=r.locator(".phone-row-action-toggle");
     if(await more.getAttribute("aria-expanded")==="true"){await more.click();await settle(r);}
     await swipe(detail,-65);await p.waitForFunction(el=>el.getAttribute("aria-expanded")==="true",await more.elementHandle());await settle(r);
     // Compatibility click with no new pointer contact must not open.
     await detail.evaluate(el=>el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,detail:1})));
     assert.ok(await modal.isHidden());assert.equal(await more.getAttribute("aria-expanded"),"true");
     await detail.click();await modal.waitFor({state:"visible"});assert.equal(await modal.locator(".task-title-display").textContent(),title);
     await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
     console.log("ROW SWIPE SAME GESTURE AND NEW CLICK PASS",width,title);
    }
    assert.equal(await mobile.getByText("Swipe pending task",{exact:true}).count(),1);assert.equal(await mobile.getByText("Swipe complete task",{exact:true}).count(),1);
    console.log("ROW SWIPE CASES",width);
   }finally{await ctx.close()}
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"first new mouse click on task after swipe must open exact editor");console.log("ROW SWIPE FIRST CLICK PASS");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
