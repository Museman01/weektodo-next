const assert=require("node:assert/strict");
async function reviewArchiveReversal(browser,engine,{url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/",isolatedPreview=false}={}){
 const findings=[];
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:800},locale:"en-US",...(engine==="chromium"?{isMobile:true}:{}),hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(url);
    if(isolatedPreview){await p.locator(".phone-planner .phone-add").waitFor();assert.ok(await p.locator(".phone-demo-note").isVisible());}
    else{const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
    const m=p.locator(".phone-planner"),q=p.locator(".quick-add");await m.locator(".phone-dock-destinations button").nth(0).click();
    const titles=["Archive pending marker","Archive done one","Archive done two","Archive done three"];
    for(const title of titles){await m.locator(".phone-add").click();await q.locator("#quick-add-title").fill(title);await q.locator(".quick-add-submit").click();await q.waitFor({state:"hidden"});await m.getByText(title,{exact:true}).waitFor();}
    const pending=title=>m.locator(".phone-tasks > .phone-task-list .phone-task").filter({has:p.getByText(title,{exact:true})});
    const settled=()=>p.waitForFunction(()=>!document.querySelector(".phone-completed-panel-enter-active,.phone-completed-panel-leave-active,.week-row-move,.week-row-leave-active,.task-title-ink--sweeping"));
    for(const title of titles.slice(1)){await pending(title).locator(".phone-check input").check();await pending(title).waitFor({state:"detached"});await settled();}
    const archive=m.locator(".phone-completed"),summary=archive.locator("summary"),panel=archive.locator(".phone-completed-panel");
    await summary.waitFor();await summary.scrollIntoViewIfNeeded();
    if(await summary.getAttribute("aria-expanded")==="false")await summary.click();
    await settled();const full=await panel.evaluate(el=>el.getBoundingClientRect().height),rowCount=await panel.locator(".phone-task").count();assert.ok(full>100&&rowCount>=3);
    for(const reverse of ["reopen","reclose"]){
     const startOpen=reverse==="reopen";
     if((await summary.getAttribute("aria-expanded")==="true")!==startOpen){await summary.click();await settled();}
     let rec=null;
     for(const [attempt,delay] of [45,25,65,85,105,15,125,0,145,35,55,75].entries()){
      await summary.scrollIntoViewIfNeeded();
      const a=await summary.boundingBox(),pos={x:a.x+a.width/2,y:a.y+a.height/2};
      const detail=await archive.elementHandle(),head=await summary.elementHandle();
      await p.evaluate(({d,h,full})=>{
       window._archiveTrace=null;
       const snap=()=>{const a=d.querySelector(".phone-completed-panel");return {height:a?.getBoundingClientRect().height||0,panels:d.querySelectorAll(".phone-completed-panel").length,inert:a?.inert??null,expanded:h.getAttribute("aria-expanded"),open:d.open,rows:a?.querySelectorAll(".phone-task").length||0,time:performance.now()};};
       let clicks=0;window._archiveHandler=e=>{
        if(!e.isTrusted||!h.contains(e.target)||++clicks!==2)return;
        document.removeEventListener("click",window._archiveHandler,true);
        const before=snap(),original=d.querySelector(".phone-completed-panel"),frames=[];window._archiveTrace={before,frames,full};
        const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}frames.push({...snap(),sameNode:d.querySelector(".phone-completed-panel")===original});if(frames.length<28)requestAnimationFrame(frame);else window._archiveTrace.done=true;};requestAnimationFrame(frame);
       };
      },{d:detail,h:head,full});
      await p.evaluate(()=>document.addEventListener("click",window._archiveHandler,true));await p.mouse.click(pos.x,pos.y);
      if(delay)await p.waitForTimeout(delay);await p.mouse.click(pos.x,pos.y);
      await p.waitForFunction(()=>window._archiveTrace?.done,{},{timeout:3000});rec=await p.evaluate(()=>window._archiveTrace);await settled();
      assert.equal(await summary.getAttribute("aria-expanded"),String(startOpen));
      const actual=rec.before.height>full*.15&&rec.before.height<full*.92;
      console.log("ARCHIVE REVERSAL SAMPLE",engine,width,reverse,attempt,JSON.stringify({delay,actual,...rec}));
      if(actual)break;rec=null;
     }
     assert.ok(rec,"need trusted click during actual animation");
     const before=rec.before,first=rec.frames[0],final=rec.frames.at(-1),gap=first.height-before.height;
     const stateOK=final.expanded===String(startOpen)&&final.open===startOpen&&(startOpen?final.rows===rowCount&&final.inert===false:final.panels===0);
     // The existing easing can move over a quarter of this tall panel in one frame.
     // Require continuity of the actual node on reopen, and no collapse to zero.
     const noJump=rec.frames.every(f=>f.panels<=1)&&Math.abs(gap)<=full*.4&&(startOpen?first.height>0&&rec.frames.every(f=>f.sameNode):first.sameNode);
     const early=[before,...rec.frames.slice(0,5)];const dip=early.slice(1).some((f,i)=>startOpen?f.height+Math.max(3,full*.04)<early[i].height:f.height-Math.max(3,full*.04)>early[i].height);
     findings.push({width,reverse,before:before.height,first:first.height,final:final.height,full,gap,stateOK,noJump,dip,early});
     assert.ok(stateOK,"archive final open state and inert controls must be correct");
     if(startOpen){for(const title of titles.slice(1)){const row=archive.locator(".phone-task").filter({has:p.getByText(title,{exact:true})});assert.ok(await row.locator(".phone-check input").isChecked());}}
     else assert.equal(await panel.count(),0);
    }
    if(await summary.getAttribute("aria-expanded")==="false"){await summary.click();await settled();}
    const focus=archive.locator(".phone-task-detail").filter({hasText:"Archive done two"});await focus.focus();await summary.press("Enter");await settled();assert.equal(await summary.getAttribute("aria-expanded"),"false");assert.ok(await summary.evaluate(el=>document.activeElement===el));await summary.press("Enter");await settled();assert.ok(await focus.isVisible());
    // The parent archive and its open row menu close together. On a quick
    // reopen the row menu should still retire, with no late jump when its
    // reserved height has disappeared.
    const row=archive.locator(".phone-task").filter({has:p.getByText(titles[2],{exact:true})}),toggle=row.locator(".phone-row-action-toggle");
    const allSettled=()=>p.waitForFunction(()=>!document.querySelector(".phone-actions-enter-active,.phone-actions-leave-active,.phone-completed-panel-enter-active,.phone-completed-panel-leave-active"));
    let nested=null;
    for(const delay of [45,25,65,85,105,15,125,0,145,35,55,75]){
     if(await summary.getAttribute("aria-expanded")==="false"){await summary.press("Enter");await allSettled();}
     await toggle.press("Enter");await allSettled();
     const rowMenu=row.locator(".phone-row-actions");assert.ok(await rowMenu.isVisible());
     const nestedFull=await panel.evaluate(el=>el.getBoundingClientRect().height);assert.ok(nestedFull>full+30);
     const head=await summary.elementHandle(),detail=await archive.elementHandle();
     await summary.focus();
     await p.evaluate(({d,h})=>{
       let clicks=0;window._nestedArchive=null;
       const snap=()=>{const a=d.querySelector(".phone-completed-panel"),m=d.querySelector(".phone-row-actions");return {height:a?.getBoundingClientRect().height||0,menu:m?.getBoundingClientRect().height||0,active:!!m&&!m.inert,expanded:h.getAttribute("aria-expanded"),time:performance.now()};};
       const listener=e=>{if(!e.isTrusted||!h.contains(e.target)||++clicks!==2)return;document.removeEventListener("click",listener,true);const before=snap(),frames=[];window._nestedArchive={before,frames};const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}frames.push(snap());if(frames.length<32)requestAnimationFrame(frame);else window._nestedArchive.done=true;};requestAnimationFrame(frame);};document.addEventListener("click",listener,true);
     },{d:detail,h:head});
     await summary.press("Enter");if(delay)await p.waitForTimeout(delay);await summary.press("Enter");
     await p.waitForFunction(()=>window._nestedArchive?.done);const rec=await p.evaluate(()=>window._nestedArchive);await allSettled();
     const actual=rec.before.height>nestedFull*.12&&rec.before.height<nestedFull*.95&&rec.before.menu>3&&!rec.before.active;
     console.log("NESTED ARCHIVE SAMPLE",engine,width,delay,JSON.stringify({actual,...rec}));
     if(actual){nested=rec;break;}
    }
    assert.ok(nested,"need actual nested archive reversal");
    const lateFrames=[nested.before,...nested.frames];const lateJump=lateFrames.slice(1).some((f,i)=>f.menu<1&&lateFrames[i].menu<1&&f.height+4<lateFrames[i].height);
    assert.equal(await summary.getAttribute("aria-expanded"),"true");assert.equal(await panel.locator(".phone-task").count(),rowCount);assert.equal(await row.locator(".phone-row-actions").count(),0);
    assert.ok(Math.abs(nested.frames.at(-1).height-full)<1);assert.ok(!lateJump,"archive must not snap smaller after the retiring row menu has gone");
    console.log("NESTED ARCHIVE PASS",engine,width,JSON.stringify({before:nested.before,first:nested.frames[0],lateJump}));
    // After changing the motion preference, the archive still has no hidden
    // interactive controls and all completed tasks survive reopening.
    await p.emulateMedia({reducedMotion:"reduce"});
    await p.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
    await summary.click();await settled();assert.equal(await summary.getAttribute("aria-expanded"),"false");await panel.waitFor({state:"detached"});
    await summary.click();await settled();assert.equal(await summary.getAttribute("aria-expanded"),"true");assert.equal(await panel.locator(".phone-task").count(),rowCount);
    assert.equal(await panel.evaluate(el=>el.inert),false);for(const title of titles.slice(1))assert.ok(await panel.locator(".phone-task").filter({has:p.getByText(title,{exact:true})}).locator(".phone-check input").isChecked());
    console.log("ARCHIVE REDUCED MOTION PASS",engine,width);
    assert.deepEqual(errors,[]);if(isolatedPreview){assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);assert.ok(!(await p.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name))).includes("weekToDo"));}
   }finally{await ctx.close();}
  }
  console.log("ARCHIVE REVERSAL RESULT",engine,JSON.stringify(findings));assert.deepEqual(findings.filter(f=>!f.noJump||f.dip),[],"archive reversal must not move opposite to requested direction or jump to zero");
}
module.exports={reviewArchiveReversal};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewArchiveReversal(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
