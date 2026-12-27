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
  assert.deepEqual(await geometry(),before);assert.deepEqual(errors,[]);
  console.log("Hover three dots retain the actual pointer target, deletion remains explicit, overlay drawer preserves desktop column dimensions and scroll.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
