const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  await ctx.grantPermissions(["clipboard-read","clipboard-write"]);
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button"),quick=page.locator(".quick-add");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
  await mobile.locator(".phone-new-list").click();
  const name="CopyList"+"1234567890".repeat(10);
  await mobile.locator("#phone-draft").fill(name);await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  const copy=mobile.locator(".phone-copy-list");
  assert.equal(await copy.count(),0);
  for(const task of ["Alpha copy","Beta copy"]){
   await mobile.locator(".phone-add").click();await quick.locator("#quick-add-title").fill(task);await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
   await mobile.locator(".phone-task-detail").getByText(task,{exact:true}).waitFor();
  }
  await copy.waitFor();
  // Long user names must not be squeezed into a tiny text column by the
  // sort/copy/rename controls. Real narrow/portrait/landscape touch targets.
  for(const [width,height] of [[280,660],[320,800],[390,800],[667,375]]){
   await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,0));
   const toggle=mobile.locator(".phone-dock-toggle");
   if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
   const geometry=await mobile.evaluate(el=>{
    const box=s=>el.querySelector(s).getBoundingClientRect();
    const head=box(".phone-section-title"),name=box(".phone-section-name"),title=box(".phone-section-heading h2"),tools=box(".phone-section-tools");
    const dock=box(".phone-bottom"),nav=box(".phone-navigation"),add=box(".phone-add");
    const bounds=[...el.querySelectorAll(".phone-section-title button,.phone-dock-destinations button,.phone-dock-toggle,.phone-add")].map(b=>{
     const r=b.getBoundingClientRect();return {w:r.width,h:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom};
    });
    const independent=bounds.every((a,i)=>bounds.slice(i+1).every(b=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1));
    const range=document.createRange();range.selectNodeContents(el.querySelector(".phone-section-heading h2"));
    return {titleWidth:title.width,headWidth:head.width,wrapped:tools.top>=name.bottom-1,titleFits:[...range.getClientRects()].every(r=>r.left>=title.left-1&&r.right<=title.right+1),
     headerScroll:el.querySelector(".phone-section-title").scrollWidth-el.querySelector(".phone-section-title").clientWidth,
     tools:el.querySelectorAll(".phone-section-tools button").length,independent,targets:bounds.every(r=>r.w>=43.8&&r.h>=44&&r.left>=-1&&r.right<=innerWidth+1),
     dockFits:dock.left>=-1&&dock.right<=innerWidth+1&&nav.right<=add.left+1};
   });
   console.log("Long list header and dock",width,JSON.stringify(geometry));
   assert.ok(geometry.wrapped&&geometry.titleWidth>=geometry.headWidth-51&&geometry.titleFits&&geometry.headerScroll<=1&&geometry.tools===3&&geometry.independent&&geometry.targets&&geometry.dockFits,JSON.stringify(geometry));
   // Check each action remains usable; cancel sorting without changing tasks.
   const sort=mobile.locator(".phone-sort-toggle");
   await sort.tap();await mobile.locator(".phone-sort-task-name").first().waitFor();
   await sort.tap();await mobile.locator(".phone-task-detail").first().waitFor();
   const rename=mobile.getByRole("button",{name:"Rename list",exact:true});
   await rename.tap();await mobile.locator(".phone-composer").waitFor();
   assert.equal(await mobile.locator("#phone-draft").inputValue(),name);
   await mobile.locator(".phone-composer").getByRole("button",{name:"Close",exact:true}).click();
   await mobile.locator(".phone-composer").waitFor({state:"hidden"});
   assert.equal(await mobile.locator(".phone-task-detail").count(),2);
  }
  await page.setViewportSize({width:320,height:800});
  await copy.waitFor();const rect=await copy.boundingBox();assert.ok(rect.width>=44&&rect.height>=44&&rect.x+rect.width<=321,JSON.stringify(rect));
  assert.ok(await mobile.locator(".phone-section-title").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await copy.click();await mobile.getByText("Tasks copied.",{exact:true}).waitFor();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.deepEqual(copied.split("\n").sort(),["- Alpha copy","- Beta copy"]);
  // A permission result can arrive after the user has left a list or
  // returned to it. The stale manual dialog must not steal the new view.
  const deferClipboard=()=>page.evaluate(()=>{
    window.copyDenials=[];
    Object.defineProperty(navigator.clipboard,"writeText",{configurable:true,value:()=>new Promise((resolve,reject)=>{
      window.copyDenials.push(()=>reject(new DOMException("Denied","NotAllowedError")));
    })});
  });
  const rejectCopy=async(index=0)=>{
    await page.waitForFunction(i=>window.copyDenials.length>i,index);
    await page.evaluate(i=>window.copyDenials[i](),index);
    await page.waitForTimeout(80);
  };
  const modal=mobile.locator(".list-clipboard-dialog");
  for(const returnToList of [false,true]){
    await deferClipboard();await copy.click();
    await page.waitForFunction(()=>window.copyDenials.length===1);
    await tabs.nth(0).click();
    if(returnToList){await tabs.nth(2).click();await copy.waitFor();}
    await rejectCopy();
    assert.ok(await modal.isHidden(),"abandoned list copy must not open a stale fallback");
    if(!returnToList){await tabs.nth(2).click();await copy.waitFor();}
  }
  // A second request supersedes even another request from the same list.
  await deferClipboard();await copy.click();await copy.click();
  await rejectCopy(0);assert.ok(await modal.isHidden(),"superseded copy must not open its dialog");
  await rejectCopy(1);await modal.waitFor({state:"visible"});
  await modal.getByRole("button",{name:"Close",exact:true}).click();await modal.waitFor({state:"hidden"});
  // Explicit access denial must open a local read-only manual-copy fallback.
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{configurable:true,value:()=>Promise.reject(new DOMException("Denied","NotAllowedError"))}));
  await copy.click();
  await modal.waitFor({state:"visible"});
  const area=modal.locator("textarea");
  assert.equal(await area.inputValue(),copied);
  assert.ok(await area.evaluate(el=>el.readOnly&&el.selectionStart===0&&el.selectionEnd===el.value.length));
  const box=await modal.boundingBox();assert.ok(box.x>=-1&&box.x+box.width<=321,JSON.stringify(box));
  await page.keyboard.press("Escape");await modal.waitFor({state:"hidden"});
  await page.waitForFunction(el=>document.activeElement===el,await copy.elementHandle());
  assert.equal(await mobile.locator(".phone-task-detail").count(),2);
  await page.emulateMedia({reducedMotion:"no-preference"});await copy.click();await modal.waitFor({state:"visible"});
  await page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await modal.elementHandle());
  const exit=await modal.evaluate(async el=>{const value=el.querySelector("textarea").value,frames=[];el.querySelector(".list-clipboard-heading button").click();
    for(let i=0;i<25;i++){await new Promise(requestAnimationFrame);const style=getComputedStyle(el);frames.push({display:style.display,opacity:Number(style.opacity),value:el.querySelector("textarea").value});}return {value,frames};});
  const fading=exit.frames.filter(f=>f.display!=="none"&&f.opacity>.04);
  assert.ok(fading.some(f=>f.opacity<.98));assert.ok(fading.every(f=>f.value===exit.value),"manual-copy content must remain during exit");
  await modal.waitFor({state:"hidden"});await page.emulateMedia({reducedMotion:"reduce"});
  // Desktop must offer the same fallback in the corresponding list menu.
  await page.setViewportSize({width:1440,height:900});
  const header=page.locator(".desktop-planner .weekly-to-do-header").filter({hasText:name});
  const desktopList=page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".weekly-to-do-header").filter({hasText:name})});
  await desktopList.getByText("Alpha copy",{exact:true}).waitFor();
  await desktopList.getByText("Beta copy",{exact:true}).waitFor();
  await header.locator(".list-menu-button").click();
  await header.locator(".dropdown-menu.show").waitFor();
  const copyMenu=header.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Copy Tasks"});
  await copyMenu.click();
  const desktopDialog=header.locator(".list-clipboard-dialog");await desktopDialog.waitFor({state:"visible"});
  assert.equal(await desktopDialog.locator("textarea").inputValue(),copied);
  const closeClipboard=desktopDialog.getByRole("button",{name:"Close",exact:true});
  await closeClipboard.focus();
  await page.keyboard.press("Control+k");
  assert.ok(await page.locator(".global-search").isHidden(),"clipboard must remain the only native dialog");
  await page.keyboard.press("Control+Shift+Enter");
  assert.ok(await page.locator(".quick-add").isHidden());
  assert.equal(await desktopDialog.locator("textarea").inputValue(),copied);
  await closeClipboard.click();
  await desktopDialog.waitFor({state:"hidden"});
  // A late permission rejection must not cover a different native dialog.
  for(const [shortcut,surface,field,close] of [
    ["Control+k",page.locator(".global-search"),"input",".search-close"],
    ["Control+Shift+Enter",quick,"#quick-add-title",".quick-add-close"],
  ]){
    await deferClipboard();
    await header.locator(".list-menu-button").click();await copyMenu.click();
    await page.waitForFunction(()=>window.copyDenials.length===1);
    await page.keyboard.press(shortcut);await surface.waitFor({state:"visible"});
    const input=surface.locator(field);await input.fill("Keep this draft");
    await rejectCopy();
    assert.ok(await desktopDialog.isHidden(),"old copy must not cover the active dialog");
    assert.equal(await input.inputValue(),"Keep this draft");
    assert.ok(await input.evaluate(el=>document.activeElement===el));
    await surface.locator(close).click();await surface.waitFor({state:"hidden"});
  }
  assert.deepEqual(errors,[]);
  console.log("Mobile 320px list copy, empty state, touch size, real clipboard, denied access manual fallback, focus return, and desktop fallback passed.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
