const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const builds = {
 before: ["http://127.0.0.1:8765/", "weekToDo"],
 after: ["http://127.0.0.1:8766/", "weekToDo"],
};
const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const round = value => Math.round(value*100)/100;
async function metric(session) {
 return Object.fromEntries((await session.send("Performance.getMetrics")).metrics.map(({name,value})=>[name,value]));
}
function diff(before,after) {
 return Object.fromEntries(["TaskDuration","ScriptDuration","LayoutDuration","RecalcStyleDuration","LayoutCount","RecalcStyleCount"].map(k=>[k,round((after[k]-before[k])*(k.endsWith("Duration")?1000:1))]));
}
async function observe(page,session,action) {
 await page.evaluate(()=>{
  const frames=[];let prev=performance.now();const t={frames,active:true};
  function frame(now){if(!t.active)return;frames.push(now-prev);prev=now;requestAnimationFrame(frame)}
  window.__perfFrames=t;requestAnimationFrame(frame);
 });
 const start=await metric(session);
 const started=Date.now();
 await action();
 const elapsed=Date.now()-started;
 const end=await metric(session);
 const frames=await page.evaluate(()=>{
  const t=window.__perfFrames;t.active=false;
  const a=t.frames.slice(1).sort((a,b)=>a-b);
  return {samples:a.length,p95:a.length?a[Math.min(a.length-1,Math.floor(a.length*.95))]:null,over33:a.filter(x=>x>33.4).length};
 });
 return {elapsed, ...diff(start,end),...frames,p95:frames.p95===null?null:round(frames.p95)};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const results=[];
 try {
 for(const [label,theme] of [["before","glass"],["after","glass"],["after","glass"],["before","glass"],["before","glass"],["after","glass"]]){
  const [url,dbName]=builds[label];
  const ctx=await browser.newContext({viewport:{width:390,height:840},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference",timezoneId:"Asia/Shanghai"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  try {
   await page.goto(url,{waitUntil:"domcontentloaded"});
   const mobile=page.locator(".phone-planner"),rows=mobile.locator(".phone-tasks > .phone-task-list .phone-task"),nav=mobile.locator(".phone-dock-destinations button");
   await mobile.locator(".phone-add").waitFor({timeout:30000});
   const welcome=page.locator("#welcomeModal");
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const settings=page.locator("#configModal");
   await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
   await settings.locator("#config-display-tab").click();
   const modern=settings.locator(".background-picker .theme-categories button").first();
   if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   await settings.locator('.choice-card[data-week-background="glassJade"]').click();
   await page.waitForFunction(()=>document.querySelector("#app-container")?.dataset.weekBackground==="glassJade");
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   await page.evaluate(async dbName=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try {
     const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");
     const tasks=Array.from({length:80},(_,i)=>({text:"Performance sample "+String(i).padStart(3,"0")+(i%11===5?" — Longer planning note requiring several lines of mobile wrapping to represent a real user task with text and detailed context.":""),listId:today,checked:false,desc:i%9===4?"Detailed note":"",subTaskList:[],color:"none",time:i%7===3?"09:30":null,alarm:false,repeatingEvent:null,priority:0,tags:[]}));
     await new Promise((resolve,reject)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.objectStore("todo_lists").put([...tasks,...tasks.map((t,i)=>({...t,checked:true,text:"Archived sample "+String(i).padStart(3,"0")}))],today)});
    }finally{db.close()}
   },dbName);
   await page.reload({waitUntil:"domcontentloaded"});
   await mobile.getByText("Performance sample 079",{exact:true}).waitFor({state:"attached",timeout:30000});
   await nav.nth(0).click();
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(650);
   await page.waitForTimeout(200);
   assert.equal(await rows.count(),80);
   const counts=await page.evaluate(()=>{
    const d=document.querySelector(".desktop-planner"),p=document.querySelector(".phone-planner");
    return {total:document.querySelectorAll("*").length,hiddenDesktop:d.querySelectorAll("*").length,hiddenRows:d.querySelectorAll(".inline-todo-item").length,phoneRows:p.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length,archiveRows:p.querySelectorAll(".phone-completed .phone-task").length,theme:document.querySelector("#app-container").dataset.weekBackground,blur:getComputedStyle(p.querySelector(".phone-navigation")).backdropFilter,offscreenRows:p.querySelectorAll(".phone-task[data-phone-motion-offscreen]").length,scrollHeight:document.documentElement.scrollHeight};
   });
   assert.equal(counts.theme,"glassJade");assert.equal(counts.archiveRows,0);assert.equal(counts.offscreenRows,0);
   const session=await ctx.newCDPSession(page);
   await session.send("Performance.enable");
   await session.send("Emulation.setCPUThrottlingRate",{rate:4});
   const scroll=await observe(page,session,async()=>{
    for(let swipe=0;swipe<3;swipe++){
     await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:210,y:650}]});
     for(let j=1;j<=12;j++){
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:210,y:650-j*36}]});
      await page.waitForTimeout(24);
     }
     await page.waitForTimeout(150);
     await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
     await page.waitForTimeout(200);
    }
    await page.waitForTimeout(350);
   });
   scroll.distance=await page.evaluate(()=>scrollY);
   scroll.scrollHeightAfter=await page.evaluate(()=>document.documentElement.scrollHeight);
   console.log("SCROLL_CHECK "+label+" "+JSON.stringify({distance:scroll.distance,counts,scrollHeight:await page.evaluate(()=>document.documentElement.scrollHeight)}));
   assert.ok(scroll.distance>700,JSON.stringify(scroll));
   await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(500);
   const row=rows.filter({hasText:"Performance sample 000"}).first(),detail=page.locator("#toDoModal");
   const open=await observe(page,session,async()=>{
    await row.locator(".phone-task-detail").tap();await detail.waitFor({state:"visible"});await page.waitForTimeout(450);
   });
   await detail.locator(".task-details-close").tap();await detail.waitFor({state:"hidden"});
   await page.waitForTimeout(350);
   await page.evaluate(()=>{
    const marked=new Set();window.__motionAuditMarks=marked;
    const observer=new MutationObserver(records=>{
     for(const entry of records)if(entry.target.hasAttribute("data-phone-motion-offscreen"))marked.add(entry.target);
    });
    observer.observe(document.querySelector(".phone-tasks"),{attributes:true,subtree:true,attributeFilter:["data-phone-motion-offscreen"]});
    window.__motionAuditObserver=observer;
   });
   const complete=await observe(page,session,async()=>{
    await row.locator(".phone-check").tap();
    await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===79);
    await page.waitForTimeout(500);
   });
   complete.marked=await page.evaluate(()=>{window.__motionAuditObserver.disconnect();return window.__motionAuditMarks.size});
   assert.ok(label==="before"?complete.marked===0:complete.marked>=50,JSON.stringify(complete));
   assert.deepEqual(errors,[]);
   const result={label,theme,counts,scroll,open,complete};
   results.push(result);console.log("PERF_SAMPLE "+JSON.stringify(result));
  }finally{await ctx.close()}
 }
 for(const label of Object.keys(builds)){
  const group=results.filter(r=>r.label===label);
  const summary={counts:group[0].counts};
  for(const action of ["scroll","open","complete"])summary[action]=Object.fromEntries(["elapsed","TaskDuration","ScriptDuration","LayoutDuration","RecalcStyleDuration","LayoutCount","RecalcStyleCount","p95","over33"].map(k=>[k,median(group.map(r=>r[action][k]))]));
  console.log("PERF_MEDIAN "+label+" "+JSON.stringify(summary));
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
