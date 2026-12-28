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
  await input.dispatchEvent("compositionstart",{data:""});
  for(const key of ["ArrowDown","ArrowUp","PageDown","PageUp","Enter","Escape"]) await input.press(key);
  assert.equal(await search.isVisible(),true);
  assert.equal(await input.inputValue(),"PageMatch");
  assert.equal(await selected.innerText(),"PageMatch 000");
  assert.equal(await search.evaluate(el=>el.scrollTop),0);
  await search.dispatchEvent("cancel",{cancelable:true});
  assert.equal(await search.isVisible(),true);
  await input.dispatchEvent("compositionend",{data:""});
  for(const key of ["Enter","Escape"]) assert.equal(await input.evaluate((el,key)=>el.dispatchEvent(new KeyboardEvent("keydown",{key,keyCode:229,bubbles:true,cancelable:true})),key),false);
  await input.press("ArrowUp");await checkActive("PageMatch 136","121–137 of 137");
  await input.press("ArrowDown");await checkActive("PageMatch 000","1–60 of 137");
  await input.press("PageDown");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("ArrowUp");await checkActive("PageMatch 059","1–60 of 137");
  await input.press("ArrowDown");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("PageDown");await checkActive("PageMatch 120","121–137 of 137");
  await input.press("PageUp");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("PageUp");await checkActive("PageMatch 000","1–60 of 137");
  assert.equal(await search.evaluate(el=>el.scrollTop),0);
  const all=[];
  for(let i=0;i<3;i++){
   assert.equal(await range.innerText(),["1–60 of 137","61–120 of 137","121–137 of 137"][i]);
   assert.equal(await options.count(),[60,60,17][i]);
   all.push(...await options.locator("strong").allTextContents());
   assert.equal(await prev.isDisabled(),i===0);
   assert.equal(await next.isDisabled(),i===2);
   assert.ok(await search.locator(".search-pagination").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(i<2){
    await options.last().scrollIntoViewIfNeeded();
    await next.focus();await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
    await page.waitForFunction(()=>document.querySelector(".search-results").scrollTop===0);
   }
  }
  assert.equal(new Set(all).size,137);
  assert.equal(all[0],"PageMatch 000");assert.equal(all.at(-1),"PageMatch 136");
  await prev.click();assert.equal(await range.innerText(),"61–120 of 137");
  await search.getByRole("button",{name:"Completed: 65",exact:true}).click();
  assert.equal(await range.innerText(),"1–60 of 65");
  await next.click();assert.equal(await range.innerText(),"61–65 of 65");
  await input.fill("PageMatch 136");assert.equal(await options.count(),1);
  assert.equal(await range.count(),0);
  await input.fill("PageMatch");assert.equal(await range.innerText(),"1–60 of 65");
  await next.click();assert.equal(await range.innerText(),"61–65 of 65");
  await options.last().click();await search.waitFor({state:"hidden"});
  await page.locator("#toDoModal .task-title-display").getByText("PageMatch 136",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("10,412 synthetic tasks; 137 matching results across three pages; no duplicates, filters reset, keyboard and task navigation, index + first results in "+elapsed+" ms.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
