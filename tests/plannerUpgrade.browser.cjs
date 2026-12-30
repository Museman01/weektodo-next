// Production service-worker upgrade, using the published baseline archive
// and a disposable candidate on the same origin. Never clear browser state.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseline = path.resolve(process.env.BASELINE_DIST || "");
const candidate = path.resolve(process.env.CANDIDATE_DIST || path.join(__dirname, "../dist"));
const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon" };
function shell(root) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  return html.match(/\bjs\/app\.[a-f0-9]+\.js\b/i)?.[0];
}
function revision(root) {
  return fs.readFileSync(path.join(root,"sw.js"),"utf8").match(/const revision = "([^"]+)"/)?.[1];
}
async function serve(root) {
  const server = http.createServer((req,res) => {
    let file;
    try {
      const pathname = decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
      file=path.resolve(root,"."+ (pathname === "/" ? "/index.html" : pathname));
      if (!file.startsWith(root+path.sep) || !fs.statSync(file).isFile()) throw Error("Missing file");
    } catch { res.writeHead(404);return res.end("Not found"); }
    res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-store"});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return { url:"http://127.0.0.1:"+server.address().port+"/", swap(next){root=next;}, close(){return new Promise(resolve=>server.close(resolve));} };
}
const card = (page,name) => page.locator(".desktop-planner .inline-todo-item").filter({has:page.getByText(name,{exact:true})});
const day = page => page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
const bundle = page => page.evaluate(()=>[...document.scripts].map(s=>s.src).filter(s=>/\/js\/app\.[a-f0-9]+\.js$/i.test(s)).map(s=>new URL(s).pathname.slice(1))[0]);
const version = page=>page.evaluate(()=>JSON.parse(localStorage.getItem("config")||"{}").version);
async function welcome(page) {
  const modal=page.locator("#welcomeModal");
  await page.locator(".desktop-planner").waitFor();
  if(await modal.isVisible()) {
    for(let i=0;i<3;i++) await modal.getByRole("button",{name:/Next/}).click();
    await modal.getByRole("button",{name:"Start planning"}).click();
    await modal.waitFor({state:"hidden"});
  }
  await day(page).locator(".new-todo-input").waitFor();
}
async function add(page,name) {
  const entry=day(page).locator(".new-todo-input");
  await entry.fill(name);await entry.press("Enter");await card(page,name).waitFor();
}
async function openTask(page,name) {
  await card(page,name).locator(".inline-task-details").focus();
  await page.keyboard.press("Enter");
  const modal=page.locator("#toDoModal");await modal.waitFor({state:"visible"});
  return modal;
}
async function closeTask(modal) {
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
}
async function openData(page) {
  const settings=page.locator("#configModal");
  await page.locator('.desktop-planner [data-bs-target="#configModal"]').click();
  await settings.locator("#config-data-tab").click();return settings;
}
async function assertTask(page,name,child) {
  await card(page,name).waitFor();
  const modal=await openTask(page,name);
  await modal.getByText(child,{exact:true}).waitFor();
  await closeTask(modal);
}
(async()=>{
  assert.ok(process.env.BASELINE_DIST,"Provide the extracted published release with BASELINE_DIST");
  const oldBundle=shell(baseline),newBundle=shell(candidate);
  const oldRev=revision(baseline),newRev=revision(candidate);
  const oldVersion=JSON.parse(fs.readFileSync(path.join(baseline,"version.json"))).version;
  const newVersion=JSON.parse(fs.readFileSync(path.join(candidate,"version.json"))).version;
  assert.equal(oldVersion,process.env.BASELINE_VERSION || "2.6.0");assert.notEqual(oldVersion,newVersion);
  assert.ok(oldBundle&&newBundle&&oldBundle!==newBundle&&oldRev&&newRev&&oldRev!==newRev);
  const site=await serve(baseline),restoreSite=await serve(candidate);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"allow",acceptDownloads:true,reducedMotion:"reduce"});
    const errors=[];const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto(site.url);await welcome(page);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal(await bundle(page),oldBundle);assert.equal(await version(page),oldVersion);
    await add(page,"Upgrade round-trip task");
    const modal=await openTask(page,"Upgrade round-trip task");
    await modal.locator("#new-sub-task").fill("Upgrade child");
    await modal.locator("#new-sub-task").press("Enter");await modal.getByText("Upgrade child",{exact:true}).waitFor();
    await closeTask(modal);
    const settings=await openData(page);
    const downloadPromise=page.waitForEvent("download");
    await settings.locator("#export-data-btn").click();
    const download=await downloadPromise;const backup=await download.path();
    const snapshot=JSON.parse(fs.readFileSync(backup,"utf8"));
    assert.ok(Object.values(snapshot.todoLists).flat().some(t=>t.text==="Upgrade round-trip task"&&t.subTaskList.some(s=>s.text==="Upgrade child")));
    await page.locator("#exportingModal").waitFor({state:"hidden"});
    const second=await ctx.newPage();second.on("pageerror",e=>errors.push(e.message));
    await second.goto(site.url);await card(second,"Upgrade round-trip task").waitFor();
    assert.equal(await bundle(second),oldBundle);
    site.swap(candidate);
    // Explicitly request browser update while two old clients remain open.
    await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
    await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting),null,{timeout:60000});
    await second.reload();await card(second,"Upgrade round-trip task").waitFor();
    assert.equal(await bundle(second),oldBundle,"old client should use a coherent old shell while worker waits");
    assert.equal(await version(second),oldVersion);
    await add(second,"Task written during waiting upgrade");
    await page.close();await second.close();
    let upgraded;
    // Let the waiting worker activate with no old clients. If Chromium
    // reopens too early, close that client before attempting again.
    for(let i=0;i<10;i++) {
      await new Promise(resolve=>setTimeout(resolve,250));
      const next=await ctx.newPage();next.on("pageerror",e=>errors.push(e.message));
      await next.goto(site.url);await card(next,"Upgrade round-trip task").waitFor();
      if(await bundle(next)===newBundle){upgraded=next;break;}
      await next.close();
    }
    assert.ok(upgraded,"new shell did not activate after all old tabs closed");
    assert.equal(await version(upgraded),newVersion);
    await card(upgraded,"Task written during waiting upgrade").waitFor();
    await assertTask(upgraded,"Upgrade round-trip task","Upgrade child");
    await upgraded.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const cacheKeys=await upgraded.evaluate(()=>caches.keys());
    assert.ok(cacheKeys.some(k=>k.endsWith(":"+newRev)));
    assert.ok(!cacheKeys.some(k=>k.endsWith(":"+oldRev)));
    await ctx.setOffline(true);
    const offline=await upgraded.reload({waitUntil:"domcontentloaded"});
    assert.ok(offline.fromServiceWorker());assert.equal(await bundle(upgraded),newBundle);
    await card(upgraded,"Task written during waiting upgrade").waitFor();
    await assertTask(upgraded,"Upgrade round-trip task","Upgrade child");
    await ctx.setOffline(false);
    // Restore the user's actual exported file on a separate clean origin.
    const restored=await ctx.newPage();restored.on("pageerror",e=>errors.push(e.message));
    await restored.goto(restoreSite.url);await welcome(restored);
    assert.equal(await card(restored,"Upgrade round-trip task").count(),0);
    const data=await openData(restored);
    await data.locator("#file-selector").setInputFiles({name:"WeekToDoBackup.wtdb",mimeType:"application/json",buffer:fs.readFileSync(backup)});
    const confirm=restored.locator("#restoreBackupModal");await confirm.waitFor({state:"visible"});
    await confirm.locator(".modal-footer button").last().click();
    await card(restored,"Upgrade round-trip task").waitFor();
    await assertTask(restored,"Upgrade round-trip task","Upgrade child");
    assert.equal(await bundle(restored),newBundle);
    // A corrupt backup containing duplicate list IDs must not replace existing
    // user records. Use the genuine published backup as the starting file.
    const broken=structuredClone(snapshot);
    const originalLists=JSON.parse(broken.customTodoListIds);
    broken.customTodoListIds=JSON.stringify([...originalLists,{listId:"duplicate",listName:"One"},{listId:"duplicate",listName:"Two"}]);
    const badData=await openData(restored);
    await badData.locator("#file-selector").setInputFiles({name:"Invalid.wtdb",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(broken))});
    await confirm.waitFor({state:"visible"});
    await confirm.locator(".modal-footer button").last().click();
    await restored.locator("#invalidFile.show").waitFor({state:"visible"});
    await restored.locator("#importingModal").waitFor({state:"hidden"});
    await assertTask(restored,"Upgrade round-trip task","Upgrade child");
    await restored.reload();await assertTask(restored,"Upgrade round-trip task","Upgrade child");
    // Only the separate restored test origin is used for the destructive
    // clear checks. An injected settings failure must not remove restored tasks.
    await restored.evaluate(()=>{
      localStorage.setItem("weektodo-demo:other-profile","keep");
      const remove=Storage.prototype.removeItem;
      Storage.prototype.removeItem=function(key){
        if(key==="customTodoListIds") throw Error("Injected storage failure");
        return remove.call(this,key);
      };
    });
    async function confirmClear(){
      const data=await openData(restored);
      await data.locator("#clear-data-btn").click();
      const modal=restored.locator("#clearDataModal");
      await modal.waitFor({state:"visible"});
      await modal.locator(".modal-footer button").last().click();
      await modal.waitFor({state:"hidden"});
    }
    await confirmClear();
    await restored.locator("#clearError.show").waitFor({state:"visible"});
    await assertTask(restored,"Upgrade round-trip task","Upgrade child");
    assert.ok(await version(restored));
    assert.equal(await restored.evaluate(()=>localStorage.getItem("weektodo-demo:other-profile")),"keep");
    // Reload removes the injected fault and proves persistence, then clear succeeds.
    await restored.reload();await assertTask(restored,"Upgrade round-trip task","Upgrade child");
    const reloaded=restored.waitForEvent("framenavigated",{predicate:frame=>frame===restored.mainFrame()});
    await confirmClear();
    await reloaded;
    await restored.locator("#welcomeModal").waitFor({state:"visible"});
    await welcome(restored);
    assert.equal(await card(restored,"Upgrade round-trip task").count(),0);
    assert.equal(await restored.evaluate(()=>localStorage.getItem("weektodo-demo:other-profile")),"keep");
    assert.deepEqual(errors,[]);
    console.log("Published",oldVersion,"to test candidate",newVersion,": coherent old shell, activation after all tabs close, same-origin task/subtask persistence, offline reload, backup restore, clear rollback and profile-isolated clear passed.");
    await ctx.close();
  } finally {await browser.close();await site.close();await restoreSite.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
