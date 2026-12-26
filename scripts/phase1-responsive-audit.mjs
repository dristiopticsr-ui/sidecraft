import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const base = process.env.SIDECRAFT_BASE_URL || "https://sidecraft.devs.li";
const routes = [
  "/", "/about", "/admin.html", "/ai", "/creative-tools", "/creator", "/flow",
  "/image-studio", "/login.html", "/portfolio.html", "/privacy.html", "/profile.html",
  "/projects.html", "/register.html", "/tools.html", "/useful-links.html", "/paper-ai",
  "/unmess-ai", "/vault.html", "/help/", "/xray", "/labs.html", "/blox.html", "/blox-apex.html", "/games/", "/games/blox/", "/sidecraft-blox.html",
  "/tools/gst-calculator", "/tools/image-compressor", "/tools/photo-to-pdf",
  "/tools/qr-code-generator", "/tools/youtube-metadata-helper"
];
const widths = [375, 390, 430, 1280, 1440];
const report = { base, routes: routes.length, widths, checks: [], failures: [], warnings: [] };
const browser = await chromium.launch({ headless: true });

try {
  for (const route of routes) {
    for (const width of widths) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        deviceScaleFactor: width <= 430 ? 2 : 1,
        isMobile: width <= 430,
        hasTouch: width <= 430
      });
      const pageErrors = [];
      page.on("pageerror", error => pageErrors.push(error.message));

      if (route === "/paper-ai") {
        await page.route("**/api/paper-ai", routeRequest => {
          if (routeRequest.request().method() === "POST") {
            return routeRequest.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ text: "## Paper AI QA\\n\\nThis saved response is a test.\\n\\n| Feature | Result |\\n|---|---|\\n| Auto-save | Working |" })
            });
          }
          return routeRequest.continue();
        });
      }

      try {
        const response = await page.goto(new URL(route, base).toString(), {
          waitUntil: "domcontentloaded",
          timeout: 35000
        });
        await page.waitForTimeout(500);

        const metrics = await page.evaluate(() => {
          const visible = element => {
            const style = getComputedStyle(element);
            const rect = element.getBoundingClientRect();
            return style.display !== "none" && style.visibility !== "hidden" &&
              Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
          };
          const rectOf = element => {
            const r = element.getBoundingClientRect();
            return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height };
          };
          const header = document.querySelector(".header");
          const headerSelectors = [".brand", ".nav", ".nav-cta", ".sc-account-control",
            ".sc-theme-header-control", ".sc-search-trigger", "#sc-global-search-trigger", ".mobile-menu"];
          const headerItemMap = new Map();
          if (header) for (const selector of headerSelectors) {
            for (const element of header.querySelectorAll(selector)) {
              if (!visible(element) || headerItemMap.has(element)) continue;
              headerItemMap.set(element, {
                selector, rect: rectOf(element),
                text:(element.innerText || element.getAttribute("aria-label") || "").trim().slice(0,40)
              });
            }
          }
          const headerItems = [...headerItemMap.values()];
          const overlaps = [];
          for (let i=0;i<headerItems.length;i++) for (let j=i+1;j<headerItems.length;j++) {
            const a=headerItems[i].rect,b=headerItems[j].rect;
            const overlapX=Math.min(a.right,b.right)-Math.max(a.left,b.left);
            const overlapY=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
            if (overlapX>2 && overlapY>2) overlaps.push({a:headerItems[i].selector,b:headerItems[j].selector,overlapX,overlapY});
          }
          const targets=[...document.querySelectorAll(
            "button,[role='button'],.nav a,.wb-tool-filters button,.creator-tab,.creator-quick-links a,.command-item,.sc-search-result"
          )].filter(visible);
          const undersizedTargets=targets.map(element => ({
            tag:element.tagName.toLowerCase(),className:String(element.className||"").slice(0,80),
            text:(element.innerText||element.getAttribute("aria-label")||"").trim().slice(0,45),
            width:rectOf(element).width,height:rectOf(element).height
          })).filter(item => item.width<44 || item.height<44);
          const textFields=[...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),textarea,select")].filter(visible);
          const smallInputs=textFields.map(element=>({
            tag:element.tagName.toLowerCase(),type:element.type||"",id:element.id||"",
            fontSize:parseFloat(getComputedStyle(element).fontSize)
          })).filter(item=>item.fontSize<16);
          const hasSiteNav=Boolean(header?.querySelector(".nav"));
          const hasHorizontalOverflow=document.documentElement.scrollWidth>innerWidth+1 || (document.body?.scrollWidth||0)>innerWidth+1;
          const overflowingElements=hasHorizontalOverflow
            ? [...document.querySelectorAll("body *")].filter(visible).map(element=>{
                const rect=rectOf(element);
                return {
                  tag:element.tagName.toLowerCase(),
                  id:element.id||"",
                  className:String(element.className||"").slice(0,100),
                  text:(element.innerText||element.getAttribute("aria-label")||"").trim().replace(/\\s+/g," ").slice(0,70),
                  left:Math.round(rect.left*10)/10,
                  right:Math.round(rect.right*10)/10,
                  width:Math.round(rect.width*10)/10,
                  height:Math.round(rect.height*10)/10,
                  scrollWidth:element.scrollWidth||0,
                  clientWidth:element.clientWidth||0
                };
              }).filter(item=>item.right>innerWidth+1 || item.left < -1)
                .sort((a,b)=>b.right-a.right).slice(0,20)
            : [];
          return {
            title:document.title,
            viewport:innerWidth,
            documentWidth:document.documentElement.scrollWidth,
            bodyWidth:document.body?.scrollWidth||0,
            horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1 || (document.body?.scrollWidth||0)>innerWidth+1,
            overflowingElements,
            headerItems,headerOverlaps:overlaps,
            visibleTargetCount:targets.length,undersizedTargets,
            textInputCount:textFields.length,smallInputs,
            hasSiteNav,
            hasThemeToggle:Boolean(document.querySelector("#sc-theme-toggle")),
            hasSearchTrigger:Boolean(document.querySelector("#sc-global-search-trigger")),
            hasCommandOverlay:Boolean(document.querySelector("#sc-command-overlay")),
            hasMobileMenu:Boolean(document.querySelector(".mobile-menu")),
            hasAutopilot:Boolean(document.querySelector("#sc-autopilot .sc-auto-launch"))
          };
        });

        const issues=[];
        if (!response || response.status()>=400) issues.push("HTTP status " +(response?.status() ?? "no response"));
        if (metrics.horizontalOverflow) issues.push("horizontal overflow");
        if (metrics.headerOverlaps.length) issues.push("header element overlap");
        if (width<=430 && metrics.undersizedTargets.length && !route.startsWith("/games/")) issues.push("mobile targets below 44px");
        if (width<=430 && metrics.smallInputs.length) issues.push("mobile text inputs below 16px");
        if (metrics.hasSiteNav && (!metrics.hasThemeToggle || !metrics.hasSearchTrigger || !metrics.hasCommandOverlay)) {
          issues.push("shared theme/search UI missing");
        }

        if (width<=1024 && metrics.hasMobileMenu) {
          const menu=page.locator(".mobile-menu").first();
          if (await menu.isVisible()) {
            await menu.click({timeout:5000});
            await page.waitForTimeout(180);
            const opened=await page.evaluate(()=>({
              navOpen:Boolean(document.querySelector(".sc-liquid-drawer.is-open")),
              locked:document.body.classList.contains("sc-menu-open")
            }));
            if (!opened.navOpen || !opened.locked) issues.push("mobile drawer did not open/body lock missing");
            await page.keyboard.press("Escape");
            await page.waitForTimeout(120);
            const closed=await page.evaluate(()=>({
              navOpen:Boolean(document.querySelector(".sc-liquid-drawer.is-open")),
              locked:document.body.classList.contains("sc-menu-open")
            }));
            if (closed.navOpen || closed.locked) issues.push("mobile drawer did not close on Escape");
          } else issues.push("mobile menu button is not visible");
        }

        if (metrics.hasSearchTrigger) {
          await page.locator("#sc-global-search-trigger").click({timeout:5000});
          await page.waitForTimeout(100);
          const opened=await page.locator("#sc-command-overlay.open").count();
          if (!opened) issues.push("quick search did not open");
          await page.keyboard.press("Escape");
          await page.waitForTimeout(80);
          if (await page.locator("#sc-command-overlay.open").count()) issues.push("quick search did not close on Escape");
        }

        if (metrics.hasThemeToggle) {
          const before=await page.locator("html").getAttribute("data-theme");
          await page.locator("#sc-theme-toggle").click({timeout:5000});
          const after=await page.locator("html").getAttribute("data-theme");
          if (before===after) issues.push("theme toggle did not change theme");
          await page.locator("#sc-theme-toggle").click();
          const restored=await page.locator("html").getAttribute("data-theme");
          if (restored!==before) issues.push("theme toggle did not restore original theme");
        }

        if (metrics.hasAutopilot) {
          await page.locator("#sc-autopilot .sc-auto-launch").click({timeout:5000});
          const autopilotState=await page.evaluate(()=>({
            visible:!document.querySelector("#sc-autopilot .sc-auto-panel")?.hidden,
            chips:document.querySelectorAll("#sc-autopilot .sc-auto-chips button").length,
            input:Boolean(document.querySelector("#sc-autopilot textarea"))
          }));
          if(!autopilotState.visible||autopilotState.chips!==4||!autopilotState.input)issues.push("Autopilot panel/chips failed to open");
          await page.locator("#sc-autopilot .sc-auto-close").click();
        }
        if (route === "/paper-ai") {
          const paperState = await page.evaluate(() => ({
            sheet: Boolean(document.querySelector(".paper-sheet")),
            composer: Boolean(document.querySelector("#promptInput")),
            history: Boolean(document.querySelector("#historyBtn")),
            export: Boolean(document.querySelector("#exportBtn")),
            newChat: Boolean(document.querySelector("#newChatBtn")),
            title: document.title
          }));
          if (!paperState.sheet || !paperState.composer || !paperState.history || !paperState.export || !paperState.newChat) {
            issues.push("Paper AI writing desk or archive controls are missing");
          }
          await page.locator("#promptInput").fill("Please save this Paper AI test chat.");
          await page.locator("#sendBtn").click();
          await page.locator(".message.assistant .message-body").last().waitFor({ timeout: 8000 });
          const savedArchive = await page.evaluate(() => JSON.parse(localStorage.getItem("sidecraft.paperai.archive.v2") || "[]"));
          if (savedArchive.length !== 1 || savedArchive[0].messages.length !== 2) {
            issues.push("Paper AI did not automatically save the user message and assistant reply");
          }
          if (await page.locator(".message.assistant .message-body table").count() !== 1) {
            issues.push("Paper AI Markdown table rendering failed");
          }
          await page.locator("#exportBtn").click();
          const [download] = await Promise.all([
            page.waitForEvent("download"),
            page.locator('[data-export="chat-md"]').click()
          ]);
          if (download.suggestedFilename() !== "paper-ai-chat.md") {
            issues.push("Paper AI full-chat Markdown export used an unexpected filename");
          }
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.locator(".message.assistant .message-body").last().waitFor({ timeout: 8000 });
          const restored = await page.evaluate(() => JSON.parse(localStorage.getItem("sidecraft.paperai.archive.v2") || "[]"));
          if (!restored.length || restored[0].messages.length !== 2) {
            issues.push("Paper AI did not restore the saved conversation after reload");
          }
          await page.locator("#newChatBtn").click();
          if (await page.locator(".welcome-card").count() !== 1) {
            issues.push("Paper AI New action did not open a fresh sheet");
          }
          await page.locator("#historyBtn").click();
          const historyCount = await page.locator("#historyCount").innerText();
          if (historyCount !== "1" || await page.locator("#historyList .history-item").count() !== 1) {
            issues.push("Paper AI history did not retain the previous chat after starting a new one");
          }
          if (width <= 700) {
            const drawerOpen = await page.locator("#archivePanel").evaluate(element => element.classList.contains("open"));
            if (!drawerOpen) issues.push("Paper AI mobile History drawer did not open");
          }
        }

        if (route==="/xray") {
          const xrayState=await page.evaluate(()=>({
            form:Boolean(document.querySelector("#xray-form")),
            lens:document.querySelectorAll("#xray-lens option").length,
            language:document.querySelectorAll("#xray-language option").length,
            chips:document.querySelectorAll(".xray-chips button").length,
            manifest:Boolean(document.querySelector('link[rel="manifest"]'))
          }));
          if(!xrayState.form||xrayState.lens!==5||xrayState.language!==5||xrayState.chips!==4||!xrayState.manifest)issues.push("X-Ray or PWA controls are incomplete");
          const [autoApi,xrayApi]=await Promise.all([page.request.get(new URL("/api/autopilot",base).toString()),page.request.get(new URL("/api/xray",base).toString())]);
          if(!autoApi.ok()||!xrayApi.ok())issues.push("Phase 2 API health route failed");
          else {
            const [autoHealth,xrayHealth]=await Promise.all([autoApi.json(),xrayApi.json()]);
            if(!autoHealth.groqConfigured)report.warnings.push({route,width,warning:"GROQ_API_KEY is not available; Autopilot will use Gemini/Workers AI fallback."});
            if(!xrayHealth.geminiConfigured)report.warnings.push({route,width,warning:"GEMINI_API_KEY is not available for X-Ray primary analysis."});
          }
        }

        if (route==="/creative-tools" && metrics.hasSiteNav) {
          const searchInput=page.locator("#toolSearch");
          if (await searchInput.count()) {
            await searchInput.fill("GST");
            await page.waitForTimeout(80);
            const searchCount=await page.locator("#workbenchGrid .wb-card:not([hidden])").count();
            if (searchCount<1) issues.push("Creative Tools live search returned no GST matches");
            await searchInput.fill("");
            await page.locator('[data-tool-filter="developer"]').click();
            await page.waitForTimeout(80);
            const developerCount=await page.locator("#workbenchGrid .wb-card:not([hidden])").count();
            if (developerCount<1) issues.push("Creative Tools Developer category filter is empty");
            await page.locator('[data-tool-filter="all"]').click();
            await page.waitForTimeout(80);
            const allCount=await page.locator("#workbenchGrid .wb-card:not([hidden])").count();
            const allLabel=await page.locator("#toolCount").innerText();
            if (allCount<15 || !/47 of 47 utilities shown/i.test(allLabel)) issues.push("Creative Tools All filter did not restore the full utility catalog");
          } else issues.push("Creative Tools search input is missing");
        }

        if (pageErrors.length) report.warnings.push({route,width,pageErrors:pageErrors.slice(0,4)});
        if (pageErrors.some(message => /Invalid or unexpected token|SyntaxError/i.test(message))) issues.push("client-side JavaScript syntax error");
        const result={route,width,status:response?.status()??null,issues,metrics};
        report.checks.push(result);
        if (issues.length) report.failures.push({route,width,issues});
      } catch (error) {
        report.failures.push({route,width,issues:["test exception: "+String(error?.message||error)]});
      } finally {
        await page.close();
      }
    }
  }
  const apiContext=await browser.newContext();
  try {
    const autoResponse=await apiContext.request.post(new URL("/api/autopilot",base).toString(),{
      data:{task:"Create a QR code for https://example.com",language:"en-IN"},timeout:45000
    });
    const autoData=await autoResponse.json().catch(()=>({}));
    if(!autoResponse.ok()||typeof autoData.tool_path!=="string"||typeof autoData.tool_id!=="string"||!autoData.fields||autoData.auto_run!==true||typeof autoData.assistant_message!=="string"){
      report.failures.push({route:"/api/autopilot",width:"API",issues:["Autopilot POST response did not match its strict task schema (HTTP "+autoResponse.status()+"): "+String(autoData.error||"unknown error")+" "+JSON.stringify(autoData.diagnostics||autoData.diagnostic||autoData.stack||[])]});
    }else report.warnings.push({route:"/api/autopilot",width:"API",provider:autoData.provider,selectedTool:autoData.tool_id});
    const xrayResponse=await apiContext.request.post(new URL("/api/xray",base).toString(),{
      data:{text:"A new app will reach 10,000 users in its first month because the interface looks modern. The team has not interviewed users or tested demand.",lens:"Everyday",language:"English"},timeout:45000
    });
    const xrayData=await xrayResponse.json().catch(()=>({}));
    const result=xrayData.result;
    if(!xrayResponse.ok()||!result||typeof result.verdict!=="string"||!(Number(result.score)>=0&&Number(result.score)<=100)||!Array.isArray(result.hidden_traps)||!Array.isArray(result.breakdown)||!Array.isArray(result.checklist)||!result.smart_extra){
      report.failures.push({route:"/api/xray",width:"API",issues:["X-Ray POST response did not match the analysis dashboard schema (HTTP "+xrayResponse.status()+"): "+String(xrayData.error||"unknown error")+" "+String(xrayData.diagnostic||"")+" "+String(xrayData.stack||"")]});
    }else report.warnings.push({route:"/api/xray",width:"API",provider:xrayData.provider,score:result.score});
  } catch(error) {
    report.failures.push({route:"Phase 2 API smoke",width:"API",issues:[String(error?.message||error)]});
  } finally {
    await apiContext.close();
  }
} finally {
  await browser.close();
}

report.summary={
  totalChecks:report.checks.length,
  passed:report.checks.filter(item=>item.issues.length===0).length,
  failed:report.failures.length,
  warnings:report.warnings.length
};
writeFileSync("phase1-responsive-report.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report.summary,null,2));
if (report.failures.length) process.exitCode=1;
