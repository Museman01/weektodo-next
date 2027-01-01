const assert=require("node:assert/strict");
async function reviewColorModeAndIcons(browser,engine){
 for(const width of [390,1440])for(const motion of ["no-preference","reduce"]){
  const mobile=width===390,ctx=await browser.newContext({viewport:{width,height:840},...(engine==="chromium"?{isMobile:mobile}:{}),hasTouch:mobile,locale:"en-US",serviceWorkers:"block",reducedMotion:motion});
  try{
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=page.locator(mobile?".phone-planner":".desktop-planner"),settings=page.locator("#configModal");
   async function center(button,label){
    await button.waitFor({state:"visible"});
    const b=await button.evaluate(el=>{const r=el.getBoundingClientRect(),icon=el.querySelector("i"),g=icon.getBoundingClientRect(),p=getComputedStyle(icon,"::before");
     return {dx:(g.left+g.right-r.left-r.right)/2,dy:(g.top+g.bottom-r.top-r.bottom)/2,w:r.width,h:r.height,icon:g.width,vertical:p.verticalAlign}});
    assert.ok(Math.abs(b.dx)<=1.75&&Math.abs(b.dy)<=1.75,label+" "+JSON.stringify(b));
   }
   async function openSettings(){
    if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
    else await planner.locator('.side-bar [data-bs-target="#configModal"]').click();
    await settings.waitFor({state:"visible"});await settings.locator("#config-display-tab").click();
   }
   const initialAdd=planner.locator(mobile?".phone-add":".desktop-quick-add");await initialAdd.click();
   const seed=page.locator(".quick-add");await seed.locator("#quick-add-title").fill("Retained task during palette changes");
   await seed.locator(".quick-add-submit").click();await seed.waitFor({state:"hidden"});
   await planner.getByText("Retained task during palette changes",{exact:true}).waitFor();
   await openSettings();
   await page.evaluate(()=>{
    window.colorModePaints=[];
    const original=Element.prototype.animate;
    const sampler=document.createElement("canvas");sampler.width=sampler.height=1;
    const paintContext=sampler.getContext("2d",{willReadFrequently:true});const colorCache=new Map();
    Element.prototype.animate=function(frames,options){
     const effect=original.call(this,frames,options);
     if(options?.id==="week-color-mode-paint"){
      const record={target:this.id||this.className,frames,options,mid:false};window.colorModePaints.push(record);
      if(record.target==="app-container"||String(record.target).includes("week-settings-surface")){
       const start=frames[0],end=frames[1],el=this;
       // The first genuine painted frame can arrive at 17 ms on Firefox.
       // Compare numerical colors, not CSS serialization or a time-window guess.
       const channels=value=>{
        if(!value||!CSS.supports("color",value))return null;
        if(colorCache.has(value))return colorCache.get(value);
        // Normalize all computed color spaces (including Chromium's Oklab
        // interpolation) to actual sRGB pixels, avoiding serialization-only differences.
        paintContext.clearRect(0,0,1,1);
        paintContext.fillStyle="transparent";paintContext.fillStyle=value;
        paintContext.fillRect(0,0,1,1);
        const rgba=Array.from(paintContext.getImageData(0,0,1,1).data);
        colorCache.set(value,rgba);return rgba;
       };
       const distinct=(a,b)=>{
        const x=channels(a),y=channels(b);
        if(!x||!y)return false;
        // Two 8-bit steps allow for canvas premultiplied-alpha rounding.
        return x.some((v,i)=>Math.abs(v-y[i])>2);
       };
       const sample=()=>{
        if(effect.playState==="finished"||effect.playState==="idle")return;
        const t=effect.currentTime;
        if(t>0&&t<options.duration){
         const css=getComputedStyle(el);
         const colors={backgroundColor:css.backgroundColor,color:css.color};
         if(Object.keys(colors).every(k=>distinct(start[k],end[k])&&distinct(colors[k],start[k])&&distinct(colors[k],end[k]))){
          record.mid={t,colors,rgba:Object.fromEntries(Object.keys(colors).map(k=>[k,[channels(start[k]),channels(colors[k]),channels(end[k])]]))};return;
         }
        }
        requestAnimationFrame(sample);
       };requestAnimationFrame(sample);
      }
     }
     return effect;
    };
   });
   for(const theme of ["classic","graphite","glassPrism"]){
    if(theme!=="classic"){
     const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});
     if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
     await settings.locator('.choice-card[data-week-background="'+theme+'"]').click();
     await page.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,theme);
    }
    const toggle=settings.locator("#setting-darkTheme"),close=settings.locator(".settings-close");
    await center(close,"settings "+theme);
    for(let n=0;n<2;n++){
     const old=await toggle.isChecked();const closeBefore=await close.boundingBox();
     await page.evaluate(()=>{window.colorModePaints=[];});
     await toggle.click();await page.waitForFunction(v=>document.querySelector("#app-container").classList.contains("dark-theme")===v,!old);
     if(motion==="no-preference"){
      await page.waitForFunction(()=>window.colorModePaints.some(p=>p.target==="app-container")&&window.colorModePaints.some(p=>String(p.target).includes("week-settings-surface")));
      await page.waitForFunction(()=>window.colorModePaints.some(p=>p.mid&&p.target==="app-container"));
      await page.waitForFunction(()=>window.colorModePaints.some(p=>p.mid&&String(p.target).includes("week-settings-surface")));
      console.log("COLOR MODE REAL PAINT PASS",engine,width,theme,n,JSON.stringify(await page.evaluate(()=>window.colorModePaints.filter(p=>p.mid).map(p=>({target:p.target,...p.mid})))));
      assert.ok(await page.evaluate(()=>window.colorModePaints.every(p=>p.frames.every(f=>Object.keys(f).every(k=>/^(backgroundColor|color|border(?:Top|Right|Bottom|Left)Color|--week-bloom|--week-petal)$/.test(k))))));
     }else{
      assert.deepEqual(await page.evaluate(()=>window.colorModePaints),[]);
     }
     await page.waitForFunction(()=>!document.getAnimations().some(a=>a.id==="week-color-mode-paint"&&a.playState==="running"));
     const closeAfter=await close.boundingBox();
     assert.ok(Math.abs(closeAfter.x-closeBefore.x)<=1&&Math.abs(closeAfter.y-closeBefore.y)<=1);
     await center(close,"settings after "+theme);
    }
   }
   // Reverse mode while the first paint is still running, then close
   // settings during a fresh fade and ensure the very first planner action works.
   const mode=settings.locator("#setting-darkTheme"),initial=await mode.isChecked();
   await mode.click();await page.waitForFunction(v=>document.querySelector("#app-container").classList.contains("dark-theme")===v,!initial);
   await mode.click();await page.waitForFunction(v=>document.querySelector("#app-container").classList.contains("dark-theme")===v,initial);
   await page.waitForFunction(()=>!document.getAnimations().some(a=>a.id==="week-color-mode-paint"&&a.playState==="running"));
   await mode.click();await page.waitForFunction(v=>document.querySelector("#app-container").classList.contains("dark-theme")===v,!initial);
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.id==="week-color-mode-paint"&&a.playState==="running").length),0);
   assert.equal(await planner.getByText("Retained task during palette changes",{exact:true}).count(),1);
   const add=planner.locator(mobile?".phone-add":".desktop-quick-add");await add.click();
   const quick=page.locator(".quick-add");await center(quick.locator(".quick-add-close"),"quick add");
   await quick.locator("#quick-add-title").fill("Alignment task");await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
   await planner.getByRole("button",{name:"Details for Alignment task",exact:true}).click();
   const detail=page.locator("#toDoModal");await detail.waitFor({state:"visible"});await center(detail.locator(".task-details-close"),"task details");
   await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
   if(!mobile){
    await planner.locator('.side-bar [data-bs-target="#RecurrentEventsModal"]').click();
    const manager=page.locator("#RecurrentEventsModal");await center(manager.locator(".recurring-close"),"recurrence manager");
    await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
    await page.keyboard.press("Control+k");const search=page.locator(".global-search");await center(search.locator(".search-close"),"global search");await search.locator(".search-close").click();await search.waitFor({state:"hidden"});
    await planner.locator('.side-bar [data-bs-target="#tipsModal"]').click();
    const tips=page.locator("#tipsModal");await center(tips.locator(".tips-close"),"tips");await tips.locator(".tips-close").click();await tips.waitFor({state:"hidden"});
   }
   await openSettings();if(mobile){await settings.locator(".settings-back").click();}await settings.locator("#config-general-tab").click();
   await settings.getByRole("button",{name:"About",exact:true}).click();
   const about=page.locator("#aboutModal");await center(about.locator(".about-close"),"about");
   await about.locator(".about-close").click();await about.waitFor({state:"hidden"});
   assert.equal(await planner.getByText("Retained task during palette changes",{exact:true}).count(),1);
   assert.deepEqual(errors,[]);console.log("COLOR MODE AND ICONS PASS",engine,width,motion);
  }finally{await ctx.close()}
 }
 await require("./plannerColorModePaintBudget.browser.cjs").reviewModePaintBudget(browser,engine);
 await require("./plannerCloseIconOptical.browser.cjs").reviewCloseIconOptical(browser,engine);
 await require("./plannerCloseIconOptical.browser.cjs").reviewCloseIconOptical(browser,engine,"active");
}
module.exports={reviewColorModeAndIcons};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewColorModeAndIcons(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}
