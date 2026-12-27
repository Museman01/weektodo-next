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
      // The summary remains a normal keyboard-operated disclosure.
      await page.keyboard.press("Space");
      await page.waitForFunction(()=>!document.querySelector(".phone-completed")?.open);
      await page.keyboard.press("Enter");
      await page.waitForFunction(()=>document.querySelector(".phone-completed")?.open);
      const done=completed.locator("input[data-completion-index]");
      const doneOrder=await done.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("aria-label")));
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
      assert.deepEqual(errors,[]);
      console.log("Mobile continuous keyboard completion/reopen and persistent disclosure passed ("+reducedMotion+").");
      await context.close();
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
