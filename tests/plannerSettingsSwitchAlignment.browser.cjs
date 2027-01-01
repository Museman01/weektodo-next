const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const engine=process.env.BROWSER_ENGINE||"chromium";
const prefix="/next-preview-20270101-glass/";
const types={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".woff":"font/woff",".woff2":"font/woff2",".webmanifest":"application/manifest+json"};
async function serve(root){root=path.resolve(root);const s=http.createServer((req,res)=>{let file;
 try{const p=decodeURIComponent(new URL(req.url,"http://localhost").pathname);if(!p.startsWith(prefix))throw Error();file=path.resolve(root,"."+([prefix,prefix+"review"].includes(p)?"/index.html":p.slice(prefix.length-1)));if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile())throw Error();}
 catch{res.writeHead(404);return res.end();}
 res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-store"});fs.createReadStream(file).pipe(res);});
 await new Promise(r=>s.listen(0,"127.0.0.1",r));return{url:"http://127.0.0.1:"+s.address().port+prefix+"review",close:()=>new Promise(r=>s.close(r))};}
async function raster(page,container,icon){
 await container.scrollIntoViewIfNeeded();
 const actual=await container.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}});
 const box=await icon.evaluate(el=>{const r=el.getBoundingClientRect();const s=getComputedStyle(el,"::before");return {x:r.x,y:r.y,width:r.width,height:r.height,pseudo:s.content,mask:s.maskImage}});
 const full=await container.screenshot({type:"png"});
 await icon.evaluate(el=>el.style.visibility="hidden");
 const blank=await container.screenshot({type:"png"});
 await icon.evaluate(el=>el.style.visibility="");
 const ink=await page.evaluate(async({a,b,actual})=>{async function decode(base64){const image=new Image();image.src="data:image/png;base64,"+base64;await image.decode();const c=document.createElement("canvas");c.width=image.width;c.height=image.height;const ctx=c.getContext("2d");ctx.drawImage(image,0,0);return{w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}
 const [p,q]=await Promise.all([decode(a),decode(b)]);let x0=p.w,y0=p.h,x1=-1,y1=-1,count=0;
 for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const i=(y*p.w+x)*4,d=Math.max(Math.abs(p.data[i]-q.data[i]),Math.abs(p.data[i+1]-q.data[i+1]),Math.abs(p.data[i+2]-q.data[i+2]));
 if(d>25){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;}}
 // A screenshot clips to device-pixel boundaries; locate the actually
 // painted circle in the blank image (not the potentially half-pixel crop).
 const center=Math.floor(q.h/2)*q.w+Math.floor(q.w/2),ci=center*4;
 let cx0=q.w,cy0=q.h,cx1=-1,cy1=-1,fillCount=0;
 // Follow the connected thumb interior; in high-contrast mode the
 // separate highlight-colored track border can share the thumb hue.
 const queue=[center],seen=new Uint8Array(q.w*q.h);seen[center]=1;
 for(let k=0;k<queue.length;k++){const index=queue[k],x=index%q.w,y=Math.floor(index/q.w),j=index*4;
 const d=Math.max(Math.abs(q.data[j]-q.data[ci]),Math.abs(q.data[j+1]-q.data[ci+1]),Math.abs(q.data[j+2]-q.data[ci+2]));
 if(d>16)continue;
 cx0=Math.min(cx0,x);cx1=Math.max(cx1,x);cy0=Math.min(cy0,y);cy1=Math.max(cy1,y);fillCount++;
 for(const n of [x>0?index-1:-1,x+1<q.w?index+1:-1,y>0?index-q.w:-1,y+1<q.h?index+q.w:-1])
 if(n>=0&&!seen[n]){seen[n]=1;queue.push(n);}}
 const circle=fillCount>q.w*q.h*.45&&fillCount<q.w*q.h*.92;
 const centerX=circle?(cx0+cx1)/2:(p.w-1)/2,centerY=circle?(cy0+cy1)/2:(p.h-1)/2;
 return{count,dx:((x0+x1)/2-centerX)*actual.width/p.w,dy:((y0+y1)/2-centerY)*actual.height/p.h,
 cropDx:((x0+x1-(p.w-1))/2)*actual.width/p.w,cropDy:((y0+y1-(p.h-1))/2)*actual.height/p.h,circle,fillCount,w:p.w,h:p.h};
 },{a:full.toString("base64"),b:blank.toString("base64"),actual});return {actual,box,ink,full};}
