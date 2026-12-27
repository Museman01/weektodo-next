const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),tabs=mobile.locator(".phone-dock-destinations button");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(0).click();
  for(const title of ["FilterTestPending","FilterTestCompleted"]) {
    await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill(title);
    await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
    await mobile.getByText(title,{exact:true}).waitFor();
  }
  await mobile.getByRole("checkbox",{name:"Toggle completion for FilterTestCompleted"}).click();
  await mobile.locator(".phone-completed").getByText("FilterTestCompleted",{exact:true}).waitFor({state:"attached"});
  const notice=page.locator(".task-undo-notice .task-undo-close");if(await notice.isVisible())await notice.click();
  await tabs.nth(2).click();await mobile.locator(".phone-new-list").click();
  await mobile.locator("#phone-draft").fill("FilterTestList");await mobile.locator(".phone-save").click();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  const search=page.locator(".global-search"),input=search.locator("input");
  async function openSearch(){
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
    await input.fill("FilterTest");
    await search.getByRole("button",{name:"All: 3",exact:true}).waitFor();
  }
  await openSearch();
  const filters=search.locator(".search-filters"),results=search.getByRole("option");
  assert.equal(await results.count(),3);
  assert.equal(await filters.getByRole("button",{name:"To do: 1",exact:true}).count(),1);
  const completed=filters.getByRole("button",{name:"Completed: 1",exact:true});
  await completed.click();assert.equal(await results.count(),1);
  assert.match(await results.first().innerText(),/FilterTestCompleted/);
  assert.equal(await completed.getAttribute("aria-pressed"),"true");
  const lists=filters.getByRole("button",{name:"Lists: 1",exact:true});
  await lists.click();assert.equal(await results.count(),1);
  assert.match(await results.first().innerText(),/FilterTestList/);
  assert.ok(await filters.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await results.first().click();await search.waitFor({state:"hidden"});
  await mobile.locator(".phone-section-title h2").getByText("FilterTestList",{exact:true}).waitFor();
  await openSearch();assert.equal(await filters.getByRole("button",{name:"All: 3"}).getAttribute("aria-pressed"),"true");
  const pending=filters.getByRole("button",{name:"To do: 1",exact:true});
  await pending.focus();await page.keyboard.press("Enter");
  await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
  assert.equal(await results.count(),1);
  await page.keyboard.press("Enter");
  await search.waitFor({state:"hidden"});
  await page.locator("#toDoModal .task-title-display").getByText("FilterTestPending",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("320px search filter counts, completed and lists filters, reset and keyboard result navigation passed.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
