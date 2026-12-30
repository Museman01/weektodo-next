const assert=require("node:assert/strict");
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
 for(const motion of ["no-preference","reduce"]){
  const ctx=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:motion});
  const page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add"),modal=page.locator("#toDoModal");
  await mobile.locator(".phone-add").tap();await form.locator("#quick-add-title").fill("Subtask motion audit");await form.locator(".quick-add-submit").tap();await form.waitFor({state:"hidden"});
  await mobile.locator(".phone-task-detail").filter({hasText:"Subtask motion audit"}).tap();await modal.waitFor({state:"visible"});
  await page.waitForTimeout(450);
  await modal.locator(".task-add-subtask").tap();
  for(const text of ["Alpha first","Bravo second","Charlie third","Delta fourth"]){await modal.locator("#new-sub-task").fill(text);await modal.locator("#new-sub-task").press("Enter");await modal.locator(".task-subtask-row").filter({hasText:text}).waitFor();}
  await modal.locator("#new-sub-task").press("Escape");await page.waitForTimeout(300);
  await modal.locator(".task-subtask-sort-toggle").tap();
  const handle=modal.getByRole("button",{name:"Drag Delta fourth to reorder",exact:true});
  const start=await handle.boundingBox(),target=await modal.locator(".sub-task").first().boundingBox();
  const x=start.x+start.width/2,y=start.y+start.height/2,to=target.y+target.height*.2;
  const cdp=await ctx.newCDPSession(page),send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
  await send("touchStart",[{x,y,id:1}]);await send("touchMove",[{x,y:(y+to)/2,id:1}]);await send("touchMove",[{x,y:to,id:1}]);
  await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task[data-sort-drop=before]")?.textContent.includes("Alpha first"));
  await page.evaluate(()=>{
   window.sortFrames=[];const row=[...document.querySelectorAll("#toDoModal .sub-task")].find(el=>el.textContent.includes("Delta fourth")),start=performance.now();
   function frame(){window.sortFrames.push(row.getBoundingClientRect().top);if(performance.now()-start<650)requestAnimationFrame(frame)}frame();
  });
  await send("touchEnd",[]);await page.waitForFunction(()=>document.querySelector("#toDoModal .sub-task")?.textContent.includes("Delta fourth"));await page.waitForTimeout(670);
  const frames=await page.evaluate(()=>window.sortFrames),lo=Math.min(...frames),hi=Math.max(...frames);const middle=frames.filter(y=>y>lo+1&&y<hi-1).length;console.log("UX_SUBTASK_SORT_MOTION",JSON.stringify({motion,start:frames[0],end:frames.at(-1),middle}));assert.ok(motion==="reduce"?middle===0:middle>=3,JSON.stringify(frames));
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
