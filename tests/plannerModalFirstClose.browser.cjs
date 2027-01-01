const assert=require("node:assert/strict");
async function reviewModalFirstClose(browser,engine){
 const ctx=await browser.newContext({viewport:{width:1440,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
  const page=await ctx.newPage(),errors=[],failures=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const planner=page.locator(".desktop-planner"),rail=planner.locator(".side-bar"),settings=page.locator("#configModal");
  await page.evaluate(()=>{
   window.modalCloseEvents=[];
   for(const id of ["aboutModal","tipsModal","RecurrentEventsModal"]){
    const dialog=document.getElementById(id);
    for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])
     dialog.addEventListener(type,()=>window.modalCloseEvents.push({id,type,t:performance.now()}));
    dialog.addEventListener("click",e=>{if(e.target.closest(".about-close,.tips-close,.recurring-close"))window.modalCloseEvents.push({id,type:"click",t:performance.now(),trusted:e.isTrusted});},true);
   }
  });
  const openSettings=async()=>{await rail.locator('[data-bs-target="#configModal"]').click();await settings.waitFor({state:"visible"});await settings.locator("#config-general-tab").click();};
  const open=async(id)=>{if(id==="aboutModal"){await openSettings();await settings.getByRole("button",{name:"About",exact:true}).click();}else await rail.locator('[data-bs-target="#'+id+'"]').click();};
  for(const theme of ["classic","glassClear"]){
   if(theme==="glassClear"){
    await openSettings();await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
    await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassClear");
    await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   }
   for(const [id,buttonClass] of [["aboutModal",".about-close"],["tipsModal",".tips-close"],["RecurrentEventsModal",".recurring-close"]]){
    let earlyCount=0;
    for(let attempt=0;attempt<2;attempt++){
     await page.evaluate(()=>window.modalCloseEvents=[]);
     await open(id);
     const selector="#"+id+" "+buttonClass,dialog=page.locator("#"+id),button=page.locator(selector);
     const coord=await page.waitForFunction(sel=>{const b=document.querySelector(sel);if(!b||!b.closest(".modal.show"))return false;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;},selector);
     const {x,y}=await coord.jsonValue();await page.mouse.click(x,y);
     // A single physical click must close the window. Wait for the end of
     // the complete arrival + departure, not for a second click.
     const hidden=await dialog.waitFor({state:"hidden",timeout:1800}).then(()=>true,()=>false);
     const trace=await page.evaluate(()=>window.modalCloseEvents.slice());
     const event=trace.find(e=>e.type==="click"),shown=trace.find(e=>e.type==="shown.bs.modal"),evidence={theme,id,attempt,hidden,wasEarly:!!event&&!!shown&&event.t<shown.t,trace};
     console.log("FIRST CLOSE AUDIT",engine,JSON.stringify(evidence));
     if(evidence.wasEarly&&event?.trusted)earlyCount++;
     if(!hidden||!event?.trusted||trace.filter(e=>e.type==="hide.bs.modal").length!==1)failures.push(evidence);
     if(!hidden){await button.click();await dialog.waitFor({state:"hidden"});}
     // Reopening must not auto-close from stale queued handlers.
     await page.evaluate(()=>window.modalCloseEvents=[]);
     await open(id);await page.waitForFunction(id=>window.modalCloseEvents.some(e=>e.id===id&&e.type==="shown.bs.modal"),id);
     await page.waitForTimeout(120);assert.ok(await dialog.isVisible(),"window must stay open on reopen");
     await button.click();await dialog.waitFor({state:"hidden"});
     assert.equal(await page.locator(".modal-backdrop").count(),0);
     assert.ok(!await page.evaluate(()=>document.body.classList.contains("modal-open")));
    }
    assert.ok(earlyCount>0, "at least one trusted input before shown: "+theme+" "+id);
   }
   await open("tipsModal");
   const guide=page.locator("#tipsModal");
   await guide.waitFor({state:"visible"});
   for(let i=0;i<4;i++)await guide.locator(".guide-next").click();
   await guide.waitFor({state:"hidden"});
   assert.equal(await page.locator(".modal-backdrop").count(),0);
   console.log("GUIDE DONE PASS",engine,theme);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"first trusted click must close the window");console.log("FIRST CLOSE PASS",engine);
 }finally{await ctx.close()}
}
module.exports={reviewModalFirstClose};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewModalFirstClose(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}
