(() => {
  "use strict";
  const gate = document.getElementById("fd-dash-gate");
  const app = document.getElementById("fd-dash-app");
  const list = document.getElementById("fd-dash-list");
  const statusText = document.getElementById("fd-dash-status");
  const signout = document.getElementById("fd-signout");
  const search = document.getElementById("fd-search");
  const refresh = document.getElementById("fd-refresh");
  const config = window.SIDECRAFT_CONFIG || {};
  let client = null;
  let leads = [];

  function showGate(title, message, loginLink) {
    gate.replaceChildren();
    const heading = document.createElement("h2");
    heading.textContent = title;
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    gate.append(heading, paragraph);
    if (loginLink) {
      const link = document.createElement("a");
      link.href = "/login";
      link.className = "fd-dash-login";
      link.textContent = "Sign in to BREVIMO ↗";
      gate.append(link);
    }
    gate.hidden = false;
    app.hidden = true;
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function updateStats(rows) {
    const counts = { new: 0, contacted: 0, qualified: 0, closed: 0 };
    rows.forEach(row => { if (Object.prototype.hasOwnProperty.call(counts, row.status)) counts[row.status] += 1; });
    document.getElementById("fd-stat-total").textContent = String(rows.length);
    document.getElementById("fd-stat-new").textContent = String(counts.new);
    document.getElementById("fd-stat-contacted").textContent = String(counts.contacted);
    document.getElementById("fd-stat-qualified").textContent = String(counts.qualified);
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    const filtered = leads.filter(row => [
      row.name, row.business_name, row.email, row.phone, row.message, row.status
    ].filter(Boolean).join(" ").toLowerCase().includes(query));
    list.replaceChildren();
    if (!filtered.length) {
      list.append(make("p", "fd-dash-empty", leads.length ? "No enquiries match your search." : "No enquiries yet. New requests will appear here."));
      return;
    }
    filtered.forEach(row => {
      const card = make("article", "fd-lead-card");
      const main = make("div", "fd-lead-main");
      const top = make("div", "fd-lead-top");
      const heading = make("h3", "", row.name);
      const date = make("time", "", new Date(row.created_at).toLocaleString());
      top.append(heading, date);
      main.append(top);
      if (row.business_name) main.append(make("p", "fd-lead-business", row.business_name));
      const contact = [row.email, row.phone].filter(Boolean).join(" · ");
      if (contact) main.append(make("p", "fd-lead-contact", contact));
      main.append(make("p", "fd-lead-message", row.message));
      main.append(make("p", "fd-lead-source", "Source: " + (row.source_path || "/")));
      const controls = make("div", "fd-lead-status-control");
      const label = make("label", "", "STATUS");
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Update status for " + row.name);
      ["new", "contacted", "qualified", "closed"].forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value.charAt(0).toUpperCase() + value.slice(1);
        option.selected = row.status === value;
        select.append(option);
      });
      select.addEventListener("change", async () => {
        select.disabled = true;
        statusText.textContent = "Updating request…";
        const { error } = await client.from("frontdesk_leads").update({ status: select.value }).eq("id", row.id);
        if (error) {
          statusText.textContent = "Could not update this request. Check your admin permission and try again.";
          select.value = row.status;
        } else {
          row.status = select.value;
          updateStats(leads);
          statusText.textContent = "Request status updated.";
        }
        select.disabled = false;
      });
      controls.append(label, select);
      card.append(main, controls);
      list.append(card);
    });
  }

  async function loadLeads() {
    statusText.textContent = "Refreshing enquiries…";
    refresh.disabled = true;
    const { data, error } = await client.from("frontdesk_leads")
      .select("id,name,business_name,email,phone,message,source_path,status,created_at")
      .eq("workspace_slug", "brevimo")
      .order("created_at", { ascending: false })
      .limit(100);
    refresh.disabled = false;
    if (error) {
      statusText.textContent = "The lead inbox could not be loaded. Confirm that this account is an authorised administrator.";
      return;
    }
    leads = Array.isArray(data) ? data : [];
    updateStats(leads);
    render();
    statusText.textContent = "Inbox updated.";
  }

  async function start() {
    if (!window.supabase || !config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
      showGate("Admin access unavailable", "The account service is not configured on this page.", false);
      return;
    }
    client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    const session = sessionData?.session;
    if (sessionError || !session) {
      showGate("Sign in required", "Use the authorised BREVIMO administrator account to open this private inbox.", true);
      return;
    }
    signout.hidden = false;
    const { data: profile, error: profileError } = await client.from("profiles")
      .select("is_admin").eq("id", session.user.id).single();
    if (profileError || profile?.is_admin !== true) {
      showGate("Access restricted", "This account is not authorised to view the BREVIMO Frontdesk inbox. Contact the site owner if you believe this is an error.", false);
      return;
    }
    gate.hidden = true;
    app.hidden = false;
    await loadLeads();
  }

  search.addEventListener("input", render);
  refresh.addEventListener("click", loadLeads);
  signout.addEventListener("click", async () => {
    signout.disabled = true;
    await client?.auth.signOut();
    location.href = "/login";
  });
  start().catch(() => showGate("Unable to verify access", "Please reload this page or sign in again.", true));
})();