const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  await ctx.grantPermissions(["clipboard-read","clipboard-write"]);
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button"),quick=page.locator(".quick-add");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
  await mobile.locator(".phone-new-list").click();
  const name="CopyList"+"1234567890".repeat(10);
  await mobile.locator("#phone-draft").fill(name);await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  const copy=mobile.locator(".phone-copy-list");
  assert.equal(await copy.count(),0);
  for(const task of ["Alpha copy","Beta copy"]){
   await mobile.locator(".phone-add").click();await quick.locator("#quick-add-title").fill(task);await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
   await mobile.locator(".phone-task-detail").getByText(task,{exact:true}).waitFor();
  }
  await copy.waitFor();const rect=await copy.boundingBox();assert.ok(rect.width>=44&&rect.height>=44&&rect.x+rect.width<=321,JSON.stringify(rect));
  assert.ok(await mobile.locator(".phone-section-title").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await copy.click();await mobile.getByText("Tasks copied.",{exact:true}).waitFor();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.deepEqual(copied.split("\n").sort(),["- Alpha copy","- Beta copy"]);
  // Explicit access denial must open a local read-only manual-copy fallback.
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{configurable:true,value:()=>Promise.reject(new DOMException("Denied","NotAllowedError"))}));
  await copy.click();
  const modal=mobile.locator(".list-clipboard-dialog");
  await modal.waitFor({state:"visible"});
  const area=modal.locator("textarea");
  assert.equal(await area.inputValue(),copied);
  assert.ok(await area.evaluate(el=>el.readOnly&&el.selectionStart===0&&el.selectionEnd===el.value.length));
  const box=await modal.boundingBox();assert.ok(box.x>=-1&&box.x+box.width<=321,JSON.stringify(box));
  await page.keyboard.press("Escape");await modal.waitFor({state:"hidden"});
  await page.waitForFunction(el=>document.activeElement===el,await copy.elementHandle());
  assert.equal(await mobile.locator(".phone-task-detail").count(),2);
  // Desktop must offer the same fallback in the corresponding list menu.
  await page.setViewportSize({width:1440,height:900});
  const header=page.locator(".desktop-planner .weekly-to-do-header").filter({hasText:name});
  const desktopList=page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".weekly-to-do-header").filter({hasText:name})});
  await desktopList.getByText("Alpha copy",{exact:true}).waitFor();
  await desktopList.getByText("Beta copy",{exact:true}).waitFor();
  await header.locator(".list-menu-button").click();
  await header.locator(".dropdown-menu.show").waitFor();
  const copyMenu=header.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Copy Tasks"});
  await copyMenu.click();
  const desktopDialog=header.locator(".list-clipboard-dialog");await desktopDialog.waitFor({state:"visible"});
  assert.equal(await desktopDialog.locator("textarea").inputValue(),copied);
  await desktopDialog.getByRole("button",{name:"Close",exact:true}).click();
  await desktopDialog.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("Mobile 320px list copy, empty state, touch size, real clipboard, denied access manual fallback, focus return, and desktop fallback passed.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
