// Disposable same-path preview upgrade and rollback. Never use live data or clear browser state.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium, firefox } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
const prefix = "/next-preview-20270101-glass/";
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
      const raw = decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
      if(raw==="/sentinel"){res.writeHead(200,{"Content-Type":"text/html"});return res.end("<h1>Non-preview sentinel</h1>");}
      if(!raw.startsWith(prefix))throw Error("Outside preview");
      const pathname=raw.slice(prefix.length-1);
      file=path.resolve(root,"."+ (["/","/review"].includes(pathname) ? "/index.html" : pathname));
      if (!file.startsWith(root+path.sep) || !fs.statSync(file).isFile()) throw Error("Missing file");
    } catch { res.writeHead(404);return res.end("Not found"); }
    res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-store"});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return { url:"http://127.0.0.1:"+server.address().port+prefix+"review", swap(next){root=next;}, close(){return new Promise(resolve=>server.close(resolve));} };
}
const card = (page,name) => page.locator(".desktop-planner .inline-todo-item").filter({has:page.getByText(name,{exact:true})});
const day = page => page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
const bundle = page => page.evaluate(prefix=>[...document.scripts].map(s=>s.src).filter(s=>/\/js\/app\.[a-f0-9]+\.js$/i.test(s)).map(s=>new URL(s).pathname.slice(prefix.length))[0],prefix);
const readConfig = page=>page.evaluate(()=>JSON.parse(localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config")||"{}"));
const version = async page=>(await readConfig(page)).version;
async function waitVersion(page,expected) {
  await page.waitForFunction(v=>JSON.parse(localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config")||"{}").version===v,expected);
}
function shellAssets(root){
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  return [...new Set([...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m=>m[1]).filter(p=>p.startsWith(prefix)))].sort();
}
async function assertAssets(page,root){
  const loaded=await page.evaluate(prefix=>[...document.querySelectorAll("script[src],link[rel=stylesheet]")].map(n=>new URL(n.src||n.href).pathname).filter(p=>p.startsWith(prefix)).sort(),prefix);
  assert.deepEqual(loaded,shellAssets(root),"document must reference a coherent set of hashed assets");
}
async function openSettings(page) {
  const settings=page.locator("#configModal");await page.locator('.desktop-planner [data-bs-target="#configModal"]').click();
  await settings.locator("#config-display-tab").click();return settings;
}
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
async function checkPreviewReorder(page,isPhone,engine){
  const dialog=page.locator("#ReorderCustomListsModal"),close=dialog.locator(".modal-header .list-order-control");
  const prefixKey="weektodo-demo:next-preview-20270101-glass:customTodoListIds";
  const listOrder=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).map(x=>[x.listId,x.listName]),prefixKey);
  const before=await listOrder();assert.ok(before.length>=2);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const opener=isPhone?page.locator(".phone-planner .phone-reorder-lists").filter({has:page.locator(".bi-arrow-down-up")}):page.locator('.desktop-planner .side-bar [data-bs-target="#ReorderCustomListsModal"]');
  if(isPhone)await page.locator(".phone-planner .phone-dock-destinations button").nth(2).click();
  await page.evaluate(()=>{
    window.previewReorderTrace=[];const d=document.getElementById("ReorderCustomListsModal");
    for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])d.addEventListener(type,()=>window.previewReorderTrace.push({type,t:performance.now()}));
    d.addEventListener("click",e=>{if(e.target.closest(".modal-header .list-order-control"))window.previewReorderTrace.push({type:"click",t:performance.now(),trusted:e.isTrusted});},true);
  });
  let early=0;
  for(let attempt=0;attempt<2;attempt++){
    await page.evaluate(()=>window.previewReorderTrace=[]);await opener.click();
    const coord=await page.waitForFunction(()=>{const b=document.querySelector("#ReorderCustomListsModal.show .modal-header .list-order-control");if(!b)return false;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;});
    const {x,y}=await coord.jsonValue();if(isPhone)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    await dialog.waitFor({state:"hidden",timeout:2000});
    const trace=await page.evaluate(()=>window.previewReorderTrace.slice()),hit=trace.find(e=>e.type==="click"),shown=trace.find(e=>e.type==="shown.bs.modal");
    if(hit?.trusted&&shown&&hit.t<shown.t)early++;
    assert.ok(hit?.trusted);assert.equal(trace.filter(e=>e.type==="hide.bs.modal").length,1);assert.deepEqual(await listOrder(),before);
  }
  assert.ok(early>0,"actual preview reorder close during entrance");
  await opener.click();await dialog.waitFor({state:"visible"});await dialog.locator(".custom-list").nth(1).locator('[data-direction="-1"]').click();
  assert.deepEqual(await dialog.locator(".list-order-name").allTextContents(),[before[1][1],before[0][1],...before.slice(2).map(l=>l[1])]);
  await dialog.locator(".custom-list").first().locator('[data-direction="1"]').click();await close.click();await dialog.waitFor({state:"hidden"});
  assert.deepEqual(await listOrder(),before);assert.equal(await page.locator(".modal-backdrop").count(),0);
  if(isPhone)await page.locator(".phone-planner .phone-dock-destinations button").nth(0).click();
  await page.emulateMedia({reducedMotion:"reduce"});
  console.log("PREVIEW REORDER CLOSE PASS",engine,isPhone?"mobile":"desktop",early);
}
async function checkPreviewRecurring(page,isPhone,engine){
  const title=isPhone?"Preview recurrence phone":"Preview recurrence desktop";
  const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add"),detail=page.locator("#toDoModal");
  const click=async loc=>isPhone&&engine==="chromium"?loc.tap():loc.click();
  if(isPhone){
    await click(mobile.locator(".phone-dock-destinations button").nth(0));await click(mobile.locator(".phone-add"));
    await quick.locator("#quick-add-title").fill(title);await click(quick.locator(".quick-add-submit"));await quick.waitFor({state:"hidden"});
    await click(mobile.locator(".phone-task-detail").filter({has:page.getByText(title,{exact:true})}));await detail.waitFor({state:"visible"});
    await click(detail.locator("#btnTaskOptionMenu"));await click(detail.locator(".dropdown-menu.show").getByText("Recurring tasks",{exact:true}));
  }else{
    await add(page,title);await openTask(page,title);await detail.locator("#reDropDown").click();
  }
  const panel=detail.locator(isPhone?".task-extra-panel":".repeating-event-dropdown.show");await panel.waitFor({state:"visible"});
  await click(panel.locator("#task-repeat-frequency"));await click(panel.getByRole("option",{name:"Daily",exact:true}));
  await click(panel.getByRole("button",{name:"Done",exact:true}));await panel.waitFor({state:"hidden"});
  await click(detail.locator(".task-details-close"));await detail.waitFor({state:"hidden"});
  await page.emulateMedia({reducedMotion:"no-preference"});
  if(isPhone)await click(mobile.locator(".phone-dock-destinations button").nth(1));
  const manager=page.locator("#RecurrentEventsModal"),confirm=page.locator("#removeReModal");
  const opener=isPhone?mobile.locator('[data-bs-target="#RecurrentEventsModal"]'):page.locator('.desktop-planner .side-bar [data-bs-target="#RecurrentEventsModal"]');
  const remove=manager.locator("tr").filter({has:page.getByText(title,{exact:true})}).locator(".recurring-remove");
  await page.evaluate(()=>{
    window.previewRecurringTrace=[];const d=document.getElementById("RecurrentEventsModal"),c=document.getElementById("removeReModal");
    for(const [el,id] of [[d,"manager"],[c,"confirm"]]) for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])el.addEventListener(type,()=>window.previewRecurringTrace.push({id,type,t:performance.now()}));
    d.addEventListener("click",e=>{const type=e.target.closest(".recurring-remove")?"remove":e.target.closest(".recurring-close")?"close":null;if(type)window.previewRecurringTrace.push({id:"manager",type,t:performance.now(),trusted:e.isTrusted});},true);
  });
  const physical=async p=>isPhone?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
  let early=0;
  for(let i=0;i<3;i++){
    await page.evaluate(()=>window.previewRecurringTrace=[]);await opener.click();
    const coord=await page.waitForFunction(title=>{const rows=[...document.querySelectorAll("#RecurrentEventsModal.show tr")],r=rows.find(x=>x.textContent.includes(title));const b=r?.querySelector(".recurring-remove");if(!b)return false;const t=b.getBoundingClientRect(),x=t.left+t.width/2,y=t.top+t.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;},title);
    await physical(await coord.jsonValue());
    const cp=await page.evaluate(()=>{const b=document.querySelector("#RecurrentEventsModal.show .recurring-close");if(!b||window.previewRecurringTrace.some(e=>e.type==="shown.bs.modal"))return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:null;});
    if(cp)await physical(cp);
    await manager.waitFor({state:"hidden"});await page.waitForTimeout(500);
    const trace=await page.evaluate(()=>window.previewRecurringTrace.slice()),r=trace.find(x=>x.type==="remove"),c=trace.find(x=>x.type==="close"),shown=trace.find(x=>x.id==="manager"&&x.type==="shown.bs.modal");
    if(r?.trusted&&c?.trusted&&shown&&r.t<c.t&&c.t<shown.t){
      early++;assert.ok(!await confirm.isVisible());assert.equal(trace.filter(x=>x.id==="confirm"&&x.type==="show.bs.modal").length,0);
    }else if(await confirm.isVisible()){await confirm.getByRole("button",{name:"Cancel",exact:true}).click();await confirm.waitFor({state:"hidden"});await manager.waitFor();await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});}
    await opener.click();await remove.waitFor();await remove.click();await confirm.getByRole("button",{name:"Cancel",exact:true}).click();await confirm.waitFor({state:"hidden"});await manager.waitFor();await remove.waitFor();await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
    assert.equal(await page.locator(".modal-backdrop").count(),0);
  }
  assert.ok(early>0,"actual preview recurring handoff before shown");
  if(isPhone)await click(mobile.locator(".phone-dock-destinations button").nth(0));
  await page.emulateMedia({reducedMotion:"reduce"});console.log("PREVIEW RECURRING CANCEL PASS",engine,isPhone?"mobile":"desktop",early);
}
async function assertTask(page,name,child) {
  await card(page,name).waitFor();
  const modal=await openTask(page,name);
  await modal.getByText(child,{exact:true}).waitFor();
  await closeTask(modal);
}

