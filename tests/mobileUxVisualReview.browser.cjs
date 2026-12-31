const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});let fails=0;
for(const style of ["classic","lagoon","glassClear"])for(const width of [320,390]){
 const height=width===667?375:840,ctx=await browser.newContext({viewport:{width,height},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce",isMobile:true,hasTouch:true}),p=await ctx.newPage();p.setDefaultTimeout(8000);let stage="setup";const errors=[];p.on("pageerror",e=>errors.push(e.message));const check=(name,actual,wanted)=>{const pass=JSON.stringify(actual)===JSON.stringify(wanted);if(!pass)fails++;console.log("UX_DATE_IME",JSON.stringify({style,width,name,actual,wanted,pass}));};
 try{await p.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");const w=p.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();if(style!=="classic")await w.locator('.welcome-style-card[data-style="'+style+'"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
 const mobile=p.locator(".phone-planner"),q=p.locator(".quick-add"),m=p.locator("#toDoModal"),title="Date keyboard target";
 await mobile.locator(".phone-add").click();await q.locator("#quick-add-title").fill(title);await q.locator(".quick-add-submit").click();await q.waitFor({state:"hidden"});await mobile.getByText(title,{exact:true}).waitFor();
 const size=async(height,top)=>{await p.evaluate(({height,top})=>{const vv=window.visualViewport;for(const [key,value] of Object.entries({height,offsetTop:top,scale:1}))Object.defineProperty(vv,key,{configurable:true,value});vv.dispatchEvent(new Event("resize"));},{height,top});await p.waitForTimeout(220);};
 const reset=async()=>{await p.evaluate(()=>{const vv=window.visualViewport;for(const key of ["height","offsetTop","scale"])delete vv[key];vv.dispatchEvent(new Event("resize"))});await p.waitForTimeout(220);};
 const boxes=async(d,label,top,bottom)=>{const geo=await d.evaluate(el=>{const a=el.getBoundingClientRect(),f=document.activeElement?.getBoundingClientRect();return {top:a.top,bottom:a.bottom,left:a.left,right:a.right,focusTop:f?.top,focusBottom:f?.bottom,focused:el.contains(document.activeElement),scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}});check(label+" dialog within visible viewport",geo.top>=top-1&&geo.bottom<=bottom+1&&geo.left>=-1&&geo.right<=width+1,true);check(label+" focus visible",geo.focused&&geo.focusTop>=Math.max(top,geo.top)-1&&geo.focusBottom<=Math.min(bottom,geo.bottom)+1,true);check(label+" no horizontal overflow",geo.scrollWidth<=geo.clientWidth+1,true);};
 async function audit(d,label){
 const field=d.locator("input");await d.waitFor();
 const trigger=label==="recurrence"?m.locator("#repeat-until-date-trigger"):mobile.locator(".batch-form .date-field-trigger");
 const original=await trigger.getAttribute("data-selected-value");
 for(const mode of ["Enter","Escape","nativeCancel","legacyEnter","legacyEscape"]){
  if(!await d.isVisible()){await trigger.click();await d.waitFor();}
  await field.fill("2030-05-12");await field.focus();
  if(mode.startsWith("legacy")){
   const key=mode.endsWith("Enter")?"Enter":"Escape";await field.evaluate((el,key)=>el.dispatchEvent(new KeyboardEvent("keydown",{key,keyCode:229,bubbles:true,cancelable:true})),key);
  }else{
   await field.dispatchEvent("compositionstart",{data:""});
   if(mode==="nativeCancel")await d.dispatchEvent("cancel",{cancelable:true});else await p.keyboard.press(mode);
  }
  const stayed=await d.isVisible();check(label+" "+mode+" protected dialog",stayed,true);
  if(stayed){check(label+" "+mode+" draft",await field.inputValue(),"2030-05-12");await field.dispatchEvent("compositionend",{data:""});}
  check(label+" "+mode+" no committed date",await trigger.getAttribute("data-selected-value"),original);
 }
 if(!await d.isVisible()){await trigger.click();await d.waitFor();}
 await d.getByRole("button",{name:"Close",exact:true}).click();await d.waitFor({state:"hidden"});
}
 stage="recurrence";await mobile.getByRole("button",{name:"Details for "+title,exact:true}).click();await m.waitFor();await p.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));await m.locator("#btnTaskOptionMenu").click();await m.locator(".dropdown-menu.show").getByText("Recurring tasks",{exact:true}).click();const panel=m.locator(".task-extra-panel");await panel.waitFor();await panel.locator("#task-repeat-frequency").click();await panel.getByRole("option",{name:"Daily",exact:true}).click();await panel.locator("#task-repeat-end").click();await panel.getByRole("option",{name:"Until Date",exact:true}).click();await panel.locator("#repeat-until-date-trigger").click();await audit(m.locator("#repeat-until-date-dialog"),"recurrence");check("recurrence no commit",await panel.locator("#repeat-until-date-trigger").getAttribute("data-selected-value"),"");await panel.getByRole("button",{name:"Close",exact:true}).click();await panel.waitFor({state:"hidden"});await m.locator(".task-details-close").click();await m.waitFor({state:"hidden"});
 stage="batch";await mobile.getByRole("button",{name:"Select tasks",exact:true}).click();const batch=mobile.locator(".batch-form");await batch.getByRole("button",{name:"Select all unfinished"}).click();const trigger=batch.locator(".date-field-trigger"),previous=await trigger.getAttribute("data-selected-value");await trigger.click();await audit(batch.locator(".app-date-dialog"),"batch");check("batch date did not commit",await trigger.getAttribute("data-selected-value"),previous);check("selection retained",await batch.getByRole("status").textContent(),"1 selected");check("no page errors",errors,[]);
 }catch(e){fails++;console.log("UX_DATE_IME_ERROR",JSON.stringify({style,width,stage,error:String(e)}))}finally{await ctx.close()}
}await browser.close();if(fails)process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});