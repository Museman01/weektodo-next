// Disposable same-path preview upgrade and rollback. Never use live data or clear browser state.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium, firefox } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
const prefix = "/next-preview-20270101-glass/";
const baseline = path.resolve(process.env.BASELINE_DIST || "");
const candidate = path.resolve(process.env.CANDIDATE_DIST || path.join(__dirname, "../dist"));
const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon" };
function shell(root) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  return html.match(/\bjs\/app\.[a-f0-9]+\.js\b/i)?.[0];
}
function revision(root) {
  return fs.readFileSync(path.join(root,"sw.js"),"utf8").match(/const revision = "([^"]+)"/)?.[1];
}
async function serve(root) {
  const server = http.createServer((req,res) => {
    let file;
    try {
      const raw = decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
      if(raw==="/sentinel"){res.writeHead(200,{"Content-Type":"text/html"});return res.end("<h1>Non-preview sentinel</h1>");}
      if(!raw.startsWith(prefix))throw Error("Outside preview");
      const pathname=raw.slice(prefix.length-1);
      file=path.resolve(root,"."+ (["/","/review"].includes(pathname) ? "/index.html" : pathname));
      if (!file.startsWith(root+path.sep) || !fs.statSync(file).isFile()) throw Error("Missing file");
    } catch { res.writeHead(404);return res.end("Not found"); }
    res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-store"});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return { url:"http://127.0.0.1:"+server.address().port+prefix+"review", swap(next){root=next;}, close(){return new Promise(resolve=>server.close(resolve));} };
}
(async()=>{
 const site=await serve(baseline),browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const results=[];
 try{
  for(const [label,root] of [["deployed",baseline],["candidate",candidate]]){
   site.swap(root);
   for(const width of [1024,1440]){
    const ctx=await browser.newContext({viewport:{width,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
    try{
     const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(site.url);
     await p.locator(".desktop-demo-label").waitFor();const ready=p.locator(".desktop-quick-add");
     const earlyReady=await ready.isVisible();
     await ready.waitFor({state:"visible"});await p.waitForFunction(()=>!document.querySelector(".modal.show,dialog[open]")&&!document.body.classList.contains("modal-open"));
     await p.evaluate(()=>{window.shortcutTrace=[];document.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key.toLowerCase()==="k")window.shortcutTrace.push({key:e.key,ctrl:e.ctrlKey,shift:e.shiftKey,isTrusted:e.isTrusted,ready:!!document.querySelector(".desktop-quick-add"),tag:document.activeElement?.tagName});},true);});
     await p.keyboard.press("Control+Shift+Enter");const quick=p.locator(".quick-add");await quick.waitFor({state:"visible",timeout:6000});
     await quick.locator("#quick-add-title").fill("Shortcut preserved draft");await p.keyboard.press("Escape");await quick.waitFor({state:"hidden"});
     await ready.focus();await p.keyboard.press("Control+Shift+Enter");await quick.waitFor({state:"visible",timeout:6000});assert.equal(await quick.locator("#quick-add-title").inputValue(),"");
     await p.keyboard.press("Escape");await quick.waitFor({state:"hidden"});
     await p.keyboard.press("Control+k");
     const search=p.locator(".global-search");await search.waitFor({state:"visible",timeout:6000});await p.keyboard.press("Escape");await search.waitFor({state:"hidden"});
     const trace=await p.evaluate(()=>window.shortcutTrace);assert.ok(trace.length>=3&&trace.every(e=>e.isTrusted&&e.ready));assert.deepEqual(errors,[]);
     assert.equal(await p.evaluate(()=>localStorage.getItem("config")),null);
     assert.ok(!(await p.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name))).includes("weekToDo"));
     results.push({label,width,earlyReady,trace});
    }finally{await ctx.close();}
   }
  }
  console.log("PREVIEW SHORTCUT READY PASS",engine,JSON.stringify(results));
 }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
