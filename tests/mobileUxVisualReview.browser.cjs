const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
process.env.PLAYWRIGHT_MODULE="/tmp/mobile-ux/node_modules/playwright";
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const width of [320,390]){
 const ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
 const page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");
 await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
 await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
 const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add"),detail=page.locator("#toDoModal");
 await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("Time menu audit");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
 await mobile.locator(".phone-task-detail").filter({hasText:"Time menu audit"}).tap();await detail.waitFor({state:"visible"});
 await page.waitForFunction(()=>document.activeElement?.id==="toDoModal");await detail.locator(".task-schedule-summary .task-section-trigger").tap();
 const picker=detail.locator(".task-time-picker");await picker.waitFor();await page.waitForTimeout(300);
 async function trace(selector){
  const value=await picker.evaluate(async(el,selector)=>{
   const button=el.querySelector(selector),start=performance.now(),frames=[{ms:0,height:el.getBoundingClientRect().height}];button.click();
   let inertExit=false;do{await new Promise(r=>requestAnimationFrame(r));frames.push({ms:performance.now()-start,height:el.getBoundingClientRect().height});if(el.querySelector("[inert]"))inertExit=true;}while(performance.now()-start<420);
   const min=Math.min(...frames.map(f=>f.height)),max=Math.max(...frames.map(f=>f.height));
   return {start:frames[0].height,end:frames.at(-1).height,middle:frames.filter(f=>f.height>min+1&&f.height<max-1).length,inertExit,frames};
  },selector);return value;
 }
 for(const [selector,label] of [["#task-time-field","picker"],[".task-time-more","presets"]]){
  const open=await trace(selector),close=await trace(selector);
  assert.ok(open.end-open.start>=35&&close.start-close.end>=35&&open.middle>=3&&close.middle>=3&&close.inertExit,JSON.stringify({open,close}));
  console.log("UX_TIME_DISCLOSURE "+JSON.stringify({width,label,open,close}));
 }
 await ctx.close();
 }
 execFileSync(process.execPath,["tests/plannerTaskMenu.browser.cjs"],{env:process.env,stdio:"inherit"});
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});