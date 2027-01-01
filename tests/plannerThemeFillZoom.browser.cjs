const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await(engine==="firefox"?firefox.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
 try{
 const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
 const welcome=p.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
 const settings=p.locator("#configModal"),gear=p.locator(".desktop-planner .side-bar [data-bs-target='#configModal']");await gear.click();await settings.locator("#config-display-tab").click();
 const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
 const card=name=>settings.locator('.choice-card[data-week-background="'+name+'"]');
 const settle=()=>p.waitForFunction(()=>!document.getAnimations().some(a=>["week-theme-live-fill","week-color-mode-paint"].includes(a.id))&&!document.querySelector("[data-week-live-fill]"));
 await card("graphite").click();await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="graphite");await settle();
 const dark=settings.locator("#setting-darkTheme");if(!await dark.isChecked())await dark.click();await p.waitForFunction(()=>document.querySelector("#app-container").classList.contains("dark-theme"));await settle();
 await p.evaluate(()=>{
   window.__zoomFill=[];window.__zoomClick=null;const original=Element.prototype.animate;
   document.addEventListener("click",e=>{if(e.isTrusted&&e.target.closest(".choice-card"))window.__zoomClick={x:e.clientX,y:e.clientY};},true);
   Element.prototype.animate=function(frames,opts){const a=original.call(this,frames,opts);if(opts?.id==="week-theme-live-fill"){const el=this,rect=el.getBoundingClientRect();const css=getComputedStyle(el),scale=el.offsetWidth/rect.width;const m=css.backgroundImage.match(/radial-gradient\(circle at (-?[\d.]+)px (-?[\d.]+)px/);if(m)window.__zoomFill.push({target:el.id||el.className,physical:{x:rect.left+Number(m[1])/scale,y:rect.top+Number(m[2])/scale,radius:parseFloat(frames[1]["--week-live-fill-radius"])/scale},zoom:scale,click:window.__zoomClick});}return a;};
 });
 for(const zoom of [160,200]){
  const slider=settings.locator("#setting-zoom");await slider.scrollIntoViewIfNeeded();await slider.evaluate((e,z)=>{e.value=String(z);e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
  await p.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
  const base=card("graphite");if((await p.locator("#app-container").getAttribute("data-week-background"))!=="graphite"){await base.click();await settle();}
  const target=card("glassRose");await target.scrollIntoViewIfNeeded();await p.waitForTimeout(180);await p.evaluate(()=>window.__zoomFill=[]);
  const before=await target.boundingBox();await target.click({position:{x:Math.min(12,before.width/2),y:Math.min(12,before.height/2)}});
  await p.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassRose"&&window.__zoomFill.some(t=>t.target==="app-container"));
  const trace=await p.evaluate(()=>window.__zoomFill);assert.ok(trace.some(t=>String(t.target).includes("week-settings-surface")));assert.ok(trace.every(t=>t.click&&Math.abs(t.physical.x-t.click.x)<3&&Math.abs(t.physical.y-t.click.y)<3),JSON.stringify(trace));
  const root=trace.find(t=>t.target==="app-container");assert.ok(trace.every(t=>Math.abs(t.physical.radius-root.physical.radius)<2));await settle();const after=await target.boundingBox();
  assert.ok(Math.abs(before.x-after.x)<=2&&Math.abs(before.y-after.y)<=2,JSON.stringify({before,after}));
  assert.ok(await settings.locator(".settings-close").evaluate(e=>{let r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
  console.log("ZOOM LIVE FILL PASS",engine,zoom,JSON.stringify({surfaces:trace.length,root,sheet:trace.find(t=>String(t.target).includes("week-settings-surface"))}));
 }
 await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await p.waitForFunction(()=>!document.querySelector(".modal-backdrop"));assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
