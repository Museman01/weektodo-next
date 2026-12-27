const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const desktop=page.locator(".desktop-planner"),rail=desktop.locator(".side-bar");
  await rail.locator(".rail-new-list").click();
  const editor=desktop.locator(".custom-todo-input:visible");
  await editor.waitFor();await editor.fill("Original List");await editor.press("Enter");await editor.waitFor({state:"hidden"});
  const header=desktop.locator(".weekly-to-do-header").filter({has:page.locator(".custom-list-name").getByText("Original List",{exact:true})});
  const entry=desktop.locator(".to-do-list-container").filter({has:page.locator(".custom-list-name").getByText("Original List",{exact:true})}).locator(".new-todo-input");
  await entry.fill("Keep me");await entry.press("Enter");
  await desktop.getByText("Keep me",{exact:true}).waitFor();
  async function openRename(current){
   const h=desktop.locator(".weekly-to-do-header").filter({hasText:current});
   await h.locator(".list-menu-button").click();await h.locator(".dropdown-menu.show").waitFor();
   await h.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Rename list"}).click();
   await editor.waitFor();await page.waitForFunction(el=>document.activeElement===el,await editor.elementHandle());
  }
  await openRename("Original List");
  await editor.fill("   ");await editor.press("Enter");
  await desktop.getByText("Enter a list name (1–120 characters).",{exact:true}).waitFor();
  assert.equal(await editor.getAttribute("aria-invalid"),"true");
  await editor.fill("Canceled");await editor.press("Escape");await editor.waitFor({state:"hidden"});
  await header.locator(".custom-list-name").getByText("Original List",{exact:true}).waitFor();
  await page.waitForFunction(el=>document.activeElement===el,await header.locator(".list-menu-button").elementHandle());
  // Blur with an invalid draft must keep the original name.
  await openRename("Original List");await editor.fill("   ");await rail.locator(".rail-search").focus();await editor.waitFor({state:"hidden"});
  await header.locator(".custom-list-name").getByText("Original List",{exact:true}).waitFor();
  await openRename("Original List");
  const long="MixedCase"+"1234567890".repeat(10);
  await editor.fill("  "+long+"  ");await editor.press("Enter");await editor.waitFor({state:"hidden"});
  const name=desktop.locator(".custom-list-name").getByText(long,{exact:true});await name.waitFor();
  assert.ok(await name.evaluate(el=>el.closest(".weekly-to-do-header").scrollWidth<=el.closest(".weekly-to-do-header").clientWidth+1));
  await desktop.getByText("Keep me",{exact:true}).waitFor();
  // Check same persisted list on mobile.
  await page.setViewportSize({width:320,height:840});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  await tabs.nth(2).click();await mobile.locator(".phone-list-card").filter({hasText:long}).click();
  await mobile.getByText("Keep me",{exact:true}).waitFor();
  const rename=mobile.getByRole("button",{name:"Rename list",exact:true});
  await rename.click();await mobile.locator("#phone-draft").fill("    ");
  assert.equal(await mobile.locator(".phone-save").isDisabled(),true);
  await mobile.locator(".phone-composer").getByRole("button",{name:"Close",exact:true}).click();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  await rename.click();await mobile.locator("#phone-draft").fill("  Final Name  ");await mobile.locator(".phone-save").click();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  await mobile.locator(".phone-section-title h2").getByText("Final Name",{exact:true}).waitFor();
  await mobile.getByText("Keep me",{exact:true}).waitFor();
  await page.reload();await mobile.locator(".phone-add").waitFor();
  await tabs.nth(2).click();
  const card=mobile.locator(".phone-list-card").filter({hasText:"Final Name"});
  if(await card.isVisible())await card.click();
  await mobile.locator(".phone-section-title h2").getByText("Final Name",{exact:true}).waitFor();
  await mobile.getByText("Keep me",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("Desktop list rename keyboard, invalid Enter and blur, Escape restoration, long name, preserved tasks, mobile validation and persistence passed.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
