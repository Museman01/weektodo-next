const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const roots={before:"http://127.0.0.1:8765/",after:"http://127.0.0.1:8766/"};
const round=x=>Math.round(x||0);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
 for(const build of ["before","after","after","before","before","after"]){
  const root=roots[build],network="mobile";
  const ctx=await browser.newContext({viewport:{width:390,height:840},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"zh-CN",serviceWorkers:"block",reducedMotion:"no-preference"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  const cdp=await ctx.newCDPSession(page);await cdp.send("Network.enable");await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
  if(network==="mobile"){
   await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
   await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:100,downloadThroughput:187500,uploadThroughput:93750,connectionType:"cellular4g"});
  }
  await page.addInitScript(()=>{
   window.__auditLCP=0;
   try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.__auditLCP=e.startTime}).observe({type:"largest-contentful-paint",buffered:true})}catch{}
  });
  try {
   await page.goto(root,{waitUntil:"domcontentloaded",timeout:60000});
   await page.locator("#welcomeModal .welcome-step-content").filter({visible:true}).first().waitFor({timeout:60000});
   const ready=await page.evaluate(()=>performance.now());
   await page.waitForLoadState("load",{timeout:60000});
   await page.waitForTimeout(1000);
   const data=await page.evaluate(()=>{
    const nav=performance.getEntriesByType("navigation")[0],res=performance.getEntriesByType("resource");
    const round=x=>Math.round(x||0);
    return {domContent:round(nav.domContentLoadedEventEnd),load:round(nav.loadEventEnd),fcp:round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime),lcp:round(window.__auditLCP),requests:res.length,
     transferred:res.reduce((s,r)=>s+r.transferSize,0)+nav.transferSize,
     resources:res.map(r=>({path:new URL(r.name).pathname,kind:r.initiatorType,bytes:r.transferSize,encoded:r.encodedBodySize,decoded:r.decodedBodySize,start:round(r.startTime),end:round(r.responseEnd)})).sort((a,b)=>b.bytes-a.bytes).slice(0,15),
     fonts:[...document.fonts].filter(f=>f.status==="loaded").map(f=>f.family)};
   });
   assert.deepEqual(errors,[]);if(build==="after"){
    assert.ok(data.resources.some(r=>r.path.includes("weektodo-core-icons")),JSON.stringify(data.resources));
    assert.ok(!data.resources.some(r=>/bootstrap-icons\.[^/]+\.woff2?$/.test(r.path)),JSON.stringify(data.resources));
   }
   console.log("STARTUP_SAMPLE "+JSON.stringify({build,network,ready:round(ready),...data}));
  }finally{await ctx.close()}
 }
 // The actual stable service worker remains independently verified on a
 // fresh mobile context. This also reports the real cached shell footprint.
 for(const build of Object.keys(roots)){
 const root=roots[build];
 const ctx=await browser.newContext({viewport:{width:390,height:840},isMobile:true,hasTouch:true,locale:"en-US",serviceWorkers:"allow",reducedMotion:"reduce"});
 const page=await ctx.newPage();await page.goto(root);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:60000});
 const cached=await page.evaluate(async()=>{
  const names=await caches.keys(),name=names.find(n=>n.startsWith("weektodo-shell-")),cache=await caches.open(name);
  const keys=await cache.keys(),sizes=await Promise.all(keys.map(async req=>{const res=await cache.match(req);return {path:new URL(req.url).pathname,bytes:(await res.arrayBuffer()).byteLength}}));
  return {count:keys.length,bytes:sizes.reduce((s,x)=>s+x.bytes,0),largest:sizes.sort((a,b)=>b.bytes-a.bytes).slice(0,8),fonts:sizes.filter(x=>x.path.endsWith(".woff2")).map(x=>x.path)};
 });
 console.log("OFFLINE_SHELL "+JSON.stringify({build,...cached}));
 await ctx.setOffline(true);await page.reload();await page.locator("#welcomeModal .welcome-step-content").filter({visible:true}).first().waitFor();
 await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
