const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox"]});try{
for(const style of ["lagoon","glassClear","classic"]){
const ctx=await browser.newContext({viewport:{width:320,height:560},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add");
await mobile.locator(".phone-add").tap();for(let i=0;i<16;i++){await quick.locator("#quick-add-title").fill("Notice audit "+i);await quick.locator(i<15?".quick-add-continue":".quick-add-submit").tap();if(i<15)await page.waitForFunction(()=>document.querySelector("#quick-add-title").value==="");}await quick.waitFor({state:"hidden"});
const check=mobile.getByRole("checkbox",{name:"Toggle completion for Notice audit 0",exact:true}),notice=page.locator(".task-undo-notice");
await check.click();await notice.waitFor({state:"visible"});await notice.locator(".task-undo-apply").focus({preventScroll:true});
const summary=mobile.locator(".phone-completed summary");await summary.waitFor({state:"visible"});
for(const [width,height] of [[320,560],[390,800],[667,375],[667,300]]){
await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,document.scrollingElement.scrollHeight));await page.waitForTimeout(200);
const m=await page.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height}},notice=document.querySelector(".task-undo-notice"),dock=document.querySelector(".phone-bottom"),last=[...document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task-detail")].at(-1),summary=document.querySelector(".phone-completed summary"),hit=e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {hit:e.contains(t),blockedBy:t?.closest(".task-undo-notice")?"notice":t?.closest(".phone-bottom")?"dock":t?.tagName}},a=rect(notice),b=rect(dock);return {viewport:[innerWidth,innerHeight],notice:a,dock:b,last:rect(last),summary:rect(summary),lastHit:hit(last),summaryHit:hit(summary),atMax:document.scrollingElement.scrollHeight-innerHeight-scrollY<2}});
console.log("UX_UNDO_BOTTOM",JSON.stringify({style,...m}));
}
await ctx.close();}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
