/* BREVIMO NEXTMOVE — Admin Moderation Desk
   Protected server-side by Supabase RLS private.is_admin(). */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let client = null;
  let adminUser = null;

  function slugify(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 90) + "-" + Date.now().toString(36).slice(-4);
  }

  function splitCsv(val) {
    return String(val || "").split(",").map((s) => s.trim()).filter(Boolean);
  }

  function showAdminStatus(message, isError = false) {
    const status = $("nma-form-status");
    if (!status) return;
    status.hidden = false;
    status.textContent = String(message || "");
    status.dataset.error = isError ? "true" : "false";
  }

  async function approveSubmission(sub) {
    try {
      const url = new URL(sub.application_url);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("The application link is not a safe HTTP(S) URL.");
      }
      const { data: existingRows, error: lookupError } = await client
        .from("nm_opportunities")
        .select("id, listing_status, verification_status")
        .eq("application_url", url.toString())
        .limit(1);
      if (lookupError) throw lookupError;
      const existing = Array.isArray(existingRows) ? existingRows[0] : null;
      const alreadyPublished = Boolean(existing &&
        ["active", "closing_soon", "expired"].includes(existing.listing_status) &&
        ["verified_official", "community_reviewed"].includes(existing.verification_status));
      if (existing && !alreadyPublished) {
        throw new Error("A listing with this URL already exists but is not publicly approved. Review it in All Listings first; this submission remains pending.");
      }
      if (!alreadyPublished) {
        const checkedAt = new Date().toISOString();
        const deadline = sub.deadline_at ? new Date(sub.deadline_at) : null;
        const deadlineIso = deadline && !Number.isNaN(deadline.getTime()) ? deadline.toISOString() : null;
        const isExpired = Boolean(deadlineIso && new Date(deadlineIso).getTime() < Date.now());
        const eligibility = String(sub.notes || "Check the official application portal for complete eligibility details.").trim().slice(0, 1200);
        const slugBase = String(sub.title || "opportunity").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 75);
        const slugSuffix = String(sub.id || "").replace(/-/g, "").slice(0, 8);
        const listing = {
          slug: `${slugBase || "opportunity"}-${slugSuffix}`,
          title: sub.title,
          organization_name: sub.organization_name,
          category: sub.category,
          work_mode: "not_specified",
          is_pan_india: false,
          education_levels: [],
          required_skills: [],
          eligibility_summary: eligibility.length >= 10 ? eligibility : "Check the official application portal for eligibility details.",
          application_url: url.toString(),
          source_name: "Community submission — moderator reviewed",
          source_url: url.toString(),
          origin_type: "community_submitted",
          verification_status: "community_reviewed",
          listing_status: isExpired ? "expired" : "active",
          deadline_at: deadlineIso,
          is_rolling: !deadlineIso,
          last_checked_at: checkedAt,
          updated_at: checkedAt,
          created_by: adminUser.id
        };
        const { error: publishError } = await client.from("nm_opportunities").insert(listing);
        if (publishError) throw publishError;
      }
      const { error: reviewError } = await client.from("nm_opportunity_submissions")
        .update({ review_status: "approved", reviewed_by: adminUser.id })
        .eq("id", sub.id).eq("review_status", "pending");
      if (reviewError) throw reviewError;
      showAdminStatus(alreadyPublished
        ? "Submission approved. A matching opportunity was already published; no duplicate was created."
        : "Submission approved and published as Community Reviewed — not Official Verified.");
      await loadAllQueues();
    } catch (err) {
      showAdminStatus("Approval / publish failed: " + (err?.message || "Check the record and permissions."), true);
    }
  }

  async function init() {
    const cfg = window.SIDECRAFT_CONFIG || {};
    const gate = $("nma-gate");
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) {
      gate.textContent = "Supabase client is not configured.";
      return;
    }
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });

    const { data: sessionData } = await client.auth.getSession();
    adminUser = sessionData?.session?.user || null;
    if (!adminUser) {
      gate.innerHTML = 'Sign in with a verified BREVIMO admin account to access moderation. <a href="/login">Sign in ↗</a>';
      return;
    }

    const { data: profile, error } = await client
      .from("profiles")
      .select("is_admin, email")
      .eq("id", adminUser.id)
      .maybeSingle();

    if (error || !profile?.is_admin) {
      gate.textContent = "Access denied. This account does not have BREVIMO admin moderation privileges.";
      return;
    }

    gate.textContent = `Verified admin session: ${profile.email || adminUser.email}`;
    $("nma-workspace").hidden = false;
    bindAdminEvents();
    await loadAllQueues();
  }

  async function loadAllQueues() {
    const [oppsRes, subRes, scamRes] = await Promise.all([
      client.from("nm_opportunities").select("*").order("updated_at", { ascending: false }).limit(100),
      client.from("nm_opportunity_submissions").select("*").eq("review_status", "pending").order("created_at", { ascending: false }).limit(40),
      client.from("nm_scam_reports").select("*").eq("moderation_status", "pending").order("created_at", { ascending: false }).limit(40)
    ]);

    renderOpps(oppsRes.data || []);
    renderSubmissions(subRes.data || []);
    renderScamReports(scamRes.data || []);
  }

  function renderOpps(rows) {
    const wrap = $("nma-opps-list");
    wrap.replaceChildren();
    if (!rows.length) {
      wrap.innerHTML = '<div class="nm-empty" style="grid-column:1/-1"><p style="margin:0">No opportunities in database yet. Use the form above to publish a verified listing.</p></div>';
      return;
    }
    rows.forEach((opp) => {
      const card = document.createElement("article");
      card.className = "nm-card-soft";
      card.innerHTML = `
        <div class="nm-opp-head">
          <strong>${esc(opp.title)}</strong>
          <span class="nm-badge">${esc(opp.listing_status)}</span>
        </div>
        <p style="margin:6px 0;font-size:13px">${esc(opp.organization_name)} · ${esc(opp.source_name)} · ${esc(opp.verification_status)}</p>
        <div class="nm-actions">
          <button type="button" class="nm-btn" data-edit="${esc(opp.id)}">Edit</button>
          <button type="button" class="nm-btn" data-expire="${esc(opp.id)}">Mark Expired</button>
          <button type="button" class="nm-btn nm-btn-danger" data-remove="${esc(opp.id)}">Remove</button>
        </div>
      `;
      card.querySelector("[data-edit]")?.addEventListener("click", () => fillForm(opp));
      card.querySelector("[data-expire]")?.addEventListener("click", async () => {
        await client.from("nm_opportunities").update({ listing_status: "expired", last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", opp.id);
        await loadAllQueues();
      });
      card.querySelector("[data-remove]")?.addEventListener("click", async () => {
        if (!window.confirm(`Remove "${opp.title}" from public view?`)) return;
        await client.from("nm_opportunities").update({ listing_status: "removed", verification_status: "removed", updated_at: new Date().toISOString() }).eq("id", opp.id);
        await loadAllQueues();
      });
      wrap.append(card);
    });
  }

  function renderSubmissions(rows) {
    const wrap = $("nma-submissions-list");
    wrap.replaceChildren();
    if (!rows.length) {
      wrap.innerHTML = '<div class="nm-empty"><p style="margin:0">No pending community submissions.</p></div>';
      return;
    }
    rows.forEach((sub) => {
      const card = document.createElement("div");
      card.className = "nm-card-soft";
      card.innerHTML = `
        <strong>${esc(sub.title)}</strong>
        <p style="margin:4px 0;font-size:13px">${esc(sub.organization_name)} · ${esc(sub.category)}</p>
        <p style="margin:4px 0;font-size:12px;overflow-wrap:anywhere">${esc(sub.application_url)}</p>
        ${sub.notes ? `<p style="margin:4px 0;font-size:12px">${esc(sub.notes)}</p>` : ""}
        <div class="nm-actions" style="margin-top:8px">
          <button type="button" class="nm-btn nm-btn-primary" data-prefill="${esc(sub.id)}">Load into Editor</button>
          <button type="button" class="nm-btn" data-approve="${esc(sub.id)}">Approve &amp; Publish</button>
          <button type="button" class="nm-btn nm-btn-danger" data-reject="${esc(sub.id)}">Reject</button>
        </div>
      `;
      card.querySelector("[data-prefill]")?.addEventListener("click", () => {
        $("nma-edit-id").value = "";
        $("nma-title").value = sub.title;
        $("nma-org").value = sub.organization_name;
        $("nma-source").value = "Community submission — moderator review";
        $("nma-category").value = sub.category;
        $("nma-url").value = sub.application_url;
        $("nma-eligibility").value = sub.notes || "Check official portal for complete eligibility.";
        $("nma-deadline").value = sub.deadline_at ? String(sub.deadline_at).slice(0, 10) : "";
        $("nma-ver").value = "community_reviewed";
      });
      card.querySelector("[data-approve]")?.addEventListener("click", () => approveSubmission(sub));
      card.querySelector("[data-reject]")?.addEventListener("click", async () => {
        await client.from("nm_opportunity_submissions").update({ review_status: "rejected", reviewed_by: adminUser.id }).eq("id", sub.id);
        await loadAllQueues();
      });
      wrap.append(card);
    });
  }

  function renderScamReports(rows) {
    const wrap = $("nma-scam-list");
    wrap.replaceChildren();
    if (!rows.length) {
      wrap.innerHTML = '<div class="nm-empty"><p style="margin:0">No pending Scam Shield reports.</p></div>';
      return;
    }
    rows.forEach((rep) => {
      const card = document.createElement("div");
      card.className = "nm-card-soft";
      card.innerHTML = `
        <div class="nm-opp-head">
          <strong>${esc(rep.submitted_domain || "Text report")}</strong>
          <span class="nm-badge nm-badge-warn">${esc(rep.risk_level)}</span>
        </div>
        <p style="margin:6px 0;font-size:13px">${esc(rep.summary_note)}</p>
        <div class="nm-actions">
          <button type="button" class="nm-btn" data-rev="${esc(rep.id)}">Mark Reviewed</button>
          <button type="button" class="nm-btn" data-dis="${esc(rep.id)}">Dismiss</button>
        </div>
      `;
      card.querySelector("[data-rev]")?.addEventListener("click", async () => {
        await client.from("nm_scam_reports").update({ moderation_status: "reviewed" }).eq("id", rep.id);
        await loadAllQueues();
      });
      card.querySelector("[data-dis]")?.addEventListener("click", async () => {
        await client.from("nm_scam_reports").update({ moderation_status: "dismissed" }).eq("id", rep.id);
        await loadAllQueues();
      });
      wrap.append(card);
    });
  }

  function fillForm(opp) {
    $("nma-edit-id").value = opp.id;
    $("nma-title").value = opp.title || "";
    $("nma-org").value = opp.organization_name || "";
    $("nma-source").value = opp.source_name || "";
    $("nma-category").value = opp.category || "internship";
    $("nma-mode").value = opp.work_mode || "not_specified";
    $("nma-url").value = opp.application_url || "";
    $("nma-eligibility").value = opp.eligibility_summary || "";
    $("nma-stipend").value = opp.stipend_or_benefit || "";
    $("nma-deadline").value = opp.deadline_at ? String(opp.deadline_at).slice(0, 10) : "";
    $("nma-skills").value = (opp.required_skills || []).join(", ");
    $("nma-edu").value = (opp.education_levels || []).join(", ");
    $("nma-status").value = opp.listing_status || "active";
    $("nma-ver").value = opp.verification_status || "unverified";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bindAdminEvents() {
    $("nma-refresh-all")?.addEventListener("click", loadAllQueues);
    $("nma-reset-btn")?.addEventListener("click", () => {
      $("nma-opp-form").reset();
      $("nma-edit-id").value = "";
    });
    $("nma-opp-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const st = $("nma-form-status");
      const editId = $("nma-edit-id").value;
      const deadlineVal = $("nma-deadline").value;
      const stipendVal = $("nma-stipend").value.trim();
      const payload = {
        title: $("nma-title").value.trim(),
        organization_name: $("nma-org").value.trim(),
        source_name: $("nma-source").value.trim(),
        category: $("nma-category").value,
        work_mode: $("nma-mode").value,
        application_url: $("nma-url").value.trim(),
        eligibility_summary: $("nma-eligibility").value.trim(),
        stipend_or_benefit: stipendVal || null,
        is_paid: stipendVal ? true : null,
        deadline_at: deadlineVal ? new Date(deadlineVal + "T18:29:00Z").toISOString() : null,
        is_rolling: !deadlineVal,
        required_skills: splitCsv($("nma-skills").value),
        education_levels: splitCsv($("nma-edu").value),
        listing_status: $("nma-status").value,
        verification_status: $("nma-ver").value,
        last_checked_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      try {
        if (editId) {
          const { error } = await client.from("nm_opportunities").update(payload).eq("id", editId);
          if (error) throw error;
          st.hidden = false;
          st.textContent = "Listing updated.";
        } else {
          payload.slug = slugify(payload.title);
          payload.created_by = adminUser.id;
          const { error } = await client.from("nm_opportunities").insert(payload);
          if (error) throw error;
          st.hidden = false;
          st.textContent = "Verified listing published.";
        }
        $("nma-opp-form").reset();
        $("nma-edit-id").value = "";
        await loadAllQueues();
      } catch (err) {
        st.hidden = false;
        st.textContent = "Save failed: " + (err?.message || "Check fields and permissions.");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
