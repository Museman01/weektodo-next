const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const context = await browser.newContext({viewport:{width:1440,height:900},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const page = await context.newPage();
  const errors=[]; page.on("pageerror",e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL);
  const welcome = page.locator("#welcomeModal");
  await welcome.getByRole("button",{name:/Next/}).waitFor();
  for(let i=0;i<3;i++) await welcome.getByRole("button",{name:/Next/}).click();
  await welcome.getByRole("button",{name:"Start planning"}).click();
  await welcome.waitFor({state:"hidden"});
  const heading = page.locator(".workspace-week-range");
  await heading.waitFor();
  const start = await heading.innerText();
  assert.ok(start.trim());
  const details = await page.locator(".weekdays h4").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().y));
  if(details.length>1) assert.ok(Math.max(...details)-Math.min(...details)<3,"week headers should align");
  await page.getByRole("button",{name:"Next day",exact:true}).click();
  await page.waitForFunction(original=>document.querySelector(".workspace-week-range")?.textContent.trim()!==original.trim(),start);
  await page.locator(".workspace-week-toolbar .workspace-today-button").click();
  await page.waitForFunction(original=>document.querySelector(".workspace-week-range")?.textContent.trim()===original.trim(),start);
  const cta = page.locator(".workspace-empty-list .workspace-today-button");
  await cta.waitFor();
  const buttonRect = await cta.boundingBox();
  const floating = await page.locator(".desktop-quick-add").boundingBox();
  assert.ok(buttonRect.x+buttonRect.width <= floating.x || buttonRect.y+buttonRect.height <= floating.y || floating.y+floating.height <= buttonRect.y, "create list action must not overlap quick add");
  assert.deepEqual(errors,[]);
  await context.close();
 } finally { await browser.close(); }
 console.log("Desktop week heading and navigation verified.");
})().catch(error=>{console.error(error);process.exitCode=1;});

