const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  const failures=[];
  for(const action of ["Complete All","Reorder"]){
    const context=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
      const desktop=page.locator(".desktop-planner"),listOf=p=>p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".custom-list-name").getByText("Bulk safety scratch",{exact:true})});
      await desktop.locator(".rail-new-list").click();
      const edit=desktop.locator(".custom-todo-input:visible");await edit.fill("Bulk safety scratch");await edit.press("Enter");await edit.waitFor({state:"hidden"});
      const list=listOf(page);
      async function add(list,title){const entry=list.locator(".new-todo-input");await entry.fill(title);await entry.press("Enter");await list.getByText(title,{exact:true}).waitFor();}
      await add(list,"Visible alpha");await add(list,"Visible beta");
      const id=(await list.getAttribute("id")).slice(4);
      const other=await context.newPage();await other.goto(page.url());const remoteList=listOf(other);await remoteList.getByText("Visible beta",{exact:true}).waitFor();await add(remoteList,"Unseen addition");
      await other.close();await page.bringToFront();assert.equal(await list.getByText("Unseen addition",{exact:true}).count(),0,"first page is intentionally stale");
      await list.locator(".list-menu-button").click();await list.locator(".dropdown-menu").getByText(action,{exact:true}).click();
      await page.waitForTimeout(400);
      const rows=await page.evaluate(async id=>{
        const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        try{return await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);r.onsuccess=()=>resolve((r.result||[]).map(t=>({text:t.text,checked:!!t.checked})));r.onerror=()=>reject(r.error)})}finally{db.close()}
      },id);
      const result={action,rows,errors};const visible=rows.filter(t=>t.text.startsWith("Visible"));
      const okay=rows.length===3&&visible.length===2&&rows.some(t=>t.text==="Unseen addition"&&!t.checked)&&visible.every(t=>t.checked===(action==="Complete All"))&&!errors.length;
      if(!okay){failures.push(result);console.error("BULK SAFETY FAILURE",JSON.stringify(result));}
      else {await page.reload();await list.getByText("Unseen addition",{exact:true}).waitFor();console.log("BULK SAFETY PASS",engine,action);}
    }finally{await context.close();}
  }
  assert.deepEqual(failures,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
