const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
  const field=mobile.getByRole("textbox",{name:"Filter lists",exact:true}),cards=mobile.locator(".phone-list-card strong");
  assert.equal(await field.count(),0);
  const longName="Research 北部 "+ "long".repeat(20);
  const names=["Ｒｅｓｅａｒｃｈ 北部","Home","Café","Research 南部",longName,"Shopping","Garden"];
  for(const name of names){
   await mobile.locator(".phone-new-list").click();await mobile.locator("#phone-draft").fill(name);
   await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
   await mobile.locator(".phone-section-title .bi-arrow-left").click();
  }
  const initial=await cards.allTextContents();await field.waitFor();assert.deepEqual(initial.slice(-names.length),names);
  await field.fill("research 北部");
  assert.deepEqual(await cards.allTextContents(),[names[0],longName]);
  assert.equal(await mobile.locator(".phone-list-filter-count").textContent(),`2 of ${initial.length} lists`);
  const clear=mobile.locator(".phone-list-filter-clear");const rect=await clear.boundingBox();assert.ok(rect.height>=44&&rect.width>=44&&rect.x+rect.width<=321,JSON.stringify(rect));
  assert.ok(await mobile.locator(".phone-list-index").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await field.dispatchEvent("compositionstart",{data:""});
  await field.press("Enter");await field.press("Escape");
  assert.equal(await field.inputValue(),"research 北部");
  assert.deepEqual(await cards.allTextContents(),[names[0],longName]);
  await field.dispatchEvent("compositionend",{data:""});
  await field.press("Enter");
  const heading=mobile.locator(".phone-section-title h2");await heading.getByText(names[0],{exact:true}).waitFor();
  await page.waitForFunction(el=>document.activeElement===el,await heading.elementHandle());
  await mobile.locator(".phone-section-title .bi-arrow-left").click();
  await field.waitFor();assert.equal(await field.inputValue(),"research 北部");
  assert.deepEqual(await cards.allTextContents(),[names[0],longName]);
  await page.waitForFunction(el=>document.activeElement===el,await field.elementHandle());
  await field.fill("CAFE");assert.deepEqual(await cards.allTextContents(),["Café"]);
  await field.fill("no matches");await mobile.getByText("No matching lists",{exact:true}).waitFor();assert.equal(await cards.count(),0);
  await clear.click();assert.deepEqual(await cards.allTextContents(),initial);assert.equal(await field.inputValue(),"");
  await field.fill("Garden");await field.press("Escape");assert.deepEqual(await cards.allTextContents(),initial);
  await field.fill("Research");await tabs.nth(0).click();await tabs.nth(2).click();assert.equal(await field.inputValue(),"");
  assert.deepEqual(await cards.allTextContents(),initial);assert.deepEqual(errors,[]);
  console.log("320px mobile list-name filter, threshold, Unicode, exact live counts, long name wrapping, keyboard opening and focus, query clear, navigation and preserved ordering passed.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
