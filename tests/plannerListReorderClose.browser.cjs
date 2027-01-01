const assert=require("node:assert/strict");
async function reviewListReorderClose(browser,engine){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
   const page=await ctx.newPage(),errors=[],failures=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=page.locator(".desktop-planner"),rail=planner.locator(".side-bar"),settings=page.locator("#configModal"),mobile=page.locator(".phone-planner"),dialog=page.locator("#ReorderCustomListsModal");
   const close=dialog.locator(".modal-header .list-order-control");
   const editor=planner.locator(".custom-todo-input:visible");
   for(const name of ["Close audit first","Close audit second","Close audit third"]){
     await rail.locator(".rail-new-list").click();await editor.fill(name);await editor.press("Enter");await editor.waitFor({state:"hidden"});
     await planner.getByText(name,{exact:true}).waitFor();
   }
   const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")).map(l=>[l.listId,l.listName]));
   const initial=await stored();assert.deepEqual(initial.slice(-3).map(l=>l[1]),["Close audit first","Close audit second","Close audit third"]);
   await page.evaluate(()=>{
    window.reorderCloseTrace=[];const d=document.getElementById("ReorderCustomListsModal");
    for(const type of ["show.bs.modal","shown.bs.modal","hide.bs.modal","hidden.bs.modal"])d.addEventListener(type,()=>window.reorderCloseTrace.push({type,t:performance.now()}));
    d.addEventListener("click",e=>{if(e.target.closest(".modal-header .list-order-control"))window.reorderCloseTrace.push({type:"click",t:performance.now(),trusted:e.isTrusted});},true);
   });
   for(const theme of ["classic","glassClear"]){
    await page.setViewportSize({width:1440,height:900});
    if(theme==="glassClear"){
     await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();
     await page.locator('#app-container[data-week-background="glassClear"]').waitFor();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
    }
    for(const width of [1440,390]){
     await page.setViewportSize({width,height:width===1440?900:800});
     let opener;
     if(width===390){await mobile.locator(".phone-dock-destinations button").nth(2).click();opener=mobile.locator(".phone-reorder-lists").filter({has:page.locator(".bi-arrow-down-up")});}
     else opener=rail.locator('[data-bs-target="#ReorderCustomListsModal"]');
     let earlyCount=0;
     for(let attempt=0;attempt<3;attempt++){
      await page.evaluate(()=>window.reorderCloseTrace=[]);await opener.click();
      const point=await page.waitForFunction(()=>{const b=document.querySelector("#ReorderCustomListsModal.show .modal-header .list-order-control");if(!b)return false;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:false;});
      const {x,y}=await point.jsonValue();if(width===390)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
      const hidden=await dialog.waitFor({state:"hidden",timeout:1800}).then(()=>true,()=>false),trace=await page.evaluate(()=>window.reorderCloseTrace.slice());
      const hit=trace.find(e=>e.type==="click"),shown=trace.find(e=>e.type==="shown.bs.modal"),wasEarly=!!hit&&!!shown&&hit.t<shown.t;
      if(wasEarly&&hit.trusted)earlyCount++;
      const evidence={theme,width,attempt,hidden,wasEarly,trace};console.log("REORDER CLOSE AUDIT",engine,JSON.stringify(evidence));
      if(!hidden||!hit?.trusted||trace.filter(e=>e.type==="hide.bs.modal").length!==1)failures.push(evidence);
      if(!hidden){await close.click();await dialog.waitFor({state:"hidden"});}
      assert.deepEqual(await stored(),initial);assert.equal(await page.locator(".modal-backdrop").count(),0);
      await page.evaluate(()=>window.reorderCloseTrace=[]);await opener.click();await page.waitForFunction(()=>window.reorderCloseTrace.some(e=>e.type==="shown.bs.modal"));
      await page.waitForTimeout(130);assert.ok(await dialog.isVisible(),"reopen must not inherit a pending close");
      // Confirm ordinary reordering still works and restore exact IDs/order.
      await dialog.locator(".custom-list").filter({hasText:"Close audit second"}).locator('[data-direction="-1"]').click();
      assert.deepEqual(await dialog.locator(".list-order-name").allTextContents(),[...initial.slice(0,-3).map(l=>l[1]),"Close audit second","Close audit first","Close audit third"]);
      await dialog.locator(".custom-list").filter({hasText:"Close audit second"}).locator('[data-direction="1"]').click();
      await close.click();await dialog.waitFor({state:"hidden"});assert.deepEqual(await stored(),initial);
      assert.equal(await page.locator(".modal-backdrop").count(),0);assert.ok(!await page.evaluate(()=>document.body.classList.contains("modal-open")));
     }
     assert.ok(earlyCount>0,"need trusted click during entrance "+theme+" "+width);
    }
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"first physical close must dismiss list reorder");console.log("REORDER CLOSE PASS",engine);
 }finally{await ctx.close();}
}
module.exports={reviewListReorderClose};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewListReorderClose(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
