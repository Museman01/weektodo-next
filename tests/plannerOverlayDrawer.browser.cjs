const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const desktop=page.locator(".desktop-planner"),today=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=today.locator(".new-todo-input");
  for(const title of ["Keep this task","Second task"]){await entry.fill(title);await entry.press("Enter");await today.getByText(title,{exact:true}).waitFor();}
  const item=today.locator(".inline-todo-item").filter({hasText:"Keep this task"}),dots=item.locator(".inline-task-details"),modal=page.locator("#toDoModal"),active=page.locator("#todo-item-active");
  const geometry=()=>desktop.evaluate(el=>{const box=s=>{const e=el.querySelector(s),r=e.getBoundingClientRect();return [r.x,r.width,e.scrollLeft]};return {planner:el.getBoundingClientRect().width,week:box(".dated-panel .todo-slider"),custom:box(".custom-panel .todo-slider"),columns:[...el.querySelectorAll(".dated-panel .to-do-list-container")].map(e=>e.getBoundingClientRect().width)}});
  const before=await geometry();
  await page.mouse.move(0,0);const b=await dots.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  await modal.waitFor({state:"visible"});assert.ok(await modal.evaluate(el=>el.classList.contains("task-details-panel")));
  assert.deepEqual(await geometry(),before,"drawer must not resize or scroll planner");
  const panel=await modal.boundingBox();assert.ok(panel.x+panel.width>=1439&&panel.x<1440);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.mouse.move(0,0);
  // Enter from the title to reveal the hover overlay, then move to the
  // original right-most three-dot coordinate. No destructive action may take over.
  const title=await item.locator(".task-title-ink").boundingBox();await page.mouse.move(title.x+8,title.y+title.height/2);
  await active.waitFor({state:"visible"});
  assert.equal(await active.locator(".todo-item-remove").count(),0);
  assert.ok(await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest(".todo-item-menu,.inline-task-details")),{x:b.x+b.width/2,y:b.y+b.height/2}));
  await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await modal.waitFor({state:"visible"});assert.deepEqual(await geometry(),before);
  // Delete remains intentionally available in the explicit details menu,
  // not via hover. Do not invoke it here; verify both tasks remain.
  await modal.locator("#btnTaskOptionMenu").click();
  await modal.getByRole("menuitem",{name:"Delete",exact:true}).waitFor();
  await modal.locator("#btnTaskOptionMenu").click();
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await today.getByText("Keep this task",{exact:true}).waitFor();await today.getByText("Second task",{exact:true}).waitFor();
  assert.deepEqual(await geometry(),before);
  // Glass hover card must be opaque over the original row and neighboring text,
  // including after the user completes a child task.
  const settings=page.locator("#configModal");
  await desktop.locator('.side-bar [data-bs-target="#configModal"]').click();
  await settings.locator("#config-display-tab").click();
  const modern=settings.locator(".background-picker .theme-categories button").first();
  if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  await settings.locator('.choice-card[data-week-background="glassJade"]').click();
  await page.waitForFunction(()=>document.querySelector("#app-container")?.dataset.weekBackground==="glassJade");
  await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  await dots.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
  for(const child of ["Child one","Child two","Child three",...Array.from({length:18},(_,i)=>"Extra child "+i)]){
   await modal.locator("#new-sub-task").fill(child);await modal.locator("#new-sub-task").press("Enter");
   await modal.locator(".task-subtask-row").filter({hasText:child}).waitFor();
  }
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.setViewportSize({width:1440,height:600});
  await page.mouse.move(0,0);const anchor=await item.locator(".task-title-ink").boundingBox();
  await page.mouse.move(anchor.x+8,anchor.y+anchor.height/2);await active.waitFor({state:"visible"});
  const alpha=()=>active.evaluate(el=>{
    const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");
    ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);
    return {alpha:ctx.getImageData(0,0,1,1).data[3],wash:getComputedStyle(el).backgroundImage};
  });
  let paint=await alpha();assert.equal(paint.alpha,255);assert.ok(paint.wash.includes("gradient"));
  const child=active.locator(".sub-task").filter({hasText:"Child one"}).locator("input");
  await child.click();assert.equal(await child.isChecked(),true);
  paint=await alpha();assert.equal(paint.alpha,255);
  const checked=active.locator(".sub-task").filter({hasText:"Child one"}).locator(".checked-sub-task");
  const contrast=await checked.evaluate(el=>({color:getComputedStyle(el).color,muted:getComputedStyle(document.querySelector("#app-container")).getPropertyValue("--week-muted").trim()}));
  assert.notEqual(contrast.color,"rgb(196, 196, 196)");
  const region=active.locator(".todo-item-sub-tasks");
  const scroll=await region.evaluate(el=>({height:el.clientHeight,extent:el.scrollHeight}));assert.ok(scroll.extent>scroll.height,JSON.stringify(scroll));
  const rr=await region.boundingBox();await page.mouse.move(rr.x+rr.width/2,rr.y+Math.min(35,rr.height/2));
  await page.mouse.wheel(0,180);await page.waitForFunction(el=>el.scrollTop>0,await region.elementHandle());assert.equal(await active.isVisible(),true);
  await page.mouse.move(0,0);
  await active.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("Opaque glass hover card retains wash and prevents overlapping task text after child completion.");
  console.log("Hover three dots retain the actual pointer target, deletion remains explicit, overlay drawer preserves desktop column dimensions and scroll.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
