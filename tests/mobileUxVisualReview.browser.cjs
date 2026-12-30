const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
process.env.PLAYWRIGHT_MODULE="/tmp/mobile-ux/node_modules/playwright";
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:320,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion});
 const page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");
 await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
 await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
 const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add"),modal=page.locator("#toDoModal");
 await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("Entry focus test");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
 const row=mobile.locator(".phone-task-detail").filter({hasText:"Entry focus test"});
 for(let i=0;i<3;i++){
  await page.evaluate(()=>{
   const modal=document.querySelector("#toDoModal");window.__entryTrace=[];window.__entryResult=null;
   const now=()=>Math.round(performance.now()*10)/10;
   const record=(kind,el)=>window.__entryTrace.push({kind,t:now(),tag:el?.tagName,id:el?.id,cls:el?.className});
   const focus=e=>record(e.type,e.target);
   modal.addEventListener("focusin",focus);modal.addEventListener("focusout",focus);
   modal.addEventListener("show.bs.modal",()=>{
     record("show",document.activeElement);
     const tryTap=()=>{
       const title=modal.querySelector(".task-title-display");
       if(title?.getClientRects().length&&modal.classList.contains("show")){
         record("firstVisibleTap",title);title.focus();title.click();return;
       }
       if(modal.classList.contains("show")||getComputedStyle(modal).display==="none")requestAnimationFrame(tryTap);
     };
     requestAnimationFrame(tryTap);
   },{once:true});
   modal.addEventListener("shown.bs.modal",()=>{
    record("shown",document.activeElement);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const field=modal.querySelector("#task-title-field");
      window.__entryResult={field:!!field,focus:field===document.activeElement,trace:window.__entryTrace};
      modal.removeEventListener("focusin",focus);modal.removeEventListener("focusout",focus);
    }));
   },{once:true});
  });
  await row.tap();await page.waitForFunction(()=>window.__entryResult);
  const result=await page.evaluate(()=>window.__entryResult);
  console.log("UX_ENTRY_FOCUS "+JSON.stringify({reducedMotion,attempt:i,...result}));
  assert.ok(result.field&&result.focus,JSON.stringify(result));
  await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
 }
 await ctx.close();
 }
 execFileSync(process.execPath,["tests/plannerTaskMenu.browser.cjs"],{env:process.env,stdio:"inherit"});
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});