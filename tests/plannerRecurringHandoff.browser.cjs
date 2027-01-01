const assert=require("node:assert/strict");
async function reviewRecurringHandoff(browser,engine){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
   const page=await ctx.newPage(),errors=[],failures=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const desktop=page.locator(".desktop-planner"),day=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),detail=page.locator("#toDoModal"),rail=desktop.locator(".side-bar"),settings=page.locator("#configModal");
   const manager=page.locator("#RecurrentEventsModal"),confirm=page.locator("#removeReModal"),mobile=page.locator(".phone-planner"),target="Recurring handoff target";
   const input=day.locator(".new-todo-input");await input.fill(target);await input.press("Enter");await day.getByText(target,{exact:true}).waitFor();
   await day.locator(".inline-todo-item").filter({hasText:target}).locator(".inline-task-details").focus();await page.keyboard.press("Enter");await detail.waitFor();
   await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
   await detail.locator("#reDropDown").click();const panel=detail.locator(".repeating-event-dropdown.show");await panel.waitFor();
   await panel.locator("#task-repeat-frequency").click();await panel.getByRole("option",{name:"Daily",exact:true}).click();
   await panel.getByRole("button",{name:"Done",exact:true}).click();await panel.waitFor({state:"hidden"});
   await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
   await page.evaluate(()=>{
     window.recurringTrace=[];
     for(const id of ["RecurrentEventsModal","removeReModal"]){
       const d=document.getElementById(id);
       for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])d.addEventListener(type,()=>window.recurringTrace.push({id,type,t:performance.now()}));
       d.addEventListener("click",e=>{const action=e.target.closest(".recurring-remove")?"remove":e.target.closest(".recurring-close")?"close":null;if(action)window.recurringTrace.push({id,type:action,t:performance.now(),trusted:e.isTrusted});},true);
     }
   });
   async function settledManager(){await manager.waitFor();await page.waitForFunction(()=>document.querySelector("#RecurrentEventsModal")?.contains(document.activeElement));await manager.getByText(target,{exact:true}).waitFor();}
   async function cancelConfirm(){await confirm.getByRole("button",{name:"Cancel",exact:true}).click();await confirm.waitFor({state:"hidden"});await settledManager();}
   for(const theme of ["classic","glassClear"]){
     await page.setViewportSize({width:1440,height:900});
     if(theme==="glassClear"){
       await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
       const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
       await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.locator('#app-container[data-week-background="glassClear"]').waitFor();
       await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
     }
     for(const width of [1440,390]){
       await page.setViewportSize({width,height:width===1440?900:800});
       let opener;
       if(width===390){await mobile.locator(".phone-dock-destinations button").nth(1).click();opener=mobile.locator('[data-bs-target="#RecurrentEventsModal"]');}else opener=rail.locator('[data-bs-target="#RecurrentEventsModal"]');
       const click=async p=>width===390?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
       let early=0,reverseEarly=0;
       for(let attempt=0;attempt<5;attempt++){
         const reverse=attempt>=3;
         await page.evaluate(()=>window.recurringTrace=[]);await opener.click();
         const point=await page.waitForFunction(reverse=>{const b=document.querySelector("#RecurrentEventsModal.show "+(reverse?".recurring-close":".recurring-remove"));if(!b)return false;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;},reverse);
         await click(await point.jsonValue());
         const cp=await page.evaluate(reverse=>{const b=document.querySelector("#RecurrentEventsModal.show "+(reverse?".recurring-remove":".recurring-close"));if(!b||window.recurringTrace.some(e=>e.type==="shown.bs.modal"))return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:null;},reverse);
         if(cp)await click(cp);
         await manager.waitFor({state:"hidden"});await page.waitForTimeout(500);
         const trace=await page.evaluate(()=>window.recurringTrace.slice()),rm=trace.find(e=>e.type==="remove"),cn=trace.find(e=>e.type==="close"),shown=trace.find(e=>e.id==="RecurrentEventsModal"&&e.type==="shown.bs.modal");
         const bothEarly=!!rm?.trusted&&!!cn?.trusted&&!!shown&&(reverse?cn.t<rm.t&&rm.t<shown.t:rm.t<cn.t&&cn.t<shown.t),unexpected=await confirm.isVisible();
         if(bothEarly){if(reverse)reverseEarly++;else early++;if(unexpected)failures.push({theme,width,attempt,reverse,trace});}
         console.log("RECURRING CANCEL AUDIT",engine,JSON.stringify({theme,width,attempt,reverse,bothEarly,unexpected,trace}));
         if(unexpected){await cancelConfirm();await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});}
         assert.equal(await page.locator(".modal-backdrop").count(),0);assert.ok(!await page.evaluate(()=>document.body.classList.contains("modal-open")));
         // A future ordinary remove must remain functional and never auto-delete.
         await opener.click();await settledManager();await manager.locator(".recurring-remove").click();await confirm.waitFor({state:"visible"});await cancelConfirm();await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
       }
       assert.ok(early>0&&reverseEarly>0,"need both actual action orders before arrival "+theme+" "+width);
     }
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"explicit close must cancel pending recurring confirmation");console.log("RECURRING CANCEL PASS",engine);
 }finally{await ctx.close();}
}
module.exports={reviewRecurringHandoff};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewRecurringHandoff(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
