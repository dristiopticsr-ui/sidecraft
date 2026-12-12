document.addEventListener("DOMContentLoaded", () => {
  const config = window.SIDECRAFT_CONFIG || {};
  const status = document.getElementById("vault-cloud-status");
  const authForm = document.getElementById("vault-cloud-auth");
  const emailInput = document.getElementById("vault-cloud-email");
  const passwordInput = document.getElementById("vault-cloud-password");
  const loginButton = document.getElementById("vault-cloud-login");
  const signupButton = document.getElementById("vault-cloud-signup");
  const logoutButton = document.getElementById("vault-cloud-logout");
  const uploadButton = document.getElementById("vault-cloud-upload");
  const downloadButton = document.getElementById("vault-cloud-download");
  const userLabel = document.getElementById("vault-cloud-user");
  if (!status || !window.supabase || !config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) return;

  const client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY);
  const DB_NAME = "sidecraft-project-vault", STORE = "projects";
  let currentUser = null, busy = false;

  function say(message, error = false) {
    status.textContent = message;
    status.style.color = error ? "#a33d32" : "";
  }
  function setBusy(value) {
    busy = value;
    [loginButton, signupButton, logoutButton, uploadButton, downloadButton].forEach((button) => {
      if (button) button.disabled = value;
    });
  }
  function setAuthenticated(user) {
    currentUser = user || null;
    authForm.hidden = Boolean(user);
    logoutButton.hidden = !user;
    uploadButton.hidden = !user;
    downloadButton.hidden = !user;
    userLabel.textContent = user ? "Signed in as " + user.email : "Not signed in";
    if (!user) say("Sign in to sync your projects between devices.");
    else say("Cloud Sync ready. Your projects are still saved locally too.");
  }
  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local vault."));
    });
  }
  async function localProjects() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error("Could not read local projects."));
    });
  }
  async function putLocal(project) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(project);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error || new Error("Could not save downloaded project."));
    });
  }
  async function removeRemote(projectId) {
    if (!currentUser) return;
    const { error } = await client.from("project_vault_items").delete().eq("user_id", currentUser.id).eq("project_id", String(projectId));
    if (error) throw error;
  }
  function cloudRecord(project) {
    const safe = { ...project };
    delete safe.attachments;
    return { user_id: currentUser.id, project_id: String(project.id), project_data: safe, updated_at: project.updatedAt || new Date().toISOString() };
  }
  async function uploadAll() {
    if (!currentUser || busy) return;
    setBusy(true);
    try {
      const projects = await localProjects();
      if (!projects.length) { say("No local projects to upload yet."); return; }
      const rows = projects.map(cloudRecord);
      const { error } = await client.from("project_vault_items").upsert(rows, { onConflict: "user_id,project_id" });
      if (error) throw error;
      say(projects.length + " project(s) synced to your SIDECRAFT account. Attachments remain on this device.");
    } catch (error) { say("Upload failed: " + error.message, true); }
    finally { setBusy(false); }
  }
  async function downloadAll() {
    if (!currentUser || busy) return;
    setBusy(true);
    try {
      const { data, error } = await client.from("project_vault_items").select("project_id,project_data,updated_at").eq("user_id", currentUser.id).order("updated_at", { ascending: false });
      if (error) throw error;
      const local = await localProjects();
      const byId = new Map(local.map((project) => [String(project.id), project]));
      let imported = 0, keptLocal = 0;
      for (const row of data || []) {
        const remote = row.project_data || {};
        const existing = byId.get(String(row.project_id));
        if (existing && new Date(existing.updatedAt || 0) > new Date(remote.updatedAt || row.updated_at || 0)) {
          keptLocal++;
          continue;
        }
        await putLocal({ ...remote, id: String(row.project_id), attachments: existing ? (existing.attachments || []) : [] });
        imported++;
      }
      if (window.SIDECRAFT_VAULT_REFRESH) await window.SIDECRAFT_VAULT_REFRESH();
      say(imported + " cloud project(s) downloaded." + (keptLocal ? " " + keptLocal + " newer local project(s) kept." : "") + " Attachments do not sync yet.");
    } catch (error) { say("Download failed: " + error.message, true); }
    finally { setBusy(false); }
  }
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const email = emailInput.value.trim(), password = passwordInput.value;
    if (!email || password.length < 6) { say("Enter a valid email and a password with at least 6 characters.", true); return; }
    setBusy(true);
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      passwordInput.value = "";
      setAuthenticated(data.user);
    } catch (error) { say("Sign in failed: " + error.message, true); }
    finally { setBusy(false); }
  });
  signupButton.addEventListener("click", async () => {
    if (busy) return;
    const email = emailInput.value.trim(), password = passwordInput.value;
    if (!email || password.length < 6) { say("Enter a valid email and a password with at least 6 characters.", true); return; }
    setBusy(true);
    try {
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) throw error;
      say(data.session ? "Account created and signed in." : "Account created. Check your email to confirm, then sign in.");
      if (data.user && data.session) setAuthenticated(data.user);
    } catch (error) { say("Account creation failed: " + error.message, true); }
    finally { setBusy(false); }
  });
  logoutButton.addEventListener("click", async () => {
    setBusy(true);
    try { const { error } = await client.auth.signOut(); if (error) throw error; setAuthenticated(null); }
    catch (error) { say("Sign out failed: " + error.message, true); }
    finally { setBusy(false); }
  });
  uploadButton.addEventListener("click", uploadAll);
  downloadButton.addEventListener("click", downloadAll);
  window.SIDECRAFT_VAULT_SYNC = { uploadAll, deleteProject: removeRemote };
  client.auth.getSession().then(({ data, error }) => {
    if (error) say("Could not check sign-in: " + error.message, true);
    setAuthenticated(data && data.session ? data.session.user : null);
  });
  client.auth.onAuthStateChange((_event, session) => setAuthenticated(session ? session.user : null));
});