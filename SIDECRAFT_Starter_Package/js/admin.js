document.addEventListener("DOMContentLoaded", () => {
  const cfg = window.SIDECRAFT_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const loginView = $("login-view"), recoveryView = $("recovery-view"), dashboard = $("dashboard-view");
  const loginMessage = $("login-message"), globalMessage = $("admin-global-message");
  let sb = null, adminUser = null, noteEditingId = null, projectEditingId = null;
  let notesCache = [], projectsCache = [], feedbackCache = [], linksCache = [], linkEditingId = null;
  let profilesCache = [], selectedProfileId = null;

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }
  function showMessage(target, text, isError) {
    target.textContent = text || "";
    target.classList.toggle("is-error", Boolean(isError));
  }
  function showLogin(message) {
    dashboard.hidden = true; recoveryView.hidden = true; loginView.hidden = false;
    if (message) showMessage(loginMessage, message, false);
  }
  function showRecovery() {
    loginView.hidden = true; dashboard.hidden = true; recoveryView.hidden = false;
    $("new-password").focus();
  }
  function showDashboard(user) {
    adminUser = user;
    loginView.hidden = true; recoveryView.hidden = true; dashboard.hidden = false;
    $("admin-user-email").textContent = user.email || "Authorised admin";
    $("admin-page-title").textContent = "Overview";
    showMessage(globalMessage, "", false);
  }
  function safeWebUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value, location.origin);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch (_) { return null; }
  }

  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) {
    showLogin("Supabase is not configured. Check js/config.js.");
    return;
  }

  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  async function verifyAdmin() {
    const { data, error } = await sb.auth.getUser();
    if (error) throw error;
    const user = data && data.user;
    if (!user) { showLogin(); return false; }
    const { data: profile, error: profileError } = await sb
      .from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.is_admin !== true) {
      await sb.auth.signOut({ scope: "local" });
      showLogin("This account is not authorised for Admin Desk. Ask the project owner to grant admin access.");
      return false;
    }
    showDashboard(user);
    return true;
  }

  function setActiveView(name) {
    document.querySelectorAll(".admin-nav-item").forEach((button) => {
      button.classList.toggle("active", button.dataset.view === name);
    });
    document.querySelectorAll("[data-view-panel]").forEach((panel) => {
      const active = panel.dataset.viewPanel === name;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
    const title = document.querySelector('.admin-nav-item[data-view="' + name + '"]');
    $("admin-page-title").textContent = title ? title.textContent.trim() : "Overview";
    if (name === "website") loadWebsiteSettings();
    if (name === "notes") loadNotes();
    if (name === "projects") loadProjects();
    if (name === "links") loadLinks();
    if (name === "profiles") loadProfiles();
    if (name === "analytics") loadAnalytics(Number($("analytics-period").value));
    if (name === "inbox") loadFeedback();
  }
  document.querySelectorAll(".admin-nav-item").forEach((button) => {
    button.addEventListener("click", () => setActiveView(button.dataset.view));
  });
  document.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => setActiveView(button.dataset.go));
  });

  // Admin AI: authenticated, server-authorised, read-only public-page inspector.
  const adminAiForm = $("admin-ai-form");
  if (adminAiForm) {
    const adminAiLog = $("admin-ai-log");
    const adminAiInput = $("admin-ai-input");
    const adminAiSend = $("admin-ai-send");
    const adminAiStatus = $("admin-ai-status");
    const adminAiPage = $("admin-ai-page");
    const adminAiQuick = $("admin-ai-quick");
    let adminAiMessages = [];
    let adminAiBusy = false;

    function adminAiAddMessage(text, role, isError) {
      const wrapper = node("div", "admin-ai-message-wrap");
      const item = node("div", "admin-ai-message " + (isError ? "error" : role === "user" ? "user" : "assistant"), text);
      wrapper.append(item);
      if (role === "assistant" && !isError) {
        const actions = node("div", "admin-ai-message-actions");
        const copy = node("button", "admin-inline-link", "Copy answer");
        copy.type = "button";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(text);
            copy.textContent = "Copied ✓";
          } catch (_) {
            copy.textContent = "Select and copy";
          }
        });
        actions.append(copy);
        wrapper.append(actions);
      }
      adminAiLog.append(wrapper);
      adminAiLog.scrollTop = adminAiLog.scrollHeight;
      return wrapper;
    }

    function adminAiSetBusy(value) {
      adminAiBusy = value;
      adminAiSend.disabled = value;
      adminAiInput.disabled = value;
      adminAiPage.disabled = value;
      adminAiSend.textContent = value ? "Inspecting…" : "Inspect with Admin AI ↗";
    }

    async function adminAiAsk(question) {
      const clean = String(question || "").trim();
      if (!clean || adminAiBusy) return;
      if (clean.length > 1800) {
        showMessage(adminAiStatus, "Keep your question under 1,800 characters.", true);
        return;
      }
      if (adminAiMessages.length >= 8) {
        showMessage(adminAiStatus, "This chat reached its limit. Start a new chat to continue.", true);
        return;
      }

      adminAiMessages.push({ role: "user", text: clean });
      adminAiAddMessage(clean, "user", false);
      adminAiInput.value = "";
      if (adminAiQuick) adminAiQuick.hidden = true;
      showMessage(adminAiStatus, "Verifying your Admin session and inspecting the selected public page…", false);
      adminAiSetBusy(true);
      const aiController = new AbortController();
      const aiTimeout = window.setTimeout(() => aiController.abort(), 25000);

      try {
        const { data: sessionData, error: sessionError } = await sb.auth.getSession();
        if (sessionError) throw sessionError;
        const token = sessionData?.session?.access_token;
        if (!token) throw new Error("Your Admin session has expired. Sign in again.");

        const result = await fetch("/api/admin-ai", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": "Bearer " + token
          },
          body: JSON.stringify({
            page: adminAiPage.value,
            messages: adminAiMessages
          }),
          signal: aiController.signal
        });
        const data = await result.json().catch(() => ({}));
        if (!result.ok || !data.answer) throw new Error(data.error || "Admin AI could not inspect this page.");
        adminAiMessages.push({ role: "model", text: data.answer });
        const exportButton = $("admin-ai-export");
        if (exportButton) exportButton.disabled = false;
        adminAiAddMessage(data.answer, "assistant", false);
        const inspectedCount = Array.isArray(data.inspectedPages) ? data.inspectedPages.length : 1;
        const inspectedLabel = data.inspectionScope === "full-public-site-text-audit" ? "full public website (" + inspectedCount + " pages)" : (data.inspectedPage || "the selected page");
        showMessage(adminAiStatus, "Inspected " + inspectedLabel + ". Text-only, read-only suggestions.", false);
        if (adminAiMessages.length >= 8) {
          showMessage(adminAiStatus, "Chat limit reached. Start a new chat to continue.", false);
        }
      } catch (error) {
        adminAiMessages.pop();
        const message = error.name === "AbortError" ? "Admin AI timed out after 25 seconds. Please retry." : (error.message || "Admin AI is temporarily unavailable.");
        const errorWrap = adminAiAddMessage(message, "assistant", true);
        const retry = node("button", "admin-inline-link", "Retry");
        retry.type = "button";
        retry.style.minHeight = "44px";
        retry.addEventListener("click", () => { errorWrap.remove(); adminAiAsk(clean); });
        errorWrap.append(retry);
        showMessage(adminAiStatus, "No website changes were made. Retry the question or start a new chat.", true);
      } finally {
        window.clearTimeout(aiTimeout);
        adminAiSetBusy(false);
        adminAiInput.focus();
      }
    }

    adminAiForm.addEventListener("submit", (event) => {
      event.preventDefault();
      adminAiAsk(adminAiInput.value);
    });

    adminAiQuick?.querySelectorAll("button").forEach((button, index) => {
      button.addEventListener("click", () => {
        if (index === 0) {
          if (adminAiPage.value !== "all-public" && adminAiMessages.length) {
            resetAdminAiChat("Starting a fresh full-site audit with the correct inspection scope.");
          }
          adminAiPage.value = "all-public";
        }
        adminAiAsk(button.textContent);
      });
    });

    function resetAdminAiChat(statusText) {
      if (adminAiBusy) return;
      adminAiMessages = [];
      adminAiLog.replaceChildren();
      adminAiAddMessage("New Admin AI chat started. Choose a public page or the full-site audit and ask what you would like inspected.", "assistant", false);
      if (adminAiQuick) adminAiQuick.hidden = false;
      showMessage(adminAiStatus, statusText || "Previous chat cleared from this browser session.", false);
      adminAiInput.value = "";
      const exportButton = $("admin-ai-export");
      if (exportButton) exportButton.disabled = true;
      adminAiInput.focus();
    }
    $("admin-ai-reset")?.addEventListener("click", () => resetAdminAiChat());
    adminAiPage.addEventListener("change", () => {
      if (adminAiMessages.length) resetAdminAiChat("Inspection scope changed. Start a fresh chat so findings use the correct page context.");
    });
    $("admin-ai-export")?.addEventListener("click", () => {
      const button = $("admin-ai-export");
      if (!adminAiMessages.some(message => message.role === "model")) {
        showMessage(adminAiStatus, "There is no AI report to export yet.", true);
        return;
      }
      const scope = adminAiPage.options[adminAiPage.selectedIndex]?.text || adminAiPage.value;
      const report = [
        "SIDECRAFT ADMIN AI — READ-ONLY INSPECTION NOTES",
        "Scope: " + scope,
        "Exported: " + new Date().toLocaleString(),
        "This report contains chat text and recommendations only. No website changes were made.",
        "",
        ...adminAiMessages.map(message => (message.role === "user" ? "ADMIN QUESTION" : "ADMIN AI FINDINGS") + "\\n" + message.text + "\\n")
      ].join("\\n");
      const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "sidecraft-admin-ai-report.txt";
      link.click();
      URL.revokeObjectURL(url);
      showMessage(adminAiStatus, "Read-only inspection notes exported to this device.", false);
    });
  }

  function resetNoteForm() {
    noteEditingId = null;
    $("note-form").reset();
    $("note-form-title").textContent = "Create a note";
    $("note-save").textContent = "Save note ↗";
    $("note-cancel").hidden = true;
  }
  function renderNotes() {
    const list = $("notes-list"); list.replaceChildren();
    $("notes-count").textContent = notesCache.length;
    if (!notesCache.length) { list.append(node("p", "admin-empty-copy", "No private notes yet. Add your first note.")); return; }
    notesCache.forEach((note) => {
      const card = node("article", "admin-record");
      const header = node("div", "admin-record-heading");
      header.append(node("h4", "", note.title), node("small", "", "Updated " + new Date(note.updated_at || note.created_at).toLocaleString()));
      const body = node("p", "admin-record-body", note.content);
      const actions = node("div", "admin-record-actions");
      const edit = node("button", "admin-inline-link", "Edit");
      const remove = node("button", "admin-inline-link danger", "Delete");
      edit.type = remove.type = "button";
      edit.addEventListener("click", () => {
        noteEditingId = note.id;
        $("note-title").value = note.title;
        $("note-content").value = note.content;
        $("note-form-title").textContent = "Edit note";
        $("note-save").textContent = "Update note ↗";
        $("note-cancel").hidden = false;
        $("note-form").scrollIntoView({ behavior: "smooth", block: "start" });
        $("note-title").focus();
      });
      remove.addEventListener("click", async () => {
        if (!confirm("Delete this private note? This cannot be undone.")) return;
        const { error } = await sb.from("private_notes").delete().eq("id", note.id);
        if (error) { showMessage($("notes-status"), "Delete failed: " + error.message, true); return; }
        if (noteEditingId === note.id) resetNoteForm();
        await loadNotes();
        showMessage($("notes-status"), "Note deleted.", false);
      });
      actions.append(edit, remove); card.append(header, body, actions); list.append(card);
    });
  }
  async function loadNotes() {
    showMessage($("notes-status"), "Loading private notes…", false);
    const { data, error } = await sb.from("private_notes")
      .select("id,title,content,created_at,updated_at")
      .order("updated_at", { ascending: false }).limit(200);
    if (error) { showMessage($("notes-status"), "Could not load notes: " + error.message, true); return; }
    notesCache = data || []; renderNotes();
    showMessage($("notes-status"), notesCache.length + " saved private note(s).", false);
    return notesCache;
  }
  $("note-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = $("note-title").value.trim(), content = $("note-content").value.trim();
    if (!title || !content) return;
    $("note-save").disabled = true;
    showMessage($("notes-status"), "Saving note…", false);
    const values = { title, content, updated_at: new Date().toISOString() };
    const result = noteEditingId
      ? await sb.from("private_notes").update(values).eq("id", noteEditingId)
      : await sb.from("private_notes").insert(values);
    $("note-save").disabled = false;
    if (result.error) { showMessage($("notes-status"), "Save failed: " + result.error.message, true); return; }
    resetNoteForm(); await loadNotes(); showMessage($("notes-status"), "Note saved successfully.", false);
  });
  $("note-cancel").addEventListener("click", resetNoteForm);

  function resetProjectForm() {
    projectEditingId = null; $("project-form").reset();
    $("project-order").value = "10"; $("project-published").checked = true;
    $("project-form-title").textContent = "Add a project";
    $("project-save").textContent = "Save project ↗";
    $("project-cancel").hidden = true;
  }
  function renderProjects() {
    const list = $("projects-list"); list.replaceChildren();
    $("projects-count").textContent = projectsCache.length;
    $("stat-projects").textContent = projectsCache.length;
    if (!projectsCache.length) { list.append(node("p", "admin-empty-copy", "No showcase projects saved yet.")); return; }
    projectsCache.forEach((project) => {
      const card = node("article", "admin-record");
      const header = node("div", "admin-record-heading");
      const labels = node("div", "admin-project-labels");
      labels.append(node("span", "admin-pill", project.is_published ? "Published" : "Draft"));
      labels.append(node("span", "admin-pill subtle", project.status || "In progress"));
      header.append(node("h4", "", project.title), labels);
      card.append(header, node("p", "admin-record-body", project.description));
      if (project.category) card.append(node("small", "admin-record-meta", project.category));
      const actions = node("div", "admin-record-actions");
      const edit = node("button", "admin-inline-link", "Edit");
      const remove = node("button", "admin-inline-link danger", "Delete");
      edit.type = remove.type = "button";
      edit.addEventListener("click", () => {
        projectEditingId = project.id;
        $("project-title").value = project.title || "";
        $("project-category").value = project.category || "";
        $("project-description").value = project.description || "";
        $("project-url").value = project.project_url || "";
        $("project-status").value = project.status || "In progress";
        $("project-order").value = project.sort_order ?? 10;
        $("project-published").checked = project.is_published === true;
        $("project-form-title").textContent = "Edit project";
        $("project-save").textContent = "Update project ↗";
        $("project-cancel").hidden = false;
        $("project-form").scrollIntoView({ behavior: "smooth", block: "start" });
        $("project-title").focus();
      });
      remove.addEventListener("click", async () => {
        if (!confirm('Delete project "' + project.title + '"?')) return;
        const { error } = await sb.from("site_projects").delete().eq("id", project.id);
        if (error) { showMessage($("projects-status"), "Delete failed: " + error.message, true); return; }
        await loadProjects(); showMessage($("projects-status"), "Project deleted.", false);
      });
      actions.append(edit, remove); card.append(actions); list.append(card);
    });
  }
  async function loadProjects() {
    showMessage($("projects-status"), "Loading projects…", false);
    const { data, error } = await sb.from("site_projects").select("*")
      .order("sort_order", { ascending: true }).order("created_at", { ascending: false }).limit(300);
    if (error) { showMessage($("projects-status"), "Could not load projects: " + error.message + ". Run SUPABASE_ADMIN_DESK_SETUP.sql first.", true); return; }
    projectsCache = data || []; renderProjects();
    showMessage($("projects-status"), projectsCache.length + " project record(s).", false);
    return projectsCache;
  }
  $("project-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = $("project-title").value.trim(), description = $("project-description").value.trim();
    const rawUrl = $("project-url").value.trim();
    if (rawUrl && !safeWebUrl(rawUrl)) { showMessage($("projects-status"), "Project link must be a valid HTTP or HTTPS URL.", true); return; }
    if (!title || !description) return;
    const values = {
      title, category: $("project-category").value.trim() || "Project", description,
      project_url: rawUrl, status: $("project-status").value,
      sort_order: Math.max(0, Math.min(9999, Number($("project-order").value) || 0)),
      is_published: $("project-published").checked, updated_at: new Date().toISOString()
    };
    $("project-save").disabled = true; showMessage($("projects-status"), "Saving project…", false);
    const result = projectEditingId
      ? await sb.from("site_projects").update(values).eq("id", projectEditingId)
      : await sb.from("site_projects").insert(values);
    $("project-save").disabled = false;
    if (result.error) { showMessage($("projects-status"), "Save failed: " + result.error.message, true); return; }
    resetProjectForm(); await loadProjects(); showMessage($("projects-status"), "Project saved successfully.", false);
  });
  $("project-cancel").addEventListener("click", resetProjectForm);

  function applySettingsForm(settings) {
    $("setting-announcement-enabled").checked = settings.announcement_enabled === true;
    $("setting-announcement-text").value = settings.announcement_text || "";
    $("setting-hero-line-one").value = settings.hero_line_one || "Ideas deserve";
    $("setting-hero-line-two").value = settings.hero_line_two || "good craft.";
    $("setting-hero-subtitle").value = settings.hero_subtitle || "";
    $("setting-cta-label").value = settings.hero_cta_label || "Explore the toolkit";
    $("setting-cta-url").value = settings.hero_cta_url || "/tools.html";
  }
  async function loadWebsiteSettings() {
    showMessage($("settings-status"), "Loading website settings…", false);
    const { data, error } = await sb.from("site_settings").select("*").eq("id", 1).maybeSingle();
    if (error) { showMessage($("settings-status"), "Settings unavailable: " + error.message + ". Run SUPABASE_ADMIN_DESK_SETUP.sql first.", true); return; }
    if (data) applySettingsForm(data);
    else showMessage($("settings-status"), "Settings row is missing. Run the Admin Desk SQL setup.", true);
  }
  $("website-settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const url = $("setting-cta-url").value.trim();
    if (!(url.startsWith("/") || safeWebUrl(url))) {
      showMessage($("settings-status"), "Button destination must be a site path starting with / or a valid HTTPS/HTTP URL.", true); return;
    }
    const values = {
      announcement_enabled: $("setting-announcement-enabled").checked,
      announcement_text: $("setting-announcement-text").value.trim(),
      hero_line_one: $("setting-hero-line-one").value.trim(),
      hero_line_two: $("setting-hero-line-two").value.trim(),
      hero_subtitle: $("setting-hero-subtitle").value.trim(),
      hero_cta_label: $("setting-cta-label").value.trim(),
      hero_cta_url: url,
      updated_by: adminUser.id,
      updated_at: new Date().toISOString()
    };
    $("settings-save").disabled = true; showMessage($("settings-status"), "Publishing website settings…", false);
    const { error } = await sb.from("site_settings").update(values).eq("id", 1);
    $("settings-save").disabled = false;
    if (error) { showMessage($("settings-status"), "Could not save settings: " + error.message, true); return; }
    showMessage($("settings-status"), "Website settings saved. Refresh the homepage to see the changes.", false);
    showMessage(globalMessage, "Website settings saved successfully.", false);
  });

  function resetLinkForm() {
    linkEditingId = null; $("link-form").reset();
    $("link-category").value = "Useful"; $("link-order").value = "10"; $("link-published").checked = true;
    $("link-form-title").textContent = "Add a useful link"; $("link-save").textContent = "Save useful link ↗"; $("link-cancel").hidden = true;
  }
  function renderLinks() {
    const list = $("links-list"); list.replaceChildren(); $("links-count").textContent = linksCache.length;
    if (!linksCache.length) { list.append(node("p","admin-empty-copy","No useful links saved yet. Add the first resource.")); return; }
    linksCache.forEach((item) => {
      const card=node("article","admin-record admin-link-record");
      if(item.thumbnail_url){const image=node("img","admin-link-thumb");image.src=item.thumbnail_url;image.alt="";image.loading="lazy";image.onerror=()=>image.remove();card.append(image);}
      const head=node("div","admin-record-heading");head.append(node("h4","",item.title),node("small","",item.is_published?"Published":"Hidden"));
      card.append(head,node("p","admin-record-body",item.description||""),node("small","admin-record-meta",item.category+" · "+item.url));
      const actions=node("div","admin-record-actions"),edit=node("button","admin-inline-link","Edit"),remove=node("button","admin-inline-link danger","Delete");edit.type=remove.type="button";
      edit.addEventListener("click",()=>{linkEditingId=item.id;$("link-title").value=item.title;$("link-description").value=item.description||"";$("link-url").value=item.url;$("link-thumbnail").value=item.thumbnail_url||"";$("link-category").value=item.category||"Useful";$("link-order").value=item.sort_order??10;$("link-published").checked=item.is_published===true;$("link-form-title").textContent="Edit useful link";if(item.thumbnail_url){$("link-thumbnail-preview").src=item.thumbnail_url;$("link-thumbnail-preview").hidden=false;}else{$("link-thumbnail-preview").hidden=true;}$("link-save").textContent="Update useful link ↗";$("link-cancel").hidden=false;$("link-form").scrollIntoView({behavior:"smooth",block:"start"});});
      remove.addEventListener("click",async()=>{if(!confirm('Delete "'+item.title+'" from useful links?'))return;const {error}=await sb.from("useful_links").delete().eq("id",item.id);if(error){showMessage($("links-status"),"Delete failed: "+error.message,true);return;}await loadLinks();showMessage($("links-status"),"Link deleted.",false);});
      actions.append(edit,remove);card.append(actions);list.append(card);
    });
  }
  async function loadLinks() {
    showMessage($("links-status"),"Loading useful links…",false);
    const {data,error}=await sb.from("useful_links").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false}).limit(300);
    if(error){showMessage($("links-status"),"Could not load links: "+error.message,true);return;}
    linksCache=data||[];renderLinks();showMessage($("links-status"),linksCache.length+" resource link(s).",false);
  }

  $("link-thumbnail-file").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const allowed = ["image/jpeg","image/png","image/webp","image/avif"];
    if (!allowed.includes(file.type)) { showMessage($("links-status"),"Choose a JPG, PNG, WEBP or AVIF image.",true); event.target.value=""; return; }
    if (file.size > 5 * 1024 * 1024) { showMessage($("links-status"),"Image is larger than 5 MB. Choose a smaller file.",true); event.target.value=""; return; }
    const button = event.target.closest(".admin-upload-box").querySelector("label.btn");
    button.style.pointerEvents="none"; button.style.opacity=".55";
    showMessage($("links-status"),"Optimising and uploading thumbnail…",false);
    try {
      let blob = file;
      if (window.createImageBitmap) {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d", { alpha: false });
        context.imageSmoothingEnabled = true; context.imageSmoothingQuality = "high";
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
        blob = await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Image optimization failed.")),"image/webp",0.88));
      }
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : blob.type === "image/avif" ? "avif" : "jpg";
      const path = "links/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now()+"-"+Math.random().toString(36).slice(2)) + "." + ext;
      const { error } = await sb.storage.from("useful-link-thumbnails").upload(path,blob,{contentType:blob.type || file.type,cacheControl:"31536000",upsert:false});
      if(error) throw error;
      const { data } = sb.storage.from("useful-link-thumbnails").getPublicUrl(path);
      $("link-thumbnail").value = data.publicUrl;
      const preview = $("link-thumbnail-preview"); preview.src = data.publicUrl; preview.hidden = false;
      showMessage($("links-status"),"Thumbnail uploaded. Save the useful link to publish this image.",false);
    } catch(error) {
      showMessage($("links-status"),"Thumbnail upload failed: "+(error.message||"Check Storage permissions and try again."),true);
    } finally { button.style.pointerEvents=""; button.style.opacity=""; event.target.value=""; }
  });
  $("link-thumbnail").addEventListener("change",()=>{const value=$("link-thumbnail").value.trim(),preview=$("link-thumbnail-preview");if(safeWebUrl(value)){preview.src=value;preview.hidden=false;}else{preview.hidden=true;}});

  $("link-form").addEventListener("submit",async(event)=>{
    event.preventDefault();const title=$("link-title").value.trim(),description=$("link-description").value.trim(),url=$("link-url").value.trim(),thumbnail=$("link-thumbnail").value.trim();
    if(!title||!safeWebUrl(url)){showMessage($("links-status"),"Enter a title and a valid HTTP/HTTPS website URL.",true);return;}
    if(thumbnail&&!safeWebUrl(thumbnail)){showMessage($("links-status"),"Thumbnail must be a valid HTTP/HTTPS image URL.",true);return;}
    const values={title,description,url,thumbnail_url:thumbnail,category:$("link-category").value.trim()||"Useful",sort_order:Math.max(0,Math.min(9999,Number($("link-order").value)||0)),is_published:$("link-published").checked,updated_at:new Date().toISOString()};
    $("link-save").disabled=true;showMessage($("links-status"),"Saving link…",false);
    const result=linkEditingId?await sb.from("useful_links").update(values).eq("id",linkEditingId):await sb.from("useful_links").insert(values);
    $("link-save").disabled=false;if(result.error){showMessage($("links-status"),"Save failed: "+result.error.message,true);return;}
    resetLinkForm();await loadLinks();showMessage($("links-status"),"Useful link saved. Public homepage will show it if published.",false);
  });
  $("link-cancel").addEventListener("click",resetLinkForm);

  function profileInitials(name) {
    return String(name || "S").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase() || "S";
  }
  function appendProfileFact(container, label, value, href) {
    const fact = node("div", "admin-profile-fact");
    fact.append(node("span", "", label));
    if (href) {
      const link = node("a", "", value || href);
      link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
      fact.append(link);
    } else {
      fact.append(node("b", label === "About" ? "admin-profile-bio" : "", value || "Not provided"));
    }
    container.append(fact);
  }
  function renderProfileDetail(profile) {
    const panel = $("profile-detail");
    panel.replaceChildren();
    const heading = node("div", "admin-card-heading");
    heading.append(node("div", "", ""));
    heading.firstChild.append(node("span", "mini-label", "PROFILE DETAILS"), node("h3", "", "Member profile"));
    panel.append(heading);
    if (!profile) {
      panel.append(node("p", "admin-empty-copy", "Select a profile from the list to inspect its saved details."));
      return;
    }
    const head = node("div", "admin-profile-detail-head");
    const avatar = node("div", "admin-profile-avatar", profileInitials(profile.display_name || profile.username || profile.email));
    const safeAvatar = safeWebUrl(profile.avatar_url);
    if (safeAvatar) {
      const image = node("img"); image.src = safeAvatar; image.alt = ""; image.referrerPolicy = "no-referrer";
      image.onerror = () => image.remove(); avatar.replaceChildren(image);
    }
    const identity = node("div");
    identity.append(node("h3", "", profile.display_name || "SIDECRAFT member"));
    identity.append(node("p", "", profile.email || "No email on file"));
    identity.append(node("span", "admin-pill" + (profile.is_admin ? "" : " subtle"), profile.is_admin ? "Administrator" : "Member"));
    head.append(avatar, identity); panel.append(head);
    const facts = node("div", "admin-profile-facts");
    appendProfileFact(facts, "Username", profile.username ? "@" + profile.username : "");
    appendProfileFact(facts, "Profession", profile.job_title);
    appendProfileFact(facts, "Location", profile.location);
    appendProfileFact(facts, "Website", profile.website, safeWebUrl(profile.website));
    appendProfileFact(facts, "About", profile.bio);
    appendProfileFact(facts, "Joined", profile.created_at ? new Date(profile.created_at).toLocaleString() : "Not available");
    appendProfileFact(facts, "Last successful sign-in", profile.last_sign_in_at ? new Date(profile.last_sign_in_at).toLocaleString() : "No sign-in record yet");
    appendProfileFact(facts, "Last profile update", profile.updated_at ? new Date(profile.updated_at).toLocaleString() : "Not available");
    panel.append(facts);
  }
  function renderProfiles() {
    const list = $("profiles-list");
    const query = ($("profiles-search").value || "").trim().toLowerCase();
    const rows = profilesCache.filter(profile =>
      [profile.display_name, profile.username, profile.email, profile.location, profile.job_title]
        .some(value => String(value || "").toLowerCase().includes(query))
    );
    list.replaceChildren();
    $("profiles-count").textContent = rows.length.toLocaleString();
    if (!rows.length) {
      list.append(node("p", "admin-empty-copy", query ? "No profiles match this search." : "No member profiles have been created yet."));
      renderProfileDetail(null);
      return;
    }
    if (!rows.some(profile => profile.id === selectedProfileId)) selectedProfileId = rows[0].id;
    rows.forEach(profile => {
      const item = node("article", "admin-profile-row");
      const avatar = node("div", "admin-profile-avatar", profileInitials(profile.display_name || profile.username || profile.email));
      const safeAvatar = safeWebUrl(profile.avatar_url);
      if (safeAvatar) {
        const image = node("img"); image.src = safeAvatar; image.alt = ""; image.referrerPolicy = "no-referrer";
        image.onerror = () => image.remove(); avatar.replaceChildren(image);
      }
      const main = node("div", "admin-profile-main");
      main.append(node("b", "", profile.display_name || "SIDECRAFT member"));
      main.append(node("small", "", (profile.username ? "@" + profile.username + " · " : "") + (profile.email || "No email")));
      main.append(node("small", "", "Last sign-in · " + (profile.last_sign_in_at ? new Date(profile.last_sign_in_at).toLocaleString() : "Not recorded yet")));
      main.append(node("span", "admin-pill" + (profile.is_admin ? "" : " subtle"), profile.is_admin ? "Admin" : "Member"));
      const view = node("button", "admin-inline-link", profile.id === selectedProfileId ? "Viewing" : "View profile");
      view.type = "button";
      view.addEventListener("click", () => { selectedProfileId = profile.id; renderProfiles(); });
      item.append(avatar, main, view);
      if (profile.id === selectedProfileId) item.style.borderColor = "#9aa88d";
      list.append(item);
    });
    renderProfileDetail(profilesCache.find(profile => profile.id === selectedProfileId));
  }
  async function loadProfiles() {
    showMessage($("profiles-status"), "Loading member profiles…", false);
    const { data, error } = await sb.from("profiles")
      .select("id,email,display_name,username,avatar_url,bio,website,location,job_title,is_admin,created_at,updated_at,last_sign_in_at")
      .order("created_at", { ascending: false }).limit(1000);
    if (error) {
      showMessage($("profiles-status"), "Profiles could not be loaded: " + error.message, true);
      $("profiles-list").replaceChildren(node("p", "admin-empty-copy", "The profile directory is unavailable. Check the profile table permissions and Admin Desk SQL setup."));
      return;
    }
    profilesCache = data || [];
    $("stat-users").textContent = profilesCache.length.toLocaleString();
    if (!selectedProfileId && profilesCache.length) selectedProfileId = profilesCache[0].id;
    renderProfiles();
    showMessage($("profiles-status"), profilesCache.length.toLocaleString() + " registered profile(s). Only authorised administrators can access this directory.");
  }
  $("profiles-search").addEventListener("input", renderProfiles);
  $("profiles-export").addEventListener("click", () => {
    if (!profilesCache.length) { showMessage($("profiles-status"), "There are no profiles to export.", true); return; }
    const columns = ["display_name","username","email","job_title","location","website","bio","is_admin","created_at","last_sign_in_at"];
    const csvCell = value => {
      let textValue = String(value ?? "");
      if (/^[=+@-]/.test(textValue)) textValue = "'" + textValue;
      return '"' + textValue.replace(/"/g, '""') + '"';
    };
    const csv = [columns.join(","), ...profilesCache.map(profile => columns.map(key => csvCell(profile[key])).join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = node("a"); link.href = url; link.download = "sidecraft-member-profiles.csv";
    document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    showMessage($("profiles-status"), "Member profile CSV exported to your device.");
  });

  async function getAnalytics(days) {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    return sb.from("site_analytics").select("session_id,page_path,created_at")
      .gte("created_at", since).order("created_at", { ascending: true }).limit(5000);
  }
  function drawAnalytics(rows, days) {
    const counts = new Map(), daily = new Map(), sessions = new Set();
    rows.forEach((row) => {
      counts.set(row.page_path, (counts.get(row.page_path) || 0) + 1);
      sessions.add(row.session_id);
      const day = new Date(row.created_at).toISOString().slice(0, 10);
      daily.set(day, (daily.get(day) || 0) + 1);
    });
    $("analytics-views").textContent = rows.length.toLocaleString();
    $("analytics-sessions").textContent = sessions.size.toLocaleString();
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    $("analytics-top-page").textContent = top ? top[0] : "—";
    const pages = $("analytics-pages"); pages.replaceChildren();
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (!sorted.length) pages.append(node("p", "admin-empty-copy", "No page views recorded in this period yet."));
    sorted.forEach(([path, count]) => {
      const row = node("div", "admin-page-row");
      row.append(node("span", "", path), node("b", "", count.toLocaleString()));
      pages.append(row);
    });
    const chart = $("analytics-chart"); chart.replaceChildren();
    const max = Math.max(1, ...daily.values());
    const today = new Date(); const bars = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = date.toISOString().slice(0, 10);
      bars.push({ key, count: daily.get(key) || 0, label: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) });
    }
    if (days === 30) {
      const grouped = [];
      for (let i = 0; i < bars.length; i += 3) grouped.push({
        label: bars[i].label,
        count: bars.slice(i, i + 3).reduce((sum, item) => sum + item.count, 0)
      });
      bars.splice(0, bars.length, ...grouped);
    }
    bars.forEach((item) => {
      const bar = node("div", "admin-chart-bar");
      const fill = node("span", "admin-chart-fill");
      fill.style.height = Math.max(3, item.count / max * 100) + "%";
      fill.title = item.count + " page view(s)";
      bar.append(fill, node("small", "", item.label));
      chart.append(bar);
    });
  }
  async function loadAnalytics(days) {
    showMessage($("analytics-status"), "Loading analytics…", false);
    const { data, error } = await getAnalytics(days);
    if (error) {
      $("analytics-views").textContent = $("analytics-sessions").textContent = "—";
      $("analytics-top-page").textContent = "Unavailable";
      showMessage($("analytics-status"), "Analytics table unavailable: " + error.message + ". Run SUPABASE_ADMIN_DESK_SETUP.sql first.", true);
      return;
    }
    drawAnalytics(data || [], days);
    showMessage($("analytics-status"), "Showing " + (data || []).length + " recorded page view(s) from the last " + days + " days.", false);
  }
  $("analytics-period").addEventListener("change", () => loadAnalytics(Number($("analytics-period").value)));
  $("analytics-refresh").addEventListener("click", () => loadAnalytics(Number($("analytics-period").value)));

  async function loadFeedback() {
    const { data, error } = await sb.from("feedback").select("id,message,email,created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) {
      $("feedback-list").replaceChildren(node("p", "admin-empty-copy", "Feedback unavailable: " + error.message));
      $("overview-feedback").textContent = "Feedback unavailable."; return;
    }
    feedbackCache = data || [];
    $("feedback-count").textContent = feedbackCache.length;
    $("stat-feedback").textContent = feedbackCache.length;
    const list = $("feedback-list"); list.replaceChildren();
    $("overview-feedback").replaceChildren();
    if (!feedbackCache.length) {
      list.append(node("p", "admin-empty-copy", "No visitor messages yet."));
      $("overview-feedback").append(node("p", "admin-empty-copy", "No recent feedback."));
      return;
    }
    feedbackCache.forEach((item, index) => {
      const card = node("article", "admin-record");
      const head = node("div", "admin-record-heading");
      head.append(node("h4", "", item.email || "Visitor"), node("small", "", new Date(item.created_at).toLocaleString()));
      card.append(head, node("p", "admin-record-body", item.message));
      list.append(card);
      if (index < 4) {
        const compact = node("div", "admin-compact-message");
        compact.append(node("b", "", item.email || "Visitor"), node("p", "", item.message));
        $("overview-feedback").append(compact);
      }
    });
  }

  async function loadOverview() {
    const results = await Promise.all([
      sb.from("private_notes").select("id", { count: "exact", head: true }),
      sb.from("site_projects").select("id", { count: "exact", head: true }),
      sb.from("feedback").select("id", { count: "exact", head: true }),
      sb.from("profiles").select("id", { count: "exact", head: true }),
      getAnalytics(7)
    ]);
    $("stat-notes").textContent = results[0].error ? "—" : (results[0].count ?? 0);
    $("stat-projects").textContent = results[1].error ? "—" : (results[1].count ?? 0);
    $("stat-feedback").textContent = results[2].error ? "—" : (results[2].count ?? 0);
    $("stat-users").textContent = results[3].error ? "—" : (results[3].count ?? 0);
    $("stat-views").textContent = results[4].error ? "—" : (results[4].data || []).length;
    await loadFeedback();
    if (results.some((item) => item.error)) showMessage(globalMessage, "Some dashboard counts are unavailable. Open the relevant section for details.", true);
  }
  async function refreshCurrentView() {
    showMessage(globalMessage, "Refreshing…", false);
    const active = document.querySelector(".admin-nav-item.active")?.dataset.view || "overview";
    if (active === "overview") await loadOverview();
    else if (active === "website") await loadWebsiteSettings();
    else if (active === "notes") await loadNotes();
    else if (active === "projects") await loadProjects();
    else if (active === "links") await loadLinks();
    else if (active === "profiles") await loadProfiles();
    else if (active === "analytics") await loadAnalytics(Number($("analytics-period").value));
    else if (active === "inbox") await loadFeedback();
    showMessage(globalMessage, "Dashboard refreshed.", false);
  }
  $("admin-refresh").addEventListener("click", refreshCurrentView);
  $("admin-signout").addEventListener("click", async () => {
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (error) { showMessage(globalMessage, "Sign out failed: " + error.message, true); return; }
    resetNoteForm(); resetProjectForm(); showLogin("You have signed out.");
  });

  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("login-submit"); button.disabled = true; button.textContent = "Checking access…";
    showMessage(loginMessage, "", false);
    const { error } = await sb.auth.signInWithPassword({
      email: $("admin-email").value.trim(),
      password: $("admin-password").value
    });
    button.disabled = false; button.innerHTML = "Sign in to Admin Desk <span>↗</span>";
    if (error) { showMessage(loginMessage, "Sign in failed: " + error.message, true); return; }
    try {
      const allowed = await verifyAdmin();
      if (allowed) { setActiveView("overview"); await loadOverview(); }
    } catch (error) {
      await sb.auth.signOut({ scope: "local" });
      showLogin("Could not verify admin access: " + error.message);
    }
  });
  $("forgot-password").addEventListener("click", async () => {
    const email = $("admin-email").value.trim();
    if (!email) { showMessage(loginMessage, "Enter your admin email first, then choose Forgot password.", true); return; }
    showMessage(loginMessage, "Sending password reset email…", false);
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/admin.html" });
    showMessage(loginMessage, error ? "Could not send reset email: " + error.message : "Password reset email sent. Open it on this device and follow the secure link.", Boolean(error));
  });
  sb.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") showRecovery();
  });
  $("recovery-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("new-password").value;
    if (password.length < 8 || password !== $("confirm-password").value) {
      showMessage($("recovery-message"), "Use at least 8 characters and make both passwords match.", true); return;
    }
    const { error } = await sb.auth.updateUser({ password });
    if (error) { showMessage($("recovery-message"), "Password update failed: " + error.message, true); return; }
    showMessage($("recovery-message"), "Password updated. Checking administrator access…", false);
    try {
      const allowed = await verifyAdmin();
      if (allowed) { setActiveView("overview"); await loadOverview(); }
    } catch (err) { showLogin("Password was updated, but admin verification failed: " + err.message); }
  });

  async function init() {
    try {
      const allowed = await verifyAdmin();
      if (allowed) { setActiveView("overview"); await loadOverview(); }
    } catch (error) { showLogin("Admin authentication could not be verified: " + error.message); }
  }
  init();
});