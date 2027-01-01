const assert=require("node:assert/strict");
async function reviewSelectZoom(browser,engine){
 const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
 try{
  const page=await ctx.newPage(),errors=[],fail=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const planner=page.locator(".desktop-planner"),settings=page.locator("#configModal"),rail=planner.locator(".side-bar");
  const day=planner.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
  for(let i=0;i<8;i++){
   await rail.locator(".rail-new-list").click();
   const editor=planner.locator(".custom-todo-input:visible");await editor.fill("Destination Audit "+i);await editor.press("Enter");await editor.waitFor({state:"hidden"});
  }
  await day.locator(".new-todo-input").fill("Select zoom audit task");await day.locator(".new-todo-input").press("Enter");await day.getByText("Select zoom audit task",{exact:true}).waitFor();
  async function review(trigger,label){
   await trigger.scrollIntoViewIfNeeded();await trigger.click();
   const list=page.locator("#"+await trigger.getAttribute("id")+"-options");
   if(!await list.isVisible()){fail.push({label,reason:"list did not open"});return;}
   await page.waitForTimeout(180);
   await page.keyboard.press("End");
   const result=await list.evaluate(el=>{
    const r=el.getBoundingClientRect(),root=el.parentElement,b=root.closest(".settings-content, .welcome-step-content, .modal-body, dialog"),br=b?.getBoundingClientRect();
    const end=el.lastElementChild,f=end.getBoundingClientRect(),x=(f.left+f.right)/2,y=(f.top+f.bottom)/2;
    return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,boundTop:Math.max(0,br?.top??0),boundBottom:Math.min(innerHeight,br?.bottom??innerHeight),screenWidth:innerWidth,cap:el.style.getPropertyValue("--picker-cap"),zoom:root.currentCSSZoom,active:document.activeElement===end,lastHit:end.contains(document.elementFromPoint(x,y)),lastRect:{x,y},scroll:el.scrollTop,client:el.clientHeight};
   });
   console.log("SELECT ZOOM AUDIT",engine,label,JSON.stringify(result));
   if(!(result.top>=result.boundTop-1&&result.bottom<=result.boundBottom+1&&result.left>=-1&&result.right<=result.screenWidth+1&&result.lastHit&&result.active))fail.push({label,result});
   await page.keyboard.press("Escape");await list.waitFor({state:"hidden"});
  }
  for(const [zoom,height] of [[100,840],[160,840],[200,840],[200,700],[100,420]]){
   await page.setViewportSize({width:1920,height:840});
   await rail.locator('[data-bs-target="#configModal"]').click();await settings.waitFor({state:"visible"});await settings.locator("#config-display-tab").click();
   const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassClear");
   await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
   await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
   await page.setViewportSize({width:1920,height});
   await review(settings.locator("#ui-font"),zoom+" "+height+" font");
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   const dots=day.getByRole("button",{name:"Details for Select zoom audit task",exact:true});await dots.focus();await page.keyboard.press("Enter");
   const modal=page.locator("#toDoModal");await modal.waitFor({state:"visible"});
   await review(modal.locator("#task-destination"),zoom+" "+height+" destination");
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   await day.getByText("Select zoom audit task",{exact:true}).waitFor();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(fail,[],"dropdowns must fit and preserve pointer and keyboard access");console.log("SELECT ZOOM PASS",engine);
 }finally{await ctx.close()}
}
module.exports={reviewSelectZoom};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewSelectZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}
