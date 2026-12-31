const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const original=["glassClear","glassSilk","glassPrism","glassFrost"];
const ids=["glassPearl","glassJade","glassAmber","glassSmoke","glassRose"];
const names=["Moon Pearl","Jade","Amber","Smoked Quartz","Rose Satin"];
const zh=["月光","翡翠","琥珀","烟晶","蔷薇"];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const width of [320,1440]){
   const mobile=width===320;
   const ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",isMobile:mobile,hasTouch:mobile,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=page.locator(mobile?".phone-planner":".desktop-planner"),rail=planner.locator(mobile?".phone-navigation":".side-bar");
   const settings=page.locator("#configModal"),surface=settings.locator(".week-settings-surface");
   async function open(){
    if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
    else await rail.locator('[data-bs-target="#configModal"]').click();
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".background-picker .theme-categories button").first();
    if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   }
   async function select(id){
    const card=settings.locator('.choice-card[data-week-background="'+id+'"]');await card.click();
    await page.waitForFunction(v=>document.querySelector("#app-container")?.dataset.weekBackground===v,id);
    const c=await card.evaluate(e=>({scale:getComputedStyle(e).scale,animation:getComputedStyle(e).animationName}));
    assert.ok(["none","1"].includes(c.scale));assert.equal(c.animation,"none");
   }
   await open();
   const choices=settings.locator('.choice-card[data-background-family="glass"]');assert.equal(await choices.count(),10);assert.equal(await choices.locator(".choice-description").count(),0);
   const checkNames=async expected=>{
    for(let i=0;i<ids.length;i++){
     const card=settings.locator('.choice-card[data-week-background="'+ids[i]+'"]');
     assert.equal(await card.locator(".choice-title").innerText(),expected[i]);assert.equal((await card.innerText()).trim(),expected[i]);
     const b=await card.boundingBox();assert.ok(b.x>=-1&&b.x+b.width<=width+1&&b.height<=90,JSON.stringify(b));
     assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
   };
   await checkNames(names);
   for(const dark of [false,true]){
    const mode=settings.locator("#setting-darkTheme");
    if(await mode.isChecked()!==dark)await mode.setChecked(dark);
    await page.waitForFunction(d=>document.querySelector("#app-container")?.classList.contains("dark-theme")===d,dark);
    const originalSignatures=[];
    for(const id of original){
     const card=settings.locator('.choice-card[data-week-background="'+id+'"]');
     const thumb=await card.evaluate(el=>{
      const swatch=el.querySelector(".background-swatch"),block=swatch.querySelector(".swatch-block"),accent=swatch.querySelector(".swatch-accent");
      const sample=getComputedStyle(swatch),front=getComputedStyle(block),label=getComputedStyle(el);
      const rgb=color=>color.match(/[\d.]+/g).map(Number);
      const lum=values=>values.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
      const a=lum(rgb(label.color)),b=lum(rgb(label.backgroundColor));
      return {canvas:sample.backgroundColor,surface:front.backgroundColor,accent:getComputedStyle(accent).backgroundColor,paint:front.backgroundImage,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
     });
     assert.ok(thumb.contrast>=4.5,JSON.stringify({id,thumb}));
     assert.ok(thumb.paint.includes("gradient"),JSON.stringify({id,thumb}));
     await select(id);
     const ui=await page.evaluate(mobile=>{
      const root=document.querySelector("#app-container"),rail=root.querySelector(mobile?".phone-navigation":".desktop-planner > .side-bar"),surface=root.querySelector("#configModal .week-settings-surface");
      const css=getComputedStyle(root),railPaint=getComputedStyle(rail,mobile?null:"::before");
      return {canvas:css.getPropertyValue("--week-canvas").trim(),glass:css.getPropertyValue("--glass-surface").trim(),rail:railPaint.backgroundImage,railTone:railPaint.backgroundColor,surface:getComputedStyle(surface).backgroundImage,filter:railPaint.backdropFilter,expected:css.getPropertyValue(mobile?"--glass-mobile-filter":"--glass-filter").trim()};
     },mobile);
     const radius=value=>Number(value.match(/blur\(([.0-9]+)px\)/)[1]);
     assert.equal(radius(ui.filter),radius(ui.expected),JSON.stringify({id,ui}));
     assert.ok(ui.rail.includes("gradient")&&ui.surface.includes("gradient"));
     originalSignatures.push({id,thumb,ui});
    }
    const rgb=color=>color.match(/[\d.]+/g).slice(0,3).map(Number);
    const distance=(a,b)=>Math.hypot(...rgb(a).map((x,i)=>x-rgb(b)[i]));
    for(let i=0;i<originalSignatures.length;i++)for(let j=i+1;j<originalSignatures.length;j++){
      const a=originalSignatures[i],b=originalSignatures[j];
      assert.ok(distance(a.thumb.canvas,b.thumb.canvas)>=9,JSON.stringify([a,b]));
      assert.ok(distance(a.thumb.surface,b.thumb.surface)>=12,JSON.stringify([a,b]));
      assert.notEqual(a.ui.glass,b.ui.glass);assert.notEqual(a.ui.rail,b.ui.rail);assert.notEqual(a.ui.surface,b.ui.surface);
    }
    console.log("ORIGINAL_GLASS_FINISHES "+JSON.stringify({width,dark,finishes:originalSignatures.map(x=>({id:x.id,thumb:x.thumb,canvas:x.ui.canvas,glass:x.ui.glass,filter:x.ui.filter}))}));
    const signature=[];
    for(const id of ids){
     await select(id);
     const ui=await page.evaluate(mobile=>{
      const root=document.querySelector("#app-container"),rail=root.querySelector(mobile?".phone-navigation":".desktop-planner > .side-bar"),surface=root.querySelector("#configModal .week-settings-surface");
      const s=getComputedStyle(root),railPaint=getComputedStyle(rail,mobile?null:"::before");
      return {coat:s.getPropertyValue("--glass-coat").trim(),filter:railPaint.backdropFilter,fullFilter:s.getPropertyValue("--glass-filter").trim(),mobileFilter:s.getPropertyValue("--glass-mobile-filter").trim(),rail:railPaint.backgroundImage,surface:getComputedStyle(surface).backgroundImage};
     },mobile);
     assert.ok(ui.coat.includes("gradient")&&ui.rail.includes("gradient")&&ui.surface.includes("gradient"),JSON.stringify(ui));
     const radius=value=>Number(value.match(/blur\(([.0-9]+)px\)/)[1]);
     assert.equal(radius(ui.filter),radius(mobile?ui.mobileFilter:ui.fullFilter),JSON.stringify(ui));
     if(mobile)assert.ok(radius(ui.filter)<radius(ui.fullFilter),JSON.stringify(ui));
     signature.push(ui);
    }
    for(const prop of ["coat","filter","rail","surface"])assert.equal(new Set(signature.map(s=>s[prop])).size,5,prop);
    if(!mobile) {
     // The painted glass header has a translucent surface instead of the
     // bright bloom. Test the actual computed colors, not just palette roles.
     for(const id of ["glassClear","glassSilk","glassPrism","glassFrost","glassDusk",...ids]){
      await select(id);
      const header=await page.locator(".day-header[aria-current=date]").evaluate(el=>{
       const rgb=color=>{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]};
       const root=getComputedStyle(document.querySelector("#app-container"));
       const bg=rgb(getComputedStyle(el).backgroundColor),canvas=rgb(root.getPropertyValue("--week-canvas").trim());
       const composite=bg.slice(0,3).map((n,i)=>n*bg[3]/255+canvas[i]*(1-bg[3]/255));
       const lum=arr=>arr.slice(0,3).map(c=>c/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
       const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
       return {date:ratio(lum(rgb(getComputedStyle(el.querySelector(".day-date")).color)),lum(composite)),
        action:ratio(lum(rgb(getComputedStyle(el.querySelector(".list-menu-button")).color)),lum(composite)),
        title:ratio(lum(rgb(getComputedStyle(el.querySelector(".day-name")).color)),lum(composite))};
      });
      for(const [label,value] of Object.entries(header))assert.ok(value>=4.5,id+" "+dark+" "+label+" "+value);
     }
    }
   }
   // Change locale through settings; the last selected finish must remain after reload.
   if(mobile)await settings.locator(".settings-back").click();
   await settings.locator("#config-language-tab").click();
   await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
   if(mobile)await settings.locator(".settings-back").click();
   await settings.locator("#config-display-tab").click();
   await checkNames(zh);
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   await page.reload();await page.locator("#app-container[data-week-background=glassRose].dark-theme").waitFor();
   assert.deepEqual(errors,[]);
   console.log(width+"px five new glass finishes have distinct surfaces and blur in light/dark, bilingual labels and persisted selection.");
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
