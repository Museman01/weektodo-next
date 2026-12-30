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
  for(const mobile of [true]){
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
   await origin.focus();await page.keyboard.press("Enter");
   const modal=page.locator("#toDoModal"),trigger=modal.locator("#btnTaskOptionMenu"),menu=modal.getByRole("menu"),items=menu.getByRole("menuitem");
   await modal.waitFor({state:"visible"});
   if(mobile){
    const titleButton=modal.locator(".task-title-display"),titleField=modal.locator("#task-title-field");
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
    assert.ok(parses>0,"published baseline repeatedly parses the note excerpt");
    assert.equal(await modal.locator(".task-note-excerpt").count(),1);
    console.log("PUBLISHED_NOTE_EXCERPT_TEMPLATES "+parses);
   }

   assert.deepEqual(errors,[]);await context.close();
  }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
