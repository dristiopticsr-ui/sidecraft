/* BREVIMO NEXTMOVE — Client Application
   Zero-dependency vanilla JS integrated with BREVIMO's Supabase auth & Cloudflare Pages API. */
(() => {
  "use strict";

  const LOCAL_KEYS = {
    prefs: "brevimo_nextmove_prefs_v1",
    apps: "brevimo_nextmove_apps_v1",
    saved: "brevimo_nextmove_saved_v1",
    roadmaps: "brevimo_nextmove_roadmaps_v1"
  };

  const CATEGORY_LABELS = {
    internship: "Internship",
    entry_level_job: "Entry-level Job",
    scholarship: "Scholarship",
    hackathon_competition: "Hackathon / Competition",
    free_course: "Free Course",
    creator_opportunity: "Creator Opportunity",
    student_program: "Student Program",
    fellowship: "Fellowship"
  };

  const MODE_LABELS = {
    not_specified: "Check official portal",
    remote: "Remote",
    in_person: "In-person",
    hybrid: "Hybrid",
    online_self_paced: "Online Self-Paced"
  };

  const EDU_LABELS = {
    school_10_12: "Class 10–12",
    diploma: "Diploma",
    undergraduate: "Undergraduate",
    postgraduate: "Postgraduate",
    recent_graduate: "Recent Graduate",
    self_taught: "Self-taught / Open"
  };

  const FALLBACK_OFFICIAL_SOURCES = [
    { name: "National Scholarship Portal (NSP)", base_url: "https://scholarships.gov.in/", source_type: "scholarship_portal", update_frequency: "Manual review", limitations: "Seasonal central & state schemes; confirm eligibility on NSP." },
    { name: "AICTE Internship Portal", base_url: "https://internship.aicte-india.org/", source_type: "government_portal", update_frequency: "Manual review", limitations: "Student portal login required to apply." },
    { name: "PM Internship Scheme Portal", base_url: "https://pminternship.mca.gov.in/", source_type: "government_portal", update_frequency: "Manual review", limitations: "Check official MCA eligibility & cycle dates." },
    { name: "SWAYAM / NPTEL", base_url: "https://swayam.gov.in/", source_type: "university", update_frequency: "Manual review", limitations: "Free to audit; optional proctored certification exam carries a fee." },
    { name: "MyGov / Smart India Hackathon", base_url: "https://www.mygov.in/", source_type: "government_portal", update_frequency: "Manual review", limitations: "Official government contests, fellowships, and hackathons." },
    { name: "National Career Service (NCS)", base_url: "https://www.ncs.gov.in/", source_type: "government_portal", update_frequency: "Manual review", limitations: "Ministry of Labour & Employment portal; verify employer details." }
  ];

  const state = {
    supabase: null,
    user: null,
    sources: [],
    opportunities: [],
    savedIds: new Set(),
    applications: [],
    roadmaps: [],
    preferences: {
      education_level: "",
      broad_interests: [],
      skills: [],
      preferred_categories: [],
      preferred_work_modes: [],
      broad_location: "",
      consent_ai_matching: false
    },
    aiMatchNotes: new Map(),
    lastRoadmap: null,
    lastScamScan: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function readLocal(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeLocal(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function splitTags(str) {
    return String(str || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
  }

  function formatDate(iso) {
    if (!iso) return "Rolling / Check portal";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Check portal";
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  function daysUntil(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return Math.ceil((d.getTime() - Date.now()) / 86400000);
  }

  function isSafeHttpUrl(url) {
    try {
      const u = new URL(url);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  function downloadFile(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showStatus(el, msg, isError = false) {
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isError ? "var(--nm-danger-ink)" : "var(--nm-border)";
  }

  /* ---------------- TABS & DEEP LINKING ---------------- */
  const VALID_TABS = ["home", "explore", "for-you", "apply", "scam-shield", "applications", "roadmaps", "preferences"];

  function activateTab(tabName, updateHash = true) {
    const target = VALID_TABS.includes(tabName) ? tabName : "home";
    document.querySelectorAll("[data-nm-tab]").forEach((btn) => {
      const active = btn.dataset.nmTab === target;
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".nm-view").forEach((panel) => {
      panel.hidden = panel.id !== "view-" + target;
    });
    if (updateHash) {
      history.replaceState(null, "", "#" + target);
    }
  }

  function bindTabs() {
    document.querySelectorAll("[data-nm-tab]").forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.nmTab));
    });
    document.querySelectorAll("[data-nm-jump]").forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.nmJump));
    });
    const hash = location.hash.replace(/^#/, "");
    if (VALID_TABS.includes(hash)) activateTab(hash, false);
    window.addEventListener("hashchange", () => {
      const h = location.hash.replace(/^#/, "");
      if (VALID_TABS.includes(h)) activateTab(h, false);
    });
  }

  /* ---------------- SUPABASE INIT & AUTH ---------------- */
  function initSupabase() {
    const cfg = window.SIDECRAFT_CONFIG || {};
    if (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_PUBLISHABLE_KEY) {
      state.supabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
  }

  async function loadAuth() {
    const pill = $("nm-auth-status");
    if (!state.supabase) {
      if (pill) pill.textContent = "Guest mode (local browser storage)";
      return;
    }
    try {
      const { data } = await state.supabase.auth.getSession();
      state.user = data?.session?.user || null;
      if (pill) {
        if (state.user) {
          pill.innerHTML = `<span>Signed in: <strong>${esc(state.user.email || "Account")}</strong></span> <a href="/profile">Account</a>`;
          const note = $("nm-apps-storage-note");
          if (note) note.textContent = "Synced privately to your BREVIMO account via Supabase Row Level Security.";
        } else {
          pill.innerHTML = `<span>Guest mode</span> <a href="/login">Sign in to sync</a>`;
        }
      }
    } catch (_) {
      if (pill) pill.textContent = "Guest mode";
    }
  }

  /* ---------------- LOAD PUBLIC DATA (SOURCES & OPPORTUNITIES) ---------------- */
  async function loadPublicData() {
    const statusEl = $("nm-opps-status");
    showStatus(statusEl, "Loading verified opportunities and official sources…");

    if (!state.supabase) {
      state.sources = FALLBACK_OFFICIAL_SOURCES;
      state.opportunities = [];
      showStatus(statusEl, "Database client unavailable. Showing official India source portals.");
      renderAll();
      return;
    }

    try {
      const [srcRes, oppRes] = await Promise.all([
        state.supabase.from("nm_sources").select("*").eq("is_active", true).order("name"),
        state.supabase.from("nm_opportunities").select("*").in("listing_status", ["active", "closing_soon", "expired"]).neq("verification_status", "removed").order("deadline_at", { ascending: true, nullsFirst: false })
      ]);

      state.sources = !srcRes.error && Array.isArray(srcRes.data) && srcRes.data.length ? srcRes.data : FALLBACK_OFFICIAL_SOURCES;
      state.opportunities = !oppRes.error && Array.isArray(oppRes.data) ? oppRes.data : [];

      if (oppRes.error) {
        showStatus(statusEl, "Opportunities table is not initialized yet. Run the NEXTMOVE Supabase migration, then add verified listings in Admin Moderation.", true);
      } else {
        statusEl.hidden = true;
      }
    } catch (_) {
      state.sources = FALLBACK_OFFICIAL_SOURCES;
      state.opportunities = [];
      showStatus(statusEl, "Could not reach the opportunities database. Check your connection and retry.", true);
    }

    populateOpportunitySelectors();
    renderAll();
  }

  /* ---------------- LOAD USER DATA (SUPABASE RLS OR LOCALSTORAGE) ---------------- */
  async function loadUserData() {
    state.preferences = { ...state.preferences, ...readLocal(LOCAL_KEYS.prefs, {}) };
    state.savedIds = new Set(readLocal(LOCAL_KEYS.saved, []));
    state.applications = readLocal(LOCAL_KEYS.apps, []);
    state.roadmaps = readLocal(LOCAL_KEYS.roadmaps, []);

    if (state.supabase && state.user) {
      try {
        const [pRes, sRes, aRes, rRes] = await Promise.all([
          state.supabase.from("nm_user_preferences").select("*").eq("user_id", state.user.id).maybeSingle(),
          state.supabase.from("nm_saved_opportunities").select("opportunity_id").eq("user_id", state.user.id),
          state.supabase.from("nm_applications").select("*").eq("user_id", state.user.id).order("deadline_at", { ascending: true, nullsFirst: false }),
          state.supabase.from("nm_roadmaps").select("*").eq("user_id", state.user.id).order("updated_at", { ascending: false })
        ]);
        if (!pRes.error && pRes.data) state.preferences = { ...state.preferences, ...pRes.data };
        if (!sRes.error && Array.isArray(sRes.data)) state.savedIds = new Set(sRes.data.map((r) => r.opportunity_id));
        if (!aRes.error && Array.isArray(aRes.data)) state.applications = aRes.data;
        if (!rRes.error && Array.isArray(rRes.data)) state.roadmaps = rRes.data;
      } catch (_) {}
    }
    hydratePreferencesForm();
    renderAll();
    checkLocalDeadlineReminders();
  }

  function populateOpportunitySelectors() {
    const selects = [$("apply-opp-select"), $("rm-opp-select")];
    selects.forEach((sel) => {
      if (!sel) return;
      const first = sel.options[0];
      sel.replaceChildren(first);
      state.opportunities.forEach((opp) => {
        const opt = document.createElement("option");
        opt.value = opp.id;
        opt.textContent = `${opp.title} — ${opp.organization_name}`;
        sel.append(opt);
      });
    });
  }

  /* ---------------- RENDER HOME & SOURCES ---------------- */
  function renderHomeStats() {
    const activeOpps = state.opportunities.filter((o) => {
      const d = daysUntil(o.deadline_at);
      return o.listing_status !== "expired" && (d === null || d >= 0);
    });
    const upcomingApps = state.applications.filter((a) => {
      const d = daysUntil(a.deadline_at);
      return d !== null && d >= 0 && d <= 14 && !["submitted", "offer", "rejected", "withdrawn"].includes(a.status);
    });

    if ($("nm-stat-published")) $("nm-stat-published").textContent = String(activeOpps.length);
    if ($("nm-stat-sources")) $("nm-stat-sources").textContent = String(state.sources.length);
    if ($("nm-stat-tracked")) $("nm-stat-tracked").textContent = String(state.applications.length);
    if ($("nm-stat-upcoming")) $("nm-stat-upcoming").textContent = String(upcomingApps.length);
    if ($("nm-count-opps")) $("nm-count-opps").textContent = String(activeOpps.length);
    if ($("nm-count-apps")) $("nm-count-apps").textContent = String(state.applications.length);

    const srcList = $("nm-sources-list");
    if (srcList) {
      srcList.replaceChildren();
      state.sources.forEach((s) => {
        const row = document.createElement("div");
        row.className = "nm-card-soft";
        const safeUrl = isSafeHttpUrl(s.base_url) ? s.base_url : "#";
        row.innerHTML = `
          <div class="nm-opp-head">
            <strong>${esc(s.name)}</strong>
            <span class="nm-badge">${esc(s.update_frequency || "weekly")}</span>
          </div>
          <p style="margin:6px 0;font-size:13px">${esc(s.limitations || "Official primary source.")}</p>
          <a class="nm-btn" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Visit Official Portal ↗</a>
        `;
        srcList.append(row);
      });
    }
  }

  /* ---------------- RENDER OPPORTUNITY RADAR ---------------- */
  function getFilteredOpportunities() {
    const q = ($("flt-query")?.value || "").trim().toLowerCase();
    const cat = $("flt-category")?.value || "";
    const edu = $("flt-edu")?.value || "";
    const mode = $("flt-mode")?.value || "";
    const paid = $("flt-paid")?.value || "";
    const deadlineFilter = $("flt-deadline")?.value || "active_only";
    const loc = ($("flt-location")?.value || "").trim().toLowerCase();

    return state.opportunities.filter((o) => {
      const days = daysUntil(o.deadline_at);
      const isExpired = o.listing_status === "expired" || (days !== null && days < 0);
      if (deadlineFilter === "active_only" && isExpired) return false;
      if (deadlineFilter === "7" && (days === null || days < 0 || days > 7)) return false;
      if (deadlineFilter === "30" && (days === null || days < 0 || days > 30)) return false;
      if (cat && o.category !== cat) return false;
      if (mode && o.work_mode !== mode) return false;
      if (paid === "paid" && o.is_paid !== true) return false;
      if (paid === "unpaid" && o.is_paid !== false) return false;
      if (edu && Array.isArray(o.education_levels) && o.education_levels.length && !o.education_levels.includes(edu)) return false;
      if (loc) {
        const hay = `${o.location_city || ""} ${o.location_state || ""} ${o.is_pan_india ? "pan-india india" : ""}`.toLowerCase();
        if (!hay.includes(loc)) return false;
      }
      if (q) {
        const hay = `${o.title} ${o.organization_name} ${o.eligibility_summary} ${(o.required_skills || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function createOpportunityCard(opp, extraNoteHtml = "") {
    const card = document.createElement("article");
    card.className = "nm-card nm-opp-card";
    const days = daysUntil(opp.deadline_at);
    const isExpired = opp.listing_status === "expired" || (days !== null && days < 0);
    const isSaved = state.savedIds.has(opp.id);
    const verBadge = opp.verification_status === "verified_official"
      ? '<span class="nm-badge nm-badge-ok">Official Source</span>'
      : opp.verification_status === "community_reviewed"
        ? '<span class="nm-badge nm-badge-warn">Community Reviewed</span>'
        : '<span class="nm-badge nm-badge-warn">Unverified — Check Portal</span>';
    const statusBadge = isExpired
      ? '<span class="nm-badge nm-badge-danger">Expired</span>'
      : days !== null && days <= 7
        ? `<span class="nm-badge nm-badge-warn">Closes in ${days}d</span>`
        : '<span class="nm-badge">Active</span>';
    const locText = opp.location_city || opp.location_state
      ? [opp.location_city, opp.location_state].filter(Boolean).join(", ")
      : opp.is_pan_india ? "Pan-India" : "Check portal";
    const safeAppUrl = isSafeHttpUrl(opp.application_url) ? opp.application_url : "#";

    card.innerHTML = `
      <div>
        <div class="nm-opp-head">
          <div>
            <h3 class="nm-opp-title">${esc(opp.title)}</h3>
            <p class="nm-opp-org">${esc(opp.organization_name)} · Source: ${esc(opp.source_name)}</p>
          </div>
          ${statusBadge}
        </div>
        <div class="nm-badges">
          ${verBadge}
          <span class="nm-badge">${esc(CATEGORY_LABELS[opp.category] || opp.category)}</span>
          <span class="nm-badge">${esc(MODE_LABELS[opp.work_mode] || opp.work_mode)}</span>
          ${opp.origin_type === "community_submitted" ? '<span class="nm-badge">Community Submitted</span>' : ""}
        </div>
        <p>${esc(opp.eligibility_summary)}</p>
        ${extraNoteHtml}
        <dl class="nm-opp-facts">
          <div><dt>Deadline</dt><dd>${esc(opp.is_rolling ? "Rolling" : formatDate(opp.deadline_at))}</dd></div>
          <div><dt>Location</dt><dd>${esc(locText)}</dd></div>
          <div><dt>Stipend / Benefit</dt><dd>${esc(opp.stipend_or_benefit || "See official portal")}</dd></div>
          <div><dt>Last Checked</dt><dd>${esc(formatDate(opp.last_checked_at))}</dd></div>
        </dl>
        ${(opp.required_skills && opp.required_skills.length) ? `<div class="nm-badges" aria-label="Required skills">${opp.required_skills.map((s) => `<span class="nm-badge">${esc(s)}</span>`).join("")}</div>` : ""}
      </div>
      <div class="nm-actions">
        <a class="nm-btn nm-btn-primary" href="${esc(safeAppUrl)}" target="_blank" rel="noopener noreferrer">Official Link ↗</a>
        <button type="button" class="nm-btn" data-save-opp="${esc(opp.id)}">${isSaved ? "Saved ✓" : "Save &amp; Track"}</button>
        <button type="button" class="nm-btn" data-prep-opp="${esc(opp.id)}">Apply with AI</button>
        <button type="button" class="nm-btn" data-road-opp="${esc(opp.id)}">Roadmap</button>
      </div>
    `;

    card.querySelector("[data-save-opp]")?.addEventListener("click", () => toggleSaveAndTrack(opp));
    card.querySelector("[data-prep-opp]")?.addEventListener("click", () => openInApplyWithAi(opp));
    card.querySelector("[data-road-opp]")?.addEventListener("click", () => openInRoadmap(opp));
    return card;
  }

  function renderOpportunities() {
    const grid = $("nm-opps-grid");
    if (!grid) return;
    const list = getFilteredOpportunities();
    grid.replaceChildren();

    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "nm-empty";
      empty.style.gridColumn = "1 / -1";
      empty.innerHTML = state.opportunities.length === 0
        ? `<h3>No published listings yet — zero fake data policy</h3>
           <p>BREVIMO NEXTMOVE never displays invented internships or mock scholarships. Verified opportunities appear here as soon as they are published from official portals via the <a href="/nextmove/admin">Admin Moderation Desk</a>, or you can submit an official link for review.</p>
           <div class="nm-actions"><button type="button" class="nm-btn nm-btn-primary" id="nm-empty-submit-btn">Submit an Official Opportunity +</button><button type="button" class="nm-btn" data-jump-home="1">Browse Official Portals</button></div>`
        : `<h3>No opportunities match your current filters</h3>
           <p>Try widening your deadline window, clearing location, or resetting filters.</p>
           <button type="button" class="nm-btn" id="nm-empty-reset-btn">Reset Filters</button>`;
      grid.append(empty);
      empty.querySelector("#nm-empty-submit-btn")?.addEventListener("click", () => openSubmitModal());
      empty.querySelector("[data-jump-home]")?.addEventListener("click", () => activateTab("home"));
      empty.querySelector("#nm-empty-reset-btn")?.addEventListener("click", () => resetFilters());
      return;
    }

    list.forEach((opp) => grid.append(createOpportunityCard(opp)));
  }

  function resetFilters() {
    ["flt-query", "flt-category", "flt-edu", "flt-mode", "flt-paid", "flt-location"].forEach((id) => {
      if ($(id)) $(id).value = "";
    });
    if ($("flt-deadline")) $("flt-deadline").value = "active_only";
    renderOpportunities();
  }

  /* ---------------- FOR YOU (DETERMINISTIC SCORING + AI EXPLANATION) ---------------- */
  function scoreOpportunity(opp) {
    const prefs = state.preferences;
    const reasons = [];
    let score = 0;

    const days = daysUntil(opp.deadline_at);
    if (opp.listing_status === "expired" || (days !== null && days < 0)) return { score: -1, reasons: [] };

    if (prefs.education_level && Array.isArray(opp.education_levels) && opp.education_levels.includes(prefs.education_level)) {
      score += 3;
      reasons.push(`Matches your education level (${EDU_LABELS[prefs.education_level] || prefs.education_level})`);
    }
    if (prefs.preferred_categories?.includes(opp.category)) {
      score += 3;
      reasons.push(`Preferred category: ${CATEGORY_LABELS[opp.category] || opp.category}`);
    }
    if (prefs.preferred_work_modes?.includes(opp.work_mode)) {
      score += 2;
      reasons.push(`Preferred work mode: ${MODE_LABELS[opp.work_mode] || opp.work_mode}`);
    }
    const userSkills = (prefs.skills || []).map((s) => s.toLowerCase());
    const matchedSkills = (opp.required_skills || []).filter((s) => userSkills.some((u) => s.toLowerCase().includes(u) || u.includes(s.toLowerCase())));
    if (matchedSkills.length) {
      score += matchedSkills.length * 2;
      reasons.push(`Skill overlap: ${matchedSkills.join(", ")}`);
    }
    if (prefs.broad_location) {
      const locNeedle = prefs.broad_location.toLowerCase();
      if (opp.is_pan_india || `${opp.location_city || ""} ${opp.location_state || ""}`.toLowerCase().includes(locNeedle)) {
        score += 1;
        reasons.push("Available in your location / Pan-India");
      }
    }
    return { score, reasons };
  }

  function getRankedMatches() {
    return state.opportunities
      .map((opp) => ({ opp, ...scoreOpportunity(opp) }))
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score);
  }

  function renderForYou() {
    const grid = $("nm-foryou-grid");
    const summary = $("nm-match-summary");
    if (!grid) return;
    const ranked = getRankedMatches();
    const hasPrefs = Boolean(state.preferences.education_level || state.preferences.skills?.length || state.preferences.preferred_categories?.length);

    if (summary) {
      summary.textContent = !hasPrefs
        ? "No preferences saved yet. Set your education level, skills, and preferred categories in Profile & Preferences for tailored matching."
        : ranked.length
          ? `Showing ${ranked.length} active opportunities ranked against your preferences.`
          : "Your preferences are saved. As verified opportunities are published, matching roles will appear here automatically.";
    }

    grid.replaceChildren();
    if (!ranked.length) {
      const empty = document.createElement("div");
      empty.className = "nm-empty";
      empty.style.gridColumn = "1 / -1";
      empty.innerHTML = `<p style="margin:0">No active curated listings to rank yet. Save your preferences now so your For You feed is ready as soon as verified listings are published.</p>`;
      grid.append(empty);
      return;
    }

    ranked.slice(0, 12).forEach(({ opp, reasons }) => {
      const aiNote = state.aiMatchNotes.get(opp.id);
      const reasonHtml = `
        <div class="nm-card-soft" style="margin:10px 0">
          <span class="nm-meta">WHY THIS MATCHES</span>
          <p style="margin:6px 0 0;font-size:13px">${reasons.length ? esc(reasons.join(" · ")) : "Active verified opportunity open for review."}</p>
          ${aiNote ? `<p style="margin:6px 0 0;font-size:13px"><strong>AI note:</strong> ${esc(aiNote.why_it_matches)} <em>Check: ${esc(aiNote.check_before_applying)}</em></p>` : ""}
        </div>
      `;
      grid.append(createOpportunityCard(opp, reasonHtml));
    });
  }

  async function explainMatchesWithAi() {
    const btn = $("nm-explain-matches");
    const summary = $("nm-match-summary");
    if (!state.preferences.consent_ai_matching) {
      showStatus(summary, "AI match explanations are turned off in your Profile & Preferences.", true);
      return;
    }
    const top = getRankedMatches().slice(0, 5).map((r) => r.opp);
    if (!top.length) {
      showStatus(summary, "No active listings available to explain yet.");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Explaining…";
    try {
      const res = await fetch("/api/nextmove-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "match_explain", preferences: state.preferences, opportunities: top })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not explain matches.");
      (data.explanations || []).forEach((item) => {
        if (item.id) state.aiMatchNotes.set(item.id, item);
      });
      renderForYou();
      showStatus(summary, `Added AI explanations for ${(data.explanations || []).length} top matches.`);
    } catch (err) {
      showStatus(summary, err.message || "AI explanation failed. Deterministic match tags are still shown.", true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Explain Top Matches with AI";
    }
  }

  /* ---------------- APPLY WITH AI ---------------- */
  function openInApplyWithAi(opp) {
    if ($("apply-opp-select")) $("apply-opp-select").value = opp.id;
    if ($("apply-opp-context")) {
      $("apply-opp-context").value = `${opp.title} at ${opp.organization_name}\nCategory: ${CATEGORY_LABELS[opp.category] || opp.category}\nEligibility: ${opp.eligibility_summary}\nSkills: ${(opp.required_skills || []).join(", ")}\nOfficial URL: ${opp.application_url}`;
    }
    activateTab("apply");
  }

  async function handleApplySubmit(event) {
    event.preventDefault();
    const btn = $("apply-submit");
    const statusEl = $("apply-status");
    const outputEl = $("apply-output");
    const badgeEl = $("apply-provider-badge");

    btn.disabled = true;
    btn.textContent = "Generating draft…";
    showStatus(statusEl, "Drafting from your real details (zero invented claims)…");

    try {
      const res = await fetch("/api/nextmove-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply_assist",
          tool: $("apply-tool").value,
          opportunityContext: $("apply-opp-context").value,
          userFacts: $("apply-user-facts").value,
          extraNotes: $("apply-extra").value
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Draft generation failed.");
      outputEl.value = data.text || "";
      if (badgeEl) badgeEl.textContent = data.provider ? `Engine: ${data.provider}` : "";
      showStatus(statusEl, "Draft ready. Review and replace every [Add ...] placeholder with your real details before sending.");
    } catch (err) {
      showStatus(statusEl, err.message || "Could not generate draft right now. Please retry.", true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Generate Editable Draft ↗";
    }
  }

  /* ---------------- SCAM SHIELD ---------------- */
  async function handleScamSubmit(event) {
    event.preventDefault();
    const text = ($("scam-text")?.value || "").trim();
    const url = ($("scam-url")?.value || "").trim();
    const out = $("nm-scam-result");
    const btn = $("scam-submit");
    if (!text && !url) {
      out.innerHTML = `<div class="nm-status">Paste an offer message, email, or public URL first.</div>`;
      return;
    }

    btn.disabled = true;
    btn.textContent = "Checking…";
    out.innerHTML = `<div class="nm-status">Running deterministic pattern checks and verification review…</div>`;

    try {
      const res = await fetch("/api/nextmove-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scam_shield", text, url })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scam check failed.");
      state.lastScamScan = { ...data, submitted_url: url || null, summary_note: text.slice(0, 1200) || `Checked URL: ${url}` };
      renderScamResult(data);
    } catch (err) {
      out.innerHTML = `<div class="nm-status">${esc(err.message || "Could not run check. Please retry.")}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Safety Check ↗";
    }
  }

  function renderScamResult(data) {
    const out = $("nm-scam-result");
    if (!out) return;
    const badgeClass = data.risk_level === "high_warning_signs"
      ? "nm-badge-danger"
      : data.risk_level === "caution_signals"
        ? "nm-badge-warn"
        : "nm-badge-ok";

    const signalsHtml = data.signals && data.signals.length
      ? data.signals.map((s) => `
          <div class="nm-signal nm-signal-${esc(s.severity)}">
            <strong>${esc(s.title)}</strong>
            <p>${esc(s.explanation)}</p>
          </div>
        `).join("")
      : `<div class="nm-signal nm-signal-low"><strong>No automated high-risk patterns matched</strong><p>Absence of automated flags does not prove an offer is genuine. Always verify directly on the organization's official website.</p></div>`;

    const checklistHtml = (data.checklist || []).map((item, idx) => `
      <label class="nm-checkbox-row">
        <input type="checkbox" id="scam-chk-${idx}">
        <span>${esc(item)}</span>
      </label>
    `).join("");

    out.innerHTML = `
      <div class="nm-badges">
        <span class="nm-badge ${badgeClass}">${esc(data.verdict_label)}</span>
        ${data.parsed_domain ? `<span class="nm-badge">Domain: ${esc(data.parsed_domain)}</span>` : ""}
      </div>
      ${data.ai_summary ? `<div class="nm-card-soft" style="margin-bottom:14px"><span class="nm-meta">VERIFICATION GUIDANCE</span><p style="margin:6px 0 0">${esc(data.ai_summary)}</p></div>` : ""}
      <h3 style="margin-top:14px">Detected Warning Signs</h3>
      ${signalsHtml}
      <h3 style="margin-top:16px">Safe Verification Checklist</h3>
      <div>${checklistHtml}</div>
      <p class="nm-help" style="margin-top:10px">${esc(data.disclaimer)}</p>
      <div class="nm-actions" style="margin-top:12px">
        <button type="button" class="nm-btn" id="nm-report-scam-btn">Report Suspicious Offer to Moderators</button>
      </div>
      <div id="nm-report-scam-status" class="nm-status" hidden></div>
    `;

    out.querySelector("#nm-report-scam-btn")?.addEventListener("click", submitScamReport);
  }

  async function submitScamReport() {
    const statusEl = $("nm-report-scam-status");
    if (!state.supabase || !state.lastScamScan) {
      showStatus(statusEl, "Reporting requires an active database connection.", true);
      return;
    }
    try {
      const payload = {
        submitted_url: state.lastScamScan.submitted_url,
        submitted_domain: state.lastScamScan.parsed_domain,
        risk_level: state.lastScamScan.risk_level,
        signals_json: state.lastScamScan.signals || [],
        summary_note: (state.lastScamScan.summary_note || "Reported via Scam Shield").slice(0, 1400)
      };
      const { error } = await state.supabase.from("nm_scam_reports").insert(payload);
      if (error) throw error;
      showStatus(statusEl, "Thank you. Report queued for BREVIMO moderator review.");
    } catch (err) {
      showStatus(statusEl, "Could not save report: " + (err?.message || "Please try again."), true);
    }
  }

  /* ---------------- MY APPLICATIONS (DEADLINE TRACKER) ---------------- */
  async function toggleSaveAndTrack(opp) {
    const alreadySaved = state.savedIds.has(opp.id);
    if (!alreadySaved) {
      state.savedIds.add(opp.id);
      if (state.supabase && state.user) {
        await state.supabase.from("nm_saved_opportunities").upsert({ user_id: state.user.id, opportunity_id: opp.id }, { onConflict: "user_id,opportunity_id" });
      }
      writeLocal(LOCAL_KEYS.saved, [...state.savedIds]);

      const existsInApps = state.applications.some((a) => a.opportunity_id === opp.id);
      if (!existsInApps) {
        await saveApplicationRecord({
          opportunity_id: opp.id,
          title: opp.title,
          organization_name: opp.organization_name,
          application_url: opp.application_url,
          deadline_at: opp.deadline_at,
          status: "saved",
          reminder_days_before: 3,
          reminder_consent: false
        });
      }
    } else {
      state.savedIds.delete(opp.id);
      if (state.supabase && state.user) {
        await state.supabase.from("nm_saved_opportunities").delete().eq("user_id", state.user.id).eq("opportunity_id", opp.id);
      }
      writeLocal(LOCAL_KEYS.saved, [...state.savedIds]);
    }
    renderAll();
  }

  async function saveApplicationRecord(record, editId = "") {
    if (state.supabase && state.user) {
      const payload = { ...record, user_id: state.user.id, updated_at: new Date().toISOString() };
      if (editId) {
        const { data, error } = await state.supabase.from("nm_applications").update(payload).eq("id", editId).eq("user_id", state.user.id).select().single();
        if (error) throw error;
        state.applications = state.applications.map((a) => (a.id === editId ? data : a));
      } else {
        const { data, error } = await state.supabase.from("nm_applications").insert(payload).select().single();
        if (error) throw error;
        state.applications.unshift(data);
      }
    } else {
      if (editId) {
        state.applications = state.applications.map((a) => (a.id === editId ? { ...a, ...record, updated_at: new Date().toISOString() } : a));
      } else {
        state.applications.unshift({ id: "local-" + Date.now(), ...record, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      }
      writeLocal(LOCAL_KEYS.apps, state.applications);
    }
    renderAll();
  }

  async function deleteApplicationRecord(id) {
    if (state.supabase && state.user && !String(id).startsWith("local-")) {
      await state.supabase.from("nm_applications").delete().eq("id", id).eq("user_id", state.user.id);
    }
    state.applications = state.applications.filter((a) => a.id !== id);
    writeLocal(LOCAL_KEYS.apps, state.applications);
    renderAll();
  }

  function exportIcsReminder(app) {
    if (!app.deadline_at) return;
    const d = new Date(app.deadline_at);
    if (Number.isNaN(d.getTime())) return;
    const pad = (n) => String(n).padStart(2, "0");
    const dt = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T090000Z`;
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//BREVIMO//NEXTMOVE//EN",
      "BEGIN:VEVENT",
      `UID:nextmove-${app.id}@brevimo.devs.li`,
      `DTSTAMP:${dt}`,
      `DTSTART:${dt}`,
      `SUMMARY:Deadline: ${app.title} (${app.organization_name})`,
      `DESCRIPTION:${(app.application_url || "Check official portal").replace(/\n/g, " ")}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");
    downloadFile(`nextmove-deadline-${app.id}.ics`, ics, "text/calendar;charset=utf-8");
  }

  function renderApplications() {
    const list = $("nm-apps-list");
    if (!list) return;
    list.replaceChildren();

    if (!state.applications.length) {
      const empty = document.createElement("div");
      empty.className = "nm-empty";
      empty.style.gridColumn = "1 / -1";
      empty.innerHTML = `<h3>No tracked applications yet</h3><p>Save an opportunity from Explore or add a custom opportunity to track deadlines, notes, and interview stages.</p>`;
      list.append(empty);
      return;
    }

    state.applications.forEach((app) => {
      const days = daysUntil(app.deadline_at);
      const deadlineBadge = days === null
        ? '<span class="nm-badge">No fixed deadline</span>'
        : days < 0
          ? '<span class="nm-badge nm-badge-danger">Deadline passed</span>'
          : days <= 5
            ? `<span class="nm-badge nm-badge-warn">${days}d left</span>`
            : `<span class="nm-badge nm-badge-ok">${days}d left</span>`;

      const card = document.createElement("article");
      card.className = "nm-card nm-opp-card";
      card.innerHTML = `
        <div>
          <div class="nm-opp-head">
            <div>
              <h3 class="nm-opp-title">${esc(app.title)}</h3>
              <p class="nm-opp-org">${esc(app.organization_name)}</p>
            </div>
            ${deadlineBadge}
          </div>
          <div class="nm-badges">
            <span class="nm-badge">Status: ${esc(app.status)}</span>
            ${app.deadline_at ? `<span class="nm-badge">Due: ${esc(formatDate(app.deadline_at))}</span>` : ""}
            ${app.interview_stage ? `<span class="nm-badge">Stage: ${esc(app.interview_stage)}</span>` : ""}
          </div>
          ${app.notes ? `<p>${esc(app.notes)}</p>` : ""}
        </div>
        <div class="nm-actions">
          ${app.application_url && isSafeHttpUrl(app.application_url) ? `<a class="nm-btn" href="${esc(app.application_url)}" target="_blank" rel="noopener noreferrer">Open Portal ↗</a>` : ""}
          <button type="button" class="nm-btn" data-edit-app="${esc(app.id)}">Edit</button>
          ${app.deadline_at ? `<button type="button" class="nm-btn" data-ics-app="${esc(app.id)}">.ics Reminder</button>` : ""}
          <button type="button" class="nm-btn nm-btn-danger" data-del-app="${esc(app.id)}">Delete</button>
        </div>
      `;
      card.querySelector("[data-edit-app]")?.addEventListener("click", () => openAppModal(app));
      card.querySelector("[data-ics-app]")?.addEventListener("click", () => exportIcsReminder(app));
      card.querySelector("[data-del-app]")?.addEventListener("click", () => deleteApplicationRecord(app.id));
      list.append(card);
    });
  }

  function checkLocalDeadlineReminders() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    state.applications.forEach((app) => {
      if (!app.reminder_consent || !app.deadline_at) return;
      if (["submitted", "offer", "rejected", "withdrawn"].includes(app.status)) return;
      const d = daysUntil(app.deadline_at);
      if (d !== null && d >= 0 && d <= (app.reminder_days_before ?? 3)) {
        const key = `nm_notified_${app.id}_${new Date().toISOString().slice(0, 10)}`;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          new Notification("BREVIMO NEXTMOVE Deadline", { body: `${app.title} (${app.organization_name}) closes in ${d} day(s).` });
        }
      }
    });
  }

  /* ---------------- SKILL ROADMAPS ---------------- */
  function openInRoadmap(opp) {
    if ($("rm-opp-select")) $("rm-opp-select").value = opp.id;
    if ($("rm-target")) $("rm-target").value = `${opp.title} (${opp.organization_name})`;
    if ($("rm-skills")) $("rm-skills").value = (opp.required_skills || []).join(", ");
    activateTab("roadmaps");
  }

  async function handleRoadmapSubmit(event) {
    event.preventDefault();
    const btn = $("rm-submit");
    const statusEl = $("rm-status");
    const targetTitle = ($("rm-target").value || "").trim();
    const requiredSkills = splitTags($("rm-skills").value);
    const currentLevel = $("rm-level").value;
    const weeklyHours = Number($("rm-hours").value) || 6;

    btn.disabled = true;
    btn.textContent = "Building roadmap…";
    showStatus(statusEl, "Generating practical learning sequence with labeled effort estimates…");

    try {
      const res = await fetch("/api/nextmove-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "roadmap", targetTitle, requiredSkills, currentLevel, weeklyHours })
      });
      const data = await res.json();
      if (!res.ok || !data.roadmap) throw new Error(data.error || "Roadmap generation failed.");
      state.lastRoadmap = {
        opportunity_id: $("rm-opp-select").value || null,
        target_title: targetTitle,
        current_level: currentLevel,
        weekly_hours: weeklyHours,
        roadmap_json: data.roadmap
      };
      renderRoadmapView(data.roadmap, targetTitle);
      if ($("rm-save")) $("rm-save").hidden = false;
      if ($("rm-export")) $("rm-export").hidden = false;
      showStatus(statusEl, "Roadmap ready. All durations are labeled estimates—adjust to your pace.");
    } catch (err) {
      showStatus(statusEl, err.message || "Could not build roadmap right now.", true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Build Roadmap ↗";
    }
  }

  function renderRoadmapView(rm, title) {
    const out = $("rm-output");
    if (!out) return;
    const phasesHtml = (rm.phases || []).map((p) => `
      <div class="nm-phase">
        <span class="nm-meta">${esc(p.estimated_duration || "Estimated duration")}</span>
        <h4>${esc(p.phase)}</h4>
        <p><strong>Skills:</strong> ${esc((p.skills_covered || []).join(", "))}</p>
        <p><strong>Free learning paths:</strong> ${esc((p.free_resource_paths || []).join(" · "))}</p>
        <p><strong>Practice project:</strong> ${esc(p.practice_project || "")}</p>
        <p style="margin:0"><strong>Checkpoint:</strong> ${esc(p.checkpoint || "")}</p>
      </div>
    `).join("");

    out.innerHTML = `
      <div class="nm-card-soft" style="margin-bottom:14px">
        <span class="nm-meta">${esc(rm.estimated_total_weeks || "Estimated timeline")}</span>
        <h3 style="margin-top:4px">${esc(title)}</h3>
        <p style="margin:0">${esc(rm.summary || "")}</p>
      </div>
      ${phasesHtml}
      ${(rm.application_readiness_tips || []).length ? `<h4>Application Readiness Tips</h4><ul>${rm.application_readiness_tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    `;
  }

  function roadmapToMarkdown(item) {
    const rm = item.roadmap_json || {};
    const lines = [`# NEXTMOVE Skill Roadmap: ${item.target_title}`, "", `**Estimate:** ${rm.estimated_total_weeks || "Estimated"}`, "", rm.summary || "", ""];
    (rm.phases || []).forEach((p) => {
      lines.push(`## ${p.phase} (${p.estimated_duration || "Estimate"})`);
      lines.push(`- **Skills:** ${(p.skills_covered || []).join(", ")}`);
      lines.push(`- **Free Resource Paths:** ${(p.free_resource_paths || []).join("; ")}`);
      lines.push(`- **Practice Project:** ${p.practice_project || ""}`);
      lines.push(`- **Checkpoint:** ${p.checkpoint || ""}`, "");
    });
    return lines.join("\n");
  }

  async function saveCurrentRoadmap() {
    if (!state.lastRoadmap) return;
    const statusEl = $("rm-status");
    try {
      if (state.supabase && state.user) {
        const { data, error } = await state.supabase.from("nm_roadmaps").insert({ ...state.lastRoadmap, user_id: state.user.id }).select().single();
        if (error) throw error;
        state.roadmaps.unshift(data);
      } else {
        state.roadmaps.unshift({ id: "local-rm-" + Date.now(), ...state.lastRoadmap, created_at: new Date().toISOString() });
        writeLocal(LOCAL_KEYS.roadmaps, state.roadmaps);
      }
      renderSavedRoadmaps();
      showStatus(statusEl, "Roadmap saved.");
    } catch (err) {
      showStatus(statusEl, "Could not save roadmap: " + (err?.message || "Try again."), true);
    }
  }

  function renderSavedRoadmaps() {
    const wrap = $("nm-saved-roadmaps");
    if (!wrap) return;
    wrap.replaceChildren();
    if (!state.roadmaps.length) {
      wrap.innerHTML = `<div class="nm-empty" style="grid-column:1/-1"><p style="margin:0">No saved roadmaps yet.</p></div>`;
      return;
    }
    state.roadmaps.forEach((rm) => {
      const card = document.createElement("article");
      card.className = "nm-card-soft";
      card.innerHTML = `
        <span class="nm-meta">${esc(rm.current_level)} · ${esc(rm.weekly_hours)} hrs/wk</span>
        <h4 style="margin:6px 0">${esc(rm.target_title)}</h4>
        <div class="nm-actions">
          <button type="button" class="nm-btn" data-open-rm="${esc(rm.id)}">View</button>
          <button type="button" class="nm-btn" data-dl-rm="${esc(rm.id)}">Download .md</button>
        </div>
      `;
      card.querySelector("[data-open-rm]")?.addEventListener("click", () => {
        state.lastRoadmap = rm;
        renderRoadmapView(rm.roadmap_json, rm.target_title);
        if ($("rm-export")) $("rm-export").hidden = false;
      });
      card.querySelector("[data-dl-rm]")?.addEventListener("click", () => downloadFile("nextmove-roadmap.md", roadmapToMarkdown(rm), "text/markdown;charset=utf-8"));
      wrap.append(card);
    });
  }

  /* ---------------- PREFERENCES & PRIVACY CONTROLS ---------------- */
  function hydratePreferencesForm() {
    const p = state.preferences;
    if ($("pref-edu")) $("pref-edu").value = p.education_level || "";
    if ($("pref-skills")) $("pref-skills").value = (p.skills || []).join(", ");
    if ($("pref-interests")) $("pref-interests").value = (p.broad_interests || []).join(", ");
    if ($("pref-location")) $("pref-location").value = p.broad_location || "";
    if ($("pref-ai-consent")) $("pref-ai-consent").checked = p.consent_ai_matching === true;

    document.querySelectorAll("#pref-categories-chips .nm-chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", (p.preferred_categories || []).includes(chip.dataset.cat) ? "true" : "false");
    });
    document.querySelectorAll("#pref-modes-chips .nm-chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", (p.preferred_work_modes || []).includes(chip.dataset.mode) ? "true" : "false");
    });
  }

  async function handleSavePreferences(event) {
    event.preventDefault();
    const statusEl = $("pref-status");
    const prefs = {
      education_level: $("pref-edu").value || null,
      skills: splitTags($("pref-skills").value),
      broad_interests: splitTags($("pref-interests").value),
      preferred_categories: [...document.querySelectorAll('#pref-categories-chips .nm-chip[aria-pressed="true"]')].map((c) => c.dataset.cat),
      preferred_work_modes: [...document.querySelectorAll('#pref-modes-chips .nm-chip[aria-pressed="true"]')].map((c) => c.dataset.mode),
      broad_location: ($("pref-location").value || "").trim() || null,
      consent_ai_matching: Boolean($("pref-ai-consent").checked),
      updated_at: new Date().toISOString()
    };

    state.preferences = prefs;
    writeLocal(LOCAL_KEYS.prefs, prefs);

    if (state.supabase && state.user) {
      const { error } = await state.supabase.from("nm_user_preferences").upsert({ user_id: state.user.id, ...prefs }, { onConflict: "user_id" });
      if (error) {
        showStatus(statusEl, "Saved locally, but cloud sync failed: " + error.message, true);
        renderForYou();
        return;
      }
    }
    showStatus(statusEl, "Preferences saved. Your For You recommendations have been updated.");
    renderForYou();
  }

  async function handleDeleteAllData() {
    const statusEl = $("nm-privacy-status");
    if (!window.confirm("Permanently delete all your NEXTMOVE preferences, saved opportunities, applications, and roadmaps?")) return;

    Object.values(LOCAL_KEYS).forEach((k) => localStorage.removeItem(k));
    if (state.supabase && state.user) {
      await Promise.all([
        state.supabase.from("nm_user_preferences").delete().eq("user_id", state.user.id),
        state.supabase.from("nm_saved_opportunities").delete().eq("user_id", state.user.id),
        state.supabase.from("nm_applications").delete().eq("user_id", state.user.id),
        state.supabase.from("nm_roadmaps").delete().eq("user_id", state.user.id)
      ]);
    }
    state.preferences = { education_level: "", broad_interests: [], skills: [], preferred_categories: [], preferred_work_modes: [], broad_location: "", consent_ai_matching: true };
    state.savedIds = new Set();
    state.applications = [];
    state.roadmaps = [];
    hydratePreferencesForm();
    renderAll();
    showStatus(statusEl, "All your NEXTMOVE personal data has been deleted.");
  }

  /* ---------------- MODALS ---------------- */
  function openSubmitModal() {
    $("nm-submit-modal").hidden = false;
    $("sub-title")?.focus();
  }
  function closeSubmitModal() {
    $("nm-submit-modal").hidden = true;
  }

  function openAppModal(app = null) {
    $("app-edit-id").value = app?.id || "";
    $("app-opp-id").value = app?.opportunity_id || "";
    $("app-title").value = app?.title || "";
    $("app-org").value = app?.organization_name || "";
    $("app-url").value = app?.application_url || "";
    $("app-deadline").value = app?.deadline_at ? String(app.deadline_at).slice(0, 10) : "";
    $("app-status").value = app?.status || "saved";
    $("app-stage").value = app?.interview_stage || "";
    $("app-notes").value = app?.notes || "";
    $("app-remind-days").value = app?.reminder_days_before ?? 3;
    $("app-remind-consent").checked = Boolean(app?.reminder_consent);
    $("nm-app-modal").hidden = false;
    $("app-title")?.focus();
  }
  function closeAppModal() {
    $("nm-app-modal").hidden = true;
  }

  function renderAll() {
    renderHomeStats();
    renderOpportunities();
    renderForYou();
    renderApplications();
    renderSavedRoadmaps();
  }

  /* ---------------- EVENT BINDING ---------------- */
  function bindEvents() {
    ["flt-query", "flt-category", "flt-edu", "flt-mode", "flt-paid", "flt-deadline", "flt-location"].forEach((id) => {
      $(id)?.addEventListener("input", renderOpportunities);
      $(id)?.addEventListener("change", renderOpportunities);
    });
    $("flt-reset")?.addEventListener("click", resetFilters);
    $("nm-refresh-opps")?.addEventListener("click", loadPublicData);
    $("nm-explain-matches")?.addEventListener("click", explainMatchesWithAi);

    // Apply with AI
    $("apply-opp-select")?.addEventListener("change", (e) => {
      const opp = state.opportunities.find((o) => o.id === e.target.value);
      if (opp) openInApplyWithAi(opp);
    });
    $("nm-apply-form")?.addEventListener("submit", handleApplySubmit);
    $("apply-clear")?.addEventListener("click", () => {
      $("nm-apply-form").reset();
      $("apply-output").value = "";
      $("apply-status").hidden = true;
    });
    $("apply-copy")?.addEventListener("click", async () => {
      if (!$("apply-output").value) return;
      await navigator.clipboard.writeText($("apply-output").value);
      showStatus($("apply-status"), "Copied draft to clipboard.");
    });
    $("apply-download-md")?.addEventListener("click", () => downloadFile("nextmove-draft.md", $("apply-output").value || "", "text/markdown;charset=utf-8"));
    $("apply-download-txt")?.addEventListener("click", () => downloadFile("nextmove-draft.txt", $("apply-output").value || "", "text/plain;charset=utf-8"));
    $("apply-print")?.addEventListener("click", () => window.print());

    // Scam Shield
    $("nm-scam-form")?.addEventListener("submit", handleScamSubmit);
    $("scam-clear")?.addEventListener("click", () => {
      $("nm-scam-form").reset();
      state.lastScamScan = null;
      $("nm-scam-result").innerHTML = `<div class="nm-empty"><p style="margin:0">Paste a message or URL and run a check.</p></div>`;
    });

    // Applications
    $("nm-open-app-modal")?.addEventListener("click", () => openAppModal());
    $("nm-close-app-modal")?.addEventListener("click", closeAppModal);
    $("nm-app-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await saveApplicationRecord({
          opportunity_id: $("app-opp-id").value || null,
          title: $("app-title").value.trim(),
          organization_name: $("app-org").value.trim(),
          application_url: $("app-url").value.trim() || null,
          deadline_at: $("app-deadline").value ? new Date($("app-deadline").value + "T18:29:00Z").toISOString() : null,
          status: $("app-status").value,
          interview_stage: $("app-stage").value.trim() || null,
          notes: $("app-notes").value.trim() || null,
          reminder_days_before: Math.max(0, Math.min(30, Number($("app-remind-days").value) || 3)),
          reminder_consent: Boolean($("app-remind-consent").checked)
        }, $("app-edit-id").value);
        closeAppModal();
      } catch (err) {
        showStatus($("nm-apps-status"), "Could not save application: " + (err?.message || "Check fields."), true);
      }
    });
    $("nm-enable-notifs")?.addEventListener("click", async () => {
      if (!("Notification" in window)) {
        showStatus($("nm-apps-status"), "Browser notifications are not supported here. Use .ics Reminder downloads instead.");
        return;
      }
      const perm = await Notification.requestPermission();
      showStatus($("nm-apps-status"), perm === "granted" ? "Browser reminders enabled for consented deadlines." : "Notification permission not granted. You can still download .ics calendar reminders.");
      if (perm === "granted") checkLocalDeadlineReminders();
    });

    // Roadmaps
    $("rm-opp-select")?.addEventListener("change", (e) => {
      const opp = state.opportunities.find((o) => o.id === e.target.value);
      if (opp) openInRoadmap(opp);
    });
    $("nm-roadmap-form")?.addEventListener("submit", handleRoadmapSubmit);
    $("rm-save")?.addEventListener("click", saveCurrentRoadmap);
    $("rm-export")?.addEventListener("click", () => {
      if (state.lastRoadmap) downloadFile("nextmove-roadmap.md", roadmapToMarkdown(state.lastRoadmap), "text/markdown;charset=utf-8");
    });

    // Community Opportunity Submission
    $("nm-open-submit-modal")?.addEventListener("click", openSubmitModal);
    $("nm-close-submit-modal")?.addEventListener("click", closeSubmitModal);
    $("nm-submit-opp-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const st = $("sub-status");
      if (!state.supabase) {
        showStatus(st, "Database connection required to submit.", true);
        return;
      }
      try {
        const { error } = await state.supabase.from("nm_opportunity_submissions").insert({
          title: $("sub-title").value.trim(),
          organization_name: $("sub-org").value.trim(),
          category: $("sub-cat").value,
          application_url: $("sub-url").value.trim(),
          deadline_at: $("sub-deadline").value ? new Date($("sub-deadline").value + "T18:29:00Z").toISOString() : null,
          notes: $("sub-notes").value.trim() || null
        });
        if (error) throw error;
        $("nm-submit-opp-form").reset();
        showStatus(st, "Submitted for moderator review. Thank you for helping keep listings verified.");
      } catch (err) {
        showStatus(st, "Could not submit: " + (err?.message || "Please verify URL and fields."), true);
      }
    });

    // Preferences & Privacy
    document.querySelectorAll(".nm-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const pressed = chip.getAttribute("aria-pressed") === "true";
        chip.setAttribute("aria-pressed", pressed ? "false" : "true");
      });
    });
    $("nm-prefs-form")?.addEventListener("submit", handleSavePreferences);
    $("nm-export-data")?.addEventListener("click", () => {
      const payload = {
        exported_at: new Date().toISOString(),
        preferences: state.preferences,
        saved_opportunity_ids: [...state.savedIds],
        applications: state.applications,
        roadmaps: state.roadmaps
      };
      downloadFile("brevimo-nextmove-my-data.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
      showStatus($("nm-privacy-status"), "Exported your NEXTMOVE data as JSON.");
    });
    $("nm-delete-data")?.addEventListener("click", handleDeleteAllData);

    // Escape closes modals
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeSubmitModal();
        closeAppModal();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bindTabs();
    initSupabase();
    bindEvents();
    await loadAuth();
    await Promise.all([loadPublicData(), loadUserData()]);
  });
})();
