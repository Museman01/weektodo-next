const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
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
   const settings=page.locator("#configModal"),surface=settings.locator(".week-settings-surface"),nav=settings.locator(".settings-navigation");
   async function open(){
    if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
    else await rail.locator('[data-bs-target="#configModal"]').click();
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});
    if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   }
   async function select(name){
    const card=settings.locator('.choice-card[data-week-background="'+name+'"]');
    await card.click();await page.waitForFunction(value=>document.querySelector("#app-container")?.dataset.weekBackground===value,name);
   }
   async function box(el){return el.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),before=getComputedStyle(e,"::before"),paint=e.matches(".modal-content")&&before.content!=="none"?before:s;return {width:r.width,left:r.left,right:r.right,radius:s.borderRadius,image:paint.backgroundImage,blur:paint.backdropFilter,shadow:s.boxShadow,margin:s.marginLeft,overflow:e.scrollWidth-e.clientWidth}})}
   await open();await select("lagoon");
   const material=await box(surface),materialRail=await box(rail);
   await select("glassClear");
   const glass=await box(surface),glassRail=await box(rail);
   assert.ok(glass.image.includes("gradient")&&glassRail.image.includes("gradient"),JSON.stringify({glass,glassRail}));
   assert.notEqual(glass.image,material.image);assert.notEqual(glassRail.image,materialRail.image);
   assert.notEqual(glass.radius,material.radius);
   assert.ok(glass.left>=-1&&glass.right<=width+1&&glass.overflow<=1,JSON.stringify(glass));
   if(!mobile){assert.equal(glassRail.width,66);assert.equal(materialRail.width,62);assert.equal((await box(nav)).radius,"25px");}
   await settings.locator("#setting-darkTheme").check();
   await page.locator("#app-container.dark-theme").waitFor();
   assert.ok((await box(surface)).image.includes("gradient"));
   await select("glassPrism");
   assert.ok((await box(rail)).image.includes("gradient"));
   if(mobile){await settings.locator(".settings-back").click();await nav.waitFor({state:"visible"});}
   const navigation=await box(nav);assert.equal(navigation.radius,"25px");assert.ok(navigation.overflow<=1,JSON.stringify(navigation));
   await settings.locator("#config-general-tab").click();
   assert.ok(await settings.locator("#config-general").isVisible());
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   // Verify the real glass rail remains usable rather than clipping the floating picker.
   if(mobile){
    await planner.locator(".phone-dock-destinations button").nth(1).click();
    await planner.locator(".phone-week-grid button").first().waitFor();
   }else{
    await rail.locator(".planner-date-trigger").click();const popup=page.locator("#sidebar-date-popup");await popup.waitFor({state:"visible"});
    const r=await popup.boundingBox();assert.ok(r.x>=0&&r.x+r.width<=width+1,JSON.stringify(r));
    await page.keyboard.press("Escape");await popup.waitFor({state:"hidden"});
   }
   await open();await select("lagoon");assert.equal((await box(surface)).radius,material.radius);
   assert.equal((await box(rail)).width,materialRail.width);
   assert.deepEqual(errors,[]);
   console.log(width+"px distinct liquid glass rail/settings, both modes, navigation and Material restoration passed.");
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
