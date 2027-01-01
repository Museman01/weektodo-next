const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  const ctx=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1.5,locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const planner=page.locator(".desktop-planner"),settings=page.locator("#configModal");
  async function center(button,label){
   await button.waitFor({state:"visible"});
   const actual=await button.evaluate(el=>{const r=el.getBoundingClientRect(),i=el.querySelector("i"),g=i.getBoundingClientRect();const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
    return {dx:(g.left+g.right-r.left-r.right)/2,dy:(g.top+g.bottom-r.top-r.bottom)/2,hit:el.contains(document.elementFromPoint(x,y)),width:r.width,height:r.height}});
   console.log("CENTER",engine,label,JSON.stringify(actual));
   assert.ok(Math.abs(actual.dx)<=1.75&&Math.abs(actual.dy)<=1.75&&actual.hit,label+" "+JSON.stringify(actual));
  }
  const day=planner.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
  await day.locator(".new-todo-input").fill("Zoom alignment task");await day.locator(".new-todo-input").press("Enter");await day.getByText("Zoom alignment task",{exact:true}).waitFor();
  const open=async()=>{await planner.locator('.side-bar [data-bs-target="#configModal"]').click();await settings.waitFor({state:"visible"});await settings.locator("#config-display-tab").click();};
  for(const theme of ["walnut","glassAmber"]){
   for(const zoom of [100,160,200]){
    await open();
    const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
    const card=settings.locator('.choice-card[data-week-background="'+theme+'"]');await card.click();
    await page.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,theme);
    const mode=settings.locator("#setting-darkTheme");if(!await mode.isChecked())await mode.click();
    const scale=settings.locator("#setting-zoom");await scale.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
    await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
    await center(settings.locator(".settings-close"),theme+" "+zoom+" settings");
    await settings.locator("#config-general-tab").click();await settings.getByRole("button",{name:"About",exact:true}).click();
    const about=page.locator("#aboutModal");await center(about.locator(".about-close"),theme+" "+zoom+" about");await about.locator(".about-close").click();await about.waitFor({state:"hidden"});
    await day.getByRole("button",{name:"Details for Zoom alignment task",exact:true}).click();
    const detail=page.locator("#toDoModal");await center(detail.locator(".task-details-close"),theme+" "+zoom+" details");await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    await planner.locator('.side-bar [data-bs-target="#RecurrentEventsModal"]').click();
    const manager=page.locator("#RecurrentEventsModal");await center(manager.locator(".recurring-close"),theme+" "+zoom+" manager");await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
   }
  }
  assert.deepEqual(errors,[]);console.log("CLOSE ALIGNMENT ZOOM PASS",engine);
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
