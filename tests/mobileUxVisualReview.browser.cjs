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
   await modal.locator(".task-menu-trigger").tap();await modal.getByRole("menuitem",{name,exact:true}).tap();await modal.locator(".task-extra-panel").waitFor({state:"visible"});
   const metrics=await modal.evaluate(el=>{const inspect=selector=>{const n=el.querySelector(selector);if(!n)return null;const c=getComputedStyle(n),r=n.getBoundingClientRect();return{bg:c.backgroundColor,image:c.backgroundImage,filter:c.backdropFilter,edge:c.borderColor,shadow:c.boxShadow,fg:c.color,w:r.width,h:r.height}};return{panel:inspect(".task-extra-panel"),body:inspect(".modal-content"),close:inspect(".task-extra-heading button"),firstSwatch:inspect(".colors-menu-icons"),firstInput:inspect(".task-extra-panel .planner-select-trigger"),done:inspect(".task-extra-panel .re-form-row button")};});
   console.log("UX_GLASS_ADVANCED",JSON.stringify({width,dark,finish,name,metrics}));
   await modal.locator(".task-extra-heading button").tap();await modal.locator(".task-extra-panel").waitFor({state:"hidden"});
  }
  await ctx.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
