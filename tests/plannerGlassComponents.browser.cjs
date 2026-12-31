const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
async function style(locator){
 await locator.waitFor({state:"visible"});
 return locator.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {image:s.backgroundImage,shadow:s.boxShadow,blur:s.backdropFilter,color:s.backgroundColor,alpha:(()=>{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=s.backgroundColor;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]})(),left:r.left,right:r.right,height:r.height,width:innerWidth}});
}
async function glass(locator,layer=false){
 const s=await style(locator);
 assert.ok(s.image.includes("gradient"),JSON.stringify(s));
 assert.ok(s.shadow.includes("inset"),JSON.stringify(s));
 assert.ok(s.left>=-1&&s.right<=s.width+1,JSON.stringify(s));
 if(layer){assert.ok(s.blur.includes("blur"),JSON.stringify(s));assert.ok(s.alpha>=90&&s.alpha<=225,JSON.stringify(s));}
 else assert.equal(s.blur,"none",JSON.stringify(s));
 return s;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const width of [320,1440]){
   const mobile=width===320;
   const ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",isMobile:mobile,hasTouch:mobile,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   await welcome.locator("#wizard-language").click();
   await welcome.locator("#wizard-language-options").getByRole("option",{name:"English",exact:true}).click();
   await welcome.locator("#wizard-language-options").waitFor({state:"hidden"});
   assert.equal(await welcome.locator("#wizard-language").getAttribute("data-selected-value"),"en");
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=page.locator(mobile?".phone-planner":".desktop-planner"),settings=page.locator("#configModal");
   const add=planner.locator(mobile?".phone-add":".desktop-quick-add"),search=page.locator(".global-search"),quick=page.locator(".quick-add");
   async function openSettings(){
    if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
    else await planner.locator('.side-bar [data-bs-target="#configModal"]').click();
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".background-picker .theme-categories button").first();
    if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   }
   async function theme(value){
    await settings.locator('.choice-card[data-week-background="'+value+'"]').click();
    await page.waitForFunction(v=>document.querySelector("#app-container")?.dataset.weekBackground===v,value);
   }
   await openSettings();await theme("glassPrism");
   await glass(settings.locator(".week-settings-surface"),true);
   const scrim=await page.locator(".modal-backdrop.show").evaluate(el=>{const s=getComputedStyle(el,"::before");return s.backgroundColor});
   assert.match(scrim,/0\.08\)/,scrim);
   await glass(settings.locator(".settings-close"));await glass(settings.locator("#setting-darkTheme + .settings-switch-track"));
   // The brightest legacy finish is now capped to a subtle highlight.
   const shine=await page.locator("#app-container").evaluate(el=>getComputedStyle(el).getPropertyValue("--glass-reflection"));
   assert.ok(Number(shine.match(/, ([.0-9]+)\)/)[1])<=.19,shine);
   await settings.locator("#setting-darkTheme").check();await page.locator("#app-container.dark-theme").waitFor();
   // Match the owner's dark Smoked Quartz quick-add visual reference.
   await theme("glassSmoke");const reference=await glass(settings.locator(".week-settings-surface"),true);
   const signature=s=>[s.color,s.image,s.blur];
   const sameMaterial=async locator=>assert.deepEqual(signature(await glass(locator,true)),signature(reference));
   const compactMaterial=async locator=>{const pop=await glass(locator,true);assert.equal(pop.image,reference.image);assert.ok(pop.alpha>=205&&pop.alpha<=225,JSON.stringify(pop));assert.ok(parseFloat(pop.blur.match(/blur\(([^p]+)/)[1])>=10,JSON.stringify(pop));};
   await glass(settings.locator(".settings-close"));await glass(settings.locator("#setting-darkTheme + .settings-switch-track"));
   // A dropdown on a long settings page must track its live scrolling
   // container and never remain active after the trigger scrolls away.
   const settingsScroll=settings.locator(".settings-content"),font=settings.locator("#ui-font"),fontMenu=settings.locator("#ui-font-options");
   await font.scrollIntoViewIfNeeded();await font.click();await fontMenu.waitFor({state:"visible"});await compactMaterial(fontMenu);
   await page.waitForFunction(el=>{
     const r=el.getBoundingClientRect(),clip=el.closest(".settings-content").getBoundingClientRect();
     return r.top>=Math.max(0,clip.top)-1&&r.bottom<=Math.min(innerHeight,clip.bottom)+1;
   },await fontMenu.elementHandle());
   await settingsScroll.evaluate(el=>{el.scrollTop=0});
   await fontMenu.waitFor({state:"hidden"});
   assert.equal(await font.getAttribute("aria-expanded"),"false");
   await font.scrollIntoViewIfNeeded();await font.click();await fontMenu.waitFor({state:"visible"});
   await page.keyboard.press("Escape");await fontMenu.waitFor({state:"hidden"});
   await page.waitForFunction(el=>document.activeElement===el,await font.elementHandle());
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   await glass(add);
   const syncBadge=planner.locator(mobile?"#phone-sync-status-host .sync-indicator":".desktop-corner-actions .sync-indicator");
   const syncSurface=await glass(syncBadge);
   assert.ok(syncSurface.alpha>0&&syncSurface.alpha<255,"sync control must retain translucent glass paint");
   assert.ok(await syncBadge.getAttribute("aria-label"));
   console.log("Glass sync badge uses the shared translucent control surface",width,syncSurface.alpha);
   await add.click();await sameMaterial(quick);
   const capturePosition=await quick.evaluate(el=>{
    const r=el.getBoundingClientRect();return {bottom:innerHeight-r.bottom,center:Math.abs((r.top+r.bottom)/2-innerHeight/2)};
   });
   if(mobile)assert.ok(capturePosition.bottom>=6&&capturePosition.bottom<=10,JSON.stringify(capturePosition));
   else assert.ok(capturePosition.center<=2,JSON.stringify(capturePosition));
   const destination=quick.locator("#quick-add-destination"),destMenu=quick.locator("#quick-add-destination-options");
   assert.equal(await destination.locator(".planner-select-leading").count(),mobile?1:0);
   assert.equal(await quick.evaluate(el=>el.classList.contains("quick-add-mobile")),mobile);
   assert.equal(await quick.locator("#quick-add-title").evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),mobile?18:16);
   const oldDestination=await destination.getAttribute("data-selected-value");
   await destination.click();await compactMaterial(destMenu);
   await page.keyboard.press("Escape");await destMenu.waitFor({state:"hidden"});
   assert.equal(await destination.getAttribute("data-selected-value"),oldDestination);
   assert.ok(await quick.isVisible());
   await destination.click();await destMenu.getByRole("option",{name:"Inbox",exact:true}).click();await destMenu.waitFor({state:"hidden"});
   assert.equal(await destination.getAttribute("data-selected-value"),"list:weektodo-inbox");
   await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
   if(mobile){
    const tabs=planner.locator(".phone-dock-destinations button");
    await tabs.nth(0).click();
    await glass(planner.locator(".phone-task-empty"));
    await add.click();await sameMaterial(quick);await glass(quick.locator(".quick-add-submit"));await glass(quick.locator(".quick-add-continue"));
    await glass(quick.locator(".quick-add-chip").first());
    await quick.locator("#quick-add-title").fill("Glassy task");
    await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
    const row=planner.locator(".phone-task").filter({hasText:"Glassy task"});
    await glass(row);
    await planner.locator(".batch-start").tap();
    const batchSurface=planner.locator(".batch-controls-active");
    await batchSurface.waitFor({state:"visible"});
    await page.waitForFunction(({color,blur})=>{
      const surface=document.querySelector(".batch-controls-active"),s=getComputedStyle(surface);
      return s.backgroundColor===color&&s.backdropFilter===blur;
    },{color:reference.color,blur:reference.blur});
    await sameMaterial(batchSurface);
    await glass(batchSurface.locator("button[type=submit]"));
    await batchSurface.getByRole("button",{name:"Cancel",exact:true}).tap();
    await batchSurface.waitFor({state:"hidden"});
    await planner.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
   }else{
    const rail=planner.locator(".side-bar");await glass(rail.locator(".rail-search"));
    await rail.locator(".rail-new-list").click();
    const listEditor=planner.locator(".custom-todo-input:visible");
    await listEditor.fill("Sample custom projects");await listEditor.press("Enter");await listEditor.waitFor({state:"hidden"});
    await add.click();await sameMaterial(quick);await glass(quick.locator(".quick-add-submit"));await glass(quick.locator(".quick-add-continue"));
    await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
    const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    const entry=today.locator(".new-todo-input");await entry.fill("Glassy task");await entry.press("Enter");
    await glass(today.locator(".task-pill").filter({hasText:"Glassy task"}).first());
    await rail.locator(".rail-search").click();
   }
   await sameMaterial(search);await glass(search.locator(".search-close"));
   if(mobile){
    const scope=search.locator(".search-scope");
    await glass(scope);await scope.tap();
    assert.equal(await scope.getAttribute("aria-pressed"),"true");await glass(scope);
    await scope.tap();assert.equal(await scope.getAttribute("aria-pressed"),"false");
   }
   await search.locator("input").fill("Glassy task");await search.getByRole("option").waitFor();
   await glass(search.locator(".search-filters button").first());await glass(search.getByRole("option"));
   await search.locator("input").press("Enter");await search.waitFor({state:"hidden"});
   if(!mobile){
    const origin=page.locator(".inline-todo-item").filter({hasText:"Glassy task"}).locator(".inline-task-details");
    await origin.waitFor({state:"visible"});
    await page.waitForFunction(el=>document.activeElement===el,await origin.elementHandle());
    await page.keyboard.press("Enter");
   }
   const details=page.locator("#toDoModal");await details.waitFor({state:"visible"});
   await sameMaterial(details.locator(".modal-content"));await glass(details.locator("#btnTaskOptionMenu"));
   if(mobile){
    await details.locator(".task-schedule-summary .task-section-trigger").click();await glass(details.locator(".task-quick-date").last());
    const tools=details.locator("#btnTaskOptionMenu"),panel=details.locator(".task-extra-panel");
    const openTool=async name=>{await tools.tap();await details.getByRole("menuitem",{name,exact:true}).tap();await panel.waitFor({state:"visible"});};
    await openTool("Color");
    let material=await glass(panel);assert.ok(material.alpha>=110&&material.alpha<=165,JSON.stringify(material));
    const swatch=await glass(panel.locator(".colors-menu-icons[aria-pressed=true]"));
    assert.ok(swatch.alpha<255&&swatch.height>=44,JSON.stringify(swatch));
    await panel.locator(".task-extra-heading button").tap();await panel.waitFor({state:"hidden"});
    await openTool("Recurring tasks");
    material=await glass(panel);assert.ok(material.alpha>=110&&material.alpha<=165,JSON.stringify(material));
    await panel.locator("#task-repeat-frequency").tap();
    await panel.getByRole("option",{name:"Daily",exact:true}).tap();
    const interval=await glass(panel.locator("#repeat-interval")),apply=await glass(panel.getByRole("button",{name:"Done",exact:true}));
    assert.ok(interval.alpha<255&&interval.height>=44&&apply.alpha<255&&apply.height>=44,JSON.stringify({interval,apply}));
    const numeric=await panel.locator("#repeat-interval").evaluate(el=>({radius:parseFloat(getComputedStyle(el).borderRadius),align:getComputedStyle(el).textAlign}));
    assert.ok(numeric.radius>=10&&numeric.align==="center",JSON.stringify(numeric));
    await panel.locator(".task-extra-heading button").tap();await panel.waitFor({state:"hidden"});
    console.log("Advanced liquid glass task panel, selected swatch and recurrence controls retain translucent paint and 44px touch targets.");
   }
   if(!mobile){
    const repeat=details.locator("#reDropDown");await glass(repeat);
    const shape=await repeat.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {radius:s.borderRadius,width:r.width,height:r.height,style:s.borderStyle}});
    assert.equal(shape.radius,"50%");assert.ok(Math.abs(shape.width-shape.height)<1,JSON.stringify(shape));
    await repeat.click();await compactMaterial(details.locator(".repeating-event-dropdown"));
    await repeat.click();await details.locator(".repeating-event-dropdown").waitFor({state:"hidden"});
    await details.locator("#task-destination").click();
    await compactMaterial(details.locator("#task-destination-options"));
    await page.keyboard.press("Escape");await details.locator("#task-destination-options").waitFor({state:"hidden"});
   }
   const date=details.locator(".todo-list-selector .planner-date-trigger");
   await glass(date);await glass(details.locator("#task-time-field"));
   await date.click();await compactMaterial(details.locator("#task-date-popup"));
   const calendar=details.locator("#task-date-popup");
   const checkCalendar=async()=>{const bounds=await calendar.evaluate(el=>{
    const p=el.getBoundingClientRect(),drawer=el.closest(".modal-content").getBoundingClientRect();
    const cols=[...el.querySelectorAll(".planner-date-weekdays span")].map(e=>e.getBoundingClientRect());
    return {left:p.left,right:p.right,drawerLeft:drawer.left,drawerRight:drawer.right,cols:cols.length,minCell:Math.min(...cols.map(r=>r.left)),maxCell:Math.max(...cols.map(r=>r.right)),viewport:innerWidth};
   });assert.ok(bounds.cols===7&&bounds.left>=bounds.drawerLeft-1&&bounds.right<=bounds.drawerRight+1&&bounds.right<=bounds.viewport+1&&bounds.minCell>=bounds.left&&bounds.maxCell<=bounds.right,JSON.stringify(bounds))};
   await checkCalendar();
   const behind=details.locator(".task-subtasks-section");
   await page.waitForFunction(e=>getComputedStyle(e).filter==="blur(5px)",await behind.elementHandle());
   assert.equal(await calendar.evaluate(e=>getComputedStyle(e).filter),"none");
   if(!mobile){await page.setViewportSize({width:1240,height:840});await checkCalendar();await page.setViewportSize({width:1440,height:840});}
   await page.keyboard.press("Escape");await details.locator("#task-date-popup").waitFor({state:"hidden"});
   await page.waitForFunction(e=>getComputedStyle(e).filter==="none",await behind.elementHandle());
   if(mobile){
    await details.locator(".task-note-summary").tap();
    await details.locator("#task-note-field").fill("Glassy note");
    const preview=details.getByRole("button",{name:"Preview notes",exact:true}),done=details.locator(".task-note-actions").getByRole("button",{name:"Done",exact:true});
    assert.ok((await glass(preview)).height>=44);assert.ok((await glass(done)).height>=44);
    await preview.tap();await glass(details.getByRole("button",{name:"Edit notes",exact:true}));
    await done.tap();await details.locator("#task-notes-content").waitFor({state:"hidden"});
    await details.locator(".task-add-subtask").tap();
    const childDone=details.locator(".new-sub-task").getByRole("button",{name:"Done",exact:true});
    assert.ok((await glass(childDone)).height>=44);
    await childDone.tap();await details.locator("#new-sub-task").waitFor({state:"hidden"});
    console.log("Mobile dark glass note and child actions use consistent glass surfaces and 44px touch targets.");
   }
   await details.locator("#btnTaskOptionMenu").click();await compactMaterial(details.locator("#task-actions-menu"));
   await details.locator("#btnTaskOptionMenu").click();
   if(!mobile){
    await page.emulateMedia({reducedMotion:"no-preference",contrast:"no-preference"});
    await details.locator("#btnTaskOptionMenu").click();
    const menu=details.locator("#task-actions-menu");
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector("#task-actions-menu")).opacity)>.99);
    await details.locator("#btnTaskOptionMenu").click();
    const samples=await menu.evaluate(el=>new Promise(resolve=>{const a=[];const start=performance.now();function frame(){const s=getComputedStyle(el);a.push({op:Number(s.opacity),display:s.display,left:el.getBoundingClientRect().left});if(performance.now()-start<285)requestAnimationFrame(frame);else resolve(a)}requestAnimationFrame(frame)}));
    assert.ok(samples.some(v=>v.op>.05&&v.op<.95&&v.display!=="none"),JSON.stringify(samples));
    assert.equal(samples.at(-1).display,"none");
    await details.locator(".task-details-close").click();
    await page.waitForFunction(()=>document.querySelector("#toDoModal").classList.contains("task-details-leaving"));
    assert.equal(await details.evaluate(el=>getComputedStyle(el).opacity),"1");
    await details.waitFor({state:"hidden"});
    const origin=page.locator(".inline-todo-item").filter({hasText:"Glassy task"}).locator(".inline-task-details");
    await origin.focus();await page.keyboard.press("Enter");
    const slide=await details.evaluate(el=>new Promise(resolve=>{
      const a=[],start=performance.now();function sample(){const r=el.getBoundingClientRect();
       a.push({x:r.left,w:r.width,view:innerWidth,scroll:document.documentElement.scrollWidth,opacity:Number(getComputedStyle(el).opacity)});
       if(performance.now()-start<330)requestAnimationFrame(sample);else resolve(a)}requestAnimationFrame(sample)
    }));
    assert.ok(slide.some(v=>v.w>0&&v.x>v.view-v.w+12)&&slide.at(-1).x<=slide.at(-1).view-slide.at(-1).w+1,JSON.stringify(slide));
    assert.ok(slide.every(v=>v.scroll<=v.view+1&&v.opacity===1),JSON.stringify(slide));
    // Clicking a true blank point in the left planner dismisses the drawer.
    const blank=await page.evaluate(()=>{for(let y=100;y<innerHeight-20;y+=25)for(let x=90;x<innerWidth/2;x+=25){
      const e=document.elementFromPoint(x,y);if(e?.closest(".desktop-planner main")&&!e.closest("button,a,input,textarea,label,select,summary,[role=button],[role=menuitem],[contenteditable=true],.task-pill,.inline-todo-item,.item-drop-zone,.weekly-to-do-header,.main-horizontal-divider,.divider-icons-container,.dropdown-menu"))return {x,y};
    }return null});
    assert.ok(blank,"no blank workspace point found");await page.mouse.click(blank.x,blank.y);
    await page.waitForFunction(()=>document.querySelector("#toDoModal").classList.contains("task-details-leaving"));
    await details.waitFor({state:"hidden"});
    await page.emulateMedia({reducedMotion:"reduce",contrast:"no-preference"});
   }else{
    await details.locator(".task-details-close").click();await details.waitFor({state:"hidden"});
   }
   // Verify all Bootstrap windows, including less frequently opened ones.
   const sheets=await page.locator("#app-container .modal-content:not(.week-settings-surface)").evaluateAll(els=>els.map(el=>{
    const s=getComputedStyle(el),c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=s.backgroundColor;ctx.fillRect(0,0,1,1);
    return {id:el.closest(".modal").id,alpha:ctx.getImageData(0,0,1,1).data[3],blur:s.backdropFilter,color:s.backgroundColor,image:s.backgroundImage};
   }));
   for(const sheet of sheets){assert.ok(sheet.alpha>=90&&sheet.alpha<=145,JSON.stringify(sheet));assert.deepEqual(signature(sheet),signature(reference),sheet.id);}
   if(mobile)await planner.locator(".phone-dock-destinations button").nth(1).click();
   await planner.locator('[data-bs-target="#RecurrentEventsModal"]').click();
   const recurring=page.locator("#RecurrentEventsModal");await sameMaterial(recurring.locator(".modal-content"));
   await page.emulateMedia({contrast:"more",reducedMotion:"reduce"});
   await page.waitForFunction(()=>{
    const e=document.querySelector("#RecurrentEventsModal .modal-content"),s=getComputedStyle(e);
    const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=s.backgroundColor;ctx.fillRect(0,0,1,1);
    return matchMedia("(prefers-contrast: more)").matches&&s.backdropFilter==="none"&&ctx.getImageData(0,0,1,1).data[3]===255;
   });
   const accessible=await style(recurring.locator(".modal-content"));assert.equal(accessible.alpha,255);assert.equal(accessible.blur,"none");
   await page.emulateMedia({contrast:"no-preference",reducedMotion:"reduce"});
   await recurring.locator(".recurring-close").click();await recurring.waitFor({state:"hidden"});
   // Leaving liquid glass must restore the original non-glass control styling.
   await openSettings();await theme("lagoon");
   if(!mobile){
    await settings.locator("#config-language-tab").click();
    await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
   }
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   assert.equal((await style(add)).image,"none");
   if(!mobile){
    // Reproduce the screenshot: a localized date next to custom-list
    // destination in a right-edge drawer, using a non-glass theme.
    const origin=page.locator(".inline-todo-item").filter({hasText:"Glassy task"}).locator(".inline-task-details");
    await origin.focus();await page.keyboard.press("Enter");await details.waitFor({state:"visible"});
    const repeat=details.locator("#reDropDown");
    assert.equal(await repeat.evaluate(e=>getComputedStyle(e).borderRadius),"50%");
    await date.click();await calendar.waitFor({state:"visible"});await checkCalendar();
    await page.keyboard.press("Escape");await calendar.waitFor({state:"hidden"});
    await details.locator(".task-details-close").click();await details.waitFor({state:"hidden"});
   }
   assert.deepEqual(errors,[]);
   console.log(width+"px softer glass controls/cards/search/quick-add/details/calendar preserve behavior and non-glass style.");
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
