const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
async function onboard(page){
 await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
 for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
 await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"no-preference"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));await onboard(page);
   const mobile=page.locator(".phone-planner"),nav=mobile.locator(".phone-navigation"),toggle=mobile.locator(".phone-dock-toggle"),pages=mobile.locator(".phone-dock-destinations");
   await mobile.locator(".phone-add").waitFor();
   async function sample(){
    return await nav.evaluate(el=>new Promise(resolve=>{
     const button=el.querySelector(".phone-dock-toggle"),group=el.querySelector(".phone-dock-destinations"),label=button.querySelector(".phone-dock-compact-content");
     const frames=[];let start=performance.now();
     function record(){const b=el.getBoundingClientRect(),a=el.parentElement.querySelector(".phone-add").getBoundingClientRect();frames.push({t:performance.now()-start,w:b.width,h:b.height,add:a.left,opacity:Number(getComputedStyle(group).opacity),label:Number(getComputedStyle(label).opacity),display:getComputedStyle(group).display});}
     record();button.click();
     const tick=()=>{record();if(performance.now()-start<360)requestAnimationFrame(tick);else resolve(frames);};requestAnimationFrame(tick);
    }));
   }
   function checkMorph(frames,collapse){
    const first=frames[0],last=frames.at(-1),lo=Math.min(first.w,last.w),hi=Math.max(first.w,last.w);
    const mid=frames.filter(x=>x.w>lo+2&&x.w<hi-2);
    assert.ok(hi-lo>50&&mid.length>=3,JSON.stringify({first,last,mid:mid.length}));
    assert.ok(frames.every(x=>Math.abs(x.h-first.h)<=1&&x.w>=lo-1&&x.w<=hi+1),"height or width jumped");
    for(let i=1;i<frames.length;i++)assert.ok(collapse?frames[i].w<=frames[i-1].w+1:frames[i].w>=frames[i-1].w-1,"non-monotonic morph");
    assert.ok(collapse?last.label>.98&&last.display==="none":last.opacity>.98&&last.label<.02,JSON.stringify(last));
    console.log("Dock",width,collapse?"collapse":"expand","from",first.w,"to",last.w,"intermediate frames",mid.length,"fixed height",first.h);
   }
   checkMorph(await sample(),true);assert.equal(await toggle.getAttribute("aria-expanded"),"false");
   assert.ok(await pages.evaluate(el=>el.inert));
   assert.equal(await pages.isVisible(),false);
   checkMorph(await sample(),false);assert.equal(await toggle.getAttribute("aria-expanded"),"true");
   assert.equal(await pages.evaluate(el=>el.inert),false);
   // Reverse in flight; finish with the correct labels, no duplicate controls.
   await nav.evaluate(el=>{const b=el.querySelector(".phone-dock-toggle");b.click();setTimeout(()=>b.click(),90);});
   await page.waitForFunction(()=>document.querySelector(".phone-dock-toggle")?.getAttribute("aria-expanded")==="true");
   await page.waitForTimeout(350);
   await pages.locator("button").nth(1).click();await mobile.locator(".phone-week-grid").waitFor();
   assert.deepEqual(errors,[]);await ctx.close();
  }
  const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage();await onboard(page);
  const nav=page.locator(".phone-navigation"),toggle=nav.locator(".phone-dock-toggle");
  await toggle.click();assert.equal(await nav.evaluate(el=>getComputedStyle(el).transitionDuration),"0s");
  assert.ok(Math.abs((await nav.boundingBox()).width-168)<1);await toggle.click();assert.ok((await nav.boundingBox()).width>250);
  await ctx.close();console.log("Reduced motion dock stays instantaneous.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
