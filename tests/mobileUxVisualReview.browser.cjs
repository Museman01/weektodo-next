const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try {
  const failures=[];
  for(const theme of ["classic","glassClear"]){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
   try {
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");
    await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.locator('.welcome-style-card[data-style="'+theme+'"]').click();
    for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const desktop=page.locator(".desktop-planner"),rail=desktop.locator(".side-bar"),settings=page.locator("#configModal");
    await rail.locator(".rail-new-list").click();
    const editor=desktop.locator(".custom-todo-input:visible");
    await editor.fill("Safe Review List");await editor.press("Enter");await editor.waitFor({state:"hidden"});
    const list=desktop.locator(".to-do-list-container").filter({has:page.locator(".custom-list-name").getByText("Safe Review List",{exact:true})});
    await list.locator(".new-todo-input").fill("Keep this synthetic task");await list.locator(".new-todo-input").press("Enter");await list.getByText("Keep this synthetic task",{exact:true}).waitFor();
    const listMenu=list.locator(".list-menu-button");
    async function check(id,title,action,open){
     await open();
     const dialog=page.locator("#"+id);
     await dialog.waitFor({state:"visible"});await page.waitForTimeout(500);
     const cancel=dialog.getByRole("button",{name:"Cancel",exact:true});
     const accessible=await page.getByRole("dialog",{name:title,exact:true}).count();
     const focus=await cancel.evaluate(el=>document.activeElement===el);
     const desc=await dialog.evaluate(el=>{const id=el.getAttribute("aria-describedby");return !!id&&!!document.getElementById(id)?.textContent.trim();});
     const issue={theme,id,accessible,focus,desc};
     if(accessible!==1||!focus||!desc) {failures.push(issue);console.error("CONFIRMATION ISSUE",JSON.stringify(issue));}
     else console.log("Confirmation initially focuses Cancel with correct accessible label",engine,theme,id);
     // Cancel by the safe default keyboard action when focus is correct;
     // otherwise use the Cancel button so the baseline cannot mutate even synthetic tasks.
     if(focus)await page.keyboard.press("Enter");else await cancel.click();
     await dialog.waitFor({state:"hidden"});
     if(id!=="clearDataModal"){
      const restored=await listMenu.evaluate(el=>document.activeElement===el);
      if(!restored){failures.push({theme,id,restored});console.error("CONFIRMATION FOCUS NOT RESTORED",theme,id);}
     }
     await list.getByText("Keep this synthetic task",{exact:true}).waitFor();
    }
    await check("clearListModal","Clear List","Clear",async()=>{await listMenu.click();console.log("List menu",await list.locator(".dropdown-menu").innerText());await list.locator('[data-bs-target="#clearListModal"]').click();});
    await check("customListRemoveModal","Delete List","Delete",async()=>{await listMenu.click();console.log("List menu",await list.locator(".dropdown-menu").innerText());await list.locator('[data-bs-target="#customListRemoveModal"]').click();});
    await check("clearDataModal","Clear data","Clear data",async()=>{await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-data-tab").click();await settings.locator("#clear-data-btn").click();});
    await page.reload();await list.getByText("Keep this synthetic task",{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
   } finally {await ctx.close();}
  }
  assert.deepEqual(failures,[]);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
