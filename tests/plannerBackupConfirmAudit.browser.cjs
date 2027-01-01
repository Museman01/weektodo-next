const assert=require("node:assert/strict"),fs=require("node:fs");
async function reviewBackupConfirmation(browser,engine,options={}){
 const contexts=[],errors=[],failures=[],url=options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/";
 const profile=async()=>{const c=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true});contexts.push(c);const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(url);await p.locator(".desktop-planner").waitFor();const w=p.locator("#welcomeModal");if(!options.isolatedPreview||await w.isVisible()){await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}return p;};
 const settle=p=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
 const task=(p,title)=>p.locator(".desktop-planner .inline-todo-item").filter({hasText:title});
 const add=async(p,title)=>{const entry=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}).locator(".new-todo-input");await entry.fill(title);await entry.press("Enter");await task(p,title).waitFor();};
 const openSettings=async(p,mobile=false)=>{const settings=p.locator("#configModal");if(mobile)await p.locator(".phone-planner .phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await p.locator('.desktop-planner [data-bs-target="#configModal"]').click();await settings.waitFor();return settings;};
 const exportBackup=async(p)=>{const settings=await openSettings(p);await settings.locator("#config-data-tab").click();const download=p.waitForEvent("download");await settings.locator("#export-data-btn").click();const file=await (await download).path();await p.locator("#exportingModal").waitFor({state:"hidden"});await settle(p);return fs.readFileSync(file);};
 const snapshot=p=>p.evaluate(async dbName=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open(dbName,4);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{return await new Promise((res,rej)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>res(r.result.flat().map(x=>x.text).filter(Boolean).sort());r.onerror=()=>rej(r.error)})}finally{db.close()}},options.isolatedPreview?"weekToDo-demo-next-preview-20270101-glass":"weekToDo");
 try{
  const donorA=await profile();await add(donorA,"Backup A must never restore");const a=await exportBackup(donorA);assert.ok(Object.values(JSON.parse(a.toString()).todoLists).flat().some(x=>x.text==="Backup A must never restore"));
  const donorB=await profile();await add(donorB,"Backup B approved task");const b=await exportBackup(donorB);assert.ok(Object.values(JSON.parse(b.toString()).todoLists).flat().some(x=>x.text==="Backup B approved task"));
  const p=await profile();await add(p,"Original local task preserved on cancel");const original=await snapshot(p);assert.ok(original.includes("Original local task preserved on cancel"));
  const confirm=p.locator("#restoreBackupModal"),cancel=confirm.getByRole("button",{name:"Cancel",exact:true}),approve=confirm.locator(".modal-footer button").last();
  const openImport=async(buffer,label,mobile)=>{const settings=await openSettings(p,mobile);await settings.locator("#config-data-tab").click();await settings.locator("#file-selector").setInputFiles({name:label+".wtdb",mimeType:"application/json",buffer});await confirm.waitFor();await p.waitForFunction(el=>document.activeElement===el,await cancel.elementHandle());await p.waitForFunction(el=>Number(getComputedStyle(el.querySelector(".modal-content")).opacity)>.95,await confirm.elementHandle());await confirm.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));};
  await (async()=>{const s=await openSettings(p);await s.locator("#config-display-tab").click();const modern=s.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await s.locator('.choice-card[data-week-background="glassClear"]').click();await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});await settle(p);})();
  // Capture trusted user events during the real, unmodified entrance animation.
  // After any failed first dismissal, cleanly cancel and continue to check safety.
  await p.emulateMedia({reducedMotion:"no-preference"});
  for(const [kind,method] of [["restore","escape"],["restore","backdrop"],["clear","escape"],["clear","backdrop"]]){
   const id=kind==="restore"?"restoreBackupModal":"clearDataModal";
   const dialog=p.locator("#"+id),button=dialog.getByRole("button",{name:"Cancel",exact:true});
   let sampled=false;
   // CI scheduling can deliver a trusted click after the animation has
   // already ended. Verify that cancellation anyway, then re-open a fresh
   // confirmation to acquire the required actual entrance evidence.
   // Never retry a missed dismissal, failed data check, or wrong target.
   for(let attempt=1;attempt<=3;attempt++){
    const s=await openSettings(p);await s.locator("#config-data-tab").click();
    await s.waitFor();await s.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
    await p.evaluate(id=>{
      const el=document.getElementById(id);
      window.__backupArrival={shown:false,events:[]};
      el.addEventListener("shown.bs.modal",()=>window.__backupArrival.shown=true,{once:true});
      const record=e=>{if(e.isTrusted && (e.type==="keydown"?e.key==="Escape":e.clientX===5&&e.clientY===5))window.__backupArrival.events.push({type:e.type,shown:window.__backupArrival.shown,visible:el.classList.contains("show"),target:e.target?.id||e.target?.tagName,focus:document.activeElement?.id||document.activeElement?.tagName});};
      document.addEventListener("keydown",record,{capture:true,once:true});
      document.addEventListener("click",record,{capture:true});
      window.__backupArrivalCleanup=()=>{document.removeEventListener("keydown",record,true);document.removeEventListener("click",record,true)};
    },id);
    if(kind==="restore")await s.locator("#file-selector").setInputFiles({name:"BackupA.wtdb",mimeType:"application/json",buffer:a});
    else await s.locator("#clear-data-btn").click();
    await p.waitForFunction(id=>document.getElementById(id).classList.contains("show"),id,{timeout:4000,polling:"raf"});
    // Diagnostic-only control proves the late-sample branch is exercised
    // and doesn't count as entrance evidence.
    if(process.env.BACKUP_FORCE_LATE_SAMPLE==="1"&&attempt===1)await p.waitForFunction(()=>window.__backupArrival.shown);
    if(method==="escape")await p.keyboard.press("Escape");else await p.mouse.click(5,5);
    const record=await p.evaluate(()=>{window.__backupArrivalCleanup();return window.__backupArrival});
    const input=record.events.find(e=>e.visible&&(method==="escape"?e.type==="keydown":e.type==="click"&&e.target===id));
    assert.ok(input,"trusted input must reach the visible confirmation: "+JSON.stringify(record));
    const early=!input.shown;
    const dismissed=await dialog.waitFor({state:"hidden",timeout:2000}).then(()=>true,()=>false);
    console.log(early?"BACKUP ARRIVAL FIRST DISMISS":"BACKUP ARRIVAL LATE SAMPLE",engine,kind,method,JSON.stringify({attempt,early:early?input:null,input,dismissed}));
    if(!dismissed){failures.push({kind,method,record});await button.click();await dialog.waitFor({state:"hidden"});}
    await settle(p);assert.deepEqual(await snapshot(p),original);
    const focus=await p.evaluate(()=>({focus:document.activeElement?.id||document.activeElement?.tagName,settingsTrigger:document.activeElement?.getAttribute("data-bs-target")}));assert.equal(focus.settingsTrigger,"#configModal");console.log("BACKUP ARRIVAL CANCEL SAFETY",engine,kind,method,focus);
    if(!dismissed)break; // genuine failure: do not retry into a pass
    if(early){sampled=true;break;}
   }
   assert.ok(sampled,"no successful actual entrance sample after up to three attempts: "+kind+" "+method);
  }
  for(const [width,height,zoom,motion,method,mobile] of [[1920,840,100,"reduce","enter",false],[1920,420,200,"reduce","button",false],[800,720,200,"no-preference","escape",false],[390,720,200,"no-preference","backdrop",true]]){
   const label=width+"x"+height+"/"+zoom+"%/"+method;await p.setViewportSize({width:1920,height:840});await p.emulateMedia({reducedMotion:motion});const s=await openSettings(p);await s.locator("#config-display-tab").click();await s.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);await p.waitForFunction(v=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-v/100)<.01,zoom);await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});await settle(p);await p.setViewportSize({width,height});
   await openImport(a,"BackupA",mobile);
   const m=await confirm.evaluate(el=>{const r=n=>{const b=n.getBoundingClientRect();return {x:b.left,y:b.top,right:b.right,bottom:b.bottom}};const hit=n=>{const b=n.getBoundingClientRect();return n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};const c=el.querySelector(".modal-footer button:first-child"),a=el.querySelector(".modal-footer button:last-child");return {surface:r(el.querySelector(".modal-content")),cancel:r(c),approve:r(a),cancelHit:hit(c),approveHit:hit(a),focus:document.activeElement===c,zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight]};});
   const inside=r=>r.x>=-1&&r.y>=-1&&r.right<=m.viewport[0]+1&&r.bottom<=m.viewport[1]+1,fit=inside(m.surface)&&inside(m.cancel)&&inside(m.approve)&&m.cancelHit&&m.approveHit&&m.focus;
   console.log("BACKUP CONFIRM GEOMETRY",engine,label,JSON.stringify({fit,...m}));if(!fit)failures.push({label,m});
   if(method==="enter")await p.keyboard.press("Enter");if(method==="button"){if(m.cancelHit)await cancel.click();else await p.keyboard.press("Escape");}if(method==="escape")await p.keyboard.press("Escape");if(method==="backdrop")await p.mouse.click(5,5);
   await confirm.waitFor({state:"hidden"});await settle(p);assert.deepEqual(await snapshot(p),original);console.log("BACKUP CANCEL SAFETY",engine,label);
  }
  // The sibling destructive confirmation uses the same settings handoff.
  await p.setViewportSize({width:1920,height:420});await p.emulateMedia({reducedMotion:"reduce"});
  const data=await openSettings(p);await data.locator("#config-data-tab").click();await data.locator("#clear-data-btn").click();
  const clear=p.locator("#clearDataModal");await clear.waitFor();const clearCancel=clear.getByRole("button",{name:"Cancel",exact:true});await p.waitForFunction(el=>document.activeElement===el,await clearCancel.elementHandle());const cb=await clear.locator(".modal-content").boundingBox();assert.ok(cb && cb.y>=0&&cb.y+cb.height<=421);await p.keyboard.press("Escape");await clear.waitFor({state:"hidden"});await settle(p);assert.deepEqual(await snapshot(p),original);console.log("CLEAR DATA CANCEL SAFETY",engine);
  // Explicit approval in this disposable profile must import the new B file,
  // never a stale cancelled A file. Real user data is never involved.
  await p.setViewportSize({width:1920,height:840});await openImport(b,"BackupB",false);await approve.click();await task(p,"Backup B approved task").waitFor();const restored=await snapshot(p);assert.ok(restored.includes("Backup B approved task"));assert.ok(!restored.includes("Backup A must never restore"));assert.ok(!restored.includes("Original local task preserved on cancel"));
  assert.ok((await snapshot(donorA)).includes("Backup A must never restore"));assert.ok((await snapshot(donorB)).includes("Backup B approved task"));
  if(options.isolatedPreview){for(const page of [p,donorA,donorB]){const isolation=await page.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));assert.ok(!isolation.dbs.includes("weekToDo"));}}
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"backup import confirmation must fit and cancel safely");console.log("BACKUP CONFIRM PASS",engine);
 }finally{for(const c of contexts)await c.close();}
}
module.exports={reviewBackupConfirmation};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewBackupConfirmation(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
