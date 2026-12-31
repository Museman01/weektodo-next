const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let fails=0;
for(const style of ["classic","lagoon","glassClear"])for(const [width,height] of [[1440,700],[800,450]]){
 const ctx=await browser.newContext({viewport:{width,height},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();page.setDefaultTimeout(6000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)fails++;console.log("UX_CALENDAR_SCROLL_ANCHOR",JSON.stringify({style,width,height,name,actual,wanted,pass}));};
 try{await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const w=page.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();if(style!=="classic")await w.locator('.welcome-style-card[data-style="'+style+'"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
 const modal=page.locator("#toDoModal"),day=page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input"),title="Calendar anchor scroll check";
 await entry.fill(title);await entry.press("Enter");const dots=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");await dots.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
 const child=modal.locator("#new-sub-task");for(let i=0;i<16;i++){await child.fill("Scroll checkpoint "+i);await child.press("Enter");await modal.locator(".task-subtask-row").filter({hasText:"Scroll checkpoint "+i}).first().waitFor();}
 const body=modal.locator(".modal-body"),trigger=modal.locator('[aria-controls="task-date-popup"]'),popup=modal.locator("#task-date-popup");
 await body.evaluate(el=>el.scrollTop=0);await trigger.click();await popup.waitFor({state:"visible"});
 const dateBefore=await trigger.innerText();stage="scroll modal away from date anchor";
 await body.evaluate(el=>el.scrollTop=el.scrollHeight);await page.waitForTimeout(250);
 const bounds=await trigger.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.closest(".modal-body").getBoundingClientRect();return{off:r.bottom<=b.top||r.top>=b.bottom,top:r.top,bottom:r.bottom,bodyTop:b.top,bodyBottom:b.bottom}});
 check("anchor actually left visible editor",bounds.off,true);
 check("floating calendar dismissed with anchor offscreen",await popup.isVisible(),false);
 check("no date change from scroll",await trigger.innerText(),dateBefore);
 if(await popup.isVisible())await page.keyboard.press("Escape");
 await body.evaluate(el=>el.scrollTop=0);await trigger.click();await popup.waitFor({state:"visible"});check("reopening after scrolling works",await popup.isVisible(),true);
 await page.keyboard.press("Escape");await popup.waitFor({state:"hidden"});check("Escape does not close task",await modal.isVisible(),true);check("all subtasks retained",await modal.locator(".task-subtask-row").count(),16);check("no page errors",errors,[]);
 }catch(e){fails++;console.log("UX_CALENDAR_SCROLL_ERROR",JSON.stringify({style,width,height,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(fails)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});