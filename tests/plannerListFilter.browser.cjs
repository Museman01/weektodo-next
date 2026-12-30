const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:840},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button");
  await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
  const field=mobile.getByRole("textbox",{name:"Filter lists",exact:true}),cards=mobile.locator(".phone-list-card strong");
  assert.equal(await field.count(),0);
  const longName="Research 北部 "+ "long".repeat(20);
  const names=["Ｒｅｓｅａｒｃｈ 北部","Home","Café","Research 南部",longName,"Shopping","Garden"];
  for(const name of names){
   await mobile.locator(".phone-new-list").click();await mobile.locator("#phone-draft").fill(name);
   await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
   await mobile.locator(".phone-section-title .bi-arrow-left").click();
  }
  const initial=await cards.allTextContents();await field.waitFor();assert.deepEqual(initial.slice(-names.length),names);
  // To Do-style list rows: a readable name, a trailing count of pending
  // tasks and a done icon; the complete/total wording remains accessible.
  const listCard=name=>mobile.locator(".phone-list-card").filter({has:page.getByText(name,{exact:true})});
  const quick=page.locator(".quick-add");
  const addTask=async text=>{
    await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill(text);
    await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
    await mobile.getByText(text,{exact:true}).waitFor();
  };
  await listCard("Home").tap();
  await addTask("Home pending");await addTask("Home done");
  await mobile.locator(".phone-task").filter({hasText:"Home done"}).locator(".phone-check").tap();
  await mobile.locator(".phone-section-title .bi-arrow-left").tap();
  await page.waitForFunction(()=>[...document.querySelectorAll(".phone-list-card")].find(el=>el.querySelector("strong").textContent==="Home")?.querySelector(".phone-list-count").textContent.trim()==="1");
  assert.ok(await listCard("Home").getByText("1 of 2 complete",{exact:true}).count());
  await listCard("Café").tap();await addTask("Cafe done");
  await mobile.locator(".phone-task").filter({hasText:"Cafe done"}).locator(".phone-check").tap();
  await mobile.locator(".phone-section-title .bi-arrow-left").tap();
  await listCard("Café").locator(".phone-list-count .bi-check2").waitFor();
  assert.ok(await listCard("Café").getByText("1 of 1 complete",{exact:true}).count());
  assert.equal((await listCard("Garden").locator(".phone-list-count").innerText()).trim(),"");
  for(const viewport of [{width:320,height:840},{width:390,height:840},{width:667,height:375}]){
    await page.setViewportSize(viewport);
    const check=await mobile.locator(".phone-list-index").evaluate(el=>{
      const list=[...el.querySelectorAll(".phone-list-card")],newList=el.querySelector(".phone-new-list");
      const x=n=>n.getBoundingClientRect().left, iconX=x(list[0].querySelector(".phone-list-icon"));
      return {width:el.clientWidth,scroll:el.scrollWidth,rows:list.every(n=>{
        const r=n.getBoundingClientRect(),title=n.querySelector("strong"),b=title.getBoundingClientRect(),c=n.querySelector(".phone-list-count").getBoundingClientRect();
        return r.height>=44&&parseFloat(getComputedStyle(title).fontSize)>=16&&b.right<=c.left+1&&Math.abs(x(n.querySelector(".phone-list-icon"))-iconX)<=1;
      }),plusAligned:Math.abs(x(newList.querySelector(".phone-list-icon"))-iconX)<=2};
    });
    assert.ok(check.rows&&check.plusAligned&&check.scroll<=check.width+1,JSON.stringify(check));
  }
  await page.setViewportSize({width:320,height:840});
  console.log("320/390 portrait and landscape list rows: pending count, all-done icon, accessible progress, long titles and aligned new-list action passed.");

  await field.fill("research 北部");
  assert.deepEqual(await cards.allTextContents(),[names[0],longName]);
  assert.equal(await mobile.locator(".phone-list-filter-count").textContent(),`2 of ${initial.length} lists`);
  const clear=mobile.locator(".phone-list-filter-clear");const rect=await clear.boundingBox();assert.ok(rect.height>=44&&rect.width>=44&&rect.x+rect.width<=321,JSON.stringify(rect));
  assert.ok(await mobile.locator(".phone-list-index").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await field.dispatchEvent("compositionstart",{data:""});
  await field.press("Enter");await field.press("Escape");
  assert.equal(await field.inputValue(),"research 北部");
  assert.deepEqual(await cards.allTextContents(),[names[0],longName]);
  await field.dispatchEvent("compositionend",{data:""});
  await field.press("Enter");
  const heading=mobile.locator(".phone-section-title h2");await heading.getByText(names[0],{exact:true}).waitFor();
  await page.waitForFunction(el=>document.activeElement===el,await heading.elementHandle());
  await mobile.locator(".phone-section-title .bi-arrow-left").click();
  await field.waitFor();assert.equal(await field.inputValue(),"research 北部");
  assert.deepEqual(await cards.allTextContents(),[names[0],longName]);
  await page.waitForFunction(el=>document.activeElement===el,await field.elementHandle());
  // Tapping a filtered card returns to that card, not the input keyboard.
  await mobile.locator(".phone-list-card").filter({hasText:longName}).tap();
  await heading.getByText(longName,{exact:true}).waitFor();
  await mobile.locator(".phone-section-title .bi-arrow-left").tap();
  const filteredCard=mobile.locator(".phone-list-card").filter({hasText:longName});
  await page.waitForFunction(el=>document.activeElement===el,await filteredCard.elementHandle());
  assert.equal(await field.inputValue(),"research 北部");
  await field.fill("CAFE");assert.deepEqual(await cards.allTextContents(),["Café"]);
  await field.fill("no matches");await mobile.getByText("No matching lists",{exact:true}).waitFor();assert.equal(await cards.count(),0);
  await clear.click();assert.deepEqual(await cards.allTextContents(),initial);assert.equal(await field.inputValue(),"");
  await field.fill("Garden");await field.press("Escape");assert.deepEqual(await cards.allTextContents(),initial);
  await field.fill("Research");await tabs.nth(0).click();await tabs.nth(2).click();assert.equal(await field.inputValue(),"");
  assert.deepEqual(await cards.allTextContents(),initial);
  // A long index is tall enough that opening a short list otherwise
  // throws away the user's scroll position. Restore the actual card.
  const more=Array.from({length:12},(_,i)=>"Navigation list "+(i+1));
  for(const name of more){
   await mobile.locator(".phone-new-list").click();await mobile.locator("#phone-draft").fill(name);
   await mobile.locator(".phone-save").click();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
   await mobile.locator(".phone-section-title .bi-arrow-left").click();
  }
  // List creation/rename use a native bottom sheet. Simulate Android's
  // visual viewport shrinking and moving independently from the layout.
  const composer=mobile.locator(".phone-composer"),draft=mobile.locator("#phone-draft"),save=mobile.locator(".phone-save");
  const createButton=mobile.locator(".phone-new-list"),close= composer.getByRole("button",{name:"Close",exact:true});
  const setViewport=async(height,offsetTop,scale=1)=>page.evaluate(({height,offsetTop,scale})=>{
    const vv=window.visualViewport;
    for(const [key,value] of Object.entries({height,offsetTop,scale}))Object.defineProperty(vv,key,{configurable:true,value});
    vv.dispatchEvent(new Event("resize"));vv.dispatchEvent(new Event("scroll"));
  },{height,offsetTop,scale});
  const resetViewport=()=>page.evaluate(()=>{
    const vv=window.visualViewport;
    for(const key of ["height","offsetTop","scale"])delete vv[key];
    vv.dispatchEvent(new Event("resize"));
  });
  const checkSheet=async(top,bottom)=>page.waitForFunction(({top,bottom})=>{
    const d=document.querySelector(".phone-composer"),r=d.getBoundingClientRect();
    return d.open&&r.top>=top-1&&r.bottom<=bottom+1&&d.scrollWidth<=d.clientWidth+1;
  },{top,bottom});
  await createButton.scrollIntoViewIfNeeded();
  const beforeCreate=await page.evaluate(()=>scrollY);
  assert.ok(beforeCreate>200);
  await createButton.tap();await draft.fill("Unsaved draft");
  await setViewport(252,38);await checkSheet(38,290);
  assert.equal(await draft.evaluate(el=>document.activeElement===el),true);
  assert.ok((await save.boundingBox()).y+(await save.boundingBox()).height<=291);
  await draft.dispatchEvent("compositionstart",{data:""});
  await draft.press("Enter");await draft.press("Escape");
  assert.ok(await composer.isVisible());assert.equal(await draft.inputValue(),"Unsaved draft");
  await draft.dispatchEvent("compositionend",{data:""});
  await setViewport(180,42);await checkSheet(42,222);
  await save.scrollIntoViewIfNeeded();
  assert.ok((await save.boundingBox()).y+(await save.boundingBox()).height<=223);
  await setViewport(252,38,2);
  await page.waitForFunction(()=>!document.querySelector(".phone-composer").style.getPropertyValue("--composer-viewport-height"));
  await resetViewport();
  await page.setViewportSize({width:320,height:390});await checkSheet(0,390);
  await page.setViewportSize({width:320,height:840});
  await close.tap();await composer.waitFor({state:"hidden"});
  await page.waitForFunction(el=>document.activeElement===el,await createButton.elementHandle());
  assert.ok(Math.abs(await page.evaluate(()=>scrollY)-beforeCreate)<=3);
  assert.equal(await composer.evaluate(el=>el.style.getPropertyValue("--composer-viewport-height")),"");
  // A filtered index stays intact on Cancel; a successful create opens
  // the actual new list with a visible heading, not a stale index offset.
  await field.fill("Navigation");
  await createButton.tap();await draft.fill("Discard this");await draft.press("Escape");
  await composer.waitFor({state:"hidden"});assert.equal(await field.inputValue(),"Navigation");
  await createButton.tap();await draft.fill("Created from filtered index");
  await setViewport(252,38);await checkSheet(38,290);
  await save.tap();await composer.waitFor({state:"hidden"});await resetViewport();
  await heading.getByText("Created from filtered index",{exact:true}).waitFor();
  await page.waitForFunction(()=>scrollY===0&&document.activeElement?.tagName==="H2");
  const rename=mobile.getByRole("button",{name:"Rename list",exact:true});
  await rename.tap();await draft.fill("Renamed in compact viewport");
  await setViewport(252,38);await checkSheet(38,290);
  await save.tap();await composer.waitFor({state:"hidden"});await resetViewport();
  await heading.getByText("Renamed in compact viewport",{exact:true}).waitFor();
  await page.waitForFunction(el=>document.activeElement===el,await rename.elementHandle());
  await mobile.getByRole("button",{name:"All lists",exact:true}).tap();
  const createdCard=mobile.locator(".phone-list-card").filter({hasText:"Renamed in compact viewport"});
  await page.waitForFunction(el=>document.activeElement===el,await createdCard.elementHandle());
  assert.equal(await field.inputValue(),"");
  console.log("Mobile list composer: shifted keyboard, short viewport, pinch, IME, cancellation/scroll restoration, new list and rename focus passed.");
  const card=mobile.locator(".phone-list-card").filter({has:page.getByText("Navigation list 7",{exact:true})});
  await card.evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-220,behavior:"instant"}));
  const toggle=mobile.locator(".phone-dock-toggle");
  if(await toggle.getAttribute("aria-expanded")==="true")await toggle.click();
  // Allow the browser to settle the programmatic index scroll and dock state.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const Y=await page.evaluate(()=>scrollY),offset=(await card.boundingBox()).y;
  assert.ok(Y>200,"the index should have meaningful scroll");
  await card.tap();await heading.getByText("Navigation list 7",{exact:true}).waitFor();
  await page.waitForFunction(()=>scrollY===0&&document.activeElement?.tagName==="H2");
  await mobile.locator(".phone-section-title .bi-arrow-left").tap();
  await page.waitForFunction(el=>document.activeElement===el,await card.elementHandle());
  const restoredY=await page.evaluate(()=>scrollY),restoredOffset=(await card.boundingBox()).y;
  // With a responsive heading, the card's absolute document coordinate may
  // change (e.g. after focus/viewport reflow). The user's reading position is
  // its screen coordinate, not a raw scrollY that can no longer match both.
  assert.ok(restoredY>200&&Math.abs(restoredOffset-offset)<=2,JSON.stringify({message:"same list remains at same screen position",Y,restoredY,offset,restoredOffset}));
  console.log("List index visual anchor",JSON.stringify({Y,restoredY,offset,restoredOffset}));
  assert.equal(await toggle.getAttribute("aria-expanded"),"false");
  await card.press("Enter");await heading.getByText("Navigation list 7",{exact:true}).waitFor();
  await mobile.getByRole("button",{name:"All lists",exact:true}).press("Enter");
  await page.waitForFunction(el=>document.activeElement===el,await card.elementHandle());
  assert.ok(Math.abs((await card.boundingBox()).y-offset)<=2);
  // Keep the original list-index reading position even when the user
  // temporarily consults Today before returning to the same list.
  const dockOffset=(await card.boundingBox()).y,dockY=await page.evaluate(()=>scrollY);
  await card.tap();await heading.getByText("Navigation list 7",{exact:true}).waitFor();
  if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
  await tabs.nth(0).tap();await mobile.locator(".phone-tasks").waitFor();
  if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
  await tabs.nth(2).tap();await heading.getByText("Navigation list 7",{exact:true}).waitFor();
  await mobile.getByRole("button",{name:"All lists",exact:true}).tap();
  await page.waitForFunction(el=>document.activeElement===el,await card.elementHandle());
  const dockReturnOffset=(await card.boundingBox()).y,dockReturnY=await page.evaluate(()=>scrollY);
  console.log("List index dock return visual anchor",JSON.stringify({dockOffset,dockY,dockReturnOffset,dockReturnY}));
  assert.ok(dockReturnY>200&&Math.abs(dockReturnOffset-dockOffset)<=2);
  assert.equal(await toggle.getAttribute("aria-expanded"),"false");
  // A filtered index's query still clears when leaving the Lists tab.
  await field.fill("Navigation list 7");await card.tap();
  await heading.getByText("Navigation list 7",{exact:true}).waitFor();
  if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
  await tabs.nth(0).tap();await mobile.locator(".phone-tasks").waitFor();
  if(await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
  await tabs.nth(2).tap();await heading.getByText("Navigation list 7",{exact:true}).waitFor();
  await mobile.getByRole("button",{name:"All lists",exact:true}).tap();
  await field.waitFor();assert.equal(await field.inputValue(),"");
  await page.waitForFunction(el=>document.activeElement===el,await card.elementHandle());
  assert.deepEqual(errors,[]);
  console.log("320px list navigation preserves filtered card focus, scroll offset and compact dock; keyboard return works.");
  console.log("320px mobile list-name filter, threshold, Unicode, exact live counts, long name wrapping, keyboard opening and focus, query clear, navigation and preserved ordering passed.");
  await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
