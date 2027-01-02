const assert=require("node:assert/strict");
async function reviewClipboardZoom(browser,engine,options={}){
  const ctx=await browser.newContext({viewport:{width:1920,height:840},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const errors=[],failures=[];
  try{
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(options.url||process.env.PREVIEW_URL||"http://127.0.0.1:8765/");
    await p.locator(".desktop-planner").waitFor();
    const w=p.locator("#welcomeModal");
    if(!options.isolatedPreview||await w.isVisible()){
      await w.getByRole("button",{name:/Next/}).waitFor();
      for(let i=0;i<3;i++)await w.getByRole("button",{name:/Next/}).click();
      await w.getByRole("button",{name:"Start planning"}).click();await w.waitFor({state:"hidden"});
    }
    const planner=p.locator(".desktop-planner"),day=planner.locator(".to-do-list-container").filter({has:p.locator(".day-header[aria-current=date]")}),entry=day.locator(".new-todo-input");
    const rail=planner.locator(".side-bar"),settings=p.locator("#configModal"),header=day.locator(".weekly-to-do-header"),listButton=header.locator(".list-menu-button"),details=p.locator("#toDoModal");
    const settled=()=>p.waitForFunction(()=>!document.body.classList.contains("modal-open")&&!document.querySelector(".modal.show,dialog[open],.modal-backdrop"));
    await settled();
    const title="Clipboard zoom synthetic task";
    for(const task of [title,...Array.from({length:9},(_,i)=>"Clipboard zoom synthetic line "+(i+1))]){
      await entry.fill(task);await entry.press("Enter");await day.getByText(task,{exact:true}).waitFor();
    }
    await p.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{configurable:true,value:()=>Promise.reject(new DOMException("Denied","NotAllowedError"))}));
    const geometry=async(dialog,label)=>{
      await dialog.waitFor();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const m=await dialog.evaluate(el=>{
        const r=el.getBoundingClientRect(),ta=el.querySelector("textarea"),v=ta.value;
        return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,viewport:[innerWidth,innerHeight],zoom:el.currentCSSZoom,client:el.clientHeight,content:el.scrollHeight,scroll:el.scrollTop,selection:[ta.selectionStart,ta.selectionEnd,v.length],readonly:ta.readOnly,focus:document.activeElement===ta};
      });
      const fit=m.left>=-1&&m.right<=m.viewport[0]+1&&m.top>=-1&&m.bottom<=m.viewport[1]+1;
      console.log("CLIPBOARD ZOOM GEOMETRY",engine,label,JSON.stringify({fit,...m}));
      if(!fit||!m.readonly||m.selection[0]!==0||m.selection[1]!==m.selection[2]||!m.focus)failures.push({label,kind:"geometry/selection",m});
    };
    const hit=async(loc,label,required=true)=>{
      await loc.scrollIntoViewIfNeeded();
      const m=await loc.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:el.contains(document.elementFromPoint(x,y)),top:r.top,bottom:r.bottom}});
      console.log("CLIPBOARD ZOOM HIT",engine,label,JSON.stringify(m));
      if(!m.hit&&required)failures.push({label,kind:"hit",m});return m.hit;
    };
    async function exercise(dialog,origin,label,expected){
      await dialog.waitFor({state:"visible"});
      const area=dialog.locator("textarea"),close=dialog.locator(".list-clipboard-heading button"),select=dialog.locator(".list-clipboard-select");
      const value=await area.inputValue();assert.ok(value.includes(expected));await geometry(dialog,label);
      await hit(area,label+" textarea");
      // Select text by clicking a real control, not synthetic DOM action.
      if(await hit(select,label+" select")){
        await select.click();
        assert.ok(await area.evaluate(el=>el.selectionStart===0&&el.selectionEnd===el.value.length&&document.activeElement===el));
      }
      if(await hit(close,label+" close"))await close.click();else await p.keyboard.press("Escape");
      await dialog.waitFor({state:"hidden"});
      await p.waitForFunction(el=>document.activeElement===el,await origin.elementHandle());
      await p.waitForFunction(el=>el.value==="",await area.elementHandle());
    }
    for(const [zoom,height] of [[100,840],[160,840],[200,840],[200,700],[200,540]]){
      const label=zoom+"% "+height;
      await p.setViewportSize({width:1920,height:840});
      await rail.locator('[data-bs-target="#configModal"]').click();await settings.locator("#config-display-tab").click();
      const modern=settings.locator(".theme-categories").getByRole("button",{name:"Modern",exact:true});if(await modern.getAttribute("aria-pressed")==="false")await modern.click();
      await settings.locator('.choice-card[data-week-background="glassClear"]').click();await p.locator('#app-container[data-week-background="glassClear"]').waitFor();
      await settings.locator("#setting-zoom").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},zoom);
      await p.waitForFunction(v=>Math.abs(parseFloat(document.querySelector(".app-body").style.zoom)/(document.querySelector(".app-body").style.zoom.endsWith("%")?100:1)-v/100)<.01,zoom);
      await settings.locator(".settings-close").click();await settings.waitFor({state:"hidden"});await settled();await p.setViewportSize({width:1920,height});
      await listButton.click();await header.locator(".dropdown-menu.show").waitFor();
      const listCopy=header.getByRole("button",{name:"Copy Tasks",exact:true});
      if(await hit(listCopy,label+" list menu copy",height!==540))await listCopy.click();else await listCopy.press("Enter");
      await exercise(header.locator(".list-clipboard-dialog"),listButton,label+" list",title);
      const dots=day.locator(".inline-todo-item").filter({hasText:title}).locator(".inline-task-details");
      await dots.focus();await p.keyboard.press("Enter");await details.waitFor();
      const trigger=details.locator("#btnTaskOptionMenu"),menu=details.locator(".dropdown-menu.show");
      if(await hit(trigger,label+" task trigger",height!==540))await trigger.click();else await trigger.press("Enter");
      await menu.waitFor();
      const taskCopy=menu.getByRole("menuitem",{name:"Copy",exact:true});
      if(await hit(taskCopy,label+" task menu copy",height!==540))await taskCopy.click();else await taskCopy.press("Enter");
      await exercise(details.locator(".list-clipboard-dialog"),trigger,label+" task",title);
      assert.ok(await details.isVisible());
      const detailClose=details.locator(".task-details-close");
      if(await hit(detailClose,label+" task editor close",height!==540))await detailClose.click();
      else await detailClose.press("Enter");
      await details.waitFor({state:"hidden"});await settled();
      assert.equal(await day.getByText(title,{exact:true}).count(),1);
    }
    if(options.isolatedPreview){
      const isolation=await p.evaluate(async()=>({normal:localStorage.getItem("config"),preview:!!localStorage.getItem("weektodo-demo:next-preview-20270101-glass:config"),dbs:(await indexedDB.databases()).map(d=>d.name)}));
      assert.equal(isolation.normal,null);assert.equal(isolation.preview,true);
      assert.ok(isolation.dbs.includes("weekToDo-demo-next-preview-20270101-glass"));
      assert.ok(!isolation.dbs.includes("weekToDo"));
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(failures,[],"copy fallback must fit and retain actual controls and original clipboard selection");
    console.log("CLIPBOARD ZOOM PASS",engine);
  }finally{await ctx.close()}
}
module.exports={reviewClipboardZoom};
if(require.main===module){const {chromium,firefox}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),engine=process.env.BROWSER_ENGINE||"chromium";(async()=>{const browser=engine==="firefox"?await firefox.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});try{await reviewClipboardZoom(browser,engine)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});}
