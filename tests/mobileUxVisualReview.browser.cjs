const assert=require("node:assert/strict");const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{
 for(const [width,dark,finish] of [[320,true,"glassClear"],[390,false,"glassJade"]]){
  const ctx=await browser.newContext({viewport:{width,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});const page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const phone=page.locator(".phone-planner"),settings=page.locator("#configModal"),modal=page.locator("#toDoModal"),quick=page.locator(".quick-add");
  await phone.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();await settings.locator("#config-display-tab").click();const modern=settings.locator(".background-picker .theme-categories button").first();if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  await settings.locator('.choice-card[data-week-background="'+finish+'"]').click();await page.waitForFunction(f=>document.querySelector("#app-container").dataset.weekBackground===f,finish);
  if(await settings.locator("#setting-darkTheme").isChecked()!==dark)await settings.locator("#setting-darkTheme").setChecked(dark);
  await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  await phone.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("Glass task advanced controls");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
  await phone.locator(".phone-task-detail").filter({hasText:"Glass task advanced controls"}).tap();await modal.waitFor({state:"visible"});
  for(const name of ["Color","Recurring tasks"]){
   await modal.locator(".task-menu-trigger").tap();await modal.getByRole("menuitem",{name,exact:true}).tap();await modal.locator(".task-extra-panel").waitFor({state:"visible"});if(name==="Recurring tasks"){await modal.locator("#task-repeat-frequency").tap();await modal.locator(".task-extra-panel").getByRole("option",{name:"Daily",exact:true}).tap();}
   const metrics=await modal.evaluate(el=>{const inspect=selector=>{const n=el.querySelector(selector);if(!n)return null;const c=getComputedStyle(n),r=n.getBoundingClientRect();const cv=document.createElement("canvas");cv.width=cv.height=1;const ctx=cv.getContext("2d");ctx.fillStyle=c.backgroundColor;ctx.fillRect(0,0,1,1);const alpha=ctx.getImageData(0,0,1,1).data[3];return{alpha,bg:c.backgroundColor,image:c.backgroundImage,filter:c.backdropFilter,edge:c.borderColor,shadow:c.boxShadow,fg:c.color,w:r.width,h:r.height}};return{panel:inspect(".task-extra-panel"),body:inspect(".modal-content"),close:inspect(".task-extra-heading button"),firstSwatch:inspect(".colors-menu-icons"),firstInput:inspect(".task-extra-panel .planner-select-trigger"),interval:inspect("#repeat-interval"),done:inspect(".task-extra-panel .re-form-row button")};});
   console.log("UX_GLASS_ADVANCED",JSON.stringify({width,dark,finish,name,metrics}));assert.ok(metrics.panel.alpha>=110&&metrics.panel.alpha<=165&&metrics.panel.image.includes("gradient")&&metrics.panel.shadow.includes("inset")&&metrics.panel.filter==="none");for(const c of [metrics.firstSwatch,metrics.interval,metrics.done].filter(Boolean)){assert.ok(c.alpha<255&&c.h>=44&&c.image.includes("gradient")&&c.shadow.includes("inset"),JSON.stringify(c));}
   if((dark&&name==="Color")||(!dark&&name==="Recurring tasks")){const png=(await page.screenshot({type:"png"})).toString("base64");for(let at=0,part=0;at<png.length;at+=16000,part++)console.log("UX_SCREEN "+(dark?"dark-color":"light-repeat")+" "+part+" "+png.slice(at,at+16000));}
   await modal.locator(".task-extra-heading button").tap();await modal.locator(".task-extra-panel").waitFor({state:"hidden"});
  }
  await ctx.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
