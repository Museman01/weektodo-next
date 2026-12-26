const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:8765/";
const launch = {executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]};

async function onboard(page) {
  await page.goto(base);
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
}
async function withinViewport(page, selector) {
  const outs = await page.locator(selector).evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).map(n=>{
    const r=n.getBoundingClientRect();
    return {left:r.left,right:r.right,width:r.width,viewport:document.documentElement.clientWidth};
  }).filter(r=>r.width>0&&(r.left<-1||r.right>r.viewport+1)));
  assert.deepEqual(outs,[],selector+" must fit the viewport");
}
(async () => {
 const browser=await chromium.launch(launch);
 try {
  for(const width of [320,390]) {
   const context=await browser.newContext({viewport:{width,height:740},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await onboard(page);
   const mobile=page.locator(".phone-planner");
   const settings=page.locator("#configModal");
   await mobile.locator(".phone-toolbar button", {has: page.locator(".bi-gear")}).click();
   await settings.locator("#config-display-tab").click();
   await settings.locator("#setting-darkTheme").check();
   await page.locator("#app-container.dark-theme").waitFor();
   await settings.locator(".settings-back").click();
   await settings.locator("#config-language-tab").click();
   await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
   await settings.locator(".settings-close").click();
   await settings.waitFor({state:"hidden"});
   await mobile.locator(".phone-dock-destinations button").nth(1).click();
   await mobile.locator(".phone-title h1").getByText("周计划",{exact:true}).waitFor();
   await withinViewport(page,".phone-top,.phone-toolbar button,.phone-week,.phone-week-grid button,.phone-bottom,.phone-dock-destinations button");
   const times=await mobile.locator(".phone-week-grid button").count();assert.equal(times,7);
   await mobile.locator(".phone-add").click();
   const form=page.locator(".quick-add");await form.waitFor({state:"visible"});
   await withinViewport(page,".quick-add,.quick-add-title,.quick-add-submit,.quick-add-destination");
   await page.keyboard.press("Escape");
   await form.waitFor({state:"hidden"});
   assert.deepEqual(errors,[]);
   await context.close();
   console.log("Mobile Chinese dark mode fits "+width+"px and accepts quick add.");
  }
  const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage();await onboard(page);
  const desktop=page.locator(".desktop-quick-add");await desktop.waitFor();
  await page.keyboard.press("Control+k");
  const search=page.locator(".global-search");await search.waitFor({state:"visible"});
  assert.ok(await search.locator("input").evaluate(el=>el===document.activeElement));
  await page.keyboard.press("Escape");await search.waitFor({state:"hidden"});
  await page.keyboard.press("Control+Shift+Enter");
  const quick=page.locator(".quick-add");await quick.waitFor({state:"visible"});
  assert.ok(await quick.locator("#quick-add-title").evaluate(el=>el===document.activeElement));
  await page.keyboard.press("Escape");await quick.waitFor({state:"hidden"});
  await ctx.close();
  console.log("Desktop shortcuts open and focus both native dialogs.");
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
