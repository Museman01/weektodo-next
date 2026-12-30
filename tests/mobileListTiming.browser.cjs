const assert=require("node:assert/strict");
const {chromium}=require("/tmp/list-timing/node_modules/playwright");
const median=values=>{const s=[...values].sort((a,b)=>a-b);return s[Math.floor(s.length/2)]};
const p90=values=>{const s=[...values].sort((a,b)=>a-b);return s[Math.ceil(s.length*.9)-1]};
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const motion of ["no-preference","reduce"]){
   const all={before:[],after:[]};
   for(const kind of ["before","after","after","before","before","after"]){
    const context=await browser.newContext({viewport:{width:390,height:840},isMobile:true,hasTouch:true,locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:motion});
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    try{
     await page.goto("http://127.0.0.1:"+(kind==="before"?8765:8766)+"/");
     const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
     for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
     await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
     const phone=page.locator(".phone-planner");await phone.locator(".phone-add").waitFor();
     await page.evaluate(async()=>{
      const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("");
      const db=await new Promise((ok,fail)=>{const req=indexedDB.open("weekToDo",4);req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
      try{await new Promise((ok,fail)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
       tx.objectStore("todo_lists").put(Array.from({length:80},(_,i)=>({text:"Timing task "+String(i).padStart(2,"0"),listId:date,checked:false,desc:"Reference note",time:"09:30",alarm:false,color:"none",priority:0,tags:[],subTaskList:Array.from({length:8},(_,j)=>({text:"Timing child "+i+" "+j,checked:false,editing:false})),repeatingEvent:null})),date);
      });}finally{db.close();}
     });
     await page.reload();await phone.locator(".phone-add").waitFor();
     const row=phone.locator(".phone-task").filter({hasText:"Timing task 00"}),more=row.locator(".phone-row-action-toggle");await row.waitFor();assert.equal(await phone.locator(".phone-task").count(),80);
     await more.scrollIntoViewIfNeeded();await page.waitForTimeout(300);
     const cdp=await context.newCDPSession(page);await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
     const result=await page.evaluate(async motion=>{
      const toggle = document.querySelector(".phone-task .phone-row-action-toggle");
      const original=Array.prototype.filter,originalRect=Element.prototype.getBoundingClientRect;
      let filters=0,rects=0;
      Array.prototype.filter=function(...args){if(typeof this[0]?.text==="string"&&this[0].text.startsWith("Timing child "))filters++;return original.apply(this,args)};
      Element.prototype.getBoundingClientRect=function(...args){if(this.classList.contains("phone-task"))rects++;return originalRect.apply(this,args)};
      const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const frames=[];
      try{
       for(let i=0;i<14;i++){
        await raf();const t=performance.now();toggle.click();await Promise.resolve();await Promise.resolve();
        const flush=performance.now()-t;
        const expanded=toggle.getAttribute("aria-expanded")==="true";
        if(expanded !== (i%2===0))throw Error("menu state incorrect");
        await raf();frames.push({flush,frame:performance.now()-t});
        // Wait for the user's normal motion to settle, without adding that
        // animation duration to the measured input-to-next-frame interval.
        if(motion==="no-preference")await new Promise(r=>setTimeout(r,280));
        else await raf();
       }
       return {records:frames.slice(2),filters,rects};
      }finally{Array.prototype.filter=original;Element.prototype.getBoundingClientRect=originalRect;}
     },motion);
     await cdp.send("Emulation.setCPUThrottlingRate",{rate:1});
     assert.equal(await more.getAttribute("aria-expanded"),"false");assert.equal(await phone.locator(".phone-task").count(),80);assert.deepEqual(errors,[]);
     const flush=result.records.map(x=>x.flush),frame=result.records.map(x=>x.frame);
     const sample={kind,motion,filters:result.filters,rects:result.rects,flushMedian:median(flush),flushP90:p90(flush),frameMedian:median(frame),frameP90:p90(frame)};
     console.log("MOBILE_LIST_TIMING_SAMPLE "+JSON.stringify(sample));all[kind].push(sample);
    }finally{await context.close();}
   }
   for(const kind of ["before","after"]){
    const s=all[kind],summary={kind,motion,samples:s.length};for(const key of ["filters","rects","flushMedian","flushP90","frameMedian","frameP90"])summary[key]=median(s.map(x=>x[key]));
    console.log("MOBILE_LIST_TIMING_SUMMARY "+JSON.stringify(summary));
   }
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
