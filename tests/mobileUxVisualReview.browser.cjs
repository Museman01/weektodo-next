const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let failures=0;
for(const style of ["classic","lagoon","glassClear"])for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)failures++;console.log("UX_TIME_RESIZE_STEP",JSON.stringify({style,reducedMotion,name,actual,wanted,pass}))};
 try{
 await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();
 if(style!=="classic") await welcome.locator('.welcome-style-card[data-style="'+style+'"]').click();
 for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
 const desktop=page.locator(".desktop-planner"),modal=page.locator("#toDoModal"),name="Time draft QA",today=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=today.locator(".new-todo-input"); await entry.fill(name);await entry.press("Enter");await today.getByText(name,{exact:true}).waitFor();const dots=today.locator(".inline-todo-item").filter({hasText:name}).locator(".inline-task-details");await dots.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});await page.waitForTimeout(350);
 const schedule=modal.locator(".task-schedule-summary .task-section-trigger"),trigger=modal.locator("#task-time-field"),manual=modal.locator("#task-time-field-chooser-manual"),chooser=modal.locator("#task-time-field-chooser");
 if(await schedule.isVisible()&&await schedule.getAttribute("aria-expanded")==="false")await schedule.click();await trigger.click();await manual.waitFor();await manual.fill("23:47");await page.waitForTimeout(250);
 check("typed value before resize",await manual.inputValue(),"23:47");
 stage="resize desktop to phone";await page.setViewportSize({width:390,height:840});await page.waitForFunction(()=>document.querySelector("#toDoModal")?.classList.contains("narrow-task"));await page.waitForTimeout(450);
 check("same editor visible desktop",await manual.isVisible(),true);
 if(await manual.isVisible()){check("unapplied time persists desktop",await manual.inputValue(),"23:47");check("hour and minute still selected",await chooser.locator('[role=option][aria-selected=true]').allTextContents(),["23","47"]);check("manual still focused",await manual.evaluate(el=>el===document.activeElement),true);await manual.fill("05:36");}
 stage="resize phone to desktop";await page.setViewportSize({width:1440,height:850});await page.waitForFunction(()=>!document.querySelector("#toDoModal")?.classList.contains("narrow-task"));await page.waitForTimeout(450);
 check("same editor visible return desktop",await manual.isVisible(),true);
 if(await manual.isVisible()){check("unapplied time persists phone",await manual.inputValue(),"05:36");check("manual still focused phone",await manual.evaluate(el=>el===document.activeElement),true);const footer=chooser.locator(".time-footer button");if(await footer.isDisabled())await manual.fill("05:36");await footer.click();await chooser.waitFor({state:"hidden"});check("applied exact time", (await trigger.innerText()).trim(),"05:36");}
 check("no page errors",errors,[]);
 }catch(e){failures++;console.log("UX_TIME_RESIZE_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(failures)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});