const assert=require("node:assert/strict");
const {chromium}=require("/tmp/search-timing/node_modules/playwright");
const median=values=>{const s=[...values].sort((a,b)=>a-b);return s[Math.floor(s.length/2)]};
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const all={before:[],previous:[],after:[]};
  for(const kind of ["before","previous","after","after","before","previous","previous","after","before"]){
   const context=await browser.newContext({viewport:{width:390,height:840},isMobile:true,hasTouch:true,locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   try{
    await page.goto("http://127.0.0.1:"+(kind==="before"?8765:kind==="previous"?8767:8766)+"/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner");await mobile.locator(".phone-add").waitFor();
    await page.evaluate(async()=>{
     const db=await new Promise((ok,fail)=>{const req=indexedDB.open("weekToDo",4);req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
     try{await new Promise((ok,fail)=>{
      const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);const store=tx.objectStore("todo_lists");
      for(let i=0;i<137;i++){
       const date=new Date(Date.UTC(2032,0,i+1)).toISOString().slice(0,10).replace(/-/g,"");
       const task={text:"PageMatch "+i,listId:date,checked:i>=72,desc:"Archive notes and planning details ".repeat(3),subTaskList:[{text:"Review reference",checked:false}],color:"none",time:null,alarm:false,repeatingEvent:null};
       store.put([task,...Array.from({length:75},(_,j)=>({...task,text:"Archive entry "+i+" "+j,checked:false}))],date);
      }
     });}finally{db.close();}
    });
    const cdp=await context.newCDPSession(page);await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
    const sample=await page.evaluate(async()=>{
     const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
     let previous=performance.now(),gaps=[],tasks=[];
     const obs=typeof PerformanceObserver!=="undefined"&&PerformanceObserver.supportedEntryTypes.includes("longtask")?new PerformanceObserver(entries=>tasks.push(...entries.getEntries().map(e=>e.duration))):null;
     obs?.observe({entryTypes:["longtask"]});
     const timer=setInterval(()=>{const now=performance.now();gaps.push(now-previous);previous=now;},8);
     try{
      const began=performance.now();
      document.querySelector(".phone-toolbar button:has(.bi-search)").click();
      await Promise.resolve();await Promise.resolve();
      const input=document.querySelector(".global-search input");input.value="PageMatch";input.dispatchEvent(new InputEvent("input",{bubbles:true}));
      while(document.querySelectorAll(".global-search [role=option]").length!==60){
       if(performance.now()-began>20000)throw new Error("search timed out");await raf();
      }
      const ready=performance.now()-began;
      await raf();await new Promise(resolve=>setTimeout(resolve,30));
      return {ready,maxTimerGap:Math.max(0,...gaps),longTasks:tasks.length,maxLongTask:Math.max(0,...tasks)};
     }finally{clearInterval(timer);obs?.disconnect();}
    });
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:1});
    await page.locator(".global-search").getByRole("button",{name:"All: 137",exact:true}).waitFor();assert.equal(await page.locator(".global-search [role=option]").count(),60);assert.deepEqual(errors,[]);
    const result={kind,...sample};console.log("SEARCH_TIMING_SAMPLE "+JSON.stringify(result));all[kind].push(result);
   }finally{await context.close();}
  }
  for(const kind of ["before","previous","after"]){const s=all[kind],summary={kind,samples:s.length};for(const key of ["ready","maxTimerGap","longTasks","maxLongTask"])summary[key]=median(s.map(x=>x[key]));console.log("SEARCH_TIMING_SUMMARY "+JSON.stringify(summary));}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
