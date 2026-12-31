const assert=require("node:assert/strict");
const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const engine=process.env.BROWSER_ENGINE||"chromium";
(async()=>{
 const browser=await (engine==="firefox"?firefox.launch():chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
  const failures=[];
  for(const fault of ["transactionAbort","descriptorWriteFailure"]){
    const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const w=page.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
      await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
      const desktop=page.locator(".desktop-planner");
      const listOf=name=>desktop.locator(".to-do-list-container").filter({has:page.locator(".custom-list-name").getByText(name,{exact:true})});
      async function create(name,task){
        await desktop.locator(".rail-new-list").click();
        const edit=desktop.locator(".custom-todo-input:visible");await edit.fill(name);await edit.press("Enter");await edit.waitFor({state:"hidden"});
        const list=listOf(name);await list.locator(".new-todo-input").fill(task);await list.locator(".new-todo-input").press("Enter");await list.getByText(task,{exact:true}).waitFor();
        return {list,id:(await list.getAttribute("id")).slice(4)};
      }
      const a=await create("Fault target","Target task must survive failed removal"),b=await create("Independent list","Keep independent task");
      await page.evaluate(async({id,fault})=>{
        if(fault==="transactionAbort"){
          const original=IDBObjectStore.prototype.delete;
          IDBObjectStore.prototype.delete=function(key){
            const req=original.call(this,key);
            if(this.name==="todo_lists"&&key===id){
              const tx=this.transaction;
              req.addEventListener("success",()=>queueMicrotask(()=>{try{tx.abort()}catch{}}),{once:true});
            }
            return req;
          };
        }else{
          const original=Storage.prototype.setItem;
          Storage.prototype.setItem=function(key,value){
            if(key==="customTodoListIds"&&!JSON.parse(value).some(list=>list.listId===id))throw Error("Injected metadata write failure");
            return original.call(this,key,value);
          };
        }
      },{id:a.id,fault});
      await a.list.locator(".list-menu-button").click();await a.list.locator('[data-bs-target="#customListRemoveModal"]').click();
      const confirm=page.locator("#customListRemoveModal");await confirm.waitFor({state:"visible"});await confirm.getByRole("button",{name:"Delete",exact:true}).click();await confirm.waitFor({state:"hidden"});
      await page.waitForTimeout(400);
      const reported=await page.locator("#taskCompletionSaveError").isVisible();
      const persisted=await page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")));
      const raw=await page.evaluate(async id=>{
        const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        try{return await new Promise((resolve,reject)=>{const req=db.transaction("todo_lists").objectStore("todo_lists").get(id);req.onsuccess=()=>resolve(req.result?.map(t=>t.text)||null);req.onerror=()=>reject(req.error)})}finally{db.close()}
      },a.id);
      const result={fault,reported,targetVisible:persisted.some(l=>l.listId===a.id),independent:persisted.some(l=>l.listId===b.id),raw,errors};
      if(!reported||!result.targetVisible||!result.independent||raw?.[0]!=="Target task must survive failed removal"||errors.length){failures.push(result);console.error("DELETE ROLLBACK FAILURE",JSON.stringify(result));}
      else{
        await page.reload();await listOf("Fault target").getByText("Target task must survive failed removal",{exact:true}).waitFor();await listOf("Independent list").getByText("Keep independent task",{exact:true}).waitFor();
        console.log("DELETE ROLLBACK PASS",engine,fault);
      }
    }finally{await ctx.close();}
  }
  assert.deepEqual(failures,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
