const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),tabs=mobile.locator(".phone-dock-destinations button");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(0).click();
  for(let i=0;i<8;i++){
   await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill("Landscape task "+i);
   await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
   await mobile.locator(".phone-task-detail").filter({hasText:"Landscape task "+i}).waitFor();
  }
  // Rotate the same workspace, preserving all existing tasks and current view.
  const observations=[];
  for(const [width,height] of [[667,375],[844,390]]) {
   await page.setViewportSize({width,height});
   await mobile.waitFor({state:"visible"});
   // Scrolling to a search result can intentionally collapse the dock.
   const toggle=mobile.locator(".phone-dock-toggle");
   if(await toggle.getAttribute("aria-expanded")==="false") await toggle.click();
   await tabs.nth(0).waitFor({state:"visible"});
   const dock=await mobile.locator(".phone-bottom").evaluate(el=>{
    const r=el.getBoundingClientRect(),add=el.querySelector(".phone-add").getBoundingClientRect(),nav=el.querySelector("nav").getBoundingClientRect();
    return {height:r.height,addLeft:add.left,addRight:add.right,navLeft:nav.left,navRight:nav.right,navHeight:nav.height,addHeight:add.height,viewport:innerHeight};
   });
   console.log("Landscape dock",width,height,JSON.stringify(dock));
   observations.push(dock.height<=90 && dock.addLeft>=dock.navRight && dock.addHeight>=44 && dock.navHeight>=44);
   await tabs.nth(1).click();await mobile.locator(".phone-week-grid button").first().waitFor();
   await tabs.nth(0).click();
   const search=page.locator(".global-search"),input=search.locator("input");
   await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
   await input.fill("Landscape task");
   await search.getByRole("button",{name:"All: 8",exact:true}).waitFor();
   const initial=await search.evaluate(el=>{
    const panel=el.querySelector(".global-search-panel"),list=el.querySelector(".search-results"),foot=el.querySelector(".search-footer");
    return {dialogHeight:el.clientHeight,outerScroll:el.scrollHeight-el.clientHeight,panelHeight:panel.clientHeight,listHeight:list.clientHeight,listScroll:list.scrollHeight-list.clientHeight,footerBottom:foot.getBoundingClientRect().bottom,dialogBottom:el.getBoundingClientRect().bottom};
   });
   console.log("Landscape search",width,height,JSON.stringify(initial));
   observations.push(initial.outerScroll<=2 && initial.listScroll>0 && initial.listHeight>=48 && initial.footerBottom<=initial.dialogBottom+1);
   const options=search.getByRole("option");assert.equal(await options.count(),8);
   await options.last().scrollIntoViewIfNeeded();
   await options.last().click();await search.waitFor({state:"hidden"});
   const modal=page.locator("#toDoModal");await modal.waitFor({state:"visible"});
   await modal.locator(".task-schedule-summary button").click();
   const trigger=modal.locator("#task-time-field"),chooser=modal.locator("#task-time-field-chooser");
   await trigger.scrollIntoViewIfNeeded();
   const beforeScroll=await page.evaluate(()=>scrollY);
   await trigger.tap();await chooser.waitFor({state:"visible"});
   await page.waitForFunction(()=>{
    const dialog=document.querySelector("#toDoModal"),body=dialog.querySelector(".modal-body"),
      picker=dialog.querySelector("#task-time-field-chooser"),trigger=dialog.querySelector("#task-time-field");
    const a=body.getBoundingClientRect(),p=picker.getBoundingClientRect(),t=trigger.getBoundingClientRect();
    return p.bottom<=a.bottom+1&&p.top>=a.top-1&&t.top>=a.top-1;
   });
   assert.equal(await page.evaluate(()=>scrollY),beforeScroll,"time disclosure scrolls only the editor body");
   assert.equal(await trigger.getAttribute("aria-expanded"),"true");
   const inputTime=chooser.locator("input");await inputTime.fill("12:30");
   const apply=chooser.getByRole("button",{name:"Apply",exact:true});
   await apply.click();await chooser.waitFor({state:"hidden"});assert.match(await trigger.innerText(),/12:30/);
   console.log("Landscape time disclosure stays entirely visible without page scrolling",width,height);
   const dateTrigger=modal.locator(".planner-date-trigger"),calendar=modal.locator("#task-date-popup");
   await dateTrigger.tap();await calendar.waitFor({state:"visible"});
   await page.waitForFunction(()=>{
    const body=document.querySelector("#toDoModal .modal-body"),picker=body.querySelector("#task-date-popup");
    const a=body.getBoundingClientRect(),p=picker.getBoundingClientRect();
    return p.bottom<=a.bottom+1&&p.top>=a.top-1;
   });
   assert.equal(await page.evaluate(()=>scrollY),beforeScroll,"calendar also scrolls only editor body");
   assert.ok(await calendar.evaluate(el=>el.contains(document.activeElement)),"calendar preserves selected-day focus");
   await calendar.locator(".planner-date-footer").getByRole("button",{name:"Today",exact:true}).tap();
   await calendar.waitFor({state:"hidden"});
   console.log("Landscape calendar header, all dates, and quick date footer are visible",width,height);
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   await mobile.locator(".phone-add").click();await form.waitFor({state:"visible"});
   await form.locator("#quick-add-title").fill("landscape draft");
   await form.locator(".quick-add-close").click();await form.waitFor({state:"hidden"});
  }
  await page.setViewportSize({width:390,height:800});
  assert.equal(await mobile.locator(".phone-task-detail").filter({hasText:"Landscape task"}).count(),8);
  const portrait=await mobile.locator(".phone-bottom").evaluate(el=>({height:el.getBoundingClientRect().height,add:el.querySelector(".phone-add").getBoundingClientRect().left,nav:el.querySelector("nav").getBoundingClientRect().right}));
  assert.ok(portrait.height<=72 && portrait.add>=portrait.nav,"portrait keeps a compact single-row dock");
  assert.deepEqual(errors,[]);
  assert.ok(observations.every(Boolean),"short landscape must keep dock compact and search controls visible: "+JSON.stringify(observations));
  console.log("Landscape 667x375 and 844x390 dock, internal search scrolling, task details and portrait restoration passed.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
