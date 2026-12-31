const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox"]});try{
for(const style of ["lagoon","glassClear","classic"])for(const height of [375,300]){
const ctx=await browser.newContext({viewport:{width:390,height:800},locale:"en-US",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"}),page=await ctx.newPage();await page.goto("http://127.0.0.1:8765/");
const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator(`.welcome-style-card[data-style="${style}"]`).click();for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});await page.setViewportSize({width:667,height});
const mobile=page.locator(".phone-planner"),settings=page.locator("#configModal"),font=settings.locator("#ui-font"),menu=settings.locator("#ui-font-options");
async function openSettings(){await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();await settings.waitFor({state:"visible"});await settings.locator("#config-display-tab").tap();await font.scrollIntoViewIfNeeded()}
await openSettings();const original=await font.getAttribute("data-selected-value");await font.tap();await menu.waitFor({state:"visible"});await page.waitForTimeout(100);
const session=await ctx.newCDPSession(page);
const measure=()=>page.evaluate(()=>{const m=document.querySelector("#ui-font-options"),clip=document.querySelector("#configModal .settings-content"),trigger=document.querySelector("#ui-font");if(!m)return {open:false,value:trigger.dataset.selectedValue,parentTop:clip.scrollTop};const options=[...m.querySelectorAll('[role=option]')];const hit=e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};return {open:true,value:trigger.dataset.selectedValue,menuTop:m.scrollTop,menuMax:m.scrollHeight-m.clientHeight,parentTop:clip.scrollTop,lastHit:hit(options.at(-1)),firstHit:hit(options[0]),lastLabel:options.at(-1).textContent.trim()}});
const before=await measure();const b=await menu.boundingBox(),x=Math.round(b.x+b.width/2),start=Math.round(b.y+b.height-8),end=Math.round(b.y+8);
await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y:start}]});
for(let i=1;i<=8;i++){await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:Math.round(start+(end-start)*i/8)}]});await page.waitForTimeout(22)}
await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await page.waitForTimeout(400);
const after=await measure();let chosen=null,persisted=null;
if(after.open&&after.lastHit&&after.value===original){
const last=menu.getByRole("option").last(),r=await last.boundingBox();await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);await menu.waitFor({state:"hidden"});chosen=await font.getAttribute("data-selected-value");await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});await page.reload();await mobile.waitFor();await openSettings();persisted=await font.getAttribute("data-selected-value");}
console.log("UX_SETTINGS_TOUCH",JSON.stringify({style,height,original,before,after,chosen,persisted}));await ctx.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
