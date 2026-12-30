const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
    const page=await context.newPage(), errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.clock.install({time:new Date("2026-12-31T04:00:00Z")});
    await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");
    await welcome.getByRole("button",{name:/Next/}).waitFor();
    for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();
    await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner");
    await mobile.locator(".phone-add").waitFor();
    await mobile.locator(".phone-dock-destinations button").filter({hasText:"Week"}).click();
    await mobile.locator(".phone-week").waitFor();
    const week=mobile.locator(".phone-week"), grid=week.locator(".phone-week-grid");
    const picker=week.locator(".planner-date-trigger"), popover=week.locator(".planner-date-popover");
    const active=grid.locator("button[aria-pressed=true]");
    await active.waitFor({timeout:10000}).catch(async error=>{ console.log("Week state",await mobile.innerText(),errors);throw error; });
    assert.equal(await active.getAttribute("data-week-day"),"20261231");
    // A real touch swipe on the date strip changes exactly one week
    // without activating the day button underneath the finger.
    const cdp=await context.newCDPSession(page);
    await page.evaluate(()=>{
      window.weekTouchTrace=[];
      for(const kind of ["touchstart","touchmove","touchend","touchcancel","click"])document.addEventListener(kind,e=>{
        window.weekTouchTrace.push({kind,target:e.target.closest(".phone-week-grid")?.className||e.target.className,cancelable:e.cancelable,
          count:e.touches?.length,points:Array.from(e.changedTouches||[],t=>[t.clientX,t.clientY])});
      },{capture:true,passive:true});
    });
    async function swipe(dx,dy,{multi=false,cancel=false,preview=null}={}){
      // Playwright's synthetic calendar clock advances JS timers but not
      // compositor CSS animations. Let a newly arrived week reach its
      // resting position before checking the bounded translation: during
      // the arrival transform the available edge margin can legitimately be zero.
      if(preview?.motion) await grid.evaluate(async el=>{
        await new Promise(resolve=>requestAnimationFrame(resolve));
        getComputedStyle(el).transform;
        await Promise.allSettled(el.getAnimations().map(animation=>animation.finished));
      });
      const box=await grid.boundingBox(), x=box.x+box.width/2,y=box.y+box.height/2;
      const step=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
      await step("touchStart",[{x,y,id:1}]);
      await step("touchMove",[{x:x+dx/2,y:y+dy/2,id:1}]);
      if(preview) {
        await page.waitForFunction(direction=>document.querySelector(".phone-week")?.dataset.weekSwipePreview===direction,preview.direction);
        const trace=await grid.evaluate(el=>{
          const parent=el.closest(".phone-week"), header=parent.querySelector(".phone-week-heading"), r=el.getBoundingClientRect();
          const a=header.firstElementChild,b=header.lastElementChild;
          return {selected:el.querySelector('[aria-pressed="true"]').dataset.weekDay,
            offset:parseFloat(el.style.getPropertyValue("--phone-week-swipe-offset")),
            previous:getComputedStyle(a).backgroundColor,next:getComputedStyle(b).backgroundColor,
            left:r.left,right:r.right,width:innerWidth};
        });
        assert.equal(trace.selected,preview.selected,"a drag cannot select a day before release");
        assert.ok(trace.left>=-1&&trace.right<=trace.width+1,JSON.stringify(trace));
        assert.notEqual(trace.previous,trace.next,"directional button tint must be visible");
        assert.ok(preview.motion ? Math.abs(trace.offset)>1&&Math.abs(trace.offset)<=12&&Math.sign(trace.offset)===(preview.direction==="next"?-1:1) : trace.offset===0,JSON.stringify({trace,box,preview}));
      }
      if(multi)await step("touchStart",[{x:x+dx/2,y:y+dy/2,id:1},{x:x+35,y:y+100,id:2}]);
      await step("touchMove",multi?[{x:x+dx,y:y+dy,id:1},{x:x+35,y:y+100,id:2}]:[{x:x+dx,y:y+dy,id:1}]);
      await step(cancel?"touchCancel":"touchEnd",[]);
      assert.equal(await week.getAttribute("data-week-swipe-preview"),null,"all gesture exits clear preview");
      assert.equal(await grid.evaluate(el=>el.style.getPropertyValue("--phone-week-swipe-offset")),"");
    }
    const selectedDate=key=>page.locator('.phone-week-grid button[aria-pressed="true"][data-week-day="'+key+'"]').waitFor({timeout:5000});
    await swipe(-88,3,{preview:{direction:"next",selected:"20261231",motion:false}});
    await selectedDate("20270107").catch(async e=>{console.log("Week touch trace",await page.evaluate(()=>window.weekTouchTrace));throw e;});
    await swipe(88,-3,{preview:{direction:"previous",selected:"20270107",motion:false}});
    await selectedDate("20261231");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: no-preference)").matches);
    await page.clock.runFor(300);
    await swipe(-88,3,{preview:{direction:"next",selected:"20261231",motion:true}});
    await selectedDate("20270107");
    await page.clock.runFor(300);
    await swipe(88,-3,{preview:{direction:"previous",selected:"20270107",motion:true}});
    await selectedDate("20261231");
    await page.clock.runFor(300);
    await swipe(-34,0,{preview:{direction:"next",selected:"20261231",motion:true}});
    assert.equal(await active.getAttribute("data-week-day"),"20261231","short drag settles without selecting a date");
    await page.clock.runFor(200);
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
    await page.clock.runFor(100);
    console.log("Week gesture previews both directions before release, remains in bounds, respects reduced motion and short drag.");
    await swipe(-88,3,{cancel:true});
    assert.equal(await active.getAttribute("data-week-day"),"20261231");
    await swipe(-88,3,{multi:true});
    assert.equal(await active.getAttribute("data-week-day"),"20261231");
    await swipe(4,75);
    assert.equal(await active.getAttribute("data-week-day"),"20261231");
    await grid.locator('[data-week-day="20261230"]').tap();
    assert.equal(await active.getAttribute("data-week-day"),"20261230");
    await grid.locator('[data-week-day="20261231"]').tap();
    assert.equal(await active.getAttribute("data-week-day"),"20261231");
    console.log("320px real touch: horizontal week swipe crosses year, reverse restores date, cancelled/multi-touch/vertical gestures ignored; taps work.");
    await picker.click();
    await popover.waitFor({state:"visible"});
    await page.waitForFunction(()=>document.activeElement?.dataset.day==="2026-12-31");
    const box=await popover.boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=321,JSON.stringify(box));
    const dayGrid=popover.locator(".planner-date-grid");
    const focusedDay=key=>page.waitForFunction(k=>document.activeElement?.dataset.day===k,key);
    assert.equal(await dayGrid.locator("button[tabindex='0']").count(),1);
    await page.keyboard.press("Tab");
    await page.waitForFunction(()=>document.activeElement?.closest(".planner-date-footer")&&document.activeElement.textContent.trim()==="Today");
    await page.keyboard.press("Shift+Tab");await focusedDay("2026-12-31");
    await page.keyboard.press("PageDown");await focusedDay("2027-1-31");
    await page.keyboard.press("PageDown");await focusedDay("2027-2-28");
    await page.keyboard.press("ArrowRight");await focusedDay("2027-3-1");
    // Home/End follow the configured week start (Monday by default).
    await page.keyboard.press("Home");await focusedDay("2027-3-1");
    await page.keyboard.press("End");await focusedDay("2027-3-7");
    await page.keyboard.press("Shift+PageUp");await focusedDay("2026-3-7");
    assert.equal(await active.getAttribute("data-week-day"),"20261231","navigation alone must not change task date");
    await page.keyboard.press("Escape");await popover.waitFor({state:"hidden"});
    await picker.click();await focusedDay("2026-12-31");
    // Month and year pages also have a single tab stop.
    await popover.locator(".planner-date-heading").click();
    const periods=popover.locator(".planner-date-periods");
    assert.equal(await periods.locator("button[tabindex='0']").count(),1);
    await periods.locator("button[tabindex='0']").focus();
    await page.keyboard.press("Home");await page.waitForFunction(()=>document.activeElement?.dataset.period==="0");
    await page.keyboard.press("ArrowDown");await page.waitForFunction(()=>document.activeElement?.dataset.period==="3");
    await page.keyboard.press("Enter");await focusedDay("2026-4-30");
    await page.keyboard.press("Escape");await popover.waitFor({state:"hidden"});
    await picker.click();await focusedDay("2026-12-31");
    await popover.getByRole("button",{name:"Next period"}).click();
    await popover.getByRole("button",{name:"Next period"}).click();
    await popover.locator('[data-day="2027-2-15"]').click();
    await popover.waitFor({state:"hidden"});
    assert.equal(await active.getAttribute("data-week-day"),"20270215");
    await page.waitForFunction(()=>document.activeElement?.classList.contains("planner-date-trigger"));
    await picker.click();
    await page.waitForFunction(()=>document.activeElement?.dataset.day==="2027-2-15");
    // A single footer tap goes to the next local day regardless of the
    // displayed month/year. December 31 rolls over to January 1.
    const tomorrowButton=popover.locator(".planner-date-footer").getByRole("button",{name:"Tomorrow",exact:true});
    // In reduced-motion mode, even the initial Vue transition class must
    // retain full target size, not shrink for a frame before settling.
    const initial=await popover.evaluate(el=>{
      const style=getComputedStyle(el),r=el.querySelector(".planner-date-footer button:last-child").getBoundingClientRect();
      return {scale:style.scale,height:r.height,opacity:style.opacity};
    });
    assert.ok(initial.height>=44&&Number(initial.opacity)===1&&(initial.scale==="none"||initial.scale==="1"),JSON.stringify(initial));
    await page.waitForFunction(el=>{
      const r=el.getBoundingClientRect();
      return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=321;
    },await tomorrowButton.elementHandle());
    const target=await tomorrowButton.boundingBox();assert.ok(target.height>=44&&target.width>=44&&target.x>=0&&target.x+target.width<=321,JSON.stringify(target));
    await tomorrowButton.tap();await popover.waitFor({state:"hidden"});
    assert.equal(await active.getAttribute("data-week-day"),"20270101");
    await page.waitForFunction(()=>document.activeElement?.classList.contains("planner-date-trigger"));
    await active.focus();
    await page.keyboard.press("End");
    const last=await grid.locator("button").last().getAttribute("data-week-day");
    assert.equal(await active.getAttribute("data-week-day"),last);
    await page.keyboard.press("ArrowRight");
    const next=await grid.locator("button").first().getAttribute("data-week-day");
    assert.equal(await active.getAttribute("data-week-day"),next);
    assert.notEqual(next,last);
    assert.equal(await grid.locator("button[tabindex='0']").count(),1);
    await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-pressed")==="true");
    await page.keyboard.press("PageUp");
    const previous=await active.getAttribute("data-week-day");
    const dt=new Date(next.substring(0,4)+"-"+next.substring(4,6)+"-"+next.substring(6,8)+"T12:00:00Z");
    dt.setUTCDate(dt.getUTCDate()-7);
    assert.equal(previous,dt.toISOString().slice(0,10).replaceAll("-",""));
    // Capture still follows the exact jumped-to date.
    const quick=page.locator(".quick-add");
    await mobile.locator(".phone-add").click();
    await quick.locator("#quick-add-title").fill("JumpedDateTask");
    await quick.locator(".quick-add-submit").click();
    await quick.waitFor({state:"hidden"});
    await mobile.getByText("JumpedDateTask",{exact:true}).waitFor();
    // Same-day task mutations should update workload without formatting all
    // fourteen weekday/date labels again. Count the real browser constructors.
    await page.evaluate(()=>{
      const Original=Intl.DateTimeFormat;
      window.phoneDateFormatters=0;
      const count=args=>{
        const o=args[1];
        if(o?.weekday==="short"&&Object.keys(o).length===1 || o?.weekday==="long"&&o?.month==="long"&&o?.day==="numeric")window.phoneDateFormatters++;
      };
      Intl.DateTimeFormat=new Proxy(Original,{
        construct(target,args,newTarget){count(args);return Reflect.construct(target,args,newTarget)},
        apply(target,thisArg,args){count(args);return Reflect.apply(target,thisArg,args)},
      });
    });
    const check=mobile.getByRole("checkbox",{name:"Toggle completion for JumpedDateTask",exact:true});
    const beforeLabel=await active.getAttribute("aria-label");
    for(let i=0;i<2;i++){
      await check.tap();
      const notice=page.locator(".task-undo-notice:visible");await notice.waitFor();
      await page.waitForFunction(el=>el.classList.contains("phone-day-badge--done")||!!el.querySelector(".bi-check2"),await active.locator(".phone-day-badge").elementHandle());
      assert.notEqual(await active.getAttribute("aria-label"),beforeLabel);
      await notice.locator(".task-undo-apply").tap();
      await notice.getByText("Undone",{exact:true}).waitFor();
      await notice.locator(".task-undo-close").tap();
      await check.waitFor();assert.equal(await check.isChecked(),false);
      await page.waitForFunction(({day,label})=>document.querySelector('[data-week-day="'+day+'"]')?.getAttribute("aria-label")===label,{day:previous,label:beforeLabel});
    }
    const repeatedDateFormatters=await page.evaluate(()=>window.phoneDateFormatters);
    assert.equal(repeatedDateFormatters,0,"task mutations must not recreate unchanged date formatters");
    console.log("PHONE_WEEK_DATE_FORMATTERS "+repeatedDateFormatters);
    await week.locator(".phone-week-today").click();
    assert.equal(await active.getAttribute("data-week-day"),"20261231");
    await page.waitForFunction(()=>document.activeElement?.dataset.weekDay==="20261231");
    await mobile.getByText("JumpedDateTask",{exact:true}).waitFor({state:"detached"});
    // The same Tomorrow shortcut is available during task creation, without
    // losing the title or requiring month navigation.
    await mobile.locator(".phone-add").tap();
    await quick.locator("#quick-add-title").fill("Calendar shortcut sample");
    await quick.locator(".quick-add-chip").first().locator("button").first().tap();
    const addCalendar=quick.locator("#quick-add-date-editor");await addCalendar.waitFor({state:"visible"});
    await addCalendar.getByRole("button",{name:"Tomorrow",exact:true}).tap();
    await addCalendar.waitFor({state:"hidden"});
    assert.equal(await quick.locator("#quick-add-title").inputValue(),"Calendar shortcut sample");
    await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
    assert.equal(await mobile.getByText("Calendar shortcut sample",{exact:true}).count(),0);
    await grid.locator('[data-week-day="20270101"]').tap();
    await mobile.getByText("Calendar shortcut sample",{exact:true}).waitFor();
    await week.locator(".phone-week-today").tap();await selectedDate("20261231");
    console.log("Tomorrow shortcut crosses year from another month and saves the task in the correct day without touching title.");
    // Switch language without reload. Cached labels must follow the new locale.
    await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();
    const settings=page.locator("#configModal");
    await settings.locator("#config-language-tab").tap();
    await settings.locator('input[name="settings-language"][value="zh_cn"]').check();
    await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    const localized=await grid.locator("button[aria-pressed=true]").evaluate(el=>{
      const expected=new Intl.DateTimeFormat("zh-CN",{weekday:"long",month:"long",day:"numeric"}).format(new Date(2026,11,31,12));
      const expectedShort=new Intl.DateTimeFormat("zh-CN",{weekday:"short"}).format(new Date(2026,11,31,12));
      return {label:el.getAttribute("aria-label"),short:el.querySelector("span").textContent,expected,expectedShort};
    });
    assert.ok(localized.label.startsWith(localized.expected),JSON.stringify(localized));
    assert.equal(localized.short,localized.expectedShort);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    console.log("320px mobile date picker jumps across months/year, returns focus, keyboard navigation crosses weeks, quick add targets picked date, Today restores focus.");
    await context.close();
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
