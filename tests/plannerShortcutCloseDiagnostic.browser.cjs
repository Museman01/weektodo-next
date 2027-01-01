const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[],fail=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const rail=page.locator(".desktop-planner .side-bar"),settings=page.locator("#configModal");
  await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
  const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.locator('#app-container[data-week-background="glassClear"]').waitFor();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  const settled=()=>page.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  await settled();
  await page.evaluate(()=>{
   window.shortcutCloseTrace=[];
   window.shortcutCloseState=()=>({t:performance.now(),focus:document.activeElement?.tagName,id:document.activeElement?.id,cls:document.activeElement?.className,modalOpen:document.body.classList.contains("modal-open"),shown:[...document.querySelectorAll(".modal.show,dialog[open]")].map(e=>e.id||e.className),backdrop:document.querySelectorAll(".modal-backdrop").length,settingsDisplay:getComputedStyle(document.getElementById("configModal")).display});
   for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])document.getElementById("configModal").addEventListener(type,()=>window.shortcutCloseTrace.push({type,...window.shortcutCloseState()}));
   window.addEventListener("keydown",e=>{if(e.ctrlKey&&(e.key.toLowerCase()==="k"||e.key==="Enter"))window.shortcutCloseTrace.push({type:"capture",key:e.key,target:e.target?.tagName,prevented:e.defaultPrevented,...window.shortcutCloseState()});},true);
   window.addEventListener("keydown",e=>{if(e.ctrlKey&&(e.key.toLowerCase()==="k"||e.key==="Enter"))window.shortcutCloseTrace.push({type:"bubble",key:e.key,target:e.target?.tagName,prevented:e.defaultPrevented,...window.shortcutCloseState()});});
  });
  const fullyClosed=async()=>await page.evaluate(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  const run=async(zoom,height,motion,kind)=>{
    await page.setViewportSize({width:1920,height:840});await page.emulateMedia({reducedMotion:motion});
    await page.evaluate(()=>window.shortcutCloseTrace=[]);
    await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
    await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
    await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
    await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await page.setViewportSize({width:1920,height});
    const before=await page.evaluate(()=>window.shortcutCloseState());
    const shortcut=kind==="search"?"Control+k":"Control+Shift+Enter",dialog=page.locator(kind==="search"?".global-search":".quick-add");
    await page.keyboard.press(shortcut);
    let first=true;
    try{await dialog.waitFor({state:"visible",timeout:800});}catch{first=false;}
    let second=null,blocked=null;
    if(!first){
      const trace=await page.evaluate(()=>window.shortcutCloseTrace.slice());
      const e=trace.find(x=>x.type==="capture");
      blocked=!!e&&(e.modalOpen||e.shown.length>0||e.backdrop>0);
      await settled();
      await page.keyboard.press(shortcut);
      try{await dialog.waitFor({state:"visible",timeout:2000});second=true;}catch{second=false;}
      if(!blocked||!second)fail.push({zoom,height,motion,kind,blocked,second,trace});
    }
    const trace=await page.evaluate(()=>window.shortcutCloseTrace.slice());console.log("SHORTCUT CLOSE DIAGNOSTIC",engine,JSON.stringify({zoom,height,motion,kind,before,first,blocked,second,trace}));
    if(first||second){await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settled();}
    else {await rail.locator(".rail-search").click();const s=page.locator(".global-search");if(await s.isVisible()){await page.keyboard.press("Escape");await s.waitFor({state:"hidden"});await settled();}}
  };
  for(const motion of ["reduce","no-preference"]){for(const kind of ["search","quick"]){for(const [zoom,height] of [[100,840],[160,840],[200,840],[200,700],[100,840],[200,700]])await run(zoom,height,motion,kind);}}
  assert.deepEqual(errors,[]);assert.deepEqual(fail,[],"shortcuts may be intentionally suppressed only while a settings modal still closes; they must work after dismissal");console.log("SHORTCUT CLOSE DIAGNOSTIC PASS",engine);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
