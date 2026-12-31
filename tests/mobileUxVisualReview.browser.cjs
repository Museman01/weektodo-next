const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox"]});try{
const ctx=await browser.newContext({viewport:{width:320,height:560},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add");await mobile.locator(".phone-add").click();for(let i=0;i<18;i++){await quick.locator("#quick-add-title").fill("Batch audit "+i);await quick.locator(i<17?".quick-add-continue":".quick-add-submit").click();if(i<17)await page.waitForFunction(()=>document.querySelector("#quick-add-title").value==="");}await quick.waitFor({state:"hidden"});
const start=mobile.getByRole("button",{name:"Select tasks",exact:true}),toolbar=mobile.locator(".batch-controls-active");await start.click();await toolbar.getByRole("button",{name:"Select all unfinished"}).click();
const date=toolbar.locator(".date-field-trigger");
async function measure(state){for(const [w,h] of [[320,560],[390,800],[667,375]]){
  await page.setViewportSize({width:w,height:h});await page.evaluate(()=>window.scrollTo(0,650));await page.waitForTimeout(250);
  const metrics=await toolbar.evaluate(t=>{const r=t.getBoundingClientRect(),d=document.querySelector(".phone-bottom").getBoundingClientRect(),group=t.querySelector(".batch-selection-tools"),f=t.querySelector(".batch-form"),rect=e=>{const b=e.getBoundingClientRect();return {label:e.textContent.trim(),top:Math.round(b.top-r.top),left:Math.round(b.left-r.left),w:Math.round(b.width),h:Math.round(b.height),scroll:e.scrollWidth-e.clientWidth}};return{viewport:[innerWidth,innerHeight],toolbarHeight:r.height,formWidth:f.clientWidth,gap:d.top-r.bottom,groupHeight:group.clientHeight,controls:[...group.children,...f.children].filter(e=>e.getClientRects().length&&!e.matches(".batch-selection-tools")).map(rect)}});console.log("UX_BATCH_DENSITY",JSON.stringify({state,...metrics}));
}}
await measure("valid");
await date.click();const dialog=toolbar.locator(".app-date-dialog");await dialog.getByRole("button",{name:"Today",exact:true}).click();await dialog.waitFor({state:"hidden"});await measure("invalid");
await ctx.close();}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
