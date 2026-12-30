const assert=require("node:assert/strict");
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const [width,height] of [[320,570],[390,800],[667,375],[844,390]]){
   const context=await browser.newContext({viewport:{width,height},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   const page=await context.newPage();await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add");
   await mobile.locator(".phone-add").waitFor();await mobile.locator(".phone-dock-destinations button").nth(0).click();
   await mobile.locator(".phone-add").click();await form.locator("#quick-add-title").fill("Time picker audit");
   await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
   await mobile.locator(".phone-task-detail").filter({hasText:"Time picker audit"}).click();
   const modal=page.locator("#toDoModal");await modal.waitFor({state:"visible"});await modal.locator(".task-schedule-summary button").click();
   const time=modal.locator("#task-time-field");await time.scrollIntoViewIfNeeded();await page.waitForTimeout(400);
   const metrics=()=>modal.evaluate(el=>{
     const body=el.querySelector(".modal-body"),r=body.getBoundingClientRect();
     function bounds(selector){const node=el.querySelector(selector);if(!node)return null;const b=node.getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height,visible:Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)),width:b.width}}
     return {body:{top:r.top,bottom:r.bottom,height:r.height,scroll:body.scrollTop},pageScroll:scrollY,time:bounds("#task-time-field"),picker:bounds("#task-time-field-chooser"),manual:bounds("#task-time-field-chooser input"),apply:bounds("#task-time-field-chooser .time-footer button"),preset:bounds("#task-time-field-presets")};
   });
   const before=await metrics();await time.tap();await modal.locator("#task-time-field-chooser").waitFor({state:"visible"});await page.waitForTimeout(850);
   const after=await metrics();assert.ok(after.picker.visible>=after.picker.height-1&&after.apply.visible>=after.apply.height-1&&after.manual.visible>=after.manual.height-1,JSON.stringify({width,height,after}));assert.equal(after.pageScroll,before.pageScroll);if(width===390)assert.equal(after.body.scroll,before.body.scroll);console.log("UX_TIME_VIEWPORT",JSON.stringify({width,height,before,after}));
   await time.tap();await page.waitForTimeout(320);
   const more=modal.locator(".task-time-more");await more.tap();await page.waitForTimeout(850);
   const presetAfter=await metrics();assert.ok(presetAfter.preset.visible>=presetAfter.preset.height-1,JSON.stringify(presetAfter));console.log("UX_PRESET_VIEWPORT",JSON.stringify({width,height,after:await metrics()}));
   await context.close();
  }
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
