/* Real settings UI, two isolated browser profiles, and a synthetic WebDAV server.
 * PREVIEW_URL=http://127.0.0.1:8765/ node tests/webdavSync.browser.cjs
 * PLAYWRIGHT_MODULE and CHROMIUM_PATH may select local installations. */
const assert = require("node:assert/strict");
const { chromium, firefox } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.PREVIEW_URL || "http://127.0.0.1:8765/");
const davFolder = new URL("dav/", base).href;
const davFile = new URL("WeekToDo-sync.json", davFolder).href;
const isolated = base.pathname.startsWith("/webdav-auto-preview/");
const dbName = isolated ? "weekToDo-webdav-preview" : "weekToDo";
const password = "test-only-app-password";
let remote = null, revision = 0, writes = 0, reads = 0;
const etag = () => '"rev-' + revision + '"';
async function dav(route) {
  const request = route.request();
  const headers = await request.allHeaders();
  if (headers.authorization !== "Basic " + Buffer.from("test-user:" + password).toString("base64")) {
    return route.fulfill({ status: 401 });
  }
  if (request.method() === "GET") {
    reads++;
    return remote ? route.fulfill({ status: 200, json: remote, headers: { ETag: etag() } }) : route.fulfill({ status: 404 });
  }
  assert.equal(request.method(), "PUT");
  const matches = remote ? headers["if-match"] === etag() : headers["if-none-match"] === "*";
  if (!matches) return route.fulfill({ status: 412 });
  remote = request.postDataJSON(); revision++; writes++;
  return route.fulfill({ status: 204 });
}
async function setTask(page, title) {
  await page.evaluate(async ({text, dbName}) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 4);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("todo_lists", "readwrite");
        tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
        tx.objectStore("todo_lists").put([{ text, listId:"sync-test", checked:false, subTaskList:[] }], "sync-test");
      });
    } finally { db.close(); }
  }, {text: title, dbName});
}
async function readTask(page) {
  return page.evaluate(async (dbName) => {
    const db = await new Promise(resolve => {
      const req = indexedDB.open(dbName, 4); req.onsuccess = () => resolve(req.result);
    });
    try {
      return await new Promise(resolve => {
        const req = db.transaction("todo_lists").objectStore("todo_lists").get("sync-test");
        req.onsuccess = () => resolve(req.result?.[0]?.text || null);
      });
    } finally { db.close(); }
  }, dbName);
}
async function status(page, text) {
  await page.waitForFunction(value => document.querySelector(".sync-status")?.textContent.includes(value), text);
}
async function openSettings(page) {
  await page.locator('[data-bs-target="#configModal"]').click();
  await page.locator("#config-data-tab").click();
  const details = page.locator(".sync-settings");
  if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
  await page.locator("#sync-token").waitFor();
}
async function profile(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US", serviceWorkers: "block" });
  await context.route(davFile, dav);
  const page = await context.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(base.href);
  // Complete the real onboarding rather than editing settings during startup.
  const welcome = page.locator("#welcomeModal");
  await welcome.getByRole("button", { name: /Next/ }).click();
  await welcome.getByRole("button", { name: /Next/ }).click();
  await welcome.getByRole("button", { name: /Next/ }).click();
  await welcome.getByRole("button", { name: "Start planning" }).click();
  await welcome.waitFor({ state: "hidden" });
  await page.locator(".desktop-quick-add").waitFor();
  const indicator = page.locator(".desktop-corner-actions .sync-indicator");
  assert.equal(await indicator.getAttribute("data-sync-state"), "off");
  await indicator.click();
  await page.locator("#sync-token").waitFor();
  assert.equal(await page.locator(".sync-settings").getAttribute("open"), "");
  await page.locator("#sync-address").fill(davFolder);
  await page.locator("#sync-account").fill("test-user");
  await page.locator("#sync-token").fill(password);
  return { context, page, errors };
}
(async () => {
  const engine = process.env.BROWSER_ENGINE || "chromium";
  const browser = await (engine === "firefox" ? firefox.launch() : chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));
  try {
    const a = await profile(browser);
    assert.equal(await a.page.locator("#sync-auto").isDisabled(), true);
    await a.page.getByRole("button", { name: "Sync now" }).click();
    await status(a.page, "Tasks saved to the server.");
    const aIndicator = a.page.locator(".desktop-corner-actions .sync-indicator");
    assert.equal(await aIndicator.getAttribute("data-sync-state"), "synced");
    assert.ok(await aIndicator.locator("time").getAttribute("datetime"));
    assert.match(await aIndicator.getAttribute("aria-label"), /Last sync:/);
    const b = await profile(browser);
    await b.page.getByRole("button", { name: "Sync now" }).click();
    await status(b.page, "Device and server are up to date.");

    await a.page.bringToFront();
    await a.page.locator("#sync-auto").check();
    await status(a.page, "Device and server are up to date.");
    await setTask(a.page, "automatic upload");
    await a.page.evaluate(() => window.dispatchEvent(new Event("online")));
    await status(a.page, "Tasks saved to the server.");
    assert.equal(remote.tasks["sync-test"][0].text, "automatic upload");
    assert.equal(writes, 2);

    await b.page.bringToFront();
    await b.page.locator("#sync-auto").check();
    await status(b.page, "New server tasks are available.");
    assert.equal(await b.page.locator("#sync-auto").isChecked(), false);
    assert.equal(await b.page.locator(".desktop-corner-actions .sync-indicator").getAttribute("data-sync-state"), "pending");
    assert.equal(await readTask(b.page), null);
    // Exercise the real download path: a second tab can change a preference
    // after the snapshot has been validated but before the database is replaced.
    await b.page.evaluate(() => {
      const clear = IDBObjectStore.prototype.clear;
      IDBObjectStore.prototype.clear = function () {
        if (this.name === "todo_lists") {
          const config = JSON.parse(localStorage.getItem("config"));
          config.darkTheme = !config.darkTheme;
          localStorage.setItem("config", JSON.stringify(config));
          localStorage.setItem("qa-expected-theme", JSON.stringify(config.darkTheme));
        }
        return clear.call(this);
      };
    });
    await Promise.all([
      b.page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      b.page.getByRole("button", { name: "Sync now" }).click(),
    ]);
    await b.page.waitForFunction(() => document.querySelector(".desktop-quick-add"));
    assert.equal(await readTask(b.page), "automatic upload");
    assert.equal(await b.page.evaluate(() => {
      const expected = localStorage.getItem("qa-expected-theme");
      return expected !== null && JSON.parse(expected) === JSON.parse(localStorage.getItem("config")).darkTheme;
    }), true);
    const reloaded = b.page.locator(".desktop-corner-actions .sync-indicator");
    assert.equal(await reloaded.getAttribute("data-sync-state"), "reconnect");
    assert.ok(await reloaded.locator("time").getAttribute("datetime"));
    await openSettings(b.page);
    assert.equal(await b.page.locator("#sync-token").inputValue(), "");
    assert.equal(await b.page.locator("#sync-auto").isChecked(), false);
    assert.equal(await b.page.evaluate(secret => Object.values(localStorage).some(value => value.includes(secret)), password), false);
    // A real conflict must use the app confirmation, not the browser's
    // generic dialog. All cancellation methods keep both snapshots intact,
    // retain sync settings focus, and respect normal/reduced-motion preferences.
    await a.page.locator("#sync-auto").uncheck();
    await setTask(a.page, "new server revision");
    await a.page.getByRole("button", {name:"Sync now"}).click();
    await status(a.page,"Tasks saved to the server.");
    await b.page.locator("#sync-token").fill(password);
    await setTask(b.page, "conflicting device draft");
    await b.page.getByRole("button",{name:"Sync now"}).click();
    await status(b.page,"The device and server copies differ.");
    const use=b.page.getByRole("button",{name:"Use server tasks",exact:true});
    assert.ok(await use.isDisabled());
    await Promise.all([b.page.waitForEvent("download"),b.page.getByRole("button",{name:"Download device backup",exact:true}).click()]);
    assert.ok(await use.isEnabled());
    const confirm=b.page.locator(".sync-confirm-dialog"), trigger=b.page.locator(".sync-settings .sync-actions").last().getByRole("button",{name:"Use server tasks",exact:true});
    // Test the actual conflict review at desktop application zoom. The synthetic
    // WebDAV server is deliberately in memory; cancellation must preserve data.
    const zoomFailures=[];
    const settings=b.page.locator("#configModal");
    await b.page.setViewportSize({width:1920,height:840});
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});
    if(await modern.getAttribute("aria-pressed")==="false") await modern.click();
    await settings.locator('.choice-card[data-week-background="glassPrism"]').click();
    await b.page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassPrism");
    const zoomControl=settings.locator("#setting-zoom");
    const setZoom=async zoom=>{await zoomControl.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);await b.page.waitForFunction(v=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-v/100)<.01,zoom);};
    for(const [zoom,height,motion] of [[100,840,"reduce"],[160,540,"reduce"],[200,700,"reduce"],[200,540,"reduce"],[200,420,"reduce"],[200,420,"no-preference"]]){
      const label=zoom+"%/"+height+"/"+motion;
      await b.page.setViewportSize({width:1920,height:840});
      await b.page.emulateMedia({reducedMotion:motion});
      await settings.locator("#config-display-tab").click();await setZoom(zoom);
      await settings.locator("#config-data-tab").click();await b.page.setViewportSize({width:1920,height});
      await trigger.scrollIntoViewIfNeeded();await trigger.click();await confirm.waitFor({state:"visible"});
      await b.page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await confirm.elementHandle());
      const g=await confirm.evaluate(el=>{const r=n=>{const b=n.getBoundingClientRect();return {x:b.left,y:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};const hit=n=>{const b=n.getBoundingClientRect();return n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};return {rect:r(el),cancel:r(el.querySelector(".sync-confirm-cancel")),approve:r(el.querySelector(".sync-confirm-approve")),cancelHit:hit(el.querySelector(".sync-confirm-cancel")),approveHit:hit(el.querySelector(".sync-confirm-approve")),zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight],focus:document.activeElement===el.querySelector(".sync-confirm-cancel"),show:document.querySelector("#configModal").classList.contains("show")};});
      const inside=r=>r.x>=-1&&r.y>=-1&&r.right<=g.viewport[0]+1&&r.bottom<=g.viewport[1]+1;
      const fit=inside(g.rect)&&inside(g.cancel)&&inside(g.approve)&&g.cancelHit&&g.approveHit&&g.focus&&g.show;
      console.log("SYNC CONFIRM ZOOM",engine,label,JSON.stringify({fit,...g}));if(!fit)zoomFailures.push({label,g});
      const before=writes;
      if(g.cancelHit&&inside(g.cancel))await confirm.locator(".sync-confirm-cancel").click({timeout:2500});else await b.page.keyboard.press("Escape");
      await confirm.waitFor({state:"hidden"});
      assert.ok(await settings.isVisible());assert.ok(await trigger.isEnabled());
      assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
      assert.equal(await readTask(b.page),"conflicting device draft");assert.equal(remote.tasks["sync-test"][0].text,"new server revision");assert.equal(writes,before);
    }
    await b.page.setViewportSize({width:1920,height:840});
    await settings.locator("#config-display-tab").click();await setZoom(100);await settings.locator("#config-data-tab").click();
    assert.deepEqual(zoomFailures,[],"sync conflict dialog and both choices must remain visible and reachable");
    console.log("SYNC CONFIRM ZOOM PASS",engine);
    for(const viewport of ["desktop","mobileGlass"]) {
      if(viewport==="mobileGlass"){
        const settings=b.page.locator("#configModal");
        await settings.locator("#config-display-tab").click();
        const modern=settings.locator(".background-picker .theme-categories button").first();
        if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
        await settings.locator('.choice-card[data-week-background="glassPrism"]').click();
        await b.page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassPrism");
        await settings.locator("#config-data-tab").click();
        await trigger.focus();
        await b.page.setViewportSize({width:390,height:840});
        await b.page.waitForFunction(()=>document.querySelector("#configModal").dataset.settingsMode==="detail");
      }
      for(const reducedMotion of ["no-preference","reduce"]) {
        await b.page.emulateMedia({reducedMotion});
        for(const method of ["cancel","escape","backdrop"]) {
          await trigger.click();await confirm.waitFor({state:"visible"});
          await b.page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1, await confirm.elementHandle());
          const focused=await confirm.evaluate(el=>document.activeElement===el.querySelector(".sync-confirm-cancel"));
          assert.ok(focused,"cancel must receive initial focus");
          const bounds=await confirm.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight};});
          assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.right<=bounds.w+1&&bounds.bottom<=bounds.h+1,JSON.stringify(bounds));
          const tracePromise=confirm.evaluate(async el=>{
            const frames=[],events=[],listeners=[];
            function snapshot(type){const s=getComputedStyle(el);return {type,t:performance.now(),display:s.display,opacity:Number(s.opacity),open:el.open,disabled:el.querySelector(".sync-confirm-approve").disabled,compat:el.classList.contains("app-native-dialog-compat-exit"),animations:el.getAnimations().map(a=>({property:a.transitionProperty||a.animationName||"waapi",time:a.currentTime,duration:a.effect?.getTiming().duration,state:a.playState}))};}
            for(const type of ["click","keydown","cancel","close","transitionrun","transitionstart","transitionend","animationstart","animationend"]){const handler=e=>{events.push({...snapshot(type),property:e.propertyName,key:e.key});queueMicrotask(()=>events.push(snapshot(type+"-microtask")));};el.addEventListener(type,handler,true);listeners.push([type,handler]);}
            try{for(let i=0;i<36;i++){await new Promise(requestAnimationFrame);frames.push(snapshot("frame"));}return {frames,events,supportsOverlay:CSS.supports("overlay","auto"),supportsDiscrete:CSS.supports("transition-behavior","allow-discrete")};}finally{for(const [type,handler] of listeners)el.removeEventListener(type,handler,true);}
          });
          await b.page.waitForTimeout(70);
          if(method==="cancel")await confirm.locator(".sync-confirm-cancel").click();
          if(method==="escape")await b.page.keyboard.press("Escape");
          if(method==="backdrop")await b.page.mouse.click(5,5);
          const trace=await tracePromise,frames=trace.frames;
          await confirm.waitFor({state:"hidden"});
          const intermediate=frames.filter(f=>f.display!=="none"&&f.opacity>.04&&f.opacity<.98);
          console.log("SYNC MOTION TRACE",engine,viewport,reducedMotion,method,JSON.stringify({supportsOverlay:trace.supportsOverlay,supportsDiscrete:trace.supportsDiscrete,events:trace.events,frames:frames.filter((f,i)=>i===0||i===frames.length-1||f.compat||f.animations.length||f.opacity!==frames[i-1].opacity)}));
          assert.ok(reducedMotion==="reduce"?intermediate.length===0:intermediate.length>0,JSON.stringify({method,reducedMotion,intermediate:intermediate.length}));
          assert.ok(intermediate.every(f=>f.disabled),"cancel must revoke replacement consent during the fade");
          assert.ok(await b.page.locator("#configModal").isVisible(),"closing nested dialog must not dismiss settings");
          assert.ok(await trigger.isVisible(),"closing the confirmation must not navigate away from sync settings");
          const restored=await trigger.evaluate(el=>document.activeElement===el);
          assert.ok(restored,"closing confirmation must return focus to the initiating button");
          assert.equal(await readTask(b.page),"conflicting device draft");
          assert.equal(remote.tasks["sync-test"][0].text,"new server revision");
          assert.ok(await trigger.isEnabled(),"cancel must preserve confirmed backup and review");
          console.log("sync conflict cancellation",engine,viewport,reducedMotion,method,"intermediate frames",intermediate.length);
        }
      }
    }
    // An immediate second event during cancellation must never approve
    // replacing the local draft. Try it before the reactive DOM updates.
    await b.page.emulateMedia({reducedMotion:"no-preference"});
    await trigger.click();await confirm.waitFor({state:"visible"});
    const beforeRapidCancel=writes;
    await confirm.evaluate(el=>{
      el.querySelector(".sync-confirm-cancel").click();
      el.querySelector(".sync-confirm-approve").click();
    });
    await confirm.waitFor({state:"hidden"});
    assert.equal(await readTask(b.page),"conflicting device draft");
    assert.equal(writes,beforeRapidCancel);
    assert.equal(remote.tasks["sync-test"][0].text,"new server revision");
    assert.ok(await trigger.isEnabled());
    console.log("sync rapid cancellation rejected immediate replacement",engine);
    await b.page.setViewportSize({width:1440,height:900});
    await trigger.waitFor({state:"visible"});
    await b.page.locator(".sync-settings .sync-actions").last().getByRole("button",{name:"Use server tasks",exact:true}).click();
    await confirm.waitFor({state:"visible"});
    await Promise.all([b.page.waitForNavigation({waitUntil:"domcontentloaded"}),confirm.getByRole("button",{name:"Use server tasks",exact:true}).click()]);
    assert.equal(await readTask(b.page),"new server revision");
    // Invalid server data cannot enter conflict acceptance or replace tasks.
    remote.lists.push({listId:"duplicate",listName:"One"},{listId:"duplicate",listName:"Two"});
    revision++;
    await openSettings(b.page);
    await b.page.locator("#sync-token").fill(password);
    await b.page.getByRole("button",{name:"Sync now"}).click();
    await status(b.page,"Server data is invalid. Device data was not changed.");
    assert.equal(await readTask(b.page),"new server revision");
    assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
    console.log("WebDAV UI: two profiles, automatic upload, incoming review, manual download, session-only credentials", { reads, writes });
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
