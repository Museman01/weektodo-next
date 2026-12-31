/* Disposable task data only: clear failures and stale-list rejection. */
const assert = require("node:assert/strict");
async function reviewClearListSafety(browser, engine) {
  const failures=[];
  for(const scenario of ["customAbort","datedAbort","staleDeletedList"]){
    const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const w=page.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
      await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
      const desktop=page.locator(".desktop-planner");
      const listOf=(p,name)=>p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".custom-list-name").getByText(name,{exact:true})});
      async function create(name,task){
        await desktop.locator(".rail-new-list").click();
        const edit=desktop.locator(".custom-todo-input:visible");await edit.fill(name);await edit.press("Enter");await edit.waitFor({state:"hidden"});
        const list=listOf(page,name);await add(list,task);
        return list;
      }
      async function add(list,task){const input=list.locator(".new-todo-input");await input.fill(task);await input.press("Enter");await list.getByText(task,{exact:true}).waitFor();}
      async function raw(id){
        return page.evaluate(async id=>{
          const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
          try{return await new Promise((resolve,reject)=>{const req=db.transaction("todo_lists").objectStore("todo_lists").get(id);req.onsuccess=()=>resolve(req.result?.map(t=>t.text)||null);req.onerror=()=>reject(req.error)})}finally{db.close()}
        },id)
      }
      const keep=await create("Independent clear list","Keep independent clear task");
      const title="Task must survive failed clear";
      let target;
      if(scenario==="datedAbort"){target=desktop.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});await add(target,title);}
      else target=await create("Clear review target",title);
      const id=(await target.getAttribute("id")).slice(4);
      const menu=target.locator(".list-menu-button");await menu.click();await target.locator('[data-bs-target="#clearListModal"]').click();
      const confirm=page.locator("#clearListModal");await confirm.waitFor({state:"visible"});
      if(scenario==="staleDeletedList"){
        const other=await ctx.newPage();await other.goto(page.url());const row=listOf(other,"Clear review target");await row.waitFor();
        await row.locator(".list-menu-button").click();await row.locator('[data-bs-target="#customListRemoveModal"]').click();
        const oc=other.locator("#customListRemoveModal");await oc.getByRole("button",{name:"Delete",exact:true}).click();await oc.waitFor({state:"hidden"});await row.waitFor({state:"detached"});
        await other.close();await page.bringToFront();
        assert.equal(await raw(id),null);
      }else{
        await page.evaluate(id=>{
          const original=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=function(rows,key){
            const req=original.call(this,rows,key);
            if(this.name==="todo_lists"&&key===id&&Array.isArray(rows)&&rows.length===0){
              const tx=this.transaction;
              req.addEventListener("success",()=>queueMicrotask(()=>{try{tx.abort()}catch{}}),{once:true});
            }
            return req;
          };
        },id);
      }
      await confirm.getByRole("button",{name:"Clear",exact:true}).click();await confirm.waitFor({state:"hidden"});
      await page.waitForTimeout(500);
      const reported=await page.locator("#taskCompletionSaveError").isVisible();
      const result={scenario,reported,visible:await target.getByText(title,{exact:true}).isVisible(),raw:await raw(id),independent:await keep.getByText("Keep independent clear task",{exact:true}).isVisible(),errors};
      const okay=reported&&result.independent&&!errors.length&&(scenario==="staleDeletedList"?result.raw===null:result.visible&&result.raw?.includes(title));
      if(!okay){failures.push(result);console.error("CLEAR LIST SAFETY FAILURE",JSON.stringify(result));}
      else{
        await page.reload();await keep.getByText("Keep independent clear task",{exact:true}).waitFor();
        if(scenario!=="staleDeletedList"){
          await target.getByText(title,{exact:true}).waitFor();
          // Retry after reload removes the injected fault and must clear only
          // the chosen list, durably and without impacting the independent one.
          await target.locator(".list-menu-button").click();
          await target.locator('[data-bs-target="#clearListModal"]').click();
          await confirm.getByRole("button",{name:"Clear",exact:true}).click();
          await confirm.waitFor({state:"hidden"});
          await target.getByText(title,{exact:true}).waitFor({state:"detached"});
          await page.reload();await keep.getByText("Keep independent clear task",{exact:true}).waitFor();
          assert.deepEqual(await raw(id),[]);
          assert.equal(await target.getByText(title,{exact:true}).count(),0);
        }else assert.equal(await target.count(),0);
        console.log("CLEAR LIST SAFETY PASS",engine,scenario);
      }
    }finally{await ctx.close();}
  }
  assert.deepEqual(failures,[]);
}
module.exports = { reviewClearListSafety };
