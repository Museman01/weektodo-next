const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));
 const results=[];
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:820},locale:"en-US",...(engine==="chromium"?{isMobile:true}:{}),hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();
    await w.locator('.welcome-style-card[data-style="lagoon"]').click();
    for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const mobile=p.locator(".phone-planner"),form=p.locator(".quick-add"),title="Schedule reversal "+width;
    await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
    await mobile.locator(".phone-task-detail").filter({hasText:title}).click();
    const modal=p.locator("#toDoModal"),trigger=modal.locator(".task-schedule-summary .task-section-trigger"),section=modal.locator("#task-schedule-content");
    await trigger.waitFor();await p.waitForTimeout(400);
    const settled=()=>p.waitForFunction(()=>{const el=document.querySelector("#toDoModal #task-schedule-content");return !el||!el.getAnimations().some(a=>a.playState==="running")&&!el.classList.contains("task-disclosure-enter-active")&&!el.classList.contains("task-disclosure-leave-active");});
    if(await trigger.getAttribute("aria-expanded")==="false")await trigger.press("Enter");await settled();
    const full=await section.evaluate(el=>el.getBoundingClientRect().height);assert.ok(full>100,full);
    for(const reverse of ["reopen","reclose"]){
     const open=reverse==="reopen";
     if((await trigger.getAttribute("aria-expanded")==="true")!==open){await trigger.press("Enter");await settled();}
     let rec=null;
     for(const delay of [45,25,65,85,105,125,0,145]){
      await trigger.focus();const h=await trigger.elementHandle();
      await p.evaluate(({h,full})=>{
       window._scheduleTrace=null;let clicks=0;
       const snap=()=>{const nodes=[...document.querySelectorAll("#toDoModal #task-schedule-content")],el=nodes[0];return {height:el?.getBoundingClientRect().height||0,opacity:el?Number(getComputedStyle(el).opacity):0,count:nodes.length,live:nodes.filter(n=>!n.inert).length,expanded:h.getAttribute("aria-expanded"),time:performance.now()};};
       const listener=e=>{if(!e.isTrusted||!h.contains(e.target))return;if(++clicks!==2)return;document.removeEventListener("click",listener,true);const before=snap(),original=document.querySelector("#toDoModal #task-schedule-content"),frames=[];window._scheduleTrace={before,frames,full};const frame=()=>{frames.push({...snap(),sameNode:document.querySelector("#toDoModal #task-schedule-content")===original});if(frames.length<28)requestAnimationFrame(frame);else window._scheduleTrace.done=true;};requestAnimationFrame(frame);};document.addEventListener("click",listener,true);
      },{h,full});
      await trigger.press("Enter");if(delay)await p.waitForTimeout(delay);await trigger.press("Enter");
      await p.waitForFunction(()=>window._scheduleTrace?.done);const trace=await p.evaluate(()=>window._scheduleTrace);await settled();assert.equal(await trigger.getAttribute("aria-expanded"),String(open));
      const actual=trace.before.height>full*.12&&trace.before.height<full*.93&&trace.before.opacity>.12;
      console.log("SCHEDULE SAMPLE",engine,width,reverse,delay,JSON.stringify({actual,...trace}));if(actual){rec=trace;break;}
     }
     assert.ok(rec,"actual reversal not sampled");
     const first=rec.frames[0],last=rec.frames.at(-1),stateOK=open?last.height>full*.95&&last.live===1:last.count===0;
     results.push({width,reverse,before:rec.before,first,last,stateOK,blank:open&&first.opacity<.03,jump:open&&first.height<rec.before.height*.25});
     assert.ok(stateOK);assert.ok(rec.frames.every(f=>f.count<=1&&f.live<=1),"no duplicate schedule editors");
     if(open)assert.ok(await section.locator(".task-schedule-content").isVisible());
    }
    if(await trigger.getAttribute("aria-expanded")==="true"){await trigger.press("Enter");await settled();}
    await p.emulateMedia({reducedMotion:"reduce"});await trigger.press("Enter");await settled();assert.equal(await section.count(),1);assert.equal(await section.evaluate(el=>el.inert),false);
    await trigger.press("Enter");await settled();assert.equal(await section.count(),0);assert.ok(await trigger.evaluate(el=>el===document.activeElement));
    assert.deepEqual(errors,[]);console.log("SCHEDULE REDUCED PASS",engine,width);
   }finally{await ctx.close();}
  }
  console.log("SCHEDULE REVERSAL RESULT",engine,JSON.stringify(results));
  assert.deepEqual(results.filter(x=>x.blank||x.jump||(x.reverse==="reopen"&&!x.first.sameNode)),[],"a reopened schedule must not reset to invisible or replace the in-flight panel");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
