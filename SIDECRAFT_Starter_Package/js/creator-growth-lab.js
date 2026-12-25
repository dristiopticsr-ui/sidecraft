document.addEventListener("DOMContentLoaded",()=>{
"use strict";
const $=id=>document.getElementById(id);
const tabs=[...document.querySelectorAll(".cgl-tab")],panels=[...document.querySelectorAll(".cgl-panel")];
function selectTab(name,focus=false){tabs.forEach(t=>{const on=t.dataset.tab===name;t.classList.toggle("active",on);t.setAttribute("aria-selected",String(on));t.tabIndex=on?0:-1;});panels.forEach(p=>{const on=p.dataset.panel===name;p.hidden=!on;p.classList.toggle("active",on);});if(focus)tabs.find(t=>t.dataset.tab===name)?.focus();}
tabs.forEach(t=>{
 t.addEventListener("click",()=>{selectTab(t.dataset.tab);history.replaceState(null,"","#"+t.dataset.tab);});
 t.addEventListener("keydown",event=>{
  const keys=["ArrowRight","ArrowDown","ArrowLeft","ArrowUp","Home","End"];
  if(!keys.includes(event.key))return;
  event.preventDefault();
  const index=tabs.indexOf(t);
  const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:["ArrowRight","ArrowDown"].includes(event.key)?(index+1)%tabs.length:(index-1+tabs.length)%tabs.length;
  const name=tabs[next].dataset.tab;
  selectTab(name,true);history.replaceState(null,"","#"+name);
 });
});
if(location.hash&&tabs.some(t=>t.dataset.tab===location.hash.slice(1)))selectTab(location.hash.slice(1));else if(tabs[0])selectTab(tabs[0].dataset.tab);
const status=(target,msg,error=false)=>{target.innerHTML="";const p=document.createElement("p");p.className="cgl-status"+(error?" cgl-error":"");p.textContent=msg;target.append(p);};
async function askAI(prompt,target,button){
 button.disabled=true;button.setAttribute("aria-busy","true");button.dataset.label=button.textContent;button.textContent="Working…";
 status(target,"SIDECRAFT AI is preparing your deliverable. Keep this tab open…");
 try{
  const res=await fetch("/api/ai-chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({mode:"create",outputMode:"long",contents:[{role:"user",parts:[{text:prompt.slice(0,17500)}]}]})});
  const raw=await res.text();let data={};try{data=raw?JSON.parse(raw):{};}catch{throw new Error("AI returned an unreadable response (HTTP "+res.status+").");}
  if(!res.ok||!data.text||data.complete===false)throw new Error(data.error||"AI could not complete this request.");
  return data.text;
 }catch(e){status(target,e.message||"Request failed. Please retry.",true);return null;}
 finally{button.disabled=false;button.removeAttribute("aria-busy");button.textContent=button.dataset.label||"Generate";}
}
function renderMarkdown(target,source){
 target.innerHTML="";
 const root=document.createElement("div");root.className="cgl-output-text cgl-markdown";
 const lines=String(source||"").replace(/\r\n?/g,"\n").split("\n");
 let list=null,table=null,paragraph=[];
 const flushParagraph=()=>{if(!paragraph.length)return;const p=document.createElement("p");p.textContent=paragraph.join(" ");root.append(p);paragraph=[];};
 const flushList=()=>{if(list){root.append(list);list=null;}};
 const flushTable=()=>{if(table){root.append(table);table=null;}};
 const inline=(el,value)=>{
  const raw=String(value||"");const re=/\*\*([^*]+)\*\*/g;let at=0,m;
  while((m=re.exec(raw))){if(m.index>at)el.append(document.createTextNode(raw.slice(at,m.index)));const node=document.createElement("strong");node.textContent=m[1];el.append(node);at=re.lastIndex;}
  if(at<raw.length)el.append(document.createTextNode(raw.slice(at)));
 };
 const isTableLine=line=>/^\s*\|.*\|\s*$/.test(line);
 const isDivider=line=>/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
 const addTableRow=(line,header=false)=>{const cells=line.trim().replace(/^\||\|$/g,"").split("|").map(x=>x.trim());const tr=document.createElement("tr");cells.forEach(value=>{const cell=document.createElement(header?"th":"td");inline(cell,value);tr.append(cell);});table.append(tr);};
 for(const line of lines){
  const trimmed=line.trim();
  if(!trimmed){flushParagraph();flushList();continue;}
  if(isTableLine(trimmed)){
   flushParagraph();flushList();
   if(isDivider(trimmed))continue;
   if(!table){table=document.createElement("table");table.className="cgl-output-table";addTableRow(trimmed,true);}
   else addTableRow(trimmed,false);
   continue;
  }else flushTable();
  const heading=trimmed.match(/^(#{1,3})\s+(.+)$/);
  if(heading){flushParagraph();flushList();const h=document.createElement("h"+Math.min(4,Number(heading[1].length)+1));inline(h,heading[2]);root.append(h);continue;}
  const bullet=trimmed.match(/^[-*•]\s+(.+)$/),numbered=trimmed.match(/^\d+[.)]\s+(.+)$/);
  if(bullet||numbered){flushParagraph();const kind=bullet?"ul":"ol";if(!list||list.tagName.toLowerCase()!==kind){flushList();list=document.createElement(kind);}const li=document.createElement("li");inline(li,(bullet||numbered)[1]);list.append(li);continue;}
  flushList();paragraph.push(trimmed);
 }
 flushParagraph();flushList();flushTable();target.append(root);
}
function showText(target,text){renderMarkdown(target,text);}
document.querySelectorAll("[data-copy]").forEach(btn=>{const original=btn.textContent;btn.addEventListener("click",async()=>{const el=$(btn.dataset.copy);const txt=el?.innerText||"";if(!txt.trim())return;try{await navigator.clipboard.writeText(txt);btn.textContent="Copied ✓";}catch{btn.textContent="Select and copy";}setTimeout(()=>btn.textContent=original,1600);});});
document.querySelectorAll("[data-export]").forEach(btn=>btn.addEventListener("click",()=>{const el=$(btn.dataset.export),txt=el?.innerText||"";if(!txt.trim())return;const slug=btn.dataset.export.replace(/-result$/,"").replace(/[^a-z0-9]+/gi,"-").toLowerCase();downloadTextFile("sidecraft-"+slug+"-brief.md",txt,"text/markdown;charset=utf-8");btn.textContent="Downloaded ✓";setTimeout(()=>btn.textContent=btn.dataset.export==="localize-result"?"Download brief ↓":"Download .md ↓",1600);}));
let clipObjectUrl="";
$("clip-file").addEventListener("change",e=>{const f=e.target.files?.[0],box=$("clip-preview");box.innerHTML="";if(clipObjectUrl)URL.revokeObjectURL(clipObjectUrl);clipObjectUrl="";if(!f){box.hidden=true;return;}if(f.size>150*1024*1024){status(box,"File exceeds 150 MB. Choose a smaller preview file.",true);box.hidden=false;return;}clipObjectUrl=URL.createObjectURL(f);const el=document.createElement(f.type.startsWith("video/")?"video":"audio");el.src=clipObjectUrl;el.controls=true;el.preload="metadata";box.append(el);box.hidden=false;});
$("clip-generate").addEventListener("click",async()=>{const transcript=$("clip-transcript").value.trim(),target=$("clip-result"),btn=$("clip-generate");if(transcript.length<80){status(target,"Paste at least a short transcript (80 characters). The selected file is only previewed locally; automatic transcription is not enabled yet.",true);return;}const prompt="You are a senior short-form video editor and content strategist. Analyze ONLY the transcript supplied. Do not invent quotes, facts or timestamps. If timestamps are absent, say 'timestamp not supplied' and give approximate sequence markers only when inferable. Produce: 1) executive summary; 2) 5-8 strongest clip candidates ranked by hook strength, each with exact transcript excerpt, start/end timestamp if supplied, why it works, suggested on-screen text; 3) three opening hook alternatives per top clip; 4) platform-specific edit notes for "+$("clip-platform").value+"; 5) one caption and CTA per top clip; 6) moments to cut or fact-check. Language: "+$("clip-language").value+". Goal: "+$("clip-goal").value+". Keep output actionable and clearly separate direct transcript quotes from your suggestions. TRANSCRIPT:\n"+transcript;const out=await askAI(prompt,target,btn);if(out)showText(target,out);});
$("trend-generate").addEventListener("click",async()=>{const niche=$("trend-niche").value.trim(),target=$("trend-result"),btn=$("trend-generate");if(!niche){status(target,"Enter your niche first.",true);return;}const prompt="Act as a rigorous creator opportunity analyst. Build a useful trend-opportunity brief for niche: "+niche+". Platform: "+$("trend-platform").value+". Audience: "+$("trend-audience").value+". User-supplied public observations, links, headlines or notes:\n"+($("trend-signals").value.trim()||"No external observations supplied.")+"\nIMPORTANT: You do not have verified live access to Instagram or YouTube ranking feeds in this task. Never claim a topic is currently trending, viral, rising, or has a view count unless the supplied evidence directly supports it. Separate (A) evidence supplied, (B) evergreen audience interests, (C) hypotheses to validate, and (D) 10 content experiments. For each experiment give hook, format, audience value, production effort, and a metric to watch. Add a 7-day test plan and a short list of search phrases the creator can verify on-platform. State confidence and evidence gaps.";const out=await askAI(prompt,target,btn);if(out)showText(target,out);});
$("thumb-generate").addEventListener("click",async()=>{const topic=$("thumb-topic").value.trim(),target=$("thumb-result"),btn=$("thumb-generate"),download=$("thumb-download");if(topic.length<8){status(target,"Describe the video or post topic in at least 8 characters.",true);return;}btn.disabled=true;btn.textContent="Generating image…";download.hidden=true;status(target,"Connecting to Cloudflare Workers AI image generation…");try{const prompt="Create a premium, professional creator thumbnail image for this topic: "+topic+". Visual style: "+$("thumb-style").value+". "+($("thumb-words").value.trim()?"Leave a clean, high-contrast area for this exact short title (do not attempt to render text): "+$("thumb-words").value.trim()+". ":"")+"Strong focal subject, clear visual hierarchy, polished lighting, crisp composition, no logos, no watermark, no fake UI. The image should communicate the idea instantly.";const res=await fetch("/api/image-generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt,aspectRatio:$("thumb-format").value,mode:"fast"})});const raw=await res.text();let data={};try{data=raw?JSON.parse(raw):{};}catch{throw new Error("Image service returned an unreadable response.");}if(!res.ok||!data.image)throw new Error(data.error||"Image generation failed.");target.innerHTML="";const img=document.createElement("img");img.className="cgl-thumb-img";img.alt="AI-generated creator thumbnail";img.src=data.image;target.append(img);download.href=data.image;download.hidden=false;}catch(e){status(target,e.message||"Image generation failed.",true);}finally{btn.disabled=false;btn.textContent="Generate thumbnail ↗";}});

function parseStructuredJson(text){
 const clean=String(text||"").trim();
 const candidate=clean.slice(clean.indexOf("{"),clean.lastIndexOf("}")+1);
 if(!candidate||!candidate.startsWith("{"))throw new Error("The AI response was not valid structured data. Please retry.");
 try{return JSON.parse(candidate);}catch(_){throw new Error("The AI response could not be parsed. Try a shorter transcript.");}
}
function downloadTextFile(filename,text,mime){
 const blob=new Blob([text],{type:mime||"text/plain;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function renderSections(target,title,sections){
 target.innerHTML="";
 const wrap=document.createElement("div");wrap.className="cgl-output-text";
 const h=document.createElement("h3");h.textContent=title;wrap.append(h);
 sections.forEach(([label,value])=>{
  if(value===undefined||value===null||value==="")return;
  const section=document.createElement("section");section.style.marginTop="16px";
  const strong=document.createElement("strong");strong.textContent=label;
  const p=document.createElement("p");p.style.whiteSpace="pre-wrap";
  p.textContent=Array.isArray(value)?value.map(v=>typeof v==="string"?v:JSON.stringify(v)).join("\n"):String(value);
  section.append(strong,p);wrap.append(section);
 });
 target.append(wrap);
}
function parseSubtitleTime(value){
 const m=String(value||"").match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?$/);
 if(!m)return 0;
 return Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number("0."+(m[4]||"0"));
}
function formatSubtitleTime(value,comma){
 const ms=Math.max(0,Math.round(value*1000));
 const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000),r=ms%1000;
 return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")+(comma?",":".")+String(r).padStart(3,"0");
}
function makeSubtitleFile(items,format){
 return items.map((item,i)=>{
  const start=parseSubtitleTime(item.start),end=Math.max(start+0.8,parseSubtitleTime(item.end));
  return (format==="vtt"?"":String(i+1)+"\n")+formatSubtitleTime(start,format!=="vtt")+" --> "+formatSubtitleTime(end,format!=="vtt")+(format==="vtt"?"":"\n")+String(item.text||"").trim();
 }).join("\n\n");
}
let localizedSubtitleText="",localizedSubtitleFormat="srt";
$("localize-generate").addEventListener("click",async()=>{
 const transcript=$("localize-transcript").value.trim(),target=$("localize-result"),btn=$("localize-generate");
 if(transcript.length<20){status(target,"Paste at least 20 characters of transcript.",true);return;}
 const prompt="You are a professional audiovisual translator and subtitle editor. Localize the transcript below from "+$("localize-source").value+" into "+$("localize-target").value+". Style: "+$("localize-style").value+". Preserve factual meaning, names, numbers, intent and culturally important expressions. Do not add claims. Return ONLY valid JSON with this exact schema: {\"localized_script\":\"complete natural translation\",\"caption\":\"short social caption in target language\",\"notes\":\"brief localization decisions and any ambiguous phrase\",\"timing_basis\":\"source timestamps or estimated timings\",\"subtitles\":[{\"start\":\"00:00:00.000\",\"end\":\"00:00:03.500\",\"text\":\"short readable subtitle\"}]}. Keep subtitle lines concise (ideally 42 characters or less per line, max 2 lines per cue), split at natural speech pauses. Preserve supplied timestamps; if none are supplied, estimate sequential timings and explicitly mark them as estimates. Do not invent speaker identities. Transcript:\n"+transcript;
 const out=await askAI(prompt,target,btn);if(!out)return;
 try{
  const data=parseStructuredJson(out);
  if(typeof data.localized_script!=="string"||!Array.isArray(data.subtitles)||!data.subtitles.length)throw new Error("The AI did not return a complete localized script and subtitle cues.");
  localizedSubtitleFormat=$("localize-format").value;
  localizedSubtitleText=makeSubtitleFile(data.subtitles,localizedSubtitleFormat);
  renderSections(target,"Localized deliverables",[
   ["LOCALIZED SCRIPT",data.localized_script],["SOCIAL CAPTION",data.caption],
   ["SUBTITLE TIMING",data.timing_basis],["LOCALIZATION NOTES",data.notes],
   ["SUBTITLE PREVIEW",data.subtitles.map((s,i)=>String(i+1)+". "+s.start+" → "+s.end+"\n"+s.text)]
  ]);
  $("localize-download").disabled=false;
 }catch(e){status(target,e.message,true);}
});
$("localize-download").addEventListener("click",()=>{
 if(!localizedSubtitleText)return;
 const vtt=localizedSubtitleFormat==="vtt";
 downloadTextFile("sidecraft-localized-subtitles."+(vtt?"vtt":"srt"),vtt?"WEBVTT\n\n"+localizedSubtitleText:localizedSubtitleText,vtt?"text/vtt;charset=utf-8":"application/x-subrip;charset=utf-8");
});
$("intel-generate").addEventListener("click",async()=>{
 const niche=$("intel-niche").value.trim(),metrics=$("intel-metrics").value.trim(),target=$("intel-result"),btn=$("intel-generate");
 if(!niche||metrics.length<30){status(target,"Add your niche and at least a few rows of recent post metrics or observations.",true);return;}
 const prompt="Act as a senior creator analytics strategist. Produce an evidence-led channel decision brief. Niche: "+niche+". Platform: "+$("intel-platform").value+". Primary goal: "+$("intel-goal").value+". Audience size supplied: "+($("intel-followers").value||"not supplied")+". Posting frequency: "+$("intel-frequency").value+". Context: "+$("intel-context").value.trim()+". User-supplied post metrics and observations:\n"+metrics+"\nRules: you have NO live account access. Use only supplied numbers. Do not infer missing views, reach, watch time, engagement rate or follower changes. If rows are inconsistent, explain. Calculate rates only when denominator and numerator are present; show formula and sample size. Separate observed facts, reasonable interpretation and hypotheses. Output in this exact order: 1) EXECUTIVE READOUT (3 sentences); 2) DATA QUALITY & LIMITATIONS; 3) CONTENT SCORECARD (rank only where comparable); 4) WHAT IS WORKING / WHAT IS NOT (evidence per point); 5) AUDIENCE & FORMAT HYPOTHESES (label hypotheses); 6) TOP 5 PRIORITIES ranked by impact, effort and confidence; 7) NEXT 7-DAY PUBLISHING PLAN (specific formats and hooks); 8) EXPERIMENTS & SUCCESS METRICS; 9) WHAT NOT TO DO. Be candid and specific, no generic growth hacks, no guaranteed growth claims.";
 const out=await askAI(prompt,target,btn);if(out)showText(target,out);
});
$("ugc-generate").addEventListener("click",async()=>{
 const product=$("ugc-product").value.trim(),proof=$("ugc-benefit").value.trim(),audience=$("ugc-audience").value.trim(),target=$("ugc-result"),btn=$("ugc-generate");
 if(product.length<2||proof.length<20||audience.length<3){status(target,"Add the product, its real benefits or proof, and a target audience.",true);return;}
 const prompt="You are a senior direct-response creative strategist producing an ethical UGC-style campaign kit. Product/service: "+product+". Verified benefits, proof and limitations supplied by user: "+proof+". Target audience: "+audience+". Platform: "+$("ugc-platform").value+". Objective: "+$("ugc-objective").value+". Creative tone: "+$("ugc-tone").value+". Offer/CTA: "+$("ugc-offer").value.trim()+". Deliver a premium, production-ready kit with: 1) CAMPAIGN STRATEGY (audience tension, promise, evidence, one-sentence positioning); 2) THREE DISTINCT CREATIVE CONCEPTS; 3) 15-SECOND SCRIPT and 30-SECOND SCRIPT with timecodes, spoken lines, on-screen text and shot direction; 4) SHOT LIST / PRODUCTION CHECKLIST; 5) THREE OPENING HOOKS; 6) PRIMARY CAPTION plus alternate caption; 7) CTA and landing-page message match; 8) A/B TEST PLAN with one variable at a time and success metric; 9) CLAIMS & DISCLOSURE CHECK. Critical: do not invent customer stories, testimonials, statistics, certifications, scarcity, discounts or product capabilities. Use only evidence supplied. Mark missing proof as [PROOF NEEDED]. Include a clear paid partnership/ad disclosure reminder when applicable. Make scripts natural, not robotic. Format with clear headings and concise production tables.";
 const out=await askAI(prompt,target,btn);if(out)showText(target,out);
});

let carouselSlides=[];
function wrapText(ctx,text,maxWidth){const words=String(text||"").split(/\s+/);const lines=[];let line="";for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);return lines;}
function drawSlide(canvas,slide,index,total,design){const ctx=canvas.getContext("2d");const W=1080,H=1350;canvas.width=W;canvas.height=H;const bg=design==="bold"?"#20231f":design==="sage"?"#e7ebe2":"#f5f4ef",fg=design==="bold"?"#f7f7f2":"#252820",accent=design==="bold"?"#a6b49b":"#74816a";ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);ctx.fillStyle=accent;ctx.fillRect(72,78,76,7);ctx.font="500 25px monospace";ctx.fillText("SIDECRAFT  /  CREATOR NOTES",72,145);ctx.textAlign="right";ctx.fillText(String(index+1).padStart(2,"0")+" / "+String(total).padStart(2,"0"),1008,145);ctx.textAlign="left";ctx.fillStyle=fg;ctx.font="700 66px Arial";const titleLines=wrapText(ctx,slide.title||"A useful idea",900);let y=330;titleLines.slice(0,3).forEach(line=>{ctx.fillText(line,72,y);y+=82;});ctx.fillStyle=design==="bold"?"#d5dbce":"#5e6559";ctx.font="400 39px Arial";const bodyLines=wrapText(ctx,slide.body||"",900);y+=45;bodyLines.slice(0,9).forEach(line=>{ctx.fillText(line,72,y);y+=58;});ctx.fillStyle=accent;ctx.fillRect(72,1195,936,2);ctx.fillStyle=fg;ctx.font="500 24px monospace";ctx.fillText("MAKE MORE. MAKE IT MATTER.",72,1255);ctx.textAlign="right";ctx.fillText("SIDECRAFT.DEVS.LI",1008,1255);ctx.textAlign="left";}
function parseSlides(text){const blocks=[...text.matchAll(/(?:^|\n)\s*(?:SLIDE\s*)?(\d{1,2})[\s:.)-]+([^\n]+)\n([\s\S]*?)(?=(?:\n\s*(?:SLIDE\s*)?\d{1,2}[\s:.)-]+)|$)/gi)];return blocks.map(m=>({title:m[2].trim(),body:m[3].trim()})).filter(s=>s.title&&s.body);}
$("carousel-generate").addEventListener("click",async()=>{const topic=$("carousel-topic").value.trim(),target=$("carousel-result"),btn=$("carousel-generate");if(!topic){status(target,"Enter a carousel topic first.",true);return;}const count=Number($("carousel-count").value);const prompt="Create an educational social media carousel with exactly "+count+" slides for topic: "+topic+". Audience: "+$("carousel-audience").value+". Language: "+$("carousel-language").value+". Output STRICTLY as numbered slides, one per block, using this exact format:\n1. SHORT SLIDE TITLE\n2-4 concise sentences for the slide.\nDo not add an intro or outro outside the slides. Slide 1 is a strong cover hook. Middle slides teach clear, accurate, non-repetitive points. Final slide has a useful summary and natural CTA. Avoid unsupported claims, clickbait and dense paragraphs. Each slide body should fit a 1080x1350 graphic.";const out=await askAI(prompt,target,btn);if(!out)return;carouselSlides=parseSlides(out);if(carouselSlides.length!==count){status(target,"AI returned "+carouselSlides.length+" readable slides instead of "+count+". Try again or edit the topic to be more specific.",true);return;}target.innerHTML="";const list=document.createElement("div");list.className="cgl-slide-list";const design=$("carousel-design").value;carouselSlides.forEach((slide,i)=>{const card=document.createElement("article");card.className="cgl-slide";const canvas=document.createElement("canvas");drawSlide(canvas,slide,i,count,design);const h=document.createElement("h3");h.textContent=String(i+1).padStart(2,"0")+" / "+slide.title;const p=document.createElement("p");p.textContent=slide.body;const a=document.createElement("button");a.className="btn small";a.type="button";a.textContent="Download PNG ↗";a.addEventListener("click",()=>{const link=document.createElement("a");link.download="sidecraft-carousel-"+String(i+1).padStart(2,"0")+".png";link.href=canvas.toDataURL("image/png");link.click();});card.append(canvas,h,p,a);list.append(card);});target.append(list);$("carousel-download-all").disabled=false;});
$("carousel-download-all").addEventListener("click",()=>{document.querySelectorAll(".cgl-slide canvas").forEach((canvas,i)=>{const a=document.createElement("a");a.download="sidecraft-carousel-"+String(i+1).padStart(2,"0")+".png";a.href=canvas.toDataURL("image/png");a.click();});});
});