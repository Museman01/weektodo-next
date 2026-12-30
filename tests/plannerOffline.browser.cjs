const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const fs=require("node:fs"), path=require("node:path"), zlib=require("node:zlib");
(async()=>{
  // Assert the built web vendor includes the retained locale but not all 135.
  const dir=path.join(__dirname,"../dist/js");
  const vendor=fs.readdirSync(dir).find(x=>/^chunk-vendors\..+\.js$/.test(x));
  const bytes=fs.readFileSync(path.join(dir,vendor));
  const locales=[...new Set([...bytes.toString().matchAll(/defineLocale\("([^"]+)"/g)].map(x=>x[1]))];
  assert.deepEqual(locales,["zh-cn"], "only supported Moment locale should be bundled");
  console.log("Vendor bytes",bytes.length,"gzip",zlib.gzipSync(bytes).length,"Moment locales",locales);
  if(!process.env.VUE_APP_SENTRY_DNS){
    const bundles=fs.readdirSync(dir).filter(name=>name.endsWith(".js"));
    assert.ok(!bundles.some(name=>fs.readFileSync(path.join(dir,name),"utf8").includes("BrowserTracing")),"The default self-hosted build does not ship unused diagnostics");
  }
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    const context=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"allow",reducedMotion:"reduce"});
    const page=await context.newPage(), errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");
    await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();
    await welcome.waitFor({state:"hidden"});
    const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    const day=today.locator(".day-name");
    assert.match(await day.innerText(),/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/);
    const entry=today.locator(".new-todo-input");
    await entry.fill("OfflineRoundTripTask");
    await entry.press("Enter");
    await today.getByText("OfflineRoundTripTask",{exact:true}).waitFor();
    const settings=page.locator("#configModal");
    await page.locator('[data-bs-target="#configModal"]').click();
    await settings.locator("#config-language-tab").click();
    await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
    await settings.locator(".settings-close").click();
    await settings.waitFor({state:"hidden"});
    await page.waitForFunction(()=>/星期[一二三四五六日天]/.test(document.querySelector(".day-header[aria-current=date] .day-name")?.textContent||""));
    assert.match(await day.innerText(),/星期[一二三四五六日天]/);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:45000});
    // The service worker is ready only after every shell asset has been stored.
    await context.setOffline(true);
    const nav=await page.reload({waitUntil:"domcontentloaded"});
    assert.ok(nav?.fromServiceWorker(),"offline navigation must use cached shell");
    await today.getByText("OfflineRoundTripTask",{exact:true}).waitFor();
    assert.match(await day.innerText(),/星期[一二三四五六日天]/);
    const offlineIcon=await page.evaluate(async()=>{
      const icon=document.createElement("i");icon.className="bi-alarm";document.getElementById("app-container").append(icon);
      await document.fonts.load('16px bootstrap-icons',String.fromCodePoint(0xf102));
      const okay=document.fonts.check('16px bootstrap-icons',String.fromCodePoint(0xf102))&&getComputedStyle(icon,"::before").content.includes(String.fromCodePoint(0xf102));
      icon.remove();return okay;
    });
    assert.ok(offlineIcon,"the full fallback icon face must remain available offline");
    await entry.fill("CreatedWhileOffline");
    await entry.press("Enter");
    await today.getByText("CreatedWhileOffline",{exact:true}).waitFor();
    await page.reload({waitUntil:"domcontentloaded"});
    await today.getByText("CreatedWhileOffline",{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log("English and Chinese desktop dates verified, offline shell reload preserves existing tasks and accepts persistent new tasks.");
    await context.close();
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
