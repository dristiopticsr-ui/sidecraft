(() => {
  "use strict";

  const FILES_STORAGE_KEY = "sc_agent_project_files";
  const PROJECTS_STORAGE_KEY = "sc_agent_projects_v1";
  const ACTIVE_PROJECT_KEY = "sc_agent_active_project_v1";
  const CHAT_STORAGE_KEY = "sc_agent_chats_v1";
  const CHAT_ACTIVE_KEY = "sc_agent_active_chat_v1";
  const DEPLOYER_BASE = "https://sidecraft-agent-deployer.dristiopticsr.workers.dev";

  // DOM References
  const workspaceEl = document.getElementById("agent-workspace");
  const sidebarEl = document.getElementById("agent-sidebar");
  const drawerOpenBtn = document.getElementById("agent-drawer-open");
  const drawerCloseBtn = document.getElementById("agent-drawer-close");
  const drawerBackdrop = document.getElementById("agent-drawer-backdrop");

  const statusPill = document.getElementById("agent-status");
  const statusLabel = statusPill?.querySelector(".agent-status-label");
  const activeChatTitle = document.getElementById("agent-chat-title");
  const taskHint = document.getElementById("agent-task-hint");

  const projectListEl = document.getElementById("agent-project-list");
  const newProjectBtn = document.getElementById("agent-new-project");
  const historyListEl = document.getElementById("agent-history-list");
  const historyCountEl = document.getElementById("agent-history-count");
  const newChatBtn = document.getElementById("agent-new-chat");
  const topNewChatBtn = document.getElementById("agent-new-chat-top");

  const feedEl = document.getElementById("agent-feed");
  const startersEl = document.getElementById("agent-starters");
  const formEl = document.getElementById("agent-form");
  const inputEl = document.getElementById("agent-input");
  const sendBtn = document.getElementById("agent-send");
  const stopBtn = document.getElementById("agent-stop");
  const modelSelect = document.getElementById("agent-model-mode");
  const modelHintEl = document.getElementById("agent-model-hint");

  const filesBox = document.getElementById("agent-files");
  const fileCountEl = document.getElementById("agent-file-count");
  const mobileFileCountEl = document.getElementById("agent-mobile-file-count");
  const storageStatusEl = document.getElementById("agent-storage-status");
  const folderBtn = document.getElementById("agent-folder");
  const folderPanelBtn = document.getElementById("agent-folder-panel");
  const folderLabelEl = document.getElementById("agent-folder-label");
  const downloadBtn = document.getElementById("agent-download");
  const downloadPanelBtn = document.getElementById("agent-download-panel");

  const fileSelect = document.getElementById("agent-file-select");
  const editorEl = document.getElementById("agent-editor");
  const editorMetaEl = document.getElementById("agent-editor-meta");
  const editorDirtyDot = document.getElementById("agent-editor-dirty");
  const saveBtn = document.getElementById("agent-save");
  const fileDownloadBtn = document.getElementById("agent-file-download");

  const previewBtn = document.getElementById("agent-preview-run");
  const previewFrame = document.getElementById("agent-preview");
  const previewStatusEl = document.getElementById("agent-preview-status");

  const pipelineStateEl = document.getElementById("agent-pipeline-state");
  const pipelineLogEl = document.getElementById("agent-pipeline-log");
  const pipelineSummaryEl = document.getElementById("agent-pipeline-summary");
  const pipelineBtn = document.getElementById("agent-run-pipeline");
  const deployBtn = document.getElementById("agent-deploy-button");
  const projectNameInput = document.getElementById("agent-project-name");

  // State
  let projectFiles = {};
  let projects = [];
  let activeProjectId = "";
  let folder = null;
  let selectedPath = "";
  let hasUnsavedEditorChanges = false;
  let buildReady = false;
  let buildSnapshot = null;
  let pipelineBusy = false;
  let activeController = null;
  let isTaskRunning = false;

  if (modelSelect) {
    try {
      const savedModelMode = localStorage.getItem("sc_agent_model_mode");
      if (savedModelMode === "auto" || savedModelMode === "quality") modelSelect.value = savedModelMode;
    } catch (_) {}
    modelSelect.addEventListener("change", () => {
      try { localStorage.setItem("sc_agent_model_mode", modelSelect.value); } catch (_) {}
      updateModelHint(null);
    });
  }

  function updateModelHint(openrouterReady) {
    if (!modelHintEl || !modelSelect) return;
    if (modelSelect.value === "auto") modelHintEl.textContent = "Automatically selects an available model";
    else if (openrouterReady === true) modelHintEl.textContent = "GLM Latest Free selected · free endpoint";
    else if (openrouterReady === false) modelHintEl.textContent = "GLM unavailable · automatic backup model";
    else modelHintEl.textContent = "Large coding model · automatic fallback";
  }

  let history = [];
  let chatSessions = [];
  let activeChatId = "";
  let activeWorkTab = "files";

  // Helpers
  function sanitizeFilesMap(raw) {
    const clean = {};
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [path, value] of Object.entries(raw)) {
        if (
          typeof value === "string" &&
          path.length <= 180 &&
          !path.startsWith("/") &&
          !path.split("/").some((part) => !part || part === "." || part === "..")
        ) {
          clean[path] = value;
        }
      }
    }
    return clean;
  }

  function setStatus(text, state = "ready") {
    if (statusLabel) statusLabel.textContent = text;
    if (statusPill) statusPill.dataset.state = state;
  }

  function makeId(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function slugifyProjectName(value) {
    const clean = String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30);
    return clean || "my-website";
  }

  // Navigation: Desktop View Switcher, Workspace Tabs, Mobile Tabs, Mobile Drawer
  function setDesktopView(mode) {
    workspaceEl.dataset.desktopView = mode;
    document.querySelectorAll("[data-view-mode]").forEach((btn) => {
      const active = btn.dataset.viewMode === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function setWorkspaceTab(tab) {
    activeWorkTab = tab;
    document.querySelectorAll("[data-work-tab]").forEach((btn) => {
      const active = btn.dataset.workTab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-work-panel]").forEach((panel) => {
      const active = panel.dataset.workPanel === tab;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });
  }

  function setMobileTab(tab) {
    // Mobile tabs own the view on compact screens. Reset any desktop-only
    // hide state so a resized desktop Chat/Workspace view cannot hide both panes.
    if (window.innerWidth < 1080 && workspaceEl.dataset.desktopView !== "split") {
      setDesktopView("split");
    }
    workspaceEl.dataset.activeTab = tab;
    document.querySelectorAll("[data-mobile-tab]").forEach((btn) => {
      const active = btn.dataset.mobileTab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (tab !== "chat") {
      setWorkspaceTab(tab);
    }
  }

  function focusWorkspacePanel(tab) {
    setWorkspaceTab(tab);
    if (window.innerWidth < 1080) {
      setMobileTab(tab);
    } else if (workspaceEl.dataset.desktopView === "chat") {
      setDesktopView("split");
    }
  }

  function setDrawerOpen(open) {
    sidebarEl.classList.toggle("is-open", open);
    drawerBackdrop.hidden = !open;
    drawerOpenBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open && window.innerWidth < 1080 ? "hidden" : "";
  }

  document.querySelectorAll("[data-view-mode]").forEach((btn) => {
    btn.addEventListener("click", () => setDesktopView(btn.dataset.viewMode));
  });

  document.querySelectorAll("[data-work-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setWorkspaceTab(btn.dataset.workTab);
      if (window.innerWidth < 1080) setMobileTab(btn.dataset.workTab);
    });
  });

  document.querySelectorAll("[data-mobile-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setMobileTab(btn.dataset.mobileTab));
  });

  drawerOpenBtn.addEventListener("click", () => setDrawerOpen(true));
  drawerCloseBtn.addEventListener("click", () => setDrawerOpen(false));
  drawerBackdrop.addEventListener("click", () => setDrawerOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sidebarEl.classList.contains("is-open")) {
      setDrawerOpen(false);
    }
  });

  function syncViewportLayout() {
    if (window.innerWidth < 1080 && workspaceEl.dataset.desktopView !== "split") {
      const previousView = workspaceEl.dataset.desktopView;
      setDesktopView("split");
      setMobileTab(previousView === "chat" ? "chat" : (activeWorkTab || "files"));
    }
  }
  window.addEventListener("resize", syncViewportLayout, { passive: true });

  // Projects Persistence (synced with sc_agent_project_files for full backward compatibility)
  function saveProjectsState() {
    const active = projects.find((p) => p.id === activeProjectId);
    if (active) {
      active.files = { ...projectFiles };
      active.name = slugifyProjectName(projectNameInput.value || active.name);
      active.updatedAt = Date.now();
    }
    let persisted = true;
    try {
      // Store each project only once. The legacy key is read during migration, then removed
      // only after the canonical project list and active ID have both been saved.
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects.slice(0, 12)));
      localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
      localStorage.removeItem(FILES_STORAGE_KEY);
    } catch (e) {
      persisted = false;
      storageStatusEl.textContent = "Browser storage is full. Download your project ZIP to keep a backup.";
    }
    renderProjectsList();
    return persisted;
  }

  function renderProjectsList() {
    if (!projectListEl) return;
    projectListEl.replaceChildren();
    projects.forEach((proj) => {
      const count = Object.keys(proj.files || {}).length;
      const row = document.createElement("div");
      row.className = "agent-project-item" + (proj.id === activeProjectId ? " active" : "");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agent-project-select";
      const nameSpan = document.createElement("span");
      nameSpan.className = "agent-project-name";
      nameSpan.textContent = proj.name;
      const metaSpan = document.createElement("span");
      metaSpan.className = "agent-project-meta";
      metaSpan.textContent = count + " " + (count === 1 ? "file" : "files");
      btn.append(nameSpan, metaSpan);
      btn.addEventListener("click", () => {
        switchProject(proj.id);
        focusWorkspacePanel("files");
        setDrawerOpen(false);
      });

      row.append(btn);
      if (projects.length > 1) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "agent-history-delete";
        del.setAttribute("aria-label", "Delete project " + proj.name);
        del.title = "Delete project";
        del.textContent = "×";
        del.addEventListener("click", (ev) => {
          ev.stopPropagation();
          projects = projects.filter((p) => p.id !== proj.id);
          if (proj.id === activeProjectId) {
            switchProject(projects[0].id);
          } else {
            saveProjectsState();
          }
        });
        row.append(del);
      }
      projectListEl.append(row);
    });
  }

  function switchProject(id) {
    if (selectedPath && projectFiles[selectedPath] !== undefined) {
      projectFiles[selectedPath] = editorEl.value;
    }
    const current = projects.find((p) => p.id === activeProjectId);
    if (current) {
      current.files = { ...projectFiles };
      current.name = slugifyProjectName(projectNameInput.value || current.name);
    }
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    activeProjectId = target.id;
    projectFiles = sanitizeFilesMap(target.files);
    projectNameInput.value = target.name || "my-website";
    selectedPath = "";
    hasUnsavedEditorChanges = false;
    updateEditorDirty(false);
    // A preview belongs to its project. Never leave a previous project's iframe visible.
    previewFrame.srcdoc = "";
    previewStatusEl.textContent = Object.keys(projectFiles).some((path) => /\.html?$/i.test(path))
      ? "Preview not run for this project"
      : "Waiting for this project’s HTML";
    const chat = activeChat();
    if (chat) {
      chat.projectId = target.id;
      persistChatHistory();
    }
    saveProjectsState();
    renderFiles();
  }

  function createNewProject() {
    const index = projects.length + 1;
    const proj = {
      id: makeId("proj"),
      name: "project-" + index,
      files: {},
      updatedAt: Date.now()
    };
    projects.unshift(proj);
    switchProject(proj.id);
    focusWorkspacePanel("files");
    setDrawerOpen(false);
  }

  function initProjects() {
    let legacyFiles = {};
    try {
      legacyFiles = sanitizeFilesMap(JSON.parse(localStorage.getItem(FILES_STORAGE_KEY) || "{}"));
    } catch (e) {
      storageStatusEl.textContent = "Could not read saved browser files. You can still create and download files in this session.";
    }
    try {
      const saved = JSON.parse(localStorage.getItem(PROJECTS_STORAGE_KEY) || "[]");
      if (Array.isArray(saved) && saved.length) {
        projects = saved
          .filter((p) => p && typeof p.id === "string")
          .slice(0, 12)
          .map((p) => ({
            id: p.id,
            name: slugifyProjectName(p.name),
            files: sanitizeFilesMap(p.files),
            updatedAt: p.updatedAt || Date.now()
          }));
      }
    } catch (e) {
      projects = [];
    }

    if (!projects.length) {
      projects = [{ id: makeId("proj"), name: "my-website", files: legacyFiles, updatedAt: Date.now() }];
    }
    const wantedId = localStorage.getItem(ACTIVE_PROJECT_KEY);
    const active = projects.find((p) => p.id === wantedId) || projects[0];
    activeProjectId = active.id;
    const savedActiveFiles = sanitizeFilesMap(active.files);
    // One-time recovery for older installations where files were only written
    // to the legacy key before per-project storage was introduced.
    projectFiles = Object.keys(savedActiveFiles).length ? savedActiveFiles : legacyFiles;
    active.files = { ...projectFiles };
    projectNameInput.value = active.name || "my-website";
    renderProjectsList();
    // One-time migration: write the active project's files inside its project record,
    // then remove the redundant legacy copy from localStorage.
    saveProjectsState();
  }

  newProjectBtn.addEventListener("click", createNewProject);
  projectNameInput.addEventListener("change", () => {
    projectNameInput.value = slugifyProjectName(projectNameInput.value);
    saveProjectsState();
  });

  // Editor & Files Logic
  function updateEditorDirty(dirty) {
    hasUnsavedEditorChanges = dirty;
    if (editorDirtyDot) editorDirtyDot.hidden = !dirty;
  }

  function updateEditorMeta() {
    if (!selectedPath) {
      editorMetaEl.textContent = "No file selected";
      return;
    }
    const text = editorEl.value || "";
    const lines = text ? text.split("\n").length : 0;
    const bytes = new TextEncoder().encode(text).length;
    editorMetaEl.textContent = lines + " lines · " + bytes.toLocaleString() + " B";
  }

  function openFile(path) {
    selectedPath = path || "";
    const content = projectFiles[selectedPath];
    editorEl.value = typeof content === "string" ? content : "";
    editorEl.disabled = !selectedPath;
    saveBtn.disabled = !selectedPath;
    fileDownloadBtn.disabled = !selectedPath;
    fileSelect.value = selectedPath;
    updateEditorDirty(false);
    updateEditorMeta();

    filesBox.querySelectorAll(".agent-file").forEach((card) => {
      card.classList.toggle("is-selected", card.dataset.path === selectedPath);
    });
  }

  function renderFiles() {
    buildReady = false;
    buildSnapshot = null;
    deployBtn.disabled = true;
    filesBox.replaceChildren();

    const entries = Object.entries(projectFiles);
    const countText = entries.length + " " + (entries.length === 1 ? "file" : "files");
    fileCountEl.textContent = countText;
    if (mobileFileCountEl) mobileFileCountEl.textContent = String(entries.length);

    const hasFiles = entries.length > 0;
    downloadBtn.disabled = !hasFiles;
    if (downloadPanelBtn) downloadPanelBtn.disabled = !hasFiles;
    const hasHtml = entries.some(([p]) => /\.html?$/i.test(p));
    previewBtn.disabled = !hasHtml;
    if (!hasHtml) {
      previewFrame.srcdoc = "";
      previewStatusEl.textContent = "No HTML file in this project";
    }

    fileSelect.replaceChildren();
    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = hasFiles ? "Choose a file" : "No files";
    fileSelect.append(emptyOpt);

    if (!hasFiles) {
      const hint = document.createElement("p");
      hint.className = "agent-empty";
      hint.textContent = "No generated files yet. Ask BREVIMO Agent to build a website or app — files will appear here with Editor, Preview, ZIP download and Cloudflare deploy.";
      filesBox.append(hint);
      openFile("");
      previewFrame.srcdoc = "";
      previewStatusEl.textContent = "Waiting for HTML";
      renderProjectsList();
      return;
    }

    entries.forEach(([path, content]) => {
      const opt = document.createElement("option");
      opt.value = path;
      opt.textContent = path;
      fileSelect.append(opt);

      const card = document.createElement("div");
      card.className = "agent-file";
      card.dataset.path = path;

      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = path;
      const size = document.createElement("small");
      size.textContent = new TextEncoder().encode(content).length.toLocaleString() + " bytes";
      info.append(name, size);

      const actions = document.createElement("div");
      actions.className = "agent-file-actions";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "primary";
      openBtn.textContent = "Open in Editor";
      openBtn.addEventListener("click", () => {
        openFile(path);
        focusWorkspacePanel("editor");
      });

      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.textContent = "Download";
      dlBtn.addEventListener("click", () => downloadFile(path, content));

      actions.append(openBtn, dlBtn);
      card.append(info, actions);
      filesBox.append(card);
    });

    if (!selectedPath || projectFiles[selectedPath] === undefined) {
      const defaultPath =
        entries.find(([p]) => /^index\.html?$/i.test(p.split("/").pop()))?.[0] || entries[0][0];
      openFile(defaultPath);
    } else {
      openFile(selectedPath);
    }
    renderProjectsList();
  }

  function downloadFile(path, content) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(new Blob([content]));
    a.href = url;
    a.download = path.split("/").pop();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Pure-JS ZIP Builder (Preserved)
  function downloadProjectZip() {
    const entries = Object.entries(projectFiles);
    if (!entries.length) return;
    const encoder = new TextEncoder();
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let v = n;
      for (let k = 0; k < 8; k++) v = (v & 1) ? (0xedb88320 ^ (v >>> 1)) : (v >>> 1);
      crcTable[n] = v >>> 0;
    }
    const crc32 = (bytes) => {
      let crc = 0xffffffff;
      for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
      return (crc ^ 0xffffffff) >>> 0;
    };
    const u16 = (view, offset, value) => view.setUint16(offset, value, true);
    const u32 = (view, offset, value) => view.setUint32(offset, value >>> 0, true);
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const [path, content] of entries) {
      const name = encoder.encode(path);
      const data = encoder.encode(content);
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800); u16(lv, 8, 0);
      u16(lv, 10, 0); u16(lv, 12, 0); u32(lv, 14, crc); u32(lv, 18, data.length);
      u32(lv, 22, data.length); u16(lv, 26, name.length); u16(lv, 28, 0);
      local.set(name, 30);
      localParts.push(local, data);

      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800);
      u16(cv, 10, 0); u16(cv, 12, 0); u16(cv, 14, 0); u32(cv, 16, crc);
      u32(cv, 20, data.length); u32(cv, 24, data.length); u16(cv, 28, name.length);
      u16(cv, 30, 0); u16(cv, 32, 0); u16(cv, 34, 0); u16(cv, 36, 0);
      u32(cv, 38, 0); u32(cv, 42, offset);
      central.set(name, 46);
      centralParts.push(central);
      offset += local.length + data.length;
    }

    const centralSize = centralParts.reduce((n, p) => n + p.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0);
    u16(ev, 8, entries.length); u16(ev, 10, entries.length);
    u32(ev, 12, centralSize); u32(ev, 16, offset); u16(ev, 20, 0);

    const blob = new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = slugifyProjectName(projectNameInput.value || "sidecraft-project") + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function writeFolder(path, content) {
    if (!folder) return;
    let dir = folder;
    const parts = path.split("/");
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
    const file = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await file.createWritable();
    await w.write(content);
    await w.close();
  }

  async function connectLocalFolder() {
    if (!window.showDirectoryPicker) {
      addMessage("assistant", "Direct folder saving is not supported in this browser. Use Download project ZIP or desktop Chrome/Edge.", "WORKSPACE");
      return;
    }
    try {
      folder = await window.showDirectoryPicker({ mode: "readwrite" });
      if (folderLabelEl) folderLabelEl.textContent = "Folder: " + folder.name;
      if (folderPanelBtn) folderPanelBtn.textContent = "Folder: " + folder.name;
      addMessage("assistant", "Project folder connected (" + folder.name + "). New files will be saved there.", "WORKSPACE");
    } catch (e) {
      // User cancelled picker
    }
  }

  async function persistFile(path, content) {
    projectFiles[path] = content;
    const ok = saveProjectsState();
    if (!ok) {
      addMessage("assistant", "Browser storage is full. Download your project files to keep a backup.", "WORKSPACE");
    }
    if (folder) {
      try {
        await writeFolder(path, content);
      } catch (e) {
        folder = null;
        if (folderLabelEl) folderLabelEl.textContent = "Connect local folder";
        if (folderPanelBtn) folderPanelBtn.textContent = "Connect folder";
        addMessage("assistant", "Folder access ended. Your changes remain in this browser workspace; reconnect the folder to write there.", "WORKSPACE");
      }
    }
    renderFiles();
    openFile(path);
  }

  fileSelect.addEventListener("change", () => openFile(fileSelect.value));
  saveBtn.addEventListener("click", () => {
    if (!selectedPath) return;
    persistFile(selectedPath, editorEl.value).then(() => {
      addMessage("assistant", "Saved " + selectedPath + " in the project workspace.", "WORKSPACE");
    });
  });
  fileDownloadBtn.addEventListener("click", () => {
    if (selectedPath) downloadFile(selectedPath, editorEl.value);
  });
  editorEl.addEventListener("input", () => {
    buildReady = false;
    buildSnapshot = null;
    deployBtn.disabled = true;
    pipelineStateEl.textContent = "UNSAVED CHANGES";
    updateEditorDirty(true);
    updateEditorMeta();
  });

  folderBtn.addEventListener("click", connectLocalFolder);
  if (folderPanelBtn) folderPanelBtn.addEventListener("click", connectLocalFolder);
  downloadBtn.addEventListener("click", downloadProjectZip);
  if (downloadPanelBtn) downloadPanelBtn.addEventListener("click", downloadProjectZip);

  // Live Preview (Preserved)
  function runPreview() {
    if (selectedPath) {
      projectFiles[selectedPath] = editorEl.value;
      saveProjectsState();
      updateEditorDirty(false);
    }
    const htmlEntries = Object.keys(projectFiles).filter((path) => /\.html?$/i.test(path));
    const htmlPath = /\.html?$/i.test(selectedPath) && typeof projectFiles[selectedPath] === "string"
      ? selectedPath
      : (htmlEntries.find((path) => path.toLowerCase() === "index.html") ||
         htmlEntries.find((path) => /^index\.html?$/i.test(path.split("/").pop())) ||
         htmlEntries[0]);
    if (!htmlPath) {
      previewFrame.srcdoc = "";
      previewStatusEl.textContent = "No HTML file in this project";
      return;
    }
    if (selectedPath === htmlPath) projectFiles[htmlPath] = editorEl.value;
    const parser = new DOMParser();
    const doc = parser.parseFromString(projectFiles[htmlPath], "text/html");
    const resolve = (base, ref) => {
      if (!ref || /^(?:[a-z]+:|\/\/|#|data:|blob:)/i.test(ref)) return null;
      try {
        const u = new URL(ref, "https://workspace.invalid/" + base);
        return decodeURIComponent(u.pathname.replace(/^\//, ""));
      } catch (e) {
        return null;
      }
    };
    doc.querySelectorAll('link[rel~="stylesheet"][href]').forEach((node) => {
      const p = resolve(htmlPath, node.getAttribute("href"));
      if (p && typeof projectFiles[p] === "string") {
        const style = doc.createElement("style");
        style.textContent = projectFiles[p].replace(/<\/style/gi, "<\\/style");
        node.replaceWith(style);
      }
    });
    doc.querySelectorAll("script[src]").forEach((node) => {
      const p = resolve(htmlPath, node.getAttribute("src"));
      if (p && typeof projectFiles[p] === "string") {
        node.removeAttribute("src");
        node.textContent = projectFiles[p].replace(/<\/script/gi, "<\\/script");
      }
    });
    previewFrame.srcdoc = "<!doctype html>" + doc.documentElement.outerHTML;
    previewStatusEl.textContent = "Previewing " + htmlPath;
  }

  previewBtn.addEventListener("click", runPreview);

  // Build · Test · Auto-fix · Deploy Pipeline (Preserved 100%)
  function logPipeline(text, state) {
    pipelineLogEl.textContent = text;
    pipelineStateEl.textContent = state || "CHECKING";
    pipelineLogEl.scrollTop = pipelineLogEl.scrollHeight;
  }

  function currentFiles() {
    if (selectedPath) projectFiles[selectedPath] = editorEl.value;
    return Object.entries(projectFiles).map(([path, content]) => ({ path, content }));
  }

  function resolveProjectPath(base, ref) {
    const raw = String(ref || "").trim();
    if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) return null;
    try {
      const url = new URL(raw, "https://workspace.invalid/" + base);
      let path = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
      if (!path || path.endsWith("/")) path += "index.html";
      return path;
    } catch (e) {
      return null;
    }
  }

  function cssBalance(source) {
    const clean = String(source)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "");
    let depth = 0;
    for (const ch of clean) {
      if (ch === "{") depth++;
      if (ch === "}") {
        depth--;
        if (depth < 0) return false;
      }
    }
    return depth === 0;
  }

  function validateProject() {
    const issues = [];
    const warnings = [];
    const entries = Object.entries(projectFiles);
    const paths = new Set(entries.map(([p]) => p));
    let total = 0;
    const issue = (severity, file, message) =>
      (severity === "error" ? issues : warnings).push({ severity, file, message });

    if (!entries.length) issue("error", "Project", "No files were generated.");
    if (!paths.has("index.html")) issue("error", "Project", "Missing root index.html entry page.");
    if (entries.length > 200) issue("error", "Project", "Static deploy limit is 200 files.");

    for (const [path, content] of entries) {
      const bytes = new TextEncoder().encode(content).length;
      total += bytes;
      if (
        !path || path.startsWith("/") ||
        path.split("/").some((p) => !p || p === "." || p === "..") ||
        path.includes("\\") || path.length > 180
      ) {
        issue("error", path, "Unsafe or invalid file path.");
      }
      if (
        path.split("/").some((p) =>
          p.toLowerCase() === ".env" ||
          p.toLowerCase().startsWith(".env.") ||
          p.toLowerCase() === ".git" ||
          p.toLowerCase() === "node_modules"
        )
      ) {
        issue("error", path, "Private or generated system files cannot be included.");
      }
      if (bytes > 500000) issue("error", path, "File exceeds the 500 KB per-file deployment limit.");
      if (total > 2000000) issue("error", path, "Project exceeds the 2 MB total static deployment limit.");

      const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "";
      if (ext && !["html", "htm", "css", "js", "mjs", "json", "svg", "txt", "xml", "webmanifest", "md", "map"].includes(ext)) {
        issue("error", path, "Unsupported binary or server asset. Current static deploy supports HTML, CSS, JS, JSON, SVG and text files.");
      }
      if (path.toLowerCase() === "package.json") {
        try {
          const pkg = JSON.parse(content);
          if (pkg.scripts?.build || Object.keys(pkg.dependencies || {}).length || Object.keys(pkg.devDependencies || {}).length) {
            issue("error", path, "This project needs an npm build runner. The current pipeline supports static HTML/CSS/JS only.");
          }
        } catch (e) {
          issue("error", path, "Invalid package.json: " + e.message);
        }
      }
      if (path.startsWith("functions/") || ["_worker.js", "_routes.json"].includes(path.toLowerCase()) || /^wrangler\.(toml|json|jsonc)$/i.test(path)) {
        issue("error", path, "Server-side or Worker files need a separate runtime build and are not part of the static pipeline.");
      }
      if (/\.json$/i.test(path)) {
        try { JSON.parse(content); } catch (e) { issue("error", path, "Invalid JSON: " + e.message); }
      }
      if (/\.css$/i.test(path)) {
        if (!cssBalance(content)) issue("error", path, "CSS braces are unbalanced.");
        const refs = [...content.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)].map((m) => m[2]);
        for (const ref of refs) {
          const target = resolveProjectPath(path, ref);
          if (target && !paths.has(target)) issue("error", path, "Missing CSS asset: " + ref);
        }
        const imports = [...content.matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]/gi)].map((m) => m[1]);
        for (const ref of imports) {
          const target = resolveProjectPath(path, ref);
          if (target && !paths.has(target)) issue("error", path, "Missing imported stylesheet: " + ref);
        }
      }
      if (/\.js$/i.test(path)) {
        if (/^\s*(?:import\s|export\s)/m.test(content)) {
          warnings.push({ severity: "warning", file: path, message: "ES module syntax detected; browser-side syntax compilation is skipped. Full module build requires the sandbox runner." });
        } else {
          try { new Function(content); } catch (e) { issue("error", path, "JavaScript syntax error: " + e.message); }
        }
      }
    }

    for (const [path, content] of entries.filter(([p]) => /\.html?$/i.test(p))) {
      const doc = new DOMParser().parseFromString(content, "text/html");
      if (doc.querySelector("parsererror")) issue("error", path, "HTML parser reported an error.");
      if (!doc.querySelector("title") || !doc.title.trim()) {
        warnings.push({ severity: "warning", file: path, message: "Page is missing a descriptive title." });
      }
      const ids = [...doc.querySelectorAll("[id]")].map((n) => n.id);
      const seen = new Set();
      for (const id of ids) {
        if (seen.has(id)) issue("error", path, "Duplicate HTML id: " + id);
        seen.add(id);
      }
      for (const node of doc.querySelectorAll("a[href],link[href],script[src],img[src],source[src],video[src],audio[src],iframe[src]")) {
        const attr = node.hasAttribute("href") ? "href" : "src";
        const ref = node.getAttribute(attr) || "";
        if (ref.startsWith("#")) {
          if (node.tagName.toLowerCase() === "a" && ref.length > 1 && !seen.has(decodeURIComponent(ref.slice(1)))) {
            warnings.push({ severity: "warning", file: path, message: "Anchor target not found: " + ref });
          }
          continue;
        }
        const target = resolveProjectPath(path, ref);
        if (target && !paths.has(target)) issue("error", path, "Missing local " + attr + ": " + ref);
        if (node.tagName.toLowerCase() === "img" && !node.hasAttribute("alt")) {
          warnings.push({ severity: "warning", file: path, message: "Image is missing alt text." });
        }
      }
      for (const script of doc.querySelectorAll("script:not([src])")) {
        if (script.type === "module") {
          warnings.push({ severity: "warning", file: path, message: "Inline module script was not syntax-compiled." });
        } else if (script.textContent.trim()) {
          try { new Function(script.textContent); } catch (e) { issue("error", path, "Inline JavaScript syntax error: " + e.message); }
        }
      }
      for (const style of doc.querySelectorAll("style")) {
        if (!cssBalance(style.textContent)) issue("error", path, "Inline CSS braces are unbalanced.");
      }
    }

    return { issues, warnings, fileCount: entries.length, bytes: total };
  }

  function showValidation(result, rounds) {
    const lines = [
      "TEST REPORT · " + new Date().toLocaleString(),
      "Files: " + result.fileCount + " · Size: " + result.bytes.toLocaleString() + " bytes",
      "Errors: " + result.issues.length + " · Warnings: " + result.warnings.length
    ];
    for (const item of result.issues) lines.push("✕ " + item.file + " — " + item.message);
    for (const item of result.warnings) lines.push("! " + item.file + " — " + item.message);
    if (rounds) lines.push("Auto-fix rounds: " + rounds);
    logPipeline(lines.join("\n"), result.issues.length ? "TEST FAILED" : "TEST PASSED");

    pipelineSummaryEl.replaceChildren();
    for (const label of ["FILES " + result.fileCount, "ERRORS " + result.issues.length, "WARNINGS " + result.warnings.length]) {
      const span = document.createElement("span");
      span.textContent = label;
      pipelineSummaryEl.append(span);
    }
  }

  async function askAgentToFix(issues, round) {
    const prompt =
      "AUTOMATIC CODE REPAIR PASS " + round +
      ". Inspect the current isolated project files and fix the following concrete test failures without changing unrelated design or features. Return complete replacement file blocks only for files that need changes, using exactly <<<FILE path>>> then full contents then <<<END FILE>>>. Do not claim a fix unless you output the changed file. Do not add dependencies, server code, secrets, or deployment configuration. Issues:\n" +
      issues.map((x) => "- " + x.file + ": " + x.message).join("\n");

    const messages = [...history.slice(-8), { role: "user", content: prompt }];
    const response = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, workspaceFiles: projectFiles, selectedFile: selectedPath })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Automatic repair request failed.");

    history.push({ role: "user", content: prompt }, { role: "assistant", content: data.text || "" });
    persistChatHistory();

    const markers = [...String(data.text || "").matchAll(/<<<FILE\s+([^>]+)>>>[\r\n]+([\s\S]*?)<<<END FILE>>>/gi)];
    const artifacts = Array.isArray(data.artifacts) && data.artifacts.length
      ? data.artifacts
      : markers.map((m) => ({ path: m[1].trim(), content: m[2].replace(/^\r?\n|\r?\n$/g, "") }));

    let changed = 0;
    for (const item of artifacts) {
      if (!item || typeof item.path !== "string" || typeof item.content !== "string") continue;
      const path = item.path.replace(/\\/g, "/").trim();
      if (
        !path || path.startsWith("/") || path.length > 180 ||
        path.split("/").some((p) => !p || p === "." || p === "..") ||
        path.split("/").some((p) => p.toLowerCase() === ".env" || p.toLowerCase().startsWith(".env."))
      ) continue;
      projectFiles[path] = item.content;
      changed++;
      if (folder) {
        try { await writeFolder(path, item.content); } catch (e) { folder = null; }
      }
    }

    if (changed) {
      saveProjectsState();
      renderFiles();
      addMessage("assistant", "Auto-fix pass " + round + " updated " + changed + " project file(s).", "AUTO-FIX");
    } else {
      addMessage("assistant", "Auto-fix pass " + round + " did not return any valid replacement files.", "AUTO-FIX");
    }
    return changed;
  }

  async function runBuildTestFix() {
    if (pipelineBusy) return;
    pipelineBusy = true;
    pipelineBtn.disabled = true;
    deployBtn.disabled = true;
    buildReady = false;
    buildSnapshot = null;

    try {
      currentFiles();
      saveProjectsState();
      let result = validateProject();
      let rounds = 0;
      showValidation(result, rounds);

      for (let attempt = 1; result.issues.length && attempt <= 2; attempt++) {
        const fixable = result.issues.filter(
          (x) => !x.message.includes("npm build runner") && !x.message.includes("runtime build")
        );
        if (!fixable.length) break;
        logPipeline("TEST FAILED · Auto-fix pass " + attempt + " running…", "AUTO-FIX");
        const changed = await askAgentToFix(fixable, attempt);
        if (!changed) break;
        rounds = attempt;
        result = validateProject();
        showValidation(result, rounds);
      }

      if (result.issues.length) {
        logPipeline(pipelineLogEl.textContent + "\n\nBUILD BLOCKED · Resolve the remaining errors before deployment.", "BUILD BLOCKED");
        addMessage("assistant", "The project did not pass all build checks. Review the test report in Build & Deploy and fix the remaining errors before deploying.", "BUILD REPORT");
        return;
      }

      buildSnapshot = Object.fromEntries(Object.entries(projectFiles));
      buildReady = true;
      deployBtn.disabled = false;
      logPipeline(pipelineLogEl.textContent + "\n\nBUILD SUCCESS · Static bundle prepared. All blocking tests passed. You can preview or deploy this separate project.", "BUILD READY");
      addMessage("assistant", "Build and static checks passed. " + result.fileCount + " files are ready. " + result.warnings.length + " non-blocking warning(s) remain.", "BUILD REPORT");
    } catch (error) {
      logPipeline("Pipeline stopped: " + String(error.message || error), "PIPELINE ERROR");
      addMessage("assistant", "Build pipeline error: " + String(error.message || error), "BUILD REPORT");
    } finally {
      pipelineBusy = false;
      pipelineBtn.disabled = false;
    }
  }

  async function deployProject() {
    if (!buildReady || !buildSnapshot) {
      addMessage("assistant", "Run Build + Tests + Auto-fix first. Deployment is disabled until the latest project snapshot passes.", "DEPLOY");
      return;
    }
    if (pipelineBusy) return;
    pipelineBusy = true;
    deployBtn.disabled = true;
    pipelineBtn.disabled = true;
    logPipeline("Checking BREVIMO administrator session…", "DEPLOYING");

    try {
      let auth = window.SIDECRAFT_AUTH || {};
      for (let wait = 0; wait < 25 && !auth.ready; wait++) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        auth = window.SIDECRAFT_AUTH || {};
      }
      let session = auth.session || null;
      if (typeof auth.getSession === "function") {
        const result = await auth.getSession();
        session = result?.data?.session || session;
      }
      if (!session?.access_token) {
        throw new Error("Sign in to BREVIMO first. Open /login, sign in with the administrator account, then return to Agent.");
      }
      if (auth.profile && auth.profile.is_admin !== true) {
        throw new Error("This account is not a BREVIMO administrator. Deployment is restricted to the administrator account.");
      }

      const files = Object.entries(buildSnapshot).map(([path, content]) => ({ path, content }));
      const response = await fetch(DEPLOYER_BASE + "/deploy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + session.access_token
        },
        body: JSON.stringify({
          projectName: projectNameInput.value.trim() || "my-website",
          files
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        let message = data.error || "Cloudflare deployment failed.";
        if (response.status === 503) {
          message += " Open Cloudflare Dashboard → Workers & Pages → sidecraft-agent-deployer → Settings → Variables and Secrets. Add a secret named CF_API_TOKEN with a Cloudflare API token limited to Pages Write for this account. Do not paste the token into ChatGPT or the Agent chat.";
        }
        if (response.status === 403) {
          message += " Make sure you are signed in with the administrator account.";
        }
        throw new Error(message);
      }

      pipelineStateEl.textContent = String(data.status || "DEPLOYED").toUpperCase();
      pipelineLogEl.replaceChildren();
      const label = document.createElement("div");
      label.textContent = "DEPLOYMENT " + String(data.status || "created").toUpperCase() + " · " + data.files + " files · " + data.bytes.toLocaleString() + " bytes";
      pipelineLogEl.append(label);
      const link = document.createElement("a");
      link.href = data.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = data.url;
      pipelineLogEl.append(document.createElement("br"), link);
      const note = document.createElement("div");
      note.textContent = "Separate Pages project: " + data.projectName + ". BREVIMO production was not changed.";
      pipelineLogEl.append(document.createElement("br"), note);

      addMessage("assistant", "Your project deployment has been submitted. " + data.url, "DEPLOY SUCCESS");
    } catch (error) {
      logPipeline(String(error.message || error), "DEPLOY BLOCKED");
      addMessage("assistant", String(error.message || error), "DEPLOY");
    } finally {
      pipelineBusy = false;
      pipelineBtn.disabled = false;
      deployBtn.disabled = !buildReady;
    }
  }

  pipelineBtn.addEventListener("click", runBuildTestFix);
  deployBtn.addEventListener("click", deployProject);

  // Chat History & Messaging (Preserved localStorage keys + Stop control)
  function activeChat() {
    return chatSessions.find((item) => item.id === activeChatId) || null;
  }

  function shortChatTitle(value) {
    const clean = String(value || "").replace(/\s+/g, " ").trim();
    return clean ? clean.slice(0, 42) + (clean.length > 42 ? "…" : "") : "New chat";
  }

  function displayChatText(value) {
    return String(value || "").replace(/<<<FILE\s+([^>]+)>>>[\r\n]+[\s\S]*?<<<END FILE>>>/gi, "[Generated file saved in Project files.]");
  }

  function updateStartersVisibility() {
    if (startersEl) startersEl.hidden = history.length > 0;
  }

  function persistChatHistory() {
    const chat = activeChat();
    if (chat) {
      chat.messages = history.slice(-16).map((item) => ({
        role: item.role === "assistant" ? "assistant" : "user",
        content: String(item.content || "").slice(0, 6000)
      }));
      chat.updatedAt = Date.now();
    }
    chatSessions.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    chatSessions = chatSessions.slice(0, 12);
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatSessions));
      localStorage.setItem(CHAT_ACTIVE_KEY, activeChatId);
    } catch (error) {
      if (storageStatusEl) {
        storageStatusEl.textContent = "Chat history could not be saved because browser storage is full. Download your project ZIP to keep a backup.";
      }
    }
    renderChatHistory();
  }

  function renderChatHistory() {
    if (!historyListEl) return;
    historyListEl.replaceChildren();
    const sorted = [...chatSessions].sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    historyCountEl.textContent = String(sorted.length);

    if (activeChatTitle) {
      const current = activeChat();
      activeChatTitle.textContent = current ? current.title + " · Saved on this device" : "New chat · Ready when you are";
    }

    if (!sorted.length) {
      const empty = document.createElement("div");
      empty.className = "agent-history-empty";
      empty.textContent = "Your recent conversations will appear here.";
      historyListEl.append(empty);
      return;
    }

    sorted.forEach((chat) => {
      const item = document.createElement("div");
      item.className = "agent-history-item" + (chat.id === activeChatId ? " active" : "");
      item.setAttribute("role", "group");

      const choose = document.createElement("button");
      choose.type = "button";
      choose.className = "agent-history-copy";
      const name = document.createElement("span");
      name.className = "agent-history-name";
      name.textContent = chat.title || "New chat";
      const date = document.createElement("span");
      date.className = "agent-history-date";
      date.textContent = new Date(chat.updatedAt || chat.createdAt || Date.now()).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short"
      });
      choose.append(name, date);
      choose.addEventListener("click", () => {
        if (isTaskRunning) return;
        loadChat(chat.id);
        setDrawerOpen(false);
        if (window.innerWidth < 1080) setMobileTab("chat");
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "agent-history-delete";
      remove.setAttribute("aria-label", "Delete conversation");
      remove.title = "Delete conversation";
      remove.textContent = "×";
      remove.addEventListener("click", (event) => {
        event.stopPropagation();
        if (isTaskRunning) return;
        chatSessions = chatSessions.filter((entry) => entry.id !== chat.id);
        if (chat.id === activeChatId) {
          const next = chatSessions[0];
          if (next) loadChat(next.id);
          else startNewChat();
        } else {
          persistChatHistory();
        }
      });

      item.append(choose, remove);
      historyListEl.append(item);
    });
  }

  function addMessage(role, text, meta, extraClass = "") {
    const el = document.createElement("div");
    el.className = "agent-message " + role + (extraClass ? " " + extraClass : "");
    const tag = document.createElement("span");
    tag.className = "meta";
    tag.textContent = meta || (role === "user" ? "YOU" : "BREVIMO AGENT");
    const body = document.createElement("div");
    body.textContent = text;
    el.append(tag, body);
    feedEl.append(el);
    feedEl.scrollTop = feedEl.scrollHeight;
    return el;
  }

  function addFilesMessage(files) {
    const el = document.createElement("div");
    el.className = "agent-message assistant";
    const tag = document.createElement("span");
    tag.className = "meta";
    tag.textContent = "FILES CREATED";
    const body = document.createElement("div");
    body.textContent = files.length + " project file(s) saved to your workspace. Open any file in the Code Editor or run Live Preview.";
    const list = document.createElement("div");
    list.className = "agent-created-files";

    for (const file of files) {
      const row = document.createElement("div");
      row.className = "agent-created-file";
      const code = document.createElement("code");
      code.textContent = file.path;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Open";
      button.addEventListener("click", () => {
        openFile(file.path);
        focusWorkspacePanel("editor");
      });
      row.append(code, button);
      list.append(row);
    }

    el.append(tag, body, list);
    feedEl.append(el);
    feedEl.scrollTop = feedEl.scrollHeight;
  }

  function loadChat(id) {
    const chat = chatSessions.find((item) => item.id === id);
    if (!chat) return;
    activeChatId = id;
    // Load this conversation's history before switchProject persists the active chat.
    history = Array.isArray(chat.messages)
      ? chat.messages
          .filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
          .map((item) => ({ role: item.role, content: item.content }))
      : [];
    if (chat.projectId && projects.some((project) => project.id === chat.projectId)) {
      switchProject(chat.projectId);
    } else if (!chat.projectId) {
      // Legacy chat records did not have a project binding; preserve the current workspace once.
      chat.projectId = activeProjectId;
    }
    feedEl.replaceChildren();
    if (history.length) {
      history.forEach((item) =>
        addMessage(item.role, displayChatText(item.content), item.role === "user" ? "YOU" : "BREVIMO AGENT")
      );
    } else {
      addMessage("assistant", "Hi. Tell me what you want to achieve. I’ll help you plan it, inspect BREVIMO pages, or build complete project files.", "BREVIMO AGENT");
    }
    inputEl.value = "";
    updateStartersVisibility();
    persistChatHistory();
  }

  function startNewChat() {
    if (isTaskRunning) return;
    const chat = { id: makeId("chat"), title: "New chat", createdAt: Date.now(), updatedAt: Date.now(), messages: [], projectId: "" };
    chatSessions.unshift(chat);
    activeChatId = chat.id;
    history = [];
    // A new conversation gets a fresh file workspace when the current project has content.
    if (Object.keys(projectFiles).length) createNewProject();
    else chat.projectId = activeProjectId;
    feedEl.replaceChildren();
    addMessage("assistant", "Hi. Tell me what you want to achieve. I’ll help you plan it, inspect BREVIMO pages, or build complete project files.", "BREVIMO AGENT");
    inputEl.value = "";
    updateStartersVisibility();
    persistChatHistory();
    setDrawerOpen(false);
    if (window.innerWidth < 1080) setMobileTab("chat");
    inputEl.focus();
  }

  function initChatHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]");
      if (Array.isArray(saved)) {
        chatSessions = saved.filter((item) => item && typeof item.id === "string" && Array.isArray(item.messages)).slice(0, 12);
      }
    } catch (error) {
      chatSessions = [];
    }
    const wanted = localStorage.getItem(CHAT_ACTIVE_KEY);
    const current =
      chatSessions.find((item) => item.id === wanted) ||
      chatSessions.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))[0];
    if (current) loadChat(current.id);
    else startNewChat();
  }

  newChatBtn.addEventListener("click", startNewChat);
  if (topNewChatBtn) topNewChatBtn.addEventListener("click", startNewChat);

  function setRunningUI(running) {
    isTaskRunning = running;
    sendBtn.disabled = running;
    newChatBtn.disabled = running;
    if (topNewChatBtn) topNewChatBtn.disabled = running;
    newProjectBtn.disabled = running;
    stopBtn.hidden = !running;
    if (taskHint) {
      taskHint.textContent = running ? "Agent is working… click Stop to cancel" : "Enter to run · Shift+Enter for new line";
    }
  }

  stopBtn.addEventListener("click", () => {
    if (activeController) {
      activeController.abort();
    }
  });

  async function runTask(text) {
    if (isTaskRunning) return;
    if (selectedPath) {
      projectFiles[selectedPath] = editorEl.value;
      saveProjectsState();
    }

    const firstMessage = history.length === 0;
    history.push({ role: "user", content: text });
    if (firstMessage) {
      const chat = activeChat();
      if (chat) chat.title = shortChatTitle(text);
    }
    addMessage("user", text, "YOU");
    updateStartersVisibility();
    persistChatHistory();

    window.dispatchEvent(new CustomEvent("brevimo:task", { detail: { type: "start", prompt: text } }));
    activeController = new AbortController();
    setRunningUI(true);
    setStatus("WORKING", "working");
    const waiting = addMessage("assistant", "Thinking through the task…", "BREVIMO AGENT", "is-thinking");

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: activeController.signal,
        body: JSON.stringify({
          messages: history.slice(-16),
          workspaceFiles: projectFiles,
          selectedFile: selectedPath,
          modelMode: modelSelect?.value === "auto" ? "auto" : "quality"
        })
      });
      const data = await response.json();
      waiting.remove();
      if (!response.ok) throw new Error(data.error || "Agent request failed");
      window.dispatchEvent(new CustomEvent("brevimo:task", { detail: { type: "step", step: "execute", status: "done", note: "AI response received from " + ([data.provider, data.model].filter(Boolean).join(" · ") || "configured provider") } }));
      window.dispatchEvent(new CustomEvent("brevimo:task", { detail: { type: "step", step: "save", status: "active", note: "Checking and saving returned project files" } }));

      history.push({ role: "assistant", content: data.text });
      persistChatHistory();

      const markerFiles = [...String(data.text || "").matchAll(/<<<FILE\s+([^>]+)>>>[\r\n]+([\s\S]*?)<<<END FILE>>>/gi)]
        .map((match) => ({ path: match[1].trim(), content: match[2].replace(/^\r?\n|\r?\n$/g, "") }));
      const rawArtifacts = Array.isArray(data.artifacts) && data.artifacts.length ? data.artifacts : markerFiles;

      const savedNow = [];
      for (const item of rawArtifacts) {
        if (!item || typeof item.path !== "string" || typeof item.content !== "string") continue;
        const path = item.path.replace(/\\/g, "/").trim();
        if (
          !path || path.startsWith("/") || path.length > 180 ||
          path.split("/").some((part) => !part || part === "." || part === "..") ||
          path.split("/").some((part) => part.toLowerCase() === ".env" || part.toLowerCase().startsWith(".env."))
        ) continue;
        projectFiles[path] = item.content;
        savedNow.push({ path, content: item.content });
        if (folder) {
          try {
            await writeFolder(path, item.content);
          } catch (e) {
            folder = null;
            storageStatusEl.textContent = "Browser folder permission ended. Files remain in this workspace; download the project ZIP.";
          }
        }
      }

      // Choose the entry page generated by this response, never an older chat's portfolio HTML.
      const primaryHtml = savedNow.find((file) => file.path.toLowerCase() === "index.html") ||
        savedNow.find((file) => /^index\.html?$/i.test(file.path.split("/").pop())) ||
        savedNow.find((file) => /\.html?$/i.test(file.path));
      if (primaryHtml) selectedPath = primaryHtml.path;
      const currentChat = activeChat();
      if (currentChat) currentChat.projectId = activeProjectId;

      const persisted = saveProjectsState();
      renderFiles();

      if (savedNow.length) {
        storageStatusEl.textContent = persisted
          ? "Saved in this browser workspace. Download the ZIP for a portable backup."
          : "Files are available for this session but browser storage is full. Download the ZIP now.";
        addFilesMessage(savedNow);
        focusWorkspacePanel("files");
      } else if (data.expectsFiles) {
        addMessage(
          "assistant",
          "The model answered, but complete project files were not detected. Choose Deep build · GLM Latest Free and run the build request again. Files will appear here when the model returns complete file blocks.",
          "FILES NOT GENERATED"
        );
      }

      const answer = String(data.text || "").replace(/<<<FILE [^>]+>>>[\s\S]*?<<<END FILE>>>/gi, "[File content saved in Project files.]");
      const modelLabel = [data.provider, data.model].filter(Boolean).join(" · ") || "AI";
      addMessage("assistant", answer, modelLabel + " · RESPONSE");
      setStatus(data.inspectedPage ? "PAGE INSPECTED · READ ONLY" : "READY", "ready");
      window.dispatchEvent(new CustomEvent("brevimo:task", { detail: { type: "complete", note: savedNow.length ? savedNow.length + " project file(s) saved in this browser workspace" : "Response delivered; no project files were generated" } }));
    } catch (error) {
      waiting.remove();
      if (error.name === "AbortError") {
        addMessage("assistant", "Task stopped by user.", "STOPPED");
        setStatus("STOPPED", "ready");
        window.dispatchEvent(new CustomEvent("brevimo:task", { detail: { type: "stopped", note: "Stopped by user" } }));
      } else {
        const msg = (error.message || "Request failed") + "\nCheck provider configuration or try again.";
        addMessage("assistant", msg, "AGENT NOTICE");
        history.push({ role: "assistant", content: msg });
        persistChatHistory();
        setStatus("NEEDS ATTENTION", "error");
        window.dispatchEvent(new CustomEvent("brevimo:task", { detail: { type: "failed", note: msg } }));
      }
    } finally {
      activeController = null;
      setRunningUI(false);
      inputEl.focus();
    }
  }

  // Composer submit & Enter-to-run
  formEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = inputEl.value.trim();
    if (!value) return;
    inputEl.value = "";
    inputEl.style.height = "";
    runTask(value);
  });

  inputEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!isTaskRunning && inputEl.value.trim()) {
        formEl.requestSubmit();
      }
    }
  });

  inputEl.addEventListener("input", () => {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 168) + "px";
  });

  document.querySelectorAll("[data-prompt]").forEach((button) => {
    button.addEventListener("click", () => {
      inputEl.value = button.dataset.prompt || "";
      inputEl.dispatchEvent(new Event("input"));
      inputEl.focus();
    });
  });

  // Boot
  initProjects();
  renderFiles();
  initChatHistory();
  if (window.innerWidth < 1080) setMobileTab(workspaceEl.dataset.activeTab || "chat");

  try {
    const pendingLocalPrompt = sessionStorage.getItem("sc_agent_pending_local_prompt");
    if (pendingLocalPrompt) {
      sessionStorage.removeItem("sc_agent_pending_local_prompt");
      startNewChat();
      addMessage("assistant", "Persistent Cloud Agent handles connected services. Your app build is now in Local Project Builder, with a separate Project Files workspace and preview.", "PROJECT BUILDER");
      window.setTimeout(() => runTask(pendingLocalPrompt), 80);
    }
  } catch (_) {}

  // Live Health Checks (Preserved)
  fetch("/api/agent")
    .then((r) => r.json())
    .then((d) => {
      setStatus(d.aiAvailable ? "READY · AI ROUTER AVAILABLE" : "AI PROVIDER NOT CONFIGURED", d.aiAvailable ? "ready" : "error");
      updateModelHint(Boolean(d.providers?.openrouter));
    })
    .catch(() => {
      setStatus("OFFLINE", "error");
    });

  fetch(DEPLOYER_BASE + "/health")
    .then((r) => r.json())
    .then((d) => {
      const tag = document.createElement("span");
      tag.textContent = d.configured ? "CLOUDFLARE DEPLOY READY" : "ADD CF_API_TOKEN SECRET";
      pipelineSummaryEl.append(tag);
    })
    .catch(() => {
      const tag = document.createElement("span");
      tag.textContent = "DEPLOY SERVICE CHECK UNAVAILABLE";
      pipelineSummaryEl.append(tag);
    });
})();