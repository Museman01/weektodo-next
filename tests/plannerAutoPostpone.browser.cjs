const assert=require("node:assert/strict");
async function reviewAutoPostpone(browser,engine){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
 try {
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.clock.install({time:new Date("2027-01-02T04:00:00Z")});
  await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
  await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
  const today="20270102",yesterday="20270101",title="Unfinished yesterday must survive",existing="Existing today task";
  await p.locator("#list"+today+" .loading-spinner").waitFor({state:"hidden"});
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem("config")).lastDayOpened==="20270102");
  await p.evaluate(async({today,yesterday,title,existing})=>{
    const db=await new Promise((r,j)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
    try{await new Promise((r,j)=>{
      const tx=db.transaction("todo_lists","readwrite"),s=tx.objectStore("todo_lists");
      const row=(text,listId)=>({text,listId,checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});
      s.put([row(title,yesterday)],yesterday);s.put([row(existing,today)],today);
      tx.oncomplete=r;tx.onabort=()=>j(tx.error)
    })}finally{db.close()}
    const config=JSON.parse(localStorage.getItem("config"));config.moveOldTasks=true;config.lastDayOpened=yesterday;localStorage.setItem("config",JSON.stringify(config));
  },{today,yesterday,title,existing});
  await p.addInitScript(({today,title})=>{
    const real=IDBObjectStore.prototype.put;
    window.postponeAbortCount=0;
    IDBObjectStore.prototype.put=function(v,k){
      const req=real.call(this,v,k);
      if(!sessionStorage.getItem("allowTransferRetry")&&this.name==="todo_lists"&&k===today&&Array.isArray(v)&&v.some(t=>t.text===title)){
        const tx=this.transaction;
        req.addEventListener("success",()=>{window.postponeAbortCount++;try{tx.abort()}catch{}},{once:true});
      }
      return req;
    }
  },{today,title});
  await p.reload();await p.waitForFunction(()=>window.postponeAbortCount>0);
  const read=()=>p.evaluate(async({today,yesterday})=>{
    const db=await new Promise((r,j)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
    try{return await new Promise((r,j)=>{const tx=db.transaction("todo_lists"),s=tx.objectStore("todo_lists");const a=s.get(yesterday),b=s.get(today);tx.oncomplete=()=>r({source:a.result||[],target:b.result||[]});tx.onabort=()=>j(tx.error)})}finally{db.close()}
  },{today,yesterday});
  const data=await read();
  console.log("AUTO POSTPONE FAILURE SNAPSHOT",engine,JSON.stringify(data));
  assert.equal(data.source.filter(t=>t.text===title).length,1,"failed automatic transfer must retain source task");
  assert.equal(data.target.filter(t=>t.text===title).length,0);
  assert.equal(data.target.filter(t=>t.text===existing).length,1);
  await p.locator("#taskCompletionSaveError.show").waitFor({state:"visible"});
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("config")).lastDayOpened),yesterday);
  await p.evaluate(()=>sessionStorage.setItem("allowTransferRetry","yes"));
  await p.reload();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem("config")).lastDayOpened==="20270102");
  const retried=await read();
  assert.equal(retried.source.filter(t=>t.text===title).length,0);
  assert.equal(retried.target.filter(t=>t.text===title).length,1);
  assert.equal(retried.target.filter(t=>t.text===existing).length,1);
  await p.locator("#list"+today).getByText(title,{exact:true}).waitFor();
  await p.reload();await p.locator("#list"+today).getByText(title,{exact:true}).waitFor();
  const reopened=await read();
  assert.equal(reopened.target.filter(t=>t.text===title).length,1);
  assert.deepEqual(errors,[]);
  console.log("AUTO POSTPONE ROLLBACK AND RETRY PASS",engine);
 }finally{await ctx.close();}
}
module.exports={reviewAutoPostpone};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
 const engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{
  const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
  try{await reviewAutoPostpone(browser,engine)}finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1;});
}
