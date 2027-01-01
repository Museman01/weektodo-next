const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function stationary(locator){
 const result=await locator.evaluate(el=>({scale:getComputedStyle(el).scale,animation:getComputedStyle(el).animationName,keyframes:el.getAnimations().flatMap(a=>a.effect?.getKeyframes()||[]).filter(f=>f.scale&&f.scale!=="1"&&f.scale!=="none")}));
 assert.ok(["none","1"].includes(result.scale),JSON.stringify(result));assert.equal(result.keyframes.length,0,JSON.stringify(result));
 assert.ok(!result.animation.includes("week-check-tap"),JSON.stringify(result));
}
async function press(page,locator,check=locator){
 await locator.scrollIntoViewIfNeeded();const b=await locator.boundingBox();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
 await pause(130);await stationary(check);await page.mouse.up();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const width of [390,1440]){
   const mobile=width===390;
   const ctx=await browser.newContext({viewport:{width,height:840},isMobile:mobile,hasTouch:mobile,locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   if(mobile)await page.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
   else await page.locator('[data-bs-target="#configModal"]').filter({visible:true}).first().click();
   const settings=page.locator("#configModal");await settings.locator("#config-display-tab").click();
   const categoryName=(await settings.locator(".background-picker .theme-categories button[aria-pressed=false]").first().innerText()).trim();
   const category=settings.locator(".background-picker .theme-categories").getByRole("button",{name:categoryName,exact:true});
   await press(page,category);await stationary(category);
   await page.waitForFunction(()=>!document.querySelector(".background-group--animated")?.getAnimations().some(a=>a.playState==="running"));
   await page.evaluate(()=>{
    window.themeTransitionSeen=[];window.themeCanvasPaints=[];
    new MutationObserver(()=>{for(const value of ["week-theme-revealing","week-color-mode-fading"])if(document.documentElement.classList.contains(value))window.themeTransitionSeen.push(value)}).observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,options){if(options?.id==="week-theme-canvas-paint")window.themeCanvasPaints.push({frames,options,target:this.id});return animate.call(this,frames,options);};
   });
   const value=await settings.locator("input[name=week-background]:not(:checked)").first().getAttribute("value");
   const card=settings.locator('.choice-card[data-week-background="'+value+'"]'),radio=settings.locator('input[name=week-background][value="'+value+'"]');
   await press(page,card);
   await page.waitForFunction(el=>el.checked,await radio.elementHandle());
   for(let i=0;i<8;i++){await stationary(card);await pause(30);}
   await page.waitForFunction(()=>!document.documentElement.classList.contains("week-theme-revealing"));
   const mode=settings.locator("#setting-darkTheme"),thumb=mode.locator("xpath=following-sibling::*").locator(".settings-switch-thumb");
   const was=await mode.isChecked();await press(page,mode,thumb);
   await page.waitForFunction(({el,was})=>el.checked!==was,{el:await mode.elementHandle(),was});
   for(let i=0;i<8;i++){await stationary(thumb);await pause(30);}
   const transitions=await page.evaluate(()=>({seen:window.themeTransitionSeen,paints:window.themeCanvasPaints}));
   assert.deepEqual(transitions.seen,[],"the live settings dialog must never be split from a planner snapshot");
   for(const paint of transitions.paints){assert.equal(paint.target,"app-container");assert.ok(paint.options.duration<=200);assert.ok(paint.frames.every(f=>Object.keys(f).every(k=>k==="backgroundColor")));}
   // Cross-family changes commit the controls once and optionally animate
   // only the canvas paint. Closing must cancel this paint, not a style change.
   await page.waitForFunction(()=>!document.documentElement.classList.contains("week-color-mode-fading"));
   const nextValue=await settings.locator("input[name=week-background]:not(:checked)").first().getAttribute("value");
   const nextCard=settings.locator('.choice-card[data-week-background="'+nextValue+'"]');
   await press(page,nextCard);
   await page.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,nextValue);
   assert.deepEqual(await page.evaluate(()=>window.themeTransitionSeen),[]);
   const close=settings.locator(".settings-close");
   const clickAtVisibleCenter=async locator=>{
    const rect=await locator.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    assert.ok(await locator.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y}),"visible control must receive real pointer input");
    if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
   };
   await clickAtVisibleCenter(close);await settings.waitFor({state:"hidden"});
   await page.waitForFunction(()=>!document.querySelector(".modal-backdrop"));
   assert.equal(await page.evaluate(()=>document.documentElement.classList.contains("week-theme-revealing")),false);
   const add=page.locator(mobile?".phone-add":".desktop-quick-add");
   await clickAtVisibleCenter(add);const quick=page.locator(".quick-add");await quick.waitFor({state:"visible"});
   await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
   assert.equal(await page.evaluate(()=>document.getElementById("app-container").getAnimations().filter(a=>a.id==="week-theme-canvas-paint"&&a.playState==="running").length),0);
   console.log(width+"px live settings close and first planner action work during canvas-only theme paint.");
   assert.deepEqual(errors,[]);
   console.log(width+"px theme cards/category/dark-mode thumb remain stationary when pressed and selected; no split snapshot, canvas paint only.");
   await ctx.close();
  }
  await require("./plannerColorModeAndIcons.browser.cjs").reviewColorModeAndIcons(browser,"chromium");
  await require("./plannerModalFirstClose.browser.cjs").reviewModalFirstClose(browser,"chromium");
  await require("./plannerSettingsHandoff.browser.cjs").reviewSettingsHandoff(browser,"chromium");
  await require("./plannerListReorderClose.browser.cjs").reviewListReorderClose(browser,"chromium");
  await require("./plannerRecurringHandoff.browser.cjs").reviewRecurringHandoff(browser,"chromium");
  await require("./plannerSearchZoom.browser.cjs").reviewSearchZoom(browser,"chromium");
  await require("./plannerQuickAddZoom.browser.cjs").reviewQuickAddZoom(browser,"chromium");
  await require("./plannerRepeatZoom.browser.cjs").reviewRepeatZoom(browser,"chromium");
  await require("./plannerClipboardZoom.browser.cjs").reviewClipboardZoom(browser,"chromium");
  await require("./plannerShortWindowZoom.browser.cjs").reviewShortWindowZoom(browser,"chromium");
  await require("./plannerSettingsWindowZoom.browser.cjs").reviewSettingsWindowZoom(browser,"chromium");
  await require("./plannerManagerZoom.browser.cjs").reviewManagerZoom(browser,"chromium");
  await require("./plannerHelpWindowZoom.browser.cjs").reviewHelpWindowZoom(browser,"chromium");
  await require("./plannerNarrowSettingsZoom.browser.cjs").reviewNarrowSettingsZoom(browser,"chromium");
  await require("./plannerBackupConfirmAudit.browser.cjs").reviewBackupConfirmation(browser,"chromium");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
