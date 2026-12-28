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
  await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill("Parent grocery plan");
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  await mobile.locator(".phone-task-detail").filter({hasText:"Parent grocery plan"}).click();
  const modal=page.locator("#toDoModal");
  await modal.waitFor({state:"visible"});
  for(const item of ["Buy fresh pears","Pick up basil"]) {
    if(await modal.locator(".task-add-subtask").isVisible()) await modal.locator(".task-add-subtask").click();
    await modal.locator("#new-sub-task").fill(item);
    await modal.locator("#new-sub-task").press("Enter");
    await modal.locator(".task-subtask-row").filter({hasText:item}).waitFor();
  }
  // On a phone, native HTML drag is unreliable. Reveal accessible, finger-sized
  // reorder controls only on demand; the ordinary row remains compact.
  const toggle=modal.locator(".task-subtask-sort-toggle");
  const rows=modal.locator(".task-subtask-row");
  assert.equal(await modal.locator(".task-subtask-sort-actions").count(),0);
  await toggle.tap();assert.equal(await toggle.getAttribute("aria-pressed"),"true");
  const up=modal.getByRole("button",{name:"Move Pick up basil up",exact:true});
  const box=await up.boundingBox();assert.ok(box.width>=44&&box.height>=44);
  const child=await rows.filter({hasText:"Pick up basil"}).elementHandle();
  await up.tap();
  await page.waitForFunction(()=>document.querySelector("#toDoModal .task-subtask-row")?.textContent.includes("Pick up basil"));
  assert.equal(await up.getAttribute("aria-disabled"),"true");
  assert.ok(await child.evaluate(el=>el===document.querySelector("#toDoModal .task-subtask-row")));
  assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await toggle.tap();assert.equal(await modal.locator(".task-subtask-sort-actions").count(),0);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await mobile.locator(".phone-task-detail").filter({hasText:"Parent grocery plan"}).click();
  await modal.waitFor({state:"visible"});
  assert.match(await rows.first().innerText(),/Pick up basil/);
  assert.equal(await toggle.getAttribute("aria-pressed"),"false");
  console.log("Mobile touch subtask reorder is compact, retains row identity and persists after reload.");
  await modal.locator(".task-subtask-row").filter({hasText:"Buy fresh pears"}).locator(".task-subtask-hit").click();
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  const search=page.locator(".global-search"),input=search.locator("input");
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  await input.fill("fresh pears");
  await search.getByRole("button",{name:"To do: 1",exact:true}).waitFor();
  const row=search.getByRole("option");assert.equal(await row.count(),1);
  assert.match(await row.innerText(),/Parent grocery plan/);
  assert.match(await row.locator(".search-subtask").innerText(),/Completed subtask: Buy fresh pears/);
  await input.fill("grocery basil");
  await row.locator(".search-subtask").getByText("Subtask: Pick up basil",{exact:true}).waitFor();
  assert.ok(await search.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await row.click();await search.waitFor({state:"hidden"});
  await modal.locator(".task-title-display").getByText("Parent grocery plan",{exact:true}).waitFor();
  assert.equal(await modal.locator(".task-subtask-row").filter({hasText:"Buy fresh pears"}).locator("input[type=checkbox]").isChecked(),true);
  await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
  await page.reload();await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  await input.fill("fresh pears");await search.getByRole("option").locator(".search-subtask").waitFor();
  assert.equal(await search.getByRole("option").count(),1);
  assert.deepEqual(errors,[]);
  console.log("320px subtask search shows matched child and status, opens parent, and persists after reload.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
