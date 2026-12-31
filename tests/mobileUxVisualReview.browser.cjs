const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  const failures=[];
  for(const scenario of ["doubleConfirm","cancelThenConfirm","externalList"]){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    const page=await ctx.newPage();await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const listOf=(p,name)=>p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".custom-list-name").getByText(name,{exact:true})});
    async function create(p,name,task){
     const desktop=p.locator(".desktop-planner");
     await desktop.locator(".rail-new-list").click();
     const editor=desktop.locator(".custom-todo-input:visible");await editor.fill(name);await editor.press("Enter");await editor.waitFor({state:"hidden"});
     const list=listOf(p,name);await list.waitFor();await list.locator(".new-todo-input").fill(task);await list.locator(".new-todo-input").press("Enter");await list.getByText(task,{exact:true}).waitFor();
     return {list,id:(await list.getAttribute("id")).slice(4)};
    }
    const target=await create(page,"Target for review","Target synthetic task");
    const keep=await create(page,"Other list to keep","Independent synthetic task");
    let external;
    if(scenario==="externalList"){
      const other=await ctx.newPage();await other.goto(page.url());await listOf(other,"Target for review").waitFor();
      external=await create(other,"External list to keep","External synthetic task");
      await other.close();
    }
    await target.list.locator(".list-menu-button").click();
    await target.list.locator('[data-bs-target="#customListRemoveModal"]').click();
    const confirm=page.locator("#customListRemoveModal");await confirm.waitFor({state:"visible"});await page.waitForTimeout(400);
    if(scenario==="doubleConfirm"||scenario==="cancelThenConfirm"){
      await confirm.evaluate((el,scenario)=>{
       const buttons=el.querySelectorAll(".modal-footer button");
       buttons[scenario==="doubleConfirm"?1:0].click();
       buttons[1].click();
      },scenario);
    }else await confirm.locator(".modal-footer button").last().click();
    await confirm.waitFor({state:"hidden"});await page.waitForTimeout(150);
    const persisted=await page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")));
    const ids=persisted.map(l=>l.listId);
    const result={scenario,kept:ids.includes(keep.id),external:external?ids.includes(external.id):true,target:ids.includes(target.id)};
    const expected={scenario,kept:true,external:true,target:scenario==="cancelThenConfirm"};
    if(JSON.stringify(result)!==JSON.stringify(expected)){failures.push(result);console.error("DELETE SAFETY FAILURE",JSON.stringify(result));}
    else{
     await page.reload();await listOf(page,"Other list to keep").getByText("Independent synthetic task",{exact:true}).waitFor();
     if(external)await listOf(page,"External list to keep").getByText("External synthetic task",{exact:true}).waitFor();
     if(scenario==="cancelThenConfirm")await listOf(page,"Target for review").getByText("Target synthetic task",{exact:true}).waitFor();
     console.log("DELETE SAFETY PASS",engine,scenario);
    }
   } finally {await ctx.close();}
  }
  assert.deepEqual(failures,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
