// Independent real Firefox engine coverage in a fresh disposable browser context.
const assert=require("node:assert/strict");
const {firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await firefox.launch();
 try {
  const context=await browser.newContext({viewport:{width:1024,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"allow",reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  console.log("Firefox engine version:",browser.version());
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
  const desktop=page.locator(".desktop-planner"),today=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
  const day=today.locator(".day-name"),entry=today.locator(".new-todo-input");
  await day.waitFor();
  assert.match(await day.innerText(),/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/);
  await entry.fill("FirefoxExistingTask");
  await entry.press("Enter");
  await today.getByText("FirefoxExistingTask",{exact:true}).waitFor();
  const settings=page.locator("#configModal");
  await page.locator('.rail-control[data-bs-target="#configModal"]').click();
  await settings.locator("#config-language-tab").click();
  await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
  await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
  await page.waitForFunction(()=>/星期[一二三四五六日天]/.test(document.querySelector(".day-header[aria-current=date] .day-name")?.textContent||""));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:45000});
  // Check actual offline reload and persistence instead of Chromium-only
  // response metadata (Firefox does not expose identical SW response details).
  await context.setOffline(true);
  await page.reload({waitUntil:"domcontentloaded"});
  await today.getByText("FirefoxExistingTask",{exact:true}).waitFor();
  assert.match(await day.innerText(),/星期[一二三四五六日天]/);
  await entry.fill("FirefoxOfflineTask");await entry.press("Enter");
  await today.getByText("FirefoxOfflineTask",{exact:true}).waitFor();
  await page.reload({waitUntil:"domcontentloaded"});
  await today.getByText("FirefoxOfflineTask",{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:840});
  const mobile=page.locator(".phone-planner");
  await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(0).click();
  await mobile.getByText("FirefoxExistingTask",{exact:true}).waitFor();
  await mobile.getByText("FirefoxOfflineTask",{exact:true}).waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(1).click();
  await mobile.locator(".phone-week-grid button[aria-pressed=true]").waitFor();
  const fit=await mobile.locator(".phone-week").evaluate(el=>({right:el.getBoundingClientRect().right,width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  assert.ok(fit.right<=fit.width+1&&fit.scroll<=fit.width+1,JSON.stringify(fit));
  await mobile.locator(".phone-add").click();
  const form=page.locator(".quick-add");await form.locator("#quick-add-title").fill("FirefoxMobileOfflineTask");
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  await mobile.getByText("FirefoxMobileOfflineTask",{exact:true}).waitFor();
  await context.setOffline(false);
  await page.reload({waitUntil:"domcontentloaded"});
  await mobile.locator(".phone-add").waitFor();
  await mobile.locator(".phone-dock-destinations button").nth(0).click();
  await mobile.getByText("FirefoxMobileOfflineTask",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("Firefox English/Chinese desktop, offline reload and task persistence, 390px responsive week and offline mobile capture passed.");
  await context.close();
  // Test actual composed pixels, not merely CSS.supports(): some Gecko
  // software renderers expose the blur property but do not paint the blur.
  const glassContext=await browser.newContext({viewport:{width:1100,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
  try {
    const g=await glassContext.newPage(),glassErrors=[];g.on("pageerror",e=>glassErrors.push(e.message));
    await g.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=g.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();
    await w.locator('.welcome-style-card[data-style="glassClear"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const list=g.locator(".desktop-planner .to-do-list-container").filter({has:g.locator(".day-header[aria-current=date]")}),field=list.locator(".new-todo-input");
    for(let i=0;i<9;i++){const text="Firefox calendar readability sample "+i;await field.fill(text);await field.press("Enter");await list.getByText(text,{exact:true}).waitFor();}
    const s=g.locator("#configModal"),rail=g.locator(".desktop-planner .side-bar"),popup=g.locator("#sidebar-date-popup");
    async function measure(clip){
      const first=await g.screenshot({type:"png",clip});
      const hide=await g.addStyleTag({content:".desktop-planner main :is(.task-title-ink,.item-time,.task-card-meta,.day-name,.day-date,.day-progress){color:transparent !important;text-shadow:none !important}"});
      await g.waitForTimeout(180);const second=await g.screenshot({type:"png",clip});await hide.evaluate(el=>el.remove());
      return g.evaluate(async({a,b})=>{
        async function pixels(data){const im=new Image();im.src="data:image/png;base64,"+data;await im.decode();const c=document.createElement("canvas");c.width=im.width;c.height=im.height;const ctx=c.getContext("2d");ctx.drawImage(im,0,0);return ctx.getImageData(0,0,c.width,c.height).data;}
        const [x,y]=await Promise.all([pixels(a),pixels(b)]);let max=0,visible=0;
        for(let i=0;i<x.length;i+=4){const d=Math.abs(.2126*(x[i]-y[i])+.7152*(x[i+1]-y[i+1])+.0722*(x[i+2]-y[i+2]));max=Math.max(max,d);if(d>12)visible++;}
        return {max,visible};
      },{a:first.toString("base64"),b:second.toString("base64")});
    }
    for(const theme of ["glassPrism","glassClear","glassSmoke"])for(const dark of [false,true]){
      await rail.locator('[data-bs-target="#configModal"]').click();await s.locator("#config-display-tab").click();
      await s.locator('.choice-card[data-week-background="'+theme+'"]').click();
      await g.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,theme);
      await s.locator("#setting-darkTheme").setChecked(dark);await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});
      await rail.locator(".planner-date-trigger").click();await popup.waitFor({state:"visible"});await g.waitForTimeout(180);await g.mouse.move(1000,800);
      const r=await popup.boundingBox(),clip={x:Math.floor(r.x+8),y:Math.floor(r.y+8),width:Math.floor(r.width-16),height:Math.floor(r.height-16)};
      const tint=await popup.evaluate(el=>getComputedStyle(el).backgroundColor);assert.match(tint,/0\.95|0\.949/);
      const diff=await measure(clip);
      assert.ok(diff.max>0&&diff.visible===0,"Gecko calendar must keep translucent context without readable underlying title ink: "+JSON.stringify({theme,dark,diff}));
      console.log("Firefox translucent calendar pixel regression",JSON.stringify({theme,dark,diff}));
      await g.keyboard.press("Escape");await popup.waitFor({state:"hidden"});
    }
    // Expanded hover cards cover the next task rows. Gecko's missing blur
    // must not paint a second set of readable titles behind child checkboxes.
    await g.setViewportSize({width:1440,height:840});
    const parent=list.locator(".inline-todo-item").filter({hasText:"Firefox calendar readability sample 0"}),dots=parent.locator(".inline-task-details"),detail=g.locator("#toDoModal");
    await dots.focus();await g.keyboard.press("Enter");await detail.waitFor({state:"visible"});
    for(let i=0;i<8;i++){const text="Firefox hover child "+i;await detail.locator("#new-sub-task").fill(text);await detail.locator("#new-sub-task").press("Enter");await detail.getByText(text,{exact:true}).waitFor();}
    await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    const hover=g.locator("#todo-item-active");
    for(const [theme,dark] of [["glassPrism",false],["glassSmoke",true]]){
      await rail.locator('[data-bs-target="#configModal"]').click();await s.locator("#config-display-tab").click();
      await s.locator('.choice-card[data-week-background="'+theme+'"]').click();await g.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,theme);
      await s.locator("#setting-darkTheme").setChecked(dark);await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});
      await g.mouse.move(10,10);const anchor=await parent.locator(".task-title-ink").boundingBox();
      await g.mouse.move(anchor.x+8,anchor.y+anchor.height/2);await hover.waitFor({state:"visible"});await g.waitForTimeout(180);
      const r=await hover.boundingBox(),clip={x:Math.floor(r.x+5),y:Math.floor(r.y+5),width:Math.floor(r.width-10),height:Math.floor(r.height-10)};
      const tint=await hover.evaluate(el=>getComputedStyle(el).backgroundColor);assert.match(tint,/0\.95|0\.949/);
      const diff=await measure(clip);assert.ok(diff.max>0&&diff.visible===0,"Gecko hover must hide readable neighboring titles: "+JSON.stringify({theme,dark,diff}));
      console.log("Firefox translucent hover pixel regression",JSON.stringify({theme,dark,diff}));
      await g.mouse.move(10,10);await hover.waitFor({state:"hidden"});
    }
    // Native capture, the desktop inspector and settings have the same
    // translucent sheet material. Populate each visible calendar column so
    // the overlay cannot pass simply because the underlying board is empty.
    const planner=g.locator(".desktop-planner");
    const ids=await planner.locator(".to-do-list-container").evaluateAll(els=>els.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.x>=0&&r.right<=innerWidth+20}).slice(0,5).map(e=>e.id));
    for(let k=0;k<ids.length;k++){const column=planner.locator("[id='"+ids[k]+"']"),input=column.locator(".new-todo-input");for(let i=0;i<5;i++){const text="Firefox sheet sample "+k+"-"+i;await input.fill(text);await input.press("Enter");await column.getByText(text,{exact:true}).waitFor();}}
    async function verifySheet(loc,label,dark){
      await loc.waitFor({state:"visible"});await g.waitForTimeout(180);
      const r=await loc.boundingBox(),x=Math.max(0,Math.ceil(r.x+6)),y=Math.max(0,Math.ceil(r.y+6)),clip={x,y,width:Math.min(1440-x,Math.floor(r.width-12)),height:Math.min(840-y,Math.floor(r.height-12))};
      const tint=await loc.evaluate(el=>getComputedStyle(el).backgroundColor);assert.match(tint,/0\.95|0\.949/);
      const diff=await measure(clip);assert.ok(diff.max>0&&diff.visible===0,"Gecko sheet keeps context without readable underlying text: "+JSON.stringify({label,dark,diff}));
      console.log("Firefox translucent sheet pixel regression",JSON.stringify({label,dark,diff}));
    }
    for(const dark of [false,true]){
      await rail.locator('[data-bs-target="#configModal"]').click();await s.locator("#config-display-tab").click();
      await s.locator('.choice-card[data-week-background="glassPrism"]').click();await g.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassPrism");
      await s.locator("#setting-darkTheme").setChecked(dark);
      const settingsTint=await s.locator(".week-settings-surface").evaluate(el=>getComputedStyle(el).backgroundColor);assert.match(settingsTint,/0\.95|0\.949/);
      await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});
      await planner.locator(".desktop-quick-add").click();const quick=g.locator(".quick-add");await quick.locator("#quick-add-title").fill("Firefox foreground capture");
      await verifySheet(quick,"capture",dark);await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
      await dots.focus();await g.keyboard.press("Enter");await detail.waitFor({state:"visible"});
      await verifySheet(detail.locator(".modal-content"),"drawer",dark);await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    }
    assert.deepEqual(glassErrors,[]);
  } finally {await glassContext.close();}
  // Firefox exposes discrete transitions but may not retain a native
  // top-layer dialog after close. Exercise the real fallback, including
  // search navigation that must wait for the modal to become non-modal.
  const motionContext=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"no-preference"});
  try {
    const p=await motionContext.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const desktop=p.locator(".desktop-planner"),quick=p.locator(".quick-add"),search=p.locator(".global-search"),phone=p.locator(".phone-planner"),composer=p.locator(".phone-composer");
    async function closeMotion(dialog,selector,textSelector){
      await dialog.waitFor({state:"visible"});await p.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await dialog.elementHandle());
      const trace=await dialog.evaluate(async(el,{selector,textSelector})=>{
        const initial=textSelector?el.querySelector(textSelector)?.value:null,frames=[];
        el.querySelector(selector).click();
        for(let i=0;i<25;i++){await new Promise(requestAnimationFrame);const s=getComputedStyle(el);frames.push({connected:el.isConnected,display:s.display,opacity:Number(s.opacity),text:textSelector?el.querySelector(textSelector)?.value:null});}
        return {initial,frames};
      },{selector,textSelector});
      const visible=trace.frames.filter(f=>f.connected&&f.display!=="none"&&f.opacity>.04);
      assert.ok(visible.some(f=>f.opacity<.98),"native dialog must visibly fade before it disappears");
      if(textSelector)assert.ok(visible.every(f=>f.text===trace.initial),"departing dialog retains visible content");
      await dialog.waitFor({state:"hidden"});
    }
    await desktop.locator(".desktop-quick-add").click();await quick.locator("#quick-add-title").fill("Unsaved motion draft");await closeMotion(quick,".quick-add-close","#quick-add-title");
    await desktop.locator(".rail-search").click();await closeMotion(search,".search-close");
    const day=desktop.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),title="Firefox native motion target";
    await day.locator(".new-todo-input").fill(title);await day.locator(".new-todo-input").press("Enter");await day.getByText(title,{exact:true}).waitFor();
    await desktop.locator(".rail-search").click();await search.locator("input").fill(title);await search.getByRole("option").filter({hasText:title}).first().click();await search.waitFor({state:"hidden"});
    const detail=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
    await p.waitForFunction(el=>document.activeElement===el,await detail.elementHandle());
    await p.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{configurable:true,value:()=>Promise.reject(new DOMException("Denied","NotAllowedError"))}));
    await day.locator(".list-menu-button").click();await day.getByRole("button",{name:"Copy Tasks",exact:true}).click();
    const clipboard=day.locator(".list-clipboard-dialog");await clipboard.waitFor();assert.equal(await clipboard.locator("textarea").inputValue(),"- "+title);
    await closeMotion(clipboard,".list-clipboard-heading button","textarea");
    await p.setViewportSize({width:390,height:840});await phone.locator(".phone-add").waitFor();const tabs=phone.locator(".phone-dock-destinations button");
    await tabs.nth(2).click();await phone.locator(".phone-new-list").click();await composer.locator("#phone-draft").fill("Motion draft");
    await closeMotion(composer,".phone-composer-heading button","#phone-draft");
    await phone.locator(".phone-new-list").click();await composer.locator("#phone-draft").fill("Converted motion draft");
    await p.setViewportSize({width:1440,height:850});await closeMotion(composer,".phone-composer-heading button","#phone-draft");await phone.waitFor({state:"detached"});
    await p.setViewportSize({width:390,height:840});await phone.locator(".phone-add").waitFor();await tabs.nth(0).click();
    await phone.getByRole("button",{name:"Details for "+title,exact:true}).click();const editor=p.locator("#toDoModal");await editor.waitFor();
    await p.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
    await editor.locator("#btnTaskOptionMenu").click();await editor.locator(".dropdown-menu.show").getByText("Recurring tasks",{exact:true}).click();
    const repeat=editor.locator(".task-extra-panel");await repeat.waitFor();await repeat.locator("#task-repeat-frequency").click();await repeat.getByRole("option",{name:"Daily",exact:true}).click();
    await repeat.locator("#task-repeat-end").click();await repeat.getByRole("option",{name:"Until Date",exact:true}).click();await repeat.locator("#repeat-until-date-trigger").click();
    await closeMotion(editor.locator("#repeat-until-date-dialog"),".date-field-close");
    assert.ok(await repeat.isVisible());assert.deepEqual(errors,[]);
    console.log("Firefox native capture/search/clipboard/composer/date exits and focus-safe navigation verified.");
  } finally {await motionContext.close();}
  await require("./plannerConfirmations.browser.cjs").reviewConfirmations(browser, "firefox");
  await require("./plannerColorModeAndIcons.browser.cjs").reviewColorModeAndIcons(browser, "firefox");
  await require("./plannerModalFirstClose.browser.cjs").reviewModalFirstClose(browser,"firefox");
  await require("./plannerSettingsHandoff.browser.cjs").reviewSettingsHandoff(browser,"firefox");
  await require("./plannerListReorderClose.browser.cjs").reviewListReorderClose(browser,"firefox");
  await require("./plannerRecurringHandoff.browser.cjs").reviewRecurringHandoff(browser,"firefox");
  await require("./plannerSearchZoom.browser.cjs").reviewSearchZoom(browser,"firefox");
  await require("./plannerQuickAddZoom.browser.cjs").reviewQuickAddZoom(browser,"firefox");
  await require("./plannerRepeatZoom.browser.cjs").reviewRepeatZoom(browser,"firefox");
  await require("./plannerClipboardZoom.browser.cjs").reviewClipboardZoom(browser,"firefox");
  await require("./plannerShortWindowZoom.browser.cjs").reviewShortWindowZoom(browser,"firefox");
  await require("./plannerSettingsWindowZoom.browser.cjs").reviewSettingsWindowZoom(browser,"firefox");
  await require("./plannerManagerZoom.browser.cjs").reviewManagerZoom(browser,"firefox");
  await require("./plannerHelpWindowZoom.browser.cjs").reviewHelpWindowZoom(browser,"firefox");
  await require("./plannerNarrowSettingsZoom.browser.cjs").reviewNarrowSettingsZoom(browser,"firefox");
  await require("./plannerBackupConfirmAudit.browser.cjs").reviewBackupConfirmation(browser,"firefox");
  await require("./plannerCalendarZoom.browser.cjs").reviewCalendarZoom(browser,"firefox");
  await require("./plannerSelectZoom.browser.cjs").reviewSelectZoom(browser,"firefox");
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
