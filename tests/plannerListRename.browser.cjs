const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const desktop=page.locator(".desktop-planner"),rail=desktop.locator(".side-bar");
  await rail.locator(".rail-new-list").click();
  const editor=desktop.locator(".custom-todo-input:visible");
  await editor.waitFor();await editor.fill("Original List");await editor.press("Enter");await editor.waitFor({state:"hidden"});
  const header=desktop.locator(".weekly-to-do-header").filter({has:page.locator(".custom-list-name").getByText("Original List",{exact:true})});
  const entry=desktop.locator(".to-do-list-container").filter({has:page.locator(".custom-list-name").getByText("Original List",{exact:true})}).locator(".new-todo-input");
  await entry.fill("Keep me");
  await entry.dispatchEvent("compositionstart",{data:""});
  await entry.press("Enter");
  await page.keyboard.down("Escape");
  await entry.dispatchEvent("compositionend",{data:""});
  await page.keyboard.up("Escape");
  assert.equal(await entry.inputValue(),"Keep me");
  assert.equal(await desktop.getByText("Keep me",{exact:true}).count(),0);
  await entry.press("Enter");
  await desktop.getByText("Keep me",{exact:true}).waitFor();
  async function openRename(current){
   const h=desktop.locator(".weekly-to-do-header").filter({hasText:current});
   await h.locator(".list-menu-button").click();await h.locator(".dropdown-menu.show").waitFor();
   await h.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Rename list"}).click();
   await editor.waitFor();await page.waitForFunction(el=>document.activeElement===el,await editor.elementHandle());
  }
  await openRename("Original List");
  await editor.fill("   ");await editor.press("Enter");
  await desktop.getByText("Enter a list name (1–120 characters).",{exact:true}).waitFor();
  assert.equal(await editor.getAttribute("aria-invalid"),"true");
  await editor.fill("Canceled");
  await editor.dispatchEvent("compositionstart",{data:""});
  await editor.press("Enter");await editor.press("Escape");
  assert.equal(await editor.inputValue(),"Canceled");
  await editor.dispatchEvent("compositionend",{data:""});
  await editor.press("Escape");await editor.waitFor({state:"hidden"});
  await header.locator(".custom-list-name").getByText("Original List",{exact:true}).waitFor();
  await page.waitForFunction(el=>document.activeElement===el,await header.locator(".list-menu-button").elementHandle());
  // Blur with an invalid draft must keep the original name.
  await openRename("Original List");await editor.fill("   ");await rail.locator(".rail-search").focus();await editor.waitFor({state:"hidden"});
  await header.locator(".custom-list-name").getByText("Original List",{exact:true}).waitFor();
  await openRename("Original List");
  const long="MixedCase"+"1234567890".repeat(10);
  await editor.fill("  "+long+"  ");await editor.press("Enter");await editor.waitFor({state:"hidden"});
  const name=desktop.locator(".custom-list-name").getByText(long,{exact:true});await name.waitFor();
  assert.ok(await name.evaluate(el=>el.closest(".weekly-to-do-header").scrollWidth<=el.closest(".weekly-to-do-header").clientWidth+1));
  await desktop.getByText("Keep me",{exact:true}).waitFor();
  // Check same persisted list on mobile.
  await page.setViewportSize({width:320,height:840});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  await tabs.nth(2).click();await mobile.locator(".phone-list-card").filter({hasText:long}).click();
  await mobile.getByText("Keep me",{exact:true}).waitFor();
  const rename=mobile.getByRole("button",{name:"Rename list",exact:true});
  await rename.click();await mobile.locator("#phone-draft").fill("    ");
  assert.equal(await mobile.locator(".phone-save").isDisabled(),true);
  await mobile.locator(".phone-composer").getByRole("button",{name:"Close",exact:true}).click();
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  await rename.click();
  const draft=mobile.locator("#phone-draft"),composer=mobile.locator(".phone-composer");
  await draft.fill("IME name");
  await draft.dispatchEvent("compositionstart",{data:""});
  await draft.press("Enter");await draft.press("Escape");
  assert.equal(await composer.isVisible(),true);
  assert.equal(await draft.inputValue(),"IME name");
  await draft.dispatchEvent("compositionend",{data:""});
  await draft.press("Escape");await composer.waitFor({state:"hidden"});
  await rename.click();await draft.fill("  Final Name  ");await draft.press("Enter");
  await mobile.locator(".phone-composer").waitFor({state:"hidden"});
  await mobile.locator(".phone-section-title h2").getByText("Final Name",{exact:true}).waitFor();
  await mobile.getByText("Keep me",{exact:true}).waitFor();
  await page.reload();await mobile.locator(".phone-add").waitFor();
  await tabs.nth(2).click();
  const card=mobile.locator(".phone-list-card").filter({hasText:"Final Name"});
  if(await card.isVisible())await card.click();
  await mobile.locator(".phone-section-title h2").getByText("Final Name",{exact:true}).waitFor();
  await mobile.getByText("Keep me",{exact:true}).waitFor();
  // Separate the collision regression from the original rename/mobile journey.
  await page.setViewportSize({width:1440,height:900});
  await desktop.waitFor();
  await page.clock.setFixedTime(new Date());
  async function create(name,task) {
    await rail.locator(".rail-new-list").click();
    await editor.waitFor();await editor.fill(name);await editor.press("Enter");await editor.waitFor({state:"hidden"});
    const list=desktop.locator(".to-do-list-container").filter({has:page.locator(".custom-list-name").getByText(name,{exact:true})});
    await list.waitFor();
    await list.locator(".new-todo-input").fill(task);await list.locator(".new-todo-input").press("Enter");
    await list.getByText(task,{exact:true}).waitFor();
    return { list, id: await list.getAttribute("id") };
  }
  const first=await create("Same tick first","First independent task");
  const second=await create("Same tick second","Second independent task");
  assert.notEqual(first.id,second.id);
  await first.list.getByText("First independent task",{exact:true}).waitFor();
  assert.equal(await second.list.getByText("First independent task",{exact:true}).count(),0);
  await page.reload();
  await first.list.getByText("First independent task",{exact:true}).waitFor();
  await second.list.getByText("Second independent task",{exact:true}).waitFor();
  const persistedLists=await page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")));
  assert.equal(new Set(persistedLists.map(list=>list.listId)).size,persistedLists.length);
  // A second tab creates a new list while the first tab still holds an old
  // descriptor array. A rename in the first tab must preserve the new list.
  const other=await ctx.newPage();other.on("pageerror",e=>errors.push(e.message));
  await other.goto(page.url());
  const otherDesktop=other.locator(".desktop-planner"),otherEditor=otherDesktop.locator(".custom-todo-input:visible");
  await otherDesktop.getByText("First independent task",{exact:true}).waitFor();
  await otherDesktop.locator(".rail-new-list").click();await otherEditor.waitFor();
  await otherEditor.fill("Added in another tab");await otherEditor.press("Enter");await otherEditor.waitFor({state:"hidden"});
  const external=otherDesktop.locator(".to-do-list-container").filter({has:other.locator(".custom-list-name").getByText("Added in another tab",{exact:true})});
  await external.locator(".new-todo-input").fill("Keep external task");await external.locator(".new-todo-input").press("Enter");
  await external.getByText("Keep external task",{exact:true}).waitFor();
  await page.bringToFront();
  await openRename("Same tick first");await editor.fill("First renamed");await editor.press("Enter");await editor.waitFor({state:"hidden"});
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")));
  assert.ok(stored.some(list=>list.listName==="Added in another tab"));
  assert.ok(stored.some(list=>list.listName==="First renamed"));
  // The other tab still displays the old name and must not overwrite it.
  await other.bringToFront();
  const stale=otherDesktop.locator(".weekly-to-do-header").filter({hasText:"Same tick first"});
  await stale.locator(".list-menu-button").click();
  await stale.locator(".dropdown-menu.show .dropdown-item").filter({hasText:"Rename list"}).click();
  await otherEditor.fill("Stale renamed");await otherEditor.press("Enter");
  await stale.getByText("This list changed elsewhere. Refresh before renaming it.",{exact:true}).waitFor();
  assert.equal(await otherEditor.inputValue(),"Stale renamed");
  await otherEditor.press("Escape");await otherEditor.waitFor({state:"hidden"});
  await other.reload();
  await otherDesktop.getByText("First renamed",{exact:true}).waitFor();
  await otherDesktop.getByText("Keep external task",{exact:true}).waitFor();
  await otherDesktop.getByText("First independent task",{exact:true}).waitFor();
  // Both tabs hold cached descriptors. Create a list on the first,
  // then create on the second without refreshing it; preserve both and their tasks.
  const tick = new Date("2026-12-29T12:34:56Z");
  await page.clock.setFixedTime(tick);await other.clock.setFixedTime(tick);
  await page.bringToFront();
  const crossFirst=await create("Created from stale first tab","Task from first tab");
  await other.bringToFront();
  await otherDesktop.locator(".rail-new-list").click();await otherEditor.waitFor();
  await otherEditor.fill("Created from stale second tab");await otherEditor.press("Enter");await otherEditor.waitFor({state:"hidden"});
  const crossSecond=otherDesktop.locator(".to-do-list-container").filter({has:other.locator(".custom-list-name").getByText("Created from stale second tab",{exact:true})});
  assert.notEqual(await crossSecond.getAttribute("id"),crossFirst.id);
  await crossSecond.locator(".new-todo-input").fill("Task from second tab");await crossSecond.locator(".new-todo-input").press("Enter");
  await crossSecond.getByText("Task from second tab",{exact:true}).waitFor();
  await other.reload();
  await otherDesktop.getByText("Task from first tab",{exact:true}).waitFor();
  await otherDesktop.getByText("Task from second tab",{exact:true}).waitFor();
  await otherDesktop.getByText("Keep external task",{exact:true}).waitFor();
  const finalLists=await other.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")));
  assert.equal(new Set(finalLists.map(list=>list.listId)).size,finalLists.length);
  await other.close();
  assert.deepEqual(errors,[]);
  console.log("Desktop list rename keyboard, invalid Enter and blur, Escape restoration, long name, preserved tasks, mobile validation and persistence passed.");
  await ctx.close();
  // A phone composer may remain active while an orientation/split-screen
  // change exposes the desktop layout. Keep the same input and only commit
  // when the user chooses Save, not when the mobile planner changes.
  const responsive=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"no-preference"});
  try {
    const p=await responsive.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const phone=p.locator(".phone-planner"),composer=p.locator(".phone-composer"),input=composer.locator("#phone-draft"),tabs=phone.locator(".phone-dock-destinations button");
    await phone.locator(".phone-add").waitFor();await tabs.nth(2).click();await phone.locator(".phone-new-list").click();
    const listName="Responsive composer list";
    await input.fill(listName);await input.evaluate(el=>el.setSelectionRange(3,11));
    const original=await input.elementHandle();
    async function resize(width,height){await p.setViewportSize({width,height});await composer.waitFor({state:"visible"});await p.waitForFunction(el=>document.activeElement===el,await input.elementHandle());}
    await resize(1440,850);assert.ok(await p.locator(".desktop-planner").isVisible());
    assert.equal(await input.evaluate((el,old)=>el===old,original),true);assert.equal(await input.inputValue(),listName);assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[3,11]);
    assert.equal(await p.evaluate(n=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").some(l=>l.listName===n),listName),false);
    await composer.getByRole("button",{name:"Save",exact:true}).click();await composer.waitFor({state:"hidden"});
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").filter(l=>l.listName===n).length===1,listName);
    await phone.waitFor({state:"detached"});await p.setViewportSize({width:390,height:840});await phone.locator(".phone-add").waitFor();await tabs.nth(2).click();
    const card=phone.locator(".phone-list-card").filter({hasText:listName});await card.click();
    await phone.getByRole("button",{name:"Rename list",exact:true}).click();
    await input.fill("Discard responsive rename");await input.evaluate(el=>el.setSelectionRange(4,12));
    await resize(1440,850);await resize(390,840);
    assert.equal(await input.inputValue(),"Discard responsive rename");assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[4,12]);
    await resize(1440,850);
    await p.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await composer.elementHandle());
    const exit=await composer.evaluate(async el=>{
      const value=el.querySelector("#phone-draft").value,frames=[];
      el.querySelector(".phone-composer-heading button").click();
      for(let n=0;n<25;n++){await new Promise(requestAnimationFrame);const style=getComputedStyle(el);frames.push({connected:el.isConnected,opacity:Number(style.opacity),display:style.display,draft:el.querySelector("#phone-draft")?.value});}
      return {value,frames};
    });
    const fading=exit.frames.filter(f=>f.connected&&f.display!=="none"&&f.opacity>.10);
    assert.ok(fading.some(f=>f.opacity<.98),"converted composer has an actual departure animation");
    assert.ok(fading.every(f=>f.draft===exit.value),"closing dialog must not visibly blank its draft");
    await composer.waitFor({state:"hidden"});await phone.waitFor({state:"detached"});
    await p.waitForFunction(()=>!!document.activeElement?.closest(".desktop-planner .side-bar"));
    const persisted=await p.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").map(l=>l.listName));
    assert.equal(persisted.filter(n=>n===listName).length,1);assert.ok(!persisted.includes("Discard responsive rename"));
    // A desktop inline rename must not auto-save because its parent is
    // removed by the phone breakpoint. Transfer the actual list and draft.
    const desktopHeader=p.locator(".desktop-planner .weekly-to-do-header").filter({hasText:listName});
    const beginDesktopRename=async()=>{
      await desktopHeader.locator(".list-menu-button").click();
      await desktopHeader.locator(".dropdown-menu.show").getByRole("button",{name:"Rename list",exact:true}).click();
      const field=desktopHeader.locator(".custom-todo-input");await field.waitFor();return field;
    };
    let desktopInput=await beginDesktopRename();
    await desktopInput.fill("Unsaved desktop draft");await desktopInput.evaluate(el=>el.setSelectionRange(4,10));
    await resize(390,840);
    assert.equal(await input.inputValue(),"Unsaved desktop draft");assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[4,10]);
    assert.equal(await p.evaluate(n=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").some(l=>l.listName===n),listName),true);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").some(l=>l.listName==="Unsaved desktop draft")),false);
    await resize(1440,850);await composer.getByRole("button",{name:"Close",exact:true}).click();await composer.waitFor({state:"hidden"});await phone.waitFor({state:"detached"});
    desktopInput=await beginDesktopRename();
    await desktopInput.fill("Explicit desktop handoff");await desktopInput.evaluate(el=>el.setSelectionRange(2,9));
    await resize(390,840);
    assert.equal(await input.inputValue(),"Explicit desktop handoff");assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[2,9]);
    await composer.getByRole("button",{name:"Save",exact:true}).click();await composer.waitFor({state:"hidden"});
    await phone.locator(".phone-section-title h2").getByText("Explicit desktop handoff",{exact:true}).waitFor();
    const after=await p.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").map(l=>l.listName));
    assert.equal(after.filter(n=>n==="Explicit desktop handoff").length,1);assert.ok(!after.includes(listName));
    // The desktop inline task entry is literal text. Transfer without
    // auto-saving, without parsing its words as a date/time, and without
    // redirecting to a different list.
    await p.setViewportSize({width:1440,height:850});await p.locator(".desktop-planner").waitFor({state:"visible"});
    const quick=p.locator(".quick-add"),quickInput=quick.locator("#quick-add-title"),destination=quick.locator("#quick-add-destination");
    const custom=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".custom-list-name").getByText("Explicit desktop handoff",{exact:true})});
    const customId=(await custom.getAttribute("id")).slice(4),literal="Call tomorrow at 09:30";
    const readTasks=()=>p.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("weekToDo",4);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      try{return (await new Promise((resolve,reject)=>{const r=db.transaction("todo_lists").objectStore("todo_lists").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})).flat().map(t=>({text:t.text,listId:t.listId,time:t.time}));}finally{db.close()}});
    const entry=custom.locator(".new-todo-input");
    await entry.fill(literal);await entry.evaluate(el=>el.setSelectionRange(4,12));
    await p.setViewportSize({width:390,height:840});await quick.waitFor({state:"visible"});
    await p.waitForFunction(()=>document.activeElement?.id==="quick-add-title");
    assert.equal(await quickInput.inputValue(),literal);assert.deepEqual(await quickInput.evaluate(el=>[el.selectionStart,el.selectionEnd]),[4,12]);
    assert.equal(await destination.getAttribute("data-selected-value"),"list:"+customId);
    assert.ok(!(await readTasks()).some(t=>t.text===literal));
    await quick.locator(".quick-add-continue").click();await p.waitForFunction(()=>document.querySelector("#quick-add-title")?.value==="");
    assert.deepEqual((await readTasks()).filter(t=>t.text===literal),[{text:literal,listId:customId,time:null}]);
    await quickInput.fill("Follow-up tomorrow at 6 pm");assert.equal(await destination.getAttribute("data-selected-value"),"date:");
    assert.match(await quick.locator(".quick-add-chip").last().innerText(),/18:00/);
    await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
    await p.setViewportSize({width:1440,height:850});
    const dated=p.locator(".desktop-planner .to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}).locator(".new-todo-input");
    await dated.fill("Cancel dated inline draft");await p.setViewportSize({width:390,height:840});await quick.waitFor({state:"visible"});
    assert.equal(await quickInput.inputValue(),"Cancel dated inline draft");assert.equal(await destination.getAttribute("data-selected-value"),"date:");
    await quick.locator(".quick-add-close").click();await quick.waitFor({state:"hidden"});
    assert.ok(!(await readTasks()).some(t=>t.text==="Cancel dated inline draft"));
    // During the wide composer's visual retirement, the hidden phone
    // component is still mounted but must not supply a desktop search scope.
    await tabs.nth(2).click();
    const selected=phone.locator(".phone-list-card").filter({hasText:"Explicit desktop handoff"});
    if(await selected.isVisible())await selected.click();
    await phone.locator(".phone-section-title h2").getByText("Explicit desktop handoff",{exact:true}).waitFor();
    await phone.getByRole("button",{name:"Rename list",exact:true}).click();await resize(1440,850);
    await p.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await composer.elementHandle());
    const retiring=await composer.evaluate(async el=>{el.querySelector(".phone-composer-heading button").click();await new Promise(requestAnimationFrame);return el.isConnected&&!el.open&&Number(getComputedStyle(el).opacity)>0;});
    assert.ok(retiring,"the phone component is retained during its visual departure");
    await p.keyboard.press("Control+k");const search=p.locator(".global-search");await search.waitFor({state:"visible"});
    assert.equal(await search.locator(".search-scope").count(),0);
    await search.locator("input").fill(literal);await search.getByRole("option").filter({hasText:literal}).first().click();await search.waitFor({state:"hidden"});
    const target=custom.locator(".inline-todo-item").filter({hasText:literal}).locator(".inline-task-details");
    await p.waitForFunction(el=>document.activeElement===el,await target.elementHandle());
    assert.deepEqual(errors,[]);
    console.log("List composer input identity, selection, desktop Save and cancelled responsive rename passed.");
  } finally {await responsive.close();}
  await require("./plannerConfirmations.browser.cjs").reviewConfirmations(browser, "chromium");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
