const assert=require("node:assert/strict");
async function reviewShortWindowZoom(browser,engine,options={}){
 const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
 const failures=[],errors=[];
 try{
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  await p.locator(".desktop-planner").waitFor();
  const w=p.locator("#welcomeModal");
  if(!options.isolatedPreview||await w.isVisible()){
   await w.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
   await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
  }
  const planner=p.locator(".desktop-planner"),day=planner.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input"),header=day.locator(".weekly-to-do-header"),listButton=header.locator(".list-menu-button"),menu=header.locator(".dropdown-menu");
  const settings=p.locator("#configModal"),rail=planner.locator(".side-bar"),details=p.locator("#toDoModal");
  const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  await settle();
  const title="Short window audit";
  for(const task of [title,"Short window second task","Short window third task"]){await entry.fill(task);await entry.press("Enter");await day.getByText(task,{exact:true}).waitFor();}
  const hit=async(loc,label)=>{
    await loc.scrollIntoViewIfNeeded();
    const m=await loc.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,top:r.top,bottom:r.bottom,left:r.left,right:r.right,hit:el.contains(document.elementFromPoint(x,y)),vw:innerWidth,vh:innerHeight}});
    console.log("SHORT WINDOW HIT",engine,label,JSON.stringify(m));if(!m.hit||m.left< -1||m.right>m.vw+1||m.top< -1||m.bottom>m.vh+1)failures.push({label,m});return m.hit;
  };
  for(const [zoom,height,motion] of [[100,540,"reduce"],[160,540,"reduce"],[200,700,"reduce"],[200,540,"reduce"],[200,420,"reduce"],[200,700,"no-preference"],[200,540,"no-preference"],[200,420,"no-preference"]]){
   const label=zoom+"% "+height+" "+motion;
   await p.emulateMedia({reducedMotion:motion});
   await p.setViewportSize({width:1920,height:840});
   await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
   const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();await p.locator('#app-container[data-week-background="glassClear"]').waitFor();
   await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
   await p.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();await p.setViewportSize({width:1920,height});
   await listButton.click();await menu.locator(":scope.show").waitFor();
   if(motion==="no-preference")await menu.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const mg=await menu.evaluate(el=>{const b=el.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,vw:innerWidth,vh:innerHeight,zoom:el.currentCSSZoom,client:el.clientHeight,scroll:el.scrollHeight,style:getComputedStyle(el).overflowY}});
   const fit=mg.left>=-1&&mg.right<=mg.vw+1&&mg.top>=-1&&mg.bottom<=mg.vh+1;
   console.log("SHORT WINDOW LIST MENU",engine,label,JSON.stringify({fit,...mg}));if(!fit)failures.push({label,kind:"list menu",mg});
   await hit(menu.getByRole("button",{name:"Copy Tasks",exact:true}),label+" list copy");
   await listButton.click();await menu.waitFor({state:"hidden"});
   const dots=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");await dots.focus();await p.keyboard.press("Enter");await details.waitFor();
   if(motion==="no-preference")await details.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const g=await details.evaluate(el=>{
    function r(n){const q=n.getBoundingClientRect(),s=getComputedStyle(n);return {left:q.left,right:q.right,top:q.top,bottom:q.bottom,width:q.width,height:q.height,client:n.clientHeight,scroll:n.scrollHeight,position:s.position,maxHeight:s.maxHeight,minHeight:s.minHeight,overflow:s.overflowY};}
    return {viewport:[innerWidth,innerHeight],zoom:el.currentCSSZoom,panel:el.classList.contains("task-details-panel"),outer:r(el),dialog:r(el.querySelector(".modal-dialog")),content:r(el.querySelector(".modal-content")),header:r(el.querySelector(".modal-header")),body:r(el.querySelector(".modal-body")),trigger:r(el.querySelector("#btnTaskOptionMenu")),close:r(el.querySelector(".task-details-close"))};
   });
   const headFit=g.header.top>=-1&&g.header.bottom<=height+1&&g.header.left>=-1&&g.header.right<=1921;
   console.log("SHORT WINDOW TASK HEADER",engine,label,JSON.stringify({headFit,...g}));if(!headFit)failures.push({label,kind:"header",g});
   const trigger=details.locator("#btnTaskOptionMenu");
   if(await hit(trigger,label+" task actions")){await trigger.click();const taskMenu=details.locator("#task-actions-menu");await taskMenu.waitFor();await hit(taskMenu.getByRole("menuitem",{name:"Copy",exact:true}),label+" task copy");await trigger.click();await taskMenu.waitFor({state:"hidden"});}
   const close=details.locator(".task-details-close");
   if(await hit(close,label+" task close"))await close.click();
   else {await p.setViewportSize({width:1920,height:840});await close.click();}
   await details.waitFor({state:"hidden"});await settle();assert.equal(await day.getByText(title,{exact:true}).count(),1);
  }
  if(options.isolatedPreview){
    const isolation=await p.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
    assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);
    assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
    assert.ok(!isolation.dbs.includes("weekToDo"));
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"short desktop task editor and list menu must keep actual controls in viewport");console.log("SHORT WINDOW ZOOM PASS",engine);
 }finally{await ctx.close()}
}
module.exports={reviewShortWindowZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewShortWindowZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
