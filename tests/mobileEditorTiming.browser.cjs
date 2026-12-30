const assert=require("node:assert/strict");
const {chromium}=require("/tmp/editor-timing/node_modules/playwright");
const median=values=>{const s=[...values].sort((a,b)=>a-b);return s[Math.floor(s.length/2)]};
const p90=values=>{const s=[...values].sort((a,b)=>a-b);return s[Math.ceil(s.length*.9)-1]};
const note="**Long note**\n"+"- [Reference](https://example.com) and planning details for a task.\n".repeat(120);
const sequence=["before","after","after","before","before","after"];
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const all={before:[],after:[]};
  for(const kind of sequence){
   const context=await browser.newContext({viewport:{width:390,height:840},isMobile:true,hasTouch:true,locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   try{
    await page.goto("http://127.0.0.1:"+(kind==="before"?8765:8766)+"/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const phone=page.locator(".phone-planner");await phone.locator(".phone-add").waitFor();
    await page.evaluate(async note=>{
     const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("");
     const db=await new Promise((ok,fail)=>{const req=indexedDB.open("weekToDo",4);req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
     try{await new Promise((ok,fail)=>{
      const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      tx.objectStore("todo_lists").put([{text:"Editor timing fixture",listId:date,checked:false,desc:note,subTaskList:Array.from({length:50},(_,i)=>({text:"Review https://example.com/item-"+i,checked:false,editing:false})),color:"none",priority:0,tags:[],alarm:false,time:null,repeatingEvent:null}],date);
     });}finally{db.close();}
    },note);
    await page.reload();await phone.locator(".phone-add").waitFor();
    const row=phone.locator(".phone-task-detail").filter({hasText:"Editor timing fixture"});await row.waitFor();await row.click();
    const modal=page.locator("#toDoModal");await modal.waitFor({state:"visible"});
    assert.equal(await modal.locator(".sub-task").count(),50);
    await modal.locator(".task-note-summary").click();const field=modal.locator("#task-note-field");await field.waitFor();
    assert.equal(await field.inputValue(),note);
    const cdp=await context.newCDPSession(page);await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
    const sample=await page.evaluate(async()=>{
     const field=document.querySelector("#task-note-field"),original=Document.prototype.createElement;
     let templates=0;
     Document.prototype.createElement=function(tag,...args){if(String(tag).toLowerCase()==="template")templates++;return original.call(this,tag,...args)};
     const records=[];
     const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
     try{
      for(let i=0;i<24;i++){
       await raf();
       const t=performance.now();
       field.value+="x";
       field.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertText",data:"x"}));
       // Vue updates are queued as microtasks. Let the event and render flush
       // finish before measuring the subsequent browser frame.
       await Promise.resolve();await Promise.resolve();
       const flush=performance.now()-t;
       await raf();
       records.push({flush,frame:performance.now()-t});
      }
      return {records:records.slice(4),templates,length:field.value.length};
     }finally{Document.prototype.createElement=original;}
    });
    assert.equal(sample.length,note.length+24);
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:1});
    await field.press("Control+Enter");await field.waitFor({state:"hidden"});
    await modal.locator(".task-note-summary").click();await field.waitFor();
    assert.equal(await field.inputValue(),note+"x".repeat(24));
    assert.deepEqual(errors,[]);
    const flush=sample.records.map(x=>x.flush),frame=sample.records.map(x=>x.frame);
    const result={kind,templates:sample.templates,flushMedian:median(flush),flushP90:p90(flush),frameMedian:median(frame),frameP90:p90(frame),over16msFlush:flush.filter(x=>x>16.7).length};
    console.log("EDITOR_TIMING_SAMPLE "+JSON.stringify(result));all[kind].push(result);
   }finally{await context.close();}
  }
  assert.ok(all.before.every(x=>x.templates>0)&&all.after.every(x=>x.templates===0),"baseline and candidate excerpt behavior must differ");
  for(const kind of ["before","after"]){
   const s=all[kind];const totals={kind,samples:s.length};
   for(const key of ["flushMedian","flushP90","frameMedian","frameP90","over16msFlush","templates"])totals[key]=median(s.map(x=>x[key]));
   console.log("EDITOR_TIMING_SUMMARY "+JSON.stringify(totals));
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
