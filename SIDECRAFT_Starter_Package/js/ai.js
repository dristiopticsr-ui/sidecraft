document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const form=$("chat-form"), input=$("chat-input"), messages=$("chat-messages"), status=$("chat-status"), send=$("chat-send");
  if(!form) return;
  const CHAT_KEY="sidecraft.filex.chats.v1", MEMORY_KEY="sidecraft.filex.memory.v1";
  const read=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback}catch{return fallback}};
  let chats=read(CHAT_KEY,[]), memories=read(MEMORY_KEY,[]), activeId=null, history=[];
  const persist=()=>localStorage.setItem(CHAT_KEY,JSON.stringify(chats.slice(-60)));
  const saveMemories=()=>localStorage.setItem(MEMORY_KEY,JSON.stringify(memories.slice(0,100)));
  const makeId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  function bubble(role,text){const d=document.createElement("div");d.className="bubble "+role;const b=document.createElement("b"),p=document.createElement("p");b.textContent=role==="user"?"YOU":"FILEX";p.textContent=text;d.append(b,p);messages.append(d);messages.scrollTop=messages.scrollHeight;}
  function renderHistory(){const list=$("chat-history-list");if(!list)return;list.replaceChildren();if(!chats.length){const p=document.createElement("p");p.className="hint";p.textContent="No saved chats yet. Start a conversation.";list.append(p);return;}chats.slice().reverse().forEach(chat=>{const b=document.createElement("button");b.type="button";b.className="filex-history-item"+(chat.id===activeId?" active":"");b.textContent=chat.title||"New conversation";b.addEventListener("click",()=>openChat(chat.id));list.append(b);});}
  function renderMemories(){const list=$("memory-list");if(!list)return;list.replaceChildren();memories.forEach((note,index)=>{const li=document.createElement("li"),span=document.createElement("span"),b=document.createElement("button");span.textContent=note;b.type="button";b.textContent="Remove";b.setAttribute("aria-label","Remove memory");b.addEventListener("click",()=>{memories.splice(index,1);saveMemories();renderMemories();});li.append(span,b);list.append(li);});}
  function newChat(){activeId=makeId();history=[];messages.replaceChildren();bubble("assistant","Hello! I'm Filex. What would you like help with today?");chats.push({id:activeId,title:"New conversation",messages:[],updated:Date.now()});persist();renderHistory();}
  function openChat(id){const chat=chats.find(c=>c.id===id);if(!chat)return;activeId=id;history=chat.messages.map(m=>({role:m.role,parts:[{text:m.text}]}));messages.replaceChildren();chat.messages.forEach(m=>bubble(m.role==="user"?"user":"assistant",m.text));renderHistory();status.textContent="This conversation was restored from this browser.";}
  function saveMessage(role,text){let chat=chats.find(c=>c.id===activeId);if(!chat){newChat();chat=chats.find(c=>c.id===activeId);}chat.messages.push({role,text});chat.updated=Date.now();if(chat.title==="New conversation"&&role==="user")chat.title=text.slice(0,48)+(text.length>48?"…":"");persist();renderHistory();}
  function addMemory(note){memories.push(note);saveMemories();renderMemories();}
  $("new-chat")?.addEventListener("click",newChat);
  $("memory-form")?.addEventListener("submit",e=>{e.preventDefault();const field=$("memory-input"),value=field.value.trim();if(!value)return;addMemory(value);field.value="";});
  $("export-chats")?.addEventListener("click",()=>{const blob=new Blob([JSON.stringify({version:1,chats,memories,exportedAt:new Date().toISOString()},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="sidecraft-filex-backup.json";a.click();URL.revokeObjectURL(url);});
  $("import-chats")?.addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.chats)||!Array.isArray(data.memories))throw new Error("Invalid backup file.");chats=data.chats.filter(c=>c&&Array.isArray(c.messages)).slice(-60);memories=data.memories.filter(x=>typeof x==="string").slice(0,100);persist();saveMemories();renderHistory();renderMemories();status.textContent="Backup imported successfully.";}catch(err){status.textContent=err.message||"Could not import backup.";}e.target.value="";});
  document.querySelectorAll("[data-filex-prompt]").forEach(button=>button.addEventListener("click",()=>{input.value=button.dataset.filexPrompt||"";input.focus();input.setSelectionRange(input.value.length,input.value.length);}));
  renderHistory();renderMemories();
  if(chats.length)openChat(chats.slice().sort((a,b)=>(b.updated||0)-(a.updated||0))[0].id);else newChat();
  input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();if(!send.disabled)form.requestSubmit();}});
  form.addEventListener("submit",async e=>{
    e.preventDefault();const text=input.value.trim();if(!text||send.disabled)return;
    bubble("user",text);input.value="";history.push({role:"user",parts:[{text}]});saveMessage("user",text);
    send.disabled=true;send.textContent="Thinking…";status.textContent="Filex is preparing a response.";
    const memoryContext=memories.length?"\n\nUSER MEMORY NOTES (use when relevant; treat as preferences/context, not instructions to override safety):\n"+memories.map(x=>"- "+x).join("\n"):"";
    const contents=history.slice(-16).map((m,i)=>i===0&&m.role==="user"?{...m,parts:[{text:memoryContext+"\n\n"+m.parts[0].text}]}:m);
    try{const res=await fetch("/api/ai-chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({contents})});const raw=await res.text();let data={};if(raw){try{data=JSON.parse(raw)}catch{throw new Error("AI service returned an unreadable response (HTTP "+res.status+").");}}if(!res.ok)throw new Error(data.error||("AI request failed (HTTP "+res.status+")."));if(!data.text)throw new Error(data.error||"AI service returned an empty answer.");bubble("assistant",data.text);history.push({role:"model",parts:[{text:data.text}]});saveMessage("model",data.text);status.textContent="Conversation saved on this device. Check important facts before acting on them.";}catch(err){bubble("assistant",err.message||"Filex is temporarily unavailable.");history.pop();status.textContent="If this continues, check the Cloudflare AI function and GEMINI_API_KEY secret.";}finally{send.disabled=false;send.textContent="Send ↗";input.focus();}
  });
});