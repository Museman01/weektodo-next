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
    assert.match(await day.getAttribute("aria-label"),/10 remaining · 0 completed/);
    assert.match(await summary.textContent(),/10 remaining · 0 completed/);
    const row = mobile.locator(".phone-task").filter({hasText:titles[0]});
    const geometry = await row.evaluate(el=>{
      const detail=el.querySelector(".phone-task-detail"),r=el.getBoundingClientRect(),d=detail.getBoundingClientRect();
      return {rowFits:r.right<=document.documentElement.clientWidth+1,rowNoOverflow:el.scrollWidth<=el.clientWidth+1,
        detailNoOverflow:detail.scrollWidth<=detail.clientWidth+1,detailFits:d.right<=r.right+1};
    });
    assert.ok(Object.values(geometry).every(Boolean), JSON.stringify(geometry));
    for (let i=0;i<titles.length;i++) {
      await mobile.locator(".phone-task").filter({hasText:titles[i]}).locator("input[type=checkbox]").click();
      const remaining=titles.length-i-1;
      await page.waitForFunction(n=>document.querySelector(".phone-day-workload")?.textContent.includes(n+" remaining"),remaining);
    }
    await badge.locator(".bi-check2").waitFor({state:"attached"});
    assert.match(await day.getAttribute("aria-label"),/0 remaining · 10 completed/);
    const noticeClose = page.locator(".task-undo-notice .task-undo-close");
    if (await noticeClose.isVisible()) await noticeClose.click();
    // The row moves to the pending section immediately. A generic first()
    // checkbox locator would resolve to a different task after the click.
    await mobile.locator(".phone-completed .phone-task").filter({hasText:titles[0]}).locator("input[type=checkbox]").click();
    await mobile.locator(".phone-tasks > .phone-task-list .phone-task").filter({hasText:titles[0]}).waitFor();
    await page.waitForFunction(()=>document.querySelector(".phone-week-grid button[aria-pressed=true] .phone-day-badge")?.textContent.trim()==="1");
    assert.match(await summary.textContent(),/1 remaining · 9 completed/);
    // Explicit disclosure choices follow the date, not the currently visible
    // screen. The automatically revealed all-done group is not a preference.
    const disclosure = mobile.locator(".phone-completed");
    const open = () => disclosure.evaluate(el => el.open);
    const firstDay = await day.getAttribute("data-week-day");
    const secondDate = await week.locator(".phone-week-grid button:not([aria-pressed=true])").first().getAttribute("data-week-day");
    const selectDate = async date => {
      await week.locator(`[data-week-day="${date}"]`).tap();
      await page.waitForFunction(date=>document.querySelector(".phone-tasks")?.dataset.taskListId===date,date);
    };
    // The previous reopening temporarily kept the group open. Leave and return
    // to verify the untouched default (pending tasks present => collapsed).
    await selectDate(secondDate);
    await selectDate(firstDay);
    await disclosure.waitFor();
    assert.equal(await open(),false);
    await disclosure.locator("summary").tap();
    assert.equal(await open(),true);
    await selectDate(secondDate);
    for (const title of ["Other date pending","Other date done"]) {
      await mobile.locator(".phone-add").tap();
      await form.locator("#quick-add-title").fill(title);
      await form.locator(".quick-add-submit").tap();
      await form.waitFor({state:"hidden"});
      await mobile.getByText(title,{exact:true}).waitFor();
    }
    await mobile.locator(".phone-task").filter({hasText:"Other date done"}).locator("input[type=checkbox]").click();
    await disclosure.waitFor();
    assert.equal(await open(),false,"other date has independent default");
    await disclosure.locator("summary").tap();
    await disclosure.locator("summary").tap();
    assert.equal(await open(),false);
    await mobile.locator(".phone-task").filter({hasText:"Other date pending"}).locator("input[type=checkbox]").click();
    await page.waitForFunction(()=>document.querySelector(".phone-completed summary")?.textContent.includes("2")&&document.querySelectorAll(".phone-completed .phone-task").length===0);
    assert.equal(await open(),false,"explicit collapse survives last completion");
    await selectDate(firstDay);
    await disclosure.waitFor();
    assert.equal(await open(),true);
    await selectDate(secondDate);
    await disclosure.waitFor();
    assert.equal(await open(),false);
    // Page refresh starts a new UI session; no preference is saved into task
    // storage or backup. An all-completed date uses its normal default.
    await page.reload();
    await mobile.locator(".phone-add").waitFor();
    if (!await week.isVisible()) await mobile.locator(".phone-dock-destinations button").nth(1).click();
    if (await week.locator(".phone-week-grid button[aria-pressed=true]").getAttribute("data-week-day") !== secondDate) await selectDate(secondDate);
    await disclosure.waitFor();
    assert.equal(await open(),true);
    assert.equal(await disclosure.locator(".phone-task").count(),2);
    console.log("320px per-date completed disclosure remembers deliberate choices, preserves independent defaults and resets after reload.");
    assert.deepEqual(errors,[]);
    console.log("Mobile workload badges update at 10/9/0/1 pending, completed checkmark, accessible full count, and unbroken title fits.");
    await context.close();
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
