const assert=require("node:assert/strict");const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const [width,height] of [[390,800],[667,375]]){
 const ctx=await browser.newContext({viewport:{width,height},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
 const page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
 const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add"),modal=page.locator("#toDoModal");
 await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("Long task controls");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
 await mobile.locator(".phone-task-detail").filter({hasText:"Long task controls"}).tap();await modal.waitFor({state:"visible"});await page.waitForTimeout(400);
 await modal.locator(".task-add-subtask").tap();for(let i=1;i<=22;i++){await modal.locator("#new-sub-task").fill("Step "+i);await modal.locator("#new-sub-task").press("Enter");await modal.locator(".task-subtask-row").nth(i-1).waitFor();}
 await modal.locator("#new-sub-task").press("Escape");await page.waitForTimeout(300);
 const body=modal.locator(".modal-body"),metric=()=>modal.evaluate(el=>{const b=el.querySelector(".modal-body"),r=b.getBoundingClientRect();const bounds=sel=>{const n=el.querySelector(sel);if(!n)return null;const x=n.getBoundingClientRect();return {top:x.top,bottom:x.bottom,height:x.height,visible:Math.max(0,Math.min(x.bottom,r.bottom)-Math.max(x.top,r.top))}};return{body:{top:r.top,bottom:r.bottom,scroll:b.scrollTop},pageScroll:scrollY,panel:bounds(".task-extra-panel"),heading:bounds(".task-extra-heading"),close:bounds(".task-extra-heading button"),lastChild:bounds(".sub-tasks .sub-task:last-child"),focus:document.activeElement?.getAttribute("aria-label")};});
 for(const name of ["Color","Recurring tasks"]){
 await body.evaluate(el=>el.scrollTop=el.scrollHeight);await page.waitForTimeout(100);const before=await metric();
 await modal.locator(".task-menu-trigger").tap();await modal.getByRole("menuitem",{name,exact:true}).tap();await modal.locator(".task-extra-panel").waitFor({state:"visible"});await page.waitForTimeout(850);const opened=await metric();assert.ok(opened.heading.visible>=opened.heading.height-1&&opened.close.visible>=opened.close.height-1,JSON.stringify(opened));assert.equal(opened.pageScroll,before.pageScroll);
 // Use the fixed menu to close again; do not let Playwright scroll an offscreen close button into view.
 if(name==="Color"){await modal.locator(".task-palette").getByRole("button",{name:"#06b6d4",exact:true}).tap();}else{await modal.locator(".task-extra-panel .planner-select-trigger").first().tap();await modal.locator(".task-extra-panel").getByRole("option",{name:"Daily",exact:true}).tap();await modal.locator(".task-extra-panel").getByRole("button",{name:"Done",exact:true}).tap();}await modal.locator(".task-extra-panel").waitFor({state:"hidden"});await page.waitForTimeout(850);const closed=await metric();assert.ok(Math.abs(closed.lastChild.top-before.lastChild.top)<=2,JSON.stringify({before,closed}));assert.equal(closed.pageScroll,before.pageScroll);console.log("UX_EXTRA_TOOL_APPLY_SCROLL",JSON.stringify({width,height,name,before,opened,closed}));
 }
 await ctx.close();
 }
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
