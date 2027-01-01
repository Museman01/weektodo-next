const assert=require("node:assert/strict");
async function reviewSettingsWindowZoom(browser,engine,options={}){
 const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
 const failures=[],errors=[];
 try{
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  await p.locator(".desktop-planner").waitFor();
  const w=p.locator("#welcomeModal");
  if(!options.isolatedPreview||await w.isVisible()){await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
  const settings=p.locator("#configModal"),rail=p.locator(".desktop-planner .side-bar"),gear=rail.locator('[data-bs-target="#configModal"]'),close=settings.locator(".settings-close"),display=settings.locator("#config-display-tab"),slider=settings.locator("#setting-zoom");
  const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  const setZoom=async zoom=>{await slider.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);await p.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);};
  const open=async()=>{await settle();await gear.click();await settings.waitFor();};
  const hit=async(loc,label)=>{await loc.scrollIntoViewIfNeeded();const m=await loc.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,top:r.top,bottom:r.bottom,left:r.left,right:r.right,hit:el.contains(document.elementFromPoint(x,y)),vw:innerWidth,vh:innerHeight}});console.log("SETTINGS WINDOW HIT",engine,label,JSON.stringify(m));if(!m.hit||m.left<-1||m.right>m.vw+1||m.top<-1||m.bottom>m.vh+1)failures.push({label,m});return m.hit;};
  const click=async(loc,label)=>{if(await hit(loc,label))await loc.click();else await loc.press("Enter");};
  const inspect=async(label)=>{
   if(label.includes("no-preference"))await settings.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const g=await settings.evaluate(el=>{function r(n){const x=n.getBoundingClientRect(),s=getComputedStyle(n);return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,width:x.width,height:x.height,client:n.clientHeight,scroll:n.scrollHeight,overflow:s.overflowY};}return {zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight],surface:r(el.querySelector(".week-settings-surface")),header:r(el.querySelector(".week-settings-header")),nav:r(el.querySelector(".settings-navigation")),content:r(el.querySelector(".settings-content")),outer:r(el)}});
   const fit=g.surface.left>=-1&&g.surface.right<=g.viewport[0]+1&&g.surface.top>=-1&&g.surface.bottom<=g.viewport[1]+1;
   const presentation=await settings.evaluate(el=>({shown:el.classList.contains("show"),opacity:Number(getComputedStyle(el).opacity)}));
   console.log("SETTINGS WINDOW PAINT",engine,label,JSON.stringify(presentation));
   if(!presentation.shown||(label.includes("reopen")||label.includes("reduce"))&&presentation.opacity<.95)failures.push({label,presentation});
   console.log("SETTINGS WINDOW GEOMETRY",engine,label,JSON.stringify({fit,...g}));if(!fit)failures.push({label,g});
  };
  await settle();await open();await display.click();
  const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();await p.locator('#app-container[data-week-background="glassClear"]').waitFor();await close.click();await settings.waitFor({state:"hidden"});await settle();
  for(const [zoom,height,motion] of [[100,840,"reduce"],[160,840,"reduce"],[200,840,"reduce"],[200,700,"reduce"],[200,540,"reduce"],[200,420,"reduce"],[200,540,"no-preference"],[200,420,"no-preference"]]){
   const label=zoom+"% "+height+" "+motion;
   await p.emulateMedia({reducedMotion:motion});
   await p.setViewportSize({width:1920,height:840});await open();await display.press("Enter");await setZoom(zoom);
   await inspect(label+" immediate");await click(close,label+" initial close");await settings.waitFor({state:"hidden"});await settle();
   await p.setViewportSize({width:1920,height});await open();await inspect(label+" reopen");
   await click(display,label+" display nav");await slider.waitFor();await hit(slider,label+" zoom control");
   // Keyboard recovery is a real user action and must remain possible.
   await slider.focus();await slider.press("Home");await p.waitForFunction(()=>parseFloat(document.querySelector(".app-body").style.zoom)===50||Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-.5)<.01);
   await slider.press("End");await p.waitForFunction(()=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-2)<.01);
   await setZoom(100);await click(close,label+" recovery close");await settings.waitFor({state:"hidden"});await settle();
  }
  if(options.isolatedPreview){
   const isolation=await p.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
   assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);
   assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
   assert.ok(!isolation.dbs.includes("weekToDo"));
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"settings surface, category navigation, close and zoom slider must fit and remain reachable");console.log("SETTINGS WINDOW ZOOM PASS",engine);
 }finally{await ctx.close()}
}
module.exports={reviewSettingsWindowZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewSettingsWindowZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
