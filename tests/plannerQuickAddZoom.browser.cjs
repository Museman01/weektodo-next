const assert=require("node:assert/strict");
async function reviewQuickAddZoom(browser,engine,options={}){
 const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
 try{
  const page=await ctx.newPage(),errors=[],fail=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  await page.locator(".desktop-planner").waitFor();
  const welcome=page.locator("#welcomeModal");
  if(!options.isolatedPreview||await welcome.isVisible()){
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  }
  await page.locator(".desktop-planner .new-todo-input").first().waitFor();
  const rail=page.locator(".desktop-planner .side-bar"),settings=page.locator("#configModal"),quick=page.locator(".quick-add"),title=quick.locator("#quick-add-title");
  await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
  const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.locator('#app-container[data-week-background="glassClear"]').waitFor();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  const audit=async(kind,zoom,height)=>{
    const m=await quick.evaluate((el,kind)=>{
      const r=el.getBoundingClientRect(),rect=n=>{const q=n?.getBoundingClientRect();if(!q)return null;const x=q.left+q.width/2,y=q.top+q.height/2;return {top:q.top,bottom:q.bottom,left:q.left,right:q.right,hit:n.contains(document.elementFromPoint(x,y))};};
      el.scrollTop=0;
      const top=rect(el.querySelector(".quick-add-close"));
      el.scrollTop=el.scrollHeight;
      const bottom=rect(el.querySelector(".quick-add-submit")),calendar=kind==="date"?rect(el.querySelector(".planner-date-footer button:last-child")):null,timeApply=kind==="time"?rect(el.querySelector(".time-footer button")):null;
      const original=el.scrollTop;el.scrollTop=0;
      return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,zoom:el.currentCSSZoom,scroll:original,client:el.clientHeight,scrollHeight:el.scrollHeight,viewport:innerHeight,header:top,submit:bottom,calendar,timeApply};
    },kind);
    console.log("QUICK ADD ZOOM AUDIT",engine,kind,zoom,height,JSON.stringify(m));
    if(m.top<-1||m.bottom>height+1||!m.header?.hit||!m.submit?.hit)fail.push({kind,zoom,height,m});
  };
  for(const [zoom,height] of [[100,840],[160,840],[200,840],[200,700]]){
   await page.setViewportSize({width:1920,height:840});
   await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
   await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
   await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await page.setViewportSize({width:1920,height});
   await page.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));await page.locator(".desktop-quick-add").click();await quick.waitFor();await title.fill("Quick zoom "+zoom+" "+height);
   await audit("collapsed",zoom,height);
   if(zoom===160||zoom===200){
     await page.emulateMedia({reducedMotion:"no-preference"});
     await quick.locator(".quick-add-chip button").first().click();await quick.locator("#quick-add-date-editor").waitFor();
     const anim=await page.waitForFunction(()=>{const slot=document.querySelector(".quick-add-editor-slot");const a=slot.getAnimations().find(x=>x.effect?.getKeyframes().some(f=>f.height));if(!a)return false;const child=slot.querySelector(".quick-add-editor-content");const z=Number(slot.currentCSSZoom)||1;return {end:parseFloat(a.effect.getKeyframes().at(-1).height),natural:child.getBoundingClientRect().height/z,zoom:z,duration:a.effect.getTiming().duration};}).then(x=>x.jsonValue());
     console.log("QUICK EDITOR HEIGHT",engine,zoom,height,JSON.stringify(anim));if(Math.abs(anim.end-anim.natural)>2)fail.push({kind:"animation units",zoom,height,anim});
     await page.waitForFunction(()=>!document.querySelector(".quick-add-editor-slot").getAnimations().some(a=>a.effect?.getKeyframes().some(f=>f.height)));
     await page.emulateMedia({reducedMotion:"reduce"});
   }else{await quick.locator(".quick-add-chip button").first().click();await quick.locator("#quick-add-date-editor").waitFor();}
   await audit("date",zoom,height);
   // Keep the test's actual date selection through the normal calendar footer.
   const today=quick.locator("#quick-add-date-editor").getByRole("button",{name:"Today",exact:true});
   await today.scrollIntoViewIfNeeded();
   const dayHit=await today.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});console.log("QUICK DATE HIT",engine,zoom,height,dayHit);
   if(dayHit){await today.click();await quick.locator("#quick-add-date-editor").waitFor({state:"hidden"});}
   else {fail.push({kind:"date access",zoom,height});await page.keyboard.press("Escape");await quick.locator("#quick-add-date-editor").waitFor({state:"hidden"});}
   const time=quick.locator(".quick-add-chip button").filter({has:page.locator(".bi-clock")});
   await time.click();await quick.locator("#quick-add-time-editor-manual").waitFor();await quick.locator("#quick-add-time-editor-manual").fill("13:37");
   await audit("time",zoom,height);
   const wheels=quick.locator("#quick-add-time-editor .time-options");
   const wheelState=()=>wheels.evaluateAll(els=>els.map(el=>{const selected=el.querySelector('[aria-selected="true"]'),a=el.getBoundingClientRect(),r=selected.getBoundingClientRect();return {value:selected.textContent,fit:r.top>=a.top-1&&r.bottom<=a.bottom+1,top:r.top,bottom:r.bottom,listTop:a.top,listBottom:a.bottom,scroll:el.scrollTop,zoom:el.currentCSSZoom};}));
   const before=await wheelState();console.log("QUICK TIME WHEELS",engine,zoom,height,JSON.stringify(before));
   if(before.some(x=>!x.fit))fail.push({kind:"wheel",zoom,height,before});
   const hour=wheels.first().locator('[aria-selected="true"]');await hour.focus();await page.keyboard.press("ArrowDown");await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const after=await wheelState();console.log("QUICK TIME KEYBOARD",engine,zoom,height,JSON.stringify(after));
   if(after[0].value!=="14"||after[1].value!=="37"||after.some(x=>!x.fit))fail.push({kind:"wheel keyboard",zoom,height,after});
   await quick.locator("#quick-add-time-editor-manual").focus();await quick.locator("#quick-add-time-editor-manual").press("Enter");await quick.locator("#quick-add-time-editor").waitFor({state:"hidden"});
   assert.equal(await title.inputValue(),"Quick zoom "+zoom+" "+height);
   await page.keyboard.press("Escape");await quick.waitFor({state:"hidden"});
  }
  if(options.isolatedPreview){
      const isolation=await page.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
      assert.equal(isolation.normal,null);
      assert.equal(isolation.preview,true);
      assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
      assert.ok(!isolation.dbs.includes("weekToDo"));
   }
   assert.deepEqual(errors,[]);assert.deepEqual(fail,[],"quick add and its date/time editors must fit and be usable at user zoom");console.log("QUICK ADD ZOOM PASS",engine);
 }finally{await ctx.close();}
}
module.exports={reviewQuickAddZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewQuickAddZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
