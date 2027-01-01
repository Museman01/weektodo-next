const assert=require("node:assert/strict");
async function reviewCloseIconOptical(browser,engine,forcedColors="none"){
 const ctx=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1.5,locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",forcedColors});
 try{
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const planner=page.locator(".desktop-planner"),settings=page.locator("#configModal");
  async function center(button,label){
   await button.waitFor({state:"visible"});
   // Wait for reactive zoom/layout and actual paint to finish before sampling.
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
   const scene=await button.evaluate(el=>{const r=el.getBoundingClientRect(),i=el.querySelector("i"),p=getComputedStyle(i,"::before");return {box:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},viewport:[innerWidth,innerHeight],zoom:el.currentCSSZoom,color:getComputedStyle(i).color,pseudo:{background:p.backgroundColor,mask:p.maskImage,visibility:p.visibility,opacity:p.opacity},modal:{className:el.closest(".modal").className,opacity:getComputedStyle(el.closest(".modal")).opacity},surface:el.closest(".modal-content")?.getBoundingClientRect().toJSON()}});
   console.log("OPTICAL SCENE",engine,label,JSON.stringify(scene));
   const actual=await button.evaluate(el=>{const r=el.getBoundingClientRect(),i=el.querySelector("i"),g=i.getBoundingClientRect();const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
    return {dx:(g.left+g.right-r.left-r.right)/2,dy:(g.top+g.bottom-r.top-r.bottom)/2,hit:el.contains(document.elementFromPoint(x,y)),width:r.width,height:r.height}});
   console.log("CENTER",engine,label,JSON.stringify(actual));
   assert.ok(Math.abs(actual.dx)<=1.75&&Math.abs(actual.dy)<=1.75&&actual.hit,label+" "+JSON.stringify(actual));
   const viewportFull=await page.screenshot({type:"png"});
   const full=await button.screenshot({type:"png"});
   const icon=button.locator("i");await icon.evaluate(el=>{el.style.visibility="hidden";});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const viewportBlank=await page.screenshot({type:"png"});
   const blank=await button.screenshot({type:"png"});await icon.evaluate(el=>{el.style.visibility="";});
   const ink=await page.evaluate(async({a,b,actual})=>{
     async function decode(base64){const image=new Image();image.src="data:image/png;base64,"+base64;await image.decode();const c=document.createElement("canvas");c.width=image.width;c.height=image.height;const ctx=c.getContext("2d");ctx.drawImage(image,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}
     const [p,q]=await Promise.all([decode(a),decode(b)]);let x0=p.w,y0=p.h,x1=-1,y1=-1,count=0;
     for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const i=(y*p.w+x)*4,d=Math.max(Math.abs(p.data[i]-q.data[i]),Math.abs(p.data[i+1]-q.data[i+1]),Math.abs(p.data[i+2]-q.data[i+2]));
       if(d>25){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;}}
     return {count,dx:((x0+x1-(p.w-1))/2)*actual.width/p.w,dy:((y0+y1-(p.h-1))/2)*actual.height/p.h};
   },{a:full.toString("base64"),b:blank.toString("base64"),actual});
   console.log("INK CENTER",engine,label,JSON.stringify(ink));
   const physical=await page.evaluate(async({a,b,scene})=>{
     async function decode(base64){const image=new Image();image.src="data:image/png;base64,"+base64;await image.decode();const c=document.createElement("canvas");c.width=image.width;c.height=image.height;const ctx=c.getContext("2d");ctx.drawImage(image,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}
     const [p,q]=await Promise.all([decode(a),decode(b)]);const sx=p.w/scene.viewport[0],sy=p.h/scene.viewport[1],r=scene.box;
     const left=Math.round(r.left*sx),right=Math.round(r.right*sx),top=Math.round(r.top*sy),bottom=Math.round(r.bottom*sy);
     let x0=right,y0=bottom,x1=-1,y1=-1,count=0;
     for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const i=(y*p.w+x)*4,d=Math.max(Math.abs(p.data[i]-q.data[i]),Math.abs(p.data[i+1]-q.data[i+1]),Math.abs(p.data[i+2]-q.data[i+2]));if(d>25){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;}}
     return {count,dx:count?((x0+x1+1)/2-(r.left+r.right)*sx/2)/sx:0,dy:count?((y0+y1+1)/2-(r.top+r.bottom)*sy/2)/sy:0,viewport:[p.w,p.h],crop:[left,top,right,bottom]};
   },{a:viewportFull.toString("base64"),b:viewportBlank.toString("base64"),scene});
   console.log("PHYSICAL INK CENTER",engine,label,JSON.stringify(physical));
   if(!physical.count){
    const debug=await page.evaluate(async({a,b,scene})=>{
      async function decode(base64){const image=new Image();image.src="data:image/png;base64,"+base64;await image.decode();const c=document.createElement("canvas");c.width=image.width;c.height=image.height;const ctx=c.getContext("2d");ctx.drawImage(image,0,0);return {c,w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}
      const [p,q]=await Promise.all([decode(a),decode(b)]);let x0=p.w,y0=p.h,x1=-1,y1=-1,count=0;for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const i=(y*p.w+x)*4,d=Math.max(Math.abs(p.data[i]-q.data[i]),Math.abs(p.data[i+1]-q.data[i+1]),Math.abs(p.data[i+2]-q.data[i+2]));if(d>25){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;}}
      const c=document.createElement("canvas");c.width=960;c.height=540;const ctx=c.getContext("2d");ctx.drawImage(p.c,0,0,960,540);
      const r=scene.box,sx=p.w/scene.viewport[0],sy=p.h/scene.viewport[1],crop=document.createElement("canvas");crop.width=Math.round((r.right-r.left)*sx);crop.height=Math.round((r.bottom-r.top)*sy);crop.getContext("2d").drawImage(p.c,Math.round(r.left*sx),Math.round(r.top*sy),crop.width,crop.height,0,0,crop.width,crop.height);
      return {wholeDiff:{count,x0,y0,x1,y1},thumbnail:c.toDataURL("image/jpeg",.6),crop:crop.toDataURL("image/png"),windowScroll:[scrollX,scrollY],modalScroll:document.querySelector("#configModal").scrollTop};
    },{a:viewportFull.toString("base64"),b:viewportBlank.toString("base64"),scene});
    console.log("OPTICAL WHOLE DIFF",engine,label,JSON.stringify({wholeDiff:debug.wholeDiff,windowScroll:debug.windowScroll,modalScroll:debug.modalScroll}));console.log("OPTICAL THUMB",debug.thumbnail);console.log("OPTICAL CROP",debug.crop);
   }
   // Diagnostic: the actual full-viewport paint must still meet the original
   // pixel count and optical offset limits, regardless of locator clipping.
   assert.ok(physical.count>5&&Math.abs(physical.dx)<=1.5&&Math.abs(physical.dy)<=1.5,label+" physical raster "+JSON.stringify(physical));
   assert.ok(ink.count>5&&Math.abs(ink.dx)<=1.5&&Math.abs(ink.dy)<=1.5,label+" element raster "+JSON.stringify(ink));
   assert.ok((!label.endsWith(" settings")||scene.modal.className.split(" ").includes("show"))&&Number(scene.modal.opacity)>.95,label+" modal paint "+JSON.stringify(scene.modal));
  }
  const day=planner.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
  await day.locator(".new-todo-input").fill("Zoom alignment task");await day.locator(".new-todo-input").press("Enter");await day.getByText("Zoom alignment task",{exact:true}).waitFor();
  const open=async()=>{await planner.locator('.side-bar [data-bs-target="#configModal"]').click();await settings.waitFor({state:"visible"});await settings.locator("#config-display-tab").click();};
  for(const theme of forcedColors==="active"?["walnut"]:["walnut","glassAmber"]){
   for(const zoom of forcedColors==="active"?[100]:[100,160,200]){
    await open();
    const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
    const card=settings.locator('.choice-card[data-week-background="'+theme+'"]');await card.click();
    await page.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,theme);
    const mode=settings.locator("#setting-darkTheme");if(!await mode.isChecked())await mode.click();
    const scale=settings.locator("#setting-zoom");await scale.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
    await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
    await center(settings.locator(".settings-close"),theme+" "+zoom+" settings");
    await settings.locator("#config-general-tab").click();await settings.getByRole("button",{name:"About",exact:true}).click();
    const about=page.locator("#aboutModal");await center(about.locator(".about-close"),theme+" "+zoom+" about");await about.locator(".about-close").click();await about.waitFor({state:"hidden"});
    await day.getByRole("button",{name:"Details for Zoom alignment task",exact:true}).click();
    const detail=page.locator("#toDoModal");await center(detail.locator(".task-details-close"),theme+" "+zoom+" details");await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    await planner.locator('.side-bar [data-bs-target="#RecurrentEventsModal"]').click();
    const manager=page.locator("#RecurrentEventsModal");await center(manager.locator(".recurring-close"),theme+" "+zoom+" manager");await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
   }
  }
  assert.deepEqual(errors,[]);console.log("CLOSE ALIGNMENT ZOOM PASS",engine,forcedColors);
 }finally{await ctx.close()}
}
module.exports={reviewCloseIconOptical};
if(require.main===module){
 const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
 (async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{await reviewCloseIconOptical(browser,engine,process.env.FORCED_COLORS||"none")}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
}


