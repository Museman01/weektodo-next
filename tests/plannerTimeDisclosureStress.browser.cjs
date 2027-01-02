const assert=require("node:assert/strict");
async function reviewTimeDisclosureReversal(browser,engine,{url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/",isolatedPreview=false}={}){
 const results=[];
 for(const width of [320,390]){
  const ctx=await browser.newContext({viewport:{width,height:800},locale:"en-US",...(engine==="chromium"?{isMobile:true}:{}),hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
  try{
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(url);
   if(isolatedPreview){await p.locator(".phone-planner .phone-add").waitFor();assert.ok(await p.locator(".phone-demo-note").isVisible());}
   else{const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
   const m=p.locator(".phone-planner"),q=p.locator(".quick-add");
   await m.locator(".phone-dock-destinations button").nth(0).click();await m.locator(".phone-add").click();
   await q.locator("#quick-add-title").fill("Time reversal marker");await q.locator(".quick-add-submit").click();await q.waitFor({state:"hidden"});
   await m.locator(".phone-task-detail").filter({hasText:"Time reversal marker"}).click();
   const modal=p.locator("#toDoModal"),container=modal.locator(".task-time-picker");
   await modal.locator(".task-schedule-summary button").click();await container.waitFor({state:"visible"});
   const settled=()=>p.waitForFunction(()=>!document.querySelector(".time-picker-responsive-enter-active,.time-picker-responsive-leave-active,.time-picker-reveal-enter-active,.time-picker-reveal-leave-active"));
   const time=container.locator("#task-time-field"),more=container.locator(".task-time-more");
   for(const [kind,trigger,selector] of [["picker",time,".time-picker-responsive"],["presets",more,".time-picker-disclosure:not(.time-picker-responsive)"]]){
    const panel=container.locator(selector);
    await trigger.scrollIntoViewIfNeeded();await trigger.click();await settled();await panel.waitFor({state:"visible"});await p.waitForTimeout(420);
    const full=await panel.evaluate(el=>el.getBoundingClientRect().height);assert.ok(full>35);
    if(kind==="picker"){const input=panel.locator("input");await input.fill("23:59");await trigger.click();await settled();await trigger.click();await settled();await p.waitForTimeout(420);assert.equal(await panel.locator("input").inputValue(),"","ordinary cancellation must discard unapplied time");}
    for(const reverse of ["reopen","reclose"]){
     const wantOpen=reverse==="reopen";
     if((await trigger.getAttribute("aria-expanded")==="true")!==wantOpen){await trigger.click();await settled();await p.waitForTimeout(420);}
     let rec=null;
     for(let attempt=1;attempt<=10;attempt++){
      if(kind==="picker"&&wantOpen)await panel.locator("input").fill("23:59");
      await trigger.scrollIntoViewIfNeeded();
      const box=await trigger.boundingBox();const pos={x:box.x+box.width/2,y:box.y+box.height/2},h=await trigger.elementHandle(),c=await container.elementHandle();
      await p.evaluate(({c,h,selector,full})=>{
       window._timeTrace=null;
       const snap=()=>{const el=c.querySelector(selector);return {height:el?.getBoundingClientRect().height||0,panels:c.querySelectorAll(selector).length,inert:el?.inert??null,expanded:h.getAttribute("aria-expanded"),time:performance.now()};};
       let clicks=0;const preFrames=[];window._timeHandler=e=>{if(!e.isTrusted||!h.contains(e.target))return;if(++clicks===1){const watch=()=>{if(clicks!==1)return;preFrames.push(snap());requestAnimationFrame(watch);};requestAnimationFrame(watch);return;}document.removeEventListener("click",window._timeHandler,true);const before=snap(),original=c.querySelector(selector),frames=[];window._timeTrace={before,frames,preFrames,full};const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}frames.push({...snap(),sameNode:c.querySelector(selector)===original});if(frames.length<28)requestAnimationFrame(frame);else window._timeTrace.done=true;};requestAnimationFrame(frame);};document.addEventListener("click",window._timeHandler,true);
      },{c,h,selector,full});
      await p.mouse.click(pos.x,pos.y);
      // Send two real clicks with a short varied spacing; only the browser's
      // capture-time measured interior height decides whether a sample counts.
      // Avoid polling frames and then losing the interior to driver latency.
      const delay=[25,45,65,85,105,125,145,165,0,10][attempt-1];if(delay)await p.waitForTimeout(delay);
      await p.mouse.click(pos.x,pos.y);
      await p.waitForFunction(()=>window._timeTrace?.done,{},{timeout:3000});rec=await p.evaluate(()=>window._timeTrace);await settled();
      assert.equal(await trigger.getAttribute("aria-expanded"),String(wantOpen));
      const actual=rec.before.height>full*.15&&rec.before.height<full*.92;
      console.log("TIME REVERSAL SAMPLE",engine,width,kind,reverse,attempt,JSON.stringify({delay,actual,...rec}));
      if(actual)break;rec=null;await p.waitForTimeout(420);
     }
     assert.ok(rec,"need trusted click during animation");
     const {before,frames}=rec,first=frames[0],last=frames.at(-1),gap=first.height-before.height;
     const stateOK=last.expanded===String(wantOpen)&&(wantOpen?last.height>full*.95&&!last.inert:last.height===0);
     // A throttled runner can skip several paint opportunities between the
     // actual click and first measured frame. Bound the physical delta by
     // elapsed frame time, while identity and a nonzero reopen stay strict.
     const elapsed=first.time-before.time,frameAllowance=Math.min(1,.45*Math.max(1,Math.ceil(elapsed/18)));
     const early=[before,...frames.slice(0,5)];const dip=early.slice(1).some((f,i)=>wantOpen?f.height+Math.max(3,full*.04)<early[i].height:f.height-Math.max(3,full*.04)>early[i].height);const noJump=frames.every(f=>f.panels<=1)&&Math.abs(gap)<=full*.45&&(wantOpen?first.height>0&&frames.every(f=>f.sameNode):first.sameNode)&&!dip;
     results.push({width,kind,reverse,before:before.height,first:first.height,final:last.height,full,gap,elapsed,stateOK,noJump,dip,early:early.map(f=>({height:f.height,time:f.time}))});
     assert.ok(stateOK,"final disclosure state");assert.match(await time.innerText(),/--:--/);
     if(kind==="picker"&&wantOpen)assert.equal(await panel.locator("input").inputValue(),"","reopening after cancellation must discard unapplied time");
     await p.waitForTimeout(420);
    }
   }
   const picker=container.locator(".time-picker-responsive"),manual=picker.locator("input");
   // A confirmed time survives normal cancellation, resize and reduced motion.
   await time.click();await settled();await p.waitForTimeout(420);await manual.fill("12:34");await manual.press("Enter");await settled();await picker.waitFor({state:"detached"});
   assert.match(await time.innerText(),/12:34/);await p.waitForFunction(el=>document.activeElement===el,await time.elementHandle());
   await time.click();await settled();await p.waitForTimeout(420);assert.equal(await manual.inputValue(),"12:34");
   assert.deepEqual(await picker.locator('[aria-selected="true"]').allTextContents(),["12","34"]);
   await manual.fill("13:45");await manual.focus();
   await p.setViewportSize({width:700,height:420});await p.waitForTimeout(220);
   assert.equal(await manual.inputValue(),"13:45");
   await p.setViewportSize({width,height:800});await p.waitForTimeout(220);assert.equal(await manual.inputValue(),"13:45");
   await manual.press("Escape");await settled();await picker.waitFor({state:"detached"});assert.match(await time.innerText(),/12:34/);
   await p.waitForFunction(el=>document.activeElement===el,await time.elementHandle());
   await p.emulateMedia({reducedMotion:"reduce"});await p.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
   await time.click();await settled();assert.equal(await manual.inputValue(),"12:34");assert.equal(await picker.evaluate(el=>el.inert),false);
   await manual.fill("29:99");await manual.press("Enter");await picker.locator('[role="alert"]').waitFor();
   await manual.press("Escape");await settled();await picker.waitFor({state:"detached"});assert.match(await time.innerText(),/12:34/);
   await more.click();await settled();const presets=container.locator("#task-time-field-presets");
   await presets.getByRole("button",{name:"15:00",exact:true}).click();await settled();await presets.waitFor({state:"hidden"});assert.match(await time.innerText(),/15:00/);
   await time.click();await settled();assert.equal(await manual.inputValue(),"15:00");await time.click();await settled();await picker.waitFor({state:"detached"});
   await modal.locator(".task-time-clear").click();await p.waitForFunction(el=>document.activeElement===el,await time.elementHandle());assert.match(await time.innerText(),/--:--/);
   console.log("TIME DISCLOSURE EDIT AND REDUCED PASS",engine,width);
   assert.deepEqual(errors,[]);if(isolatedPreview){assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);assert.ok(!(await p.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name))).includes("weekToDo"));}
  }finally{await ctx.close();}
 }
 const desktop=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
  const p=await desktop.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(url);
  if(!isolatedPreview){const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
  const day=p.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")});
  await day.locator(".new-todo-input").fill("Desktop time reversal marker");await day.locator(".new-todo-input").press("Enter");
  await day.locator(".inline-todo-item").filter({hasText:"Desktop time reversal marker"}).locator(".inline-task-details").click();
  const modal=p.locator("#toDoModal"),container=modal.locator(".task-time-picker"),time=container.locator("#task-time-field"),picker=container.locator(".time-picker-responsive");
  await time.waitFor();assert.equal(await container.evaluate(el=>el.classList.contains("task-time-compact")),false);await p.waitForTimeout(350);
  const settled=()=>p.waitForFunction(()=>!document.querySelector(".time-picker-responsive-enter-active,.time-picker-responsive-leave-active"));
  await time.click();await settled();await picker.locator("input").fill("23:59");
  for(const reverse of ["reopen","reclose"]){
   const wantOpen=reverse==="reopen";if((await time.getAttribute("aria-expanded")==="true")!==wantOpen){await time.click();await settled();}
   let rec=null;
   for(let attempt=1;attempt<=7;attempt++){
    await time.scrollIntoViewIfNeeded();const h=await time.elementHandle(),c=await container.elementHandle(),pos=await time.boundingBox();
    await p.evaluate(({h,c})=>{
     window._deskTimeTrace=null;const snap=()=>{const el=c.querySelector(".time-picker-responsive");return {opacity:el?parseFloat(getComputedStyle(el).opacity):0,height:el?.getBoundingClientRect().height||0,expanded:h.getAttribute("aria-expanded"),inert:el?.inert??null};};
     let clicks=0;window._deskTimeHandler=e=>{if(!e.isTrusted||!h.contains(e.target)||++clicks!==2)return;document.removeEventListener("click",window._deskTimeHandler,true);const original=c.querySelector(".time-picker-responsive"),before=snap(),frames=[];window._deskTimeTrace={before,frames};const frame=()=>{if(frames.length===1){const until=performance.now()+85;while(performance.now()<until){}}frames.push({...snap(),sameNode:c.querySelector(".time-picker-responsive")===original});if(frames.length<22)requestAnimationFrame(frame);else window._deskTimeTrace.done=true;};requestAnimationFrame(frame);};document.addEventListener("click",window._deskTimeHandler,true);
    },{h,c});
    await p.mouse.click(pos.x+pos.width/2,pos.y+pos.height/2);
    const delay=[18,0,9,30,45,65,80][attempt-1];if(delay)await p.waitForTimeout(delay);
    await p.mouse.click(pos.x+pos.width/2,pos.y+pos.height/2);
    await p.waitForFunction(()=>window._deskTimeTrace?.done,{},{timeout:3000});rec=await p.evaluate(()=>window._deskTimeTrace);await settled();
    assert.equal(await time.getAttribute("aria-expanded"),String(wantOpen));
    const actual=rec.before.opacity>.13&&rec.before.opacity<.92;console.log("DESKTOP TIME REVERSAL SAMPLE",engine,reverse,attempt,JSON.stringify({actual,delay,...rec}));
    if(actual)break;rec=null;
   }
   assert.ok(rec,"need trusted desktop reversal during opacity animation");const first=rec.frames[0],last=rec.frames.at(-1);
   assert.ok(wantOpen?first.sameNode&&first.opacity>0&&rec.frames.every(f=>f.sameNode)&&last.opacity===1&&!last.inert:first.sameNode&&last.opacity===0&&last.height===0);const trace=[rec.before,...rec.frames.slice(0,5)];assert.ok(!trace.slice(1).some((f,i)=>wantOpen?f.opacity+.05<trace[i].opacity:f.opacity-.05>trace[i].opacity),"desktop opacity must continue toward requested state");
   if(wantOpen)assert.equal(await picker.locator("input").inputValue(),"");
   else await picker.waitFor({state:"detached"});assert.match(await time.innerText(),/--:--/);
  }
  await time.click();await settled();await picker.locator("input").fill("08:15");await picker.locator("input").press("Enter");await settled();await picker.waitFor({state:"detached"});assert.match(await time.innerText(),/08:15/);
  await time.click();await settled();assert.equal(await picker.locator("input").inputValue(),"08:15");await picker.locator("input").press("Escape");await settled();await picker.waitFor({state:"detached"});assert.match(await time.innerText(),/08:15/);
  assert.deepEqual(errors,[]);if(isolatedPreview){assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);assert.ok(!(await p.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name))).includes("weekToDo"));}
  console.log("DESKTOP TIME REVERSAL PASS",engine);
 }finally{await desktop.close();}
 console.log("TIME REVERSAL RESULT",engine,JSON.stringify(results));assert.deepEqual(results.filter(f=>!f.noJump),[],"time disclosure must reverse without jump");
}
module.exports={reviewTimeDisclosureReversal};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewTimeDisclosureReversal(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
