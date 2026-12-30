const assert=require("node:assert/strict");
const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   try{
    await page.goto("http://127.0.0.1:8765/");
    const welcome=page.locator("#welcomeModal");await welcome.getByRole("button",{name:/Next/}).waitFor();
    await welcome.getByRole("button",{name:/Next/}).click();await welcome.locator('.welcome-style-card[data-style="lagoon"]').click();
    for(let i=0;i<2;i++)await welcome.getByRole("button",{name:/Next/}).click();
    await welcome.getByRole("button",{name:"Start planning"}).click();await welcome.waitFor({state:"hidden"});
    const mobile=page.locator(".phone-planner"),tabs=mobile.locator(".phone-dock-destinations button"),settings=page.locator("#configModal");
    await mobile.locator(".phone-add").waitFor();await tabs.nth(2).tap();await mobile.locator(".phone-new-list").tap();
    await mobile.locator("#phone-draft").fill("Project reading list");await mobile.locator(".phone-save").tap();await mobile.locator(".phone-composer").waitFor({state:"hidden"});
    const quick=page.locator(".quick-add");await mobile.locator(".phone-add").tap();await quick.locator("#quick-add-title").fill("Review literature");await quick.locator(".quick-add-submit").tap();await quick.waitFor({state:"hidden"});
    await mobile.getByText("Review literature",{exact:true}).waitFor();
    async function styleTheme(theme,category,dark){
      await mobile.locator(".phone-toolbar button",{has:page.locator(".bi-gear")}).tap();
      await settings.locator("#config-display-tab").tap();
      const categoryButton=settings.locator(".background-picker .theme-categories").getByRole("button",{name:category,exact:true});
      if(await categoryButton.getAttribute("aria-pressed")==="false")await categoryButton.tap();
      await settings.locator('.choice-card[data-week-background="'+theme+'"]').tap();
      await page.waitForFunction(theme=>document.querySelector("#app-container")?.dataset.weekBackground===theme,theme);
      if(await settings.locator("#setting-darkTheme").isChecked()!==dark)await settings.locator("#setting-darkTheme").setChecked(dark);
      await settings.locator(".settings-close").tap();await settings.waitFor({state:"hidden"});
    }
    async function inspect(theme){
      const a=await mobile.evaluate(el=>{
        const brand=el.querySelector(".phone-brand span"),tb=el.querySelector(".phone-toolbar"),sync=el.querySelector(".sync-indicator"),task=el.querySelector(".phone-task"),sr=sync.getBoundingClientRect(),tr=tb.getBoundingClientRect(),br=brand.getBoundingClientRect(),style=getComputedStyle(sync);
        return {theme:document.querySelector("#app-container").dataset.weekBackground,family:document.querySelector("#app-container").dataset.backgroundFamily,top:task.getBoundingClientRect().top,
          overlap:Math.min(tr.bottom,sr.bottom)-Math.max(tr.top,sr.top),separate:tr.right<=sr.left+1,hit:sr.width>=44&&sr.height>=44,
          width:sr.width,brand:br.height,overflow:brand.scrollWidth-brand.clientWidth,inside:sr.right<=innerWidth+1&&sr.left>=0,label:sync.getAttribute("aria-label"),
          background:style.backgroundColor,image:style.backgroundImage,shadow:style.boxShadow,radius:style.borderRadius,alpha:(()=>{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.fillStyle=style.backgroundColor;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]})()};
      });
      assert.equal(a.theme,theme);assert.ok(a.hit&&a.inside&&a.label&&a.overflow<=1,JSON.stringify(a));
      if(theme==="classic")assert.ok(a.overlap<=0,"classic keeps original separate sync strip");
      else assert.ok(a.overlap>0&&a.separate&&a.brand<=21,JSON.stringify(a));
      if(theme==="glassSmoke")assert.ok(a.image.includes("gradient")&&a.shadow.includes("inset")&&a.alpha>0&&a.alpha<255&&parseFloat(a.radius)>=22,JSON.stringify(a));
      console.log("UX_THEME_HEADER "+JSON.stringify({viewport:width,...a}));
      const screenshot=await page.screenshot({type:"jpeg",quality:77,animations:"disabled"}),base=screenshot.toString("base64");
      for(let i=0;i<base.length;i+=7000)console.log("UX_SCREEN "+width+"-"+theme+" "+(i/7000)+" "+base.slice(i,i+7000));
    }
    await inspect("lagoon");
    await styleTheme("glassSmoke","Modern",true);await inspect("glassSmoke");
    await styleTheme("classic","Classic",false);await inspect("classic");
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});