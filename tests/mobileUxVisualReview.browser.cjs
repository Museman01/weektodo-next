const assert=require("node:assert/strict"),{chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox"]});try{
for(const style of ["lagoon","glassClear","classic"]){
const ctx=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
const page=await ctx.newPage();await page.addInitScript(()=>{window.releaseEvents=[];for(const type of ["pointerdown","pointerup","click"])document.addEventListener(type,e=>window.releaseEvents.push({type,target:e.target.closest("button,input")?.outerHTML.slice(0,200),detail:e.detail,pointerType:e.pointerType}),true)});
await page.goto("http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add");
for(const title of ["Hold A","Hold B","Hold C"]){await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill(title);await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});}
const row=t=>mobile.locator(".phone-task-detail").filter({hasText:t}),toolbar=mobile.locator(".batch-controls-active"),count=toolbar.locator(".batch-selection-tools [role=status]"),cdp=await ctx.newCDPSession(page);
for(const [width,height] of [[320,800],[390,560],[667,375]]){
await page.setViewportSize({width,height});await row("Hold A").scrollIntoViewIfNeeded();await page.waitForTimeout(160);const r=await row("Hold A").boundingBox();await page.evaluate(()=>window.releaseEvents=[]);
await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
await toolbar.waitFor({state:"visible"});assert.equal(await count.textContent(),"1 selected");
await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await page.waitForTimeout(150);
const events=await page.evaluate(()=>window.releaseEvents);
console.log("UX_LONG_PRESS_RELEASE",JSON.stringify({style,width,height,events,count:await count.textContent()}));
assert.equal(await count.textContent(),"1 selected");assert.equal(await mobile.getByRole("checkbox",{name:"Select Hold A"}).isChecked(),true);assert.equal(await mobile.getByRole("checkbox",{name:"Select Hold B"}).isChecked(),false);
await row("Hold B").tap();assert.equal(await count.textContent(),"2 selected");await toolbar.getByRole("button",{name:"Clear",exact:true}).focus();await page.keyboard.press("Enter");assert.equal(await count.textContent(),"0 selected");
await toolbar.getByRole("button",{name:"Cancel",exact:true}).tap();await toolbar.waitFor({state:"hidden"});
}
await ctx.close();}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
