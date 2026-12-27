const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context=await browser.newContext({viewport:{width:320,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage(), errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
  const welcome=page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
  const mobile=page.locator(".phone-planner"),form=page.locator(".quick-add");
  await mobile.locator(".phone-add").click();
  await form.locator("#quick-add-title").fill("CustomRepeatTest");
  await form.locator(".quick-add-submit").click();await form.waitFor({state:"hidden"});
  await mobile.getByRole("button",{name:/CustomRepeatTest/}).click();
  const modal=page.locator("#toDoModal");
  await modal.waitFor({state:"visible"});
  async function openRepeat() {
    await modal.locator("#btnTaskOptionMenu").click();
    await modal.getByRole("button",{name:"Recurring tasks",exact:true}).click();
    const panel=modal.locator(".task-extra-panel");
    await panel.waitFor({state:"visible"});return panel;
  }
  const panel=await openRepeat();
  await panel.locator("#task-repeat-frequency").click();
  await panel.getByRole("option",{name:"Custom Weekdays",exact:true}).click();
  const done=panel.getByRole("button",{name:"Done",exact:true});
  assert.equal(await done.isDisabled(),true);
  await panel.getByText("Choose at least one weekday.").waitFor();
  const tue=panel.getByRole("checkbox",{name:"Tuesday",exact:true}),thu=panel.getByRole("checkbox",{name:"Thursday",exact:true});
  await tue.focus();await page.keyboard.press("Space");assert.ok(await tue.isChecked());
  await thu.focus();await page.keyboard.press("Space");assert.ok(await thu.isChecked());
  assert.equal(await done.isEnabled(),true);
  const sizes=await panel.locator(".weekday-grid label").evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height,right:n.getBoundingClientRect().right})));
  assert.equal(sizes.length,7);
  assert.ok(sizes.every(r=>r.h>=44&&r.w>=40&&r.right<=321),JSON.stringify(sizes));
  const interval=panel.locator("#repeat-interval");
  await interval.fill("0");assert.ok(await done.isDisabled());
  await interval.fill("1");assert.ok(await done.isEnabled());
  await panel.locator("#task-repeat-end").click();
  await panel.getByRole("option",{name:"Occurrences",exact:true}).click();
  const count=panel.getByRole("spinbutton",{name:"Occurrences",exact:true});
  await count.fill("0");assert.ok(await done.isDisabled());
  await count.fill("3");assert.ok(await done.isEnabled());
  await done.click();await panel.waitFor({state:"hidden"});
  const saved=await openRepeat();
  assert.ok(await saved.getByRole("checkbox",{name:"Tuesday",exact:true}).isChecked());
  assert.ok(await saved.getByRole("checkbox",{name:"Thursday",exact:true}).isChecked());
  assert.ok(await saved.getByRole("checkbox",{name:"Monday",exact:true}).isDisabled());
  assert.ok(!(await saved.getByRole("checkbox",{name:"Monday",exact:true}).isChecked()));
  assert.deepEqual(errors,[]);
  console.log("Mobile recurring weekdays keyboard selection, 44px targets, invalid rules disabled and persisted custom schedule verified.");
  await context.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
