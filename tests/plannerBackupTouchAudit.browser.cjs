const assert=require("node:assert/strict"),fs=require("node:fs");
async function reviewBackupConfirmation(browser,engine){
 const contexts=[],errors=[],failures=[],url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/";
 const profile=async()=>{const c=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true});contexts.push(c);const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(url);const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});return p;};
 const settle=p=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
 const task=(p,title)=>p.locator(".desktop-planner .inline-todo-item").filter({hasText:title});
 const add=async(p,title)=>{const entry=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}).locator(".new-todo-input");await entry.fill(title);await entry.press("Enter");await task(p,title).waitFor();};
 const openSettings=async(p,mobile=false)=>{const settings=p.locator("#configModal");if(mobile)await p.locator(".phone-planner .phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await p.locator('.desktop-planner [data-bs-target="#configModal"]').click();await settings.waitFor();return settings;};
 const exportBackup=async(p)=>{const settings=await openSettings(p);await settings.locator("#config-data-tab").click();const download=p.waitForEvent("download");await settings.locator("#export-data-btn").click();const file=await (await download).path();await p.locator("#exportingModal").waitFor({state:"hidden"});await settle(p);return fs.readFileSync(file);};
 const snapshot=p=>p.evaluate(async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{return await new Promise((res,rej)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>res(r.result.flat().map(x=>x.text).filter(Boolean).sort());r.onerror=()=>rej(r.error)})}finally{db.close()}});
 try{
  const donorA=await profile();await add(donorA,"Backup A must never restore");const a=await exportBackup(donorA);assert.ok(Object.values(JSON.parse(a.toString()).todoLists).flat().some(x=>x.text==="Backup A must never restore"));
  const donorB=await profile();await add(donorB,"Backup B approved task");const b=await exportBackup(donorB);assert.ok(Object.values(JSON.parse(b.toString()).todoLists).flat().some(x=>x.text==="Backup B approved task"));
  const p=await profile();await add(p,"Original local task preserved on cancel");const original=await snapshot(p);assert.ok(original.includes("Original local task preserved on cancel"));
  const confirm=p.locator("#restoreBackupModal"),cancel=confirm.getByRole("button",{name:"Cancel",exact:true}),approve=confirm.locator(".modal-footer button").last();
  const openImport=async(buffer,label,mobile)=>{const settings=await openSettings(p,mobile);await settings.locator("#config-data-tab").click();await settings.locator("#file-selector").setInputFiles({name:label+".wtdb",mimeType:"application/json",buffer});await confirm.waitFor();await p.waitForFunction(el=>document.activeElement===el,await cancel.elementHandle());await p.waitForFunction(el=>Number(getComputedStyle(el.querySelector(".modal-content")).opacity)>.95,await confirm.elementHandle());await confirm.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));};
  await (async()=>{const s=await openSettings(p);await s.locator("#config-display-tab").click();const modern=s.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await s.locator('.choice-card[data-week-background="glassClear"]').click();await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});await settle(p);})();
  // Real Playwright touchscreen taps (not mouse clicks) on narrow layouts.
  // Confirm the first tap while entering, and settled data-clear/restore,
  // cannot leak through to the underlying planner or grant consent.
  await p.emulateMedia({reducedMotion:"no-preference"});
  console.log("TOUCH CAPABILITY",engine,await p.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,events:"ontouchstart" in window})));
  for(const [width,kind,early] of [[390,"restore",true],[390,"clear",true],[320,"restore",true],[320,"clear",true],[320,"restore",false],[390,"clear",false]]){
   await p.setViewportSize({width,height:720});
   const id=kind==="restore"?"restoreBackupModal":"clearDataModal";
   const dialog=p.locator("#"+id),button=dialog.getByRole("button",{name:"Cancel",exact:true});
   const settings=await openSettings(p,true);
   await settings.locator("#config-data-tab").tap();
   await settings.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(id=>{
     const el=document.getElementById(id);window.__tapAudit={shown:false,events:[]};
     el.addEventListener("shown.bs.modal",()=>window.__tapAudit.shown=true,{once:true});
     const record=e=>{if(e.isTrusted&&e.clientX===5&&e.clientY===5)window.__tapAudit.events.push({type:e.type,pointer:e.pointerType,shown:window.__tapAudit.shown,visible:el.classList.contains("show"),target:e.target?.id||e.target?.tagName});};
     for(const type of ["pointerdown","pointerup","click"])document.addEventListener(type,record,true);
     window.__tapAuditCleanup=()=>{for(const type of ["pointerdown","pointerup","click"])document.removeEventListener(type,record,true)};
   },id);
   if(kind==="restore")await settings.locator("#file-selector").setInputFiles({name:"BackupA.wtdb",mimeType:"application/json",buffer:a});
   else await settings.locator("#clear-data-btn").tap();
   if(early)await p.waitForFunction(id=>document.getElementById(id).classList.contains("show")&&!window.__tapAudit.shown,id,{timeout:4000,polling:"raf"});
   else await p.waitForFunction(()=>window.__tapAudit.shown);
   const hit=await p.evaluate(id=>document.elementFromPoint(5,5)?.id===id,id);assert.ok(hit,"tap should target the confirmation backdrop");
   await p.touchscreen.tap(5,5);
   const record=await p.evaluate(()=>{window.__tapAuditCleanup();return window.__tapAudit});
   const pointer=record.events.find(e=>e.type==="pointerdown"&&e.pointer==="touch"&&e.visible);
   assert.ok(pointer,"real trusted touch pointer required: "+JSON.stringify(record));
   assert.equal(pointer.shown,!early,"touch must use actual intended timing");
   const dismissed=await dialog.waitFor({state:"hidden",timeout:2000}).then(()=>true,()=>false);
   console.log("BACKUP TOUCH DISMISS",engine,width,kind,early,JSON.stringify({pointer,dismissed,events:record.events}));
   if(!dismissed){failures.push({width,kind,early,record});await button.tap();await dialog.waitFor({state:"hidden"});}
   await settle(p);assert.deepEqual(await snapshot(p),original);
   assert.equal(await p.locator(".modal.show,dialog[open]").count(),0);
   console.log("BACKUP TOUCH CANCEL SAFETY",engine,width,kind,early);
  }
  // Explicit approval in this disposable profile must import the new B file,
  // never a stale cancelled A file. Real user data is never involved.
  await p.setViewportSize({width:1920,height:840});await openImport(b,"BackupB",false);await approve.click();await task(p,"Backup B approved task").waitFor();const restored=await snapshot(p);assert.ok(restored.includes("Backup B approved task"));assert.ok(!restored.includes("Backup A must never restore"));assert.ok(!restored.includes("Original local task preserved on cancel"));
  assert.ok((await snapshot(donorA)).includes("Backup A must never restore"));assert.ok((await snapshot(donorB)).includes("Backup B approved task"));
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"first trusted touch must dismiss safely");console.log("BACKUP TOUCH PASS",engine);
 }finally{for(const c of contexts)await c.close();}
}
module.exports={reviewBackupConfirmation};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewBackupConfirmation(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
