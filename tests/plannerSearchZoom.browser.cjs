const assert=require("node:assert/strict");
async function reviewSearchZoom(browser,engine,options={}){
 const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",reducedMotion:"reduce",serviceWorkers:"block"});
 try{
   const page=await ctx.newPage(),errors=[],fail=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   await page.locator(".desktop-planner").waitFor();
   const welcome=page.locator("#welcomeModal");
   if(!options.isolatedPreview||await welcome.isVisible()){
     await welcome.getByRole("button",{name:/Next/}).waitFor();
     for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
     await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   }
   await page.locator(".desktop-planner .new-todo-input").first().waitFor();
   const rail=page.locator(".desktop-planner .side-bar"),settings=page.locator("#configModal"),search=page.locator(".global-search"),input=search.locator("input");
   await page.evaluate(async dbName=>{
     const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,4);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
     try{await new Promise((resolve,reject)=>{const tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists");tx.oncomplete=resolve;tx.onabort=reject;for(let i=0;i<75;i++){const date=new Date(Date.UTC(2032,0,i+1)).toISOString().slice(0,10).replace(/-/g,"");
      store.put([{text:"SearchZoom "+String(i).padStart(3,"0"),listId:date,checked:false,desc:"",subTaskList:[],color:"none",time:null,alarm:false,repeatingEvent:null}],date);}});}finally{db.close();}
   },options.isolatedPreview?"weekToDo-demo-next-preview-20270101-glass":"weekToDo");
   await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
   const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   await settings.locator('.choice-card[data-week-background="glassClear"]').click();await page.locator('#app-container[data-week-background="glassClear"]').waitFor();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   for(const [zoom,height] of [[100,840],[160,840],[200,840],[200,700]]){
     await page.setViewportSize({width:1920,height:840});
     await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
     await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
     await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
     await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await page.setViewportSize({width:1920,height});
     // A hidden Bootstrap dialog can still be completing backdrop removal.
     // Keyboard shortcuts intentionally stay blocked during that dismissal.
     await page.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
     const shortcutState=await page.evaluate(()=>({active:document.activeElement?.tagName,id:document.activeElement?.id,bodyModal:document.body.classList.contains("modal-open")}));
     await page.keyboard.press("Control+k");
     try{await search.waitFor();}catch(error){console.log("SEARCH SHORTCUT NOT OPEN",engine,zoom,height,shortcutState);throw error;}
     await input.fill("SearchZoom");
     await search.getByRole("button",{name:"All: 75",exact:true}).waitFor();
     let wrong=0,overscroll=0,unreachable=0,overflow=0,records=[];
     async function audit(key,i){
       if(key)await input.press(key);
       // Ensure the keyboard action and Vue DOM updates have settled.
       await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
       const m=await search.evaluate(d=>{
         const list=d.querySelector(".search-results"),row=d.querySelector('.search-result[aria-selected="true"]'),r=row.getBoundingClientRect(),lr=list.getBoundingClientRect(),dr=d.getBoundingClientRect();
         const x=r.left+r.width/2,y=r.top+r.height/2;
         const controls=[d.querySelector(".search-close"),d.querySelector(".search-field"),...d.querySelectorAll(".search-page-controls button")];
         const controlsFit=controls.every(b=>{const q=b.getBoundingClientRect();return q.top>=0&&q.bottom<=innerHeight+1&&q.left>=0&&q.right<=innerWidth+1;});
         return {title:row.querySelector("strong").textContent,zoom:row.currentCSSZoom,list:{top:lr.top,bottom:lr.bottom,height:lr.height,scroll:list.scrollTop},row:{top:r.top,bottom:r.bottom,height:r.height},dialog:{top:dr.top,bottom:dr.bottom,height:dr.height},viewport:innerHeight,controlsFit,hit:row.contains(document.elementFromPoint(x,y)),withinList:r.top>=lr.top-1&&r.bottom<=lr.bottom+1,focus:d.querySelector("input")===document.activeElement};
       });
       const expected="SearchZoom "+String(i).padStart(3,"0");if(m.title!==expected||!m.focus)wrong++;
       if(!m.withinList&&m.row.height<=m.list.height+1)overscroll++;
       if(!m.hit)unreachable++;if(m.dialog.top<-1||m.dialog.bottom>height+1||!m.controlsFit)overflow++;
       if(!m.hit||!m.withinList||!m.controlsFit||m.title!==expected||!m.focus||records.length===0)records.push({key,i,m});
     }
     await audit(null,0);
     for(let i=1;i<=18;i++)await audit("ArrowDown",i);
     for(let i=17;i>=0;i--)await audit("ArrowUp",i);
     await audit("ArrowUp",74);await audit("ArrowDown",0);
     await audit("PageDown",60);await audit("ArrowDown",61);
     await audit("PageUp",1);await audit("ArrowUp",0);
     const result={zoom,height,wrong,overscroll,unreachable,overflow,sample:records.slice(0,6)};
     console.log("SEARCH ZOOM AUDIT",engine,JSON.stringify(result));
     if(wrong||overscroll||unreachable||overflow)fail.push(result);
     await input.press("Escape");await search.waitFor({state:"hidden"});
   }
   if(options.isolatedPreview){
      const isolation=await page.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
      assert.equal(isolation.normal,null);
      assert.equal(isolation.preview,true);
      assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
      assert.ok(!isolation.dbs.includes("weekToDo"));
   }
   assert.deepEqual(errors,[]);assert.deepEqual(fail,[],"keyboard-selected search result must remain visible and correctly selected at user zoom");console.log("SEARCH ZOOM PASS",engine);
 }finally{await ctx.close();}
}
module.exports={reviewSearchZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewSearchZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
