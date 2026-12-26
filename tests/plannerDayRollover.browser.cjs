const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
    const page = await context.newPage();
    const errors=[]; page.on("pageerror",e=>errors.push(e.message));
    await page.clock.install({time:new Date("2026-12-27T15:55:00Z")});
    await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:8765/");
    const welcome = page.locator("#welcomeModal");
    await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();
    await welcome.waitFor({state:"hidden"});
    await page.locator("#list20261227 .day-header[aria-current=date]").waitFor();
    const dateRange = await page.locator(".workspace-week-range").innerText();
    const input = page.locator("#list20261227 .new-todo-input");
    await input.fill("Unsaved midnight draft");
    // Advance the simulated browser beyond local midnight without reloading.
    await page.clock.fastForward(6 * 60 * 1000);
    await page.locator("#list20261228 .day-header[aria-current=date]").waitFor();
    assert.equal(await page.locator("#list20261227 .day-header[aria-current=date]").count(),0);
    assert.ok(await page.locator("#list20261227.old-date").count());
    assert.equal(await input.inputValue(),"Unsaved midnight draft");
    assert.equal(await page.locator(".workspace-week-range").innerText(),dateRange);
    assert.deepEqual(errors,[]);
    await context.close();
  } finally {
    await browser.close();
  }
  console.log("Desktop local midnight rollover updates the date marker without moving the planner or discarding a draft.");
})().catch(error=>{console.error(error);process.exitCode=1;});
