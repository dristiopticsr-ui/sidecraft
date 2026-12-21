import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const base=process.env.SIDECRAFT_BASE_URL||"https://sidecraft.devs.li";
const routes=["/","/about","/admin","/ai","/blox","/compare","/creative-tools","/creator","/flow","/games/","/games/blox/","/help/","/image-studio","/labs","/login","/portfolio","/privacy","/profile","/projects","/register","/sidecraft-blox","/tools","/tools/gst-calculator","/tools/image-compressor","/tools/passport-photo","/tools/pdf-toolkit","/tools/photo-to-excel","/tools/photo-to-pdf","/tools/qr-code-generator","/tools/smart-compare","/tools/upi-qr-poster","/tools/youtube-metadata-helper","/unmess-ai","/useful-links","/vault","/xray"];
const profiles=[{name:"mobile-390-light",width:390,theme:"light"},{name:"mobile-390-dark",width:390,theme:"dark"},{name:"desktop-1440-light",width:1440,theme:"light"},{name:"desktop-1440-dark",width:1440,theme:"dark"}];
const report={base,startedAt:new Date().toISOString(),profiles,routes,checks:[],failures:[],warnings:[],api:[]};
const browser=await chromium.launch({headless:true});
try{
 for(const profile of profiles)for(const route of routes){
  const page=await browser.newPage({viewport:{width:profile.width,height:900},deviceScaleFactor:profile.width<500?2:1,isMobile:profile.width<500,hasTouch:profile.width<500});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error"&&!/net::ERR_|favicon|third-party|chrome-extension/i.test(m.text()))errors.push("console: "+m.text().slice(0,180));});
  const issues=[];
  try{
   const response=await page.goto(new URL(route,base).href,{waitUntil:"domcontentloaded",timeout:35000});
   await page.waitForTimeout(250);if(!response||response.status()>=400)issues.push("HTTP "+(response?.status()??"no response"));

   await page.evaluate(t=>{document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t;},profile.theme);
   const rebuildStylesheetInjected = await page.locator('link[rel="stylesheet"][href*="/css/rebuild.css"]').count() > 0;
   const rebuildExemptRoute = ["/games/","/games/blox/","/blox","/sidecraft-blox","/help/"].includes(route);
   if(!rebuildExemptRoute&&!rebuildStylesheetInjected)issues.push("site-wide rebuild stylesheet is missing from the static page head");
   const s=await page.evaluate(()=>{
    const vis=e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return c.display!=="none"&&c.visibility!=="hidden"&&+c.opacity!==0&&r.width>0&&r.height>0};
    const controls=[...document.querySelectorAll(".header .brand,.header .sc-top-links a,.header .sc-header-actions button,.header .sc-account-control,.header .sc-theme-header-control")].filter(vis),overlap=[];
    for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i].getBoundingClientRect(),b=controls[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)overlap.push({a:{tag:controls[i].tagName,className:String(controls[i].className||"").slice(0,80),text:(controls[i].textContent||"").trim().slice(0,40),rect:{left:Math.round(a.left),right:Math.round(a.right),top:Math.round(a.top),bottom:Math.round(a.bottom)}},b:{tag:controls[j].tagName,className:String(controls[j].className||"").slice(0,80),text:(controls[j].textContent||"").trim().slice(0,40),rect:{left:Math.round(b.left),right:Math.round(b.right),top:Math.round(b.top),bottom:Math.round(b.bottom)}}});}
    const fields=[...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select")].filter(vis);
    const overflow=document.documentElement.scrollWidth>innerWidth+1||document.body.scrollWidth>innerWidth+1;const wideElements=overflow?[...document.querySelectorAll("body *")].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return{tag:e.tagName,id:e.id,cls:typeof e.className==="string"?e.className.slice(0,90):"",left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),position:c.position,display:c.display,overflowX:c.overflowX}}).filter(x=>x.right>innerWidth+2||x.left< -2).sort((a,b)=>(b.right-innerWidth)-(a.right-innerWidth)).slice(0,15):[];return{wideElements,docWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,overflow,brokenImages:[...document.images].filter(img=>img.currentSrc&&img.complete&&img.naturalWidth===0).map(img=>img.currentSrc),header:!!document.querySelector(".header"),overlap,smallFields:fields.filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).length,menu:!!document.querySelector(".sc-menu-trigger"),search:!!document.querySelector("#sc-global-search-trigger"),theme:!!document.querySelector("#sc-theme-toggle")};
   });
   if(s.overflow)issues.push("horizontal overflow ("+s.docWidth+"/"+profile.width+")");if(s.brokenImages?.length)issues.push("broken images: "+s.brokenImages.join(", "));if(s.overlap.length)issues.push("header controls overlap");if(profile.width<500&&s.smallFields)issues.push(s.smallFields+" text inputs below 16px");
   if(s.menu){
    await page.locator(".sc-menu-trigger").first().click({timeout:6000});
    if(!await page.locator(".sc-liquid-drawer.is-open").count())issues.push("menu drawer did not open");
    else{
      const drawer=page.locator(".sc-liquid-drawer");
      const links=await drawer.locator("a[href]").count();if(!links)issues.push("menu drawer has no links");
      const icons=await drawer.locator("a[href] .nav-icon").count();if(icons<links-3)issues.push("menu options are missing icons ("+icons+"/"+links+")");
      const drawerState=await drawer.evaluate(el=>({height:el.clientHeight,scrollHeight:el.scrollHeight,overflow:getComputedStyle(el).overflowY}));
      if(drawerState.scrollHeight>drawerState.height+8){await drawer.evaluate(el=>{el.scrollTop=el.scrollHeight;});await page.waitForTimeout(100);if(await drawer.evaluate(el=>el.scrollTop+el.clientHeight<el.scrollHeight-2))issues.push("menu drawer cannot scroll to its last item");}
      await page.keyboard.press("Escape");if(await drawer.count()&&await drawer.evaluate(el=>el.classList.contains("is-open")))issues.push("menu drawer did not close on Escape");
      if(await page.locator("body").evaluate(el=>el.classList.contains("sc-drawer-open")||el.classList.contains("sc-menu-open")))issues.push("menu left page scroll locked after close");
    }
   }
   if(s.search){await page.locator("#sc-global-search-trigger").first().click({timeout:6000});if(!await page.locator("#sc-command-overlay.open").count())issues.push("Quick Search did not open");else{const close=page.locator(".command-close").first();if(await close.count())await close.click({timeout:4000});else await page.keyboard.press("Escape");if(await page.locator("#sc-command-overlay.open").count())issues.push("Quick Search did not close");if(await page.locator("body").evaluate(el=>el.classList.contains("sc-drawer-open")||el.classList.contains("sc-menu-open")))issues.push("Search left navigation scroll lock active");}}
   if(route==="/"||route==="/projects"){
    const before=await page.evaluate(()=>window.scrollY);
    const canScroll=await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight+120);
    if(canScroll){await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"}));await page.waitForTimeout(250);const after=await page.evaluate(()=>window.scrollY);if(after<=before+20)issues.push("vertical page scrolling is blocked");await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));}
   }
   if(s.theme){const before=await page.locator("html").getAttribute("data-theme");await page.locator("#sc-theme-toggle").first().click({timeout:6000});if(before===await page.locator("html").getAttribute("data-theme"))issues.push("theme toggle did not change state");}
   
   if(route==="/"&&profile.name==="desktop-1440-light"&&process.env.SIDECRAFT_SKIP_FEEDBACK_TEST!=="true"){
    const form=page.locator("#feedback-form");
    if(await form.count()){
     await form.scrollIntoViewIfNeeded();
     const message="SIDECRAFT automated QA verification "+(process.env.GITHUB_RUN_ID||Date.now())+" — no reply required.";
     await page.locator("#feedback-email").fill("qa@sidecraft.devs.li");
     await page.locator("#feedback-message").fill(message);
     await page.locator("#feedback-send").click({timeout:10000});
     await page.waitForFunction(()=>document.querySelector("#feedback-status")?.textContent?.includes("Thanks")||document.querySelector("#feedback-status")?.textContent?.includes("Could not send")||document.querySelector("#feedback-status")?.textContent?.includes("not configured"),null,{timeout:15000}).catch(()=>{});
     const feedbackStatus=await page.locator("#feedback-status").textContent();
     if(!feedbackStatus?.includes("Thanks"))issues.push("feedback form submission failed: "+(feedbackStatus||"no status"));
     report.api.push({endpoint:"feedback-form",status:feedbackStatus,submitted:!!feedbackStatus?.includes("Thanks")});
    }else issues.push("homepage feedback form missing");
   }
   if(errors.length)issues.push(...errors.slice(0,4));
   report.checks.push({profile:profile.name,route,status:response?.status()??null,issues,state:s});if(issues.length)report.failures.push({profile:profile.name,route,issues});
  }catch(e){report.failures.push({profile:profile.name,route,issues:["test exception: "+String(e?.message||e)]});}finally{await page.close();}
 }
 const p=await browser.newPage();
 for(const endpoint of ["/health","/api/health","/api/image-generate","/api/xray","/api/autopilot"])try{const r=await p.request.get(new URL(endpoint,base).href,{timeout:20000,headers:{"accept":"application/json"}});const body=(await r.text()).slice(0,400);const contentType=r.headers()["content-type"]||"";const json=contentType.includes("application/json")||contentType.includes("+json");report.api.push({endpoint,status:r.status(),ok:r.ok(),contentType,json,middleware:r.headers()["x-sidecraft-middleware"]||null,htmlError:r.headers()["x-sidecraft-html-error"]||null,url:r.url(),body});if(!json||r.status()>=400)report.failures.push({profile:"API",route:endpoint,issues:[(!json?"Expected JSON, got "+contentType+": "+body.slice(0,80):"HTTP "+r.status())]});if(r.headers()["x-sidecraft-middleware"]!=="active")report.failures.push({profile:"API",route:endpoint,issues:["Pages middleware/API routing did not execute"]});}catch(e){report.api.push({endpoint,error:String(e?.message||e)});report.failures.push({profile:"API",route:endpoint,issues:[String(e?.message||e)]});}
 await p.close();
}finally{await browser.close();}
report.summary={totalChecks:report.checks.length,passed:report.checks.filter(c=>!c.issues.length).length,failed:report.failures.length,apiChecks:report.api.length};
report.finishedAt=new Date().toISOString();writeFileSync("sidecraft-playwright-report.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report.summary,null,2));if(report.failures.length)process.exitCode=1;
