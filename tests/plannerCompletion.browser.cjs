const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    for(const reducedMotion of ["reduce","no-preference"]) {
      const context=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion});
      const page=await context.newPage(), errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const welcome=page.locator("#welcomeModal");
      await welcome.getByRole("button",{name:/Next/}).waitFor();
      for(let n=0;n<3;n++) await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();
      await welcome.waitFor({state:"hidden"});
      const mobile=page.locator(".phone-planner"), form=page.locator(".quick-add");
      for(const title of ["CompletionFirst","CompletionSecond","CompletionThird"]) {
        await mobile.locator(".phone-add").click();
        await form.locator("#quick-add-title").fill(title);
        await form.locator(".quick-add-submit").click();
        await form.waitFor({state:"hidden"});
        await mobile.getByText(title,{exact:true}).waitFor();
      }
      if(reducedMotion==="no-preference"){
        const firstTask=mobile.locator(".phone-task:not([inert])").filter({hasText:"CompletionFirst"});
        await firstTask.locator("input[data-completion-index]").tap();
        const immediateUndo=page.locator(".task-undo-notice .task-undo-apply:not(.task-undo-apply--spacer)");
        await immediateUndo.waitFor({state:"visible"});
        await page.evaluate(()=>{
          window.__completionUndoFrames=[];
          const until=performance.now()+550;
          const sample=()=>{
            window.__completionUndoFrames.push([...document.querySelectorAll(".phone-task")].filter(row=>row.querySelector(".task-title-ink")?.textContent==="CompletionFirst").map(row=>{
              const style=getComputedStyle(row);return {visible:style.visibility!=="hidden",opacity:Number(style.opacity),inert:row.inert};
            }));
            if(performance.now()<until)requestAnimationFrame(sample);
          };requestAnimationFrame(sample);
        });
        const hit=await immediateUndo.boundingBox(),undoPoint={x:hit.x+hit.width/2,y:hit.y+hit.height/2};
        if(await immediateUndo.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),undoPoint))await page.touchscreen.tap(undoPoint.x,undoPoint.y);
        else await immediateUndo.tap();
        await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
        assert.equal(await page.locator(".week-completion-fx").count(),0,"completed cue must not remain after successful Undo");
        await page.waitForTimeout(650);
        const reversal=await page.evaluate(()=>window.__completionUndoFrames);
        assert.ok(reversal.every(rows=>rows.filter(row=>row.visible&&row.opacity>.025).length<=1),"quick completion undo must not paint checked and unchecked copies together");
        assert.equal(await firstTask.locator("input[data-completion-index]").isChecked(),false);
        assert.equal(await mobile.locator(".phone-task:not([inert])").filter({hasText:"CompletionSecond"}).locator("input[data-completion-index]").isChecked(),false);
        await page.locator(".task-undo-notice .task-undo-close").tap();
        console.log("Immediate completion undo hides obsolete checked row and restores exact unchecked task.");
        const rows=mobile.locator(".phone-tasks > .phone-task-list .phone-task");
        const first=rows.first(),second=rows.nth(1);
        const firstName=await first.locator(".task-title-ink").innerText();
        const nextName=await second.locator(".task-title-ink").innerText();
        const tap=await first.locator(".phone-check input").boundingBox();
        const x=tap.x+tap.width/2,y=tap.y+tap.height/2;
        await page.evaluate(name=>{
          const row=[...document.querySelectorAll(".phone-task")].find(r=>r.querySelector(".task-title-ink")?.textContent===name);
          window.__completionMotion={start:row.getBoundingClientRect().top,frames:[],active:true};
          const track=window.__completionMotion;
          const frame=()=>{
            if(!track.active)return;
            const style=getComputedStyle(row);
            track.frames.push({y:row.getBoundingClientRect().top,moving:row.classList.contains("week-row-move"),property:style.transitionProperty,timing:style.transitionTimingFunction});
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        },nextName);
        await page.touchscreen.tap(x,y);
        await page.waitForFunction(()=>document.querySelector(".phone-task.week-row-move"));
        // A genuine second tap at the original checkbox location must not
        // silently check whichever different row is passing beneath it.
        await page.touchscreen.tap(x,y);
        await page.waitForFunction(()=>!document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active,.task-title-ink--sweeping"));
        const trace=await page.evaluate(()=>{
          const t=window.__completionMotion;t.active=false;return {start:t.start,frames:t.frames};
        });
        const final=await mobile.locator(".phone-task").filter({hasText:nextName}).evaluate(el=>el.getBoundingClientRect().top);
        const moving=trace.frames.filter(f=>f.moving&&f.property.split(",").map(x=>x.trim()).includes("transform")&&f.timing.includes("linear"));
        const intermediate=new Set(moving.filter(f=>f.y>final+1&&f.y<trace.start-1).map(f=>Math.round(f.y)));
        console.log("Mobile completion linear motion",JSON.stringify({start:trace.start,final,movingFrames:moving.length,intermediateFrames:intermediate.size}));
        assert.ok(final<trace.start-20&&intermediate.size>=3,"expected real intermediate linear movement, not a snap");
        assert.equal(await rows.count(),2);
        assert.ok(!(await mobile.locator(".phone-task").filter({hasText:nextName}).locator(".phone-check input").isChecked()));
        const completed=mobile.locator(".phone-completed");
        await completed.locator("summary").click();
        const checked=completed.locator(".phone-task").filter({hasText:firstName}).locator(".phone-check input");
        await checked.waitFor({state:"visible"});assert.ok(await checked.isChecked());
        const undo=page.locator(".task-undo-notice .task-undo-apply");
        await undo.click();
        await mobile.locator(".phone-tasks > .phone-task-list").getByText(firstName,{exact:true}).waitFor();
        await page.waitForFunction(()=>!document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active"));
        assert.equal(await rows.count(),3);
        const close=page.locator(".task-undo-notice .task-undo-close");
        if(await close.isVisible())await close.click();
        console.log("Repeated real tap during completion motion does not complete the adjacent task; explicit Undo restores it.");
        // The final pending row can move the archive header under its old
        // checkbox, outside either row list's existing click guard.
        await rows.first().locator(".phone-check input").tap();
        await page.waitForFunction(()=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===2&&!document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active,.task-title-ink--sweeping"));
        if(await completed.locator("summary").getAttribute("aria-expanded")==="false")await completed.locator("summary").tap();
        await page.waitForFunction(()=>document.querySelector(".phone-completed")?.open&&!document.querySelector(".phone-completed-panel-enter-active"));
        if(await close.isVisible())await close.tap();
        const boundary=rows.last().locator(".phone-check input"),box=await boundary.boundingBox(),point={x:box.x+box.width/2,y:box.y+box.height/2};
        await page.touchscreen.tap(point.x,point.y);
        await page.waitForFunction(({x,y})=>document.elementFromPoint(x,y)?.closest("summary")&&document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active"),point);
        await page.touchscreen.tap(point.x,point.y);
        await page.waitForFunction(()=>!document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active,.task-title-ink--sweeping"));
        assert.equal(await completed.locator("summary").getAttribute("aria-expanded"),"true","repeat tap must not collapse archive while it moves beneath checkbox");
        assert.equal(await rows.count(),1);
        await completed.locator("summary").tap();
        await page.waitForFunction(()=>!document.querySelector(".phone-completed")?.open);
        await completed.locator("summary").focus();await page.keyboard.press("Enter");
        await page.waitForFunction(()=>document.querySelector(".phone-completed")?.open&&!document.querySelector(".phone-completed-panel-enter-active"));
        for(let i=0;i<2;i++){
          await completed.locator("input[data-completion-index]").first().focus();await page.keyboard.press("Space");
          await page.waitForFunction(n=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===n&&!document.querySelector(".phone-task.week-row-move,.phone-task.week-row-leave-active,.task-title-ink--sweeping"),i+2);
        }
        await completed.waitFor({state:"detached"});
        if(await close.isVisible())await close.tap();
        console.log("Repeated touch at the pending/archive boundary cannot collapse moving disclosure; ordinary touch and keyboard work after movement.");
      }
      if(reducedMotion==="reduce"){
        const notice=page.locator(".task-undo-notice:visible"),toggle=mobile.locator(".phone-dock-toggle");
        const undo=notice.locator(".task-undo-apply"),close=notice.locator(".task-undo-close");
        const first=mobile.getByRole("checkbox",{name:"Toggle completion for CompletionFirst",exact:true});
        for(const collapsed of [false,true]){
          await page.setViewportSize({width:280,height:660});
          if((await toggle.getAttribute("aria-expanded")==="false")!==collapsed)await toggle.click();
          await first.focus();await page.keyboard.press("Space");await notice.waitFor();
          const geometry=await notice.evaluate(el=>{
            const b=el.getBoundingClientRect(),dock=document.querySelector(".phone-bottom").getBoundingClientRect();
            return {aboveDock:b.bottom<=dock.top,inside:b.left>=0&&b.right<=innerWidth,targets:[...el.querySelectorAll("button")].every(n=>n.getBoundingClientRect().width>=44&&n.getBoundingClientRect().height>=44)};
          });
          console.log("Mobile list undo",collapsed,JSON.stringify(geometry));
          assert.ok(geometry.aboveDock&&geometry.inside&&geometry.targets,JSON.stringify(geometry));
          await undo.tap();await notice.getByText("Undone",{exact:true}).waitFor();
          await close.tap();await notice.waitFor({state:"hidden"});
          await first.waitFor();assert.equal(await first.isChecked(),false);
        }
        if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
        await page.setViewportSize({width:320,height:800});
        await mobile.locator(".phone-task-detail").filter({hasText:"CompletionFirst"}).tap();
        const modal=page.locator("#toDoModal"),check=modal.locator("#todo-header");
        await modal.waitFor({state:"visible"});
        async function verifyDetailNotice(label){
          await modal.locator(".modal-content > .task-undo-notice").waitFor();
          const geometry=await modal.evaluate(el=>{
            const box=s=>el.querySelector(s).getBoundingClientRect(),n=box(".task-undo-notice"),b=box(".modal-body"),m=el.getBoundingClientRect();
            return {within:n.left>=m.left&&n.right<=m.right&&n.top>=m.top&&n.bottom<=m.bottom+1,
              bodySeparate:b.bottom<=n.top+1,bodyHeight:b.height,visibleBottom:m.bottom,noticeBottom:n.bottom,
              contentBottom:box(".modal-content").bottom,position:getComputedStyle(el.querySelector(".task-undo-notice")).position,transform:getComputedStyle(el.querySelector(".task-undo-notice")).transform,
              hits:[...el.querySelectorAll(".task-undo-notice button")].every(n=>n.getBoundingClientRect().width>=44&&n.getBoundingClientRect().height>=44)};
          });
          console.log("Mobile detail undo",label,JSON.stringify(geometry));
          assert.ok(geometry.within&&geometry.bodySeparate&&geometry.bodyHeight>=45&&geometry.hits,JSON.stringify(geometry));
        }
        for(const [width,height] of [[280,660],[320,800],[390,840],[667,375]]){
          await page.setViewportSize({width,height});
          await check.focus();await page.keyboard.press("Space");
          await page.waitForFunction(()=>document.querySelector("#todo-header")?.checked);
          await verifyDetailNotice(width);
          await undo.tap();await notice.getByText("Undone",{exact:true}).waitFor();
          await page.waitForFunction(()=>!document.querySelector("#todo-header").checked);
          await close.tap();await notice.waitFor({state:"hidden"});
          assert.ok(await modal.isVisible());
        }
        await page.setViewportSize({width:320,height:800});
        await check.focus();await page.keyboard.press("Space");
        await modal.locator(".modal-content > .task-undo-notice").waitFor();
        await page.evaluate(()=>{
          const vv=window.visualViewport;
          for(const [key,value] of Object.entries({height:252,offsetTop:38,scale:1}))Object.defineProperty(vv,key,{configurable:true,value});
          vv.dispatchEvent(new Event("resize"));
        });
        await page.waitForFunction(()=>Math.abs(document.querySelector("#toDoModal").getBoundingClientRect().bottom-290)<=2);
        await verifyDetailNotice("shifted 252px visual viewport (simulated keyboard)");
        await undo.tap();await notice.getByText("Undone",{exact:true}).waitFor();
        await page.waitForFunction(()=>!document.querySelector("#todo-header").checked);
        await close.tap();await notice.waitFor({state:"hidden"});
        await page.evaluate(()=>{const vv=window.visualViewport;for(const k of ["height","offsetTop","scale"])delete vv[k];vv.dispatchEvent(new Event("resize"));});
        await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
        await page.setViewportSize({width:390,height:840});
        assert.equal(await first.isChecked(),false);
      }
      const pending=mobile.locator(".phone-tasks > .phone-task-list input[data-completion-index]");
      const completed=mobile.locator(".phone-completed");
      const summary=completed.locator("summary");
      async function focusEquals(locator) {
        await locator.waitFor({state:"visible"});
        const handle=await locator.elementHandle();
        await page.waitForFunction(el=>document.activeElement===el,handle);
      }
      const order=await pending.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("aria-label")));
      assert.equal(order.length,3);
      await page.keyboard.press("Tab");
      await pending.first().focus();
      for(let i=0;i<3;i++) {
        await focusEquals(mobile.getByRole("checkbox",{name:order[i],exact:true}));
        await page.keyboard.press("Space");
      }
      await focusEquals(summary);
      await page.waitForFunction(()=>document.querySelector(".phone-completed")?.open);
      await page.waitForFunction(()=>document.querySelectorAll(".phone-completed input[data-completion-index]").length===3);
      const animateDisclosure=()=>completed.evaluate(async el=>{
        const summary=el.querySelector("summary"),t=performance.now(),h0=el.getBoundingClientRect().height;
        const frames=[h0];summary.click();
        let inertDuringClose=false;
        do {
          await new Promise(r=>requestAnimationFrame(r));
          frames.push(el.getBoundingClientRect().height);
          if(summary.getAttribute("aria-expanded")==="false"&&el.open&&el.querySelector(".phone-completed-panel[inert]"))
            inertDuringClose=true;
        }while(performance.now()-t<430);
        const min=Math.min(...frames),max=Math.max(...frames);
        return {start:h0,end:frames.at(-1),middle:frames.filter(h=>h>min+1&&h<max-1).length,
          inertDuringClose,open:el.open,rows:el.querySelectorAll(".phone-task").length};
      });
      const collapsed=await animateDisclosure();
      assert.ok(collapsed.start-collapsed.end>=90&&!collapsed.open&&collapsed.rows===0,JSON.stringify(collapsed));
      const revealed=await animateDisclosure();
      assert.ok(revealed.end-revealed.start>=90&&revealed.open&&revealed.rows===3,JSON.stringify(revealed));
      if(reducedMotion==="no-preference"){
        assert.ok(collapsed.middle>=3&&revealed.middle>=3&&collapsed.inertDuringClose,JSON.stringify({collapsed,revealed}));
        // Reopening mid-collapse must not leave inert or duplicate task rows.
        await completed.evaluate(async el=>{
          const button=el.querySelector("summary");button.click();
          await new Promise(resolve=>setTimeout(resolve,55));button.click();
        });
        await page.waitForFunction(()=>{const el=document.querySelector(".phone-completed");return el.open&&el.querySelectorAll(".phone-task").length===3&&!el.querySelector(".phone-completed-panel[inert],.phone-completed-panel-enter-active,.phone-completed-panel-leave-active")});
      }else assert.equal(collapsed.middle+revealed.middle,0,"reduced motion should not animate disclosure height");
      console.log("Completed task disclosure motion",reducedMotion,JSON.stringify({collapsed,revealed}));
      // The summary remains a normal keyboard-operated disclosure.
      await page.keyboard.press("Space");
      await page.waitForFunction(()=>!document.querySelector(".phone-completed")?.open);
      await page.keyboard.press("Enter");
      await page.waitForFunction(()=>document.querySelector(".phone-completed")?.open);
      const done=completed.locator("input[data-completion-index]");
      // The last completed row can remain in the moving list until its
      // linear transition ends. Capture the final order, not a partial DOM.
      await page.waitForFunction(()=>document.querySelectorAll(".phone-completed input[data-completion-index]").length===3);
      const doneOrder=await done.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("aria-label")));
      assert.equal(doneOrder.length,3);
      await done.first().focus();
      for(let i=0;i<3;i++) {
        await focusEquals(completed.getByRole("checkbox",{name:doneOrder[i],exact:true}));
        await page.keyboard.press("Space");
        if(i<2) {
          await page.waitForFunction(n=>document.querySelectorAll(".phone-completed input[data-completion-index]").length===n,2-i);
          assert.ok(await completed.evaluate(el=>el.open),"remaining completed tasks should stay expanded");
        }
      }
      await completed.waitFor({state:"detached"});
      await focusEquals(mobile.locator(".phone-tasks > .phone-task-list").getByRole("checkbox",{name:doneOrder[2],exact:true}));
      assert.equal(await pending.count(),3);
      const id=await page.evaluate(()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");});
      const latest=async()=>page.evaluate(id=>new Promise((resolve,reject)=>{
       const request=indexedDB.open("weekToDo",4);request.onerror=()=>reject(request.error);
       request.onsuccess=()=>{const db=request.result,q=db.transaction("todo_lists").objectStore("todo_lists").get(id);
         q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>{db.close();reject(q.error)};
       }
      }),id);
      for(let i=0;i<30;i++){if((await latest())?.every(t=>!t.checked))break;await page.waitForTimeout(50);}
      assert.ok((await latest()).every(t=>!t.checked));
      await page.evaluate(id=>new Promise((resolve,reject)=>{
        const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
          tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};q.onsuccess=()=>{const list=q.result;list.push({text:"Unseen completion addition",listId:id,checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});store.put(list,id);};
        };
      }),id);
      await mobile.getByRole("checkbox",{name:order[0],exact:true}).focus();await page.keyboard.press("Space");
      await mobile.getByText("Unseen completion addition",{exact:true}).waitFor();
      let stored=await latest();assert.equal(stored.length,4);assert.ok(stored.find(t=>t.text==="CompletionFirst"&&t.checked)||stored.find(t=>order[0].includes(t.text)&&t.checked));
      // A remotely edited target cannot be overwritten by the stale check.
      const staleName="Unseen completion addition";
      await page.evaluate(({id,staleName})=>new Promise((resolve,reject)=>{
        const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
          tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};q.onsuccess=()=>{const list=q.result;list.find(t=>t.text===staleName).text="Remotely changed completion";store.put(list,id);};
        };
      }),{id,staleName});
      const stale=mobile.getByRole("checkbox",{name:new RegExp(staleName)});
      await stale.focus();await page.keyboard.press("Space");await page.locator("#taskCompletionSaveError.show").waitFor();
      await stale.waitFor({state:"visible"});assert.equal(await stale.isChecked(),false);
      stored=await latest();assert.equal(stored.find(t=>t.text==="Remotely changed completion").checked,false);
      await page.reload();await mobile.getByText("Remotely changed completion",{exact:true}).waitFor();
      // Completed tasks remain in the store and search index, but a closed
      // disclosure must not mount all of its hidden rows on the phone.
      await page.evaluate(id=>new Promise((resolve,reject)=>{
        const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
          const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
          tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
          q.onsuccess=()=>{const list=q.result;for(let i=0;i<80;i++)list.push({text:"Archived performance item "+String(i).padStart(2,"0"),listId:id,checked:true,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});store.put(list,id);};
        };
      }),id);
      const archivedTotal=(await latest()).filter(t=>t.checked).length;
      await page.reload();await summary.waitFor({state:"visible"});
      assert.equal(await completed.evaluate(el=>el.open),false);
      assert.equal(await done.count(),0);
      await summary.click();await page.waitForFunction(n=>document.querySelectorAll(".phone-completed input[data-completion-index]").length===n,archivedTotal);
      await summary.click();await page.waitForFunction(()=>document.querySelectorAll(".phone-completed .phone-task").length===0);
      const search=page.locator(".global-search");
      await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-search")}).click();
      await search.locator("input").fill("Archived performance item 79");
      const result=search.getByRole("option").filter({hasText:"Archived performance item 79"});
      const waitForDetailArrival=async trigger=>{
        await page.evaluate(()=>{
          window.__detailArrived=false;
          document.getElementById("toDoModal").addEventListener("shown.bs.modal",()=>{window.__detailArrived=true},{once:true});
        });
        await trigger();
        await page.waitForFunction(()=>window.__detailArrived);
      };
      await waitForDetailArrival(()=>result.click());
      const taskModal=page.locator("#toDoModal");await taskModal.waitFor({state:"visible"});
      assert.ok(await completed.evaluate(el=>el.open));
      await taskModal.locator(".task-details-close").click();await taskModal.waitFor({state:"hidden"});
      const restoredRow=completed.locator(".phone-task-detail").filter({hasText:"Archived performance item 79"});
      await restoredRow.waitFor({state:"visible"});
      assert.ok(await restoredRow.evaluate(el=>el===document.activeElement||el.contains(document.activeElement)));
      assert.equal((await latest()).filter(t=>t.checked).length,archivedTotal);
      await summary.click();await page.waitForFunction(()=>document.querySelectorAll(".phone-completed .phone-task").length===0);
      console.log("Closed disclosure mounts zero hidden archive rows; expanding and searching a completed task retains all "+archivedTotal+" completed records.");
      if(reducedMotion==="no-preference"){
        // Long, variable-height pending list: only the actual far-offscreen
        // rows shorten their movement. Near rows retain the linear animation,
        // and scrolling to the bottom immediately restores their full time.
        await page.evaluate(id=>new Promise((resolve,reject)=>{
          const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
            const db=req.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),q=store.get(id);
            tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error);q.onsuccess=()=>{
              const list=q.result;for(let i=0;i<80;i++)list.push({text:"Motion budget "+String(i).padStart(2,"0")+(i%11===5?" — Longer note for a variable-height task that wraps on the mobile screen.":""),listId:id,checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:i%7===3?"09:30":null,alarm:false,repeatingEvent:null});
              store.put(list,id);
            };
          };
        }),id);
        await page.reload();
        const group=mobile.locator(".phone-tasks > .phone-task-list"),first=group.locator(".phone-task").first(),last=group.locator(".phone-task").last();
        await group.getByText("Motion budget 79",{exact:true}).waitFor({state:"attached"});
        // During ordinary scrolling there must be no observer-driven DOM
        // attributes. They exist only for a bounded completion animation.
        assert.equal(await group.locator("[data-phone-motion-offscreen]").count(),0);
        const beforeHeight=await page.evaluate(()=>document.documentElement.scrollHeight);
        await last.scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        assert.equal(await group.locator("[data-phone-motion-offscreen]").count(),0);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight),beforeHeight);
        await waitForDetailArrival(()=>last.locator(".phone-task-detail").click());await taskModal.waitFor({state:"visible"});
        await taskModal.locator(".task-details-close").click();await taskModal.waitFor({state:"hidden"});
        const firstName=await first.locator(".task-title-ink").innerText(), lastName=await last.locator(".task-title-ink").innerText();
        async function startRecording(){
          await page.evaluate(()=>{
            window.__markedRows=new Set();
            window.__motionObserver?.disconnect();
            window.__motionObserver=new MutationObserver(records=>{
              for(const record of records){
                const row=record.target;
                if(row.hasAttribute("data-phone-motion-offscreen"))window.__markedRows.add(row.querySelector(".task-title-ink")?.textContent);
              }
            });
            window.__motionObserver.observe(document.querySelector(".phone-tasks"),{attributes:true,subtree:true,attributeFilter:["data-phone-motion-offscreen"]});
          });
        }
        await startRecording();
        const count=await group.locator(".phone-task").count();
        await last.locator(".phone-check").tap();
        await page.waitForFunction(()=>window.__markedRows.size>=50);
        let marks=await page.evaluate(()=>[...window.__markedRows]);
        assert.ok(marks.includes(firstName)&&!marks.includes(lastName),JSON.stringify(marks));
        await page.waitForFunction(n=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===n,count-1);
        await page.waitForFunction(()=>document.querySelectorAll(".phone-task[data-phone-motion-offscreen]").length===0);
        const undo=page.locator(".task-undo-notice .task-undo-apply");
        // A fixed Undo notice used to cover the completed disclosure at the
        // maximum page scroll. Check real hit targets, not just visibility.
        const atBottomClear=async(target)=>{
          await page.evaluate(()=>scrollTo(0,document.scrollingElement.scrollHeight));
          await page.waitForFunction(el=>{
            const n=document.querySelector("#app-container > .task-undo-notice");
            const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            return n&&r.bottom<=n.getBoundingClientRect().top-2&&el.contains(hit);
          },await target.elementHandle());
        };
        await atBottomClear(summary);
        await summary.tap();
        await page.waitForFunction(()=>document.querySelector(".phone-completed")?.open);
        await page.waitForFunction(()=>!document.querySelector(".phone-completed-panel-enter-active"));
        await atBottomClear(completed.locator(".phone-task-detail").last());
        await summary.scrollIntoViewIfNeeded();await summary.tap();
        await page.waitForFunction(()=>!document.querySelector(".phone-completed")?.open);
        await undo.click();
        await group.getByText(lastName,{exact:true}).waitFor({state:"attached"});
        const feedbackNotice=page.locator(".task-undo-notice");
        await feedbackNotice.getByText("Undone",{exact:true}).waitFor();
        await feedbackNotice.locator(".task-undo-close").tap();
        await feedbackNotice.waitFor({state:"detached"});
        assert.equal(await mobile.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom)),84);
        console.log("Long mobile task list with Undo: completed disclosure and bottom archived row remain fully reachable, dismiss restores normal scroll room.");
        await first.scrollIntoViewIfNeeded();await page.waitForTimeout(200);
        assert.equal(await group.locator("[data-phone-motion-offscreen]").count(),0);
        await startRecording();
        await first.locator(".phone-check").tap();
        await page.waitForFunction(()=>window.__markedRows.size>=50);
        marks=await page.evaluate(()=>[...window.__markedRows]);
        assert.ok(marks.includes(lastName)&&!marks.includes(firstName),JSON.stringify(marks));
        await page.waitForFunction(n=>document.querySelectorAll(".phone-tasks > .phone-task-list .phone-task").length===n,count-1);
        await page.waitForFunction(()=>document.querySelectorAll(".phone-task[data-phone-motion-offscreen]").length===0);
        await page.evaluate(()=>window.__motionObserver.disconnect());
        console.log("Completion-only offscreen marking: no DOM attribute churn during scroll, correct far rows at both ends, marks cleared after motion.");
      }
      assert.deepEqual(errors,[]);
      console.log("Mobile continuous keyboard completion/reopen, cross-tab addition, stale-check rollback and persistent disclosure passed ("+reducedMotion+").");
      await context.close();
    }
    // Opt-in celebration must stop when the last completion is reversed.
    for(const width of [390,1440])for(const reducedMotion of ["reduce","no-preference"]){
      const phone=width===390,context=await browser.newContext({viewport:{width,height:850},locale:"en-US",isMobile:phone,hasTouch:phone,serviceWorkers:"block",reducedMotion}),page=await context.newPage();
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
      const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
      await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
      const planner=page.locator(phone?".phone-planner":".desktop-planner"),settings=page.locator("#configModal");
      const settingsButton=phone?planner.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}):planner.locator('.side-bar [data-bs-target="#configModal"]');
      await settingsButton.click();await settings.waitFor({state:"visible"});await settings.locator("#config-behavior-tab").click();
      await settings.locator("#setting-dailyConfetti").check();await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});
      // Fresh isolated test storage guarantees exactly one task for the day.
      const name="Last today task for celebration undo";
      await page.evaluate(name=>new Promise((resolve,reject)=>{
        const d=new Date(),id=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");
        const req=indexedDB.open("weekToDo",4);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
          const db=req.result,tx=db.transaction("todo_lists","readwrite");
          tx.objectStore("todo_lists").put([{text:name,listId:id,checked:false,desc:"",subTaskList:[],color:"none",time:null,alarm:false,repeatingEvent:null}],id);
          tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};
        };
      }),name);
      await page.reload();
      if(phone){const dock=planner.locator(".phone-dock-toggle");await dock.waitFor();if(await dock.getAttribute("aria-expanded")==="false")await dock.tap();await planner.locator(".phone-dock-destinations button").nth(0).tap();}
      const row=planner.locator(phone?".phone-task:not([inert])":".to-do-list>li:not([inert]) .inline-todo-item").filter({hasText:name});
      await row.waitFor();const check=()=>row.locator(phone?"input[data-completion-index]":".inline-task-check");
      await check().click();
      const canvas=page.locator(".daily-confetti");
      if(reducedMotion==="no-preference")await canvas.waitFor({state:"visible"});else assert.equal(await canvas.count(),0);
      const undo=page.locator(".task-undo-notice .task-undo-apply");await undo.waitFor({state:"visible"});
      await undo.click();await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();await row.waitFor();
      assert.equal(await canvas.count(),0,"full-screen celebration should stop once completion has been undone");
      assert.equal(phone?await check().isChecked():await check().getAttribute("aria-pressed"),phone?false:"false");
      assert.deepEqual(errors,[]);await context.close();
      console.log("Last-task confetti respects opt-in and reduced motion, then retires after Undo: "+width+"/"+reducedMotion);
    }
    // Independently reproduce automatic notice expiry with a fresh task list.
