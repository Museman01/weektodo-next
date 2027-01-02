const assert=require("node:assert/strict");
async function reviewRowMenuReversal(browser,engine,{url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/",isolatedPreview=false}={}){
 const findings=[];
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:800},locale:"en-US",...(engine==="chromium"?{isMobile:true}:{}),hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto(url);
    if(isolatedPreview){await p.locator(".phone-planner .phone-add").waitFor();assert.ok(await p.locator(".phone-demo-note").isVisible());}
    else{const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
    const mobile=p.locator(".phone-planner"),quick=p.locator(".quick-add");await mobile.locator(".phone-dock-destinations button").nth(0).click();
    for(const title of ["Reversal target","Adjacent witness","Completed target","Completed witness"]){
     await mobile.locator(".phone-add").click();await quick.locator("#quick-add-title").fill(title);await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();
    }
    const pending=title=>mobile.locator(".phone-tasks > .phone-task-list .phone-task").filter({has:p.getByText(title,{exact:true})});
    for(const title of ["Completed target","Completed witness"]){await pending(title).locator(".phone-check input").check();await pending(title).waitFor({state:"detached"});}
    const summary=mobile.locator(".phone-completed summary");if(await summary.getAttribute("aria-expanded")==="false")await summary.click();
    const complete=title=>mobile.locator(".phone-completed .phone-task").filter({has:p.getByText(title,{exact:true})});
    for(const [kind,row,neighbor] of [["pending",pending("Reversal target"),pending("Adjacent witness")],["completed",complete("Completed target"),complete("Completed witness")]]){
     const toggle=row.locator(".phone-row-action-toggle"),actions=row.locator(".phone-row-actions");
     await row.waitFor();await toggle.scrollIntoViewIfNeeded();
     const waitSettled=()=>p.waitForFunction(()=>!document.querySelector(".phone-actions-enter-active,.phone-actions-leave-active,.week-row-move,.week-row-leave-active"));
     await waitSettled();await toggle.click();await waitSettled();const full=await actions.evaluate(el=>el.getBoundingClientRect().height);
     assert.ok(full>=44);
     await toggle.click();await waitSettled();
     for(const reverse of ["reopen","reclose"]){
      // Restore a settled starting state before each fresh pair of trusted clicks.
      const startOpen=reverse==="reopen";
      if((await toggle.getAttribute("aria-expanded")==="true")!==startOpen){await toggle.click();await waitSettled();}
      const anchor=await toggle.boundingBox(),pos={x:anchor.x+anchor.width/2,y:anchor.y+anchor.height/2};
      const rowHandle=await row.elementHandle(),neighborHandle=await neighbor.elementHandle(),toggleHandle=await toggle.elementHandle();
      let rec=null;
      for(const [attempt,delay] of [45,25,65,85,105,15,125,0,145,35,55,75].entries()){
       await p.evaluate(({r,n,b,full})=>{
        window._reverseTrace=null;
        const snap=()=>{const a=r.querySelector(".phone-row-actions"),rect=r.getBoundingClientRect();return {height:a?.getBoundingClientRect().height||0,rowHeight:rect.height,neighborY:n.getBoundingClientRect().y,menus:r.querySelectorAll(".phone-row-actions").length,activeMenus:r.querySelectorAll(".phone-row-actions:not([inert])").length,inert:a?.inert??null,expanded:b.getAttribute("aria-expanded"),time:performance.now()};};
        let clicks=0;const handler=e=>{
         if(!e.isTrusted||!b.contains(e.target)||++clicks!==2)return;
         document.removeEventListener("click",handler,true);
         const before=snap(),original=r.querySelector(".phone-row-actions");const frames=[];window._reverseTrace={before,frames,full};
         const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}frames.push({...snap(),sameNode:r.querySelector(".phone-row-actions")===original});if(frames.length<20)requestAnimationFrame(frame);else window._reverseTrace.done=true;};requestAnimationFrame(frame);
        };
        window._reverseHandler=handler;window._reverseSnap=snap;
       },{r:rowHandle,n:neighborHandle,b:toggleHandle,full});
       await p.evaluate(()=>document.addEventListener("click",window._reverseHandler,true));
       await p.mouse.click(pos.x,pos.y);if(delay)await p.waitForTimeout(delay);await p.mouse.click(pos.x,pos.y);
       await p.waitForFunction(()=>window._reverseTrace?.done,{},{timeout:3000});
       rec=await p.evaluate(()=>window._reverseTrace);await waitSettled();
       assert.equal(await toggle.getAttribute("aria-expanded"),String(startOpen));
       const actual=rec.before.height>full*.15&&rec.before.height<full*.92;
       console.log("ROW MENU REVERSAL SAMPLE",engine,width,kind,reverse,attempt,JSON.stringify({delay,actual,...rec}));
       if(actual)break;
       rec=null;
      }
      assert.ok(rec,"could not obtain a trusted click inside actual animation");
      const before=rec.before,first=rec.frames[0],gap=first.height-before.height,neighborJump=first.neighborY-before.neighborY;
      const final=rec.frames.at(-1),stateOK=final.expanded===String(startOpen)&&final.activeMenus===(startOpen?1:0);
      const noJump=Math.abs(gap)<=20&&Math.abs(neighborJump)<=20&&rec.frames.every(f=>f.menus<=1&&f.activeMenus<=1)&&(!startOpen||rec.frames.every(f=>f.sameNode));
      const early=[before,...rec.frames.slice(0,5)];const dip=early.slice(1).some((f,i)=>startOpen?f.height+Math.max(3,full*.04)<early[i].height:f.height-Math.max(3,full*.04)>early[i].height);
      findings.push({width,kind,reverse,stateOK,noJump,gap,neighborJump,before:before.height,first:first.height,final:final.height,dip,early});
      assert.ok(stateOK,"reversal must finish with one correct interactive menu");
      if(startOpen)assert.equal(await actions.evaluate(el=>el.inert),false);
      // The menu's reversal cannot activate deletion or mutate completion.
      assert.equal(await row.locator(".phone-check input").isChecked(),kind==="completed");
     }
     // Switch to a different task while the first row is open. The old
     // controls must become inert, the new controls must be the only active
     // group, and closing with Escape returns to the correct three dots.
     if(await toggle.getAttribute("aria-expanded")==="false"){await toggle.click();await waitSettled();}
     const nextToggle=neighbor.locator(".phone-row-action-toggle");
     await nextToggle.scrollIntoViewIfNeeded();await nextToggle.click();
     await p.waitForFunction(({r,n})=>{const a=r.querySelector(".phone-row-actions"),b=n.querySelector(".phone-row-actions");return (!a||a.inert)&&b&&!b.inert;},{r:await row.elementHandle(),n:await neighbor.elementHandle()});
     await waitSettled();await actions.waitFor({state:"detached"});
     const nextActions=neighbor.locator(".phone-row-actions");await nextActions.locator(".phone-row-action-danger").focus();await p.keyboard.press("Escape");
     await waitSettled();await nextActions.waitFor({state:"detached"});assert.ok(await nextToggle.evaluate(el=>document.activeElement===el));
     console.log("ROW MENU SWITCH FOCUS PASS",engine,width,kind);
    }
    for(const title of ["Reversal target","Adjacent witness","Completed target","Completed witness"])assert.equal(await mobile.getByText(title,{exact:true}).count(),1);
    assert.equal(await p.locator("#toDoModal.show").count(),0);assert.deepEqual(errors,[]);
    if(isolatedPreview){assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);assert.ok(!(await p.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name))).includes("weekToDo"));}
   }finally{await ctx.close();}
  }
  console.log("ROW MENU REVERSAL RESULT",engine,JSON.stringify(findings));
  assert.deepEqual(findings.filter(f=>!f.noJump||f.dip),[],"reversing a row menu must preserve continuous height and nearby row position");
}
module.exports={reviewRowMenuReversal};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewRowMenuReversal(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}
