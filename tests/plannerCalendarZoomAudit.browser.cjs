const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=page.locator(".desktop-planner"),settings=page.locator("#configModal"),rail=planner.locator(".side-bar");
   const day=planner.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
   await day.locator(".new-todo-input").fill("Calendar zoom audit task");await day.locator(".new-todo-input").press("Enter");await day.getByText("Calendar zoom audit task",{exact:true}).waitFor();
   const detail=page.locator("#toDoModal");
   async function audit(popup,label){
    await popup.waitFor({state:"visible"});await page.waitForTimeout(180);
    const result=await popup.evaluate(el=>{
     const r=el.getBoundingClientRect(),b=el.closest(".modal-body"),br=b?.getBoundingClientRect(),
       bottom=Math.min(innerHeight,br?.bottom??innerHeight),top=Math.max(0,br?.top??0);
     const cs=getComputedStyle(el),foot=el.querySelector(".planner-date-footer button:last-child");
     const snapshot=()=>{const f=foot.getBoundingClientRect(),x=(f.left+f.right)/2,y=(f.top+f.bottom)/2;return {x,y,hit:foot.contains(document.elementFromPoint(x,y))}};
     const before=snapshot();el.scrollTop=el.scrollHeight;const after=snapshot();
     return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,allowedTop:top,allowedBottom:bottom,vw:innerWidth,vh:innerHeight,cssZoom:cs.zoom,offset:el.style.getPropertyValue("--cal-fit-offset"),heightLimit:el.style.getPropertyValue("--cal-fit-height"),scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,footerBefore:before,footerAfter:after};
    });
    console.log("CALENDAR ZOOM AUDIT",engine,label,JSON.stringify(result));
    const pass=result.left>=-1&&result.right<=result.vw+1&&result.top>=result.allowedTop-1&&result.bottom<=result.allowedBottom+1&&result.footerAfter.hit;
    if(!pass)console.error("CALENDAR ZOOM BOUNDS FAIL",engine,label);
    return pass;
   }
   let bad=0;
   for(const zoom of [100,160,200]){
    await rail.locator('[data-bs-target="#configModal"]').click();await settings.waitFor({state:"visible"});await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
    await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassClear");
    await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
    await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
    await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
    await rail.locator(".planner-date-trigger").click();if(!await audit(page.locator("#sidebar-date-popup"),zoom+" rail"))bad++;
    await page.keyboard.press("Escape");await page.locator("#sidebar-date-popup").waitFor({state:"hidden"});
    const dots=day.getByRole("button",{name:"Details for Calendar zoom audit task",exact:true});await dots.focus();await page.keyboard.press("Enter");await detail.waitFor({state:"visible"});
    await detail.locator(".todo-list-selector .planner-date-trigger").click();if(!await audit(detail.locator("#task-date-popup"),zoom+" detail"))bad++;
    await page.keyboard.press("Escape");await detail.locator("#task-date-popup").waitFor({state:"hidden"});
    await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
   }
   assert.deepEqual(errors,[]);console.log("CALENDAR ZOOM SUMMARY",engine,bad);if(bad)process.exitCode=1;
  }finally{await ctx.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
