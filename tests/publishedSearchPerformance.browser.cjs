const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const base=new URL(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base.href);
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),search=page.locator(".global-search"),input=search.locator("input");
  await mobile.locator(".phone-add").waitFor();
  // Synthetic data, in a fresh isolated test profile only. Separate dates keep navigation realistic.
  await page.evaluate(async dbName=>{
   const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,4);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   try{
    await new Promise((resolve,reject)=>{
     const tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists");
     tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
     for(let i=0;i<137;i++){
      const date=new Date(Date.UTC(2032,0,i+1)).toISOString().slice(0,10).replace(/-/g,"");
      const task={text:"PageMatch "+String(i).padStart(3,"0"),listId:date,checked:i>=72,desc:"",subTaskList:[],color:"none",time:null,alarm:false,repeatingEvent:null};
      store.put([task,...Array.from({length:75},(_,j)=>({...task,text:"Archive entry "+i+" "+j,checked:false}))],date);
     }
    });
   }finally{db.close()}
  },base.pathname.startsWith("/webdav-auto-preview/")?"weekToDo-webdav-preview":"weekToDo");
  // Close the search from the event loop while indexing the large archive.
  // A superseded generation must stop and never publish partial results.
  await page.evaluate(()=>{
    const original=JSON.stringify;window.indexRecords=0;window.cancelledAt=null;
    window.restoreSearchStringify=()=>{JSON.stringify=original};
    JSON.stringify=function(value,...args){
      if(Array.isArray(value)&&typeof value[0]==="string"&&/^(PageMatch|Archive entry)/.test(value[0])){
        if(++window.indexRecords===1)setTimeout(()=>{
          window.cancelledAt=window.indexRecords;
          document.querySelector(".global-search .search-close")?.click();
        },0);
      }
      return original(value,...args);
    };
  });
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  await page.waitForFunction(()=>window.cancelledAt!==null);await search.waitFor({state:"hidden"});
  await page.waitForTimeout(70);
  const cancellation=await page.evaluate(()=>{window.restoreSearchStringify();return {at:window.cancelledAt,final:window.indexRecords}});
  assert.ok(cancellation.at>=10412,JSON.stringify(cancellation));
  assert.equal(cancellation.final,cancellation.at);
  assert.equal(await search.getByRole("option").count(),0);
  console.log("PUBLISHED_SEARCH_INDEX_CANCEL "+JSON.stringify(cancellation));

  assert.deepEqual(errors,[]);await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
