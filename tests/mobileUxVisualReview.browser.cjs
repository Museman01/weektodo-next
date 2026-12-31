const assert=require("node:assert/strict");const {chromium}=require("/tmp/mobile-ux/node_modules/playwright");(async()=>{const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage"]});try{  const glassContext=await browser.newContext({viewport:{width:1100,height:840},locale:"en-US",timezoneId:"Asia/Shanghai",serviceWorkers:"block",reducedMotion:"reduce"});
  try {
    const g=await glassContext.newPage(),glassErrors=[];g.on("pageerror",e=>glassErrors.push(e.message));
    await g.goto(process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    const w=g.locator("#welcomeModal");await w.getByRole("button",{name:/Next/}).waitFor();await w.getByRole("button",{name:/Next/}).click();
    await w.locator('.welcome-style-card[data-style="glassClear"]').click();for(let i=0;i<2;i++)await w.getByRole("button",{name:/Next/}).click();
    await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    const list=g.locator(".desktop-planner .to-do-list-container").filter({has:g.locator(".day-header[aria-current=date]")}),field=list.locator(".new-todo-input");
    for(let i=0;i<9;i++){const text="Firefox calendar readability sample "+i;await field.fill(text);await field.press("Enter");await list.getByText(text,{exact:true}).waitFor();}
    const s=g.locator("#configModal"),rail=g.locator(".desktop-planner .side-bar"),popup=g.locator("#sidebar-date-popup");
    async function measure(clip){
      const first=await g.screenshot({type:"png",clip});
      const hide=await g.addStyleTag({content:".desktop-planner main :is(.task-title-ink,.item-time,.task-card-meta,.day-name,.day-date,.day-progress){color:transparent !important;text-shadow:none !important}"});
      await g.waitForTimeout(180);const second=await g.screenshot({type:"png",clip});await hide.evaluate(el=>el.remove());
      return g.evaluate(async({a,b})=>{
        async function pixels(data){const im=new Image();im.src="data:image/png;base64,"+data;await im.decode();const c=document.createElement("canvas");c.width=im.width;c.height=im.height;const ctx=c.getContext("2d");ctx.drawImage(im,0,0);return ctx.getImageData(0,0,c.width,c.height).data;}
        const [x,y]=await Promise.all([pixels(a),pixels(b)]);let max=0,visible=0;
        for(let i=0;i<x.length;i+=4){const d=Math.abs(.2126*(x[i]-y[i])+.7152*(x[i+1]-y[i+1])+.0722*(x[i+2]-y[i+2]));max=Math.max(max,d);if(d>12)visible++;}
        return {max,visible};
      },{a:first.toString("base64"),b:second.toString("base64")});
    }
    for(const theme of ["glassClear","glassSilk","glassPrism","glassFrost","glassDusk","glassPearl","glassJade","glassAmber","glassSmoke","glassRose"])for(const dark of [false,true]){
      await rail.locator('[data-bs-target="#configModal"]').click();await s.locator("#config-display-tab").click();
      await s.locator('.choice-card[data-week-background="'+theme+'"]').click();
      await g.waitForFunction(v=>document.querySelector("#app-container").dataset.weekBackground===v,theme);
      await s.locator("#setting-darkTheme").setChecked(dark);await s.locator(".settings-close").click();await s.waitFor({state:"hidden"});
      await rail.locator(".planner-date-trigger").click();await popup.waitFor({state:"visible"});await g.waitForTimeout(180);await g.mouse.move(1000,800);
      const r=await popup.boundingBox(),clip={x:Math.floor(r.x+8),y:Math.floor(r.y+8),width:Math.floor(r.width-16),height:Math.floor(r.height-16)};
      const tint=await popup.evaluate(el=>{const style=getComputedStyle(el),canvas=document.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d");ctx.fillStyle=style.backgroundColor;ctx.fillRect(0,0,1,1);return {color:style.backgroundColor,blur:style.backdropFilter,alpha:ctx.getImageData(0,0,1,1).data[3]};});assert.ok(tint.blur.includes("blur")&&tint.alpha>0&&tint.alpha<255,JSON.stringify(tint));
      const diff=await measure(clip);
      assert.ok(diff.visible===0,"Chrome calendar must keep translucent context without readable underlying title ink: "+JSON.stringify({theme,dark,diff}));
      console.log("Chrome translucent calendar pixel audit",JSON.stringify({theme,dark,diff}));
      await g.keyboard.press("Escape");await popup.waitFor({state:"hidden"});
    }

assert.deepEqual(glassErrors,[]);}finally{await glassContext.close();}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});