async function reviewSettingsSwitchAlignment(browser,engine,{url,mode="candidate",isolatedPreview=true,forcedColors="none",saveDir=process.env.SWITCH_RASTER_DIR}={}){
 const cases=[],related=[],classic=[];
 for(const width of forcedColors==="active"?[1440]:[1440,390]){
  const mobile=width<700;
  const ctx=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:2,locale:"en-US",hasTouch:mobile,...(engine==="chromium"?{isMobile:mobile}:{}),serviceWorkers:"block",reducedMotion:"reduce",forcedColors});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  try{
   await page.goto(url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const planner=page.locator(mobile?".phone-planner":".desktop-planner"),s=page.locator("#configModal");
   const w=page.locator("#welcomeModal");
   if(isolatedPreview)await planner.locator(mobile?".phone-add":".desktop-quick-add").waitFor();
   else await w.getByRole("button",{name:/Next/}).waitFor();
   if(await w.isVisible()){
    for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
   }
   if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
   else await planner.locator('.side-bar [data-bs-target="#configModal"]').click();
   async function tab(name){if(await s.locator(".settings-back").isVisible())await s.locator(".settings-back").click();await s.locator("#config-"+name+"-tab").click();}
   await tab("display");
   const theme=async(name)=>{
    const groups=s.locator(".background-picker .theme-categories"),category=groups.getByRole("button",{name:name==="classic"?"Classic":"Modern",exact:true});
    if(await category.getAttribute("aria-pressed")==="false")await category.click();
    const card=s.locator('.choice-card[data-week-background="'+name+'"]');await card.click();await page.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,name);
   };
   const zoom=async(value)=>{if(mobile)return;const slider=s.locator("#setting-zoom");await slider.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},value);await page.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,value);};
   async function take(thumb,id,theme,z){
    const track=thumb.locator("xpath=.."),icon=thumb.locator("i");const r=await raster(page,thumb,icon);
    const a=r.actual,i=r.ink,normalized={dx:i.dx/(a.width/20),dy:i.dy/(a.height/20)};
    const record={mode,engine,width,forcedColors,theme,zoom:z,id,...normalized,cropDx:i.cropDx/(a.width/20),cropDy:i.cropDy/(a.height/20),paintedCircle:i.circle,ink:i.count,mask:!!r.box.mask&&r.box.mask!=="none"};
    cases.push(record);console.log("SWITCH INK",JSON.stringify(record));
    if(saveDir){fs.mkdirSync(saveDir,{recursive:true});fs.writeFileSync(path.join(saveDir,[mode,engine,width,forcedColors,theme,z,id].join("-")+".png"),r.full);}
    if(mode==="candidate")assert.ok(i.count>4&&Math.abs(normalized.dx)<=.85&&Math.abs(normalized.dy)<=.85&&Math.abs(record.cropDx)<=1.25&&Math.abs(record.cropDy)<=1.25&&(forcedColors!=="active"||i.circle),JSON.stringify(record));
    const trackCenter=await track.evaluate(el=>{const tr=el.getBoundingClientRect(),rr=el.querySelector(".settings-switch-thumb").getBoundingClientRect();return {dy:(rr.top+rr.bottom-tr.top-tr.bottom)/2,w:tr.width};});assert.ok(Math.abs(trackCenter.dy)<=1.5,JSON.stringify(trackCenter));
   }
   async function auditRelated(name,selector,iconSelector="i"){
    const ctrl=s.locator(selector);if(!await ctrl.isVisible())return;
    const r=await raster(page,ctrl,ctrl.locator(iconSelector));const record={mode,engine,width,forcedColors,name,dx:r.ink.cropDx,dy:r.ink.cropDy,ink:r.ink.count};related.push(record);console.log("RELATED INK",JSON.stringify(record));
    if(saveDir)fs.writeFileSync(path.join(saveDir,[mode,engine,width,forcedColors,name].join("-")+".png"),r.full);
   }
   for(const name of forcedColors==="active"?["walnut"]:["glassRose","graphite","walnut"]){
    await theme(name);
    const dark=s.locator("#setting-darkTheme");if(!await dark.isChecked())await dark.click();
    await page.waitForFunction(()=>document.querySelector("#app-container").classList.contains("dark-theme"));
    for(const z of mobile||forcedColors==="active"?[100]:[100,160,200]){
     await zoom(z);await take(dark.locator("xpath=following-sibling::*").locator(".settings-switch-thumb"),"darkTheme",name,z);
     const close=s.locator(".settings-close");if(z===100&&name==="glassRose"){
      await auditRelated("close",".settings-close");
      await auditRelated("back",".settings-back");
      if(!mobile)await auditRelated("displayNav","#config-display-tab .settings-nav-icon");
     }
    }
    await zoom(100);
   }
   // Same shared thumb across categories (actual checked switches only).
   for(const category of forcedColors==="active"?[]:["general","display","behavior","notifications","data"]){
    const nav=s.locator("#config-"+category+"-tab");if(await nav.count()===0)continue;
    await tab(category);
    const inputs=s.locator(".settings-switch .form-check-input:checked:visible");
    for(let j=0;j<await inputs.count();j++){const inp=inputs.nth(j),id=await inp.getAttribute("id");if(!id||id==="setting-darkTheme")continue;
     await take(inp.locator("xpath=following-sibling::*").locator(".settings-switch-thumb"),id,"walnut",100);
    }
   }
   await tab("display");await theme("classic");await zoom(100);
   const checked=s.locator("#setting-darkTheme");if(!await checked.isChecked())await checked.click();
   const th=checked.locator("xpath=following-sibling::*").locator(".settings-switch-thumb");
   const c=await th.evaluate(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height,glyph:getComputedStyle(el.querySelector("i")).display,background:getComputedStyle(el).backgroundColor,scale:getComputedStyle(el).scale}));
   classic.push({mode,engine,width,forcedColors,...c});console.log("CLASSIC SWITCH",JSON.stringify(classic.at(-1)));assert.equal(c.glyph,"none");
   if(isolatedPreview)assert.equal(await page.evaluate(()=>localStorage.getItem("config")),null);
   assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
 }
 return {cases,related,classic};
}
module.exports={reviewSettingsSwitchAlignment};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));try{
 if(!process.env.BASELINE_DIST&&!process.env.CANDIDATE_DIST){
 const url=process.env.PREVIEW_URL;await reviewSettingsSwitchAlignment(browser,engine,{url,isolatedPreview:false});await reviewSettingsSwitchAlignment(browser,engine,{url,isolatedPreview:false,forcedColors:"active"});return;
 }
 const results={};for(const [mode,root] of [["baseline",process.env.BASELINE_DIST],["candidate",process.env.CANDIDATE_DIST]]){
 if(!root)continue;const site=await serve(root);try{results[mode]=await reviewSettingsSwitchAlignment(browser,engine,{url:site.url,mode});const hc=await reviewSettingsSwitchAlignment(browser,engine,{url:site.url,mode,forcedColors:"active"});for(const key of ["cases","related","classic"])results[mode][key].push(...hc[key]);}finally{await site.close();}}
 if(results.baseline&&results.candidate){
 const b=results.baseline.cases,c=results.candidate.cases;assert.equal(b.length,c.length);
 const before=b.filter(x=>Math.abs(x.dx)>.85||Math.abs(x.dy)>.85);console.log("SWITCH BASELINE MISALIGNMENT",JSON.stringify(before));
 assert.ok(before.length>0,"must reproduce actual offset in deployed baseline");
 for(let i=0;i<results.baseline.classic.length;i++){const {mode:x,...old}=results.baseline.classic[i],{mode:y,...next}=results.candidate.classic[i];assert.deepEqual(next,old);}
 assert.equal(results.baseline.related.length,results.candidate.related.length);
 for(let i=0;i<results.baseline.related.length;i++){const a=results.baseline.related[i],b=results.candidate.related[i];assert.equal(b.name,a.name);assert.ok(b.ink>4&&Math.abs(b.dx-a.dx)<=.6&&Math.abs(b.dy-a.dy)<=.6,JSON.stringify({a,b}));}
 console.log("SETTINGS SWITCH RASTER PASS",engine,c.length,"baseline displaced",before.length,"classic unchanged, related icons unchanged, forced colors legible");
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});}
