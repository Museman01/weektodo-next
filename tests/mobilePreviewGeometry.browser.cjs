const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const builds = {
 before: ["https://test1.538021.xyz/next-preview-20261230/review?rev=20261230-1725", "weekToDo-demo-next-preview-20261230"],
 after: ["https://test1.538021.xyz/next-preview-20261230-perf/review?rev=20261230-1748", "weekToDo-demo-next-preview-20261230-perf"],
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
 for(const [size,noMove] of [[80,false],[80,true],[250,true],[250,false],[80,true],[80,false],[250,false],[250,true]]){
  const label="after",theme="glass";
  const [url,dbName]=builds[label];
  const ctx=await browser.newContext({viewport:{width:390,height:840},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference",timezoneId:"Asia/Shanghai"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  try {
   await page.goto(url,{waitUntil:"domcontentloaded"});
   const mobile=page.locator(".phone-planner"),rows=mobile.locator(".phone-task"),nav=mobile.locator(".phone-dock-destinations button");
   await mobile.locator(".phone-add").waitFor({timeout:30000});
   await rows.first().waitFor();
   await page.evaluate(async ({dbName,size})=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try {
     const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");
     const tasks=Array.from({length:size},(_,i)=>({text:"Performance sample "+String(i).padStart(3,"0"),listId:today,checked:false,desc:"",subTaskList:[],color:"none",time:null,alarm:false,repeatingEvent:null,priority:0,tags:[]}));
     await new Promise((resolve,reject)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.objectStore("todo_lists").put(tasks,today)});
    }finally{db.close()}
   },{dbName,size});
   await page.reload({waitUntil:"domcontentloaded"});
   await mobile.getByText("Performance sample "+String(size-1).padStart(3,"0"),{exact:true}).waitFor({state:"attached",timeout:30000});
   await nav.nth(0).click();
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(650);
   if(noMove)await page.addStyleTag({content:".phone-task-list .week-row-move{transition:none!important;animation:none!important;}"});
   assert.equal(await rows.count(),size);
   const counts=await page.evaluate(()=>{
    const d=document.querySelector(".desktop-planner"),p=document.querySelector(".phone-planner");
    return {total:document.querySelectorAll("*").length,hiddenDesktop:d.querySelectorAll("*").length,hiddenRows:d.querySelectorAll(".inline-todo-item").length,phoneRows:p.querySelectorAll(".phone-task").length,theme:document.querySelector("#app-container").dataset.weekBackground,blur:getComputedStyle(p.querySelector(".phone-navigation")).backdropFilter};
   });
   assert.equal(counts.theme,"glassJade");
   const session=await ctx.newCDPSession(page);
   await session.send("Performance.enable");
   await session.send("Emulation.setCPUThrottlingRate",{rate:4});
   const row=rows.filter({hasText:"Performance sample 000"}).first(),detail=page.locator("#toDoModal");
   await page.evaluate(()=>{
    const original=Element.prototype.getBoundingClientRect;
    const calls={rowRects:0,allRects:0,distinctRows:new Set()};
    window.__geometryCalls=calls;
    Element.prototype.getBoundingClientRect=function(){
     calls.allRects++;
     if(this.matches(".phone-task")){calls.rowRects++;calls.distinctRows.add(this);}
     return original.apply(this,arguments);
    };
   });
   const complete=await observe(page,session,async()=>{
    await row.locator(".phone-check").tap();
    await mobile.locator(".phone-completed").waitFor({state:"visible"});
    await page.waitForTimeout(700);
   });
   const geometry=await page.evaluate(()=>{const g=window.__geometryCalls;return {rowRects:g.rowRects,allRects:g.allRects,distinctRows:g.distinctRows.size}});
   assert.deepEqual(errors,[]);
   const result={label,theme,size,noMove,counts,complete,geometry};
   results.push(result);console.log("PERF_SAMPLE "+JSON.stringify(result));
  }finally{await ctx.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
