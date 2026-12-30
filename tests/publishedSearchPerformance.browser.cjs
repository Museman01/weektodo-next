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
  const start=Date.now();
  await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
  await input.fill("PageMatch");
  await search.getByRole("button",{name:"All: 137",exact:true}).waitFor();
  const elapsed=Date.now()-start;
  const options=search.getByRole("option"),next=search.getByRole("button",{name:"Next results"}),prev=search.getByRole("button",{name:"Previous results"}),range=search.locator(".search-pagination [role=status]");
  const selected=search.locator('[role="option"][aria-selected="true"] strong');
  const checkActive=async(name,expectedRange)=>{
    assert.equal(await selected.innerText(),name);
    assert.equal(await range.innerText(),expectedRange);
    assert.ok(await input.evaluate(el=>el===document.activeElement));
    await page.waitForFunction(el=>{
      const list=el.closest(".search-results").getBoundingClientRect(),r=el.getBoundingClientRect();
      return r.top>=list.top-1&&r.bottom<=list.bottom+1;
    },await selected.elementHandle());
  };
  // Count actual date formatter construction inside the built browser app.
  // Merely moving the active result within a page must not rebuild every label.
  await page.evaluate(()=>{
    const Original=Intl.DateTimeFormat;
    window.searchFormatterCalls=0;
    const count=args=>{
      const o=args[1];
      if(o?.year==="numeric"&&o?.month==="short"&&o?.day==="numeric")window.searchFormatterCalls++;
    };
    Intl.DateTimeFormat=new Proxy(Original,{
      construct(target,args,newTarget){count(args);return Reflect.construct(target,args,newTarget)},
      apply(target,thisArg,args){count(args);return Reflect.apply(target,thisArg,args)},
    });
  });
  const firstContext=await options.first().locator(".search-copy small").first().innerText();
  assert.match(firstContext,/Jan 1, 2032/);
  for(let i=0;i<5;i++)await input.press("ArrowDown");
  await checkActive("PageMatch 005","1–60 of 137");
  for(let i=0;i<5;i++)await input.press("ArrowUp");
  await checkActive("PageMatch 000","1–60 of 137");
  const formatterCalls=await page.evaluate(()=>window.searchFormatterCalls);
  assert.ok(formatterCalls>0,"published baseline is expected to recreate date formatters");
  console.log("PUBLISHED_BASELINE_SEARCH_FORMATTERS "+formatterCalls);

  assert.deepEqual(errors,[]);await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
