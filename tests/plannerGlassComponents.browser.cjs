const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
async function style(locator){
 await locator.waitFor({state:"visible"});
 return locator.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {image:s.backgroundImage,shadow:s.boxShadow,blur:s.backdropFilter,alpha:(()=>{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=s.backgroundColor;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]})(),left:r.left,right:r.right,height:r.height,width:innerWidth}});
}
async function glass(locator,layer=false){
 const s=await style(locator);
 assert.ok(s.image.includes("gradient"),JSON.stringify(s));
 assert.ok(s.shadow.includes("inset"),JSON.stringify(s));
 assert.ok(s.left>=-1&&s.right<=s.width+1,JSON.stringify(s));
 if(layer){assert.ok(s.blur.includes("blur"),JSON.stringify(s));assert.ok(s.alpha>0&&s.alpha<255,JSON.stringify(s));}
 else assert.equal(s.blur,"none",JSON.stringify(s));
}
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
   const planner=page.locator(mobile?".phone-planner":".desktop-planner"),settings=page.locator("#configModal");
   const add=planner.locator(mobile?".phone-add":".desktop-quick-add"),search=page.locator(".global-search"),quick=page.locator(".quick-add");
   async function openSettings(){
    if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
    else await planner.locator('.side-bar [data-bs-target="#configModal"]').click();
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".background-picker .theme-categories button").first();
    if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   }
   async function theme(value){
    await settings.locator('.choice-card[data-week-background="'+value+'"]').click();
    await page.waitForFunction(v=>document.querySelector("#app-container")?.dataset.weekBackground===v,value);
   }
   await openSettings();await theme("glassPrism");
   await glass(settings.locator(".settings-close"));await glass(settings.locator("#setting-darkTheme + .settings-switch-track"));
   // The brightest legacy finish is now capped to a subtle highlight.
   const shine=await page.locator("#app-container").evaluate(el=>getComputedStyle(el).getPropertyValue("--glass-reflection"));
   assert.ok(Number(shine.match(/, ([.0-9]+)\)/)[1])<=.19,shine);
   await settings.locator("#setting-darkTheme").check();await page.locator("#app-container.dark-theme").waitFor();
   await glass(settings.locator(".settings-close"));await glass(settings.locator("#setting-darkTheme + .settings-switch-track"));
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   await glass(add);
   if(mobile){
    const tabs=planner.locator(".phone-dock-destinations button");
    await tabs.nth(0).click();
    await add.click();await glass(quick,true);await glass(quick.locator(".quick-add-submit"));
    await glass(quick.locator(".quick-add-chip").first());
    await quick.locator("#quick-add-title").fill("Glassy task");
    await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
    const row=planner.locator(".phone-task").filter({hasText:"Glassy task"});
    await glass(row);
    await planner.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
   }else{
    const rail=planner.locator(".side-bar");await glass(rail.locator(".rail-search"));
    await add.click();await glass(quick,true);await glass(quick.locator(".quick-add-submit"));
    await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
    const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    const entry=today.locator(".new-todo-input");await entry.fill("Glassy task");await entry.press("Enter");
    await glass(today.locator(".task-pill").filter({hasText:"Glassy task"}).first());
    await rail.locator(".rail-search").click();
   }
   await glass(search,true);await glass(search.locator(".search-close"));
   await search.locator("input").fill("Glassy task");await search.getByRole("option").waitFor();
   await glass(search.locator(".search-filters button").first());await glass(search.getByRole("option"));
   await search.locator("input").press("Enter");await search.waitFor({state:"hidden"});
   if(!mobile){
    const origin=page.locator(".inline-todo-item").filter({hasText:"Glassy task"}).locator(".inline-task-details");
    await origin.waitFor({state:"visible"});
    await page.waitForFunction(el=>document.activeElement===el,await origin.elementHandle());
    await page.keyboard.press("Enter");
   }
   const details=page.locator("#toDoModal");await details.waitFor({state:"visible"});
   await glass(details.locator(".modal-content"),true);await glass(details.locator("#btnTaskOptionMenu"));
   if(mobile)await details.locator(".task-schedule-summary .task-section-trigger").click();
   // The destination select is intentionally absent when the workspace has only the calendar.
   const date=details.locator(".todo-list-selector .planner-date-trigger");
   await glass(date);await glass(details.locator("#task-time-field"));
   await date.click();await glass(details.locator("#task-date-popup"),true);
   await page.keyboard.press("Escape");await details.locator("#task-date-popup").waitFor({state:"hidden"});
   await details.locator("#btnTaskOptionMenu").click();await glass(details.locator("#task-actions-menu"),true);
   await details.locator("#btnTaskOptionMenu").click();
   await details.locator(".task-details-close").click();await details.waitFor({state:"hidden"});
   // Verify all Bootstrap windows, including less frequently opened ones.
   const sheets=await page.locator("#app-container .modal-content:not(.week-settings-surface)").evaluateAll(els=>els.map(el=>{
    const s=getComputedStyle(el),c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=s.backgroundColor;ctx.fillRect(0,0,1,1);
    return {id:el.closest(".modal").id,alpha:ctx.getImageData(0,0,1,1).data[3],blur:s.backdropFilter};
   }));
   for(const sheet of sheets){assert.ok(sheet.alpha>0&&sheet.alpha<255&&sheet.blur.includes("blur"),JSON.stringify(sheet));}
   if(mobile)await planner.locator(".phone-dock-destinations button").nth(1).click();
   await planner.locator('[data-bs-target="#RecurrentEventsModal"]').click();
   const recurring=page.locator("#RecurrentEventsModal");await glass(recurring.locator(".modal-content"),true);
   await page.emulateMedia({contrast:"more",reducedMotion:"reduce"});
   await page.waitForFunction(()=>{
    const e=document.querySelector("#RecurrentEventsModal .modal-content"),s=getComputedStyle(e);
    const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=s.backgroundColor;ctx.fillRect(0,0,1,1);
    return matchMedia("(prefers-contrast: more)").matches&&s.backdropFilter==="none"&&ctx.getImageData(0,0,1,1).data[3]===255;
   });
   const accessible=await style(recurring.locator(".modal-content"));assert.equal(accessible.alpha,255);assert.equal(accessible.blur,"none");
   await page.emulateMedia({contrast:"no-preference",reducedMotion:"reduce"});
   await recurring.locator(".recurring-close").click();await recurring.waitFor({state:"hidden"});
   // Leaving liquid glass must restore the original non-glass control styling.
   await openSettings();await theme("lagoon");await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   assert.equal((await style(add)).image,"none");assert.deepEqual(errors,[]);
   console.log(width+"px softer glass controls/cards/search/quick-add/details/calendar preserve behavior and non-glass style.");
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
