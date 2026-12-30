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
  assert.ok(cancellation.at>0&&cancellation.at<10412,JSON.stringify(cancellation));
  assert.equal(cancellation.final,cancellation.at,"cancelled index must stop rather than finish in background");
  assert.equal(await search.getByRole("option").count(),0);
  console.log("SEARCH_INDEX_CANCEL "+JSON.stringify(cancellation));
  // A reopened dialog reads a fresh snapshot and returns all matches.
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
  assert.equal(formatterCalls,0,"keyboard navigation must not recreate date formatters for search rows");
  console.log("10 same-page arrow presses: "+formatterCalls+" additional search date formatters; visible date text preserved.");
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
  for(const viewport of [{width:320,height:800},{width:390,height:840},{width:667,height:375}]){
    await page.setViewportSize(viewport);
    const layout=await options.first().evaluate(el=>{
      const r=el.getBoundingClientRect(),icon=el.querySelector(":scope > i"),title=el.querySelector("strong"),
        i=icon.getBoundingClientRect(),t=title.getBoundingClientRect(),parent=el.closest(".search-results");
      return {height:r.height,title:parseFloat(getComputedStyle(title).fontSize),icon:parseFloat(getComputedStyle(icon).fontSize),
        aligned:Math.abs(i.top-t.top)<=5,nonoverlap:i.right<t.left,overflow:parent.scrollWidth>parent.clientWidth+1};
    });
    assert.ok(layout.height>=44&&layout.title>=16&&layout.icon>=19&&layout.aligned&&layout.nonoverlap&&!layout.overflow,JSON.stringify(layout));
  }
  await page.setViewportSize({width:320,height:800});
  await input.press("ArrowUp");await checkActive("PageMatch 136","121–137 of 137");
  assert.match(await selected.evaluate(el=>getComputedStyle(el).textDecorationLine),/line-through/);
  await input.press("ArrowDown");await checkActive("PageMatch 000","1–60 of 137");
  assert.equal(await selected.evaluate(el=>getComputedStyle(el).textDecorationLine),"none");
  console.log("320/390 portrait and landscape search rows: aligned leading icons, readable title and completed strike passed.");

  await input.press("PageDown");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("ArrowUp");await checkActive("PageMatch 059","1–60 of 137");
  await input.press("ArrowDown");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("PageDown");await checkActive("PageMatch 120","121–137 of 137");
  await input.press("PageUp");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("PageUp");await checkActive("PageMatch 000","1–60 of 137");
  assert.equal(await search.evaluate(el=>el.scrollTop),0);
  // Android browsers can keep the layout viewport tall while the onscreen
  // keyboard shrinks and shifts only visualViewport. Preserve query, scope,
  // current page and focused result; keep navigation above the keyboard.
  const setViewport=async(height,offsetTop,scale=1)=>page.evaluate(({height,offsetTop,scale})=>{
    const vv=window.visualViewport;
    for(const [key,value] of Object.entries({height,offsetTop,scale}))Object.defineProperty(vv,key,{configurable:true,value});
    vv.dispatchEvent(new Event("resize"));vv.dispatchEvent(new Event("scroll"));
  },{height,offsetTop,scale});
  const resetViewport=()=>page.evaluate(()=>{
    const vv=window.visualViewport;
    for(const key of ["height","offsetTop","scale"])delete vv[key];
    vv.dispatchEvent(new Event("resize"));
  });
  const checkCompact=async(top,bottom)=>{
    await page.waitForFunction(({top,bottom})=>{
      const d=document.querySelector(".global-search"),r=d.getBoundingClientRect(),panel=d.querySelector(".global-search-panel"),
        list=d.querySelector(".search-results"),lr=list.getBoundingClientRect();
      const controls=[d.querySelector(".search-field"),d.querySelector(".search-scope"),d.querySelector(".search-close"),d.querySelector(".search-filters"),d.querySelector(".search-footer")].filter(Boolean);
      return d.classList.contains("search-compact")&&r.top>=top-1&&r.bottom<=bottom+1&&lr.height>=48
        &&d.scrollHeight-d.clientHeight<=2&&panel.scrollWidth<=panel.clientWidth+1
        &&controls.every(el=>{const b=el.getBoundingClientRect();return b.top>=r.top-1&&b.bottom<=r.bottom+1&&b.left>=r.left-1&&b.right<=r.right+1});
    },{top,bottom});
    assert.equal(await input.inputValue(),"PageMatch");
    assert.equal(await input.evaluate(el=>document.activeElement===el),true);
  };
  await input.press("PageDown");await checkActive("PageMatch 060","61–120 of 137");
  await input.press("ArrowDown");await input.press("ArrowDown");await checkActive("PageMatch 062","61–120 of 137");
  await setViewport(252,38);await checkCompact(38,290);
  await checkActive("PageMatch 062","61–120 of 137");
  await input.press("PageDown");await checkActive("PageMatch 122","121–137 of 137");
  await input.dispatchEvent("compositionstart",{data:""});
  await input.press("Enter");await input.press("Escape");
  assert.equal(await search.isVisible(),true);assert.equal(await selected.innerText(),"PageMatch 122");
  await input.dispatchEvent("compositionend",{data:""});
  await setViewport(180,42);
  await page.waitForFunction(()=>{
    const d=document.querySelector(".global-search"),r=d.getBoundingClientRect(),list=d.querySelector(".search-results");
    return d.classList.contains("search-tiny")&&r.top>=41&&r.bottom<=223&&list.clientHeight>=53&&d.scrollHeight>d.clientHeight;
  });
  assert.equal(await input.inputValue(),"PageMatch");
  await setViewport(252,38,2);
  await page.waitForFunction(()=>!document.querySelector(".global-search").classList.contains("search-compact")&&document.querySelector(".global-search").style.getPropertyValue("--search-viewport-height")==="");
  await resetViewport();
  await page.setViewportSize({width:320,height:390});await checkCompact(0,390);
  await checkActive("PageMatch 122","121–137 of 137");
  await page.setViewportSize({width:320,height:800});
  await page.waitForFunction(()=>!document.querySelector(".global-search").classList.contains("search-compact"));
  await input.press("PageUp");await input.press("PageUp");
  await input.press("ArrowUp");await input.press("ArrowUp");await checkActive("PageMatch 000","1–60 of 137");
  assert.equal(await search.evaluate(el=>el.scrollTop),0);
  console.log("320px search keyboard viewport: simulated 252px/38px and 180px/42px, actual 390px height, filtered results and pagination stay reachable; IME, pinch and restoration pass.");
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
  // Switching filters must not repeat title matching against unrelated archive rows.
  await page.evaluate(()=>{
    const original=String.prototype.includes;window.archiveFilterScans=0;
    window.restoreArchiveIncludes=()=>{String.prototype.includes=original};
    String.prototype.includes=function(term,...args){
      if(term==="pagematch"&&String(this).startsWith("archive entry "))window.archiveFilterScans++;
      return original.call(this,term,...args);
    };
  });
  await search.getByRole("button",{name:"To do: 72",exact:true}).click();
  assert.equal(await range.innerText(),"1–60 of 72");
  await search.getByRole("button",{name:"All: 137",exact:true}).click();
  assert.equal(await range.innerText(),"1–60 of 137");
  await search.getByRole("button",{name:"Completed: 65",exact:true}).click();
  assert.equal(await range.innerText(),"1–60 of 65");
  const archiveScans=await page.evaluate(()=>{window.restoreArchiveIncludes();return window.archiveFilterScans});
  assert.equal(archiveScans,0,"completion filters must reuse the query result");
  console.log("SEARCH_FILTER_ARCHIVE_SCANS "+archiveScans);
  await next.click();assert.equal(await range.innerText(),"61–65 of 65");
  // A narrower query must inspect only the previous candidates; deleting
  // characters restores all results by searching the full snapshot again.
  await input.fill("PageM");
  assert.equal(await search.getByRole("button",{name:"All: 137",exact:true}).count(),1);
  await page.evaluate(()=>{
    const original=String.prototype.includes;window.archiveNarrowScans=0;
    window.restoreNarrowIncludes=()=>{String.prototype.includes=original};
    String.prototype.includes=function(term,...args){
      if(typeof term==="string"&&term.startsWith("pagem")&&String(this).startsWith("archive entry "))window.archiveNarrowScans++;
      return original.call(this,term,...args);
    };
  });
  await input.fill("PageMa");
  assert.equal(await search.getByRole("button",{name:"All: 137",exact:true}).count(),1);
  await input.fill("PageMatch");
  assert.equal(await search.getByRole("button",{name:"All: 137",exact:true}).count(),1);
  await input.fill("PageMatch 136");assert.equal(await options.count(),1);
  const narrowScans=await page.evaluate(()=>{window.restoreNarrowIncludes();return window.archiveNarrowScans});
  assert.equal(narrowScans,0);
  console.log("SEARCH_NARROW_ARCHIVE_SCANS "+narrowScans);
  assert.equal(await range.count(),0);
  await input.fill("PageMatch");assert.equal(await range.innerText(),"1–60 of 65");
  await next.click();assert.equal(await range.innerText(),"61–65 of 65");
  await options.last().click();await search.waitFor({state:"hidden"});
  assert.equal(await search.evaluate(el=>el.style.getPropertyValue("--search-viewport-height")),"");
  await page.waitForFunction(()=>document.querySelectorAll(".global-search .search-result").length===0);
  await page.locator("#toDoModal .task-title-display").getByText("PageMatch 136",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("10,412 synthetic tasks; 137 matching results across three pages; no duplicates, filters reset, keyboard and task navigation, index + first results in "+elapsed+" ms.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
