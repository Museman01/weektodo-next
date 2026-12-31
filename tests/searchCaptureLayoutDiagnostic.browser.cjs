const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let fails=0;
for(const style of ["classic","lagoon","glassClear"])for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(9000);const errors=[];page.on("pageerror",e=>errors.push(e.message));let stage="setup";
 const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)fails++;console.log("UX_SEARCH_CAPTURE_RESIZE",JSON.stringify({style,reducedMotion,name,actual,wanted,pass}));};
 try{await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const w=page.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();if(style!=="classic")await w.locator('.welcome-style-card[data-style="'+style+'"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
 const mobile=page.locator(".phone-planner"),q=page.locator(".quick-add"),search=page.locator(".global-search"),tabs=mobile.locator(".phone-dock-destinations button"),input=search.locator("input"),scope=search.locator(".search-scope"),results=search.getByRole("option");
 await mobile.locator(".phone-add").waitFor();await tabs.nth(0).click();
 for(const title of ["ScopeResizePending","ScopeResizeCompleted"]){await mobile.locator(".phone-add").click();await q.locator("#quick-add-title").fill(title);await q.locator(".quick-add-submit").click();await q.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();}
 await mobile.getByRole("checkbox",{name:"Toggle completion for ScopeResizeCompleted"}).click();await mobile.locator(".phone-completed summary").waitFor();const undo=page.locator(".task-undo-notice .task-undo-close");if(await undo.isVisible())await undo.click();
 await tabs.nth(2).click();await mobile.locator(".phone-new-list").click();await mobile.locator("#phone-draft").fill("ScopeResizeList");await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
 await tabs.nth(0).click();stage="mobile scoped search";await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();await scope.waitFor();await scope.click();await input.fill("ScopeResize");
 await search.getByRole("button",{name:"All: 2",exact:true}).waitFor();await search.getByRole("button",{name:"Completed: 1",exact:true}).click();check("mobile scoped result",await results.count(),1);
 await page.setViewportSize({width:1440,height:850});await page.waitForFunction(()=>!document.querySelector(".phone-planner"));await page.waitForTimeout(400);
 check("scope remains active desktop",await scope.count()?await scope.getAttribute("aria-pressed"):null,"true");
 check("query retained desktop",await input.inputValue(),"ScopeResize");check("scope result count unchanged desktop",await search.getByRole("button",{name:"All: 2",exact:true}).count(),1);
 check("completion filter retained desktop",await search.getByRole("button",{name:"Completed: 1",exact:true}).getAttribute("aria-pressed"),"true");
 await page.setViewportSize({width:390,height:840});await mobile.waitFor();await page.waitForTimeout(400);
 check("scope remains active phone",await scope.getAttribute("aria-pressed"),"true");check("scope result count unchanged phone",await search.getByRole("button",{name:"All: 2",exact:true}).count(),1);
 check("same completed result after roundtrip",await results.first().locator("strong").innerText(),"ScopeResizeCompleted");await search.locator(".search-close").click();await search.waitFor({state:"hidden"});
 stage="quick capture unfinished time";await mobile.locator(".phone-add").click();const title=q.locator("#quick-add-title");await title.fill("QuickResizeDraft");
 await q.locator(".quick-add-chip").nth(1).locator("button").first().click();const time=q.locator("#quick-add-time-editor-manual");await time.fill("17:4");check("time editor open",await time.isVisible(),true);
 await page.setViewportSize({width:1440,height:850});await page.waitForFunction(()=>!document.querySelector(".phone-planner"));await page.waitForTimeout(300);
 check("quick title desktop",await title.inputValue(),"QuickResizeDraft");check("unconfirmed time desktop",await time.inputValue(),"17:4");
 await page.setViewportSize({width:390,height:840});await mobile.waitFor();await page.waitForTimeout(300);check("quick title phone",await title.inputValue(),"QuickResizeDraft");check("unconfirmed time phone",await time.inputValue(),"17:4");
 await page.keyboard.press("Escape");await time.waitFor({state:"hidden"});check("Escape cancels only nested editor",await q.isVisible(),true);check("draft remains after Escape",await title.inputValue(),"QuickResizeDraft");
 await q.locator(".quick-add-close").click();await q.waitFor({state:"hidden"});check("abandoned draft not saved",await mobile.getByText("QuickResizeDraft",{exact:true}).count(),0);check("no page errors",errors,[]);
 }catch(e){fails++;console.log("UX_SEARCH_CAPTURE_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(fails)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});