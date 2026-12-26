const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 740 }, isMobile:true, hasTouch:true,
      locale:"en-US", timezoneId:"Asia/Shanghai", serviceWorkers:"block", reducedMotion:"reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:8765/");
    const welcome = page.locator("#welcomeModal");
    await page.locator(".phone-add").waitFor();
    if (await welcome.isVisible()) {
      for (let n=0;n<3;n++) await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();
      await welcome.waitFor({state:"hidden"});
    }
    const mobile = page.locator(".phone-planner");
    const week = mobile.locator(".phone-week");
    await mobile.locator(".phone-dock-destinations button").nth(1).click();
    await week.waitFor();
    const day = week.locator(".phone-week-grid button[aria-pressed=true]");
    const badge = day.locator(".phone-day-badge");
    const summary = mobile.locator(".phone-day-workload");
    const form = page.locator(".quick-add");
    const titles = ["VeryLongUnbrokenTaskTitle"+"X".repeat(140), ...Array.from({length:9},(_,i)=>"WorkloadTestItem"+(i+1))];
    for (const title of titles) {
      await mobile.locator(".phone-add").click();
      await form.locator("#quick-add-title").fill(title);
      await form.locator(".quick-add-submit").click();
      await form.waitFor({state:"hidden"});
      await mobile.getByText(title,{exact:true}).waitFor();
    }
    await page.waitForFunction(()=>document.querySelector(".phone-week-grid button[aria-pressed=true] .phone-day-badge")?.textContent.trim()==="9+");
    assert.match(await day.getAttribute("aria-label"),/10 tasks left, 0 complete/);
    assert.match(await summary.textContent(),/10 tasks left, 0 complete/);
    const row = mobile.locator(".phone-task").filter({hasText:titles[0]});
    const geometry = await row.evaluate(el=>{
      const detail=el.querySelector(".phone-task-detail"),r=el.getBoundingClientRect(),d=detail.getBoundingClientRect();
      return {rowFits:r.right<=document.documentElement.clientWidth+1,rowNoOverflow:el.scrollWidth<=el.clientWidth+1,
        detailNoOverflow:detail.scrollWidth<=detail.clientWidth+1,detailFits:d.right<=r.right+1};
    });
    assert.ok(Object.values(geometry).every(Boolean), JSON.stringify(geometry));
    for (let i=0;i<titles.length;i++) {
      await mobile.locator(".phone-task").filter({hasText:titles[i]}).locator("input[type=checkbox]").check();
      const remaining=titles.length-i-1;
      await page.waitForFunction(n=>document.querySelector(".phone-day-workload")?.textContent.includes(n+" tasks left"),remaining);
    }
    await badge.locator(".bi-check2").waitFor({state:"attached"});
    assert.match(await day.getAttribute("aria-label"),/0 tasks left, 10 complete/);
    await mobile.locator(".phone-completed").getByRole("checkbox").first().uncheck();
    await page.waitForFunction(()=>document.querySelector(".phone-week-grid button[aria-pressed=true] .phone-day-badge")?.textContent.trim()==="1");
    assert.match(await summary.textContent(),/1 tasks left, 9 complete/);
    assert.deepEqual(errors,[]);
    console.log("Mobile workload badges update at 10/9/0/1 pending, completed checkmark, accessible full count, and unbroken title fits.");
    await context.close();
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
