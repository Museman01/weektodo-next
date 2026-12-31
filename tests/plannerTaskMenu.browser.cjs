const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
async function onboard(page){
 await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
 const welcome=page.locator("#welcomeModal");
 await welcome.getByRole("button",{name:/Next/}).waitFor();
 for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
 await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
}
async function focused(locator){
 await locator.waitFor({state:"visible"});
 await locator.page().waitForFunction(el=>document.activeElement===el,await locator.elementHandle());
}
// Exercise the actual focused field while the IME candidate window is in use.
async function imeKeys(field,enter="Enter"){
 const value=await field.inputValue();
 await focused(field);
 await field.dispatchEvent("compositionstart",{data:""});
 await field.press(enter);
 await field.press("Escape");
 await focused(field);
 assert.equal(await field.inputValue(),value,"candidate action changed draft");
 await field.dispatchEvent("compositionend",{data:""});
 for(const key of ["Enter","Escape"]){
  assert.equal(await field.evaluate((el,key)=>el.dispatchEvent(new KeyboardEvent("keydown",{key,keyCode:229,bubbles:true,cancelable:true})),key),false);
 }
 await focused(field);
 assert.equal(await field.inputValue(),value,"legacy IME event changed draft");
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  for(const mobile of [true,false]){
   const context=await browser.newContext({viewport:mobile?{width:320,height:800}:{width:1440,height:900},locale:"en-US",isMobile:mobile,hasTouch:mobile,serviceWorkers:"block",reducedMotion:mobile?"reduce":"no-preference"});
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));await onboard(page);
   let origin,rows;
   if(mobile){
    const planner=page.locator(".phone-planner"),form=page.locator(".quick-add");
    await planner.locator(".phone-add").waitFor();await planner.locator(".phone-dock-destinations button").nth(0).click();
    await planner.locator(".phone-add").click();await form.locator("#quick-add-title").fill("Menu keyboard test");
    await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
    rows=planner.locator(".phone-task-detail").filter({hasText:"Menu keyboard test"});origin=rows.first();
   }else{
    const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
    await today.locator(".new-todo-input").fill("Menu keyboard test");await today.locator(".new-todo-input").press("Enter");
    rows=today.locator(".inline-todo-item").filter({hasText:"Menu keyboard test"});origin=rows.first().locator(".inline-task-details");
   }
   if(mobile){
    // The first visible frame can be interactive before Bootstrap's shown
    // callback. Preserve this already-focused title draft through opening.
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: no-preference)").matches);
    await page.evaluate(()=>{
      const dialog=document.getElementById("toDoModal");window.menuEntryShown=false;window.menuEntryTapped=false;
      dialog.addEventListener("show.bs.modal",()=>{
        const act=()=>{
          const title=dialog.querySelector(".task-title-display");
          if(!title?.getClientRects().length||!dialog.classList.contains("show")){
            requestAnimationFrame(act);return;
          }
          title.focus();title.click();window.menuEntryTapped=true;
          const type=()=>{
            const field=dialog.querySelector("#task-title-field");
            if(!field){requestAnimationFrame(type);return;}
            field.value="Draft during opening";
            field.dispatchEvent(new Event("input",{bubbles:true}));
          };
          requestAnimationFrame(type);
        };
        requestAnimationFrame(act);
      },{once:true});
      dialog.addEventListener("shown.bs.modal",()=>{requestAnimationFrame(()=>{window.menuEntryShown=true;});},{once:true});
    });
   }
   await origin.focus();await page.keyboard.press("Enter");
   const modal=page.locator("#toDoModal"),trigger=modal.locator("#btnTaskOptionMenu"),menu=modal.getByRole("menu"),items=menu.getByRole("menuitem");
   await modal.waitFor({state:"visible"});
   if(mobile){
    const titleButton=modal.locator(".task-title-display"),titleField=modal.locator("#task-title-field");
    await page.waitForFunction(()=>window.menuEntryShown&&window.menuEntryTapped);
    await focused(titleField);
    assert.equal(await titleField.inputValue(),"Draft during opening");
    await titleField.press("Escape");await focused(titleButton);assert.equal(await titleButton.innerText(),"Menu keyboard test");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
    console.log("Title opened during the first visible frame keeps focus and its draft through completion of the modal animation.");
    await titleButton.focus();await page.keyboard.press("Enter");await focused(titleField);
    await titleField.fill("Discarded title draft");await imeKeys(titleField);await titleField.press("Escape");
    await focused(titleButton);assert.equal(await titleButton.innerText(),"Menu keyboard test");
    assert.ok(await modal.isVisible());
    await titleButton.press("Enter");await focused(titleField);
    await titleField.fill("Menu keyboard test revised");await titleField.press("Enter");
    await focused(titleButton);assert.equal(await titleButton.innerText(),"Menu keyboard test revised");
    await titleButton.press("Enter");await focused(titleField);
    await titleField.fill("Menu keyboard test");await titleField.press("Enter");await focused(titleButton);
   }else{
    const titleField=modal.locator("#task-title-field");await titleField.focus();
    await titleField.press("Enter");await focused(titleField);
    await titleField.fill("Discarded desktop title");await imeKeys(titleField);await titleField.press("Escape");
    assert.equal(await titleField.inputValue(),"Menu keyboard test");await focused(titleField);
    assert.ok(await modal.isVisible());
   }
   const note=modal.locator("#task-note-field"),noteSummary=modal.locator(".task-note-summary");
   if(mobile){await noteSummary.click();await focused(note);}
   await note.fill("Discarded note");await imeKeys(note,"Control+Enter");await note.press("Escape");
   assert.ok(await modal.isVisible());
   if(mobile){
    await focused(noteSummary);await note.waitFor({state:"hidden"});
    await noteSummary.click();await focused(note);
   }else await focused(note);
   assert.equal(await note.inputValue(),"");
   if(mobile){
    // With the phone editor expanded, typing a long Markdown note must not
    // keep creating an invisible parsed summary for every keystroke.
    await page.evaluate(()=>{
      const create=Document.prototype.createElement;
      window.noteExcerptTemplates=0;
      Document.prototype.createElement=function(tag,...args){
        if(String(tag).toLowerCase()==="template")window.noteExcerptTemplates++;
        return create.call(this,tag,...args);
      };
    });
    const sample="**Checklist**\n"+"- [Link](https://example.com) for a longer note\n".repeat(60);
    await note.fill(sample);await note.press("End");
    for(const key of "draft typing")await note.press(key===" "?"Space":key);
    assert.ok((await note.inputValue()).endsWith("draft typing"));
    const parses=await page.evaluate(()=>window.noteExcerptTemplates);
    assert.equal(parses,0,"expanded notes should not parse compact excerpt during typing");
    assert.equal(await modal.locator(".task-note-excerpt").count(),0);
    console.log("MOBILE_NOTE_EXCERPT_TEMPLATES "+parses);
   }
   await note.fill("**First line**");await note.press("End");await note.press("Enter");await note.press("End");await page.keyboard.insertText("b");
   assert.equal(await note.inputValue(),"**First line**\nb");
   await note.press("Control+Enter");
   if(mobile){
    await focused(noteSummary);await note.waitFor({state:"hidden"});
    assert.match(await modal.locator(".task-note-excerpt").innerText(),/First line b/);
    await noteSummary.click();await focused(note);
   }else await focused(note);
   await note.fill("Discarded after commit");await note.press("Escape");
   if(mobile){
    await focused(noteSummary);await note.waitFor({state:"hidden"});
    await noteSummary.click();await focused(note);
   }else await focused(note);
   assert.equal(await note.inputValue(),"**First line**\nb");
   const previewButton=modal.getByRole("button",{name:"Preview notes",exact:true}),editButton=modal.getByRole("button",{name:"Edit notes",exact:true});
   if(mobile){
    const actions=modal.locator(".task-note-actions button");
    assert.ok(await actions.evaluateAll(nodes=>nodes.every(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=innerWidth;})));
   }
   await previewButton.click();await modal.locator(".todo-description strong").waitFor();await focused(editButton);
   await editButton.press("Enter");await focused(note);
   await note.fill("");await note.press("Control+Enter");
   if(mobile){await focused(noteSummary);await note.waitFor({state:"hidden"});}
   else await focused(note);
   console.log("Note keyboard commit, multiline entry, local Escape cancellation and Markdown preview focus verified",mobile);
   const addButton=modal.locator(".task-add-subtask"),childDraft=modal.locator("#new-sub-task");
   if(mobile)await addButton.click();
   await childDraft.fill("Discarded new child");await imeKeys(childDraft);assert.equal(await modal.getByText("Discarded new child",{exact:true}).count(),0);await childDraft.press("Escape");
   if(mobile){
    await focused(addButton);await childDraft.waitFor({state:"hidden"});
    // The same trailing button changes to Done when the input is empty.
    // A touch user can close the field without needing a hardware Escape.
    await addButton.tap();await focused(childDraft);
    const done=modal.locator(".new-sub-task").getByRole("button",{name:"Done",exact:true});
    assert.ok(await done.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44;}));
    await done.tap();await childDraft.waitFor({state:"hidden"});await focused(addButton);
    assert.equal(await modal.locator(".sub-task").count(),0);
   }else{await focused(childDraft);assert.equal(await childDraft.inputValue(),"");}
   assert.ok(await modal.isVisible());
   if(mobile)await modal.locator(".task-schedule-summary button").click();
   const time=modal.locator("#task-time-field"),picker=modal.locator("#task-time-field-chooser"),
     manual=picker.locator("input"),presets=modal.locator("#task-time-field-presets"),more=modal.locator(".task-time-more");
   if(mobile){
    const timeContainer=modal.locator(".task-time-picker");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: no-preference)").matches);
    await page.waitForTimeout(260);
    async function timeHeightTrace(selector,duration=360){
      return timeContainer.evaluate(async(el,{selector,duration})=>{
        const start=performance.now(),frames=[el.getBoundingClientRect().height];
        const trigger=el.querySelector(selector), controlled=trigger.getAttribute("aria-controls");
        trigger.click();
        let inertExit=false;
        do{await new Promise(r=>requestAnimationFrame(r));frames.push(el.getBoundingClientRect().height);if(document.getElementById(controlled)?.closest(".time-picker-disclosure[inert]"))inertExit=true;}while(performance.now()-start<duration);
        const lo=Math.min(...frames),hi=Math.max(...frames);
        return {start:frames[0],end:frames.at(-1),middle:frames.filter(h=>h>lo+1&&h<hi-1).length,inertExit};
      },{selector,duration});
    }
    for(const [selector,label] of [["#task-time-field","picker"],[".task-time-more","presets"]]){
      const open=await timeHeightTrace(selector),close=await timeHeightTrace(selector);
      assert.ok(open.end-open.start>=35&&close.start-close.end>=35&&open.middle>=3&&close.middle>=3&&close.inertExit,JSON.stringify({label,open,close}));
      console.log("Mobile time disclosure smooth height",label,JSON.stringify({open,close}));
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
    const open=await timeHeightTrace("#task-time-field",120),close=await timeHeightTrace("#task-time-field",120);
    assert.ok(open.end-open.start>=35&&close.start-close.end>=35&&open.middle+close.middle===0,JSON.stringify({open,close}));
   }
   await time.click();await picker.waitFor({state:"visible"});
   if(mobile){
    for(const control of [manual,picker.locator(".time-footer button")]){
     const r=await control.boundingBox();assert.ok(r.height>=44&&r.width>=44&&r.x>=0&&r.x+r.width<=321,JSON.stringify(r));
    }
   }
   await manual.fill("29:90");await manual.press("Enter");
   await picker.locator('[role="alert"]').waitFor();
   await manual.fill("23:59");await focused(manual);
   try { await page.waitForFunction(el=>[...el.querySelectorAll(".time-options")].every(list=>{
    const selected=list.querySelector('[aria-selected="true"]');
    if(!selected)return false;
    const r=selected.getBoundingClientRect(),b=list.getBoundingClientRect();
    return r.top>=b.top-1&&r.bottom<=b.bottom+1;
   }),await picker.elementHandle(),{timeout:10000}); } catch (error) {
    console.error("Time wheel alignment trace",JSON.stringify(await picker.evaluate(el=>[...el.querySelectorAll(".time-options")].map(list=>({scrollTop:list.scrollTop,scrollHeight:list.scrollHeight,clientHeight:list.clientHeight,rect:list.getBoundingClientRect().toJSON(),selected:list.querySelector('[aria-selected="true"]')?.getBoundingClientRect().toJSON(),text:list.querySelector('[aria-selected="true"]')?.textContent})))));
    throw error;
   }
   assert.deepEqual(await picker.locator('[aria-selected="true"]').allTextContents(),["23","59"]);
   await manual.press("Escape");await picker.waitFor({state:"hidden"});await focused(time);
   assert.ok(await modal.isVisible());assert.match(await time.innerText(),/--:--/);
   await time.click();await manual.fill("23:59");await manual.press("Enter");await picker.waitFor({state:"hidden"});await focused(time);
   assert.match(await time.innerText(),/23:59/);
   await modal.locator(".task-time-clear").click();await focused(time);assert.match(await time.innerText(),/--:--/);
   if(mobile){
    await more.click();await presets.waitFor({state:"visible"});await presets.getByRole("button",{name:"09:00",exact:true}).click();
    await presets.waitFor({state:"hidden"});await focused(more);assert.match(await time.innerText(),/09:00/);
    await more.click();await presets.getByRole("button",{name:"12:00",exact:true}).focus();await page.keyboard.press("Escape");
    await presets.waitFor({state:"hidden"});await focused(more);assert.match(await time.innerText(),/09:00/);
    await modal.locator(".task-time-clear").click();await focused(time);
    await modal.locator(".task-schedule-summary button").click();
   }
   assert.equal(await trigger.getAttribute("aria-expanded"),"false");
   assert.equal(await trigger.getAttribute("aria-haspopup"),"menu");
   await trigger.focus();await page.keyboard.press("Enter");
   await menu.waitFor({state:"visible"});await focused(items.first());
   assert.equal(await trigger.getAttribute("aria-expanded"),"true");
   const labels=await items.allTextContents();assert.equal(labels.length,mobile?5:3);
   if(mobile){
    const sizes=await items.evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right})));
    assert.ok(sizes.every(r=>r.height>=44&&r.left>=-1&&r.right<=321),JSON.stringify(sizes));
    console.log("Mobile task menu touch heights",sizes.map(x=>x.height));
   }
   await page.keyboard.press("End");await focused(items.last());
   await page.keyboard.press("ArrowDown");await focused(items.first());
   await page.keyboard.press("ArrowUp");await focused(items.last());
   await page.keyboard.press("Home");await focused(items.first());
   await page.keyboard.press("Escape");await menu.waitFor({state:"hidden"});await focused(trigger);
   assert.equal(await modal.isVisible(),true);assert.equal(await trigger.getAttribute("aria-expanded"),"false");
   await page.keyboard.press("ArrowDown");await menu.waitFor({state:"visible"});await focused(items.first());
   await page.keyboard.press("Tab");await menu.waitFor({state:"hidden"});
   assert.equal(await modal.isVisible(),true);
   if(mobile){
    await trigger.focus();await page.keyboard.press("Enter");await menu.waitFor({state:"visible"});
    await page.keyboard.press("ArrowDown");
    await focused(menu.getByRole("menuitem",{name:"Color",exact:true}));await page.keyboard.press("Enter");
    const panel=modal.locator(".task-extra-panel");await panel.waitFor({state:"visible"});
    await panel.locator(".task-editor-action").first().click();await panel.waitFor({state:"hidden"});await focused(trigger);
   }
   // Copy a full task through the real menu. A clipboard denial should still
   // expose the exact same local text without closing the task editor.
   if(mobile) await modal.locator(".task-add-subtask").click();
   await modal.locator("#new-sub-task").fill("Clipboard subtask");
   if(mobile){
    const action=modal.locator(".new-sub-task").getByRole("button",{name:"Add subtask",exact:true});
    assert.ok(await childDraft.evaluate(el=>el.getBoundingClientRect().height>=44));
    await action.tap();await focused(childDraft);
    assert.equal(await childDraft.inputValue(),"");
    await modal.locator(".new-sub-task").getByRole("button",{name:"Done",exact:true}).tap();
    await childDraft.waitFor({state:"hidden"});await focused(addButton);
   }else await modal.locator("#new-sub-task").press("Enter");
   const clipboardChild=modal.locator(".sub-task").filter({hasText:"Clipboard subtask"});
   const editChild=clipboardChild.getByRole("button",{name:"Edit subtask",exact:true});
   await editChild.focus();await editChild.press("Enter");
   const childEditor=modal.locator(".edit-sub-task:visible");
   await focused(childEditor);await childEditor.fill("Uncommitted IME child");
   await imeKeys(childEditor);await childEditor.press("Escape");
   await clipboardChild.getByText("Clipboard subtask",{exact:true}).waitFor();
   // Cached subtask markup must update immediately after a text edit and
   // retain the same safe link behavior on phone and desktop.
   await editChild.focus();await editChild.press("Enter");await focused(childEditor);
   await childEditor.fill("https://example.com/path");await childEditor.press("Enter");
   const linkedChild=modal.locator(".sub-task").filter({hasText:"https://example.com/path"});
   const linked=linkedChild.locator('a[href="https://example.com/path"]');await linked.waitFor();
   assert.equal(await linked.getAttribute("target"),"_blank");
   const linkedEdit=linkedChild.getByRole("button",{name:"Edit subtask",exact:true});
   await linkedEdit.focus();await linkedEdit.press("Enter");await focused(childEditor);
   await childEditor.fill("Clipboard subtask");await childEditor.press("Enter");
   await clipboardChild.getByText("Clipboard subtask",{exact:true}).waitFor();
   assert.equal(await clipboardChild.locator("a").count(),0);
   if(mobile)await addButton.tap();
   await modal.locator("#new-sub-task").fill("Pending clipboard child");
   if(mobile) await modal.locator(".task-note-summary").click();
   await modal.locator("#task-note-field").fill("Private note");
   await trigger.click();await menu.waitFor({state:"visible"});
   await context.grantPermissions(["clipboard-read","clipboard-write"]);
   await menu.getByRole("menuitem",{name:"Copy",exact:true}).click();
   await page.locator("#copiedTaskToClipboard.show").waitFor();
   const copied=await page.evaluate(()=>navigator.clipboard.readText());
   assert.match(copied,/Menu keyboard test/);
   assert.match(copied,/Private note/);
   assert.match(copied,/Clipboard subtask/);
   assert.match(copied,/Pending clipboard child/);
   await page.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{configurable:true,value:()=>Promise.reject(new DOMException("Denied","NotAllowedError"))}));
   await trigger.click();await menu.waitFor({state:"visible"});
   await menu.getByRole("menuitem",{name:"Copy",exact:true}).click();
   const fallback=modal.locator(".list-clipboard-dialog"),area=fallback.locator("textarea");
   await fallback.waitFor({state:"visible"});
   assert.equal(await area.inputValue(),copied);
   assert.ok(await area.evaluate(el=>el.readOnly&&el.selectionStart===0&&el.selectionEnd===el.value.length));
   await focused(area);
   const bounds=await fallback.boundingBox();
   assert.ok(bounds.x>=-1&&bounds.x+bounds.width<=(mobile?321:1441),JSON.stringify(bounds));
   await page.keyboard.press("Escape");await fallback.waitFor({state:"hidden"});await focused(trigger);
   assert.equal(await modal.isVisible(),true);
   await trigger.click();await menu.waitFor({state:"visible"});
   await menu.getByRole("menuitem",{name:"Copy",exact:true}).click();
   await fallback.waitFor({state:"visible"});
   await fallback.getByRole("button",{name:"Close",exact:true}).click();
   await fallback.waitFor({state:"hidden"});await focused(trigger);
   await page.waitForFunction(el=>el.value==="",await area.elementHandle());
   if(mobile && await modal.locator(".task-add-subtask").isVisible()) await modal.locator(".task-add-subtask").click();
   await modal.locator("#new-sub-task").fill("Pending duplicate child");
   // Another tab can persist a task without replacing this view's list.
   // Exercise the real drawer menu against that latest IndexedDB record.
   const injectOtherTabTask=title=>page.evaluate(title=>new Promise((resolve,reject)=>{
    const now=new Date(),id=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("");
    const request=indexedDB.open("weekToDo",4);request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result,tx=db.transaction("todo_lists","readwrite"),store=tx.objectStore("todo_lists"),req=store.get(id);
     tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
     req.onsuccess=()=>{const list=req.result;list.push({text:title,checked:false,listId:id,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});store.put(list,id);};
    };
   }),title);
   await injectOtherTabTask("Concurrent saved row");
   await trigger.focus();await page.keyboard.press("Enter");await menu.waitFor({state:"visible"});
   await page.keyboard.press("End");await page.keyboard.press("ArrowUp");await focused(menu.getByRole("menuitem",{name:"Duplicate",exact:true}));
   await page.keyboard.press("Enter");await modal.waitFor({state:"hidden"});await page.waitForFunction(sel=>document.querySelectorAll(sel).length>0,mobile?".phone-task-detail":".inline-todo-item");
   assert.equal(await rows.count(),2);
   const duplicate=mobile?rows.last():rows.last().locator(".inline-task-details");
   await duplicate.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});
   await modal.getByText("Pending duplicate child",{exact:true}).waitFor();
   await modal.getByText("Pending clipboard child",{exact:true}).waitFor();
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   const rowFor=name=>page.locator(mobile?".phone-task-detail":".desktop-planner .inline-todo-item").filter({hasText:name});
   const openRow=async name=>{const row=rowFor(name);await row.waitFor({state:"visible"});const button=mobile?row:row.locator(".inline-task-details");await button.focus();await page.keyboard.press("Enter");await modal.waitFor({state:"visible"});};
   await openRow("Concurrent saved row");
   if(mobile)await modal.locator(".task-add-subtask").click();
   await modal.locator("#new-sub-task").fill("Child restored on undo");
   await injectOtherTabTask("Unseen before delete");
   await trigger.click();await menu.waitFor({state:"visible"});await menu.getByRole("menuitem",{name:"Delete",exact:true}).click();
   await modal.waitFor({state:"hidden"});
   await rowFor("Concurrent saved row").waitFor({state:"detached"});
   await rowFor("Unseen before delete").waitFor({state:"visible"});
   const undo=page.locator(".task-undo-notice .task-undo-apply");await undo.waitFor({state:"visible"});
   await injectOtherTabTask("Unseen before undo");
   // An unrelated existing row must retain its actual DOM identity when
   // the latest stored snapshot is published after undo.
   const retained=await rowFor("Unseen before delete").elementHandle();
   await undo.click();
   await rowFor("Concurrent saved row").waitFor({state:"visible"});
   await rowFor("Unseen before delete").waitFor({state:"visible"});
   assert.equal(await rowFor("Unseen before delete").count(),1);
   assert.ok(await retained.evaluate(el=>el.isConnected),"unchanged task should not be replaced");
   await rowFor("Unseen before undo").waitFor({state:"visible"});
   await openRow("Concurrent saved row");await modal.getByText("Child restored on undo",{exact:true}).waitFor();
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   await page.reload();await rowFor("Unseen before delete").waitFor({state:"visible"});
   await rowFor("Unseen before undo").waitFor({state:"visible"});
   assert.equal(await rowFor("Concurrent saved row").count(),1);
   // Direct completion inside the detail view must not replace the entire
   // stale list. Undo also rebinds the still-open view to the restored row.
   await openRow("Unseen before undo");
   const done=modal.locator("#todo-header");
   assert.equal(await done.isChecked(),false);
   await injectOtherTabTask("Unseen before detail completion");
   await done.focus();await page.keyboard.press("Space");
   await page.locator(".task-undo-notice:visible .task-undo-apply").waitFor();
   assert.equal(await done.isChecked(),true);
   assert.ok(await modal.isVisible());
   await page.locator(".task-undo-notice:visible .task-undo-apply").click();
   await page.waitForFunction(()=>!document.querySelector("#todo-header").checked);
   assert.equal(await page.locator(".week-completion-fx").count(),0,"detail completion cue must retire after Undo");
   assert.ok(await modal.isVisible());
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   await rowFor("Unseen before detail completion").waitFor({state:"visible"});
   await openRow("Unseen before undo");
   await done.focus();await page.keyboard.press("Space");
   await page.locator(".task-undo-notice:visible .task-undo-apply:not(.task-undo-apply--spacer)").waitFor();
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   await page.reload();
   await rowFor("Unseen before detail completion").waitFor({state:"visible"});
   if(mobile) {
     const completed=page.locator(".phone-completed");
     await completed.waitFor({state:"visible"});
     if(!await completed.evaluate(el=>el.open)) await completed.locator("summary").click();
   }
   await openRow("Unseen before undo");assert.equal(await done.isChecked(),true);
   await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   console.log("Detail parent completion retains unseen rows, supports Undo in the open editor, and persists after reload.");
   if(!mobile){
     // Click Undo before the desktop deletion animation has finished. A
     // restored task must inherit the old visual row, not paint two titles.
     const today=page.locator(".to-do-list-container").filter({has:page.locator(".day-header[aria-current=date]")});
     const name="Rapid delete and undo visual task",entry=today.locator(".new-todo-input");
     await entry.fill(name);await entry.press("Enter");await openRow(name);
     await trigger.click();await menu.waitFor({state:"visible"});
     await menu.getByRole("menuitem",{name:"Delete",exact:true}).click();
     const undo=page.locator(".task-undo-notice .task-undo-apply:not(.task-undo-apply--spacer)");
     await undo.waitFor({state:"visible"});
     await page.evaluate(name=>{
       window.__undoFrames=[];
       const until=performance.now()+500;
       const sample=()=>{
         const rows=[...document.querySelectorAll(".to-do-list > li")].filter(el=>el.querySelector(".task-title-ink")?.title===name).map(el=>{
           const style=getComputedStyle(el);
           return {inert:el.inert,visible:style.visibility!=="hidden",opacity:Number(style.opacity),start:style.getPropertyValue("--week-row-restore-opacity")};
         });
         window.__undoFrames.push(rows);
         if(performance.now()<until)requestAnimationFrame(sample);
       };
       requestAnimationFrame(sample);
     },name);
     // Bypass waiting for the toast's own entrance animation when it is
     // already pointer-accessible, like a fast real click.
     const rect=await undo.boundingBox(),point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
     if(await undo.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),point))await page.mouse.click(point.x,point.y);
     else await undo.click();
     await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();
     const live=today.locator(".to-do-list > li:not([inert]) .inline-todo-item").filter({hasText:name});
     await live.waitFor();await page.waitForTimeout(550);
     const frames=await page.evaluate(()=>window.__undoFrames.filter(rows=>rows.length>1));
     assert.ok(frames.every(rows=>rows.filter(r=>r.visible&&r.opacity>.025).length<=1),"rapid undo must never paint two titles");
     if(frames.some(rows=>rows.some(r=>r.inert&&r.opacity>.02)))assert.ok(frames.some(rows=>rows.some(r=>!r.inert&&Number(r.start)>.02)),"restored row must inherit the visible outgoing frame");
     assert.equal(await rowFor(name).count(),1);
     await live.locator(".inline-task-details").click();await modal.waitFor({state:"visible"});
     assert.equal(await modal.locator("#task-title-field").inputValue(),name);
     await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
     console.log("Rapid desktop delete/undo restores one clickable row with no overlapping visible titles.");
   }else{
     await page.emulateMedia({reducedMotion:"no-preference"});
     const planner=page.locator(".phone-planner"),capture=page.locator(".quick-add"),name="Rapid mobile undo visual task";
     await planner.locator(".phone-add").tap();await capture.locator("#quick-add-title").fill(name);
     await capture.locator(".quick-add-submit").tap();await capture.waitFor({state:"hidden"});
     const live=planner.locator(".phone-task:not([inert])").filter({hasText:name});
     await live.waitFor();await live.locator(".phone-row-action-toggle").tap();await live.locator(".phone-row-action-danger").tap();
     const undo=page.locator(".task-undo-notice .task-undo-apply:not(.task-undo-apply--spacer)");
     await undo.waitFor({state:"visible"});
     await page.evaluate(name=>{
       window.__mobileUndoFrames=[];
       const until=performance.now()+500;
       const sample=()=>{
         window.__mobileUndoFrames.push([...document.querySelectorAll(".phone-task")].filter(el=>el.querySelector(".task-title-ink")?.textContent===name).map(el=>{
           const style=getComputedStyle(el);return {inert:el.inert,visible:style.visibility!=="hidden",opacity:Number(style.opacity),start:style.getPropertyValue("--week-row-restore-opacity")};
         }));
         if(performance.now()<until)requestAnimationFrame(sample);
       };requestAnimationFrame(sample);
     },name);
     const rect=await undo.boundingBox(),point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
     if(await undo.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),point))await page.touchscreen.tap(point.x,point.y);
     else await undo.tap();
     await page.locator(".task-undo-notice").getByText("Undone",{exact:true}).waitFor();await live.waitFor();
     await page.waitForTimeout(550);
     const frames=await page.evaluate(()=>window.__mobileUndoFrames.filter(rows=>rows.length>1));
     assert.ok(frames.every(rows=>rows.filter(r=>r.visible&&r.opacity>.025).length<=1),"rapid mobile undo must never paint two titles");
     assert.equal(await planner.locator(".phone-task").filter({hasText:name}).count(),1);
     await live.locator(".phone-task-detail").tap();await modal.waitFor({state:"visible"});
     assert.equal(await modal.locator(".task-title-display").innerText(),name);
     await modal.locator(".task-details-close").tap();await modal.waitFor({state:"hidden"});
     console.log("Rapid mobile delete/undo restores one tappable row without ghost title.");
   }
   assert.deepEqual(errors,[]);
   console.log((mobile?"Mobile":"Desktop panel")+" task-action menu focus, keyboard arrows/Home/End, Escape, Tab, clipboard access and denial fallback, duplicate/delete/undo with unseen additions passed.");
   await context.close();
  }
  // The desktop title/note fields become mobile disclosures. A responsive
  // layout conversion must not be an implicit commit or discard action.
  const responsive=await browser.newContext({viewport:{width:1440,height:850},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
  try {
   const p=await responsive.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await onboard(p);
   const day=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input"),original="Responsive text draft";
   await entry.fill(original);await entry.press("Enter");
   const dots=day.locator(".inline-todo-item").filter({hasText:original}).locator(".inline-task-details");
   await dots.focus();await p.keyboard.press("Enter");
   const m=p.locator("#toDoModal"),title=m.locator("#task-title-field"),note=m.locator("#task-note-field"),summary=m.locator(".task-note-summary");
   await m.waitFor({state:"visible"});
   const saved=()=>p.evaluate(async()=>{const db=await new Promise((res,rej)=>{const q=indexedDB.open("weekToDo",4);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});try{const rows=await new Promise((res,rej)=>{const q=db.transaction("todo_lists").objectStore("todo_lists").getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});const row=rows.flat().find(t=>t.text?.startsWith("Responsive text"));return {title:row?.text,note:row?.desc||""};}finally{db.close();}});
   async function waitSaved(expected){for(let i=0;i<30;i++){if(JSON.stringify(await saved())===JSON.stringify(expected))return;await pause(30);}assert.deepEqual(await saved(),expected);}
   const resize=async(width,height)=>{await p.setViewportSize({width,height});await p.waitForFunction(w=>document.querySelector("#toDoModal")?.classList.contains("narrow-task")===(w<701),width);await p.waitForTimeout(350);};
   async function preserve(field,value,start,end,width,height){
    await field.fill(value);await field.evaluate((el,[a,b])=>el.setSelectionRange(a,b),[start,end]);await resize(width,height);await focused(field);
    assert.equal(await field.inputValue(),value);assert.deepEqual(await field.evaluate(el=>[el.selectionStart,el.selectionEnd]),[start,end]);
   }
   await preserve(title,"Responsive text pending desktop",5,12,390,840);
   assert.deepEqual(await saved(),{title:original,note:""});await title.press("Escape");
   await m.locator(".task-title-display").waitFor();assert.equal(await m.locator(".task-title-display").innerText(),original);
   await m.locator(".task-title-display").click();
   await preserve(title,"Responsive text confirmed after rotation",5,13,1440,850);
   assert.deepEqual(await saved(),{title:original,note:""});await title.press("Enter");
   await waitSaved({title:"Responsive text confirmed after rotation",note:""});
   await title.fill(original);await title.press("Enter");await waitSaved({title:original,note:""});
   await preserve(note,"Discard this note after rotation",3,10,390,840);
   assert.deepEqual(await saved(),{title:original,note:""});await note.press("Escape");await note.waitFor({state:"hidden"});await summary.click();await focused(note);
   const noteValue="Keep this note on deliberate blur.";
   await preserve(note,noteValue,5,12,1440,850);
   assert.deepEqual(await saved(),{title:original,note:""});await title.focus();
   await waitSaved({title:original,note:noteValue});
   // Preview remains an open disclosure when moving to the phone layout.
   await m.getByRole("button",{name:"Preview notes",exact:true}).click();
   await m.locator(".todo-description").waitFor({state:"visible"});await resize(390,840);await m.locator(".todo-description").waitFor({state:"visible"});
   assert.equal(await m.locator(".todo-description").innerText(),noteValue);
   assert.deepEqual(errors,[]);
   console.log("Responsive title/note drafts, selection, focus, Escape, explicit commit, deliberate blur and Markdown preview passed.");
  } finally {await responsive.close();}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
