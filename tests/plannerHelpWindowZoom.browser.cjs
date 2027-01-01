const assert=require("node:assert/strict");
async function reviewHelpWindowZoom(browser,engine){
 const context=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
 const errors=[],failures=[];
 try{
  const p=await context.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
  const rail=p.locator(".desktop-planner .side-bar"),settings=p.locator("#configModal"),tips=p.locator("#tipsModal"),about=p.locator("#aboutModal");
  const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  const stable=async modal=>{await modal.waitFor();await modal.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
  const inspect=async(modal,label)=>{
   await stable(modal);const g=await modal.evaluate(el=>{function r(n){if(!n)return null;const x=n.getBoundingClientRect();return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,client:n.clientHeight,scroll:n.scrollHeight,overflow:getComputedStyle(n).overflowY};}return {shown:el.classList.contains("show"),opacity:Number(getComputedStyle(el).opacity),zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight],surface:r(el.querySelector(".modal-content")),header:r(el.querySelector(".modal-header")),body:r(el.querySelector(".modal-body")),footer:r(el.querySelector(".modal-footer")),outer:r(el)}});const fit=g.shown&&g.opacity>.95&&g.surface.left>=-1&&g.surface.right<=g.viewport[0]+1&&g.surface.top>=-1&&g.surface.bottom<=g.viewport[1]+1;console.log("HELP WINDOW GEOMETRY",engine,label,JSON.stringify({fit,...g}));if(!fit)failures.push({label,g});
  };
  const hit=async(loc,label)=>{
   await loc.scrollIntoViewIfNeeded();const m=await loc.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,top:r.top,bottom:r.bottom,left:r.left,right:r.right,hit:el.contains(document.elementFromPoint(x,y)),vw:innerWidth,vh:innerHeight}});const ok=m.hit&&m.left>=-1&&m.right<=m.vw+1&&m.top>=-1&&m.bottom<=m.vh+1;console.log("HELP WINDOW HIT",engine,label,JSON.stringify({ok,...m}));if(!ok)failures.push({label,m});return ok;
  };
  const click=async(loc,label)=>{if(await hit(loc,label))await loc.click({timeout:2500});else await loc.press("Enter");};
  const openSettings=async()=>{await rail.locator('[data-bs-target="#configModal"]').click();await stable(settings);};
  await settle();await openSettings();await settings.locator("#config-display-tab").click();const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();await p.locator('#app-container[data-week-background="glassClear"]').waitFor();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();
  for(const [zoom,height,motion] of [[100,840,"reduce"],[160,540,"reduce"],[200,700,"reduce"],[200,540,"reduce"],[200,420,"no-preference"]]){
   const label=zoom+"% "+height+" "+motion;await p.emulateMedia({reducedMotion:motion});await p.setViewportSize({width:1920,height:840});await openSettings();await settings.locator("#config-display-tab").click();await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);await p.waitForFunction(v=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-v/100)<.01,zoom);await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();
   await p.setViewportSize({width:1920,height});await rail.locator('[data-bs-target="#tipsModal"]').click();await inspect(tips,label+" guide");
   await click(tips.locator(".guide-next"),label+" guide next");await inspect(tips,label+" guide step2");await click(tips.locator(".help-modes button").nth(1),label+" reference");await inspect(tips,label+" reference");
   await click(tips.locator(".tips-categories button").last(),label+" reference data");await click(tips.locator(".modal-footer button").last(),label+" reference next");await click(tips.locator(".tips-close"),label+" tips close");await tips.waitFor({state:"hidden"});await settle();
   await openSettings();await settings.locator("#config-general-tab").click();await settings.getByRole("button",{name:"About",exact:true}).click();await inspect(about,label+" about");
   await click(about.locator(".about-credits summary"),label+" credits expand");assert.equal(await about.locator(".about-credits").evaluate(el=>el.open),true);await inspect(about,label+" credits expanded");
   await hit(about.locator(".about-license a").last(),label+" license reachable");await click(about.locator(".about-close"),label+" about close");await about.waitFor({state:"hidden"});await settle();
  }
  await p.setViewportSize({width:1920,height:840});await rail.locator('[data-bs-target="#tipsModal"]').click();await stable(tips);await p.setViewportSize({width:390,height:800});await p.locator(".phone-planner").waitFor();await inspect(tips,"responsive to phone");await click(tips.locator(".tips-close"),"responsive tips close");await tips.waitFor({state:"hidden"});await settle();
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"help and about controls must remain visible and usable within the physical viewport");console.log("HELP WINDOW ZOOM PASS",engine);
 }finally{await context.close()}
}
module.exports={reviewHelpWindowZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewHelpWindowZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
