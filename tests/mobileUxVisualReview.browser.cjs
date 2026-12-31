const {firefox}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await firefox.launch();let fails=0;
for(const style of ["classic","lagoon","glassClear"])for(const reducedMotion of ["no-preference","reduce"]){
 const ctx=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion}),page=await ctx.newPage();page.setDefaultTimeout(7000);let stage="setup";const errors=[];page.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)fails++;console.log("UX_LIST_COMPOSER_RESIZE",JSON.stringify({style,reducedMotion,name,actual,wanted,pass}));};
 try{await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const w=page.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();if(style!=="classic")await w.locator('.welcome-style-card[data-style="'+style+'"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
 const mobile=page.locator(".phone-planner"),composer=page.locator(".phone-composer"),field=composer.locator("#phone-draft"),newList=mobile.locator(".phone-new-list"),tabs=mobile.locator(".phone-dock-destinations button");
 await mobile.locator(".phone-add").waitFor();await tabs.nth(2).click();
 async function resize(width,height){await page.setViewportSize({width,height});await page.waitForTimeout(400);}
 async function state(label,value,range){const visible=await composer.isVisible();check(label+" dialog visible",visible,true);if(visible){check(label+" value",await field.inputValue(),value);check(label+" focus",await field.evaluate(e=>document.activeElement===e),true);check(label+" selection",await field.evaluate(e=>[e.selectionStart,e.selectionEnd]),range);}return visible;}
 stage="new list draft";await newList.click();await field.fill("Unsaved responsive list");await field.evaluate(e=>e.setSelectionRange(4,12));for(const width of [1440,390,1440,390,1440]){await page.setViewportSize({width,height:840});await page.waitForTimeout(70);}await page.waitForTimeout(400);await state("rapid resize desktop","Unsaved responsive list",[4,12]);await resize(390,840);await state("rapid resize phone","Unsaved responsive list",[4,12]);
 await resize(1440,850);await state("new list desktop","Unsaved responsive list",[4,12]);check("desktop planner behind dialog",await page.locator(".desktop-planner").isVisible(),true);
 await resize(390,840);if(!await state("new list phone","Unsaved responsive list",[4,12])){await tabs.nth(2).click();await newList.click();}
 // Explicit save after the rotation, never save an abandoned draft.
 await field.fill("Responsive actual list");await composer.getByRole("button",{name:"Save",exact:true}).click();await composer.waitFor({state:"hidden"});
 await mobile.locator(".phone-section-title h2").getByText("Responsive actual list",{exact:true}).waitFor();
 stage="rename draft";await mobile.getByRole("button",{name:"Rename list",exact:true}).click();await field.fill("Responsive pending rename");await field.evaluate(e=>e.setSelectionRange(6,14));
 await resize(1440,850);let visible=await state("rename desktop","Responsive pending rename",[6,14]);if(visible){await composer.getByRole("button",{name:"Close",exact:true}).click();await composer.waitFor({state:"hidden"});}
 await resize(390,840);
 const names=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").map(x=>x.listName));
 check("cancelled rename did not change list",(await names()).filter(n=>n==="Responsive actual list").length,1);check("cancelled rename never persisted",(await names()).includes("Responsive pending rename"),false);
 if(visible)check("desktop composer really closed",await composer.isVisible(),false);
 await tabs.nth(2).click();await newList.waitFor({state:"visible"});await newList.click();await field.fill("Desktop explicit list");await field.evaluate(e=>e.setSelectionRange(3,9));await resize(1440,850);
 const saveVisible=await state("explicit desktop save draft","Desktop explicit list",[3,9]);if(saveVisible){await composer.getByRole("button",{name:"Save",exact:true}).click();await composer.waitFor({state:"hidden"});await page.waitForFunction(()=>JSON.parse(localStorage.getItem("customTodoListIds")||"[]").some(x=>x.listName==="Desktop explicit list"));}
 check("desktop explicit save creates exactly one list",(await names()).filter(n=>n==="Desktop explicit list").length,1);check("no page errors",errors,[]);
 }catch(e){fails++;console.log("UX_LIST_COMPOSER_RESIZE_ERROR",JSON.stringify({style,reducedMotion,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(fails)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});