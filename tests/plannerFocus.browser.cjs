const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:8765/";
const launch = { executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"] };
async function onboard(page) {
  await page.goto(base);
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
}
async function focused(locator) {
  await locator.waitFor({state:"visible"});
  const target=await locator.elementHandle();
  await locator.page().waitForFunction(el=>document.activeElement===el,target);
}
async function quickAdd(page, trigger, title) {
  await trigger.click();
  const form=page.locator(".quick-add");
  await form.locator("#quick-add-title").fill(title);
  await form.locator(".quick-add-submit").click();
  await form.waitFor({state:"hidden"});
}
async function search(page, title, mobile=false) {
  if(mobile) await page.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  else {
    // Global shortcuts deliberately leave focused text editors untouched.
    await page.locator(".rail-search").focus();
    await page.keyboard.press("Control+k");
  }
  const search=page.locator(".global-search");
  await search.locator("input").fill(title);
  await search.locator(".search-result").filter({hasText:title}).first().waitFor();
  await search.locator("input").press("Enter");
  await search.waitFor({state:"hidden"});
}
(async()=>{
  const browser=await chromium.launch(launch);
  try {
    for(const width of [1024,1440]) {
      const context=await browser.newContext({viewport:{width,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
      const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await onboard(page);
      // Exact dated list via current visible day, rather than relying on the
      // desktop quick-add default Inbox destination.
      const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
      const entry=today.locator(".new-todo-input");
      await entry.fill("KeyboardFocusTask");
      await entry.press("Enter");
      const detailButton=today.locator(".inline-todo-item").filter({hasText:"KeyboardFocusTask"}).locator(".inline-task-details");
      await detailButton.waitFor();
      await search(page,"KeyboardFocusTask");
      await focused(detailButton);
      await page.keyboard.press("Enter");
      const modal=page.locator("#toDoModal");
      await modal.waitFor({state:"visible"});
      assert.equal(await modal.evaluate(el=>el.classList.contains("task-details-panel")),width===1440);
      await modal.locator(".task-details-close").click();
      await modal.waitFor({state:"hidden"});
      await focused(detailButton);
      assert.deepEqual(errors,[]);
      await context.close();
      console.log("Desktop "+width+"px search focuses real task button and details returns focus.");
    }
    const context=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
    const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await onboard(page);
    const mobile=page.locator(".phone-planner");
    await quickAdd(page,mobile.locator(".phone-add"),"FocusPendingTask");
    await quickAdd(page,mobile.locator(".phone-add"),"FocusCompletedTask");
    const completed=mobile.locator(".phone-task").filter({hasText:"FocusCompletedTask"});
    await completed.locator("input[type=checkbox]").check();
    const notice=page.locator(".task-undo-notice .task-undo-close");if(await notice.isVisible()) await notice.click();
    const pendingButton=mobile.locator(".phone-task-detail").filter({hasText:"FocusPendingTask"});
    await pendingButton.click();
    const modal=page.locator("#toDoModal");
    await modal.waitFor({state:"visible"});
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    await focused(pendingButton);
    const disclosure=mobile.locator(".phone-completed");
    if(await disclosure.getAttribute("open")!==null) await disclosure.locator("summary").click();
    await search(page,"FocusCompletedTask",true);
    await modal.waitFor({state:"visible"});
    await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
    assert.notEqual(await disclosure.getAttribute("open"),null);
    await focused(disclosure.locator(".phone-task-detail").filter({hasText:"FocusCompletedTask"}));
    assert.deepEqual(errors,[]);
    await context.close();
    console.log("Mobile task details restores origin and reveals completed search result for return focus.");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
