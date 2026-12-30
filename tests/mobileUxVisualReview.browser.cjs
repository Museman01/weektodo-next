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
  const trace=()=>page.evaluate(()=>{
    window.subMotion=[];
    const list=document.querySelector("#toDoModal .sub-tasks"),row=[...list.querySelectorAll(".sub-task")].find(el=>el.textContent.includes("Alpha first"));
    const start=performance.now();const sample=()=>{window.subMotion.push({ms:performance.now()-start,y:row.getBoundingClientRect().top,order:[...list.querySelectorAll(".sub-task")].map(x=>x.querySelector(".task-subtask-label").innerText.trim())});if(performance.now()-start<650)requestAnimationFrame(sample);};sample();
  });
  const first=modal.locator(".sub-task").filter({hasText:"Alpha first"}),hit=first.locator(".task-subtask-hit"),box=await hit.boundingBox();
  await trace();await hit.tap();if(motion==="no-preference"){await page.waitForFunction(()=>[...document.querySelectorAll("#toDoModal .sub-task")].some(row=>row.getAnimations().some(a=>a.playState==="running")));const cdp=await ctx.newCDPSession(page);await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}await page.waitForTimeout(670);assert.equal(await modal.locator(".task-subtask-row.checked").count(),1);
  const frames=await page.evaluate(()=>window.subMotion);const lo=Math.min(...frames.map(f=>f.y)),hi=Math.max(...frames.map(f=>f.y));const result={motion,start:frames[0].y,end:frames.at(-1).y,middle:frames.filter(f=>f.y>lo+1&&f.y<hi-1).length,finalOrder:frames.at(-1).order};
  console.log("UX_SUBTASK_COMPLETION",JSON.stringify(result));
  assert.match(result.finalOrder.at(-1),/Alpha first/);assert.ok(motion==="reduce"?result.middle===0:result.middle>=3,JSON.stringify(result));
  const undoText=await modal.locator(".task-undo-notice").allTextContents();await first.locator(".task-subtask-hit").tap();await page.waitForTimeout(300);const final=await modal.locator(".sub-task .task-subtask-label > span").allTextContents();console.log("UX_SUBTASK_COMPLETION_UNDO",JSON.stringify({motion,undoText,manuallyReopenedOrder:final,checked:await modal.locator(".task-subtask-row.checked").count()}));
  if(motion==="reduce"){
   for(const label of ["Bravo second","Charlie third","Delta fourth","Alpha first"]){await modal.locator(".sub-task").filter({hasText:label}).locator(".task-subtask-hit").tap();await page.waitForTimeout(120);}
   assert.ok(await modal.locator("#todo-header").isChecked());
   const notice=modal.locator(".task-undo-notice");await notice.locator(".task-undo-apply").waitFor();
   await notice.locator(".task-undo-apply").tap();await notice.getByText("Undone",{exact:true}).waitFor();
   const outcome={parentChecked:await modal.locator("#todo-header").isChecked(),childrenChecked:await modal.locator(".task-subtask-row.checked").count(),order:await modal.locator(".sub-task .task-subtask-label > span").allTextContents()};console.log("UX_LAST_CHILD_UNDO",JSON.stringify(outcome));assert.equal(outcome.parentChecked,false);assert.equal(outcome.childrenChecked,3);assert.equal(outcome.order[0],"Alpha first");assert.equal(await modal.locator(".sub-task").filter({hasText:"Alpha first"}).locator("input").isChecked(),false);
  }
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
