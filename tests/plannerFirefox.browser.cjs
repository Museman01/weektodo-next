// Independent real Firefox engine coverage in a fresh disposable browser context.
const assert=require("node:assert/strict");
const {firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await firefox.launch();
 try {
  const context=await browser.newContext({viewport:{width:1024,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"allow",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  console.log("Firefox engine version:",browser.version());
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
  const desktop=page.locator(".desktop-planner"),today=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
  const day=today.locator(".day-name"),entry=today.locator(".new-todo-input");
  await day.waitFor();
  assert.match(await day.innerText(),/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/);
  await entry.fill("FirefoxExistingTask");
  await entry.press("Enter");
  await today.getByText("FirefoxExistingTask",{exact:true}).waitFor();
  const settings=page.locator("#configModal");
  await page.locator('.rail-control[data-bs-target="#configModal"]').click();
  await settings.locator("#config-language-tab").click();
  await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
  await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  await page.waitForFunction(()=>/星期[一二三四五六日天]/.test(document.querySelector(".day-header[aria-current=date] .day-name")?.textContent||""));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:45000});
  // Check actual offline reload and persistence instead of Chromium-only
  // response metadata (Firefox does not expose identical SW response details).
  await context.setOffline(true);
  await page.reload({waitUntil:"domcontentloaded"});
  await today.getByText("FirefoxExistingTask",{exact:true}).waitFor();
  assert.match(await day.innerText(),/星期[一二三四五六日天]/);
  await entry.fill("FirefoxOfflineTask");await entry.press("Enter");
  await today.getByText("FirefoxOfflineTask",{exact:true}).waitFor();
  await page.reload({waitUntil:"domcontentloaded"});
  await today.getByText("FirefoxOfflineTask",{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:840});
  const mobile=page.locator(".phone-planner");
  await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(0).click();
  await mobile.getByText("FirefoxExistingTask",{exact:true}).waitFor();
  await mobile.getByText("FirefoxOfflineTask",{exact:true}).waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(1).click();
  await mobile.locator(".phone-week-grid button[aria-pressed=true]").waitFor();
  const fit=await mobile.locator(".phone-week").evaluate(el=>({right:el.getBoundingClientRect().right,width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  assert.ok(fit.right<=fit.width+1&&fit.scroll<=fit.width+1,JSON.stringify(fit));
  await mobile.locator(".phone-add").click();
  const form=page.locator(".quick-add");await form.locator("#quick-add-title").fill("FirefoxMobileOfflineTask");
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  await mobile.getByText("FirefoxMobileOfflineTask",{exact:true}).waitFor();
  await context.setOffline(false);
  await page.reload({waitUntil:"domcontentloaded"});
  await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(0).click();
  await mobile.getByText("FirefoxMobileOfflineTask",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("Firefox English/Chinese desktop, offline reload and task persistence, 390px responsive week and offline mobile capture passed.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
