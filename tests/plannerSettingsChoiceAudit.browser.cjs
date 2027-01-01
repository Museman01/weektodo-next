const assert=require("node:assert/strict");
async function reviewSettingsChoice(browser,engine){
 const c=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"}),errors=[],failures=[];
 try{
  const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
  const planner=p.locator(".desktop-planner"),rail=planner.locator(".side-bar"),gear=rail.locator('[data-bs-target="#configModal"]'),settings=p.locator("#configModal"),phone=p.locator(".phone-planner");
  const settle=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
  const stable=async loc=>{await loc.waitFor();await loc.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished.catch(()=>{}))));await p.waitForFunction(el=>Number(getComputedStyle(el).opacity)>.95&&!el.classList.contains("anchored-menu-enter-active"),await loc.elementHandle(),{timeout:3000});};
  const hit=async(loc,label)=>{await loc.scrollIntoViewIfNeeded();const m=await loc.evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.left,y:b.top,right:b.right,bottom:b.bottom,hit:el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)),viewport:[innerWidth,innerHeight]};});const fit=m.hit&&m.x>=-1&&m.y>=-1&&m.right<=m.viewport[0]+1&&m.bottom<=m.viewport[1]+1;console.log("SETTINGS CHOICE HIT",engine,label,JSON.stringify({fit,...m}));if(!fit)failures.push({label,m});return fit;};
  const click=async(loc,label)=>{if(await hit(loc,label))await loc.click({timeout:3000});else await loc.press("Enter");};
  const open=async mobile=>{if(mobile)await phone.locator(".phone-toolbar button",{has:p.locator(".bi-gear")}).click();else await gear.click();await stable(settings);};
  const nav=async(id,mobile,label)=>{if(mobile&&await settings.locator(".settings-back").isVisible())await click(settings.locator(".settings-back"),label+" back");await click(settings.locator("#config-"+id+"-tab"),label+" "+id);await stable(settings.locator("#config-"+id));};
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("config")));
  async function choice(id,value,label){
   const trigger=settings.locator("#"+id),popup=settings.locator("#"+id+"-options");await click(trigger,label+" trigger");await stable(popup);
   const end=popup.getByRole("option").last();await p.keyboard.press("End");
   const m=await popup.evaluate(el=>{const r=n=>{const b=n.getBoundingClientRect();return {x:b.left,y:b.top,right:b.right,bottom:b.bottom}};const box=r(el),clip=r(el.closest(".settings-content")),last=el.lastElementChild,b=r(last);return {box,clip,last:b,hit:last.contains(document.elementFromPoint((b.x+b.right)/2,(b.y+b.bottom)/2)),active:document.activeElement===last,viewport:[innerWidth,innerHeight]};});
   const {box,clip,v}= {...m,v:m.viewport},fit=m.hit&&m.active&&box.x>=-1&&box.right<=v[0]+1&&box.y>=Math.max(0,clip.y)-1&&box.bottom<=Math.min(v[1],clip.bottom)+1;console.log("SETTINGS CHOICE GEOMETRY",engine,label,JSON.stringify({fit,...m}));if(!fit)failures.push({label,m});
   await click(popup.locator('[data-value="'+value+'"]'),label+" select");await popup.waitFor({state:"hidden"});assert.equal(await trigger.getAttribute("data-selected-value"),value);assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
  }
  await open(false);await nav("display",false,"initial");
  const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();await settings.locator('.choice-card[data-week-background="glassClear"]').click();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();
  for(const [width,height,zoom,mobile,motion,lang] of [[1440,840,100,false,"reduce","en"],[800,720,200,false,"no-preference","zh_cn"],[720,720,200,false,"reduce","zh_cn"],[320,720,200,true,"no-preference","zh_cn"]]){
   const label=width+"x"+height+"/"+zoom+"%/"+motion+"/"+lang;
   await p.setViewportSize({width:1920,height:840});await p.emulateMedia({reducedMotion:motion});await open(false);await nav("display",false,label+" set");
   await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);await p.waitForFunction(v=>Math.abs(parseFloat(getComputedStyle(document.querySelector(".app-body")).zoom)-v/100)<.01,zoom);
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settle();await p.setViewportSize({width,height});await open(mobile);
   await nav("language",mobile,label);if(lang==="zh_cn"&&!await settings.locator('input[name="settings-language"][value="zh_cn"]').isChecked()){await settings.locator('input[name="settings-language"][value="zh_cn"]').check();await p.waitForFunction(()=>JSON.parse(localStorage.getItem("config")).language==="zh_cn");}
   await nav("display",mobile,label);const before=await read(),ui=before.uiFont==="plannerSans"?"system":"plannerSans",task=before.taskFont==="plannerSerif"?"interface":"plannerSerif";await choice("ui-font",ui,label+" interface font");await p.waitForFunction(v=>document.querySelector("#app-container").dataset.uiFont===v,ui);await choice("task-font",task,label+" task font");await p.waitForFunction(v=>document.querySelector("#app-container").dataset.taskFont===v,task);
   await nav("notifications",mobile,label);const sound=before.notificationSound==="metal"?"none":"metal";await choice("notificationSound",sound,label+" sound");
   await click(settings.locator(".settings-close"),label+" close");await settings.waitFor({state:"hidden"});await settle();
   const saved=await read();assert.equal(saved.uiFont,ui);assert.equal(saved.taskFont,task);assert.equal(saved.notificationSound,sound);
   await p.reload({waitUntil:"domcontentloaded"});await p.locator(mobile?".phone-planner":".desktop-planner").waitFor();await p.waitForFunction(v=>document.querySelector("#app-container").dataset.uiFont===v,ui);const after=await read();assert.equal(after.taskFont,task);assert.equal(after.notificationSound,sound);if(lang==="zh_cn")assert.equal(after.language,lang);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[],"settings selectors must remain reachable and retain actual preferences");console.log("SETTINGS CHOICE PASS",engine);
 }finally{await c.close();}
}
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const b=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewSettingsChoice(b,engine)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
