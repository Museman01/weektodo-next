const assert=require("node:assert/strict");
async function reviewManagerZoom(browser,engine,options={}){
 const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
 const failures=[],errors=[];
 try{
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const planner=p.locator(".desktop-planner");await planner.waitFor();
  const w=p.locator("#welcomeModal");if(!options.isolatedPreview||await w.isVisible()){await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
  const rail=planner.locator(".side-bar"),settings=p.locator("#configModal"),day=planner.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input"),detail=p.locator("#toDoModal"),reorder=p.locator("#ReorderCustomListsModal"),manager=p.locator("#RecurrentEventsModal"),confirm=p.locator("#removeReModal"),clear=p.locator("#clearListModal"),title="Manager zoom recurring target";
  const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  const stable=async modal=>{await modal.waitFor();await modal.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
  const inspect=async(modal,label)=>{
   await stable(modal);
   const g=await modal.evaluate(el=>{function r(n){if(!n)return null;const x=n.getBoundingClientRect();return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,client:n.clientHeight,scroll:n.scrollHeight,overflow:getComputedStyle(n).overflowY};}return {zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight],surface:r(el.querySelector(".modal-content")),header:r(el.querySelector(".modal-header")),body:r(el.querySelector(".modal-body")),footer:r(el.querySelector(".modal-footer")),outer:r(el)}});
   const fit=g.surface.left>=-1&&g.surface.right<=g.viewport[0]+1&&g.surface.top>=-1&&g.surface.bottom<=g.viewport[1]+1;console.log("MANAGER ZOOM GEOMETRY",engine,label,JSON.stringify({fit,...g}));if(!fit)failures.push({label,g});
  };
  const hit=async(loc,label)=>{
   await loc.scrollIntoViewIfNeeded();const m=await loc.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,top:r.top,bottom:r.bottom,left:r.left,right:r.right,hit:el.contains(document.elementFromPoint(x,y)),vw:innerWidth,vh:innerHeight}});
   console.log("MANAGER ZOOM HIT",engine,label,JSON.stringify(m));const fit=m.hit&&m.left>=-1&&m.right<=m.vw+1&&m.top>=-1&&m.bottom<=m.vh+1;if(!fit)failures.push({label,m});return fit;
  };
  const click=async(loc,label)=>{if(await hit(loc,label))await loc.click();else await loc.press("Enter");};
  await settle();await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();await p.locator('#app-container[data-week-background="glassClear"]').waitFor();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();
  for(let i=1;i<=8;i++){const name="Manager zoom list "+i;await rail.locator(".rail-new-list").click();const editor=planner.locator(".custom-todo-input:visible");await editor.fill(name);await editor.press("Enter");await editor.waitFor({state:"hidden"});await planner.getByText(name,{exact:true}).waitFor();}
  await entry.fill(title);await entry.press("Enter");await day.getByText(title,{exact:true}).waitFor();await day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details").focus();await p.keyboard.press("Enter");await detail.waitFor();await detail.locator("#reDropDown").click();const panel=detail.locator(".repeating-event-dropdown.show");await panel.waitFor();await panel.locator("#task-repeat-frequency").click();await panel.getByRole("option",{name:"Daily",exact:true}).click();await panel.getByRole("button",{name:"Done",exact:true}).click();await panel.waitFor({state:"hidden"});await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});await settle();
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")||localStorage.getItem("weektodo-demo:next-preview-20270101-glass:customTodoListIds")).map(l=>[l.listId,l.listName]));
  const initial=await saved();assert.deepEqual(initial.slice(-8).map(l=>l[1]),Array.from({length:8},(_,i)=>"Manager zoom list "+(i+1)));
  for(const [zoom,height,motion] of [[100,840,"reduce"],[160,540,"reduce"],[200,700,"reduce"],[200,540,"reduce"],[200,420,"reduce"],[200,540,"no-preference"],[200,420,"no-preference"]]){
   const label=zoom+"% "+height+" "+motion;await p.emulateMedia({reducedMotion:motion});await p.setViewportSize({width:1920,height:840});await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
   await p.waitForFunction(v=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-v/100)<.01,zoom);await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();await p.setViewportSize({width:1920,height});
   await rail.locator('[data-bs-target="#ReorderCustomListsModal"]').click();await inspect(reorder,label+" reorder");
   const row=reorder.locator(".custom-list").filter({hasText:"Manager zoom list 8"});await click(row.locator('[data-direction="-1"]'),label+" reorder move up");await p.waitForFunction(()=>[...document.querySelectorAll("#ReorderCustomListsModal .list-order-name")].slice(-2).map(n=>n.textContent.trim()).join("|")==="Manager zoom list 8|Manager zoom list 7");
   await click(row.locator('[data-direction="1"]'),label+" reorder move down");await p.waitForFunction(()=>[...document.querySelectorAll("#ReorderCustomListsModal .list-order-name")].slice(-2).map(n=>n.textContent.trim()).join("|")==="Manager zoom list 7|Manager zoom list 8");
   await click(reorder.locator(".modal-header .list-order-control"),label+" reorder close");await reorder.waitFor({state:"hidden"});await settle();assert.deepEqual(await saved(),initial);
   await rail.locator('[data-bs-target="#RecurrentEventsModal"]').click();await inspect(manager,label+" recurrence");
   await click(manager.locator("#recurring-filter"),label+" filter");const all=manager.getByRole("option",{name:"Daily",exact:true});await all.waitFor();await click(all,label+" filter daily");
   const target=manager.locator("tbody tr").filter({hasText:title});await target.waitFor();await click(target.locator(".recurring-remove"),label+" remove request");await inspect(confirm,label+" recurring confirmation");const cancel=confirm.getByRole("button",{name:"Cancel",exact:true});await p.waitForFunction(el=>document.activeElement===el,await cancel.elementHandle());await click(cancel,label+" recurring cancel");await confirm.waitFor({state:"hidden"});await inspect(manager,label+" recurrence return");await target.waitFor();await click(manager.locator(".recurring-close"),label+" recurrence close");await manager.waitFor({state:"hidden"});await settle();
   await day.locator(".list-menu-button").click();await day.locator('[data-bs-target="#clearListModal"]').click();await inspect(clear,label+" list clear confirmation");const cc=clear.getByRole("button",{name:"Cancel",exact:true});await p.waitForFunction(el=>document.activeElement===el,await cc.elementHandle());await click(cc,label+" clear cancel");await clear.waitFor({state:"hidden"});await settle();await day.getByText(title,{exact:true}).waitFor();assert.deepEqual(await saved(),initial);
  }
  // A desktop zoomed manager may remain open as the viewport switches to
  // the phone layout. The same visible modal and its Bootstrap state must
  // survive, with the recurring task and close affordance preserved.
  await p.setViewportSize({width:1920,height:840});
  await rail.locator('[data-bs-target="#RecurrentEventsModal"]').click();await stable(manager);
  const before=await manager.evaluate(el=>({className:el.className,opacity:Number(getComputedStyle(el).opacity),zoom:el.currentCSSZoom}));
  await p.setViewportSize({width:390,height:800});await p.locator(".phone-planner").waitFor();await p.waitForFunction(()=>Math.abs(document.querySelector("#RecurrentEventsModal").currentCSSZoom-1)<.01);
  await stable(manager);
  const after=await manager.evaluate(el=>({className:el.className,opacity:Number(getComputedStyle(el).opacity),zoom:el.currentCSSZoom,hit:el.querySelector(".recurring-close").contains(document.elementFromPoint(...(()=>{let r=el.querySelector(".recurring-close").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()))}));
  console.log("MANAGER RESPONSIVE PAINT",engine,JSON.stringify({before,after}));
  if(!before.className.split(" ").includes("show")||before.opacity<.95||!after.className.split(" ").includes("show")||after.opacity<.95||!after.hit)failures.push({kind:"responsive paint",before,after});
  await manager.getByText(title,{exact:true}).waitFor();await click(manager.locator(".recurring-close"),"responsive close");await manager.waitFor({state:"hidden"});await settle();
  await p.setViewportSize({width:1920,height:840});await planner.waitFor();await rail.locator('[data-bs-target="#RecurrentEventsModal"]').click();await stable(manager);
  const reopened=await manager.evaluate(el=>({shown:el.classList.contains("show"),opacity:Number(getComputedStyle(el).opacity),zoom:el.currentCSSZoom}));
  console.log("MANAGER RESPONSIVE REOPEN",engine,JSON.stringify(reopened));if(!reopened.shown||reopened.opacity<.95||Math.abs(reopened.zoom-2)>.01)failures.push({kind:"responsive reopen",reopened});
  await manager.getByText(title,{exact:true}).waitFor();await click(manager.locator(".recurring-close"),"responsive desktop close");await manager.waitFor({state:"hidden"});await settle();assert.deepEqual(await saved(),initial);
  if(options.isolatedPreview){
   const isolation=await p.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
   assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);
   assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
   assert.ok(!isolation.dbs.includes("weekToDo"));
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"manager and confirmation controls must stay inside the physical viewport and remain usable");console.log("MANAGER ZOOM PASS",engine);
 }finally{await ctx.close()}
}
module.exports={reviewManagerZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewManagerZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
