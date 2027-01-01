const assert=require("node:assert/strict");
async function reviewGlassContrast(browser,engine){
 const failures=[],errors=[];
 for(const width of [1440,390]){
  const mobile=width===390,ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",hasTouch:mobile,...(engine==="chromium"?{isMobile:mobile}:{})});
  try{
   const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
   await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
   const planner=p.locator(mobile?".phone-planner":".desktop-planner"),s=p.locator("#configModal"),quick=p.locator(".quick-add"),search=p.locator(".global-search"),details=p.locator("#toDoModal");
   const add=planner.locator(mobile?".phone-add":".desktop-quick-add");
   const open=async()=>{if(mobile)await planner.locator(".phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await planner.locator('.side-bar [data-bs-target="#configModal"]').click();await s.waitFor();await s.locator("#config-display-tab").click();};
   const close=async()=>{await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});await p.waitForFunction(()=>!document.querySelector(".modal-backdrop"));};
   const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const style=async l=>{await l.waitFor();return l.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect(),c=document.createElement("canvas");c.width=c.height=1;const x=c.getContext("2d");x.fillStyle=s.backgroundColor;x.fillRect(0,0,1,1);const t=x.getImageData(0,0,1,1).data;return {alpha:t[3],color:s.backgroundColor,image:s.backgroundImage,blur:s.backdropFilter,shadow:s.boxShadow,contrast:matchMedia("(prefers-contrast: more)").matches,visible:r.width>0&&r.height>0};});};
   let dark=false;
   const check=async(label,loc)=>{
    await p.emulateMedia({contrast:"more"});await settle();const high=await style(loc);
    await p.emulateMedia({contrast:"no-preference"});await settle();await loc.evaluate(el=>Promise.all(el.getAnimations({subtree:false}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));await settle();const normal=await style(loc);
    const pass=high.contrast&&high.alpha===255&&high.blur==="none"&&high.image==="none"&&high.visible&&!normal.contrast&&normal.alpha<255&&normal.image.includes("gradient")&&normal.blur.includes("blur");
    const record={engine,width,dark,label,pass,high,normal};console.log("GLASS CONTRAST SURFACE",JSON.stringify(record));if(!pass)failures.push(record);
   };
   await open();const modern=s.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   await s.locator('.choice-card[data-week-background="glassClear"]').click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassClear");await close();
   if(mobile){await planner.locator(".phone-dock-destinations button").nth(0).click();await add.click();await quick.locator("#quick-add-title").fill("Contrast probe task");await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});}else{const day=planner.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")});const entry=day.locator(".new-todo-input");await entry.fill("Contrast probe task");await entry.press("Enter");}await planner.getByText("Contrast probe task",{exact:true}).waitFor();
   for(dark of [false,true]){
    await open();const toggle=s.locator("#setting-darkTheme");if(await toggle.isChecked()!==dark)await toggle.click();await p.waitForFunction(d=>document.querySelector("#app-container").classList.contains("dark-theme")===d,dark);
    await check("settings",s.locator(".week-settings-surface"));
    const font=s.locator("#ui-font");await font.scrollIntoViewIfNeeded();await font.click();await check("settings font menu",s.locator("#ui-font-options"));await p.keyboard.press("Escape");await s.locator("#ui-font-options").waitFor({state:"hidden"});await close();
    await add.click();await check("quick add",quick);
    await quick.locator("#quick-add-destination").click();await check("quick add destination",quick.locator("#quick-add-destination-options"));await p.keyboard.press("Escape");await quick.locator("#quick-add-destination-options").waitFor({state:"hidden"});await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
    if(mobile)await planner.locator(".phone-toolbar button",{has:p.locator(".bi-search")}).click();else await planner.locator(".rail-search").click();
    await check("search",search);await search.locator("input").fill("Contrast probe task");await search.getByRole("option").waitFor();await search.locator("input").press("Enter");await search.waitFor({state:"hidden"});
    if(!mobile){const origin=planner.locator(".inline-todo-item").filter({hasText:"Contrast probe task"}).locator(".inline-task-details");await p.waitForFunction(el=>document.activeElement===el,await origin.elementHandle());await p.keyboard.press("Enter");}
    await details.waitFor();await check("task details",details.locator(".modal-content"));
    if(mobile){const schedule=details.locator(".task-schedule-summary .task-section-trigger");if(await schedule.isVisible())await schedule.click();}
    const date=details.locator(".todo-list-selector .planner-date-trigger");
    await date.click();await check("task calendar",details.locator("#task-date-popup"));await p.keyboard.press("Escape");await details.locator("#task-date-popup").waitFor({state:"hidden"});
    await details.locator("#btnTaskOptionMenu").click();await check("task actions",details.locator("#task-actions-menu"));await p.keyboard.press("Escape");await details.locator("#task-actions-menu").waitFor({state:"hidden"});
    await details.locator(".task-details-close").click();await details.waitFor({state:"hidden"});await p.waitForFunction(()=>!document.querySelector(".modal-backdrop"));assert.ok(await planner.getByText("Contrast probe task",{exact:true}).isVisible());
   }
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"glass contrast mode must be opaque and normal glass restored");console.log("GLASS CONTRAST PASS",engine);
}
if(require.main===module){const{chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewGlassContrast(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})}
