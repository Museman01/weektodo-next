const assert=require("node:assert/strict");
async function reviewRepeatZoom(browser,engine,options={}){
  const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const failures=[],errors=[];
  try{
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    await p.locator(".desktop-planner").waitFor();
    const w=p.locator("#welcomeModal");
    if(!options.isolatedPreview||await w.isVisible()){
      await w.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
      await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    }
    await p.locator(".desktop-planner .new-todo-input").first().waitFor();
    const planner=p.locator(".desktop-planner"),day=planner.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input");
    const settings=p.locator("#configModal"),rail=planner.locator(".side-bar"),modal=p.locator("#toDoModal"),form=modal.locator(".repeating-event-dropdown"),date=modal.locator("#repeat-until-date-dialog");
    const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
    await settle();
    const report=async(locator,label)=>{
      await locator.waitFor({state:"visible"});
      if(label.includes("no-preference"))await locator.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const state=await locator.evaluate(el=>{
        const r=el.getBoundingClientRect(),css=getComputedStyle(el),focus=document.activeElement;
        const item=n=>{const b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;return {text:n.id||n.textContent.trim().slice(0,30),top:b.top,bottom:b.bottom,left:b.left,right:b.right,visible:x>=0&&x<=innerWidth&&y>=0&&y<=innerHeight&&n.contains(document.elementFromPoint(x,y))}};
        return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,zoom:el.currentCSSZoom,viewport:[innerWidth,innerHeight],scroll:el.scrollTop,client:el.clientHeight,height:el.scrollHeight,max:css.maxHeight,position:css.position,focus:el.contains(focus)?item(focus):null,
          margin:[css.marginLeft,css.marginTop],scale:css.scale,translate:css.translate,
          fitOffset:[el.style.getPropertyValue("--repeat-fit-x"),el.style.getPropertyValue("--repeat-fit-y")],
          drawer:el.closest("#toDoModal")?{translate:getComputedStyle(el.closest("#toDoModal")).translate,animations:el.closest("#toDoModal").getAnimations().map(a=>({state:a.playState,time:a.currentTime}))}:null};
      });
      const fit=state.left>=-1&&state.right<=state.viewport[0]+1&&state.top>=-1&&state.bottom<=state.viewport[1]+1;
      console.log("REPEAT ZOOM GEOMETRY",engine,label,JSON.stringify({fit,...state}));
      if(!fit)failures.push({label,kind:"geometry",state});
      return state;
    };
    const hit=async(loc,label)=>{
      await loc.scrollIntoViewIfNeeded();
      const s=await loc.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,hit=document.elementFromPoint(x,y);return {x,y,hit:n.contains(hit),obstruction:hit?.className,zoom:n.currentCSSZoom}});
      console.log("REPEAT ZOOM HIT",engine,label,JSON.stringify(s));if(!s.hit)failures.push({label,kind:"hit",s});
      return s.hit;
    };
    const select=async(id,label,tag)=>{
       const trigger=form.locator("#"+id);
       if(!await hit(trigger,tag+" trigger"))await trigger.focus();
       await trigger.press("Enter");const option=form.getByRole("option",{name:label,exact:true});
       await option.waitFor();
       if(await hit(option,tag+" option"))await option.click();
       else {await option.focus();await option.press("Enter");}
       await option.waitFor({state:"hidden"});
    };
    for(const [zoom,height,motion] of [[100,840,"reduce"],[160,840,"reduce"],[200,840,"reduce"],[200,700,"reduce"],[200,840,"no-preference"],[200,700,"no-preference"]]){
      const label=zoom+"% "+height+" "+motion;
      await p.emulateMedia({reducedMotion:motion});
      await p.setViewportSize({width:1920,height:840});
      await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
      const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
      await settings.locator('.choice-card[data-week-background="glassClear"]').click();await p.locator('#app-container[data-week-background="glassClear"]').waitFor();
      await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
      await p.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
      await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();await p.setViewportSize({width:1920,height});
      const title="Repeat zoom "+label;
      await entry.fill(title);await entry.press("Enter");await day.getByText(title,{exact:true}).waitFor();
      const dots=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
      await dots.focus();await p.keyboard.press("Enter");await modal.waitFor({state:"visible"});
      await modal.locator("#reDropDown").click();await form.locator(":scope.show").waitFor();
      await report(form,label+" initial");
      await select("task-repeat-frequency","Days of Month",label+" frequency");
      await form.locator(".day-of-month").fill("3,17,-1");
      await select("task-repeat-end","Until Date",label+" end");
      await report(form,label+" expanded");
      const trigger=form.locator("#repeat-until-date-trigger");
      if(await hit(trigger,label+" date trigger"))await trigger.click();else await trigger.press("Enter");
      await date.waitFor();await report(date,label+" date initial");
      const input=date.locator("#repeat-until-date-input");
      await hit(date.locator(".date-field-close"),label+" close");
      await hit(input,label+" manual input");await input.fill("2032-03-15");
      const cal=date.locator(".planner-date-popover"),selected=cal.locator('[data-day="2032-3-15"]');
      await selected.waitFor();await selected.evaluate(el=>el.focus({preventScroll:true}));
      await p.keyboard.press("ArrowRight");
      await p.waitForFunction(()=>document.activeElement?.dataset.day==="2032-3-16");
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const focus=await date.evaluate(el=>{const r=el.getBoundingClientRect(),n=document.activeElement,b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;return {day:n.dataset.day,within:b.top>=r.top-1&&b.bottom<=r.bottom+1,hit:n.contains(document.elementFromPoint(x,y)),top:b.top,bottom:b.bottom,dialogTop:r.top,dialogBottom:r.bottom,scroll:el.scrollTop};});
      console.log("REPEAT ZOOM FOCUSED DAY",engine,label,JSON.stringify(focus));
      if(!focus.within||!focus.hit)failures.push({label,kind:"keyboard day",focus});
      const footer=cal.locator(".planner-date-footer button").last();
      await footer.evaluate(el=>el.focus({preventScroll:true}));
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const footFocus=await footer.evaluate(el=>{const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;return {focused:document.activeElement===el,hit:el.contains(document.elementFromPoint(x,y)),top:b.top,bottom:b.bottom}});
      console.log("REPEAT ZOOM FOOTER FOCUS",engine,label,JSON.stringify(footFocus));
      if(!footFocus.focused||!footFocus.hit)failures.push({label,kind:"keyboard footer",footFocus});
      if(await hit(footer,label+" footer")){
        const tomorrow=await p.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+1);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")});
        await footer.click();await date.waitFor({state:"hidden"});
        await p.waitForFunction(()=>!document.querySelector("#repeat-until-date-dialog")?.open);
        assert.equal(await trigger.getAttribute("data-selected-value"),tomorrow);
        await trigger.click();await date.waitFor();await input.fill("2032-03-15");
      }
      const done=date.locator(".date-field-done");
      if(await hit(done,label+" date done"))await done.click();else {await input.focus();await input.press("Enter");}
      await date.waitFor({state:"hidden"});
      assert.equal(await trigger.getAttribute("data-selected-value"),"2032-03-15");
      await hit(form.getByRole("button",{name:"Done",exact:true}),label+" recurrence done");
      await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});await settle();
      // The recurrence draft has been cancelled, not committed.
      await day.getByText(title,{exact:true}).waitFor();
    }
    if(options.isolatedPreview){
      const isolation=await p.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
      assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);
      assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
      assert.ok(!isolation.dbs.includes("weekToDo"));
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(failures,[],"recurring dropdown and nested date dialog must stay visible and interactive at desktop zoom");
    console.log("REPEAT ZOOM PASS",engine);
  }finally{await ctx.close()}
}
module.exports={reviewRepeatZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewRepeatZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