(async()=>{
  const oldBundle=shell(baseline),newBundle=shell(candidate);
  const oldVer=JSON.parse(fs.readFileSync(path.join(baseline,"version.json"))).version;
  const newVer=JSON.parse(fs.readFileSync(path.join(candidate,"version.json"))).version;
  assert.notEqual(oldVer,newVer);assert.notEqual(oldBundle,newBundle);
  const site=await serve(baseline);
  const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    // The time-reversal sampling needs a fresh browser before the long zoom suite.
    site.swap(candidate);
    try{
      await require("./plannerTimeDisclosureReversal.browser.cjs").reviewTimeDisclosureReversal(browser,engine,{url:site.url,isolatedPreview:true});
      await require("./plannerTimeDisclosureStress.browser.cjs").reviewTimeDisclosureReversal(browser,engine,{url:site.url,isolatedPreview:true});
      await require("./plannerQuickEditorReversal.browser.cjs").reviewQuickEditorReversal(browser,engine,{url:site.url,isolatedPreview:true});
      await require("./plannerQuickEditorReversal.browser.cjs").reviewQuickEditorReversal(browser,engine,{url:site.url,isolatedPreview:true,stressFrames:true});
      await require("./plannerScheduleReversal.browser.cjs").reviewScheduleReversal(browser,engine,{url:site.url,isolatedPreview:true});
      await require("./plannerScheduleStress.browser.cjs").reviewScheduleReversal(browser,engine,{url:site.url,isolatedPreview:true});
    }finally{site.swap(baseline);}
    const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"allow",reducedMotion:"reduce"});
    const errors=[],bad=[];
    const attach=async()=>{const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));p.on("response",r=>{if(r.url().startsWith(new URL(site.url).origin+prefix)&&r.status()>=400)bad.push([r.status(),r.url()]);});return p;};
    const sentinel=await ctx.newPage();await sentinel.goto(new URL("/sentinel",site.url).href);
    await sentinel.evaluate(async()=>{localStorage.setItem("config","non-preview-sentinel");await new Promise((resolve,reject)=>{const req=indexedDB.open("weekToDo",4);req.onupgradeneeded=()=>{for(const name of ["todo_lists","repeating_events","repeating_events_by_date"])req.result.createObjectStore(name);};req.onerror=reject;req.onsuccess=()=>{let db=req.result;const tx=db.transaction("todo_lists","readwrite");tx.objectStore("todo_lists").put([{text:"Non-preview data"}],"sentinel");tx.oncomplete=()=>{db.close();resolve();};tx.onerror=reject;};});});
    const checkSentinel=async()=>{assert.equal(await sentinel.evaluate(()=>localStorage.getItem("config")),"non-preview-sentinel");assert.equal(await sentinel.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open("weekToDo",4);req.onsuccess=()=>{const db=req.result,r=db.transaction("todo_lists").objectStore("todo_lists").get("sentinel");r.onsuccess=()=>{db.close();resolve(r.result[0].text);};r.onerror=reject;};req.onerror=reject;})),"Non-preview data");};
    const page=await attach();await page.goto(site.url);await welcome(page);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal(await bundle(page),oldBundle);await waitVersion(page,oldVer);await assertAssets(page,baseline);
    await add(page,"Preview retained task");
    const modal=await openTask(page,"Preview retained task");await modal.locator("#new-sub-task").fill("Preview retained child");await modal.locator("#new-sub-task").press("Enter");await modal.getByText("Preview retained child",{exact:true}).waitFor();await closeTask(modal);
    const pref=await openSettings(page);
    const density=await readConfig(page);
    const chosenDensity=density.taskDensity==="compact"?"comfortable":"compact";
    const densityButton=pref.locator(".task-density-options button").nth(chosenDensity==="compact"?2:0);
    await densityButton.click();
    await page.waitForFunction(v=>JSON.parse(localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config")||"{}").taskDensity===v,chosenDensity);
    assert.equal(await densityButton.getAttribute("aria-pressed"),"true");
    await pref.locator(".settings-close").click();await pref.waitFor({state:"hidden"});
    assert.match(await page.locator(".desktop-demo-label").innerText(),/Next test build|新版测试/);
    assert.equal(await page.evaluate(()=>localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config")!==null),true);
    await checkSentinel();console.log("PREVIEW BASELINE PASS",oldVer);
    async function verify(p,expectedBundle,expectedVersion){
      await card(p,"Preview retained task").waitFor();assert.equal(await bundle(p),expectedBundle);await waitVersion(p,expectedVersion);await assertAssets(p,expectedBundle===oldBundle?baseline:candidate);await assertTask(p,"Preview retained task","Preview retained child");
      assert.equal((await readConfig(p)).taskDensity,chosenDensity);
      assert.match(await p.locator(".desktop-demo-label").innerText(),/Next test build|新版测试/);
      const appearance=await openSettings(p);
      assert.equal(await appearance.locator(".task-density-options button").nth(chosenDensity==="compact"?2:0).getAttribute("aria-pressed"),"true");
      await appearance.locator(".settings-close").click();await appearance.waitFor({state:"hidden"});
      const settings=await openData(p);assert.equal(await settings.locator(".settings-sync-card").count(),0);await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await checkSentinel();
    }
    const oldTab=await attach();await oldTab.goto(site.url);await card(oldTab,"Preview retained task").waitFor();
    site.swap(candidate);await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
    await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting),null,{timeout:60000});
    // Keep one genuine previous-version shell open and write after the swap.
    assert.equal(await bundle(page),oldBundle);
    await add(page,"Written in old shell after preview swap");
    await oldTab.reload();await card(oldTab,"Preview retained task").waitFor();
    await card(oldTab,"Written in old shell after preview swap").waitFor();
    const interim=await bundle(oldTab);console.log("WAITING ALIAS",interim,await version(oldTab));
    assert.ok([oldBundle,newBundle].includes(interim));await waitVersion(oldTab,interim===oldBundle?oldVer:newVer);await assertAssets(oldTab,interim===oldBundle?baseline:candidate);
    await add(oldTab,"Written during preview transition");
    // Two visible shells must not silently replace the other tab's saved list.
    // This is intentionally a separate assertion for stale-tab data loss.
    assert.equal(await bundle(page),oldBundle);
    await page.bringToFront();
    await add(page,"Written from still-open old shell");
    await oldTab.close();await page.close();
    async function reopen(expectedBundle){for(let i=0;i<12;i++){await new Promise(r=>setTimeout(r,250));let p=await attach();await p.goto(site.url);await card(p,"Preview retained task").waitFor();if(await bundle(p)===expectedBundle)return p;await p.close();}throw Error("Expected bundle never activated");}
    let next=await reopen(newBundle);await verify(next,newBundle,newVer);const taskCounts=await Promise.all(["Written in old shell after preview swap","Written during preview transition","Written from still-open old shell"].map(t=>card(next,t).count()));
    console.log("PREVIEW CROSS-TAB WRITES",engine,taskCounts);
    assert.deepEqual(taskCounts,[1,1,1],"Both tabs must retain saved tasks across preview update");
    console.log("PREVIEW UPGRADE PASS",engine,newVer);
    await checkPreviewReorder(next,false,engine);await checkPreviewRecurring(next,false,engine);
    // Use actual offline navigation after activation, not a synthetic cache lookup.
    const rootUrl=new URL(prefix,site.url).href;
    // Firefox may open an unclaimed network document while the new worker activates.
    // Close all scoped clients before retrying and require the exact new cache,
    // not just a document served by the network with the new bundle.
    let active=false;
    const wanted=revision(candidate),old=revision(baseline);
    for(let i=0;i<6;i++){
      await next.close();await new Promise(r=>setTimeout(r,500));
      next=await attach();await next.goto(rootUrl);
      await card(next,"Written from still-open old shell").waitFor({timeout:15000});
      try{
        await next.waitForFunction(({wanted,old})=>navigator.serviceWorker.controller&&caches.keys().then(keys=>keys.some(k=>k.endsWith(":"+wanted))&&!keys.some(k=>k.endsWith(":"+old))),{wanted,old},{timeout:4000});
        if(await bundle(next)===newBundle){active=true;break;}
      }catch(e){console.log("PREVIEW SW ACTIVATION RETRY",engine,i+1);}
    }
    assert.ok(active,"new worker did not control canonical preview shell");
    await ctx.setOffline(true);
    let aliasOffline=false,aliasError="";
    try{
      const rootResponse=await next.goto(rootUrl,{waitUntil:"domcontentloaded",timeout:15000});
      assert.ok(rootResponse.fromServiceWorker(),"root must use active offline SW");
      await card(next,"Written from still-open old shell").waitFor({timeout:15000});
      assert.equal(await bundle(next),newBundle);console.log("PREVIEW OFFLINE ROOT PASS",engine);
      try{
        const response=await next.goto(site.url,{waitUntil:"domcontentloaded",timeout:15000});
        await card(next,"Written from still-open old shell").waitFor({timeout:15000});
        aliasOffline=!!response?.fromServiceWorker()&&await bundle(next)===newBundle;
      }catch(e){aliasError=e.message.split("\n")[0];}
      console.log("PREVIEW OFFLINE ALIAS",engine,JSON.stringify({aliasOffline,aliasError}));
    }finally{await ctx.setOffline(false);}
    await next.goto(site.url);await card(next,"Written from still-open old shell").waitFor();
    site.swap(baseline);await next.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});await next.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting),null,{timeout:60000});await next.close();
    const back=await reopen(oldBundle);await verify(back,oldBundle,oldVer);await card(back,"Written in old shell after preview swap").waitFor();await card(back,"Written during preview transition").waitFor();await card(back,"Written from still-open old shell").waitFor();assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);console.log("PREVIEW ROLLBACK PASS",engine,oldVer,"isolated data unchanged; zero missing assets/errors");assert.equal(aliasOffline,true,"preview alias must preserve actual offline experience");
    await ctx.close();
    // The preview-only compact flag and sample namespace must work on phones
    // as well as desktop. Fresh isolated context, real mobile viewport.
    site.swap(candidate);
    const mobileCtx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",hasTouch:true,...(engine==="chromium"?{isMobile:true}:{}),serviceWorkers:"allow",reducedMotion:"reduce"});
    const phone=await mobileCtx.newPage(),mobileErrors=[];
    phone.on("pageerror",e=>mobileErrors.push(e.message));
    phone.on("response",r=>{if(r.url().startsWith(new URL(site.url).origin+prefix)&&r.status()>=400)mobileErrors.push(r.status()+" "+r.url());});
    await phone.goto(site.url);
    const mobile=phone.locator(".phone-planner"),settings=phone.locator("#configModal"),quick=phone.locator(".quick-add");
    const click=async loc=>engine==="chromium"?loc.tap():loc.click();
    const gear=mobile.locator(".phone-toolbar button").filter({has:phone.locator(".bi-gear")});
    const mobileRow=mobile.locator(".phone-task").filter({has:phone.getByText("Preview phone acceptance",{exact:true})});
    await mobile.locator(".phone-add").waitFor();
    assert.match(await mobile.locator(".phone-demo-note").innerText(),/Next test build|新版测试/);
    assert.equal((await readConfig(phone)).backgroundTheme,"glassPrism");
    assert.equal(await phone.locator(".desktop-planner .inline-todo-item").count(),0);
    await click(mobile.locator(".phone-dock-destinations button").nth(0));
    await click(mobile.locator(".phone-add"));await quick.locator("#quick-add-title").fill("Preview phone acceptance");
    await click(quick.locator(".quick-add-submit"));await quick.waitFor({state:"hidden"});await mobileRow.waitFor();
    await click(mobileRow.locator(".phone-task-detail"));const md=phone.locator("#toDoModal");await md.waitFor({state:"visible"});
    await click(md.locator(".task-add-subtask"));await md.locator("#new-sub-task").fill("Mobile preview child");await md.locator("#new-sub-task").press("Enter");await md.getByText("Mobile preview child",{exact:true}).waitFor();console.log("MOBILE SUBTASK PASS",engine);
    await click(md.locator(".task-details-close"));await md.waitFor({state:"hidden"});
    await click(mobileRow.locator(".phone-check input"));const undo=phone.locator(".task-undo-notice .task-undo-apply");await undo.waitFor();await click(undo);await mobileRow.waitFor();console.log("MOBILE UNDO PASS",engine);
    for(const width of [390,320]){
      await phone.setViewportSize({width,height:800});
      await click(gear);await click(settings.locator("#config-display-tab"));
      await click(settings.locator(".background-picker .theme-categories button").nth(1));
      await click(settings.locator('.choice-card[data-week-background="classic"]'));
      await phone.locator('#app-container[data-week-background="classic"]').waitFor();
      await click(settings.locator(".background-picker .theme-categories button").nth(0));
      await click(settings.locator('.choice-card[data-week-background="glassPrism"]'));
      await phone.locator('#app-container[data-week-background="glassPrism"]').waitFor();
      assert.equal(await settings.locator(".settings-sync-card").count(),0);
      await click(settings.locator(".settings-close"));await settings.waitFor({state:"hidden"});
      await mobileRow.waitFor();
      const fit=await mobile.evaluate(el=>[...el.querySelectorAll(".phone-toolbar button,.phone-dock-destinations button,.phone-add")].filter(n=>n.getClientRects().length).every(n=>{const r=n.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.height>=43&&r.width>=43;}));
      assert.ok(fit,"mobile toolbar/dock hit targets fit "+width);console.log("MOBILE THEME PASS",engine,width);
    }
    await checkPreviewReorder(phone,true,engine);await checkPreviewRecurring(phone,true,engine);await mobileRow.waitFor();
    await phone.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await mobileCtx.setOffline(true);
    try{
      const response=await phone.reload({waitUntil:"domcontentloaded",timeout:15000});assert.ok(response.fromServiceWorker());
      await mobileRow.waitFor();await click(mobileRow.locator(".phone-task-detail"));await md.getByText("Mobile preview child",{exact:true}).waitFor();await click(md.locator(".task-details-close"));await md.waitFor({state:"hidden"});
    }finally{await mobileCtx.setOffline(false);}
    assert.equal(await phone.evaluate(()=>localStorage.getItem("config")),null,"normal config must not be created by mobile preview");
    assert.deepEqual(mobileErrors,[]);
    console.log("MOBILE PREVIEW PASS",engine,"390/320px theme changes, task/subtask, completion Undo, no WebDAV, isolated offline alias");
    await mobileCtx.close();
    // Re-run the actual desktop zoom interaction tests at the exact isolated preview path.
    const zoomOptions={url:site.url,isolatedPreview:true};
    await require("./plannerSearchZoom.browser.cjs").reviewSearchZoom(browser,engine,zoomOptions);
    await require("./plannerQuickAddZoom.browser.cjs").reviewQuickAddZoom(browser,engine,zoomOptions);
    await require("./plannerRepeatZoom.browser.cjs").reviewRepeatZoom(browser,engine,zoomOptions);
    await require("./plannerClipboardZoom.browser.cjs").reviewClipboardZoom(browser,engine,zoomOptions);
    await require("./plannerShortWindowZoom.browser.cjs").reviewShortWindowZoom(browser,engine,zoomOptions);
    await require("./plannerSettingsWindowZoom.browser.cjs").reviewSettingsWindowZoom(browser,engine,zoomOptions);
    await require("./plannerManagerZoom.browser.cjs").reviewManagerZoom(browser,engine,zoomOptions);
    await require("./plannerHelpWindowZoom.browser.cjs").reviewHelpWindowZoom(browser,engine,zoomOptions);
    await require("./plannerNarrowSettingsZoom.browser.cjs").reviewNarrowSettingsZoom(browser,engine,zoomOptions);
    await require("./plannerBackupConfirmAudit.browser.cjs").reviewBackupConfirmation(browser,engine,zoomOptions);
    if(engine==="chromium")await require("./plannerDockTouchPreview.browser.cjs").reviewDockTouch(browser,site.url);
    if(engine==="chromium")await require("./plannerRowSwipeClickPreview.browser.cjs").reviewRowSwipeClick(browser,site.url);
    await require("./plannerRowMenuReversal.browser.cjs").reviewRowMenuReversal(browser,engine,{url:site.url,isolatedPreview:true});
    await require("./plannerArchiveReversal.browser.cjs").reviewArchiveReversal(browser,engine,{url:site.url,isolatedPreview:true});
    await require("./plannerArchiveStress.browser.cjs").reviewArchiveReversal(browser,engine,{url:site.url,isolatedPreview:true});
    await require("./plannerRowMenuStress.browser.cjs").reviewRowMenuReversal(browser,engine,{url:site.url,isolatedPreview:true});
    console.log("PREVIEW ZOOM PASS",engine,"isolated preview search, capture, recurrence, copy, short-window controls, settings, manager, help, narrow settings and backup confirmation across 100/160/200%");
  }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
