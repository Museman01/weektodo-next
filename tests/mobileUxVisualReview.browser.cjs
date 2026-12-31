const assert = require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  for(const reducedMotion of ["no-preference","reduce"]){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion});
   try{
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator('.welcome-style-card[data-style="glassClear"]').click();
    for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const desktop=page.locator(".desktop-planner"),day=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")}),detail=page.locator("#toDoModal");
    const manager=page.locator("#RecurrentEventsModal"),confirm=page.locator("#removeReModal"),editorConfirm=page.locator("#removeReModalToDoDetails");
    async function openEditor(title){
      const trigger=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
      await trigger.focus();await page.keyboard.press("Enter");await detail.waitFor({state:"visible"});
      await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
    }
    async function create(title){
      const input=day.locator(".new-todo-input");await input.fill(title);await input.press("Enter");await day.getByText(title,{exact:true}).waitFor();
      await openEditor(title);
      await detail.locator("#reDropDown").click();
      const panel=detail.locator(".repeating-event-dropdown.show");await panel.waitFor();
      await panel.locator("#task-repeat-frequency").click();await panel.getByRole("option",{name:"Daily",exact:true}).click();
      await panel.getByRole("button",{name:"Done",exact:true}).click();await panel.waitFor({state:"hidden"});
      await detail.locator(".task-details-close").click();await detail.waitFor({state:"hidden"});
    }
    const target="Daily target review",survivor="Daily survivor review";
    await create(target);await create(survivor);
    const managerTrigger=desktop.locator('.side-bar [data-bs-target="#RecurrentEventsModal"]');
    await managerTrigger.click();await manager.waitFor();await manager.getByText(target,{exact:true}).waitFor();await manager.getByText(survivor,{exact:true}).waitFor();
    const row=manager.locator("tr").filter({hasText:target});
    async function showConfirm(){
      await row.locator(".bi-trash").click();await confirm.waitFor({state:"visible"});
      await page.waitForFunction(el=>document.activeElement===el,await confirm.getByRole("button",{name:"Cancel",exact:true}).elementHandle(),{timeout:3000});
      assert.ok(await manager.isHidden(),"manager must be hidden while its confirmation is open");
      assert.ok(await page.evaluate(()=>document.body.classList.contains("modal-open")),"confirmation must retain modal body lock");
      assert.equal(await page.locator(".modal-backdrop.show").count(),1);
    }
    async function returned(){
      await confirm.waitFor({state:"hidden"});await manager.waitFor({state:"visible"});
      await page.waitForFunction(()=>document.querySelector("#RecurrentEventsModal")?.contains(document.activeElement));
      assert.ok(await page.evaluate(()=>document.body.classList.contains("modal-open")),"return to manager must retain modal body lock");
      assert.equal(await page.locator(".modal-backdrop.show").count(),1);
    }
    await showConfirm();await page.keyboard.press("Escape");await returned();await row.getByText(target,{exact:true}).waitFor();
    await showConfirm();await page.keyboard.press("Enter");await returned();await row.getByText(target,{exact:true}).waitFor();
    await showConfirm();await confirm.getByRole("button",{name:"Delete",exact:true}).click();await returned();
    await row.waitFor({state:"detached"});await manager.getByText(survivor,{exact:true}).waitFor();
    await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
    await page.reload();await managerTrigger.click();await manager.waitFor();
    await manager.getByText(survivor,{exact:true}).waitFor();assert.equal(await manager.getByText(target,{exact:true}).count(),0);
    await manager.locator(".recurring-close").click();await manager.waitFor({state:"hidden"});
    // The other recurring confirmation is reached through the task inspector.
    await openEditor(survivor);await detail.locator("#btnTaskOptionMenu").click();
    await detail.getByRole("menuitem",{name:"Delete All",exact:true}).click();await editorConfirm.waitFor({state:"visible"});
    await editorConfirm.getByRole("button",{name:"Cancel",exact:true}).click();await editorConfirm.waitFor({state:"hidden"});
    await detail.waitFor({state:"visible"});await detail.locator("#task-title-field").waitFor();
    assert.equal(await detail.locator("#task-title-field").inputValue(),survivor);
    await detail.locator("#btnTaskOptionMenu").click();await detail.getByRole("menuitem",{name:"Delete All",exact:true}).click();await editorConfirm.waitFor({state:"visible"});
    await editorConfirm.getByRole("button",{name:"Delete",exact:true}).click();await editorConfirm.waitFor({state:"hidden"});
    await managerTrigger.click();await manager.waitFor();await manager.locator(".recurring-empty").waitFor();
    assert.deepEqual(errors,[]);
    console.log("RECURRING CONFIRMATION PASS",engine,reducedMotion);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
