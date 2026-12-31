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
  await mobile.locator(".phone-completed summary").waitFor();
  await mobile.getByText("FilterTestCompleted",{exact:true}).waitFor({state:"detached"});
  const notice=page.locator(".task-undo-notice .task-undo-close");if(await notice.isVisible())await notice.click();
  await tabs.nth(2).click();await mobile.locator(".phone-new-list").click();
  await mobile.locator("#phone-draft").fill("FilterTestList");await mobile.locator(".phone-save").click();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  const search=page.locator(".global-search"),input=search.locator("input");
  async function openSearch(){
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
    assert.equal(await input.getAttribute("placeholder"),"Search tasks or lists");
    assert.equal(await input.getAttribute("aria-label"),"Search tasks, subtasks, notes, or lists");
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
  const repeat=search.locator(".search-repeat");
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();
  await repeat.waitFor({state:"visible"});assert.equal(await input.inputValue(),"");
  const repeatBox=await repeat.boundingBox();assert.ok(repeatBox.width>=44&&repeatBox.height>=44&&repeatBox.x>=0&&repeatBox.x+repeatBox.width<=320);
  assert.equal(await repeat.getAttribute("aria-label"),"Search again: FilterTest");
  await repeat.tap();await filters.getByRole("button",{name:"Lists: 1",exact:true}).waitFor();
  assert.equal(await input.inputValue(),"FilterTest");assert.equal(await results.count(),1);
  assert.equal(await filters.getByRole("button",{name:"Lists: 1",exact:true}).getAttribute("aria-pressed"),"true");
  await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
  await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});
  await openSearch();assert.equal(await filters.getByRole("button",{name:"All: 3"}).getAttribute("aria-pressed"),"true");
  const pending=filters.getByRole("button",{name:"To do: 1",exact:true});
  await pending.focus();await page.keyboard.press("Enter");
  await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
  assert.equal(await results.count(),1);
  await page.keyboard.press("Enter");
  await search.waitFor({state:"hidden"});
  const modal=page.locator("#toDoModal");
  await modal.locator(".task-title-display").getByText("FilterTestPending",{exact:true}).waitFor();
  await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
  const launch=()=>mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();
  const scope=search.locator(".search-scope");
  await launch();await scope.waitFor({state:"visible"});
  assert.equal(await scope.textContent(),"This date");
  assert.equal(await scope.getAttribute("aria-pressed"),"false");
  const scopeRect=await scope.boundingBox();assert.ok(scopeRect.height>=44&&scopeRect.x>=0&&scopeRect.x+scopeRect.width<=320);
  // Scope can be enabled before entering a query and via a keyboard.
  await scope.focus();await page.keyboard.press("Enter");
  await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
  await input.fill("FilterTest");
  await filters.getByRole("button",{name:"All: 2",exact:true}).waitFor();
  assert.equal(await results.count(),2);
  assert.equal(await filters.getByRole("button",{name:"Lists: 1",exact:true}).count(),0);
  await filters.getByRole("button",{name:"Completed: 1",exact:true}).tap();
  assert.equal(await results.count(),1);assert.match(await results.first().innerText(),/FilterTestCompleted/);
  // Rotation/resizing changes presentation, not scope, filters or results.
  for(const viewport of [{width:1440,height:850},{width:320,height:800}]){
    await page.setViewportSize(viewport);
    await page.waitForFunction(w=>!!document.querySelector(".phone-planner")===(w<701),viewport.width);
    assert.equal(await scope.getAttribute("aria-pressed"),"true");
    assert.equal(await input.inputValue(),"FilterTest");
    assert.equal(await filters.getByRole("button",{name:"All: 2",exact:true}).count(),1);
    assert.equal(await filters.getByRole("button",{name:"Completed: 1",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await results.count(),1);assert.match(await results.first().innerText(),/FilterTestCompleted/);
  }
  // A deliberate clear discards the old result filter, keeps the chosen
  // date/list scope, and returns focus to the query without closing search.
  const clearSearch=search.getByRole("button",{name:"Clear search text",exact:true});
  const clearBox=await clearSearch.boundingBox();assert.ok(clearBox.width>=44&&clearBox.height>=44&&clearBox.x>=0&&clearBox.x+clearBox.width<=320,JSON.stringify(clearBox));
  await clearSearch.tap();assert.equal(await input.inputValue(),"");assert.equal(await results.count(),0);assert.equal(await repeat.count(),0,"explicit clear forgets previous query");
  assert.equal(await scope.getAttribute("aria-pressed"),"true");
  await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
  await input.fill("FilterTest");await filters.getByRole("button",{name:"All: 2",exact:true}).waitFor();
  assert.equal(await filters.getByRole("button",{name:"All: 2",exact:true}).getAttribute("aria-pressed"),"true");
  assert.equal(await results.count(),2);
  await clearSearch.focus();await page.keyboard.press("Enter");
  assert.equal(await input.inputValue(),"");
  await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
  await input.fill("FilterTest");await filters.getByRole("button",{name:"Completed: 1",exact:true}).tap();
  console.log("Search Clear touch/keyboard resets filter, retains scope and restores input focus.");
  await scope.tap();await filters.getByRole("button",{name:"All: 3",exact:true}).waitFor();
  assert.equal(await results.count(),1,"toggling scope keeps the completion filter");
  await filters.getByRole("button",{name:"Lists: 1",exact:true}).tap();
  await scope.tap();await filters.getByRole("button",{name:"All: 2",exact:true}).waitFor();
  assert.equal(await filters.getByRole("button",{name:"All: 2",exact:true}).getAttribute("aria-pressed"),"true");
  await scope.tap();await filters.getByRole("button",{name:"All: 3",exact:true}).waitFor();
  await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});
  // Search scoped inside the Week view for today must keep that view.
  await tabs.nth(1).tap();
  const today=mobile.locator(".phone-week-grid button[aria-current=date]");
  if(await today.getAttribute("aria-pressed")!=="true") await today.tap();
  await launch();await scope.tap();await input.fill("FilterTestPending");
  await results.first().waitFor();await results.first().tap();await modal.waitFor({state:"visible"});
  await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
  assert.equal(await tabs.nth(1).getAttribute("aria-current"),"page");
  // Reopening from a scoped search restores its scope only when that
  // context is still current. Keyboard and touch both work.
  await launch();await repeat.waitFor();await repeat.focus();await page.keyboard.press("Enter");
  await filters.getByRole("button",{name:"All: 1",exact:true}).waitFor();
  assert.equal(await scope.getAttribute("aria-pressed"),"true");assert.equal(await input.inputValue(),"FilterTestPending");
  await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});
  // The same title in a named list and a date is correctly separated.
  await tabs.nth(2).tap();
  const listCard=mobile.locator(".phone-list-card").filter({hasText:"FilterTestList"});
  if(await listCard.isVisible())await listCard.tap();
  await mobile.locator(".phone-section-title h2").getByText("FilterTestList",{exact:true}).waitFor();
  await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("FilterTestPending");
  await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
  await mobile.locator(".phone-task-detail").filter({hasText:"FilterTestPending"}).waitFor();
  await launch();await scope.waitFor({state:"visible"});
  assert.equal(await scope.textContent(),"This list");assert.equal(await scope.getAttribute("aria-pressed"),"false");
  assert.match(await scope.getAttribute("aria-label"),/FilterTestList/);
  await repeat.waitFor();assert.equal(await repeat.getAttribute("aria-label"),"Search all: FilterTestPending");
  await repeat.tap();await filters.getByRole("button",{name:"All: 2",exact:true}).waitFor();
  assert.equal(await scope.getAttribute("aria-pressed"),"false");
  await input.fill("FilterTestPending");await filters.getByRole("button",{name:"All: 2",exact:true}).waitFor();
  await scope.tap();await filters.getByRole("button",{name:"All: 1",exact:true}).waitFor();
  assert.equal(await results.count(),1);assert.match(await results.first().innerText(),/FilterTestList/);
  await input.press("Enter");await modal.waitFor({state:"visible"});
  await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
  await mobile.locator(".phone-section-title h2").getByText("FilterTestList",{exact:true}).waitFor();
  await mobile.locator(".phone-section-title .bi-arrow-left").tap();await listCard.waitFor();
  await launch();await input.fill("FilterTest");await filters.getByRole("button",{name:"All: 4",exact:true}).waitFor();
  assert.equal(await scope.count(),0,"list index has no single current list");
  await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});
  await page.reload();await mobile.locator(".phone-add").waitFor();
  await launch();await search.waitFor({state:"visible"});
  assert.equal(await repeat.count(),0,"search recall is session-only");
  await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});
  console.log("Search Again restores the most recently used query and filter, restores matching scope, intentionally falls back to global in a different context, forgets on clear/reload.");
  assert.deepEqual(errors,[]);
  console.log("320px search filters, current date/list scope counts, duplicate titles, keyboard, reset and Today/Week navigation passed.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
