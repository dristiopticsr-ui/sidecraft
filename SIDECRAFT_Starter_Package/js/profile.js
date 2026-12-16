document.addEventListener("DOMContentLoaded", () => {
  const cfg = window.SIDECRAFT_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const form = $("profile-form"), status = $("profile-status");
  if (!form || !status) return;
  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) {
    status.textContent = "Account service is unavailable. Please try again later.";
    return;
  }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let signedInUser = null;
  let profileData = null;

  function message(target, text, error = false) {
    if (!target) return;
    target.textContent = text || "";
    target.classList.toggle("is-error", Boolean(error));
  }
  function safeHttpUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch (_) { return null; }
  }
  function initials(value) {
    return String(value || "S").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase() || "S";
  }
  function setAvatar(url, name) {
    const image = $("profile-avatar-preview"), fallback = $("profile-avatar-fallback");
    const safe = url ? safeHttpUrl(url) : "";
    if (safe) {
      image.src = safe;
      image.hidden = false;
      fallback.hidden = true;
      image.onerror = () => { image.hidden = true; fallback.hidden = false; };
    } else {
      image.removeAttribute("src");
      image.hidden = true;
      fallback.hidden = false;
    }
    fallback.textContent = initials(name);
  }
  function updateCompleteness(source) {
    const checks = [
      Boolean(String(source.display_name || "").trim()),
      Boolean(String(source.username || "").trim()),
      Boolean(String(source.job_title || "").trim()),
      Boolean(String(source.location || "").trim()),
      Boolean(String(source.website || "").trim()),
      Boolean(String(source.avatar_url || "").trim()),
      Boolean(String(source.bio || "").trim())
    ];
    const done = checks.filter(Boolean).length;
    const percent = Math.round(done / checks.length * 100);
    $("profile-completion-percent").textContent = percent + "%";
    $("profile-progress-fill").style.width = percent + "%";
    const hint = percent === 100
      ? "Your profile is complete."
      : done === 0
        ? "Add your name, username and a few details to get started."
        : (checks.length - done) + " useful profile detail(s) still missing.";
    $("profile-completion-hint").textContent = hint;
  }
  function fillProfile(profile, user) {
    const metadata = user.user_metadata || {};
    const name = profile.display_name || metadata.display_name || metadata.name || "";
    $("profile-display-name").value = name;
    $("profile-username").value = profile.username || "";
    $("profile-job-title").value = profile.job_title || "";
    $("profile-location").value = profile.location || "";
    $("profile-website").value = profile.website || "";
    $("profile-avatar-url").value = profile.avatar_url || "";
    $("profile-bio").value = profile.bio || "";
    $("profile-bio-count").textContent = ($("profile-bio").value || "").length;
    $("profile-summary-name").textContent = name || "Your SIDECRAFT profile";
    $("profile-summary-email").textContent = profile.email || user.email || "Email unavailable";
    $("profile-created").textContent = "Joined " + (user.created_at ? new Date(user.created_at).toLocaleDateString() : "date unavailable");
    $("profile-verification").textContent = user.email_confirmed_at ? "Email verified" : "Email not yet verified";
    $("profile-new-email").placeholder = user.email || "new-address@example.com";
    $("profile-resend-confirmation").hidden = Boolean(user.email_confirmed_at);
    setAvatar(profile.avatar_url || "", name);
    updateCompleteness(profile);
  }
  function attachPasswordToggle(input) {
    if (!input || input.dataset.visibilityToggle === "true") return;
    input.dataset.visibilityToggle = "true";
    const wrapper = document.createElement("span");
    wrapper.className = "account-password-field";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.append(input);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "account-password-toggle";
    toggle.textContent = "Show";
    toggle.setAttribute("aria-label", "Show password");
    toggle.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = show ? "Hide" : "Show";
      toggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
    wrapper.append(toggle);
  }
  document.querySelectorAll('input[type="password"]').forEach(attachPasswordToggle);

  async function loadProfile() {
    const { data: userData, error: userError } = await sb.auth.getUser();
    if (userError) throw userError;
    signedInUser = userData && userData.user;
    if (!signedInUser) {
      location.replace("/login.html");
      return;
    }
    const { data, error } = await sb.from("profiles")
      .select("id,email,display_name,username,avatar_url,bio,website,location,job_title,created_at,updated_at")
      .eq("id", signedInUser.id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Your profile record is not ready yet. Please sign out and sign in again, or contact SIDECRAFT support.");
    profileData = data;
    fillProfile(data, signedInUser);
    const params = new URLSearchParams(location.search);
    if (params.has("email-change")) {
      message($("profile-email-status"), "Email confirmation completed. Your account email is now refreshed.");
      history.replaceState({}, "", location.pathname);
    } else {
      message(status, "Your private profile is ready. Only you and authorised administrators can view it.");
    }
  }

  function currentProfileDraft() {
    return {
      display_name: $("profile-display-name").value.trim(),
      username: $("profile-username").value.trim().toLowerCase(),
      job_title: $("profile-job-title").value.trim(),
      location: $("profile-location").value.trim(),
      website: $("profile-website").value.trim(),
      avatar_url: $("profile-avatar-url").value.trim(),
      bio: $("profile-bio").value.trim()
    };
  }

  $("profile-avatar-url").addEventListener("input", () => {
    const url = $("profile-avatar-url").value.trim();
    if (url && !safeHttpUrl(url)) { setAvatar("", $("profile-display-name").value); return; }
    setAvatar(url, $("profile-display-name").value);
    updateCompleteness(currentProfileDraft());
  });
  ["profile-display-name", "profile-username", "profile-job-title", "profile-location", "profile-website", "profile-bio"].forEach(id => {
    $(id).addEventListener("input", () => {
      if (id === "profile-display-name") setAvatar($("profile-avatar-url").value.trim(), $("profile-display-name").value);
      if (id === "profile-bio") $("profile-bio-count").textContent = $("profile-bio").value.length;
      updateCompleteness(currentProfileDraft());
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!signedInUser) return;
    const draft = currentProfileDraft();
    const username = draft.username || null;
    if (!draft.display_name) { message(status, "Enter your full name.", true); return; }
    if (username && !/^[a-z0-9_]{3,24}$/.test(username)) {
      message(status, "Username must be 3–24 characters and contain only letters, numbers or underscores.", true); return;
    }
    if (draft.website && !safeHttpUrl(draft.website)) { message(status, "Enter a valid website URL starting with https:// or http://.", true); return; }
    if (draft.avatar_url && !safeHttpUrl(draft.avatar_url)) { message(status, "Profile photo URL must start with https:// or http://.", true); return; }
    const button = $("profile-save");
    button.disabled = true; button.textContent = "Saving profile…";
    message(status, "Saving your profile securely…");
    const values = {
      display_name: draft.display_name, username,
      job_title: draft.job_title || null,
      location: draft.location || null,
      website: draft.website || null,
      avatar_url: draft.avatar_url || null,
      bio: draft.bio || null,
      updated_at: new Date().toISOString()
    };
    try {
      const { data, error } = await sb.from("profiles").update(values)
        .eq("id", signedInUser.id)
        .select("id,email,display_name,username,avatar_url,bio,website,location,job_title,created_at,updated_at")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No profile row was updated. Refresh the page and try again.");
      profileData = data;
      const { error: metadataError } = await sb.auth.updateUser({ data: { display_name: draft.display_name } });
      signedInUser.user_metadata = { ...(signedInUser.user_metadata || {}), display_name: draft.display_name };
      $("profile-summary-name").textContent = draft.display_name;
      setAvatar(draft.avatar_url, draft.display_name);
      updateCompleteness(data);
      message(status, metadataError
        ? "Profile saved. Your sign-in profile name could not be refreshed, but your details are safe."
        : "Profile saved successfully.");
    } catch (error) {
      const text = /duplicate key|unique constraint/i.test(error.message)
        ? "That username is already taken. Choose another one."
        : "Profile could not be saved: " + error.message;
      message(status, text, true);
    } finally {
      button.disabled = false; button.textContent = "Save profile changes ↗";
    }
  });

  $("profile-email-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!signedInUser) return;
    const target = $("profile-email-status");
    const nextEmail = $("profile-new-email").value.trim().toLowerCase();
    const button = $("profile-email-save");
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      message(target, "Enter a valid email address.", true); return;
    }
    if (nextEmail === String(signedInUser.email || "").toLowerCase()) {
      message(target, "This is already your current email address.", true); return;
    }
    button.disabled = true; button.textContent = "Requesting change…";
    message(target, "Sending a secure email-change confirmation…");
    try {
      const { error } = await sb.auth.updateUser(
        { email: nextEmail },
        { emailRedirectTo: location.origin + "/profile.html?email-change=1" }
      );
      if (error) throw error;
      $("profile-email-form").reset();
      message(target, "Request sent. Open the confirmation email(s) sent by Supabase. Your current email stays active until the change is verified.");
    } catch (error) {
      message(target, "Email change could not be requested: " + error.message, true);
    } finally {
      button.disabled = false; button.textContent = "Request email change ↗";
    }
  });

  $("profile-resend-confirmation").addEventListener("click", async () => {
    const button = $("profile-resend-confirmation");
    button.disabled = true; button.textContent = "Sending…";
    const { error } = await sb.auth.resend({
      type: "signup",
      email: signedInUser.email,
      options: { emailRedirectTo: location.origin + "/profile.html" }
    });
    button.disabled = false; button.textContent = "Resend verification email";
    if (error) message($("profile-email-status"), "Could not resend the email: " + error.message, true);
    else message($("profile-email-status"), "A new verification email was requested. Check your inbox and spam folder.");
  });

  $("profile-password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const currentPassword = $("profile-current-password").value;
    const password = $("profile-new-password").value;
    const confirmPassword = $("profile-confirm-password").value;
    const target = $("profile-password-status");
    if (!currentPassword) { message(target, "Enter your current password to confirm this change.", true); return; }
    if (password.length < 8) { message(target, "Choose a password with at least 8 characters.", true); return; }
    if (password !== confirmPassword) { message(target, "The passwords do not match.", true); return; }
    const button = $("profile-password-save");
    button.disabled = true; button.textContent = "Verifying…";
    try {
      const { error: verifyError } = await sb.auth.signInWithPassword({
        email: signedInUser.email,
        password: currentPassword
      });
      if (verifyError) throw new Error("Your current password is incorrect. Check it and try again.");
      button.textContent = "Updating…";
      const { error } = await sb.auth.updateUser({ password, currentPassword });
      if (error) throw error;
      $("profile-password-form").reset();
      message(target, "Password updated successfully.");
    } catch (error) {
      message(target, "Password update failed: " + error.message, true);
    } finally {
      button.disabled = false; button.textContent = "Update password ↗";
    }
  });

  $("profile-export").addEventListener("click", () => {
    if (!profileData || !signedInUser) {
      message($("profile-export-status"), "Your profile is not ready to export yet.", true);
      return;
    }
    const payload = {
      exported_at: new Date().toISOString(),
      account: {
        email: signedInUser.email || null,
        email_verified: Boolean(signedInUser.email_confirmed_at),
        created_at: signedInUser.created_at || null
      },
      profile: profileData
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "sidecraft-my-account-data.json";
    document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    message($("profile-export-status"), "Your profile data copy has been downloaded.");
  });

  $("profile-signout").addEventListener("click", async () => {
    const button = $("profile-signout");
    button.disabled = true; button.textContent = "Signing out…";
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (error) { button.disabled = false; button.textContent = "Sign out ↗"; message(status, error.message, true); return; }
    location.replace("/login.html?signedout=1");
  });

  $("profile-signout-all").addEventListener("click", async () => {
    const button = $("profile-signout-all"), target = $("profile-session-status");
    if (!confirm("Sign out this SIDECRAFT account on all devices? You will need to sign in again everywhere.")) return;
    button.disabled = true; button.textContent = "Signing out everywhere…";
    const { error } = await sb.auth.signOut({ scope: "global" });
    if (error) {
      button.disabled = false; button.textContent = "Sign out of all devices ↗";
      message(target, "Could not sign out all devices: " + error.message, true);
      return;
    }
    location.replace("/login.html?signedout=all");
  });

  loadProfile().catch(error => message(status, "Could not load your profile: " + error.message, true));
});
