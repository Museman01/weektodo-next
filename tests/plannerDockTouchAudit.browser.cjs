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
    const mobile=p.locator(".phone-planner"),nav=mobile.locator(".phone-navigation"),toggle=nav.locator(".phone-dock-toggle"),pages=nav.locator(".phone-dock-destinations"),quick=p.locator(".quick-add");
    await toggle.waitFor();
    await toggle.tap();await p.waitForFunction(()=>document.querySelector(".phone-dock-toggle").getAttribute("aria-expanded")==="false");
    await nav.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
    await toggle.tap();await p.waitForFunction(()=>document.querySelector(".phone-dock-toggle").getAttribute("aria-expanded")==="true");
    console.log("DOCK TOUCH ORDINARY TAPS PASS",width);
    const cdp=await ctx.newCDPSession(p);
    const expanded=()=>toggle.getAttribute("aria-expanded").then(x=>x==="true");
    const settle=()=>nav.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
    const tab=()=>pages.locator("button[aria-current=page]").innerText();
    const center=async()=>{const b=await toggle.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2};};
    const directTap=async(mouse=false)=>{const pos=await center();const hit=await toggle.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),pos);assert.ok(hit,"trusted tap target must be current toggle");if(mouse)await p.mouse.click(pos.x,pos.y);else{await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pos]});await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}};
    const swipe=async(collapse)=>{const b=await toggle.boundingBox();const x=b.x+b.width/2,y=collapse?b.y+5:b.y+b.height-5,end=y+(collapse?32:-32);
     const hit=await toggle.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y});assert.ok(hit);
     await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
     await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:end}]});
     await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    };
    const initialTab=await tab();
    for(const [collapse,mouse] of [[true,true],[false,true]]){
     await settle();await p.waitForTimeout(400);
     const needExpanded=collapse;if(await expanded()!==needExpanded){await directTap(true);await settle();}
     assert.equal(await expanded(),needExpanded);
     await p.evaluate(()=>{window.__dockTouch=[];window.__dockTouchLog=e=>{if(e.isTrusted)window.__dockTouch.push({type:e.type,time:performance.now(),pointer:e.pointerType,detail:e.detail,target:e.target.closest?.(".phone-dock-toggle")?"toggle":e.target.closest?.(".phone-dock-destinations button")?"page":e.target.closest?.(".phone-add")?"add":"other",x:e.clientX,y:e.clientY,expanded:document.querySelector(".phone-dock-toggle").getAttribute("aria-expanded")});};for(const t of ["pointerdown","pointerup","pointercancel","click"])document.addEventListener(t,window.__dockTouchLog,true)});
     await swipe(collapse);
     await p.waitForFunction(v=>document.querySelector(".phone-dock-toggle").getAttribute("aria-expanded")===String(v),!needExpanded,{timeout:2000,polling:"raf"});
     // Touch the live moving toggle, not the old location, on the first
     // subsequent physical contact. No fixed delay or synthetic click.
     await p.waitForTimeout(mouse?120:230);await directTap(mouse);
     await p.waitForTimeout(330);
     const after=await expanded(),trace=await p.evaluate(()=>{for(const t of ["pointerdown","pointerup","pointercancel","click"])document.removeEventListener(t,window.__dockTouchLog,true);return window.__dockTouch;});
     const downs=trace.filter(x=>x.type==="pointerdown"),ups=trace.filter(x=>x.type==="pointerup"),clicks=trace.filter(x=>x.type==="click");
     console.log("DOCK TOUCH RAW",JSON.stringify({width,collapse,mouse,after,trace}));assert.equal(downs.length,2,"two trusted physical contacts");assert.equal(ups.length,2);assert.equal(downs[0].pointer,"touch");assert.equal(downs[1].pointer,mouse?"mouse":"touch");const click=clicks.some(x=>x.target==="toggle"&&x.time>=ups[1].time);
     const delay=downs[1].time-ups[0].time;assert.ok(delay<360,"tap within stale swipe guard interval");
     const pass=after===needExpanded&&await tab()===initialTab&&await quick.isHidden();
     const record={width,collapse,mouse,click,pass,after,delay,trace};console.log("DOCK TOUCH SWIPE TAP",JSON.stringify(record));if(mouse||click){if(mouse&&!click)failures.push({...record,reason:"mouse click did not reach toggle"});if(!pass)failures.push(record);}else console.log("DOCK TOUCH NO BROWSER CLICK",width,collapse);
     // Restore expected initial state for next independent case if first tap failed.
     if(after!==needExpanded){await p.waitForTimeout(400);await directTap(true);await settle();}
    }
    // A synthetic click with no new pointerdown stands in for browsers
    // that emit a compatibility click for the SAME swipe. It must still
    // be suppressed, while a subsequent physical press is accepted.
    await settle();await p.waitForTimeout(400);
    if(!await expanded()){await directTap(true);await settle();}
    await swipe(true);await p.waitForFunction(()=>document.querySelector(".phone-dock-toggle").getAttribute("aria-expanded")==="false");
    const cancelled=await toggle.evaluate(el=>!el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,detail:1})));
    assert.ok(cancelled);assert.equal(await expanded(),false);assert.equal(await tab(),initialTab);
    await p.waitForTimeout(100);await directTap(true);await p.waitForFunction(()=>document.querySelector(".phone-dock-toggle").getAttribute("aria-expanded")==="true");
    console.log("DOCK TOUCH SAME GESTURE AND NEW CLICK PASS",width);
    console.log("DOCK TOUCH CASES",width);
   }finally{await ctx.close()}
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"a new physical tap must not be swallowed after swipe");console.log("DOCK TOUCH PASS");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