for(const style of ["lagoon"])for(const reducedMotion of ["reduce","no-preference"]){
const ctx=await browser.newContext({viewport:{width:320,height:560},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();
await page.addInitScript(()=>{const orig=window.setTimeout;window.setTimeout=function(fn,ms,...args){if(ms===8000)window.undoDeadline=performance.now()+ms;return orig.call(this,fn,ms,...args)}});
await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
const id=await page.evaluate(async()=>{const d=new Date(),id=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("");const db=await new Promise((ok,fail)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{await new Promise((ok,fail)=>{const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);tx.objectStore("todo_lists").put(Array.from({length:16},(_,i)=>({text:"Expiry "+String(i).padStart(2,"0"),listId:id,checked:false,desc:"",subTaskList:[],color:"none",time:null,alarm:false,repeatingEvent:null})),id)})}finally{db.close()}return id});
await page.reload();const mobile=page.locator(".phone-planner"),first=mobile.locator(".phone-task").filter({hasText:"Expiry 00"});await first.waitFor();await first.locator(".phone-row-action-toggle").tap();await first.getByRole("button",{name:"Move to tomorrow",exact:true}).tap();const notice=page.locator(".task-undo-notice");await notice.getByText("Moved to tomorrow",{exact:true}).waitFor();await page.waitForFunction(()=>!!window.undoDeadline);
await page.evaluate(()=>scrollTo(0,document.scrollingElement.scrollHeight));await page.waitForTimeout(180);await page.evaluate(()=>scrollTo(0,document.scrollingElement.scrollHeight));await page.waitForTimeout(120);
const target=mobile.locator(".phone-tasks > .phone-task-list .phone-task").last(),expected=await target.locator(".task-title-ink").innerText(),r=await target.locator(".phone-check input").boundingBox(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
await page.evaluate(({x,y})=>{const describe=e=>({tag:e?.tagName,task:e?.closest(".phone-task")?.querySelector(".task-title-ink")?.textContent});window.expTrace=[];window.expHit=()=>({hit:describe(document.elementFromPoint(x,y)),scroll:scrollY,max:document.scrollingElement.scrollHeight-innerHeight,notice:!!document.querySelector(".task-undo-notice"),padding:getComputedStyle(document.querySelector(".phone-planner")).paddingBottom,remaining:window.undoDeadline-performance.now()});for(const type of ["pointerdown","pointerup","click"])document.addEventListener(type,e=>window.expTrace.push({type,...describe(e.target),t:performance.now()}),true)},{x,y});
const session=await ctx.newCDPSession(page);await page.waitForFunction(()=>window.undoDeadline-performance.now()<180);
const before=await page.evaluate(()=>window.expHit());await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});await notice.waitFor({state:"detached",timeout:2000});const during=await page.evaluate(()=>window.expHit());await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await page.waitForTimeout(650);
const after=await page.evaluate(async id=>{const db=await new Promise((resolve,reject)=>{const req=indexedDB.open("weekToDo",4);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});try{const rows=await new Promise((resolve,reject)=>{const req=db.transaction("todo_lists").objectStore("todo_lists").get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});return {checked:rows.filter(t=>t.checked).map(t=>t.text),modal:!!document.querySelector("#toDoModal.show"),trace:window.expTrace}}finally{db.close()}},id);console.log("UX_NOTICE_EXPIRY_TOUCH",JSON.stringify({style,reducedMotion,expected,before,during,after}));if(before.hit.task!==expected||during.hit.task!==expected||before.scroll!==during.scroll||before.max!==during.max||before.padding!=="146px"||before.padding!==during.padding||during.notice||after.modal||after.checked.length!==1||after.checked[0]!==expected)throw Error(JSON.stringify({style,reducedMotion,expected,before,during,after}));
await page.waitForFunction(()=>!document.querySelector(".phone-planner").style.getPropertyValue("--phone-pressed-padding"));await notice.locator(".task-undo-close").tap();await notice.waitFor({state:"detached"});const padding=await mobile.evaluate(el=>getComputedStyle(el).paddingBottom);console.log("UX_NOTICE_EXPIRY_RESTORE",style,reducedMotion,padding);if(padding!=="84px")throw Error("held padding not restored: "+padding);await ctx.close();
}
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
