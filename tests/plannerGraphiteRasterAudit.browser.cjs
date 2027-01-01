const assert=require("node:assert/strict");
async function reviewGraphiteRaster(browser,engine){
 const failures=[],errors=[];
 for(const width of [1440,390]){
  const mobile=width===390,ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",hasTouch:mobile,...(engine==="chromium"?{isMobile:mobile}:{})});
  try{
   const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
   await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=p.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=p.locator(mobile?".phone-planner":".desktop-planner"),settings=p.locator("#configModal"),root=p.locator("#app-container");
   const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const openSettings=async()=>{await (mobile?planner.locator(".phone-toolbar button",{has:p.locator(".bi-gear")}):planner.locator('.side-bar [data-bs-target="#configModal"]')).click();await settings.waitFor();await settings.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));};
   const closeSettings=async()=>{await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await p.waitForFunction(()=>!document.querySelector(".modal-backdrop"));};
   const seedTitle="石墨可读性 Graphite probe";
   await planner.locator(mobile?".phone-add":".desktop-quick-add").click();const q=p.locator(".quick-add");await q.locator("#quick-add-title").fill(seedTitle);await q.locator(".quick-add-submit").click();await q.waitFor({state:"hidden"});
   const retained=planner.getByText(seedTitle,{exact:true});await retained.waitFor();
   let count=0;
   for(const dark of [false,true]){
    await openSettings();
    // First sample the index labels, then select the actual Graphite palette.
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
    await settings.locator('.choice-card[data-week-background="graphite"]').click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="graphite");
    const toggle=settings.locator("#setting-darkTheme");if(await toggle.isChecked()!==dark)await toggle.click();await p.waitForFunction(d=>document.querySelector("#app-container").classList.contains("dark-theme")===d,dark);await settle();
    const measure=async(label,loc)=>{
      await loc.waitFor({state:"visible"});await loc.scrollIntoViewIfNeeded();await settle();
      const before=await loc.screenshot({type:"png",animations:"disabled"});
      const desc=await loc.evaluate(el=>{const s=getComputedStyle(el),old=el.getAttribute("style"),desc={color:s.color,font:s.fontSize,weight:s.fontWeight,text:el.innerText?.trim()||el.textContent?.trim(),old};el.setAttribute("data-raster-old-style",old??"");el.style.setProperty("color","transparent","important");el.style.setProperty("-webkit-text-fill-color","transparent","important");el.style.setProperty("text-shadow","none","important");return desc;});
      await settle();const blank=await loc.screenshot({type:"png",animations:"disabled"});
      await loc.evaluate((el,old)=>{if(old===null)el.removeAttribute("style");else el.setAttribute("style",old);el.removeAttribute("data-raster-old-style");},desc.old);await settle();
      const m=await p.evaluate(async({a,b})=>{
       async function pixels(s){const im=new Image();im.src="data:image/png;base64,"+s;await im.decode();const c=document.createElement("canvas");c.width=im.width;c.height=im.height;const x=c.getContext("2d");x.drawImage(im,0,0);return {data:x.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height};}
       const [x,y]=await Promise.all([pixels(a),pixels(b)]);const channel=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};const lum=(v,i)=>.2126*channel(v[i])+.7152*channel(v[i+1])+.0722*channel(v[i+2]);
       const values=[];if(x.w!==y.w||x.h!==y.h)return {changed:0,p95:0,max:0,dimensions:[x.w,x.h,y.w,y.h]};for(let i=0;i<x.data.length;i+=4){const d=Math.max(...[0,1,2].map(j=>Math.abs(x.data[i+j]-y.data[i+j])));if(d<5)continue;const l=lum(x.data,i),r=lum(y.data,i);values.push((Math.max(l,r)+.05)/(Math.min(l,r)+.05));}values.sort((a,b)=>a-b);return {changed:values.length,p95:values[Math.floor((values.length-1)*.95)]||0,p99:values[Math.floor((values.length-1)*.99)]||0,max:values.at(-1)||0,dimensions:[x.w,x.h]};
      },{a:before.toString("base64"),b:blank.toString("base64")});
      const pass=m.changed>15&&m.p99>=4.4;count++;console.log("GRAPHITE RASTER",engine,width,dark,label,JSON.stringify({pass,...desc,...m}));if(!pass)failures.push({width,dark,label,desc,m});
    };
    await measure("settings heading",settings.locator(mobile?"#settings-modal-title":"#settings-heading-display"));
    await measure("settings description",settings.locator("#config-display .settings-category-heading p"));
    if(mobile){await settings.locator(".settings-back").click();}
    await measure("settings nav label",settings.locator("#config-data-tab strong"));await measure("settings nav secondary",settings.locator("#config-data-tab small"));
    await closeSettings();
    if(mobile){
      await measure("phone heading",planner.locator(".phone-title h1"));await measure("phone date",planner.locator(".phone-kicker"));await measure("phone task",retained);
    }else{
      const day=planner.locator(".day-header[aria-current=date]");
      await measure("selected day",day.locator(".day-name"));await measure("selected date",day.locator(".day-date"));await measure("today badge",day.locator(".today-label"));await measure("day progress",day.locator(".day-progress span[aria-hidden=true]"));await measure("task title",retained);
    }
    await planner.locator(mobile?".phone-add":".desktop-quick-add").click();await q.waitFor();
    await q.locator("#quick-add-title").fill("Readability test");
    await measure("quick add heading",q.locator("#quick-add-heading"));await measure("quick add hint",q.locator(".quick-add-hint"));await measure("quick add submit",q.locator(".quick-add-submit"));
    await q.locator(".quick-add-close").click();await q.waitFor({state:"hidden"});
    assert.equal(await retained.count(),1);
   }
   console.log("GRAPHITE RASTER CASES",engine,width,count);
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"actual graphite glyph contrast");console.log("GRAPHITE RASTER PASS",engine);
}
if(require.main===module){const{chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewGraphiteRaster(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})}
