const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
async function reviewLiveThemeFill(browser,engine,{url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/",isolatedPreview=false,rasterDir=process.env.RASTER_DIR||"/tmp/theme-fill-raster"}={}){
 const out=rasterDir;fs.mkdirSync(out,{recursive:true});const preferenceFindings=[];
 for(const width of [390,1440]){
  const mobile=width===390,ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",...(engine==="chromium"?{isMobile:mobile}:{}),hasTouch:mobile,serviceWorkers:"block",reducedMotion:"no-preference",deviceScaleFactor:1});
  try{
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(url);
   if(!isolatedPreview){const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
   if(mobile)await p.locator(".phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await p.locator('[data-bs-target="#configModal"]').filter({visible:true}).first().click();
   const settings=p.locator("#configModal");await settings.locator("#config-display-tab").click();
   const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});
   if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   const settled=()=>p.waitForFunction(()=>!document.getAnimations().some(a=>["week-theme-live-fill","week-color-mode-paint"].includes(a.id)&&a.playState==="running"));
   const card=name=>settings.locator('.choice-card[data-week-background="'+name+'"]');
   await card("lagoon").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="lagoon");await settled();
   await p.waitForTimeout(700);
   await card("glassRose").scrollIntoViewIfNeeded();await p.waitForTimeout(150);
   await p.screenshot({path:path.join(out,engine+"-"+width+"-before.png")});
   const target=card("glassRose"),origin=await target.boundingBox();
   await p.evaluate(()=>{
    window.__fillTrace=[];window.__fillTargets=[];window.__fillStart=null;window.__freezeFill=false;window.__fillClick=null;
    document.addEventListener("click",e=>{if(e.isTrusted&&e.target.closest(".choice-card"))window.__fillClick={x:e.clientX,y:e.clientY};},true);
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,options){
     const animation=animate.call(this,frames,options);
     if(options?.id==="week-theme-live-fill"){
      const el=this;window.__fillTargets.push({id:el.id,cls:el.className,frames,options,rect:el.getBoundingClientRect().toJSON(),image:getComputedStyle(el).backgroundImage});
      if(window.__freezeFill){animation.pause();animation.currentTime=240;}
      if(el.id==="app-container"&&!window.__freezeFill){let count=0;const sample=()=>{const css=getComputedStyle(el),rect=document.querySelector('.choice-card[data-week-background="glassRose"]')?.getBoundingClientRect();window.__fillTrace.push({t:animation.currentTime,radius:parseFloat(css.getPropertyValue("--week-live-fill-radius")),image:css.backgroundImage,rect:rect?.toJSON(),playing:animation.playState,settingsVisible:!!document.querySelector("#configModal.show")});if(++count<48&&animation.playState==="running")requestAnimationFrame(sample);};requestAnimationFrame(sample);}
     }
     return animation;
    };
   });
   await target.click({position:{x:Math.min(12,origin.width/2),y:Math.min(12,origin.height/2)}});
   await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassRose");
   await p.waitForFunction(()=>window.__fillTrace.some(f=>f.radius>0&&f.t>0&&f.t<600)&&window.__fillTargets.some(t=>t.cls?.includes?.("week-settings-surface")));
   const trace=await p.evaluate(()=>({targets:window.__fillTargets,trace:window.__fillTrace,click:window.__fillClick}));
   const root=trace.targets.find(t=>t.id==="app-container"),sheet=trace.targets.find(t=>t.cls.includes?.("week-settings-surface"));
   assert.ok(root&&sheet);assert.equal(root.options.duration,600);assert.ok(root.image.includes("radial-gradient(circle"));assert.ok(sheet.image.includes("radial-gradient(circle"));
   const m=root.image.match(/radial-gradient\(circle at ([\d.]+)px ([\d.]+)px/);assert.ok(m,root.image);assert.ok(Math.abs(+m[1]-trace.click.x)<3&&Math.abs(+m[2]-trace.click.y)<3,JSON.stringify({m,click:trace.click}));
   await settled();
   const frames=await p.evaluate(()=>window.__fillTrace);const radii=frames.filter(f=>f.t>0&&f.t<600&&Number.isFinite(f.radius)).map(f=>f.radius);assert.ok(radii.length>=2&&Math.max(...radii)>Math.min(...radii));assert.ok(frames.every(f=>f.settingsVisible));
   const after=await target.boundingBox();assert.ok(Math.abs(origin.x-after.x)<=2&&Math.abs(origin.y-after.y)<=2,JSON.stringify({origin,after}));
   assert.equal(await p.evaluate(()=>document.documentElement.classList.contains("week-theme-revealing")),false);
   await p.screenshot({path:path.join(out,engine+"-"+width+"-after.png")});
   // Freeze only a second genuine transition at an actual intermediate
   // animation time to save its painted frame for visual inspection.
   const next=card("graphite");await next.scrollIntoViewIfNeeded();await p.evaluate(()=>{window.__freezeFill=true;window.__fillTargets=[];});
   await next.click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="graphite"&&document.getAnimations().some(a=>a.id==="week-theme-live-fill"&&a.playState==="paused"));
   const frozen=await p.evaluate(()=>{const root=document.querySelector("#app-container"),surface=document.querySelector(".week-settings-surface");return {backdrop:getComputedStyle(surface).backdropFilter, radius:getComputedStyle(root).getPropertyValue("--week-live-fill-radius"),root:getComputedStyle(root).backgroundImage,surface:getComputedStyle(surface).backgroundImage,animations:document.getAnimations().filter(a=>a.id==="week-theme-live-fill").length};});
   console.log("LIVE FILL FROZEN",engine,width,JSON.stringify(frozen));assert.ok(parseFloat(frozen.radius)>0&&frozen.animations>1&&frozen.surface.includes("radial-gradient(circle"),JSON.stringify(frozen));
   await p.screenshot({path:path.join(out,engine+"-"+width+"-fill-at-240ms.png")});
   // Closing during the real in-flight fill must retain the new palette,
   // restore all original CSS declarations and allow the very next click.
   const close=settings.locator(".settings-close");const b=await close.boundingBox();assert.ok(await close.evaluate((e,b)=>e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),b));
   await close.click();await settings.waitFor({state:"hidden"});await p.waitForFunction(()=>!document.querySelector(".modal-backdrop")&&!document.getAnimations().some(a=>a.id==="week-theme-live-fill"));
   await p.waitForFunction(()=>!document.querySelector("[data-week-live-fill]"));
   assert.equal(await p.evaluate(()=>document.querySelector("#app-container").style.getPropertyValue("background-image")),"");
   assert.equal(await settings.locator(".week-settings-surface").evaluate(el=>el.style.getPropertyValue("backdrop-filter")),"");
   assert.equal(await p.locator("#app-container").getAttribute("data-week-background"),"graphite");
   await p.locator(mobile?".phone-add":".desktop-quick-add").click();await p.locator(".quick-add").waitFor();await p.locator(".quick-add-close").click();await p.locator(".quick-add").waitFor({state:"hidden"});
   await p.emulateMedia({reducedMotion:"reduce"});if(mobile)await p.locator(".phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await p.locator('[data-bs-target="#configModal"]').filter({visible:true}).first().click();
   await settings.locator("#config-display-tab").click();if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   await p.evaluate(()=>{window.__fillTargets=[];window.__freezeFill=false;});await card("glassJade").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassJade");
   assert.deepEqual(await p.evaluate(()=>window.__fillTargets),[]);
   // Test actual dark-mode selection, same-family switches and a rapid
   // second click while the old palette is still visibly filling.
   await p.emulateMedia({reducedMotion:"no-preference"});
   const mode=settings.locator("#setting-darkTheme"),was=await mode.isChecked();await mode.click();
   await p.waitForFunction(v=>document.querySelector("#app-container").classList.contains("dark-theme")===v,!was);await settled();
   await card("glassRose").scrollIntoViewIfNeeded();
   await p.evaluate(()=>{window.__fillTargets=[];window.__freezeFill=false;});
   await card("glassRose").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassRose");
   await p.waitForFunction(()=>window.__fillTargets.some(t=>t.id==="app-container"));
   // The two glass cards are already visible together. Do not wait on
   // locator actionability during the animation: click the actual second tile.
   const j=card("glassJade"),jr=await j.boundingBox();
   const hit=await j.evaluate((el,r)=>el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),jr);
   assert.ok(hit,"same-family tile must remain clickable during the fill");
   await p.mouse.click(jr.x+jr.width/2,jr.y+jr.height/2);
   await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassJade");await settled();await p.waitForFunction(()=>!document.querySelector("[data-week-live-fill]"));
   assert.equal(await p.evaluate(()=>document.querySelector("#app-container").style.getPropertyValue("background-image")),"");
   assert.equal(await p.locator("#app-container").getAttribute("data-week-background"),"glassJade");
   await p.screenshot({path:path.join(out,engine+"-"+width+"-dark-glass.png")});
   // An actual resized dialog must cancel any lingering decorative fill
   // without reverting the selected palette or leaving inline paint behind.
   await p.evaluate(()=>{window.__freezeFill=true;window.__fillTargets=[];});
   await card("glassFrost").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassFrost"&&document.getAnimations().some(a=>a.id==="week-theme-live-fill"&&a.playState==="paused"));
   await p.setViewportSize({width,height:width===390?760:780});
   await p.waitForFunction(()=>!document.getAnimations().some(a=>a.id==="week-theme-live-fill")&&!document.querySelector("[data-week-live-fill]"));
   assert.equal(await p.locator("#app-container").getAttribute("data-week-background"),"glassFrost");
   assert.equal(await p.evaluate(()=>document.querySelector("#app-container").style.getPropertyValue("background-image")),"");
   // First use an ordinary running animation, not the paused raster probe.
   // Take the media-change timestamp before checking for immediate cleanup.
   let live=null;
   for(const nextName of ["glassRose","glassJade","glassRose","glassJade"]){
     await p.emulateMedia({reducedMotion:"no-preference"});
     await p.evaluate(()=>{window.__freezeFill=false;window.__fillTargets=[];window.__prefChanged=null;const mq=matchMedia("(prefers-reduced-motion: reduce)");mq.addEventListener("change",()=>{window.__prefChanged=performance.now();},{once:true});});
     await card(nextName).click();
     const ready=await p.waitForFunction(()=>{const a=document.getAnimations().find(a=>a.id==="week-theme-live-fill");return a?.playState==="running"&&a.currentTime>10&&a.currentTime<240;},{},{timeout:1500}).then(()=>true,()=>false);
     if(!ready){await settled();continue;}
     const before=await p.evaluate(()=>{const a=document.getAnimations().find(a=>a.id==="week-theme-live-fill");return {time:performance.now(),elapsed:a?.currentTime,playing:a?.playState};});
     await p.emulateMedia({reducedMotion:"reduce"});
     await p.waitForFunction(()=>window.__prefChanged!==null);
     const at=await p.evaluate(()=>({changed:window.__prefChanged,settings:!!document.querySelector("#configModal.show"),palette:document.querySelector("#app-container").dataset.weekBackground}));
     const actual=before.playing==="running"&&before.elapsed<240&&at.changed-before.time<150&&at.changed>=before.time;
     if(actual){
       const cleared=await p.waitForFunction(()=>!document.getAnimations().some(a=>a.id==="week-theme-live-fill")&&!document.querySelector("[data-week-live-fill]"),{},{timeout:120}).then(()=>true,()=>false);
       live=await p.evaluate(({before,at,cleared})=>({before,at,cleared,after:performance.now(),running:document.getAnimations().filter(a=>a.id==="week-theme-live-fill").map(a=>a.currentTime),paint:document.querySelectorAll("[data-week-live-fill]").length,inline:document.querySelector("#app-container").style.getPropertyValue("background-image")}),{before,at,cleared});
       console.log("LIVE FILL RUNNING PREFERENCE CHANGE",engine,width,JSON.stringify(live));
       if(live.after-at.changed<230){await settled();await p.waitForFunction(()=>!document.querySelector("[data-week-live-fill]"));break;}
       live=null;
     }
     await settled();await p.waitForFunction(()=>!document.querySelector("[data-week-live-fill]"));
   }
   assert.ok(live,"need actual running fill during preference change");
   preferenceFindings.push({width,mode:"running",ok:live.cleared&&live.at.settings&&!live.inline,detail:live});
   await p.emulateMedia({reducedMotion:"no-preference"});
   await p.evaluate(()=>{window.__freezeFill=false;window.__fillTargets=[];});
   if(await p.locator("#app-container").getAttribute("data-week-background")==="glassRose"){await card("glassFrost").click();await settled();}
   // The system motion preference can change while a 600 ms reveal is
   // already painting. Keep the settings open; neither resize nor close
   // may be the reason the decorative animation is cancelled.
   await p.evaluate(()=>{window.__freezeFill=true;window.__fillTargets=[];});
   await card("glassRose").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassRose"&&document.getAnimations().some(a=>a.id==="week-theme-live-fill"&&a.playState==="paused"));
   await p.emulateMedia({reducedMotion:"reduce"});
   const cleared=await p.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches&&!document.getAnimations().some(a=>a.id==="week-theme-live-fill")&&!document.querySelector("[data-week-live-fill]"),{},{timeout:650}).then(()=>true,()=>false);
   const activePreference=await p.evaluate(()=>({reduce:matchMedia("(prefers-reduced-motion: reduce)").matches,fill:document.getAnimations().filter(a=>a.id==="week-theme-live-fill").length,paint:document.querySelectorAll("[data-week-live-fill]").length,inline:document.querySelector("#app-container").style.getPropertyValue("background-image"),settings:!!document.querySelector("#configModal.show"),palette:document.querySelector("#app-container").dataset.weekBackground}));
   console.log("LIVE FILL PREFERENCE CHANGE",engine,width,JSON.stringify({cleared,...activePreference}));
   preferenceFindings.push({width,mode:"paused",ok:cleared&&activePreference.settings&&activePreference.palette==="glassRose"&&!activePreference.inline,detail:activePreference});
   // If the old code did not cancel, close and reopen only after recording the failed check.
   if(!cleared){await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await p.waitForFunction(()=>!document.querySelector("[data-week-live-fill]"));if(mobile)await p.locator(".phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await p.locator('[data-bs-target="#configModal"]').filter({visible:true}).first().click();await settings.locator("#config-display-tab").click();if(await modern.getAttribute("aria-pressed")==="false")await modern.click();}
   await p.evaluate(()=>{window.__freezeFill=false;window.__fillTargets=[];});
   await card("glassJade").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassJade");assert.deepEqual(await p.evaluate(()=>window.__fillTargets),[]);
   await p.evaluate(()=>{window.__freezeFill=false;});if(isolatedPreview)assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);assert.deepEqual(errors,[]);
   console.log("LIVE FILL RAPID DARK RESIZE PASS",engine,width);
   console.log("LIVE FILL PASS",engine,width,JSON.stringify({actualRadii:radii.slice(0,5),last:radii.at(-1),origin:trace.click,root:root.frames,surfaces:trace.targets.length,frozenRadius:frozen.radius}));
  }finally{await ctx.close();}
 }
 console.log("LIVE FILL PREFERENCE RESULTS",engine,JSON.stringify(preferenceFindings));assert.deepEqual(preferenceFindings.filter(f=>!f.ok),[],"active theme fill must stop promptly when reduced motion is enabled");
}
module.exports={reviewLiveThemeFill};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewLiveThemeFill(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
