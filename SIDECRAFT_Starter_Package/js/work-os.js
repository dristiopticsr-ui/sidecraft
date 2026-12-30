(() => {
"use strict";
const $=id=>document.getElementById(id), KEY="sidecraft.workos.v1", TIMER_KEY="sidecraft.workos.timer.v1";
const STATES=["Backlog","In Progress","Review","Done"], PRIORITIES=["High","Normal","Low"];
const nowISO=()=>{const d=new Date(),local=new Date(d.getTime()-d.getTimezoneOffset()*60000);return local.toISOString().slice(0,10);};
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||""))&&!Number.isNaN(new Date(v+"T00:00:00").getTime());
const addDays=(v,n)=>{const d=new Date((validDate(v)?v:nowISO())+"T12:00:00");d.setDate(d.getDate()+Math.max(0,Math.min(365,Number(n)||0)));return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
const dateText=v=>validDate(v)?new Date(v+"T00:00:00").toLocaleDateString(undefined,{day:"numeric",month:"short"}):"No date";
const dayDiff=v=>validDate(v)?Math.round((new Date(v+"T00:00:00")-new Date(nowISO()+"T00:00:00"))/86400000):null;
const uid=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID():"wo-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const checklistOf=v=>(Array.isArray(v)?v:[]).slice(0,80).map(x=>typeof x==="string"?{id:uid(),text:x.slice(0,180),done:false}:{id:String(x?.id||uid()),text:String(x?.text||"").slice(0,180),done:!!x?.done}).filter(x=>x.text.trim());
const template={
 website:[["Confirm the goal and audience","Define the outcome and who the site is for.","High","Discovery"],["Map pages and user journey","List the pages, navigation and primary actions.","High","Structure"],["Set the visual direction","Choose layout, type, colour and interactions.","High","Design"],["Build the core experience","Implement the essential pages and interactions.","High","Build"],["Test mobile and desktop","Check layouts, keyboard, forms and errors.","Normal","Quality"],["Prepare launch essentials","Review metadata, analytics, sitemap and redirects.","Normal","Launch"],["Publish and review","Deploy, verify the live domain and record improvements.","Normal","Launch"]],
 content:[["Define audience and campaign goal","Clarify who this is for and the action it should drive.","High","Strategy"],["Choose the core message","Write one clear message and supporting points.","High","Strategy"],["Plan the content calendar","Choose formats, channels and dates.","Normal","Planning"],["Create the first asset batch","Draft captions, scripts, visuals and calls to action.","High","Production"],["Review brand consistency","Check language, design, links and accessibility.","Normal","Review"],["Publish and measure","Track reach, engagement and next improvements.","Normal","Launch"]],
 study:[["List subjects and exam dates","Collect the syllabus, deadlines and confidence level.","High","Plan"],["Break the syllabus into small topics","Group work into realistic study sessions.","High","Plan"],["Complete the first learning block","Study one topic and write a recall summary.","High","Study"],["Practise without notes","Use active recall and record gaps.","Normal","Practice"],["Review weak areas","Repeat difficult concepts and solve practice questions.","Normal","Review"],["Run a final revision session","Use a timed test and final checklist.","High","Revision"]],
 product:[["Define the user problem","Describe the user, pain point and desired outcome.","High","Discovery"],["Research options and constraints","Review alternatives, limits and risks.","Normal","Research"],["Choose the smallest useful release","Define the first version and exclusions.","High","Scope"],["Design the core experience","Map the main flow and testable interface.","High","Design"],["Build and validate the workflow","Implement and test realistic inputs.","High","Build"],["Prepare launch and feedback","Publish, collect feedback and prioritise iteration.","Normal","Launch"]]
};
function normTask(t){t=t&&typeof t==="object"?t:{};return{id:String(t.id||uid()).slice(0,90),title:String(t.title||"Untitled task").trim().slice(0,140),description:String(t.description||"").slice(0,1000),status:STATES.includes(t.status)?t.status:"Backlog",priority:PRIORITIES.includes(t.priority)?t.priority:"Normal",dueDate:validDate(t.dueDate)?t.dueDate:"",phase:String(t.phase||"").slice(0,60),estimateMinutes:Math.max(0,Math.min(100000,Number(t.estimateMinutes)||0)),timeSpentSeconds:Math.max(0,Math.min(1e8,Number(t.timeSpentSeconds)||0)),checklist:checklistOf(t.checklist),createdAt:t.createdAt||new Date().toISOString(),updatedAt:t.updatedAt||t.createdAt||new Date().toISOString()};}
function normProject(p){p=p&&typeof p==="object"?p:{};return{id:String(p.id||uid()).slice(0,90),title:String(p.title||"Untitled project").trim().slice(0,90),goal:String(p.goal||"").slice(0,700),category:String(p.category||"Personal").slice(0,40),dueDate:validDate(p.dueDate)?p.dueDate:"",notes:String(p.notes||"").slice(0,20000),tasks:Array.isArray(p.tasks)?p.tasks.slice(0,500).map(normTask):[],createdAt:p.createdAt||new Date().toISOString(),updatedAt:p.updatedAt||p.createdAt||new Date().toISOString()};}
function readData(){try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(!v||v.version!==1||!Array.isArray(v.projects))return{version:1,projects:[],selectedId:null};const projects=v.projects.slice(0,100).map(normProject);return{version:1,projects,selectedId:projects.some(p=>p.id===v.selectedId)?v.selectedId:(projects[0]?.id||null)};}catch(_){return{version:1,projects:[],selectedId:null};}}
let data=readData(),selectedId=data.selectedId,scope="all",view="dashboard",editingTask=null,editingProject=null,notesTimer=null,aiBusy=false,pendingPlan=null,pendingChecklist=[],focusTaskId=null,calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1),timer=readTimer(),timerInterval=null;
function readTimer(){try{const v=JSON.parse(localStorage.getItem(TIMER_KEY)||"null");return v?{taskId:String(v.taskId||""),duration:Math.max(60,Math.min(7200,Number(v.duration)||1500)),elapsed:Math.max(0,Number(v.elapsed)||0),startedAt:Number(v.startedAt)||null,running:!!(v.running&&v.startedAt)}:{taskId:"",duration:1500,elapsed:0,startedAt:null,running:false};}catch(_){return{taskId:"",duration:1500,elapsed:0,startedAt:null,running:false};}}
function saveTimer(){try{localStorage.setItem(TIMER_KEY,JSON.stringify(timer));}catch(_){}}
function status(msg,error=false){const n=$("wo-status");if(n){n.textContent=msg;n.dataset.state=error?"error":"ok";}}
function save(msg="Saved on this device."){try{data.selectedId=selectedId;localStorage.setItem(KEY,JSON.stringify(data));status(msg);return true;}catch(_){status("Save failed. Browser storage may be full. Export a backup and reduce large notes.",true);return false;}}
const project=id=>data.projects.find(p=>p.id===id)||null, current=()=>project(selectedId);
function all(){return data.projects.flatMap(p=>p.tasks.map(t=>({project:p,task:t})));}
function findTask(id){for(const p of data.projects){const t=p.tasks.find(x=>x.id===id);if(t)return{project:p,task:t};}return null;}
function days(v){return validDate(v)?dayDiff(v):null;}
function scoped(){
 let rows=all();
 if(scope==="project"&&selectedId)rows=rows.filter(x=>x.project.id===selectedId);
 if(scope==="today")rows=rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate===nowISO());
 if(scope==="upcoming")rows=rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate&&x.task.dueDate>nowISO());
 if(scope==="overdue")rows=rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate&&x.task.dueDate<nowISO());
 if(scope==="completed")rows=rows.filter(x=>x.task.status==="Done");
 const q=$("wo-global-search")?.value.trim().toLowerCase()||"";
 if(q)rows=rows.filter(x=>[x.task.title,x.task.description,x.task.phase,x.project.title].some(v=>String(v||"").toLowerCase().includes(q)));
 return rows;
}
function newTask(title,extra={}){return normTask({id:uid(),title,status:"Backlog",priority:"Normal",createdAt:new Date().toISOString(),...extra});}
function saveAndRender(msg){render();save(msg);}
function switchView(next){if(!["dashboard","list","board","calendar","timeline","notes","ai"].includes(next))return;view=next;document.querySelectorAll(".wo-tab").forEach(b=>{const active=b.dataset.view===next;b.classList.toggle("is-active",active);b.setAttribute("aria-selected",String(active));});document.querySelectorAll(".wo-view").forEach(p=>p.classList.toggle("is-visible",p.id==="wo-view-"+next));renderView();}
function renderSidebar(){
 const host=$("wo-project-list");host.replaceChildren();$("wo-project-count").textContent=data.projects.length;
 if(!data.projects.length)host.append(el("p","wo-sidebar-empty","Your projects will appear here."));
 data.projects.slice().sort((a,b)=>(b.updatedAt||"").localeCompare(a.updatedAt||"")).forEach(p=>{const b=el("button","wo-project-link"+(scope==="project"&&selectedId===p.id?" is-active":""));b.type="button";const dot=el("i","wo-project-dot"),wrap=el("span"),done=p.tasks.filter(t=>t.status==="Done").length;wrap.append(el("strong","",p.title),el("small","",done+" / "+p.tasks.length+" complete"));b.append(dot,wrap);b.addEventListener("click",()=>{selectedId=p.id;scope="project";render();save("Showing "+p.title+".");});host.append(b);});
 const rows=all();const counts={all:rows.filter(x=>x.task.status!=="Done").length,today:rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate===nowISO()).length,upcoming:rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate&&x.task.dueDate>nowISO()).length,overdue:rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate&&x.task.dueDate<nowISO()).length,completed:rows.filter(x=>x.task.status==="Done").length};
 Object.entries(counts).forEach(([k,v])=>$("wo-scope-"+k).textContent=v);
 document.querySelectorAll(".wo-scope").forEach(b=>b.classList.toggle("is-active",b.dataset.scope===scope));
}
function renderMetrics(){
 const rows=all(),open=rows.filter(x=>x.task.status!=="Done"),done=rows.filter(x=>x.task.status==="Done"),overdue=open.filter(x=>x.task.dueDate&&x.task.dueDate<nowISO()),next=open.filter(x=>x.task.dueDate&&x.task.dueDate>=nowISO()).sort((a,b)=>a.task.dueDate.localeCompare(b.task.dueDate))[0];
 $("wo-stat-projects").textContent=data.projects.length;$("wo-stat-projects-hint").textContent=data.projects.length?"Across your workspace":"Create your first project";
 $("wo-stat-open").textContent=open.length;$("wo-stat-overdue-hint").textContent=overdue.length?overdue.length+" need attention":"No overdue work";$("wo-stat-overdue-hint").style.color=overdue.length?"var(--wo-red)":"";
 $("wo-stat-done").textContent=done.length;$("wo-stat-completion-hint").textContent=rows.length?Math.round(done.length/rows.length*100)+"% of all tasks":"Across all projects";
 $("wo-stat-next").textContent=next?dateText(next.task.dueDate):"—";$("wo-stat-next-hint").textContent=next?next.task.title:"Nothing scheduled";$("wo-tab-task-count").textContent=open.length;
}
function sortRows(rows,mode="smart"){
 const rank={High:0,Normal:1,Low:2};const out=rows.slice();
 if(mode==="due")out.sort((a,b)=>(a.task.dueDate||"9999-12-31").localeCompare(b.task.dueDate||"9999-12-31"));
 else if(mode==="priority")out.sort((a,b)=>rank[a.task.priority]-rank[b.task.priority]);
 else if(mode==="created")out.sort((a,b)=>(b.task.createdAt||"").localeCompare(a.task.createdAt||""));
 else if(mode==="title")out.sort((a,b)=>a.task.title.localeCompare(b.task.title));
 else out.sort((a,b)=>{const score=x=>{if(x.task.status==="Done")return 99;const d=days(x.task.dueDate),due=d===null?4:d<0?-4:d===0?-3:d<=2?-2:2,st=x.task.status==="In Progress"?-1:x.task.status==="Review"?0:1;return due*3+(rank[x.task.priority]||1)+st;};return score(a)-score(b);});
 return out;
}
function best(rows){return sortRows(rows.filter(x=>x.task.status!=="Done"))[0]||null;}
function renderHeader(){
 const p=current(),isProject=scope==="project"&&p;$("wo-project-options").hidden=!isProject;
 $("wo-view-context").textContent=(isProject?p.title:({all:"All work",today:"Today",upcoming:"Upcoming",overdue:"Overdue",completed:"Completed"}[scope]||"All work")).toUpperCase();
 $("wo-context-title").textContent=isProject?p.title:({today:"Your day, in focus",upcoming:"What is coming up",overdue:"Needs your attention",completed:"Work well done"}[scope]||"Your command center");
 $("wo-context-description").textContent=isProject?(p.goal||p.category+" project · Keep the next step moving."):({today:"Tasks due today, across every project.",upcoming:"The next dated tasks across your workspace.",overdue:"Open tasks with due dates in the past.",completed:"A record of what you have finished."}[scope]||"A live view of everything you have in motion.");
}
function renderFocus(rows){
 const next=best(rows),open=$("wo-focus-open");
 if(!next){$("wo-focus-title").textContent=data.projects.length?"All clear. Choose the next outcome.":"Make your first project.";$("wo-focus-description").textContent=data.projects.length?"Add a task or ask Filex to create a practical plan.":"Create a project and give your next idea a place to live.";$("wo-focus-reason").textContent="READY";focusTaskId=null;open.disabled=true;return;}
 focusTaskId=next.task.id;$("wo-focus-title").textContent=next.task.title;$("wo-focus-description").textContent=next.project.title+" · "+(next.task.description||next.task.status);
 const d=days(next.task.dueDate);$("wo-focus-reason").textContent=d===null?next.task.priority.toUpperCase()+" PRIORITY":d<0?Math.abs(d)+"D OVERDUE":d===0?"DUE TODAY":"DUE "+dateText(next.task.dueDate).toUpperCase();open.disabled=false;
}
function miniTask(x){
 const row=el("div","wo-mini-task");row.append(el("i","wo-priority-dot "+x.task.priority.toLowerCase()));const copy=el("span");copy.append(el("strong","",x.task.title),el("small","",x.project.title+" · "+x.task.status));row.append(copy,el("span","",x.task.dueDate?dateText(x.task.dueDate):x.task.priority));row.addEventListener("click",()=>openTask(x.task.id));return row;
}
function renderDashboard(){
 const rows=all(),open=rows.filter(x=>x.task.status!=="Done"),overdue=open.filter(x=>x.task.dueDate&&x.task.dueDate<nowISO()),high=open.filter(x=>x.task.priority==="High"),review=open.filter(x=>x.task.status==="Review");
 const health=$("wo-health-list");health.replaceChildren();
 [["Overdue tasks",overdue.length,overdue.length?"is-risk":"is-good"],["High priority open",high.length,high.length?"is-risk":"is-good"],["In review / waiting",review.length,review.length?"":"is-good"],["Tasks without a date",open.filter(x=>!x.task.dueDate).length,""]].forEach(([label,value,cls])=>{const r=el("div","wo-health-item "+cls);r.append(el("span","",label),el("b","",value));health.append(r);});
 const priority=$("wo-priority-list");priority.replaceChildren();const picks=sortRows(open).slice(0,5);if(!picks.length)priority.append(el("p","wo-muted","No open tasks. Add a next step or create a project."));picks.forEach(x=>priority.append(miniTask(x)));
 const upcoming=$("wo-upcoming-list");upcoming.replaceChildren();const dates=open.filter(x=>x.task.dueDate).sort((a,b)=>a.task.dueDate.localeCompare(b.task.dueDate)).slice(0,5);if(!dates.length)upcoming.append(el("p","wo-muted","No dated tasks yet. Add a due date to see your schedule."));dates.forEach(x=>upcoming.append(miniTask(x)));
 const pulse=$("wo-project-pulse");pulse.replaceChildren();if(!data.projects.length)pulse.append(el("p","wo-muted","Create a project to see progress here."));data.projects.forEach(p=>{const done=p.tasks.filter(t=>t.status==="Done").length,pct=p.tasks.length?Math.round(done/p.tasks.length*100):0,row=el("div","wo-pulse-row"),track=el("span","wo-pulse-track"),fill=el("i");fill.style.width=pct+"%";track.append(fill);row.append(el("strong","",p.title),track,el("small","",pct+"%"));row.addEventListener("click",()=>{selectedId=p.id;scope="project";render();});pulse.append(row);});
}
function renderList(){
 const host=$("wo-task-list");host.replaceChildren();let rows=scoped(),st=$("wo-filter-status").value,pr=$("wo-filter-priority").value;
 if(st!=="all")rows=rows.filter(x=>x.task.status===st);if(pr!=="all")rows=rows.filter(x=>x.task.priority===pr);rows=sortRows(rows,$("wo-sort").value);
 rows.forEach(x=>{const row=el("div","wo-task-row"),check=el("input","wo-task-check");check.type="checkbox";check.checked=x.task.status==="Done";check.setAttribute("aria-label","Mark "+x.task.title+" complete");check.addEventListener("change",()=>moveTask(x.task.id,check.checked?"Done":"Backlog"));
 const main=el("div","wo-task-main");main.append(el("strong","",x.task.title),el("small","",x.project.title+(x.task.phase?" · "+x.task.phase:"")+(x.task.estimateMinutes?" · "+x.task.estimateMinutes+" min":"")));main.addEventListener("click",()=>openTask(x.task.id));
 const state=el("select","wo-task-status");state.setAttribute("aria-label","Status");STATES.forEach(v=>{const o=el("option","",v);o.value=v;o.selected=v===x.task.status;state.append(o);});state.addEventListener("change",()=>moveTask(x.task.id,state.value));
 const priority=el("select","wo-task-priority");priority.setAttribute("aria-label","Priority");PRIORITIES.forEach(v=>{const o=el("option","",v);o.value=v;o.selected=v===x.task.priority;priority.append(o);});priority.addEventListener("change",()=>patchTask(x.task.id,{priority:priority.value}));
 const date=el("span","wo-task-date",x.task.dueDate?dateText(x.task.dueDate):"No date"),edit=el("button","wo-task-edit","···");edit.type="button";edit.setAttribute("aria-label","Edit task");edit.addEventListener("click",()=>openTask(x.task.id));row.append(check,main,state,priority,date,edit);if(x.task.status==="Done")row.classList.add("is-done");host.append(row);});
 $("wo-list-empty").hidden=rows.length>0;
}
function renderBoard(){
 const host=$("wo-board");host.replaceChildren();const rows=scoped();STATES.forEach(state=>{const col=el("section","wo-board-column"),head=el("div","wo-column-head"),items=rows.filter(x=>x.task.status===state),drop=el("div","wo-dropzone");head.append(el("strong","",state),el("span","",String(items.length).padStart(2,"0")));drop.dataset.status=state;
 drop.addEventListener("dragover",e=>{e.preventDefault();drop.classList.add("is-over");});drop.addEventListener("dragleave",()=>drop.classList.remove("is-over"));drop.addEventListener("drop",e=>{e.preventDefault();drop.classList.remove("is-over");const id=e.dataTransfer?.getData("text/plain");if(id)moveTask(id,state);});
 if(!items.length)drop.append(el("p","wo-column-empty","Drop tasks here"));
 items.forEach(x=>{const card=el("article","wo-board-card");card.draggable=true;card.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",x.task.id);e.dataTransfer.effectAllowed="move";});card.append(el("strong","",x.task.title));if(x.task.description)card.append(el("p","",x.task.description));card.append(el("small","",x.project.title+" · "+(x.task.dueDate?dateText(x.task.dueDate):"No date")));const b=el("button","wo-text-link","Open task ↗");b.type="button";b.addEventListener("click",()=>openTask(x.task.id));card.append(b);drop.append(card);});col.append(head,drop);host.append(col);});
}
function renderCalendar(){
 const host=$("wo-calendar");host.replaceChildren();const y=calendarMonth.getFullYear(),m=calendarMonth.getMonth();$("wo-calendar-title").textContent=calendarMonth.toLocaleDateString(undefined,{month:"long",year:"numeric"});["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach(n=>host.append(el("div","wo-calendar-dayname",n)));
 const first=new Date(y,m,1),offset=(first.getDay()+6)%7,start=new Date(y,m,1-offset),rows=all().filter(x=>x.task.dueDate);
 for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const iso=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10),cell=el("div","wo-calendar-cell"+(d.getMonth()!==m?" is-outside":"")+(iso===nowISO()?" is-today":"")),head=el("div","wo-calendar-cell-head"),plus=el("button","","+");head.append(el("b","",d.getDate()));plus.type="button";plus.setAttribute("aria-label","Add task on "+iso);plus.addEventListener("click",()=>openTask(null,iso));head.append(plus);cell.append(head);
 rows.filter(x=>x.task.dueDate===iso).slice(0,3).forEach(x=>{const chip=el("button","wo-calendar-task"+(x.task.priority==="High"?" is-high":"")+(x.task.status==="Done"?" is-done":""),x.task.title);chip.type="button";chip.title=x.project.title+" · "+x.task.title;chip.addEventListener("click",()=>openTask(x.task.id));cell.append(chip);});
 const extra=rows.filter(x=>x.task.dueDate===iso).length-3;if(extra>0)cell.append(el("small","wo-muted","+"+extra+" more"));host.append(cell);}
}
function renderTimeline(){
 const host=$("wo-timeline");host.replaceChildren();const head=el("div","wo-timeline-row wo-timeline-head");["TASK","DUE DATE","PROJECT","STATUS"].forEach(v=>head.append(el("span","",v)));host.append(head);const rows=sortRows(scoped(),"due");
 if(!rows.length){const r=el("div","wo-timeline-row");r.append(el("strong","","No tasks in this view yet."));host.append(r);return;}
 rows.forEach(x=>{const row=el("div","wo-timeline-row"),name=el("div"),b=el("button","",x.task.title);b.type="button";b.addEventListener("click",()=>openTask(x.task.id));name.append(b);if(x.task.phase)name.append(el("small","",x.task.phase));row.append(name,el("span","",dateText(x.task.dueDate)),el("span","",x.project.title),el("span","",x.task.status));host.append(row);});
}
function renderNotes(){
 const p=current(),input=$("wo-notes");input.disabled=!p;input.value=p?.notes||"";$("wo-notes-state").textContent=p?"Saved locally":"Select a project";$("wo-notes-count").textContent=input.value.length.toLocaleString()+" / 20,000";input.placeholder=p?"Write decisions, useful links, ideas and definition-of-done notes…":"Select a project in the left panel to edit its notes.";
}
function renderFocusPicker(){
 const select=$("wo-focus-task"),prior=timer.taskId||select.value;select.replaceChildren();const placeholder=el("option","","Choose a task…");placeholder.value="";select.append(placeholder);
 sortRows(all().filter(x=>x.task.status!=="Done")).forEach(x=>{const o=el("option","",x.task.title+" · "+x.project.title);o.value=x.task.id;select.append(o);});select.value=findTask(prior)?prior:"";
}
function renderView(){
 if(view==="dashboard")renderDashboard();if(view==="list")renderList();if(view==="board")renderBoard();if(view==="calendar")renderCalendar();if(view==="timeline")renderTimeline();if(view==="notes")renderNotes();
}
function render(){renderSidebar();renderMetrics();renderHeader();renderFocus(all());renderFocusPicker();renderView();}
function setScope(next){scope=next;selectedId=null;render();}
function openProject(templateKey="blank",projectId=null){
 editingProject=projectId;const p=project(projectId);$("wo-project-dialog-title").textContent=p?"Update project.":"Create a project."; $("wo-new-title").value=p?.title||"";$("wo-new-goal").value=p?.goal||"";$("wo-new-category").value=p?.category||"Personal";$("wo-new-due").value=p?.dueDate||"";$("wo-new-template").value=templateKey;$("wo-new-template").disabled=!!p;$("wo-project-dialog").showModal();$("wo-new-title").focus();
}
function saveProject(){
 const title=$("wo-new-title").value.trim();if(!title)return;const now=new Date().toISOString();
 if(editingProject){const p=project(editingProject);if(!p)return;Object.assign(p,{title,goal:$("wo-new-goal").value.trim(),category:$("wo-new-category").value,dueDate:$("wo-new-due").value,updatedAt:now});}
 else{const key=$("wo-new-template").value,tasks=(template[key]||[]).map(t=>newTask(t[0],{description:t[1],priority:t[2],phase:t[3]})),p=normProject({id:uid(),title,goal:$("wo-new-goal").value.trim(),category:$("wo-new-category").value,dueDate:$("wo-new-due").value,tasks,createdAt:now,updatedAt:now});data.projects.unshift(p);selectedId=p.id;scope="project";}
 $("wo-project-form").reset();$("wo-project-dialog").close();editingProject=null;render();save("Project saved.");
}
function projectMenu(){
 const p=current();if(!p){status("Select a project first.",true);return;}const action=prompt("Project options: type rename or delete.");
 if(action==="rename")openProject("blank",p.id);
 if(action==="delete"&&confirm("Delete this project and its tasks? Export a backup first if you need them.")){if(timer.taskId&&p.tasks.some(t=>t.id===timer.taskId))resetTimer();data.projects=data.projects.filter(x=>x.id!==p.id);selectedId=data.projects[0]?.id||null;scope=selectedId?"project":"all";render();save("Project deleted.");}
}
function renderChecklistEditor(){
 const host=$("wo-task-checklist-items");host.replaceChildren();const items=pendingChecklist||[],done=items.filter(x=>x.done).length;
 if(!items.length){host.append(el("p","wo-checklist-empty","Add one small step per line. You can tick each step here."));return;}
 host.append(el("div","wo-checklist-head",done+" of "+items.length+" steps complete"));
 items.forEach(item=>{const label=el("label","wo-checklist-item"),check=el("input");check.type="checkbox";check.checked=!!item.done;check.addEventListener("change",()=>{item.done=check.checked;renderChecklistEditor();});label.append(check,el("span","",item.text));if(item.done)label.classList.add("is-done");host.append(label);});
}
function openTask(taskId=null,presetDate=""){
 const found=taskId?findTask(taskId):null;
 if(found){selectedId=found.project.id;scope="project";}
 const p=found?.project||current()||data.projects[0];
 if(!p){openProject();status("Create a project first, then add its tasks.");return;}
 if(!selectedId)selectedId=p.id;
 editingTask=found?.task.id||null;
 const t=found?.task;
 pendingChecklist=checklistOf(t?.checklist||[]);
 $("wo-task-time-spent").textContent=Math.floor((t?.timeSpentSeconds||0)/60)+" min";
 $("wo-task-dialog-title").textContent=t?"Edit task.":"Add a task.";
 $("wo-task-title").value=t?.title||"";
 $("wo-task-description").value=t?.description||"";
 $("wo-task-status").value=t?.status||"Backlog";
 $("wo-task-priority").value=t?.priority||"Normal";
 $("wo-task-due").value=t?.dueDate||(validDate(presetDate)?presetDate:"");
 $("wo-task-estimate").value=t?.estimateMinutes||"";
 $("wo-task-checklist").value=pendingChecklist.map(x=>x.text).join(String.fromCharCode(10));
 renderChecklistEditor();
 $("wo-task-delete").hidden=!t;
 $("wo-task-dialog").showModal();
 $("wo-task-title").focus();
}
function saveTask(){
 const title=$("wo-task-title").value.trim();if(!title)return;const p=current()||data.projects[0];if(!p)return;const old=p.tasks.find(x=>x.id===editingTask);const lines=$("wo-task-checklist").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,80),oldChecklist=pendingChecklist||[];
 const checklist=lines.map(text=>{const prev=oldChecklist.find(x=>x.text.toLowerCase()===text.toLowerCase());return{id:prev?.id||uid(),text:text.slice(0,180),done:!!prev?.done};});
 const t=normTask({...old,id:old?.id||uid(),title,description:$("wo-task-description").value.trim(),status:$("wo-task-status").value,priority:$("wo-task-priority").value,dueDate:$("wo-task-due").value,estimateMinutes:$("wo-task-estimate").value,checklist,updatedAt:new Date().toISOString()});
 if(old)Object.assign(old,t);else p.tasks.push(t);p.updatedAt=new Date().toISOString();$("wo-task-form").reset();$("wo-task-dialog").close();editingTask=null;pendingChecklist=[];render();save(old?"Task updated.":"Task added.");
}
function removeTask(){const f=findTask(editingTask);if(!f||!confirm("Delete this task?"))return;f.project.tasks=f.project.tasks.filter(t=>t.id!==editingTask);$("wo-task-dialog").close();editingTask=null;if(timer.taskId===f.task.id)resetTimer();render();save("Task deleted.");}
function moveTask(id,state){const f=findTask(id);if(!f||!STATES.includes(state))return;f.task.status=state;f.task.updatedAt=new Date().toISOString();f.project.updatedAt=f.task.updatedAt;render();save("Task moved to "+state+".");}
function patchTask(id,patch){const f=findTask(id);if(!f)return;Object.assign(f.task,patch,{updatedAt:new Date().toISOString()});f.project.updatedAt=f.task.updatedAt;render();save("Task updated.");}
function quickAdd(){
 const input=$("wo-quick-input"),raw=input.value.trim();if(!raw){input.focus();return;}const p=current()||data.projects[0];if(!p){openProject();status("Create a project first, then capture its first task.");return;}
 let dueDate="";const match=raw.match(/\b(today|tomorrow)\b/i);if(match)dueDate=match[1].toLowerCase()==="today"?nowISO():addDays(nowISO(),1);
 const title=raw.replace(/\b(today|tomorrow)\b/ig,"").trim()||raw;p.tasks.push(newTask(title,{priority:$("wo-quick-priority").value,dueDate}));p.updatedAt=new Date().toISOString();input.value="";render();save("Task captured in "+p.title+".");
}
function timerElapsed(){return timer.elapsed+(timer.running&&timer.startedAt?Math.floor((Date.now()-timer.startedAt)/1000):0);}
function renderTimer(){
 const elapsed=timerElapsed(),left=Math.max(0,timer.duration-elapsed);$("wo-timer-display").textContent=String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0");$("wo-timer-caption").textContent=timer.running?"FOCUS IN PROGRESS":elapsed?"SESSION PAUSED":"READY WHEN YOU ARE";$("wo-timer-start").textContent=timer.running?"Pause focus":elapsed?"Resume focus":"Start focus";
 const f=findTask(timer.taskId);$("wo-timer-status").textContent=f?f.task.title+" · "+Math.floor(f.task.timeSpentSeconds/60)+" min previously recorded":"A focused 25-minute session.";
 if(timer.running&&left<=0)stopTimer(true);
}
function startTimer(){
 const chosen=$("wo-focus-task").value||timer.taskId;if(!chosen||!findTask(chosen)){status("Choose an open task before starting a focus session.",true);return;}
 if(timer.running){stopTimer(false);return;}if(timer.taskId!==chosen)timer.elapsed=0;timer.taskId=chosen;timer.startedAt=Date.now();timer.running=true;saveTimer();if(!timerInterval)timerInterval=setInterval(renderTimer,1000);renderTimer();status("Focus session started.");
}
function stopTimer(completed=false){
 if(!timer.running)return;const spent=Math.max(0,Math.floor((Date.now()-timer.startedAt)/1000)),f=findTask(timer.taskId);if(f&&spent){f.task.timeSpentSeconds=Math.min(1e8,f.task.timeSpentSeconds+spent);f.task.updatedAt=new Date().toISOString();f.project.updatedAt=f.task.updatedAt;save("Focus time saved.");}
 timer.elapsed=Math.min(timer.duration,timer.elapsed+spent);timer.startedAt=null;timer.running=false;saveTimer();if(completed){timer.elapsed=0;timer.taskId="";saveTimer();status("Focus session complete. Take a short break.");}render();renderTimer();
}
function resetTimer(){if(timer.running)stopTimer(false);timer={taskId:"",duration:1500,elapsed:0,startedAt:null,running:false};saveTimer();renderTimer();}
function saveNotes(){const p=current();if(!p)return;p.notes=$("wo-notes").value.slice(0,20000);p.updatedAt=new Date().toISOString();$("wo-notes-state").textContent="Saved locally";$("wo-notes-count").textContent=$("wo-notes").value.length.toLocaleString()+" / 20,000";save("Project notes saved.");}
function contextForAI(projectOverride=null){
 const p=projectOverride||current(),rows=projectOverride?p.tasks.map(task=>({project:p,task})):scope==="project"&&p?p.tasks.map(task=>({project:p,task})):all(),tasks=sortRows(rows,"smart").slice(0,60).map(x=>({project:x.project.title,title:x.task.title,status:x.task.status,priority:x.task.priority,dueDate:x.task.dueDate||null,phase:x.task.phase||null,estimateMinutes:x.task.estimateMinutes||null}));
 const projects=projectOverride?[projectOverride]:scope==="project"&&p?[p]:data.projects;
 return JSON.stringify({asOf:nowISO(),scope:scope,projects:projects.map(x=>({title:x.title,goal:x.goal,category:x.category,dueDate:x.dueDate||null,taskCount:x.tasks.length})),totals:{total:rows.length,open:rows.filter(x=>x.task.status!=="Done").length,done:rows.filter(x=>x.task.status==="Done").length,overdue:rows.filter(x=>x.task.status!=="Done"&&x.task.dueDate&&x.task.dueDate<nowISO()).length},tasks},null,2);
}
function extractObject(raw){
 const value=String(raw||"").trim().replace(/^\`{3}(?:json)?\s*/i,"").replace(/\s*\`{3}$/,""),start=value.indexOf("{");if(start<0)return null;let depth=0,quoted=false,escaped=false;
 for(let i=start;i<value.length;i++){const ch=value[i];if(quoted){if(escaped)escaped=false;else if(ch==="\\")escaped=true;else if(ch==='"')quoted=false;}else if(ch==='"')quoted=true;else if(ch==="{")depth++;else if(ch==="}"&&--depth===0){try{return JSON.parse(value.slice(start,i+1));}catch(_){return null;}}}return null;
}
function parsePlan(raw){
 const obj=extractObject(raw);if(Array.isArray(obj?.tasks))return obj.tasks.map(t=>({title:String(t.title||t.task||"").trim().slice(0,140),description:String(t.description||"").slice(0,1000),priority:PRIORITIES.includes(t.priority)?t.priority:"Normal",phase:String(t.phase||t.milestone||"").slice(0,60),dueInDays:t.dueInDays!==undefined&&t.dueInDays!==null&&Number.isFinite(Number(t.dueInDays))?Number(t.dueInDays):null})).filter(t=>t.title).slice(0,30);
 return String(raw||"").split(/\r?\n/).map(l=>l.trim()).filter(l=>/^([-*•]|\d+[.)])\s+/.test(l)).map(l=>({title:l.replace(/^([-*•]|\d+[.)])\s+/,"").slice(0,140),description:"Suggested by Filex AI.",priority:"Normal",phase:"AI plan",dueInDays:null})).slice(0,30);
}
async function requestFilex(prompt){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),95000);
 try{
  const response=await fetch("/api/ai-chat",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:String(prompt).slice(0,18000)}]}],mode:"smart",outputMode:"standard",provider:"auto"}),signal:controller.signal});
  const raw=await response.text();let body={};try{body=raw?JSON.parse(raw):{};}catch(_){throw new Error("Filex returned an invalid response. Please retry.");}
  if(!response.ok)throw new Error(body.error||("Filex request failed (HTTP "+response.status+")."));if(!body.text)throw new Error(body.error||"Filex returned an empty response.");return body;
 }catch(e){if(e.name==="AbortError")throw new Error("Filex took too long to respond. Please retry.");throw e;}finally{clearTimeout(timeout);}
}
function busy(v,msg){aiBusy=v;["wo-ai-plan","wo-ai-brief","wo-ai-ask"].forEach(id=>$(id).disabled=v);$("wo-ai-status").textContent=msg||(v?"Filex is thinking…":"Filex is ready when you are.");}
function showResponse(text,meta){$("wo-ai-result").hidden=false;$("wo-ai-result-text").textContent=String(text||"");$("wo-ai-result-meta").textContent=meta||"Filex AI";}
async function askAI(kind){
 if(aiBusy)return;const project=current(),ctx=contextForAI();let planProject=project||data.projects[0],prompt=$("wo-ai-prompt").value.trim();
 if(kind==="plan"){
  if(!planProject){status("Create a project before asking Filex to plan it.",true);return;}
  prompt="Act as a careful project manager. Create a realistic, actionable plan for "+planProject.title+". Use only the workspace context below as facts. Return ONLY valid JSON, no markdown, with schema {\"summary\":\"one sentence\",\"tasks\":[{\"title\":\"clear action\",\"description\":\"definition of done\",\"priority\":\"High|Normal|Low\",\"phase\":\"milestone\",\"dueInDays\":3}]}. Give 6 to 12 small useful tasks in a sensible order. Omit dueInDays if no timing is justified. Never claim a task is already complete.\nWORKSPACE:\n"+contextForAI(planProject);
 }else if(kind==="brief"){
  prompt="Create a concise daily briefing from this workspace. Include overdue tasks, the best 1-3 next actions, upcoming dates, likely risks, and what can wait. Use concrete task names. Never invent facts or claim to have completed work.\nWORKSPACE:\n"+ctx;
 }else{
  if(!prompt){$("wo-ai-prompt").focus();busy(false,"Write a question or choose a suggested prompt.");return;}
  prompt="Answer the user's request using only this workspace context. Separate facts from suggestions. Do not claim that you changed tasks or completed actions.\nWORKSPACE:\n"+ctx+"\nUSER REQUEST:\n"+prompt;
 }
 pendingPlan=null;$("wo-ai-plan-preview").hidden=true;$("wo-ai-result").hidden=true;busy(true,"Connecting to Filex…");
 try{
  const result=await requestFilex(prompt),meta=result.provider?(result.provider+(result.model?" · "+result.model:"")):"Filex AI";showResponse(result.text,meta);
  if(kind==="plan"){
   const obj=extractObject(result.text),tasks=parsePlan(result.text);
   if(tasks.length){pendingPlan={tasks,summary:obj?.summary||"",projectId:planProject.id};const host=$("wo-ai-plan-list");host.replaceChildren();$("wo-ai-plan-title").textContent=pendingPlan.summary||"Review suggested tasks";$("wo-ai-plan-count").textContent=tasks.length+" tasks suggested";
    tasks.forEach((t,i)=>{const row=el("div","wo-ai-plan-item"),check=el("input");check.type="checkbox";check.checked=true;check.dataset.planIndex=i;const copy=el("span");copy.append(el("strong","",t.title),el("small","",t.description+(t.phase?" · "+t.phase:"")));row.append(check,copy,el("label","",t.priority));host.append(row);});$("wo-ai-plan-preview").hidden=false;busy(false,"Review the plan. Nothing is added until you confirm.");
   }else busy(false,"Filex replied, but no task list could be extracted. Refine the request and retry.");
  }else busy(false,"Filex reply received. Review it below.");
 }catch(e){pendingPlan=null;$("wo-ai-plan-preview").hidden=true;busy(false,"Filex error: "+(e.message||"Request failed."));status("Filex could not complete the request. Your existing data was not changed.",true);}
}
function importPlan(){
 if(!pendingPlan?.tasks?.length)return;const p=project(pendingPlan.projectId)||current()||data.projects[0];if(!p){status("Create a project first.",true);return;}
 const chosen=[...$("wo-ai-plan-list").querySelectorAll('input[type="checkbox"]:checked')].map(x=>pendingPlan.tasks[Number(x.dataset.planIndex)]).filter(Boolean),known=new Set(p.tasks.map(t=>t.title.toLowerCase()));let count=0;
 chosen.forEach(t=>{const key=t.title.toLowerCase();if(!key||known.has(key))return;known.add(key);p.tasks.push(newTask(t.title,{description:t.description,priority:t.priority,phase:t.phase,dueDate:t.dueInDays===null?"":addDays(nowISO(),t.dueInDays)}));count++;});
 p.updatedAt=new Date().toISOString();pendingPlan=null;$("wo-ai-plan-preview").hidden=true;render();save(count+" task(s) added to "+p.title+".");switchView("board");
}
function exportBackup(){
 try{const payload={app:"BREVIMO Work OS",version:1,exportedAt:new Date().toISOString(),projects:data.projects},blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="brevimo-work-os-backup-"+nowISO()+".json";a.style.display="none";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2500);status("Backup prepared. Check your Downloads folder.");}
 catch(e){status("Export failed: "+(e.message||"Browser could not create the file."),true);}
}
async function importBackup(file){
 try{if(!file)throw new Error("Choose a JSON backup file first.");if(file.size>5*1024*1024)throw new Error("Backup is larger than 5 MB.");const v=JSON.parse(await file.text());if(!["BREVIMO Work OS","SIDECRAFT Work OS"].includes(v.app)||v.version!==1||!Array.isArray(v.projects))throw new Error("Not a valid BREVIMO Work OS backup. Use a JSON file exported from Work OS.");if(v.projects.length>100)throw new Error("Backup contains more than 100 projects.");if(!confirm("Import "+v.projects.length+" project(s)? Matching project IDs will be replaced."))return;const map=new Map(data.projects.map(p=>[p.id,p])),ids=[];v.projects.forEach(src=>{const p=normProject(src);map.set(p.id,p);ids.push(p.id);});data.projects=[...map.values()];selectedId=ids[0]||data.projects[0]?.id||null;scope=selectedId?"project":"all";render();save(ids.length+" project(s) imported or updated.");}
 catch(e){status("Import failed: "+(e.message||"Invalid backup file."),true);}
}
function renderAll(){
 renderSidebar();renderMetrics();renderHeader();renderFocus(all());renderFocusPicker();renderView();renderTimer();
}
function bind(){
 $("wo-new-project").addEventListener("click",()=>openProject());$("wo-sidebar-add").addEventListener("click",()=>openProject());$("wo-project-options").addEventListener("click",projectMenu);
 $("wo-project-form").addEventListener("submit",e=>{e.preventDefault();saveProject();});
 $("wo-add-task").addEventListener("click",()=>openTask());$("wo-quick-add").addEventListener("click",quickAdd);$("wo-quick-input").addEventListener("keydown",e=>{if(e.key==="Enter")quickAdd();});
 $("wo-quick-focus").addEventListener("click",()=>{switchView("dashboard");$("wo-focus-task").focus();});
 $("wo-global-search").addEventListener("input",()=>{if(["list","board","timeline"].includes(view))renderView();});
 $("wo-filter-status").addEventListener("change",renderList);$("wo-filter-priority").addEventListener("change",renderList);$("wo-sort").addEventListener("change",renderList);
 $("wo-task-form").addEventListener("submit",e=>{e.preventDefault();saveTask();});$("wo-task-delete").addEventListener("click",removeTask);$("wo-task-checklist").addEventListener("input",()=>{const values=$("wo-task-checklist").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,80),old=pendingChecklist||[];pendingChecklist=values.map(text=>{const prev=old.find(x=>x.text.toLowerCase()===text.toLowerCase());return{id:prev?.id||uid(),text,done:!!prev?.done};});renderChecklistEditor();});
 $("wo-focus-open").addEventListener("click",()=>{if(focusTaskId)openTask(focusTaskId);});
 $("wo-focus-task").addEventListener("change",()=>{if(timer.running)stopTimer(false);timer.taskId=$("wo-focus-task").value;timer.elapsed=0;timer.startedAt=null;timer.running=false;saveTimer();renderTimer();});
 $("wo-timer-start").addEventListener("click",startTimer);$("wo-timer-reset").addEventListener("click",resetTimer);
 $("wo-export").addEventListener("click",exportBackup);$("wo-import-trigger").addEventListener("click",()=>$("wo-import-file").click());
 $("wo-import-file").addEventListener("change",e=>{const f=e.target.files?.[0];if(f)importBackup(f);e.target.value="";});
 $("wo-calendar-prev").addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);renderCalendar();});
 $("wo-calendar-next").addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);renderCalendar();});
 $("wo-calendar-today").addEventListener("click",()=>{calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);renderCalendar();});
 $("wo-notes").addEventListener("input",()=>{$("wo-notes-count").textContent=$("wo-notes").value.length.toLocaleString()+" / 20,000";$("wo-notes-state").textContent="Saving…";clearTimeout(notesTimer);notesTimer=setTimeout(saveNotes,350);});
 $("wo-ai-plan").addEventListener("click",()=>askAI("plan"));$("wo-ai-brief").addEventListener("click",()=>askAI("brief"));$("wo-ai-ask").addEventListener("click",()=>askAI("ask"));$("wo-ai-import-plan").addEventListener("click",importPlan);
 $("wo-ai-discard-plan").addEventListener("click",()=>{pendingPlan=null;$("wo-ai-plan-preview").hidden=true;busy(false,"Plan discarded. Your workspace was not changed.");});
 $("wo-ai-prompt").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))askAI("ask");});
 document.querySelectorAll(".wo-ai-prompt-chip").forEach(b=>b.addEventListener("click",()=>{$("wo-ai-prompt").value=b.dataset.aiPrompt;askAI("ask");}));
 document.querySelectorAll(".wo-tab").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.view)));
 document.querySelectorAll("[data-open-view]").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.openView)));
 document.querySelectorAll(".wo-scope").forEach(b=>b.addEventListener("click",()=>{scope=b.dataset.scope;selectedId=null;renderAll();}));
 $("wo-project-list").addEventListener("contextmenu",e=>{const b=e.target.closest(".wo-project-link");if(!b)return;e.preventDefault();const ordered=data.projects.slice().sort((a,c)=>(c.updatedAt||"").localeCompare(a.updatedAt||""));const p=ordered[[...$("wo-project-list").children].indexOf(b)];if(p){selectedId=p.id;scope="project";renderAll();projectMenu();}});
 document.querySelectorAll("[data-close-dialog]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.closeDialog).close()));
}
function recoverOldInbox(){
 try{const raw=localStorage.getItem("sidecraft.workos.inbox.v1");if(!raw)return;const v=JSON.parse(raw),p=project(v.projectId)||current();if(!p||!v.text)return;const tasks=parsePlan(v.text),existing=new Set(p.tasks.map(t=>t.title.toLowerCase()));let n=0;tasks.forEach(t=>{if(existing.has(t.title.toLowerCase()))return;p.tasks.push(newTask(t.title,{description:t.description,priority:t.priority,phase:t.phase}));existing.add(t.title.toLowerCase());n++;});localStorage.removeItem("sidecraft.workos.inbox.v1");if(n)save("Recovered "+n+" task(s) from an earlier Filex plan.");}catch(_){}
}
function init(){
 bind();if(data.projects.length&&!project(selectedId))selectedId=data.projects[0].id;data.selectedId=selectedId;renderAll();recoverOldInbox();if(timer.running)timerInterval=setInterval(renderTimer,1000);
 window.addEventListener("storage",e=>{if(e.key===KEY){data=readData();if(!project(selectedId))selectedId=data.selectedId;renderAll();status("Workspace refreshed from another browser tab.");}if(e.key===TIMER_KEY){timer=readTimer();renderTimer();}});
}
try{init();}catch(e){console.error("BREVIMO Work OS initialization error:",e);status("Work OS could not start. Reload the page. Your saved data was not intentionally changed.",true);}
})();