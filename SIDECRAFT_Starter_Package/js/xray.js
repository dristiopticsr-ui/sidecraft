document.addEventListener("DOMContentLoaded",()=>{
 const $=id=>document.getElementById(id),form=$("xray-form"),input=$("xray-text"),count=$("xray-count"),status=$("xray-status"),run=$("xray-run"),results=$("xray-results");
 if(!form||!input)return;
 let latest=null,shareUrl="";
 const config=window.SIDECRAFT_CONFIG||{};
 const supabaseClient=window.supabase&&config.SUPABASE_URL&&config.SUPABASE_PUBLISHABLE_KEY?window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_PUBLISHABLE_KEY):null;
 const escText=value=>String(value??"");
 const list=(id,items)=>{const el=$(id);el.replaceChildren();(items||[]).forEach(item=>{const li=document.createElement("li");li.textContent=typeof item==="string"?item:JSON.stringify(item);el.append(li);});};
 const block=(title,text)=>{if(!text)return null;const el=document.createElement("div");el.className="xray-extra-block";const h=document.createElement("h4");h.textContent=title;const p=document.createElement("div");p.textContent=text;el.append(h,p);return el;};
 function renderExtra(extra){
  const host=$("xray-extra");host.replaceChildren();
  if(extra.reply)host.append(block("PLAIN-LANGUAGE TAKEAWAY",extra.reply));
  if(extra.whatsapp)host.append(block("READY-TO-SEND MESSAGE",extra.whatsapp));
  if(extra.items?.length){const box=block("PRACTICAL NOTES",extra.items.join("\n"));if(box)host.append(box);}
  if(extra.hooks?.length){const box=block("CONTENT HOOKS",extra.hooks.map((x,i)=>(i+1)+". "+x).join("\n"));if(box)host.append(box);}
  if(extra.code_fix)host.append(block("SUGGESTED CODE FIX",extra.code_fix));
  const questions=(extra.mcq||[]);
  if(questions.length){
   const answers=[];
   questions.forEach((q,i)=>{
    const box=document.createElement("div");box.className="xray-mcq";
    const p=document.createElement("p");p.textContent=(i+1)+". "+escText(q.question||q.prompt||"Question");
    const options=document.createElement("div");options.className="xray-mcq-options";
    (q.options||[]).forEach((option,index)=>{
     const choice=document.createElement("button");choice.type="button";choice.className="xray-mcq-option";choice.textContent=String.fromCharCode(65+index)+". "+escText(option);choice.setAttribute("aria-pressed","false");
     choice.addEventListener("click",()=>{answers[i]=index;options.querySelectorAll("button").forEach((b,n)=>b.setAttribute("aria-pressed",String(n===index)));});
     options.append(choice);
    });
    box.append(p,options);host.append(box);
   });
   const check=document.createElement("button");check.type="button";check.className="xray-mcq-check";check.textContent="Check my score";
   const score=document.createElement("p");score.className="xray-mcq-score";
   check.addEventListener("click",()=>{
    let correct=0,answered=0;
    questions.forEach((q,i)=>{
     if(answers[i]===undefined)return;answered++;
     const options=q.options||[],answer=String(q.correct_answer??q.answer??"").trim();
     const letter=answer.match(/^([A-E])(?:[.)]|$)/i);
     const correctIndex=Number.isInteger(q.correct_index)?q.correct_index:(letter?letter[1].toUpperCase().charCodeAt(0)-65:options.findIndex(o=>String(o).trim().toLowerCase()===answer.toLowerCase()));
     if(correctIndex>=0&&answers[i]===correctIndex)correct++;
    });
    score.textContent="Your score: "+correct+" / "+questions.length+" · Answered: "+answered+" / "+questions.length;
   });
   host.append(check,score);
  }
  if(!host.childElementCount)host.append(block("NEXT USEFUL MOVE","Review the checklist and verify important details with reliable sources."));
 }
 function render(result){
  latest=result;results.hidden=false;$("xray-verdict").textContent=result.verdict||"Analysis complete";$("xray-score").textContent=String(result.score??"—");$("xray-score-label").textContent=result.score_label||"Signal score";$("xray-score-bar").style.width=Math.max(0,Math.min(100,Number(result.score)||0))+"%";
  list("xray-traps",result.hidden_traps);list("xray-checklist",result.checklist);
  const breakdown=$("xray-breakdown");breakdown.replaceChildren();
  (result.breakdown||[]).forEach(item=>{const row=document.createElement("div");row.className="xray-breakdown-item";const label=document.createElement("span");label.textContent=item.label;const track=document.createElement("div");track.className="xray-breakdown-track";const fill=document.createElement("span");fill.style.width=Math.max(0,Math.min(100,Number(item.score)||0))+"%";track.append(fill);const score=document.createElement("b");score.textContent=String(item.score);const note=document.createElement("p");note.className="xray-breakdown-note";note.textContent=item.note;row.append(label,track,score,note);breakdown.append(row);});
  $("xray-extra-title").textContent=result.smart_extra?.title||"A useful next step";renderExtra(result.smart_extra||{});$("xray-disclaimer").textContent=result.disclaimer||"AI-generated analysis, not an external fact-check.";
  results.scrollIntoView({behavior:"smooth",block:"start"});
 }
 count.textContent="0 / 12,000";input.addEventListener("input",()=>count.textContent=input.value.length.toLocaleString()+" / 12,000");
 document.querySelectorAll(".xray-chips button").forEach(b=>b.addEventListener("click",()=>{const examples={"Check this claim":"Check this claim for weak evidence, missing context and misleading assumptions:\n","Review this message":"Review this message for tone, intent, red flags and a thoughtful reply:\n","Explain this code":"Explain this code, identify bugs and security risks, and suggest improvements:\n","Find hidden risks":"Find hidden risks, assumptions and practical next steps in this material:\n"};input.value=examples[b.textContent.trim()]||"";input.focus();input.dispatchEvent(new Event("input"));}));
 form.addEventListener("submit",async e=>{e.preventDefault();const text=input.value.trim();if(text.length<20){status.textContent="Paste at least 20 characters.";return;}run.disabled=true;run.textContent="Analysing…";status.textContent="X-Ray is reading the material…";results.hidden=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),26000);
  try{const response=await fetch("/api/xray",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({text,lens:$("xray-lens").value,language:$("xray-language").value}),signal:controller.signal});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Analysis failed.");render(data.result);status.textContent="Analysis complete. Nothing is saved unless you create a share link.";}
  catch(error){status.textContent=error.name==="AbortError"?"X-Ray timed out. Please retry.":error.message||"Unable to analyse this material.";}
  finally{clearTimeout(timer);run.disabled=false;run.innerHTML='Run X-Ray <span>↗</span>';}
 });
 $("xray-share").addEventListener("click",async()=>{
  if(!latest)return;const button=$("xray-share");button.disabled=true;$("xray-share-status").textContent="Creating a public share link…";
  try{
   if(!supabaseClient)throw new Error("Share storage is not configured.");
   const {data,error}=await supabaseClient.from("xray_shares").insert({result_json:latest}).select("slug").single();
   if(error)throw error;shareUrl=location.origin+"/xray?share="+encodeURIComponent(data.slug);const shareLocation=new URL(location.href);shareLocation.searchParams.set("share",data.slug);history.replaceState({}, "", shareLocation);
   $("xray-share-status").textContent="Share link ready · expires in 30 days: "+shareUrl;try{await navigator.clipboard.writeText(shareUrl);button.textContent="Link copied ✓";}catch(_){button.textContent="Copy link";}
  }catch(error){$("xray-share-status").textContent="Could not create a share link: "+(error.message||"storage unavailable");}
  finally{button.disabled=false;}
 });
 $("xray-card").addEventListener("click",async()=>{if(!latest)return;const blob=await window.SidecraftShareCard?.create(latest);if(!blob){$("xray-share-status").textContent="Share card could not be generated.";return;}const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="sidecraft-xray.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);});
 $("xray-whatsapp").addEventListener("click",async()=>{if(!latest)return;let link=shareUrl;if(!link){$("xray-share").click();await new Promise(resolve=>{const check=()=>{if(shareUrl||$("xray-share-status").textContent.startsWith("Could not"))resolve();else setTimeout(check,120);};check();});link=shareUrl||location.href;}const message="SIDECRAFT X-Ray: "+latest.verdict+" · Signal score "+latest.score+"/100. "+link;window.open("https://wa.me/?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");});
 async function loadShare(slug){
  if(!supabaseClient){status.textContent="Share storage is unavailable.";return;}
  status.textContent="Loading shared X-Ray report…";
  const shareReadClient=window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_PUBLISHABLE_KEY,{global:{headers:{"x-xray-share-slug":slug}}});
  const {data,error}=await shareReadClient.from("xray_shares").select("result_json,created_at,expires_at").eq("slug",slug).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(error||!data){status.textContent="This share link is invalid or has expired.";return;}
  render(data.result_json);form.hidden=true;status.textContent="Shared report · expires "+new Date(data.expires_at).toLocaleDateString();
  shareUrl=location.href;
 }
 const slug=new URLSearchParams(location.search).get("share");if(slug&&/^[a-f0-9]{18}$/.test(slug))loadShare(slug);
});
