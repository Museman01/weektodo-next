const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  for(const timezoneId of ["Asia/Shanghai","UTC"]) {
   const context=await browser.newContext({viewport:{width:390,height:840},locale:"en-US",timezoneId,isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});
   await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
   const welcome=page.locator("#welcomeModal");
   await welcome.getByRole("button",{name:/Next/}).waitFor();
   for(let i=0;i<3;i++)await welcome.getByRole("button",{name:/Next/}).click();
   await welcome.getByRole("button",{name:"Start planning"}).click();
   await welcome.waitFor({state:"hidden"});
   const mobile=page.locator(".phone-planner"),quick=page.locator(".quick-add"),modal=page.locator("#toDoModal");
   const week=mobile.locator(".phone-week"),grid=week.locator(".phone-week-grid");
   const active=grid.locator("[aria-pressed=true]"),picker=week.locator(".planner-date-trigger"),popup=week.locator(".planner-date-popover");
   async function selectWeek() {
     await mobile.locator(".phone-add").waitFor();
     await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).click();
     await active.waitFor();
   }
   async function gotoDay(date) {
     const current=await active.getAttribute("data-week-day");
     const key=date.replaceAll("-","");
     if(current!==key) {
       const button=grid.locator('[data-week-day="'+key+'"]');
       if(await button.count()) await button.click();
       else {
         await picker.click();await popup.waitFor({state:"visible"});
         const delta=(Number(key.slice(0,4))-Number(current.slice(0,4)))*12+Number(key.slice(4,6))-Number(current.slice(4,6));
         for(let i=0;i<Math.abs(delta);i++)await popup.getByRole("button",{name:delta>0?"Next period":"Previous period"}).click();
         const raw=date.split("-").map(Number).join("-");
         await popup.locator('[data-day="'+raw+'"]:not(:disabled)').click();
         await popup.waitFor({state:"hidden"});
       }
     }
     assert.equal(await active.getAttribute("data-week-day"),key);
     await mobile.locator(".phone-tasks").locator(".phone-task-list,.phone-empty strong").first().waitFor({state:"visible"});
   }
   async function add(title) {
     await mobile.locator(".phone-add").click();await quick.locator("#quick-add-title").fill(title);
     assert.equal(await quick.locator("#quick-add-destination").getAttribute("data-selected-value"),"date:");
     await quick.locator(".quick-add-submit").click();await quick.waitFor({state:"hidden"});
     await mobile.getByText(title,{exact:true}).waitFor();
   }
   async function open(title) {
     await mobile.getByRole("button",{name:"Details for "+title,exact:true}).click();
     await modal.locator(".task-title-display").getByText(title,{exact:true}).waitFor();
     await page.waitForFunction(()=>document.querySelector("#toDoModal")?.contains(document.activeElement));
     await modal.locator("#btnTaskOptionMenu").click();
     await modal.locator(".dropdown-menu.show").getByText("Recurring tasks",{exact:true}).click();
     const panel=modal.locator(".task-extra-panel");await panel.waitFor();return panel;
   }
   async function choose(panel,id,label) {
     await panel.locator("#"+id).click();await panel.getByRole("option",{name:label,exact:true}).click();
   }
   async function save(panel) {
     await panel.getByRole("button",{name:"Done",exact:true}).click();await panel.waitFor({state:"hidden"});
     await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   }
   async function close(panel) {
     await panel.getByRole("button",{name:"Close",exact:true}).click();await panel.waitFor({state:"hidden"});
     await modal.locator(".task-details-close").click();await modal.waitFor({state:"hidden"});
   }
   await selectWeek();await gotoDay("2026-12-31");
   await add("DailyUntilTest");let panel=await open("DailyUntilTest");
   await choose(panel,"task-repeat-frequency","Daily");
   await choose(panel,"task-repeat-end","Until Date");
   const trigger=panel.locator("#repeat-until-date-trigger");
   assert.equal(await trigger.getAttribute("aria-invalid"),"true");
   assert.equal(await trigger.getAttribute("aria-describedby"),"repeat-enddate-error");
   assert.ok(await panel.locator("#repeat-enddate-error").isVisible());
   await trigger.click();
   const dateDialog=panel.locator("#repeat-until-date-dialog");await dateDialog.waitFor({state:"visible"});
   const invalid=dateDialog.locator("#repeat-until-date-input");
   const draftError=dateDialog.locator("#repeat-until-date-draft-error");
   // A phone keyboard can shrink only the visual viewport. Keep both the
   // manual entry and a keyboard-focused date/footer reachable.
   const fitDateField=async(top,bottom)=>{
     await page.waitForFunction(({top,bottom})=>{
       const d=document.querySelector("#repeat-until-date-dialog"),a=d.getBoundingClientRect(),
         f=document.activeElement,b=f.getBoundingClientRect();
       return a.top>=top-1&&a.bottom<=bottom+1&&d.contains(f)&&b.top>=a.top-1&&b.bottom<=a.bottom+1;
     },{top,bottom});
   };
   await invalid.focus();
   await page.evaluate(()=>{
     const vv=window.visualViewport;
     for(const [key,value] of Object.entries({height:182,offsetTop:60,scale:1}))Object.defineProperty(vv,key,{configurable:true,value});
     vv.dispatchEvent(new Event("resize"));
   });
   await fitDateField(60,242);
   await dateDialog.locator(".planner-date-footer button").last().evaluate(el=>el.focus({preventScroll:true}));
   await fitDateField(60,242);
   await page.evaluate(()=>{const vv=window.visualViewport;for(const k of ["height","offsetTop","scale"])delete vv[k];vv.dispatchEvent(new Event("resize"));});
   await fitDateField(0,840);
   await invalid.fill("2026-02-31");
   assert.equal(await invalid.getAttribute("aria-invalid"),"true");
   assert.equal(await invalid.getAttribute("aria-describedby"),"repeat-until-date-draft-error");
   assert.equal(await draftError.textContent(),"Enter a valid date (YYYY-MM-DD).");
   await invalid.fill("2026-12-30");assert.ok(await dateDialog.getByRole("button",{name:"Done",exact:true}).isDisabled());
   assert.equal(await draftError.textContent(),"Choose a date on or after 2026-12-31.");
   const gap=await invalid.evaluate(el=>document.getElementById("repeat-until-date-draft-error").getBoundingClientRect().top-el.getBoundingClientRect().bottom);
   assert.ok(gap>=0&&gap<=12,"date error directly follows field: "+gap);
   const calendar=dateDialog.locator(".planner-date-popover");
   assert.ok(await calendar.getByRole("button",{name:"Previous period"}).isDisabled());
   const minDay=calendar.locator('[data-day="2026-12-31"]');
   assert.equal(await minDay.getAttribute("tabindex"),"0");
   assert.ok(await calendar.locator('[data-day="2026-12-30"]').isDisabled());
   await minDay.focus();await page.keyboard.press("PageUp");
   await page.waitForFunction(()=>document.activeElement?.dataset.day==="2026-12-31");
   await invalid.fill("2027-01-02");
   assert.equal(await invalid.getAttribute("aria-invalid"),null);
   assert.equal(await invalid.getAttribute("aria-describedby"),null);
   assert.equal(await draftError.count(),0);
   // The calendar follows a valid typed date and never steals text input focus.
   await calendar.locator('[data-day="2027-1-2"][aria-pressed=true][tabindex="0"]').waitFor();
   assert.ok(await invalid.evaluate(el=>document.activeElement===el));
   await invalid.dispatchEvent("compositionstart",{data:""});
   await dateDialog.dispatchEvent("cancel",{cancelable:true});
   assert.ok(await dateDialog.isVisible());assert.equal(await invalid.inputValue(),"2027-01-02");
   assert.equal(await trigger.getAttribute("data-selected-value"),"");
   await invalid.dispatchEvent("compositionend",{data:""});
   await dateDialog.getByRole("button",{name:"Done",exact:true}).click();await dateDialog.waitFor({state:"hidden"});
   assert.equal(await trigger.getAttribute("aria-invalid"),null);
   assert.equal(await panel.locator("#repeat-enddate-error").count(),0);
   await save(panel);
   for(const date of ["2026-12-31","2027-01-01","2027-01-02"]) {
     await gotoDay(date);await mobile.getByText("DailyUntilTest",{exact:true}).waitFor();
   }
   await gotoDay("2027-01-03");assert.equal(await mobile.getByText("DailyUntilTest",{exact:true}).count(),0);
   if(timezoneId==="Asia/Shanghai") {
     await gotoDay("2027-01-15");
     for(const [title,days] of [["MonthMixedTest","15,-1"],["MonthLastTest","-1"]]) {
       await add(title);panel=await open(title);
       await choose(panel,"task-repeat-frequency","Days of Month");
       const dayField=panel.locator(".day-of-month");
       await dayField.fill("0,32");
       assert.equal(await dayField.getAttribute("aria-invalid"),"true");
       assert.equal(await dayField.getAttribute("aria-describedby"),"repeat-monthday-error");
       assert.ok(await panel.locator("#repeat-monthday-error").isVisible());
       await dayField.fill(days);
       assert.equal(await dayField.getAttribute("aria-invalid"),null);
       assert.equal(await panel.locator("#repeat-monthday-error").count(),0);
       await save(panel);
     }
     for(const [date,mixed,last] of [["2027-01-31",true,true],["2027-02-15",true,false],["2027-02-28",true,true],["2027-03-01",false,false]]) {
       await gotoDay(date);
       for(const [title,present] of [["MonthMixedTest",mixed],["MonthLastTest",last]]) {
         const task=mobile.getByText(title,{exact:true});if(present)await task.waitFor();else assert.equal(await task.count(),0);
       }
     }
   }
   await page.reload();await selectWeek();await gotoDay("2027-01-02");
   panel=await open("DailyUntilTest");assert.equal(await panel.locator("#repeat-until-date-trigger").getAttribute("data-selected-value"),"2027-01-02");await close(panel);
   await gotoDay("2027-01-03");assert.equal(await mobile.getByText("DailyUntilTest",{exact:true}).count(),0);
   if(timezoneId==="Asia/Shanghai") {
     await gotoDay("2027-02-28");
     for(const [title,days] of [["MonthMixedTest","15,-1"],["MonthLastTest","-1"]]) {
       panel=await open(title);
       assert.equal(await panel.locator("#task-repeat-frequency span").innerText(),"Days of Month");
       assert.equal(await panel.locator(".day-of-month").inputValue(),days);
       await close(panel);
     }
   }
   assert.deepEqual(errors,[]);
   console.log("Recurring final day inclusive, saved dates survive reload"+(timezoneId==="Asia/Shanghai"?", mixed and negative month-end occurrences verified":"")+" ("+timezoneId+").");
   await context.close();
  }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
