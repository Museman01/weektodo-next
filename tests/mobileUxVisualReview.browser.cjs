const assert=require("node:assert/strict");
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const [width,height] of [[320,840],[390,840]]){
   const ctx=await browser.newContext({viewport:{width,height},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   try{
    await page.goto("http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
    for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button"),quick=page.locator(".quick-add");
    await mobile.locator(".phone-add").waitFor();
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();
    const settings=page.locator("#configModal");
    await settings.locator("#config-language-tab").tap();
    await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
    await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    const add=async title=>{
      await mobile.locator(".phone-add").tap();
      await quick.locator("#quick-add-title").fill(title);
      await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
      await mobile.getByText(title,{exact:true}).waitFor();
    };
    const shot=async label=>{
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const buffer=await page.screenshot({type:"jpeg",quality:75,animations:"disabled"});
      const base=buffer.toString("base64");
      for(let i=0;i<base.length;i+=7000)console.log("UX_SCREEN "+width+"-"+label+" "+(i/7000)+" "+base.slice(i,i+7000));
      console.log("UX_SCREEN_DONE "+width+"-"+label+" "+buffer.length);
    };
    for(const title of ["准备周会","阅读文献","整理实验记录","规划周末采购"])await add(title);
    const capture=page.locator(".quick-capture-feedback.has-feedback");
    await capture.waitFor();
    const geometry=await capture.evaluate(el=>{
      const r=el.getBoundingClientRect(),h=document.querySelector(".phone-top").getBoundingClientRect(),d=document.querySelector(".phone-bottom").getBoundingClientRect(),span=el.querySelector("span").getBoundingClientRect();
      return {top:r.top,bottom:r.bottom,header:h.bottom,dock:d.top,spanHeight:span.height,scroll:el.scrollWidth,client:el.clientWidth};
    });
    assert.ok(geometry.top>geometry.header&&geometry.bottom<geometry.dock&&geometry.spanHeight<=25&&geometry.scroll<=geometry.client+1,JSON.stringify(geometry));
    console.log("UX_CAPTURE_POSITION "+JSON.stringify({width,...geometry}));
    const heading=await mobile.locator(".phone-heading-row").evaluate(el=>{
      const t=el.querySelector(".phone-title").getBoundingClientRect(),s=el.querySelector(".sync-indicator").getBoundingClientRect(),r=el.getBoundingClientRect();
      return {height:r.height,overlap:Math.min(t.bottom,s.bottom)-Math.max(t.top,s.top),separate:t.right<=s.left+1,hit:s.height>=44,label:el.querySelector(".sync-indicator").getAttribute("aria-label")};
    });
    assert.ok(heading.height<=65&&heading.overlap>0&&heading.separate&&heading.hit&&heading.label,JSON.stringify(heading));
    console.log("UX_HEADING_SYNC "+JSON.stringify({width,...heading}));
    const selection=async()=>mobile.locator(".phone-tasks").evaluate(el=>{
      const title=el.querySelector(".phone-section-title").getBoundingClientRect(),button=el.querySelector(".batch-start").getBoundingClientRect(),row=el.querySelector(".phone-task").getBoundingClientRect();
      return {separate:title.right<=button.left+1,overlap:Math.min(title.bottom,button.bottom)-Math.max(title.top,button.top),hit:button.height>=44&&button.width>=44,nextRow:row.top>=Math.max(title.bottom,button.bottom)-1,firstRowTop:row.top};
    });
    const todaySelection=await selection();assert.ok(todaySelection.separate&&todaySelection.overlap>0&&todaySelection.hit&&todaySelection.nextRow,JSON.stringify(todaySelection));
    console.log("UX_SELECTION_INLINE "+JSON.stringify({width,view:"today",...todaySelection}));
    await shot("today");
    const row=mobile.locator(".phone-task").filter({hasText:"准备周会"});
    // Observe a real touch in progress in normal-motion mode.
    const oldRow=await row.elementHandle();
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(el=>!el.isConnected,oldRow);
    const detail=row.locator(".phone-task-detail"),box=await detail.boundingBox(),x=box.x+box.width*.65,y=box.y+box.height/2;
    const cdp=await ctx.newCDPSession(page),step=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
    await step("touchStart",[{x,y,id:1}]);await step("touchMove",[{x:x-32,y:y+1,id:1}]);
    await page.waitForFunction(el=>el.getAttribute("data-phone-swipe-preview")==="open",await row.elementHandle());
    const gesture=await row.evaluate(el=>({offset:parseFloat(el.style.getPropertyValue("--phone-task-swipe-offset")),actions:!!el.querySelector(".phone-row-actions")}));
    assert.ok(gesture.offset<0&&!gesture.actions,JSON.stringify(gesture));
    console.log("UX_SWIPE_PREVIEW "+JSON.stringify({width,...gesture}));
    await shot("swipe-preview");
    await step("touchMove",[{x:x-65,y:y+1,id:1}]);await step("touchEnd",[]);
    await row.locator(".phone-row-actions").waitFor({state:"visible"});
    await shot("swipe-actions");
    // Quantify visible row-height changes across the close and open motion,
    // not CPU throughput. A single height jump is visually abrupt.
    const collapseTrace=await row.evaluate(async el=>{
      const btn=el.querySelector(".phone-row-action-toggle"),start=performance.now(),frames=[{at:0,height:el.getBoundingClientRect().height}];btn.click();
      do{await new Promise(r=>requestAnimationFrame(r));frames.push({at:performance.now()-start,height:el.getBoundingClientRect().height})}while(performance.now()-start<430);
      const lo=Math.min(...frames.map(f=>f.height)),hi=Math.max(...frames.map(f=>f.height));
      return {start:frames[0].height,end:frames.at(-1).height,middle:frames.filter(f=>f.height>lo+1&&f.height<hi-1).length,frames};
    });
    console.log("UX_ROW_COLLAPSE "+JSON.stringify({width,...collapseTrace}));assert.ok(collapseTrace.start-collapseTrace.end>=44&&collapseTrace.middle>=3);
    const expandTrace=await row.evaluate(async el=>{
      const btn=el.querySelector(".phone-row-action-toggle"),start=performance.now(),frames=[{at:0,height:el.getBoundingClientRect().height}];btn.click();
      do{await new Promise(r=>requestAnimationFrame(r));frames.push({at:performance.now()-start,height:el.getBoundingClientRect().height})}while(performance.now()-start<430);
      const lo=Math.min(...frames.map(f=>f.height)),hi=Math.max(...frames.map(f=>f.height));
      return {start:frames[0].height,end:frames.at(-1).height,middle:frames.filter(f=>f.height>lo+1&&f.height<hi-1).length,frames};
    });
    console.log("UX_ROW_EXPAND "+JSON.stringify({width,...expandTrace}));assert.ok(expandTrace.end-expandTrace.start>=44&&expandTrace.middle>=3);
    await row.locator(".phone-row-actions").waitFor({state:"visible"});
    const animatedRow=await row.elementHandle();
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(el=>!el.isConnected,animatedRow);
    await row.getByRole("button",{name:"移至明天",exact:true}).tap();await row.waitFor({state:"detached"});
    const notice=page.locator(".task-undo-notice");await notice.getByText("已移至明天",{exact:true}).waitFor();
    assert.equal(await capture.count(),0);
    await shot("move-feedback");
    await notice.getByRole("button",{name:"查看已移动的任务",exact:true}).tap();await row.waitFor();
    await page.waitForFunction(el=>document.activeElement===el,await row.locator(".phone-task-detail").elementHandle());
    const brand=await mobile.locator(".phone-brand span").evaluate(el=>({height:el.getBoundingClientRect().height,scroll:el.scrollWidth,client:el.clientWidth,font:getComputedStyle(el).fontSize,inline:el.style.fontSize,root:getComputedStyle(document.documentElement).fontSize,adjust:getComputedStyle(el).textSizeAdjust,view:el.closest(".phone-planner").dataset.phoneView,viewport:innerWidth}));
    assert.ok(brand.height<=21&&brand.scroll<=brand.client+1,JSON.stringify(brand));
    console.log("UX_BRAND_ONE_LINE "+JSON.stringify({width,...brand}));
    const weekSelection=await selection();assert.ok(weekSelection.separate&&weekSelection.overlap>0&&weekSelection.hit&&weekSelection.nextRow,JSON.stringify(weekSelection));
    console.log("UX_SELECTION_INLINE "+JSON.stringify({width,view:"week",...weekSelection}));
    await shot("week-reveal");
    await add("检查进度");
    await capture.waitFor();await notice.waitFor();
    const separation=await capture.evaluate(el=>document.querySelector(".task-undo-notice").getBoundingClientRect().top-el.getBoundingClientRect().bottom);
    assert.ok(separation>=4,JSON.stringify({width,separation}));
    console.log("UX_FEEDBACK_SEPARATION "+JSON.stringify({width,separation}));
    await shot("stacked-feedback");
    await notice.locator(".task-undo-close").tap();
    if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").tap();
    await tabs.nth(2).tap();await mobile.locator(".phone-new-list").tap();
    await mobile.locator("#phone-draft").fill("科研清单");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
    await add("核对岩芯数据");
    const custom=mobile.locator(".phone-task").filter({hasText:"核对岩芯数据"});
    await custom.locator(".phone-row-action-toggle").tap();await custom.locator(".phone-row-actions").waitFor({state:"visible"});
    const listHeader=await mobile.locator(".phone-header-stack").evaluate(el=>{
      const b=el.querySelector(".phone-brand span"),brand=b.getBoundingClientRect(),toolbar=el.querySelector(".phone-toolbar").getBoundingClientRect(),
        status=el.querySelector(".sync-indicator"),sync=status.getBoundingClientRect(),row=el.getBoundingClientRect(),task=document.querySelector(".phone-task").getBoundingClientRect();
      return {height:row.height,overlap:Math.min(toolbar.bottom,sync.bottom)-Math.max(toolbar.top,sync.top),separate:brand.right<=toolbar.left+1&&toolbar.right<=sync.left+1,
        hit:sync.width>=44&&sync.height>=44,brandHeight:brand.height,brandFits:b.scrollWidth<=b.clientWidth+1,taskTop:task.top,label:status.getAttribute("aria-label")};
    });
    assert.ok(listHeader.height<=64&&listHeader.overlap>0&&listHeader.separate&&listHeader.hit&&listHeader.brandHeight<=21&&listHeader.brandFits&&listHeader.label,JSON.stringify(listHeader));
    console.log("UX_LIST_HEADER "+JSON.stringify({width,...listHeader}));
    await shot("custom-actions");
    await custom.locator(".phone-row-action-toggle").tap();
    await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("阅读研究报告");
    await quick.locator(".quick-add-chip").first().locator("button").first().tap();await quick.locator("#quick-add-date-editor").waitFor({state:"visible"});
    await shot("capture-date");
    await page.touchscreen.tap(2,2);await quick.locator("#quick-add-date-editor").waitFor({state:"hidden"});
    await page.touchscreen.tap(2,2);
    await quick.getByText("草稿尚未保存，点击关闭可放弃。",{exact:true}).waitFor();
    assert.equal(await quick.locator("#quick-add-title").inputValue(),"阅读研究报告");
    await shot("protected-draft");
    console.log("UX_DRAFT_PROTECTED "+width);
    await quick.locator(".quick-add-close").tap();await quick.waitFor({state:"hidden"});
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).tap();
    const search=page.locator(".global-search"),input=search.locator("input");
    await input.fill("核对");await search.getByRole("option").first().waitFor();
    const clear=search.getByRole("button",{name:"清除搜索内容",exact:true});
    const rect=await clear.boundingBox();assert.ok(rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=width+1);
    await shot("search-clear");
    await clear.tap();assert.equal(await input.inputValue(),"");
    await page.waitForFunction(()=>document.activeElement===document.querySelector(".global-search input"));
    await shot("search-cleared");
    console.log("UX_SEARCH_CLEAR "+width);
    await search.locator(".search-close").tap(); await search.waitFor({state:"hidden"});
    if(await mobile.locator(".phone-dock-toggle").getAttribute("aria-expanded")==="false")await mobile.locator(".phone-dock-toggle").tap();
    await tabs.nth(1).tap();
    const week=mobile.locator(".phone-week"), grid=week.locator(".phone-week-grid"), selected=grid.locator('button[aria-pressed="true"]');
    const before=await selected.getAttribute("data-week-day");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForTimeout(330);
    async function previewWeek(delta,label){
      const b=await grid.boundingBox(), startX=b.x+b.width/2,startY=b.y+b.height/2;
      await step("touchStart",[{x:startX,y:startY,id:1}]);
      await step("touchMove",[{x:startX+delta,y:startY+1,id:1}]);
      const direction=delta<0?"next":"previous";
      await page.waitForFunction(dir=>document.querySelector(".phone-week")?.dataset.weekSwipePreview===dir,direction);
      const trace=await grid.evaluate(el=>({offset:parseFloat(el.style.getPropertyValue("--phone-week-swipe-offset")),
        selected:el.querySelector('button[aria-pressed="true"]').dataset.weekDay,
        left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}));
      assert.ok(trace.offset*delta>0&&Math.abs(trace.offset)<=12&&trace.left>=-1&&trace.right<=width+1&&trace.selected===before,JSON.stringify(trace));
      console.log("UX_WEEK_PREVIEW "+JSON.stringify({width,direction,...trace}));
      await shot(label);
      await step("touchCancel",[]);
      assert.equal(await week.getAttribute("data-week-swipe-preview"),null);
      assert.equal(await selected.getAttribute("data-week-day"),before);
    }
    await previewWeek(-36,"week-next-drag");
    await previewWeek(36,"week-previous-drag");
    await tabs.nth(0).tap();
    await mobile.locator(".phone-task").filter({hasText:"阅读文献"}).locator(".phone-check input").check();
    await page.waitForFunction(()=>document.querySelector(".phone-completed summary")?.textContent.includes("1"));
    await page.waitForTimeout(340);
    await mobile.locator(".phone-task").filter({hasText:"整理实验记录"}).locator(".phone-check input").check();
    const completed=mobile.locator(".phone-completed");
    await page.waitForFunction(()=>document.querySelector(".phone-completed summary")?.textContent.includes("2"));
    await page.waitForTimeout(340);
    const boxTrace=async()=>completed.evaluate(async el=>{
      const start=performance.now(),frames=[{ms:0,height:el.getBoundingClientRect().height}];el.querySelector("summary").click();
      do{await new Promise(r=>requestAnimationFrame(r));frames.push({ms:performance.now()-start,height:el.getBoundingClientRect().height})}while(performance.now()-start<450);
      const lo=Math.min(...frames.map(f=>f.height)),hi=Math.max(...frames.map(f=>f.height));return {start:frames[0].height,end:frames.at(-1).height,middle:frames.filter(f=>f.height>lo+1&&f.height<hi-1).length,frames};
    });
    const reveal=await boxTrace(),hide=await boxTrace();
    console.log("UX_COMPLETED_REVEAL "+JSON.stringify({width,...reveal}));
    console.log("UX_COMPLETED_HIDE "+JSON.stringify({width,...hide}));
    assert.ok(reveal.end-reveal.start>=90&&hide.start-hide.end>=90&&reveal.middle>=3&&hide.middle>=3,"completed section must show intermediate heights in both directions");
    assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
