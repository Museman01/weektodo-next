const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  async function lists(){
   if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").click();
   await tabs.nth(2).click();
  }
  await mobile.locator(".phone-add").waitFor();await lists();
  const longName="LongList"+"1234567890".repeat(10);
  for(const name of ["First list",longName,"Third list"]){
   await mobile.locator(".phone-new-list").click();
   await mobile.locator("#phone-draft").fill(name);await mobile.locator(".phone-save").click();
   await mobile.locator(".phone-composer").waitFor({state:"hidden"});
   await mobile.locator(".phone-section-title .bi-arrow-left").click();
  }
  const cards=mobile.locator(".phone-list-card strong");
  const initial=await cards.allTextContents();
  assert.deepEqual(initial.slice(-3),["First list",longName,"Third list"]);
  await mobile.locator(".phone-reorder-lists").click();
  const modal=page.locator("#ReorderCustomListsModal");await modal.waitFor({state:"visible"});
  const rows=modal.locator(".custom-list"),names=modal.locator(".list-order-name");
  assert.equal(await rows.first().locator('[data-direction="-1"]').isDisabled(),true);
  assert.equal(await rows.last().locator('[data-direction="1"]').isDisabled(),true);
  const third=rows.filter({hasText:"Third list"}),up=third.locator('[data-direction="-1"]');
  const rect=await up.boundingBox();assert.ok(rect.width>=44&&rect.height>=44&&rect.x+rect.width<=321,JSON.stringify(rect));
  await up.click();assert.equal(await names.nth(initial.length-2).textContent(),"Third list");
  await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Move Third list up");
  await page.keyboard.press("Enter");
  const expected=[...initial];expected.splice(expected.length-3,0,expected.pop());
  assert.deepEqual(await names.allTextContents(),expected);
  assert.ok(await modal.locator(".modal-body").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await modal.getByRole("button",{name:"Close",exact:true}).click();await modal.waitFor({state:"hidden"});
  assert.deepEqual(await cards.allTextContents(),expected);
  await page.reload();await mobile.locator(".phone-add").waitFor();await lists();assert.deepEqual(await cards.allTextContents(),expected);
  // Switching the same workspace to the desktop layout preserves order and list identities.
  await page.setViewportSize({width:1440,height:900});
  await page.locator(".desktop-planner .side-bar [data-bs-target='#ReorderCustomListsModal']").click();
  await modal.waitFor({state:"visible"});assert.deepEqual(await names.allTextContents(),expected);
  const other=await context.newPage();other.on("pageerror",e=>errors.push(e.message));
  await other.setViewportSize({width:1440,height:900});await other.goto(page.url());
  const otherDesktop=other.locator(".desktop-planner"),otherEditor=otherDesktop.locator(".custom-todo-input:visible");
  await otherDesktop.getByText("Third list",{exact:true}).waitFor();
  await otherDesktop.locator(".rail-new-list").click();await otherEditor.fill("Other tab list");await otherEditor.press("Enter");
  await otherEditor.waitFor({state:"hidden"});
  const added=otherDesktop.locator(".to-do-list-container").filter({has:other.locator(".custom-list-name").getByText("Other tab list",{exact:true})});
  await added.locator(".new-todo-input").fill("Other tab task");await added.locator(".new-todo-input").press("Enter");
  await added.getByText("Other tab task",{exact:true}).waitFor();
  await page.bringToFront();
  // The open modal's cached order does not include the list just added.
  await third.locator('[data-direction="1"]').click();
  const finalOrder=[...expected],index=finalOrder.indexOf("Third list");
  [finalOrder[index],finalOrder[index+1]]=[finalOrder[index+1],finalOrder[index]];
  assert.deepEqual(await names.allTextContents(),finalOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")).map(l=>l.listName)),[...finalOrder,"Other tab list"]);
  // The second tab sees the previous order. Its conflicting reorder must stop.
  await other.bringToFront();
  await otherDesktop.locator(".side-bar [data-bs-target='#ReorderCustomListsModal']").click();
  const otherModal=other.locator("#ReorderCustomListsModal");
  await otherModal.waitFor({state:"visible"});
  await otherModal.locator(".custom-list").filter({hasText:"Other tab list"}).locator('[data-direction="-1"]').click();
  await otherModal.getByText("List order changed elsewhere. Refresh before reordering.",{exact:true}).waitFor();
  assert.deepEqual(await other.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")).map(l=>l.listName)),[...finalOrder,"Other tab list"]);
  await other.reload();await added.getByText("Other tab task",{exact:true}).waitFor();
  await otherDesktop.locator(".side-bar [data-bs-target='#ReorderCustomListsModal']").click();
  await otherModal.waitFor({state:"visible"});
  assert.deepEqual(await otherModal.locator(".list-order-name").allTextContents(),[...finalOrder,"Other tab list"]);
  await other.close();
  await modal.getByRole("button",{name:"Close",exact:true}).click();await modal.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("Mobile 320px touch and keyboard list reorder, long text wrapping, persisted order, desktop modal and boundary controls passed.");
  await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
