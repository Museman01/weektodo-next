const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let failures=0;
for(const style of ["classic","lagoon","glassClear"])for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)failures++;console.log("UX_CALENDAR_RESIZE_STEP",JSON.stringify({style,reducedMotion,name,actual,wanted,pass}))};
 try{
 await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();
 if(style!=="classic") await welcome.locator('.welcome-style-card[data-style="'+style+'"]').click();
 for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
 const desktop=page.locator(".desktop-planner"),modal=page.locator("#toDoModal"),name="Time draft QA",today=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=today.locator(".new-todo-input"); await entry.fill(name);await entry.press("Enter");await today.getByText(name,{exact:true}).waitFor();const dots=today.locator(".inline-todo-item").filter({hasText:name}).locator(".inline-task-details");await dots.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});await page.waitForTimeout(350);
 const calendar=modal.locator("#task-date-popup"),trigger=modal.locator(".todo-list-selector .planner-date-trigger");
 await trigger.click();await calendar.waitFor({state:"visible"});const next=calendar.getByRole("button",{name:"Next period"});await next.click();await page.waitForTimeout(250);
 const month=await calendar.locator(".planner-date-heading").innerText(),day=calendar.locator(".planner-date-grid button[tabindex='0']:not(:disabled)");await day.focus();const dayValue=await day.getAttribute("data-day");
 check("calendar target exists",Boolean(dayValue),true);
 stage="resize desktop to phone";await page.setViewportSize({width:390,height:840});await page.waitForFunction(()=>document.querySelector("#toDoModal")?.classList.contains("narrow-task"));await page.waitForTimeout(450);
 check("calendar stays open phone",await calendar.isVisible(),true);
 if(await calendar.isVisible()){check("same month remains",await calendar.locator(".planner-date-heading").innerText(),month);check("focused date remains",await page.evaluate(()=>document.activeElement?.dataset.day),dayValue);}
 stage="resize phone to desktop";await page.setViewportSize({width:1440,height:850});await page.waitForFunction(()=>!document.querySelector("#toDoModal")?.classList.contains("narrow-task"));await page.waitForTimeout(450);
 check("calendar stays open desktop",await calendar.isVisible(),true);
 if(await calendar.isVisible()){check("same month remains desktop",await calendar.locator(".planner-date-heading").innerText(),month);check("focused date remains desktop",await page.evaluate(()=>document.activeElement?.dataset.day),dayValue);await page.keyboard.press("Escape");await calendar.waitFor({state:"hidden"});check("Escape closes calendar only",await modal.isVisible(),true);}
 check("no page errors",errors,[]);
 }catch(e){failures++;console.log("UX_CALENDAR_RESIZE_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(failures)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});