const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let fails=0;
for(const style of ["classic","lagoon","glassClear"])for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(9000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)fails++;console.log("UX_SUBTASK_RESIZE",JSON.stringify({style,reducedMotion,name,actual,wanted,pass}));};
 try{await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const w=page.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();if(style!=="classic")await w.locator('.welcome-style-card[data-style="'+style+'"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
 const modal=page.locator("#toDoModal"),day=page.locator(".desktop-planner .to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input"),parent="Responsive child draft parent",child="Original child";
 await entry.fill(parent);await entry.press("Enter");const row=day.locator(".inline-todo-item").filter({hasText:parent});await row.waitFor();const dots=row.locator(".inline-task-details");await dots.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
 const draft=modal.locator("#new-sub-task"),add=modal.locator(".task-add-subtask"),edit=modal.locator(".edit-sub-task"),rows=modal.locator(".task-subtask-row");
 const saved=()=>page.evaluate(async()=>{const db=await new Promise((res,rej)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});try{const rows=await new Promise((res,rej)=>{const q=db.transaction("todo_lists").objectStore("todo_lists").getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});return rows.flat().find(t=>t.text==="Responsive child draft parent")?.subTaskList?.map(t=>t.text)||[]}finally{db.close()}});
 const resize=async(w,h)=>{await page.setViewportSize({width:w,height:h});await page.waitForFunction(w=>document.querySelector("#toDoModal")?.classList.contains("narrow-task")===(w<701),w);await page.waitForTimeout(450);};
 const focusId=()=>page.evaluate(()=>document.activeElement?.id||"");
 stage="new desktop draft";await draft.fill("Desktop new child draft");check("desktop draft visible",await draft.isVisible(),true);
 await resize(390,840);const visible=await draft.isVisible();check("new desktop draft remains visible on phone",visible,true);
 check("entry remains focused phone",await focusId(),"new-sub-task");if(!visible)await add.click();
 check("new desktop text retained",await draft.inputValue(),"Desktop new child draft");check("resize did not save",await saved(),[]);
 await draft.press("Escape");await add.waitFor();check("Escape clears only unfinished draft",await saved(),[]);
 stage="new mobile draft";await add.click();await draft.fill(child);await draft.press("Enter");await rows.filter({hasText:child}).waitFor();
 await draft.fill("Mobile new child draft");await resize(1440,850);check("mobile draft remains visible desktop",await draft.isVisible(),true);check("mobile draft retained desktop",await draft.inputValue(),"Mobile new child draft");check("entry remains focused desktop",await focusId(),"new-sub-task");
 await resize(390,840);if(!await draft.isVisible()){check("mobile draft remains visible after roundtrip",false,true);await add.click()}else check("mobile draft remains visible after roundtrip",true,true);
 check("mobile draft retained phone",await draft.inputValue(),"Mobile new child draft");check("draft not implicitly saved",await saved(),[child]);await draft.press("Escape");await add.waitFor();
 stage="existing child editor desktop→phone";await resize(1440,850);await rows.filter({hasText:child}).getByRole("button",{name:"Edit subtask",exact:true}).click();await edit.fill("Unconfirmed edited child");
 await resize(390,840);check("existing child editor remains active phone",await edit.isVisible(),true);check("existing child not implicitly committed",await saved(),[child]);
 if(await edit.isVisible()){check("existing child input preserved",await edit.inputValue(),"Unconfirmed edited child");check("existing child focus retained",await edit.evaluate(e=>document.activeElement===e),true);await edit.press("Escape");}else check("existing child input preserved",null,"Unconfirmed edited child");
 check("no page errors",errors,[]);
 }catch(e){fails++;console.log("UX_SUBTASK_RESIZE_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(fails)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});