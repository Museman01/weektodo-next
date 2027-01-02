const assert=require("node:assert/strict");
async function reviewScheduleReversal(browser,engine,{url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/",isolatedPreview=false}={}){
 const results=[];
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:820},locale:"en-US",...(engine==="chromium"?{isMobile:true}:{}),hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(url);
    if(!isolatedPreview){const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();
    await w.locator('.welcome-style-card[data-style="lagoon"]').click();
    for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"}); }
    const mobile=p.locator(".phone-planner"),form=p.locator(".quick-add"),title="Schedule reversal "+width;
    await mobile.locator(".phone-add").waitFor();await mobile.locator(".phone-dock-destinations button").first().click();await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill(title);await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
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
       const listener=e=>{if(!e.isTrusted||!h.contains(e.target))return;if(++clicks!==2)return;document.removeEventListener("click",listener,true);const before=snap(),original=document.querySelector("#toDoModal #task-schedule-content"),frames=[];window._scheduleTrace={before,frames,full};const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}frames.push({...snap(),sameNode:document.querySelector("#toDoModal #task-schedule-content")===original});if(frames.length<28)requestAnimationFrame(frame);else window._scheduleTrace.done=true;};requestAnimationFrame(frame);};document.addEventListener("click",listener,true);
      },{h,full});
      await trigger.press("Enter");if(delay)await p.waitForTimeout(delay);await trigger.press("Enter");
      await p.waitForFunction(()=>window._scheduleTrace?.done);const trace=await p.evaluate(()=>window._scheduleTrace);await settled();assert.equal(await trigger.getAttribute("aria-expanded"),String(open));
      const actual=trace.before.height>full*.12&&trace.before.height<full*.93&&trace.before.opacity>.12;
      console.log("SCHEDULE SAMPLE",engine,width,reverse,delay,JSON.stringify({actual,...trace}));if(actual){rec=trace;break;}
     }
     assert.ok(rec,"actual reversal not sampled");
     const first=rec.frames[0],last=rec.frames.at(-1),stateOK=open?last.height>full*.95&&last.live===1:last.count===0;
     const early=[rec.before,...rec.frames.slice(0,5)];const dip=early.slice(1).some((f,i)=>open?(f.height+Math.max(4,full*.04)<early[i].height||f.opacity+.05<early[i].opacity):(f.height-Math.max(4,full*.04)>early[i].height||f.opacity-.05>early[i].opacity));
     results.push({width,reverse,before:rec.before,first,last,stateOK,blank:open&&first.opacity<.03,jump:open&&first.height<rec.before.height*.25,dip,early});
     assert.ok(stateOK);assert.ok(rec.frames.every(f=>f.count<=1&&f.live<=1),"no duplicate schedule editors");
     if(open)assert.ok(await section.locator(".task-schedule-content").isVisible());
    }
    if(await trigger.getAttribute("aria-expanded")==="true"){await trigger.press("Enter");await settled();}
    // A schedule section is a disclosure, not a second editor. Reversing a
    // still-running collapse must keep its existing unsubmitted time draft;
    // completing the collapse must dispose the nested editor as before.
    await trigger.press("Enter");await settled();
    const time=section.locator("#task-time-field"),manual=section.locator("#task-time-field-chooser-manual");
    await time.press("Enter");await manual.waitFor();await manual.fill("23:59");await p.waitForTimeout(350);
    let nested=null;
    for(const delay of [45,25,65,85,105]){
     await trigger.focus();const h=await trigger.elementHandle();
     await p.evaluate(h=>{
      let clicks=0;window._nestedSchedule=null;
      const listener=e=>{if(!e.isTrusted||!h.contains(e.target)||++clicks!==2)return;document.removeEventListener("click",listener,true);
       const n=document.querySelector("#task-schedule-content"),m=n?.querySelector("#task-time-field-chooser-manual");
       const before={height:n?.getBoundingClientRect().height||0,opacity:n?Number(getComputedStyle(n).opacity):0,inert:n?.inert,value:m?.value};
       const frames=[];window._nestedSchedule={before,frames};const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}const el=document.querySelector("#task-schedule-content");frames.push({height:el?.getBoundingClientRect().height||0,opacity:el?Number(getComputedStyle(el).opacity):0,same:el===n,sameDraft:el?.querySelector("#task-time-field-chooser-manual")===m,inert:el?.inert});if(frames.length<24)requestAnimationFrame(frame);else window._nestedSchedule.done=true;};requestAnimationFrame(frame);};document.addEventListener("click",listener,true);
     },h);
     await trigger.press("Enter");await p.waitForTimeout(delay);await trigger.press("Enter");await p.waitForFunction(()=>window._nestedSchedule?.done);await settled();
     const rec=await p.evaluate(()=>window._nestedSchedule);
     if(rec.before.inert&&rec.before.height>30&&rec.before.opacity>.1&&rec.before.opacity<.95){nested=rec;break;}
     await manual.waitFor();await manual.fill("23:59");await p.waitForTimeout(300);
    }
    assert.ok(nested,"need actual nested schedule reversal");assert.equal(nested.before.value,"23:59");
    assert.ok(nested.frames.every(f=>f.same&&f.sameDraft&&!f.inert)&&nested.frames[0].height>0&&nested.frames[0].opacity>0);
    const trace=[nested.before,...nested.frames.slice(0,5)];assert.ok(!trace.slice(1).some((f,i)=>f.height+Math.max(4,nested.before.height*.04)<trace[i].height||f.opacity+.05<trace[i].opacity),"nested schedule reveal must continue toward open");
    assert.equal(await manual.inputValue(),"23:59");assert.match(await time.innerText(),/--:--/);
    await trigger.press("Enter");await settled();await section.waitFor({state:"detached"});
    await trigger.press("Enter");await settled();await time.press("Enter");await manual.waitFor();assert.equal(await manual.inputValue(),"");
    await manual.fill("12:34");await manual.press("Enter");await p.waitForFunction(()=>document.querySelector("#task-time-field")?.textContent.includes("12:34"));
    await trigger.press("Enter");await settled();await section.waitFor({state:"detached"});
    // Responsive conversion while collapsed: desktop keeps Schedule visible;
    // it stays collapsed again on mobile without resurrecting the old draft.
    await p.setViewportSize({width:1440,height:900});await p.waitForFunction(()=>!document.querySelector("#toDoModal")?.classList.contains("narrow-task"));
    await section.waitFor({state:"visible"});assert.match(await time.innerText(),/12:34/);
    await p.setViewportSize({width,height:820});await trigger.waitFor();assert.equal(await trigger.getAttribute("aria-expanded"),"false");await section.waitFor({state:"detached"});
    await trigger.press("Enter");await settled();assert.match(await time.innerText(),/12:34/);
    await trigger.press("Enter");await settled();await section.waitFor({state:"detached"});
    console.log("SCHEDULE NESTED DRAFT, COMMIT, RESIZE PASS",engine,width,JSON.stringify({before:nested.before,first:nested.frames[0]}));
    await p.emulateMedia({reducedMotion:"reduce"});await trigger.press("Enter");await settled();assert.equal(await section.count(),1);assert.equal(await section.evaluate(el=>el.inert),false);
    await trigger.press("Enter");await settled();assert.equal(await section.count(),0);assert.ok(await trigger.evaluate(el=>el===document.activeElement));
    if(isolatedPreview)assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);
    assert.deepEqual(errors,[]);console.log("SCHEDULE REDUCED PASS",engine,width);
   }finally{await ctx.close();}
  }
  console.log("SCHEDULE REVERSAL RESULT",engine,JSON.stringify(results));
  assert.deepEqual(results.filter(x=>x.blank||x.jump||x.dip||(x.reverse==="reopen"&&!x.first.sameNode)),[],"a reopened schedule must not reset to invisible or replace the in-flight panel");
}
module.exports={reviewScheduleReversal};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewScheduleReversal(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}

