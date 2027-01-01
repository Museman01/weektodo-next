const assert=require("node:assert/strict");
async function reviewModePaintBudget(browser,engine){
 const ctx=await browser.newContext({viewport:{width:390,height:840},...(engine==="chromium"?{isMobile:true}:{}),hasTouch:true,locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const today=await page.evaluate(()=>{const d=new Date();return String(d.getFullYear())+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0")});
  await page.evaluate(async id=>{
   const db=await new Promise((r,j)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
   try{await new Promise((r,j)=>{const tx=db.transaction("todo_lists","readwrite");const rows=Array.from({length:150},(_,i)=>({text:"Synthetic paint task "+i,listId:id,checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null}));tx.objectStore("todo_lists").put(rows,id);tx.oncomplete=r;tx.onabort=()=>j(tx.error);})}finally{db.close()}
  },today);
  await page.reload();
  const phone=page.locator(".phone-planner");await phone.getByText("Synthetic paint task 0",{exact:true}).waitFor();
  await phone.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
  const settings=page.locator("#configModal");await settings.locator("#config-display-tab").click();
  const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
  await settings.locator('.choice-card[data-week-background="glassPrism"]').click();await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassPrism");
  await page.evaluate(()=>{
   window.paintTargets=[];const original=Element.prototype.animate;
   Element.prototype.animate=function(frames,options){
    if(options?.id==="week-color-mode-paint"){
     const r=this.getBoundingClientRect();
     window.paintTargets.push({cls:this.className,offscreen:r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight});
    }
    return original.call(this,frames,options);
   };
  });
  const toggle=settings.locator("#setting-darkTheme"),was=await toggle.isChecked();await toggle.click();
  await page.waitForFunction(was=>document.querySelector("#app-container").classList.contains("dark-theme")!==was,was);
  await page.waitForFunction(()=>window.paintTargets.length>0);
  const result=await page.evaluate(()=>({total:window.paintTargets.length,offscreen:window.paintTargets.filter(x=>x.offscreen).length,task:window.paintTargets.filter(x=>String(x.cls).includes("phone-task")).length}));
  console.log("MODE PAINT TARGETS",engine,JSON.stringify(result));assert.equal(result.offscreen,0,"off-screen tasks must not all animate during mode changes");assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}
module.exports={reviewModePaintBudget};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewModePaintBudget(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}

