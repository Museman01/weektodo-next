const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
process.env.PLAYWRIGHT_MODULE="/tmp/mobile-ux/node_modules/playwright";
execFileSync(process.execPath,["tests/plannerSearchFilter.browser.cjs"],{env:process.env,stdio:"inherit"});
execFileSync(process.execPath,["tests/plannerListOrder.browser.cjs"],{env:process.env,stdio:"inherit"});
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const [width,glass] of [[320,false],[390,true]]){
   const ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   try{
    await page.goto("http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
    for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),settings=page.locator("#configModal");
    await mobile.locator(".phone-add").waitFor();
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();
    if(glass){
      await settings.locator("#config-display-tab").tap();
      const modern=settings.locator(".background-picker .theme-categories").getByRole("button",{name:"Modern",exact:true});
      if(await modern.getAttribute("aria-pressed")==="false")await modern.tap();
      await settings.locator('.choice-card[data-week-background="glassSmoke"]').tap();
      await page.waitForFunction(()=>document.querySelector("#app-container").dataset.weekBackground==="glassSmoke");
      await settings.locator("#setting-darkTheme").check();
      await settings.locator(".settings-back").tap();
    }
    await settings.locator("#config-language-tab").tap();await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
    await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    const quick=page.locator(".quick-add"),search=page.locator(".global-search");
    for(const title of ["整理研究报告","检查研究报告"]){
      await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill(title);await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();
    }
    const launch=()=>mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();
    await launch();await search.locator("input").fill("研究报告");await search.getByRole("option").first().waitFor();
    await search.getByRole("button",{name:"待办，2 项",exact:true}).tap();
    await search.getByRole("option").first().tap();
    const details=page.locator("#toDoModal");await details.waitFor({state:"visible"});await details.locator(".task-details-close").tap();await details.waitFor({state:"hidden"});
    await launch();const repeat=search.locator(".search-repeat");await repeat.waitFor();
    assert.equal(await search.locator("input").getAttribute("placeholder"),"搜索任务或清单");
    const geometry=await repeat.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {
      top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,label:el.getAttribute("aria-label"),image:s.backgroundImage,shadow:s.boxShadow
    }});
    assert.ok(geometry.height>=44&&geometry.left>=0&&geometry.right<=width+1&&geometry.label==="继续搜索：研究报告",JSON.stringify(geometry));
    if(glass)assert.ok(geometry.image.includes("gradient")&&geometry.shadow.includes("inset"),JSON.stringify(geometry));
    console.log("UX_REPEAT "+JSON.stringify({width,glass,...geometry}));
    async function shot(label){const buffer=await page.screenshot({type:"jpeg",quality:75,animations:"disabled"}),b=buffer.toString("base64");for(let i=0;i<b.length;i+=7000)console.log("UX_SCREEN "+width+"-"+label+" "+(i/7000)+" "+b.slice(i,i+7000));}
    await shot("search-repeat");
    await repeat.tap();await search.getByRole("button",{name:"待办，2 项",exact:true}).waitFor();
    assert.equal(await search.locator("input").inputValue(),"研究报告");
    assert.equal(await search.getByRole("button",{name:"待办，2 项",exact:true}).getAttribute("aria-pressed"),"true");
    await shot("search-restored");
    await search.getByRole("button",{name:"清除搜索内容",exact:true}).tap();assert.equal(await repeat.count(),0);
    await search.locator(".search-close").tap();await search.waitFor({state:"hidden"});
    const tabs=mobile.locator(".phone-dock-destinations button");
    if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").tap();
    await tabs.nth(2).tap();await mobile.locator(".phone-new-list").tap();await mobile.locator("#phone-draft").fill("科研清单");await mobile.locator(".phone-save").tap();
    await mobile.locator(".phone-composer").waitFor({state:"hidden"});
    for(const title of ["核对数据","撰写报告","整理参考文献"]){
      await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill(title);await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();
    }
    await mobile.locator(".phone-sort-toggle").tap();
    const names=mobile.locator(".phone-sort-task-name");
    await names.first().waitFor();
    const original=await names.allTextContents();assert.deepEqual(original,["核对数据","撰写报告","整理参考文献"]);
    const handle=mobile.locator(".phone-task").filter({hasText:"整理参考文献"}).locator(".phone-sort-handle");
    const target=mobile.locator(".phone-task").filter({hasText:"核对数据"});
    const h=await handle.boundingBox(),r=await target.boundingBox(),x=h.x+h.width/2,y=h.y+h.height/2,t=r.y+r.height*.2;
    const cdp=await ctx.newCDPSession(page),step=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
    await step("touchStart",[{x,y,id:1}]);await step("touchMove",[{x,y:(y+t)/2,id:1}]);await step("touchMove",[{x,y:t,id:1}]);
    await page.waitForFunction(()=>document.querySelector(".phone-task[data-sort-drop=before]")?.textContent.includes("核对数据"));
    assert.deepEqual(await names.allTextContents(),original);
    const feedback=await target.evaluate(el=>({before:el.dataset.sortDrop,marker:getComputedStyle(el,"::after").height,ink:getComputedStyle(el,"::after").backgroundColor}));
    assert.equal(feedback.before,"before");assert.equal(feedback.marker,"3px");
    console.log("UX_SORT_DRAG "+JSON.stringify({width,glass,handleWidth:h.width,handleHeight:h.height,...feedback}));
    await shot("sort-preview");
    await step("touchEnd",[]);
    await page.waitForFunction(()=>document.querySelector(".phone-sort-task-name")?.textContent==="整理参考文献");
    await shot("sort-moved");
    const undo=page.locator(".task-undo-notice .task-undo-apply");await undo.waitFor({state:"visible"});await page.waitForFunction(()=>document.querySelector(".task-undo-notice .task-undo-apply")?.getAttribute("aria-disabled")!=="true");
    await undo.tap();
    try{
      await page.waitForFunction(()=>document.querySelector(".task-undo-notice [role=status]")?.textContent.trim()==="已撤销",{},{timeout:8000});
      await page.waitForFunction(()=>document.querySelector(".phone-sort-task-name")?.textContent==="核对数据",{},{timeout:8000});
    }catch(e){
      console.log("UX_UNDO_FAILURE "+JSON.stringify({width,glass,notice:await page.locator(".task-undo-notice").innerText().catch(()=>"no notice"),order:await names.allTextContents(),errors}));
      await shot("sort-undo-failure");throw e;
    }
    console.log("UX_SORT_UNDO "+JSON.stringify({width,glass,order:await names.allTextContents()}));
    assert.deepEqual(await names.allTextContents(),original);
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }

 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});