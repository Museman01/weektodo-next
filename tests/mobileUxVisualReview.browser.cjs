const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let fails=0;
for(const style of ["classic","lagoon","glassClear"])for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion}),p=await ctx.newPage();p.setDefaultTimeout(8500);let stage="setup";const errors=[];p.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)fails++;console.log("UX_NATIVE_DIALOG_CLOSE",JSON.stringify({style,reducedMotion,name,actual,wanted,pass}));};
 try{await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();if(style!=="classic")await w.locator('.welcome-style-card[data-style="'+style+'"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
 const desktop=p.locator(".desktop-planner"),phone=p.locator(".phone-planner"),quick=p.locator(".quick-add"),search=p.locator(".global-search"),composer=p.locator(".phone-composer");
 async function closeTrace(dialog,selector,label){
  await dialog.waitFor({state:"visible"});await p.waitForTimeout(350);
  const trace=await dialog.evaluate(async(el,selector)=>{const sample=()=>{const cs=getComputedStyle(el),r=el.getBoundingClientRect();return {connected:el.isConnected,open:el.open,display:cs.display,opacity:Number(cs.opacity),width:r.width,active:document.activeElement?.className||"",backdrop:getComputedStyle(el,"::backdrop").backgroundColor};};const first=sample();el.querySelector(selector).click();const frames=[];for(let n=0;n<25;n++){await new Promise(requestAnimationFrame);frames.push(sample());}return {first,frames};},selector);
  console.log("UX_NATIVE_DIALOG_TRACE",JSON.stringify({style,reducedMotion,label,...trace}));
  const f=trace.frames.filter(x=>x.connected&&x.display!=="none"&&x.width>0);
  check(label+" started fully open",trace.first.open&&trace.first.opacity===1,true);
  check(label+" settled closed",!trace.frames.at(-1).open&&(!trace.frames.at(-1).connected||trace.frames.at(-1).display==="none"||trace.frames.at(-1).opacity===0),true);
  check(label+" motion matches preference",reducedMotion==="reduce"?f.length<=2:f.some(x=>x.opacity>0.02&&x.opacity<.98),true);
  await dialog.waitFor({state:"hidden"});check(label+" no open native dialogs",await p.locator("dialog[open]").count(),0);
 }
 stage="desktop quick add";await desktop.locator(".desktop-quick-add").click();await closeTrace(quick,".quick-add-close","desktop quick add");
 stage="desktop search";await desktop.locator(".rail-search").click();await closeTrace(search,".search-close","desktop search");
 stage="phone composer";await p.setViewportSize({width:390,height:840});await phone.locator(".phone-add").waitFor();const tabs=phone.locator(".phone-dock-destinations button");await tabs.nth(2).click();await phone.locator(".phone-new-list").click();await closeTrace(composer,".phone-composer-heading button","phone composer");
 stage="converted composer";await phone.locator(".phone-new-list").click();await composer.waitFor();await composer.locator("#phone-draft").fill("Draft kept through close");await p.setViewportSize({width:1440,height:850});await composer.waitFor();await closeTrace(composer,".phone-composer-heading button","converted composer");
 check("converted cancelled draft not persisted",await p.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").some(x=>x.listName==="Draft kept through close")),false);check("no page errors",errors,[]);
 }catch(e){fails++;console.log("UX_NATIVE_DIALOG_CLOSE_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(fails)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});