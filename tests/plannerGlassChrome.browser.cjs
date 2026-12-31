const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const [width,height] of [[320,840],[390,840],[667,375],[1440,840]]){
   const mobile=width<700;
   const ctx=await browser.newContext({viewport:{width,height},locale:"en-US",isMobile:mobile,hasTouch:mobile,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
   const planner=page.locator(mobile?".phone-planner":".desktop-planner"),rail=planner.locator(mobile?".phone-navigation":".side-bar");
   const settings=page.locator("#configModal"),surface=settings.locator(".week-settings-surface"),nav=settings.locator(".settings-navigation");
   async function open(){
    if(mobile)await planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).click();
    else await rail.locator('[data-bs-target="#configModal"]').click();
    await settings.locator("#config-display-tab").click();
    const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});
    if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
   }
   async function select(name){
    const card=settings.locator('.choice-card[data-week-background="'+name+'"]');
    await card.click();await page.waitForFunction(value=>document.querySelector("#app-container")?.dataset.weekBackground===value,name);
   }
   async function box(el){return el.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),paint=e.matches(".side-bar")&&e.closest("#app-container")?.dataset.backgroundFamily==="glass"?getComputedStyle(e,"::before"):s;return {width:r.width,left:r.left,right:r.right,radius:s.borderRadius,image:paint.backgroundImage,blur:paint.backdropFilter,shadow:s.boxShadow,margin:s.marginLeft,overflow:e.scrollWidth-e.clientWidth}})}
   // The default and the explicitly selected Classic family must really
   // use the original palette and controls rather than the modern skin.
   const root=page.locator("#app-container");
   assert.equal(await root.getAttribute("data-week-background"),"classic");
   const capture=page.locator(".quick-add"),add=planner.locator(mobile?".phone-add":".desktop-quick-add");
   await add.click();await capture.locator("#quick-add-title").fill("Theme identity task");
   await capture.locator(".quick-add-submit").click();await capture.waitFor({state:"hidden"});
   const task=planner.locator(mobile?".phone-task":".task-pill").filter({hasText:"Theme identity task"}).first();
   await task.waitFor({state:"visible"});
   async function verifyClassic(){
    const ui=await root.evaluate((el,mobile)=>{
      const style=s=>getComputedStyle(el.querySelector(s)),p=style(mobile?".phone-task":".desktop-planner .task-pill:not(.task-pill--entry)"),
        c=style(mobile?".phone-check input[data-completion-index]":".desktop-planner .inline-task-check"),
        rail=style(mobile?".phone-navigation":".desktop-planner > .side-bar");
      const r=getComputedStyle(el);
      return {accent:r.getPropertyValue("--week-primary").trim(),canvas:r.getPropertyValue("--week-canvas").trim(),
        radius:p.borderRadius,checkbox:c.borderRadius,appearance:c.appearance,railRadius:rail.borderRadius,blur:rail.backdropFilter,image:rail.backgroundImage,dark:el.classList.contains("dark-theme")};
    },mobile);
    assert.equal(ui.accent,ui.dark?"#527397":"#44617d");assert.equal(ui.canvas,ui.dark?"#13171d":"#fff");
    assert.equal(ui.blur,"none");assert.equal(ui.image,"none");assert.ok(parseFloat(ui.radius)<=5,JSON.stringify(ui));
    if(mobile){assert.ok(parseFloat(ui.checkbox)<10,JSON.stringify(ui));assert.equal(ui.appearance,"auto");}
    else assert.ok(await task.locator(".inline-task-check .bi-circle").isVisible());
    console.log("Classic palette and controls",JSON.stringify({width,height,ui}));
   }
   await verifyClassic();
   if(mobile){
    const detail=page.locator("#toDoModal");
    await task.locator(".phone-task-detail").click();await detail.waitFor({state:"visible"});
    const checkbox=detail.locator("#todo-header");
    assert.ok(parseFloat(await checkbox.evaluate(el=>getComputedStyle(el).borderRadius))<10);
    const title=await detail.locator(".task-title-display").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
    assert.equal(title,18);
    await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
   }
   await open();
   const classic=await box(surface),classicRail=await box(rail);
   assert.ok(parseFloat(classic.radius)<20&&classic.blur==="none");
   const switchTrack=settings.locator("#setting-darkTheme + .settings-switch-track");
   const track=await switchTrack.evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}));
   assert.equal(track.width,38);assert.equal(track.height,20);
   await select("lagoon");
   const material=await box(surface),materialRail=await box(rail);
   assert.notEqual(material.radius,classic.radius);
   if(mobile){
    const modernCheck=task.locator(".phone-check input");
    assert.equal(await modernCheck.evaluate(el=>getComputedStyle(el).borderRadius),"50%");
    assert.notEqual(materialRail.radius,classicRail.radius);
   }
   // Solid mobile themes use readable, flat rows; desktop keeps its original cards.
   if(mobile){
    await settings.locator(".settings-back").click();await nav.waitFor({state:"visible"});
    const geometry=await nav.evaluate(el=>Array.from(el.querySelectorAll(".settings-nav-row")).map(row=>{
     const rect=row.getBoundingClientRect(),label=row.querySelector("strong"),hint=row.querySelector("small");
     const style=getComputedStyle(row);return {height:rect.height,width:rect.width,
      label:parseFloat(getComputedStyle(label).fontSize),hint:parseFloat(getComputedStyle(hint).fontSize),
      bg:style.backgroundColor,overflow:row.scrollWidth-row.clientWidth,description:hint.textContent.trim()};
    }));
    assert.equal(geometry.length,6);
    for(const row of geometry){
     assert.ok(row.height>=44&&row.label===16&&row.hint===13&&row.overflow<=1&&row.description,JSON.stringify(row));
    }
    const flat=await nav.locator(".settings-nav-row").last().evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(flat,"rgba(0, 0, 0, 0)");
    await settings.locator("#config-behavior-tab").click();
    const content=settings.locator(".settings-content");
    const rows=await content.locator("#config-behavior .settings-row").evaluateAll(nodes=>nodes.map(el=>{
     const r=el.getBoundingClientRect(),label=el.querySelector(".settings-row-label"),hint=label.querySelector("small"),control=el.querySelector("input").getBoundingClientRect();
     return {height:r.height,controlWidth:control.width,controlHeight:control.height,label:parseFloat(getComputedStyle(el).fontSize),
      hint:hint?parseFloat(getComputedStyle(hint).fontSize):null,overflow:el.scrollWidth-el.clientWidth,border:getComputedStyle(el.parentElement).borderTopWidth};
    }));
    assert.ok(rows.length>=3);
    for(const row of rows)assert.ok(row.height>=44&&row.controlWidth>=44&&row.controlHeight>=44&&row.label===15&&
      (row.hint===null||row.hint===13)&&row.overflow<=1&&row.border==="0px",JSON.stringify(row));
    assert.equal(await content.evaluate(el=>el.scrollWidth-el.clientWidth),0);
    const toggle=settings.locator("#setting-dailyConfetti"),before=await toggle.isChecked();
    await toggle.click();assert.equal(await toggle.isChecked(),!before);
    await toggle.click();assert.equal(await toggle.isChecked(),before);
    await page.keyboard.press("Escape");await nav.waitFor({state:"visible"});
    await page.waitForFunction(()=>document.activeElement?.id==="config-behavior-tab");
    await settings.locator("#config-display-tab").click();
   }else{
    assert.equal(await nav.locator(".settings-nav-copy strong").first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),14);
   }
   await select("glassClear");
   const glass=await box(surface),glassRail=await box(rail);
   assert.ok(glass.image.includes("gradient")&&glassRail.image.includes("gradient"),JSON.stringify({glass,glassRail}));
   assert.notEqual(glass.image,material.image);assert.notEqual(glassRail.image,materialRail.image);
   assert.notEqual(glass.radius,material.radius);
   assert.ok(glass.left>=-1&&glass.right<=width+1&&glass.overflow<=1,JSON.stringify(glass));
   if(!mobile){assert.equal(glassRail.width,66);assert.equal(materialRail.width,62);assert.equal((await box(nav)).radius,"25px");}
   await settings.locator("#setting-darkTheme").check();
   await page.locator("#app-container.dark-theme").waitFor();
   assert.ok((await box(surface)).image.includes("gradient"));
   await select("glassPrism");
   assert.ok((await box(rail)).image.includes("gradient"));
   if(mobile){await settings.locator(".settings-back").click();await nav.waitFor({state:"visible"});}
   const navigation=await box(nav);assert.equal(navigation.radius,"25px");assert.ok(navigation.overflow<=1,JSON.stringify(navigation));
   if(mobile){
    const navRow=await box(nav.locator(".settings-nav-row").first());
    assert.ok(navRow.image.includes("gradient"),JSON.stringify(navRow));
    assert.equal(await nav.locator(".settings-nav-copy strong").first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),16);
   }
   await settings.locator("#config-general-tab").click();
   assert.ok(await settings.locator("#config-general").isVisible());
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   // Verify the real glass rail remains usable rather than clipping the floating picker.
   if(mobile){
    await planner.locator(".phone-dock-destinations button").nth(1).click();
    await planner.locator(".phone-week-grid button").first().waitFor();
   }else{
    // Dense real text under the floating calendar must be frosted, not
    // simply painted through the transparent menu. Use a fixture that
    // intersects the popup and compare actual browser pixels.
    const today=planner.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    const input=today.locator(".new-todo-input");
    for(let i=0;i<7;i++){const title="Calendar readability probe "+i;await input.fill(title);await input.press("Enter");await today.getByText(title,{exact:true}).waitFor();}
    await rail.locator(".planner-date-trigger").click();const popup=page.locator("#sidebar-date-popup");await popup.waitFor({state:"visible"});
    const r=await popup.boundingBox();assert.ok(r.x>=0&&r.x+r.width<=width+1,JSON.stringify(r));
    const material=await popup.evaluate(el=>{const rail=el.closest(".side-bar"),s=getComputedStyle(el);return {blur:s.backdropFilter,tint:s.backgroundColor,rail:getComputedStyle(rail).backdropFilter,railPaint:getComputedStyle(rail,"::before").backdropFilter}});
    assert.equal(material.rail,"none","a rail backdrop root would mask the board behind the calendar");
    assert.match(material.railPaint,/blur\(/);assert.match(material.blur,/blur\(20px\)/);
    assert.match(material.tint,/0\.68|0\.679/); // translucent but readable over task titles
    await page.mouse.move(width-20,800);
    const clip={x:Math.floor(r.x+8),y:Math.floor(r.y+8),width:Math.floor(r.width-16),height:Math.floor(r.height-16)};
    const withText=await page.screenshot({type:"png",clip});
    const hideText=await page.addStyleTag({content:".desktop-planner main :is(.task-title-ink,.item-time,.task-card-meta,.day-name,.day-date,.day-progress){color:transparent !important;text-shadow:none !important}"});
    await page.waitForTimeout(180);const noText=await page.screenshot({type:"png",clip});await hideText.evaluate(el=>el.remove());
    const leakage=await page.evaluate(async({a,b})=>{
      async function pixels(data){const image=new Image();image.src="data:image/png;base64,"+data;await image.decode();const c=document.createElement("canvas");c.width=image.width;c.height=image.height;const ctx=c.getContext("2d");ctx.drawImage(image,0,0);return ctx.getImageData(0,0,c.width,c.height).data;}
      const [x,y]=await Promise.all([pixels(a),pixels(b)]);let max=0,visible=0;for(let i=0;i<x.length;i+=4){const d=Math.abs(.2126*(x[i]-y[i])+.7152*(x[i+1]-y[i+1])+.0722*(x[i+2]-y[i+2]));max=Math.max(max,d);if(d>12)visible++;}return {max,visible};
    },{a:withText.toString("base64"),b:noText.toString("base64")});
    assert.ok(leakage.max>0&&leakage.visible===0,"calendar retains blurred context without visible task text: "+JSON.stringify(leakage));
    console.log("Glass sidebar calendar pixel audit: no readable underlying task text.",leakage);
    await page.keyboard.press("Escape");await popup.waitFor({state:"hidden"});
   }
   await open();await select("lagoon");assert.equal((await box(surface)).radius,material.radius);
   assert.equal((await box(rail)).width,materialRail.width);
   const traditional=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Classic",exact:true});
   await traditional.click();
   assert.equal(await root.getAttribute("data-background-family"),"m3e","browsing a category must not change the selected theme");
   await select("classic");await verifyClassic();
   assert.equal((await box(surface)).radius,classic.radius);
   // Other classic colors use the same legacy controls without forcing
   // Original's neutral colors or carrying any Material/Glass styling.
   await select("paper");assert.equal(await root.getAttribute("data-background-family"),"flat");
   assert.equal((await box(surface)).radius,classic.radius);
   assert.equal((await box(rail)).blur,"none");
   assert.notEqual(await root.evaluate(el=>getComputedStyle(el).getPropertyValue("--week-canvas").trim()),"#13171d");
   await select("classic");await verifyClassic();
   await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
   await page.reload();await task.waitFor({state:"visible"});await verifyClassic();
   assert.equal(await task.count(),1);
   if(width===390||width===1440){
    await page.emulateMedia({reducedMotion:"no-preference"});
    const opener=mobile?planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}):rail.locator('[data-bs-target="#configModal"]');
    async function openSettingsEarly(){
     await page.evaluate(()=>{window.settingsShown=false;document.querySelector("#configModal").addEventListener("shown.bs.modal",()=>window.settingsShown=true,{once:true});});
     if(mobile)await opener.tap();else await opener.click();
     await settings.waitFor({state:"visible"});
    }
    async function tapWhileEntering(control){
     await page.waitForFunction(el=>{
      const r=el.getBoundingClientRect(),modal=document.querySelector("#configModal");
      return r.width>0&&r.height>0&&Number(getComputedStyle(modal).opacity)>=.35&&
       el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
     },await control.elementHandle());
     const rect=await control.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
     if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    }
    await openSettingsEarly();
    await tapWhileEntering(settings.locator("#config-display-tab"));
    const focus=mobile?settings.locator("#settings-modal-title"):settings.locator(".background-picker .theme-categories button").first();
    if(!mobile)await focus.focus();
    await page.waitForFunction(()=>window.settingsShown);
    await page.waitForFunction(el=>document.activeElement===el,await focus.elementHandle());
    assert.equal(await settings.getAttribute("data-settings-page"),"display");
    await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
    await page.waitForFunction(()=>!document.querySelector(".modal-backdrop")&&!document.body.classList.contains("modal-open"));
    await openSettingsEarly();await tapWhileEntering(settings.locator(".settings-close"));
    await settings.waitFor({state:"hidden"});
    await page.waitForFunction(()=>!document.querySelector(".modal-backdrop")&&!document.body.classList.contains("modal-open"));
    await openSettingsEarly();await page.waitForFunction(()=>window.settingsShown);
    await settings.locator("#config-display-tab").click();
    const toggle=settings.locator("#setting-darkTheme"),checked=await toggle.isChecked();
    await toggle.focus();await page.setViewportSize(width===390?{width:1440,height}:{width:390,height});
    await toggle.waitFor({state:"visible"});
    await page.waitForFunction(el=>document.activeElement===el,await toggle.elementHandle());
    await page.keyboard.press("Space");assert.equal(await toggle.isChecked(),!checked);
    await page.keyboard.press("Space");assert.equal(await toggle.isChecked(),checked);
    await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
    await page.waitForFunction(()=>!document.querySelector(".modal-backdrop")&&!document.body.classList.contains("modal-open"));
    console.log("Settings first visible category, close and responsive control focus work: "+width);
   }
   assert.deepEqual(errors,[]);
   console.log(width+"x"+height+" readable settings rows, switch targets, back focus, distinct glass rail/settings and Material restoration passed.");
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
