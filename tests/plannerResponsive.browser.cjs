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
// Verify real narrow-screen reflow. System-level enlarged text needs device QA.
async function narrowWeek(page, mobile, locale) {
  const original=page.viewportSize();
  try {
    for(const [width,height] of [[320,740],[280,660],[667,375]]) {
      await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,0));
      const observed=await mobile.evaluate(el=>{
        const rect=s=>el.querySelector(s).getBoundingClientRect();
        const contained=(inner,outer)=>inner.left>=outer.left-1&&inner.right<=outer.right+1&&inner.top>=outer.top-1&&inner.bottom<=outer.bottom+1;
        const textFits=node=>{const range=document.createRange();range.selectNodeContents(node);const outer=node.getBoundingClientRect();return [...range.getClientRects()].every(r=>r.left>=outer.left-1&&r.right<=outer.right+1);};
        const nodes=[...el.querySelectorAll(".phone-brand span,.phone-week-caption,.phone-week-grid button > span:not(.phone-day-badge),.phone-week-grid button strong,.phone-week-legend > span,.phone-week-today")];
        const brand=rect(".phone-brand"),toolbar=rect(".phone-toolbar"),week=rect(".phone-week"),legend=rect(".phone-week-legend"),today=rect(".phone-week-today");
        const days=[...el.querySelectorAll(".phone-week-grid button")].map(b=>b.getBoundingClientRect());
        return {badText:nodes.filter(n=>!textFits(n)).map(n=>n.textContent),
          brandFits:brand.right<=toolbar.left+1,footerFits:contained(legend,week)&&contained(today,week),
          footerOverlap:legend.right>today.left+1 && today.right>legend.left+1 && legend.bottom>today.top+1 && today.bottom>legend.top+1,
          days:days.length,targets:days.every(r=>r.width>=43.8&&r.height>=44&&contained(r,week)),
          rows:new Set(days.map(r=>Math.round(r.top))).size};
      });
      console.log("Narrow week",locale,width,JSON.stringify(observed));
      assert.ok(observed.badText.length===0&&observed.brandFits&&observed.footerFits&&!observed.footerOverlap&&observed.days===7&&observed.targets,JSON.stringify(observed));
      assert.equal(observed.rows,width<312?2:1);
      const last=mobile.locator(".phone-week-grid button").last();
      await last.click();
      assert.equal(await last.getAttribute("aria-pressed"),"true");
      await mobile.locator(".phone-week-heading > button").last().click();
      await mobile.locator(".phone-week-today").click();
      assert.equal(await mobile.locator('.phone-week-grid button[aria-pressed="true"]').getAttribute("aria-current"),"date");
    }
  } finally {await page.setViewportSize(original);}
}
(async () => {
 const browser=await chromium.launch(launch);
 try {
  for(const width of [320,390]) {
   const context=await browser.newContext({viewport:{width,height:740},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await onboard(page);
   const mobile=page.locator(".phone-planner");
   if(width===320){
    // The real app uses the compact font for every currently shipped icon.
    // Do not load the entire upstream font unless a genuinely new glyph is requested.
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>/weektodo-core-icons\.[^/]+\.woff$/.test(new URL(r.name).pathname)));
    const initial=await page.evaluate(()=>performance.getEntriesByType("resource").filter(r=>/\/fonts\/.*\.woff2?$/.test(new URL(r.name).pathname)).map(r=>new URL(r.name).pathname));
    assert.ok(initial.some(n=>n.includes("weektodo-core-icons")),JSON.stringify(initial));
    assert.ok(!initial.some(n=>/bootstrap-icons\.[^/]+\.woff2?$/.test(n)),JSON.stringify(initial));
    const fallback=await page.evaluate(async()=>{
      const el=document.createElement("i");el.className="bi-alarm";el.setAttribute("aria-hidden","true");
      document.getElementById("app-container").append(el);
      await document.fonts.load('16px bootstrap-icons',String.fromCodePoint(0xf102));
      const result={content:getComputedStyle(el,"::before").content,loaded:document.fonts.check('16px bootstrap-icons',String.fromCodePoint(0xf102))};
      el.remove();return result;
    });
    assert.ok(fallback.content.includes(String.fromCodePoint(0xf102))&&fallback.loaded,JSON.stringify(fallback));
    await page.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>/bootstrap-icons\.[^/]+\.woff2?$/.test(new URL(r.name).pathname)));
    console.log("Core icon subset serves original glyphs on mobile; unlisted alarm glyph loads retained full font on demand.");
   }
   const settings=page.locator("#configModal");
   if(width===320){await mobile.locator(".phone-dock-destinations button").nth(1).click();await narrowWeek(page,mobile,"en-US");}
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
   if(width===320)await narrowWeek(page,mobile,"zh-CN");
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
