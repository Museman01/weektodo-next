const assert=require("node:assert/strict");
const {chromium}=require("/tmp/glass-visual/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const settings=page.locator("#configModal");
  await page.locator('.desktop-planner .side-bar [data-bs-target="#configModal"]').click();
  await settings.locator("#config-language-tab").click();
  await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
  await settings.locator("#config-display-tab").click();
  const modern=settings.locator(".background-picker .theme-categories button").first();
  if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  const cards=settings.locator('.choice-card[data-background-family="glass"]');
  assert.equal(await cards.count(),10);
  const section=settings.locator('.background-section:has(.choice-card[data-week-background="glassClear"])');
  const card=settings.locator('.choice-card[data-week-background="glassFrost"]');
  await card.click();
  await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassFrost");
  for(const dark of [false,true]){
   const mode=settings.locator("#setting-darkTheme");
   if(await mode.isChecked()!==dark)await mode.setChecked(dark);
   await page.waitForFunction(v=>document.querySelector("#app-container").classList.contains("dark-theme")===v,dark);
   await section.scrollIntoViewIfNeeded();await page.waitForTimeout(300);
   assert.equal(await cards.locator(".choice-title").first().innerText(),"清透");
   const png=await section.screenshot({type:"jpeg",quality:90});
   const base64=png.toString("base64"), name=dark?"dark":"light";
   for(let i=0;i<base64.length;i+=5000)console.log("GLASS_PROOF "+name+" "+(i/5000)+" "+base64.slice(i,i+5000));
   console.log("GLASS_PROOF_DONE "+name+" "+png.length);
  }
  assert.deepEqual(errors,[]);await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
