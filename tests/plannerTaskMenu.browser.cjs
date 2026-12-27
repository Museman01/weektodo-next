const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
async function onboard(page){
 await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");
 await welcome.getByRole("button",{name:/Next/}).waitFor();
 for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
 await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
}
async function focused(locator){
 await locator.waitFor({state:"visible"});
 await locator.page().waitForFunction(el=>document.activeElement===el,await locator.elementHandle());
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  for(const mobile of [true,false]){
   const context=await browser.newContext({viewport:mobile?{width:320,height:800}:{width:1440,height:900},locale:"en-US",isMobile:mobile,hasTouch:mobile,serviceWorkers:"block",reducedMotion:mobile?"reduce":"no-preference"});
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));await onboard(page);
   let origin,rows;
   if(mobile){
    const planner=page.locator(".phone-planner"),form=page.locator(".quick-add");
    await planner.locator(".phone-add").waitFor();await planner.locator(".phone-dock-destinations button").nth(0).click();
    await planner.locator(".phone-add").click();await form.locator("#quick-add-title").fill("Menu keyboard test");
    await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
    rows=planner.locator(".phone-task-detail").filter({hasText:"Menu keyboard test"});origin=rows.first();
   }else{
    const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    await today.locator(".new-todo-input").fill("Menu keyboard test");await today.locator(".new-todo-input").press("Enter");
    rows=today.locator(".inline-todo-item").filter({hasText:"Menu keyboard test"});origin=rows.first().locator(".inline-task-details");
   }
   await origin.focus();await page.keyboard.press("Enter");
   const modal=page.locator("#toDoModal"),trigger=modal.locator("#btnTaskOptionMenu"),menu=modal.getByRole("menu"),items=menu.getByRole("menuitem");
   await modal.waitFor({state:"visible"});
   assert.equal(await trigger.getAttribute("aria-expanded"),"false");
   assert.equal(await trigger.getAttribute("aria-haspopup"),"menu");
   await trigger.focus();await page.keyboard.press("Enter");
   await menu.waitFor({state:"visible"});await focused(items.first());
   assert.equal(await trigger.getAttribute("aria-expanded"),"true");
   const labels=await items.allTextContents();assert.equal(labels.length,mobile?5:3);
   if(mobile){
    const sizes=await items.evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right})));
    assert.ok(sizes.every(r=>r.height>=44&&r.left>=-1&&r.right<=321),JSON.stringify(sizes));
    console.log("Mobile task menu touch heights",sizes.map(x=>x.height));
   }
   await page.keyboard.press("End");await focused(items.last());
   await page.keyboard.press("ArrowDown");await focused(items.first());
   await page.keyboard.press("ArrowUp");await focused(items.last());
   await page.keyboard.press("Home");await focused(items.first());
   await page.keyboard.press("Escape");await menu.waitFor({state:"hidden"});await focused(trigger);
   assert.equal(await modal.isVisible(),true);assert.equal(await trigger.getAttribute("aria-expanded"),"false");
   await page.keyboard.press("ArrowDown");await menu.waitFor({state:"visible"});await focused(items.first());
   await page.keyboard.press("Tab");await menu.waitFor({state:"hidden"});
   assert.equal(await modal.isVisible(),true);
   if(mobile){
    await trigger.focus();await page.keyboard.press("Enter");await menu.waitFor({state:"visible"});
    await page.keyboard.press("ArrowDown");
    await focused(menu.getByRole("menuitem",{name:"Color",exact:true}));await page.keyboard.press("Enter");
    const panel=modal.locator(".task-extra-panel");await panel.waitFor({state:"visible"});
    await panel.locator(".task-editor-action").first().click();await panel.waitFor({state:"hidden"});await focused(trigger);
   }
   await trigger.focus();await page.keyboard.press("Enter");await menu.waitFor({state:"visible"});
   await page.keyboard.press("End");await page.keyboard.press("ArrowUp");await focused(menu.getByRole("menuitem",{name:"Duplicate",exact:true}));
   await page.keyboard.press("Enter");await modal.waitFor({state:"hidden"});await page.waitForFunction(sel=>document.querySelectorAll(sel).length>0,mobile?".phone-task-detail":".inline-todo-item");
   assert.equal(await rows.count(),2);
   assert.deepEqual(errors,[]);
   console.log((mobile?"Mobile":"Desktop panel")+" task-action menu focus, keyboard arrows/Home/End, Escape, Tab and duplicate passed.");
   await context.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
