const assert=require("node:assert/strict");
async function reviewQuickEditorReversal(browser,engine,{url=process.env.PREVIEW_URL||"http://127.0.0.1:8765/",isolatedPreview=false}={}){
 const results=[];
 for(const width of [320,390,1440]){
  const mobile=width<700,ctx=await browser.newContext({viewport:{width,height:mobile?820:900},locale:"en-US",...(engine==="chromium"?{isMobile:mobile}:{}),hasTouch:mobile,serviceWorkers:"block",reducedMotion:"no-preference"});
  try{
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(url);
   if(!isolatedPreview){const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});}
   if(mobile)await p.locator(".phone-planner .phone-add").click();else await p.keyboard.press("Control+Shift+Enter");
   const form=p.locator(".quick-add"),title=form.locator("#quick-add-title"),slot=form.locator(".quick-add-editor-slot");await form.waitFor();await title.fill("Quick editor draft continuity");await p.waitForTimeout(400);
   const date=form.locator(".quick-add-chip").nth(0).locator("button").first(),time=form.locator(".quick-add-chip").nth(1).locator("button").first();
   const settled=()=>p.waitForFunction(()=>{const slot=document.querySelector(".quick-add[open] .quick-add-editor-slot");return slot&&!slot.getAnimations().some(a=>a.playState==="running")&&!slot.querySelector(".quick-editor-enter-active,.quick-editor-leave-active");});
   for(const [kind,trigger] of [["date",date],["time",time]]){
    await trigger.press("Enter");await settled();let full=await slot.evaluate(el=>el.getBoundingClientRect().height);assert.ok(full>100);
    const initialHeading=kind==="date"?await slot.locator(".planner-date-heading").innerText():null;
    for(const reverse of ["reopen","reclose"]){
     const wantOpen=reverse==="reopen";
     if((await trigger.getAttribute("aria-expanded")==="true")!==wantOpen){await trigger.press("Enter");await settled();}
     let rec=null;
     for(let attempt=1;attempt<=8;attempt++){
      if(wantOpen){if(kind==="date"){await slot.locator(".planner-date-header button").last().click();await p.waitForTimeout(260);assert.notEqual(await slot.locator(".planner-date-heading").innerText(),initialHeading);}else await slot.locator("#quick-add-time-editor-manual").fill("23:59");}
      await trigger.focus();
      const h=await trigger.elementHandle(),s=await slot.elementHandle();
      await p.evaluate(({h,s,full})=>{
       window._qeTrace=null;let count=0;const pre=[];
       const snap=()=>{const rect=s.getBoundingClientRect(),children=[...s.querySelectorAll(":scope > .quick-add-editor-content")];return {height:rect.height,total:children.length,visibleOpacity:Math.max(0,...children.map(el=>Number(getComputedStyle(el).opacity))),surfaceOpacity:Math.max(0,...children.map(el=>{const surface=el.querySelector(".planner-date-popover--inline,.quick-time");return surface&&surface.getClientRects().length?Number(getComputedStyle(el).opacity)*Number(getComputedStyle(surface).opacity):0;})),live:children.filter(el=>!el.inert).length,expanded:h.getAttribute("aria-expanded"),time:performance.now()};};
       const listen=e=>{if(!e.isTrusted||!h.contains(e.target))return;if(++count===1){const frame=()=>{if(count!==1)return;pre.push(snap());requestAnimationFrame(frame);};requestAnimationFrame(frame);return;}document.removeEventListener("click",listen,true);const before=snap(),original=s.querySelector(".quick-add-editor-content"),frames=[];window._qeTrace={before,frames,pre,full};const frame=()=>{frames.push({...snap(),sameNode:s.querySelector(".quick-add-editor-content")===original});if(frames.length<28)requestAnimationFrame(frame);else window._qeTrace.done=true;};requestAnimationFrame(frame);};
       document.addEventListener("click",listen,true);
      },{h,s,full});
      await trigger.press("Enter");
      const delay=[45,20,65,85,105,125,145,0][attempt-1];if(delay)await p.waitForTimeout(delay);
      await trigger.press("Enter");
      await p.waitForFunction(()=>window._qeTrace?.done,{},{timeout:4000});rec=await p.evaluate(()=>window._qeTrace);await settled();
      assert.equal(await trigger.getAttribute("aria-expanded"),String(wantOpen));const b=rec.before;
      const actual=b.height>full*.12&&b.height<full*.93&&b.surfaceOpacity>.15;
      console.log("QUICK EDITOR SAMPLE",engine,width,kind,reverse,attempt,JSON.stringify({actual,delay,...rec}));
      if(actual)break;rec=null;
     }
     assert.ok(rec,"need actual mid-animation reversal");
     const {before,frames}=rec,first=frames[0],last=frames.at(-1);
     const stateOK=last.expanded===String(wantOpen)&&(wantOpen?last.height>full*.95&&last.live===1:last.height===0&&last.live===0);
     // A positive-height panel must not become entirely blank if the user
     // reversed while the previous content was still clearly visible.
     const blank=wantOpen&&frames.slice(0,3).some(f=>f.height>full*.12&&f.surfaceOpacity<.03);
     const jump=wantOpen&&first.height===0;
     results.push({width,kind,reverse,before:before.height,first:first.height,beforeOpacity:before.visibleOpacity,firstOpacity:first.visibleOpacity,firstSurface:first.surfaceOpacity,beforeSurface:before.surfaceOpacity,firstElapsed:first.time-before.time,sameNode:first.sameNode,stateOK,blank,jump});
     assert.ok(stateOK);assert.equal(await title.inputValue(),"Quick editor draft continuity");
     if(wantOpen){if(kind==="date")assert.equal(await slot.locator(".planner-date-heading").innerText(),initialHeading);else assert.equal(await slot.locator("#quick-add-time-editor-manual").inputValue(),"");}
     else await slot.locator(".quick-add-editor-content").waitFor({state:"detached"});
    }
    if(await trigger.getAttribute("aria-expanded")==="true"){await trigger.press("Enter");await settled();}
   }
   await date.press("Enter");await settled();await time.press("Enter");await settled();
   assert.equal(await date.getAttribute("aria-expanded"),"false");assert.equal(await time.getAttribute("aria-expanded"),"true");
   const manual=form.locator("#quick-add-time-editor-manual");await manual.fill("23:59");await manual.press("Escape");await settled();assert.equal(await time.getAttribute("aria-expanded"),"false");assert.ok(await time.evaluate(el=>document.activeElement===el));
   await time.press("Enter");await settled();assert.equal(await manual.inputValue(),"");await manual.fill("12:34");await manual.press("Enter");await settled();assert.match(await time.innerText(),/12:34/);
   assert.equal(await title.inputValue(),"Quick editor draft continuity");
   await p.emulateMedia({reducedMotion:"reduce"});await p.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
   await date.press("Enter");await settled();assert.equal(await slot.locator(".quick-add-editor-content").count(),1);
   await time.press("Enter");await settled();assert.equal(await slot.locator(".quick-add-editor-content").count(),1);assert.equal(await manual.inputValue(),"12:34");
   await manual.fill("23:59");await time.press("Enter");await settled();await slot.locator(".quick-add-editor-content").waitFor({state:"detached"});
   await time.press("Enter");await settled();assert.equal(await manual.inputValue(),"12:34");
   await date.press("Enter");await settled();await slot.locator(".planner-date-footer").getByRole("button",{name:"Today",exact:true}).click();await settled();await slot.locator(".quick-add-editor-content").waitFor({state:"detached"});assert.match(await time.innerText(),/12:34/);
   await form.locator(".quick-add-chip").nth(0).locator(".quick-add-chip-clear").click();await form.locator(".quick-add-chip").nth(1).locator(".quick-add-chip-clear").click();
   assert.equal(await title.inputValue(),"Quick editor draft continuity");assert.deepEqual(errors,[]);
   console.log("QUICK EDITOR REDUCED, CANCEL AND COMMIT PASS",engine,width);
   console.log("QUICK EDITOR DRAFT FOCUS PASS",engine,width);
  }finally{await ctx.close();}
 }
 console.log("QUICK EDITOR REVERSAL RESULT",engine,JSON.stringify(results));assert.deepEqual(results.filter(x=>x.blank||x.jump||(x.reverse==='reopen'&&!x.sameNode)),[],"reversal must not flash blank or jump to zero");
}
module.exports={reviewQuickEditorReversal};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewQuickEditorReversal(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
