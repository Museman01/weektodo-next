const assert=require("node:assert/strict"),fs=require("node:fs");
async function reviewBackupConfirmation(browser,engine){
 const contexts=[],errors=[],failures=[],url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/";
 const profile=async()=>{const c=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true});contexts.push(c);const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(url);const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});return p;};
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
  // A drag that starts on the warning must not act as a backdrop click,
  // either during visible entrance or after focus/transition settles.
  await p.emulateMedia({reducedMotion:"no-preference"});
  for(const [kind,phase] of [["restore","arrival"],["clear","arrival"],["restore","settled"],["clear","settled"]]){
   const id=kind==="restore"?"restoreBackupModal":"clearDataModal";
   const dialog=p.locator("#"+id),button=dialog.getByRole("button",{name:"Cancel",exact:true});
   const s=await openSettings(p);await s.locator("#config-data-tab").click();
   await s.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(id=>{
     const el=document.getElementById(id);
     const state=window.__dragCheck={shown:false,events:[],hidden:false};
     el.addEventListener("shown.bs.modal",()=>state.shown=true,{once:true});
     el.addEventListener("hidden.bs.modal",()=>state.hidden=true,{once:true});
     const record=e=>{if(e.isTrusted)state.events.push({type:e.type,shown:state.shown,visible:el.classList.contains("show"),body:el.classList.contains("show")&&el.contains(e.target)&&!!e.target.closest?.(".modal-body"),root:e.target===el,x:e.clientX,y:e.clientY});};
     for(const type of ["mousedown","mouseup","click"])document.addEventListener(type,record,true);
     window.__dragCleanup=()=>{for(const type of ["mousedown","mouseup","click"])document.removeEventListener(type,record,true)};
   },id);
   if(kind==="restore")await s.locator("#file-selector").setInputFiles({name:"BackupA.wtdb",mimeType:"application/json",buffer:a});
   else await s.locator("#clear-data-btn").click();
   if(phase==="arrival")await p.waitForFunction(id=>document.getElementById(id).classList.contains("show")&&!window.__dragCheck.shown,id,{timeout:4000,polling:"raf"});
   else await p.waitForFunction(()=>window.__dragCheck.shown);
   const point=await dialog.locator(".modal-body").evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.left+b.width*.8,y:b.top+b.height*.5};});
   await p.mouse.move(point.x,point.y);await p.mouse.down();await p.mouse.move(5,5);await p.mouse.up();
   await p.waitForFunction(()=>window.__dragCheck.shown);
   await p.waitForTimeout(500);
   const state=await p.evaluate(()=>{window.__dragCleanup();return window.__dragCheck;});
   const down=state.events.find(e=>e.type==="mousedown"&&e.body);
   const up=state.events.find(e=>e.type==="mouseup"&&e.root);
   const stayed=await dialog.isVisible()&&!state.hidden;
   console.log("BACKUP DRAG SAFETY",engine,kind,phase,JSON.stringify({down,up,stayed,events:state.events}));
   assert.ok(down&&up,"trusted drag must begin on warning and end on backdrop");
   assert.equal(down.shown,phase==="settled","drag must start in requested phase");
   if(!stayed)failures.push({kind,phase,state});
   if(await dialog.isVisible())await button.click();
   await dialog.waitFor({state:"hidden"});await settle(p);assert.deepEqual(await snapshot(p),original);
  }
  // Explicit approval in this disposable profile must import the new B file,
  // never a stale cancelled A file. Real user data is never involved.
  await p.setViewportSize({width:1920,height:840});await openImport(b,"BackupB",false);await approve.click();await task(p,"Backup B approved task").waitFor();const restored=await snapshot(p);assert.ok(restored.includes("Backup B approved task"));assert.ok(!restored.includes("Backup A must never restore"));assert.ok(!restored.includes("Original local task preserved on cancel"));
  assert.ok((await snapshot(donorA)).includes("Backup A must never restore"));assert.ok((await snapshot(donorB)).includes("Backup B approved task"));
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"backup import confirmation must fit and cancel safely");console.log("BACKUP DRAG PASS",engine);
 }finally{for(const c of contexts)await c.close();}
}
module.exports={reviewBackupConfirmation};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewBackupConfirmation(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
