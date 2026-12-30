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
   const trigger=modal.locator(".planner-date-trigger"),calendar=modal.locator("#task-date-popup");
   await trigger.scrollIntoViewIfNeeded();await page.waitForTimeout(400);
   const metrics=()=>modal.evaluate(el=>{
     const body=el.querySelector(".modal-body"),r=body.getBoundingClientRect();
     const lens=(selector)=>{const node=el.querySelector(selector);if(!node)return null;const b=node.getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height,visible:Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)),width:b.width}};
     return {body:{top:r.top,bottom:r.bottom,height:r.height,scroll:body.scrollTop},pageScroll:scrollY,trigger:lens(".planner-date-trigger"),picker:lens("#task-date-popup"),header:lens("#task-date-popup .planner-date-header"),footer:lens("#task-date-popup .planner-date-footer"),days:lens("#task-date-popup .planner-date-grid"),focus:lens("#task-date-popup :focus")};
   });
   const before=await metrics();await trigger.tap();await calendar.waitFor({state:"visible"});await page.waitForTimeout(850);
   const after=await metrics();assert.ok(after.picker.visible>=after.picker.height-1&&after.header.visible>=after.header.height-1&&after.footer.visible>=after.footer.height-1,JSON.stringify({width,height,after}));assert.equal(after.pageScroll,before.pageScroll);if(width===390)assert.equal(after.body.scroll,before.body.scroll);assert.ok(after.focus?.visible>=after.focus?.height-1);console.log("UX_DATE_VIEWPORT",JSON.stringify({width,height,before,after}));
   await context.close();
  }
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
