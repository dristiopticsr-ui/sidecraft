document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const DB_NAME = "sidecraft-project-vault", STORE = "projects";
  const MAX_FILES = 8, MAX_FILE_SIZE = 10 * 1024 * 1024;
  let dbPromise, projects = [], editingId = null, existingFiles = [], objectUrls = [];
  const form = $("vault-form"), formStatus = $("vault-form-status"), message = $("vault-message");
  const projectGrid = $("vault-projects"), emptyState = $("vault-empty");

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("This browser does not support local project storage."));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local storage."));
      request.onblocked = () => reject(new Error("Project Vault is open in another tab. Close the other tab and reload."));
    });
    return dbPromise;
  }
  async function storeRequest(mode, operation, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode), store = tx.objectStore(STORE);
      const request = value === undefined ? store[operation]() : store[operation](value);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Storage request failed."));
      tx.onabort = () => reject(tx.error || new Error("Storage transaction was cancelled."));
    });
  }
  const getAll = () => storeRequest("readonly", "getAll");
  const saveProject = (project) => storeRequest("readwrite", "put", project);
  const removeProject = (projectId) => storeRequest("readwrite", "delete", projectId);
  function makeId() {
    return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "vault-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function setMessage(text, error) {
    message.textContent = text || "";
    message.classList.toggle("is-error", Boolean(error));
  }
  function formatDate(value) {
    if (!value) return "No target date";
    const date = new Date(value + "T00:00:00");
    return Number.isNaN(date.getTime()) ? "No target date" : date.toLocaleDateString(undefined, {day:"numeric",month:"short",year:"numeric"});
  }
  function revokeUrls() { objectUrls.forEach((url) => URL.revokeObjectURL(url)); objectUrls = []; }
  function safeUrl(raw) {
    try { const url = new URL(raw); return url.protocol === "https:" || url.protocol === "http:" ? url.href : null; }
    catch (_) { return null; }
  }
  function renderExistingFiles() {
    const box = $("vault-existing-files"); box.replaceChildren();
    if (!existingFiles.length) return;
    box.append(el("span","mini-label","CURRENT ATTACHMENTS"));
    existingFiles.forEach((file) => {
      const row = el("div","vault-file-row");
      const name = el("span","",file.name + " · " + (file.size / 1024).toFixed(0) + " KB");
      const remove = el("button","vault-remove-file","Remove"); remove.type = "button";
      remove.addEventListener("click", () => { existingFiles = existingFiles.filter((item) => item.id !== file.id); renderExistingFiles(); });
      row.append(name,remove); box.append(row);
    });
  }
  function renderCard(project) {
    const card = el("article","vault-card"), top = el("div","vault-card-top");
    top.append(el("span","vault-status " + project.status.toLowerCase().replaceAll(" ","-"),project.status),el("span","vault-priority",project.priority + " priority"));
    card.append(top,el("h3","",project.name),el("p","vault-description",project.description || "No description added yet."));
    if (project.tags && project.tags.length) {
      const tags = el("div","vault-tags"); project.tags.forEach((tag) => tags.append(el("span","",tag))); card.append(tags);
    }
    if (project.notes) {
      const details = el("details","vault-details"); details.append(el("summary","","Project notes"),el("p","",project.notes)); card.append(details);
    }
    if (project.links && project.links.length) {
      const links = el("div","vault-resource-block"); links.append(el("span","mini-label","LINKS"));
      project.links.forEach((raw) => {
        const url = safeUrl(raw);
        if (!url) { links.append(el("p","vault-invalid-link",raw)); return; }
        const link = el("a","",new URL(url).hostname + " ↗"); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; links.append(link);
      });
      card.append(links);
    }
    if (project.attachments && project.attachments.length) {
      const files = el("div","vault-resource-block"); files.append(el("span","mini-label","ATTACHED FILES"));
      project.attachments.forEach((file) => {
        if (!file.blob) return;
        const url = URL.createObjectURL(file.blob); objectUrls.push(url);
        const link = el("a","vault-attachment","↓ " + file.name); link.href = url; link.download = file.name; files.append(link);
      });
      if (files.children.length > 1) card.append(files);
    }
    const meta = el("div","vault-card-meta");
    meta.append(el("span","","Target · " + formatDate(project.dueDate)),el("span","","Updated · " + new Date(project.updatedAt).toLocaleDateString()));
    card.append(meta);
    const actions = el("div","vault-card-actions"), edit = el("button","btn small","Edit project"), remove = el("button","btn small","Delete");
    edit.type = remove.type = "button"; edit.addEventListener("click",() => editProject(project));
    remove.addEventListener("click",async() => {
      if (!window.confirm("Delete " + project.name + " and its attached files from this browser?")) return;
      try { await removeProject(project.id); if (window.SIDECRAFT_VAULT_SYNC) await window.SIDECRAFT_VAULT_SYNC.deleteProject(project.id); await refresh(); setMessage("Project deleted from this browser and cloud account."); }
      catch (error) { setMessage("Could not delete the project: " + error.message,true); }
    });
    actions.append(edit,remove); card.append(actions); return card;
  }
  function render() {
    revokeUrls();
    $("vault-total").textContent = projects.length;
    $("vault-active").textContent = projects.filter((p) => p.status === "In Progress").length;
    $("vault-done").textContent = projects.filter((p) => p.status === "Completed").length;
    const query = $("vault-search").value.trim().toLowerCase(), status = $("vault-filter").value;
    const visible = projects.filter((p) => {
      const text = [p.name,p.description,p.notes,...(p.tags||[]),...(p.links||[])].join(" ").toLowerCase();
      return (status === "All" || p.status === status) && (!query || text.includes(query));
    }).sort((a,b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    projectGrid.replaceChildren(); visible.forEach((p) => projectGrid.append(renderCard(p)));
    emptyState.hidden = projects.length > 0;
    if (projects.length && !visible.length) projectGrid.append(el("div","vault-no-results","No projects match this search or status filter."));
  }
  async function refresh() { projects = await getAll(); render(); }
  window.SIDECRAFT_VAULT_REFRESH = refresh;
  function resetForm() {
    form.reset(); editingId = null; existingFiles = [];
    $("vault-form-title").textContent = "New project"; $("vault-save").textContent = "Save project ↗";
    $("vault-existing-files").replaceChildren();
    formStatus.textContent = "Files are stored in this browser, not uploaded.";
  }
  function showForm() { form.hidden = false; $("vault-name").focus(); form.scrollIntoView({behavior:"smooth",block:"start"}); }
  function editProject(project) {
    resetForm(); editingId = project.id; existingFiles = (project.attachments || []).slice();
    $("vault-form-title").textContent = "Edit project"; $("vault-save").textContent = "Update project ↗";
    $("vault-name").value = project.name || ""; $("vault-description").value = project.description || "";
    $("vault-status").value = project.status || "Planning"; $("vault-priority").value = project.priority || "Normal";
    $("vault-due").value = project.dueDate || ""; $("vault-tags").value = (project.tags || []).join(", ");
    $("vault-links").value = (project.links || []).join("\n"); $("vault-notes").value = project.notes || "";
    renderExistingFiles(); showForm();
  }
  $("vault-new").addEventListener("click",() => {resetForm();showForm();});
  $("vault-empty-add").addEventListener("click",() => $("vault-new").click());
  $("vault-cancel").addEventListener("click",() => {resetForm();form.hidden=true;});
  $("vault-cancel-bottom").addEventListener("click",() => {resetForm();form.hidden=true;});

  form.addEventListener("submit",async(event) => {
    event.preventDefault();
    const selected = Array.from($("vault-files").files || []);
    if (existingFiles.length + selected.length > MAX_FILES) { formStatus.textContent = "A project can have up to " + MAX_FILES + " attachments."; return; }
    if (selected.some((file) => file.size > MAX_FILE_SIZE)) { formStatus.textContent = "Each attachment must be 10 MB or smaller."; return; }
    const now = new Date().toISOString(), old = projects.find((p) => p.id === editingId);
    const project = {
      id: editingId || makeId(), name: $("vault-name").value.trim(), description: $("vault-description").value.trim(),
      status: $("vault-status").value, priority: $("vault-priority").value, dueDate: $("vault-due").value,
      tags: $("vault-tags").value.split(",").map((x) => x.trim()).filter(Boolean),
      links: $("vault-links").value.split("\n").map((x) => x.trim()).filter(Boolean), notes: $("vault-notes").value.trim(),
      attachments: existingFiles.concat(selected.map((file) => ({id:makeId(),name:file.name,type:file.type||"application/octet-stream",size:file.size,blob:file}))),
      createdAt: old ? old.createdAt : now, updatedAt: now
    };
    $("vault-save").disabled = true; formStatus.textContent = "Saving project…";
    try {
      await saveProject(project); await refresh(); resetForm(); form.hidden = true; setMessage("Project saved on this device."); if (window.SIDECRAFT_VAULT_SYNC) window.SIDECRAFT_VAULT_SYNC.uploadAll();
    } catch (error) {
      formStatus.textContent = error && error.name === "QuotaExceededError" ? "Browser storage is full. Remove large attachments or old projects." : "Could not save: " + error.message;
    } finally { $("vault-save").disabled = false; }
  });
  $("vault-search").addEventListener("input",render); $("vault-filter").addEventListener("change",render);

  function blobToBase64(blob) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(reader.error || new Error("Could not read an attachment."));
      reader.readAsDataURL(blob);
    });
  }
  $("vault-export").addEventListener("click",async() => {
    try {
      setMessage("Preparing your backup…");
      const all = await getAll(), exported = [];
      for (const project of all) {
        const attachments = [];
        for (const file of project.attachments || []) {
          if (!file.blob) continue;
          attachments.push({id:file.id,name:file.name,type:file.type||file.blob.type,size:file.size||file.blob.size,data:await blobToBase64(file.blob)});
        }
        exported.push({...project,attachments});
      }
      const backup = {app:"BREVIMO Project Vault",version:1,exportedAt:new Date().toISOString(),projects:exported};
      const blob = new Blob([JSON.stringify(backup)],{type:"application/json"}), url = URL.createObjectURL(blob);
      const link = el("a"); link.href = url; link.download = "sidecraft-project-vault-backup-" + new Date().toISOString().slice(0,10) + ".json";
      document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setMessage("Backup exported. Keep the JSON file somewhere safe.");
    } catch (error) { setMessage("Backup could not be created: " + error.message,true); }
  });
  $("vault-import-trigger").addEventListener("click",() => $("vault-import-file").click());
  $("vault-import-file").addEventListener("change",async(event) => {
    const file = event.target.files && event.target.files[0]; if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      if (!["BREVIMO Project Vault", "SIDECRAFT Project Vault"].includes(backup.app) || backup.version !== 1 || !Array.isArray(backup.projects)) throw new Error("This is not a supported BREVIMO Project Vault backup.");
      if (!window.confirm("Import " + backup.projects.length + " project(s)? Matching project IDs will be replaced.")) return;
      let count = 0;
      for (const source of backup.projects) {
        const attachments = [];
        for (const f of source.attachments || []) {
          const binary = atob(f.data || ""), bytes = Uint8Array.from(binary,(ch) => ch.charCodeAt(0));
          attachments.push({id:f.id||makeId(),name:f.name||"attachment",type:f.type||"application/octet-stream",size:f.size||bytes.byteLength,blob:new Blob([bytes],{type:f.type||"application/octet-stream"})});
        }
        await saveProject({
          ...source,id:source.id||makeId(),name:String(source.name||"Untitled project").slice(0,120),
          status:["Planning","In Progress","On Hold","Completed"].includes(source.status)?source.status:"Planning",
          priority:["Low","Normal","High"].includes(source.priority)?source.priority:"Normal",attachments
        });
        count++;
      }
      await refresh(); setMessage(count + " project(s) imported into this browser.");
    } catch (error) { setMessage("Import failed: " + error.message,true); }
    finally { event.target.value = ""; }
  });
  (async() => {
    try { await refresh(); }
    catch (error) {
      setMessage("Project Vault could not start: " + error.message,true);
      emptyState.hidden = false;
      emptyState.querySelector("p").textContent = "Enable site storage for this browser, then reload this page.";
    }
  })();
});