const assert=require("node:assert/strict");
async function reviewSettingsHandoff(browser,engine){
 const ctx=await browser.newContext({viewport:{width:1920,height:1600},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
  const page=await ctx.newPage(),errors=[],failures=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const planner=page.locator(".desktop-planner"),rail=planner.locator(".side-bar"),settings=page.locator("#configModal"),about=page.locator("#aboutModal"),open=rail.locator('[data-bs-target="#configModal"]');
  await page.evaluate(()=>{
    window.handoffTrace=[];
    for(const id of ["configModal","aboutModal"]){const el=document.getElementById(id);
      for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])
        el.addEventListener(type,()=>window.handoffTrace.push({id,type,t:performance.now()}));
      el.addEventListener("click",e=>{if(e.target.closest(".settings-action-row:has(.bi-info-circle)"))window.handoffTrace.push({id,type:"aboutClick",t:performance.now(),trusted:e.isTrusted});},true);
    }
  });
  async function waitShown(id){await page.waitForFunction(id=>window.handoffTrace.some(e=>e.id===id&&e.type==="shown.bs.modal"),id);}
  for(const theme of ["classic","glassClear"]){
   if(theme==="glassClear"){
    await page.evaluate(()=>window.handoffTrace=[]);await open.click();await waitShown("configModal");await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
    await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassClear");
    await settings.locator("#config-general-tab").click();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   }
   let early=0;
   for(let attempt=0;attempt<3;attempt++){
    await page.evaluate(()=>window.handoffTrace=[]);await open.click();
    const selector="#configModal .settings-action-row:has(.bi-info-circle)";
    const coord=await page.waitForFunction(sel=>{const b=document.querySelector(sel);if(!b||!b.closest(".modal.show"))return false;b.scrollIntoView({block:"center",behavior:"instant"});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;},selector);
    const {x,y}=await coord.jsonValue();await page.mouse.click(x,y);
    const opened=await about.waitFor({state:"visible",timeout:2200}).then(()=>true,()=>false);
    const trace=await page.evaluate(()=>window.handoffTrace.slice());
    const click=trace.find(e=>e.type==="aboutClick"),shown=trace.find(e=>e.id==="configModal"&&e.type==="shown.bs.modal"),wasEarly=!!click&&!!shown&&click.t<shown.t;
    if(wasEarly&&click.trusted)early++;
    let staleOpened=false;
    if(!opened){
      await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
      staleOpened=await about.waitFor({state:"visible",timeout:1000}).then(()=>true,()=>false);
    }
    const result={theme,attempt,wasEarly,opened,staleOpened,trace};console.log("SETTINGS HANDOFF AUDIT",engine,JSON.stringify(result));
    if(!opened||!click?.trusted||trace.filter(e=>e.id==="aboutModal"&&e.type==="show.bs.modal").length!==1)failures.push(result);
    if(await about.isVisible()){await about.locator(".about-close").click();await about.waitFor({state:"hidden"});}
    assert.equal(await page.locator(".modal-backdrop").count(),0);
    assert.ok(!await page.evaluate(()=>document.body.classList.contains("modal-open")));
    // A separate ordinary settings close must never replay the old transition.
    await page.evaluate(()=>window.handoffTrace=[]);await open.click();await waitShown("configModal");
    await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
    await page.waitForTimeout(420);
    assert.equal(await about.isVisible(),false,"no stale About on unrelated settings close");
   }
   assert.ok(early>0,"at least one early trusted settings action "+theme);
   // A second physical click on Close while settings is still entering
   // must cancel the pending navigation, not open About later.
   let canceled=false;
   for(let attempt=0;attempt<3&&!canceled;attempt++){
    await page.evaluate(()=>window.handoffTrace=[]);await open.click();
    const selector="#configModal .settings-action-row:has(.bi-info-circle)";
    const point=await page.waitForFunction(sel=>{const b=document.querySelector(sel);if(!b?.closest(".modal.show"))return false;b.scrollIntoView({block:"center",behavior:"instant"});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;},selector);
    const p=await point.jsonValue();await page.mouse.click(p.x,p.y);
    const close=await page.evaluate(()=>{const b=document.querySelector("#configModal .settings-close"),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return document.querySelector("#configModal").classList.contains("show")&&b.contains(document.elementFromPoint(x,y))&&!window.handoffTrace.some(e=>e.type==="shown.bs.modal")?{x,y}:null;});
    if(close){await page.mouse.click(close.x,close.y);await settings.waitFor({state:"hidden"});await page.waitForTimeout(450);assert.equal(await about.isVisible(),false,"explicit Close cancels pending About");canceled=true;}
    else {await about.waitFor({state:"visible"});await about.locator(".about-close").click();await about.waitFor({state:"hidden"});}
   }
   assert.ok(canceled,"trusted cancellation during entry "+theme);
   assert.equal(await page.locator(".modal-backdrop").count(),0);
   console.log("SETTINGS CANCEL PASS",engine,theme);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"first clicked About must navigate from settings");console.log("SETTINGS HANDOFF PASS",engine);
 }finally{await ctx.close()}
}
module.exports={reviewSettingsHandoff};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewSettingsHandoff(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}
