(function(){
"use strict";
var STORAGE_KEY="sidecraft.paperai.archive.v2";
var DRAFT_KEY="sidecraft.paperai.draft.v1";
var MAX_THREADS=30,MAX_MESSAGES=48,MAX_STORAGE_CHARS=3500000;
var $=function(id){return document.getElementById(id);};
var input=$("promptInput"),form=$("promptForm"),send=$("sendBtn"),threadEl=$("chatThread");
var archive=[],currentId=null,busy=false,recognition=null,soundOn=false,audio=null,keyNoiseBuffer=null,lastKeyAt=0,toastTimer=null,speechUtterance=null,speakingId=null,speakingButton=null;
function uid(){return "p"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function escapeHTML(value){return String(value||"").replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];});}
function toast(message){var el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove("show");},2100);}
function setStatus(value){$("statusText").textContent=value;}
function localDate(value){return new Date(value||Date.now()).toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"});}
function shortDate(value){return new Date(value||Date.now()).toLocaleDateString(undefined,{day:"numeric",month:"short"});}
function activeThread(){return archive.find(function(item){return item.id===currentId;})||null;}
function loadArchive(){
  try{
    var raw=localStorage.getItem(STORAGE_KEY),parsed=raw?JSON.parse(raw):[];
    archive=Array.isArray(parsed)?parsed.filter(function(t){return t&&typeof t.id==="string"&&Array.isArray(t.messages);}):[];
    archive.sort(function(a,b){return (b.updatedAt||0)-(a.updatedAt||0);});
  }catch(error){archive=[];toast("Saved papers could not be read on this browser.");}
}
function persist(){
  try{
    archive.sort(function(a,b){return (b.updatedAt||0)-(a.updatedAt||0);});
    archive=archive.slice(0,MAX_THREADS);
    archive.forEach(function(item){item.messages=(item.messages||[]).slice(-MAX_MESSAGES);});
    var snapshot=JSON.stringify(archive);
    while(snapshot.length>MAX_STORAGE_CHARS&&archive.length>1){archive.pop();snapshot=JSON.stringify(archive);}
    if(snapshot.length>MAX_STORAGE_CHARS){
      var active=activeThread();
      if(active)active.messages=active.messages.slice(-12);
      snapshot=JSON.stringify(archive);
    }
    localStorage.setItem(STORAGE_KEY,snapshot);
    $("saveText").textContent="SAVED ON THIS DEVICE";
    $("saveText").style.color="#708064";
    setStatus("SAVED");
    renderArchive();
    return true;
  }catch(error){
    $("saveText").textContent="SAVE SPACE UNAVAILABLE";
    $("saveText").style.color="#a34e37";
    setStatus("LOCAL SAVE FULL");
    toast("Browser storage is full. Export this paper to keep a copy.");
    return false;
  }
}
function ensureThread(firstPrompt){
  var item=activeThread();
  if(item)return item;
  item={id:uid(),title:String(firstPrompt||"Untitled paper").replace(/\s+/g," ").trim().slice(0,58)||"Untitled paper",createdAt:Date.now(),updatedAt:Date.now(),messages:[]};
  archive.unshift(item);currentId=item.id;return item;
}
function addMessage(role,content){
  var item=ensureThread(role==="user"?content:"Untitled paper");
  var message={id:uid(),role:role,content:String(content||""),createdAt:Date.now()};
  item.messages.push(message);item.updatedAt=Date.now();
  if(role==="user"&&item.messages.filter(function(m){return m.role==="user";}).length===1){
    item.title=String(content).replace(/\s+/g," ").trim().slice(0,58)||"Untitled paper";
  }
  persist();return message;
}
function renderInline(text){
  var safe=escapeHTML(text);
  safe=safe.replace(/\x60([^\x60]+)\x60/g,"<code>$1</code>");
  safe=safe.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");
  safe=safe.replace(/~~([^~]+)~~/g,"<del>$1</del>");
  safe=safe.replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>");
  return safe;
}
function isTableSeparator(line){return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);}
function renderMarkdown(markdown){
  var lines=String(markdown||"").replace(/\r/g,"").split("\n"),html=[],i=0;
  while(i<lines.length){
    var line=lines[i];
    if(!line.trim()){i++;continue;}
    if(/^\x60\x60\x60/.test(line)){
      var code=[];i++;
      while(i<lines.length&&!/^\x60\x60\x60/.test(lines[i])){code.push(lines[i]);i++;}
      if(i<lines.length)i++;
      html.push("<pre><code>"+escapeHTML(code.join("\n"))+"</code></pre>");continue;
    }
    if(/^#{1,3}\s/.test(line)){
      var level=line.match(/^#+/)[0].length,heading=line.replace(/^#{1,3}\s+/,"");
      html.push("<h"+level+">"+renderInline(heading)+"</h"+level+">");i++;continue;
    }
    if(i+1<lines.length&&line.indexOf("|")!==-1&&isTableSeparator(lines[i+1])){
      var rows=[line];i+=2;
      while(i<lines.length&&lines[i].trim()&&lines[i].indexOf("|")!==-1){rows.push(lines[i]);i++;}
      var cells=function(row){return row.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(function(cell){return renderInline(cell.trim());});};
      var head=cells(rows[0]),body=rows.slice(1),table="<div class=\"table-scroll\"><table><thead><tr>"+head.map(function(c){return "<th>"+c+"</th>";}).join("")+"</tr></thead><tbody>";
      body.forEach(function(row){table+="<tr>"+cells(row).map(function(c){return "<td>"+c+"</td>";}).join("")+"</tr>";});
      table+="</tbody></table></div>";html.push(table);continue;
    }
    if(/^\s*[-*]\s+/.test(line)||/^\s*\d+\.\s+/.test(line)){
      var ordered=/^\s*\d+\.\s+/.test(line),items=[];
      while(i<lines.length&&(/^\s*[-*]\s+/.test(lines[i])||/^\s*\d+\.\s+/.test(lines[i]))){
        items.push("<li>"+renderInline(lines[i].replace(/^\s*(?:[-*]|\d+\.)\s+/,""))+"</li>");i++;
      }
      html.push((ordered?"<ol>":"<ul>")+items.join("")+(ordered?"</ol>":"</ul>"));continue;
    }
    if(/^\s*>\s?/.test(line)){
      var quote=[];while(i<lines.length&&/^\s*>\s?/.test(lines[i])){quote.push(renderInline(lines[i].replace(/^\s*>\s?/,"")));i++;}
      html.push("<blockquote>"+quote.join("<br>")+"</blockquote>");continue;
    }
    var paragraph=[line];i++;
    while(i<lines.length&&lines[i].trim()&&!/^\x60\x60\x60/.test(lines[i])&&!/^#{1,3}\s/.test(lines[i])&&!/^\s*[-*]\s+/.test(lines[i])&&!/^\s*\d+\.\s+/.test(lines[i])&&!(i+1<lines.length&&lines[i].indexOf("|")!==-1&&isTableSeparator(lines[i+1]))){paragraph.push(lines[i]);i++;}
    html.push("<p>"+paragraph.map(renderInline).join("<br>")+"</p>");
  }
  return html.join("");
}
function renderMessages(){
  var item=activeThread();
  if(!item||!item.messages.length){
    threadEl.innerHTML='<div class="welcome-card" id="welcomeCard"><div class="welcome-label">A NEW PAGE, A CLEAR MIND</div><div class="welcome-title">Put your thoughts<br>on <em>paper.</em></div><p class="welcome-copy">Ask a question, shape an idea, draft something, or work through a problem. Paper AI keeps the conversation together, then quietly saves it to your archive.</p><div class="starter-grid"><button class="starter-card" type="button" data-prompt="Turn my rough idea into a clear, practical plan with milestones."><span class="starter-title">Shape an idea</span><span class="starter-desc">Turn a rough thought into a useful plan.</span></button><button class="starter-card" type="button" data-prompt="Create a neat comparison table with pros, cons and a recommendation."><span class="starter-title">Make a table</span><span class="starter-desc">Organise options and compare them.</span></button><button class="starter-card" type="button" data-prompt="Explain this topic in simple language with an example and clear steps."><span class="starter-title">Learn something</span><span class="starter-desc">Simple explanations, one step at a time.</span></button><button class="starter-card" type="button" data-prompt="Draft a polished first version of this: "><span class="starter-title">Write a draft</span><span class="starter-desc">Start a letter, post, note or document.</span></button></div></div>';
    threadEl.querySelectorAll("[data-prompt]").forEach(function(btn){btn.addEventListener("click",function(){input.value=btn.getAttribute("data-prompt");resizeInput();input.focus();});});
    $("sheetTitle").textContent="A fresh page";$("sheetDate").textContent=localDate(Date.now())+"  ·  YOUR PRIVATE WRITING DESK";
    return;
  }
  $("sheetTitle").textContent=item.title;
  $("sheetDate").textContent="STARTED "+localDate(item.createdAt)+"  ·  UPDATED "+localDate(item.updatedAt);
  threadEl.innerHTML=item.messages.map(function(message){
    var user=message.role==="user";
    var body=user?'<div class="message-body">'+escapeHTML(message.content).replace(/\n/g,"<br>")+'</div>':'<div class="message-body">'+renderMarkdown(message.content)+'</div><div class="message-actions"><button class="message-action" type="button" data-copy="'+message.id+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>Copy</button><button class="message-action" type="button" data-download="'+message.id+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v4h16v-4"/></svg>Download</button><button class="message-action" type="button" data-speak="'+message.id+'" aria-label="Read answer aloud"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M17 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/></svg>Listen</button></div>';
    return '<article class="message '+(user?"user":"assistant")+'" data-message="'+message.id+'"><div class="message-head"><span class="role-label">'+(user?"You":"Paper AI")+'</span><time class="message-time">'+new Date(message.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})+'</time></div>'+body+'</article>';
  }).join("");
  threadEl.querySelectorAll("[data-copy]").forEach(function(btn){btn.addEventListener("click",function(){var msg=findMessage(btn.getAttribute("data-copy"));if(msg)copyText(msg.content);});});
  threadEl.querySelectorAll("[data-download]").forEach(function(btn){btn.addEventListener("click",function(){var msg=findMessage(btn.getAttribute("data-download"));if(msg)downloadTextFile("paper-ai-answer.md",msg.content);});});
  threadEl.querySelectorAll("[data-speak]").forEach(function(btn){btn.addEventListener("click",function(){speakMessage(btn.getAttribute("data-speak"),btn);});});
}
function findMessage(id){var item=activeThread();return item?item.messages.find(function(m){return m.id===id;}):null;}
function renderArchive(){
  var list=$("historyList"),query=$("historySearch").value.trim().toLowerCase();
  var sorted=archive.slice().sort(function(a,b){return (b.updatedAt||0)-(a.updatedAt||0);});
  var filtered=sorted.filter(function(item){return !query||String(item.title||"").toLowerCase().indexOf(query)!==-1||item.messages.some(function(m){return String(m.content||"").toLowerCase().indexOf(query)!==-1;});});
  $("historyCount").textContent=String(archive.length);
  if(!filtered.length){list.innerHTML='<div class="history-empty">'+(query?"No papers match this search.":"Your saved conversations will appear here.")+'</div>';return;}
  list.innerHTML=filtered.map(function(item){return '<div class="history-item '+(item.id===currentId?"active":"")+'" data-thread="'+escapeHTML(item.id)+'"><span class="history-title">'+escapeHTML(item.title||"Untitled paper")+'</span><span class="history-meta">'+shortDate(item.updatedAt)+'  ·  '+item.messages.length+' messages</span><button class="history-delete" type="button" data-delete="'+escapeHTML(item.id)+'" aria-label="Delete saved paper"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg></button></div>';}).join("");
  list.querySelectorAll("[data-thread]").forEach(function(el){el.addEventListener("click",function(e){if(e.target.closest("[data-delete]"))return;openThread(el.getAttribute("data-thread"));});});
  list.querySelectorAll("[data-delete]").forEach(function(btn){btn.addEventListener("click",function(e){e.stopPropagation();deleteThread(btn.getAttribute("data-delete"));});});
}
function openThread(id){if(busy)return;stopSpeaking();currentId=id;renderMessages();renderArchive();closeArchive();input.focus();setStatus("SAVED");}
function deleteThread(id){var item=archive.find(function(t){return t.id===id;});if(!item)return;if(!window.confirm("Delete this saved paper from this browser?"))return;archive=archive.filter(function(t){return t.id!==id;});if(currentId===id)currentId=null;persist();renderMessages();toast("Paper deleted");}
function newChat(){if(busy)return;stopSpeaking();currentId=null;input.value="";try{localStorage.removeItem(DRAFT_KEY);}catch(error){}resizeInput();renderMessages();renderArchive();closeArchive();setStatus("READY");input.focus();}
function resizeInput(){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,180)+"px";}
function getAudioContext(){
  var AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)throw new Error("Your browser does not support Web Audio. Open Paper AI in Chrome.");
  audio=audio||new AudioContextClass();
  return audio;
}
function playKeySound(){
  if(!soundOn)return;
  try{
    var ctx=getAudioContext();
    var play=function(){
      if(!soundOn||ctx.state!=="running")return;
      var now=ctx.currentTime;
      var click=ctx.createOscillator(),clickGain=ctx.createGain();
      click.type="square";
      click.frequency.setValueAtTime(1250+Math.random()*300,now);
      click.frequency.exponentialRampToValueAtTime(520,now+.028);
      clickGain.gain.setValueAtTime(.0001,now);
      clickGain.gain.linearRampToValueAtTime(.105,now+.002);
      clickGain.gain.exponentialRampToValueAtTime(.0001,now+.034);
      click.connect(clickGain);clickGain.connect(ctx.destination);
      click.start(now);click.stop(now+.036);
      var thud=ctx.createOscillator(),thudGain=ctx.createGain();
      thud.type="triangle";thud.frequency.setValueAtTime(185+Math.random()*35,now);
      thudGain.gain.setValueAtTime(.0001,now);
      thudGain.gain.linearRampToValueAtTime(.035,now+.002);
      thudGain.gain.exponentialRampToValueAtTime(.0001,now+.045);
      thud.connect(thudGain);thudGain.connect(ctx.destination);
      thud.start(now);thud.stop(now+.047);
    };
    if(ctx.state==="running")play();
    else ctx.resume().then(play).catch(function(){toast("Tap Key sound again and allow audio in your browser.");});
  }catch(error){toast("Key sound is unavailable in this browser.");}
}
function resetSpeakButton(button){
  if(!button)return;
  button.classList.remove("speaking");
  button.setAttribute("aria-label","Read answer aloud");
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M17 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/></svg>Listen';
}
function stopSpeaking(){
  if(window.speechSynthesis)window.speechSynthesis.cancel();
  resetSpeakButton(speakingButton);speechUtterance=null;speakingId=null;speakingButton=null;
}
function speakMessage(id,button){
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){toast("Voice playback is not supported in this browser.");return;}
  if(speakingId===id&&window.speechSynthesis.speaking){stopSpeaking();return;}
  stopSpeaking();
  var message=findMessage(id);if(!message)return;
  var spoken=String(message.content||"").replace(/[\x60]{3}[\s\S]*?[\x60]{3}/g," Code block omitted. ").replace(/[\x60]([^\x60]+)[\x60]/g,"$1").replace(/[#*_>|~]/g," ").replace(/\s+/g," ").trim();
  if(!spoken){toast("There is no text to read.");return;}
  speechUtterance=new SpeechSynthesisUtterance(spoken);
  speechUtterance.lang=navigator.language||"en-IN";speechUtterance.rate=.96;speechUtterance.pitch=1;
  var voices=window.speechSynthesis.getVoices(),preferred=voices.find(function(v){return v.lang&&v.lang.toLowerCase()===speechUtterance.lang.toLowerCase();})||voices.find(function(v){return v.lang&&v.lang.toLowerCase().indexOf(speechUtterance.lang.split("-")[0].toLowerCase())===0;});
  if(preferred)speechUtterance.voice=preferred;
  speakingId=id;speakingButton=button;button.classList.add("speaking");button.setAttribute("aria-label","Stop reading answer");button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>Stop';
  var finish=function(){if(speakingId===id){resetSpeakButton(speakingButton);speechUtterance=null;speakingId=null;speakingButton=null;}};
  speechUtterance.onend=finish;speechUtterance.onerror=finish;
  try{window.speechSynthesis.speak(speechUtterance);}catch(error){finish();toast("Could not start voice playback.");}
}
function setVoiceRecording(active,message){
  var mic=$("micBtn"),indicator=$("voiceIndicator");
  mic.classList.toggle("recording",active);mic.setAttribute("aria-pressed",active?"true":"false");
  mic.title=active?"Stop voice input":"Start voice input";mic.setAttribute("aria-label",mic.title);
  indicator.classList.toggle("visible",active);
  if(message)$("voiceIndicatorText").textContent=message;
}

function setBusy(value,failed){busy=value;send.disabled=value;input.disabled=value;setStatus(value?"THINKING":(failed?"RETRY NEEDED":(activeThread()?"SAVED":"READY")));if(value){var wait=document.createElement("div");wait.className="thinking-card";wait.id="thinkingCard";wait.innerHTML='<span class="thinking-dots"><i></i><i></i><i></i></span>Putting your thoughts into words…';threadEl.appendChild(wait);wait.scrollIntoView({block:"nearest",behavior:"smooth"});}else{var waitEl=$("thinkingCard");if(waitEl)waitEl.remove();input.disabled=false;send.disabled=false;}}
async function ask(raw){
  var prompt=String(raw||"").trim();if(!prompt||busy)return;
  stopSpeaking();
  var requestFailed=false;
  try{localStorage.removeItem(DRAFT_KEY);}catch(error){}
  addMessage("user",prompt);renderMessages();setBusy(true);
  var item=activeThread();
  var messages=item.messages.slice(-12).map(function(m){return {role:m.role==="assistant"?"assistant":"user",content:m.content};});
  try{
    var response=await fetch("/api/paper-ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:messages})});
    var data=await response.json().catch(function(){return {};});
    if(!response.ok)throw new Error(data.error||"Paper AI could not complete the request.");
    var answer=String(data.text||"").trim();if(!answer)throw new Error("Paper AI returned an empty answer.");
    addMessage("assistant",answer);renderMessages();setStatus("SAVED");
    if(threadEl.lastElementChild)threadEl.lastElementChild.scrollIntoView({block:"end",behavior:"smooth"});

  }catch(error){
    requestFailed=true;
    var note=document.createElement("div");note.className="error-note";note.textContent=error&&error.message?error.message:"Something went wrong.";
    var retry=document.createElement("button");retry.type="button";retry.textContent="Retry";retry.addEventListener("click",function(){note.remove();var active=activeThread();if(active&&active.messages.length){var last=active.messages[active.messages.length-1];if(last.role==="user"&&last.content===prompt){active.messages.pop();active.updatedAt=Date.now();persist();}}ask(prompt);});
    note.appendChild(retry);threadEl.appendChild(note);note.scrollIntoView({block:"nearest",behavior:"smooth"});setStatus("RETRY NEEDED");
  }finally{setBusy(false,requestFailed);input.focus();}
}
function plainChat(item){if(!item)return "";return item.messages.map(function(m){return (m.role==="user"?"YOU":"PAPER AI")+"\n"+m.content;}).join("\n\n----------------------------------------\n\n");}
function markdownChat(item){if(!item)return "";return "# "+(item.title||"Paper AI conversation")+"\n\n"+item.messages.map(function(m){return (m.role==="user"?"## You":"## Paper AI")+"\n\n"+m.content;}).join("\n\n---\n\n");}
function downloadTextFile(name,content,type){
  var blob=new Blob([content],{type:type||"text/markdown;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;a.style.display="none";document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url);},1200);toast("Download started");
}
function standaloneHTML(item){
  var title=escapeHTML(item.title||"Paper AI");
  var body=item.messages.map(function(m){return '<section class="message"><div class="label">'+(m.role==="user"?"YOU":"PAPER AI")+'</div><div class="body">'+(m.role==="user"?escapeHTML(m.content).replace(/\n/g,"<br>"):renderMarkdown(m.content))+'</div></section>';}).join("");
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>body{margin:0;background:#f4eee1;color:#30291f;font:16px/1.7 Georgia,serif}.page{max-width:820px;margin:40px auto;padding:45px;background:#faf6ec;border:1px solid #ded4c1;box-shadow:0 14px 40px #0001}.kicker,.label{font:11px monospace;letter-spacing:.15em;color:#94795e}.title{font:28px Georgia;margin:12px 0 28px}.message{padding:0 0 22px;margin:0 0 22px;border-bottom:1px solid #e5dccd}.body h1,.body h2,.body h3{line-height:1.25}.body pre,.body code{font:13px/1.6 monospace;background:#eee7d9;padding:3px}.body pre{padding:14px;overflow:auto}.body table{width:100%;border-collapse:collapse;font:13px monospace}.body td,.body th{border:1px solid #cfc2ad;padding:8px;text-align:left}.body blockquote{border-left:3px solid #bd713e;padding-left:14px}@media print{body{background:white}.page{margin:0 auto;border:0;box-shadow:none;padding:12mm}}</style></head><body><main class="page"><div class="kicker">SIDECRAFT / PAPER AI</div><h1 class="title">'+title+'</h1>'+body+'</main></body></html>';
}
function printChat(item){
  if(!item||!item.messages.length){toast("There is no conversation to export yet.");return;}
  var w=window.open("","_blank");if(!w){toast("Allow pop-ups to print this paper.");return;}
  w.document.open();
  w.document.write(standaloneHTML(item).replace("</body>","<script>window.addEventListener('load',function(){setTimeout(function(){window.print();},250);});<\/script></body>"));
  w.document.close();
}
function exportAction(type){
  var item=activeThread();if(!item||!item.messages.length){toast("There is no conversation to export yet.");return;}
  if(type==="answer-md"){
    var answer=item.messages.slice().reverse().find(function(m){return m.role==="assistant";});
    if(!answer){toast("No answer to download yet.");return;}
    downloadTextFile("paper-ai-answer.md",answer.content);return;
  }
  if(type==="chat-md"){downloadTextFile("paper-ai-chat.md",markdownChat(item));return;}
  if(type==="chat-txt"){downloadTextFile("paper-ai-chat.txt",plainChat(item),"text/plain;charset=utf-8");return;}
  if(type==="chat-html"){downloadTextFile("paper-ai-chat.html",standaloneHTML(item),"text/html;charset=utf-8");return;}
  if(type==="pdf"){printChat(item);return;}
}
function copyText(value){
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(value).then(function(){toast("Copied to clipboard");}).catch(function(){toast("Clipboard access is unavailable");});}
  else{toast("Clipboard access is unavailable");}
}
function closeArchive(){$("archivePanel").classList.remove("open");$("scrim").classList.remove("open");}
function toggleArchive(){var open=!$("archivePanel").classList.contains("open");$("archivePanel").classList.toggle("open",open);$("scrim").classList.toggle("open",open);}
form.addEventListener("submit",function(event){event.preventDefault();var value=input.value.trim();if(!value||busy)return;stopSpeaking();input.value="";resizeInput();ask(value);});
input.addEventListener("input",function(){
  var now=Date.now();if(soundOn&&now-lastKeyAt>35){lastKeyAt=now;playKeySound();}
  resizeInput();try{localStorage.setItem(DRAFT_KEY,input.value);}catch(error){}
});
input.addEventListener("keydown",function(event){if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();form.requestSubmit();}});
$("newChatBtn").addEventListener("click",newChat);
$("historyBtn").addEventListener("click",toggleArchive);
$("scrim").addEventListener("click",closeArchive);
$("historySearch").addEventListener("input",renderArchive);
$("exportBtn").addEventListener("click",function(){$("exportMenu").classList.toggle("open");});
document.querySelectorAll("[data-export]").forEach(function(button){button.addEventListener("click",function(){exportAction(button.getAttribute("data-export"));$("exportMenu").classList.remove("open");});});
document.addEventListener("click",function(event){if(!event.target.closest(".export-wrap")&&event.target.id!=="exportBtn")$("exportMenu").classList.remove("open");});
$("lampBtn").addEventListener("click",function(){
  var enabled=!document.body.classList.contains("lamp-on");
  document.body.classList.toggle("lamp-on",enabled);$("lampBtn").classList.toggle("active",enabled);
  $("lampBtn").setAttribute("aria-pressed",enabled?"true":"false");
  toast(enabled?"Warm desk lamp on":"Desk lamp off");
});
$("stampBtn").addEventListener("click",function(){$("stampBtn").classList.toggle("active");document.querySelector(".stamp").style.opacity=$("stampBtn").classList.contains("active")?".95":".55";});
$("soundBtn").addEventListener("click",function(){
  if(!soundOn){
    try{
      var ctx=getAudioContext();
      soundOn=true;
      var unlock=ctx.resume();
      try{localStorage.setItem("sidecraft.paperai.key-sound","1");}catch(storageError){}
      $("soundBtn").classList.add("active");$("soundBtn").setAttribute("aria-pressed","true");
      Promise.resolve(unlock).then(function(){
        if(ctx.state==="running"){playKeySound();toast("Typewriter sound is on — type to hear it.");}
        else{soundOn=false;$("soundBtn").classList.remove("active");$("soundBtn").setAttribute("aria-pressed","false");toast("Audio is blocked. Check your phone media volume and browser permissions.");}
      }).catch(function(){soundOn=false;$("soundBtn").classList.remove("active");$("soundBtn").setAttribute("aria-pressed","false");toast("Audio could not start. Tap to enable it again.");});
    }catch(error){soundOn=false;toast(error.message||"Audio is unavailable in this browser.");}
  }else{
    soundOn=false;
    try{localStorage.setItem("sidecraft.paperai.key-sound","0");}catch(storageError){}
    $("soundBtn").classList.remove("active");$("soundBtn").setAttribute("aria-pressed","false");toast("Key sound off");
  }
});
input.addEventListener("keydown",function(event){
  if(event.key!=="Shift"&&event.key!=="Control"&&event.key!=="Alt"&&event.key!=="Meta"&&event.key!=="Tab"&&event.key.indexOf("Arrow")!==0){
    var now=Date.now();if(now-lastKeyAt>35){lastKeyAt=now;playKeySound();}
  }
});
$("micBtn").addEventListener("click",function(){
  var Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(recognition){setVoiceRecording(true,"Stopping microphone…");recognition.stop();return;}
  if(!Speech){toast("Voice input is not supported in this browser. Try Chrome on Android or desktop.");return;}
  try{
    var baseText=input.value.trim(),finalText="";
    recognition=new Speech();recognition.lang=navigator.language||"en-IN";recognition.interimResults=true;recognition.continuous=false;recognition.maxAlternatives=1;
    recognition.onstart=function(){setVoiceRecording(true,"Listening · speak now");setStatus("LISTENING");};
    recognition.onresult=function(event){
      var interim="";
      for(var i=event.resultIndex;i<event.results.length;i++){
        var transcript=event.results[i][0].transcript||"";
        if(event.results[i].isFinal)finalText+=(finalText?" ":"")+transcript;else interim=transcript;
      }
      input.value=[baseText,finalText,interim].filter(Boolean).join(" ");
      resizeInput();
      try{localStorage.setItem(DRAFT_KEY,input.value);}catch(error){}
      $("voiceIndicatorText").textContent=interim?"Hearing · "+interim:"Voice captured";
    };
    setVoiceRecording(true,"Starting microphone…");setStatus("MIC REQUESTED");
    recognition.onerror=function(event){
      var messages={"not-allowed":"Microphone permission is blocked. Allow microphone access in browser settings.","service-not-allowed":"This browser cannot access the speech service.","no-speech":"No speech detected. Tap the mic and try again.","audio-capture":"No microphone was found on this device.","network":"Speech recognition needs an active internet connection."};
      toast(messages[event.error]||"Microphone error. Please try again.");
      setVoiceRecording(false);setStatus("READY");
    };
    recognition.onend=function(){recognition=null;setVoiceRecording(false);setStatus("READY");input.focus();};
    recognition.start();
  }catch(error){recognition=null;setVoiceRecording(false);setStatus("READY");toast("Could not start the microphone. Check browser permission.");}
});
$("apiStatusBtn")&&$("apiStatusBtn").addEventListener("click",async function(){
  $("apiModal").classList.add("open");
  $("apiInfo").textContent="Checking the writing engine…";
  try{
    var response=await fetch("/api/paper-ai",{headers:{"Accept":"application/json"},cache:"no-store"});
    var data=await response.json().catch(function(){return {};});
    if(!response.ok)throw new Error(data.error||"The writing engine is unavailable right now.");
    $("apiInfo").textContent=data.configured
      ? "Connected · "+(data.model||"Paper AI model")+" · Conversation memory is active. Your saved chats remain in this browser."
      : "The API is reachable, but its server key is not configured.";
  }catch(error){$("apiInfo").textContent=error.message||"Could not check the writing engine.";}
});
$("closeApiBtn")&&$("closeApiBtn").addEventListener("click",function(){$("apiModal").classList.remove("open");});
$("apiModal")&&$("apiModal").addEventListener("click",function(event){if(event.target===$("apiModal"))$("apiModal").classList.remove("open");});
document.addEventListener("keydown",function(event){if(event.key==="Escape"){closeArchive();if($("apiModal"))$("apiModal").classList.remove("open");$("exportMenu").classList.remove("open");}});
window.addEventListener("storage",function(event){if(event.key===STORAGE_KEY){loadArchive();renderArchive();if(currentId&&!activeThread())currentId=null;renderMessages();}});
loadArchive();
try{soundOn=localStorage.getItem("sidecraft.paperai.key-sound")==="1";}catch(error){}
$("soundBtn").classList.toggle("active",soundOn);$("soundBtn").setAttribute("aria-pressed",soundOn?"true":"false");
if(archive.length)currentId=archive[0].id;
renderArchive();renderMessages();
try{input.value=localStorage.getItem(DRAFT_KEY)||"";resizeInput();}catch(error){}
$("stampDate").textContent=new Date().toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"}).toUpperCase();
$("sheetDate").textContent=localDate(Date.now())+"  ·  YOUR PRIVATE WRITING DESK";
})();
