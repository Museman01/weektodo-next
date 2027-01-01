const assert=require("node:assert/strict");
async function reviewNarrowSettingsZoom(browser,engine,options={}){
 const c=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"}),failures=[],errors=[];
 try{
  const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  await p.locator(".desktop-planner").waitFor();const w=p.locator("#welcomeModal");if(!options.isolatedPreview||await w.isVisible()){await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
  const settings=p.locator("#configModal"),gear=p.locator(".desktop-planner .side-bar [data-bs-target='#configModal']"),close=settings.locator(".settings-close"),display=settings.locator("#config-display-tab"),slider=settings.locator("#setting-zoom");
  const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  const open=async()=>{await gear.click();await settings.waitFor();await stable();};
  const stable=async()=>{await settings.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
  const setZoom=async zoom=>{await slider.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);await p.waitForFunction(v=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-v/100)<.01,zoom);};
  const hit=async(loc,label)=>{
    await loc.scrollIntoViewIfNeeded();const m=await loc.evaluate(el=>{const r=n=>{const b=n.getBoundingClientRect();return {x:b.left,y:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};const b=r(el),ancestor=el.closest(".settings-content,.settings-navigation,.week-settings-header"),clip=ancestor?r(ancestor):null;return {b,clip,hit:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),scrollLeft:ancestor?.scrollLeft,viewport:[innerWidth,innerHeight]};});
    const {b,clip,viewport:v}=m,fit=m.hit&&b.x>=-1&&b.right<=v[0]+1&&b.y>=-1&&b.bottom<=v[1]+1&&(!clip||b.x>=clip.x-1&&b.right<=clip.right+1);console.log("NARROW SETTINGS HIT",engine,label,JSON.stringify({fit,...m}));if(!fit)failures.push({label,m});return fit;
  };
  const click=async(loc,label)=>{if(await hit(loc,label))await loc.click({timeout:3000});else await loc.press("Enter");};
  const inspect=async(label)=>{
    await stable();const m=await settings.evaluate(el=>{const r=n=>{const b=n.getBoundingClientRect(),s=getComputedStyle(n);return {x:b.left,y:b.top,right:b.right,bottom:b.bottom,cw:n.clientWidth,sw:n.scrollWidth,ch:n.clientHeight,sh:n.scrollHeight,overflowX:s.overflowX}};return {compact:el.dataset.settingsCompactZoom,shown:el.classList.contains("show"),opacity:Number(getComputedStyle(el).opacity),zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight],surface:r(el.querySelector(".week-settings-surface")),nav:r(el.querySelector(".settings-navigation")),content:r(el.querySelector(".settings-content"))};});
    const {surface:s,content,nav,viewport:v}=m,fit=m.shown&&m.opacity>.95&&s.x>=-1&&s.right<=v[0]+1&&s.y>=-1&&s.bottom<=v[1]+1&&content.sw<=content.cw+1&&nav.sw<=nav.cw+1;console.log("NARROW SETTINGS GEOMETRY",engine,label,JSON.stringify({fit,...m}));if(!fit)failures.push({label,m});
  };
  await open();await display.click();const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();await close.click();await settings.waitFor({state:"hidden"});await settle();
  for(const [width,zoom,motion] of [[1100,100,"reduce"],[1100,160,"reduce"],[1100,200,"reduce"],[900,160,"reduce"],[900,200,"reduce"],[800,200,"no-preference"],[720,200,"reduce"]]){
    const label=width+"px/"+zoom+"%/"+motion;
    await p.setViewportSize({width:1920,height:840});await p.emulateMedia({reducedMotion:motion});await open();await display.click();await setZoom(zoom);await close.click();await settings.waitFor({state:"hidden"});await settle();
    await p.setViewportSize({width,height:720});await open();await click(display,label+" display");await inspect(label+" display");
    await hit(slider,label+" slider");await hit(settings.locator("#setting-darkTheme"),label+" dark-mode switch");
    const name=(await p.locator("#app-container").getAttribute("data-week-background"))==="glassClear"?"glassAmber":"glassClear",choice=settings.locator('.choice-card[data-week-background="'+name+'"]');await click(choice,label+" finish");await p.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,name);await inspect(label+" finish selected");
    await click(settings.locator("#config-general-tab"),label+" general");await inspect(label+" general");await hit(settings.locator("#startup-view"),label+" startup picker");
    await click(settings.locator("#startup-view"),label+" open startup picker");const popup=settings.locator("#startup-view-options");await popup.waitFor();await hit(popup.getByRole("option").first(),label+" startup option");await p.keyboard.press("Escape");await popup.waitFor({state:"hidden"});
    await click(close,label+" close");await settings.waitFor({state:"hidden"});await settle();
  }
  // Resize and change the actual range while the settings window stays open.
  await p.setViewportSize({width:800,height:720});await open();await click(display,"responsive initial display");
  const marker=()=>settings.getAttribute("data-settings-compact-zoom");
  assert.equal(await marker(),"true");await slider.focus();
  await slider.press("Home");await p.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)===.5);await inspect("responsive zoom 50");assert.equal(await marker(),null);assert.equal(await slider.evaluate(el=>document.activeElement===el),true);
  await slider.press("End");await p.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)===2);await inspect("responsive zoom 200");assert.equal(await marker(),"true");assert.equal(await slider.evaluate(el=>document.activeElement===el),true);
  await p.setViewportSize({width:1920,height:840});await p.waitForFunction(()=>!document.querySelector("#configModal").dataset.settingsCompactZoom);await inspect("responsive wide");assert.equal(await slider.evaluate(el=>document.activeElement===el),true);
  await p.setViewportSize({width:800,height:720});await p.waitForFunction(()=>document.querySelector("#configModal").dataset.settingsCompactZoom==="true");await inspect("responsive compact reopen");assert.equal(await slider.evaluate(el=>document.activeElement===el),true);
  const dark=settings.locator("#setting-darkTheme");await dark.focus();await p.setViewportSize({width:390,height:800});await p.locator(".phone-planner").waitFor();await p.waitForFunction(()=>document.querySelector("#configModal").currentCSSZoom===1);await inspect("responsive actual phone");assert.equal(await marker(),null);assert.equal(await settings.getAttribute("data-settings-mode"),"detail");assert.equal(await dark.evaluate(el=>document.activeElement===el),true);await click(close,"responsive mobile close");await settings.waitFor({state:"hidden"});await settle();
  await p.setViewportSize({width:1920,height:840});await open();await display.click();await setZoom(100);await close.click();await settings.waitFor({state:"hidden"});
  if(options.isolatedPreview){const isolation=await p.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));assert.ok(!isolation.dbs.includes("weekToDo"));}
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"narrow desktop settings must keep all shown controls reachable, without horizontal overflow");console.log("NARROW SETTINGS ZOOM PASS",engine);
 }finally{await c.close();}
}
module.exports={reviewNarrowSettingsZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewNarrowSettingsZoom(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
