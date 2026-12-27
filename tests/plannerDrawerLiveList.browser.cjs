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
  const modal=page.locator("#toDoModal"),title=modal.locator("#task-title-field");
  async function add(text){await entry.fill(text);await entry.press("Enter");await today.getByText(text,{exact:true}).waitFor();}
  async function open(text){const b=today.locator(".inline-todo-item").filter({hasText:text}).locator(".inline-task-details");await b.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});}
  await add("Existing task");await open("Existing task");
  await add("New task from background");
  await title.waitFor({state:"visible"});assert.equal(await title.inputValue(),"Existing task");
  await title.fill("Renamed existing task");await title.press("Enter");
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await today.getByText("Renamed existing task",{exact:true}).waitFor();
  await today.getByText("New task from background",{exact:true}).waitFor();
  await open("Renamed existing task");
  // Leave a pending new subtask draft, then clear its list from the background.
  await modal.locator("#new-sub-task").fill("Must not resurrect");
  const header=today.locator(".weekly-to-do-header");await header.locator(".list-menu-button").click();
  await header.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Clear List"}).click();
  const confirm=page.locator("#clearListModal");await confirm.waitFor({state:"visible"});
  await confirm.getByRole("button",{name:"Clear",exact:true}).click();await confirm.waitFor({state:"hidden"});
  await modal.waitFor({state:"hidden"});
  await today.locator(".inline-todo-item").first().waitFor({state:"detached"});
  assert.equal(await today.locator(".inline-todo-item").count(),0);
  await page.reload();await entry.waitFor({state:"visible"});
  await page.waitForFunction(()=>!document.querySelector(".day-header[aria-current=date]")?.closest(".to-do-list-container")?.querySelector(".loading-spinner"));
  assert.equal(await today.locator(".inline-todo-item").count(),0);
  assert.deepEqual(errors,[]);
  console.log("Overlay drawer rebinds uniquely after background append, preserves new and renamed tasks, closes safely after clear, and never resurrects deleted rows on reload.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
