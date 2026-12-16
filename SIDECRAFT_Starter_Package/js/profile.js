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

  function message(target, text, error = false) {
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
    $("profile-summary-email").textContent = user.email || "Email unavailable";
    $("profile-created").textContent = "Joined " + (user.created_at ? new Date(user.created_at).toLocaleDateString() : "date unavailable");
    $("profile-verification").textContent = user.email_confirmed_at ? "Email verified" : "Email not yet verified";
    setAvatar(profile.avatar_url || "", name);
  }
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
    fillProfile(data, signedInUser);
    message(status, "Your private profile is ready. Only you and authorised administrators can view it.");
  }

  $("profile-avatar-url").addEventListener("input", () => {
    const url = $("profile-avatar-url").value.trim();
    if (url && !safeHttpUrl(url)) { setAvatar("", $("profile-display-name").value); return; }
    setAvatar(url, $("profile-display-name").value);
  });
  $("profile-display-name").addEventListener("input", () => setAvatar($("profile-avatar-url").value.trim(), $("profile-display-name").value));
  $("profile-bio").addEventListener("input", () => $("profile-bio-count").textContent = $("profile-bio").value.length);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!signedInUser) return;
    const display_name = $("profile-display-name").value.trim();
    const usernameRaw = $("profile-username").value.trim();
    const username = usernameRaw ? usernameRaw.toLowerCase() : null;
    const website = $("profile-website").value.trim();
    const avatar_url = $("profile-avatar-url").value.trim();
    if (!display_name) { message(status, "Enter your full name.", true); return; }
    if (username && !/^[a-z0-9_]{3,24}$/.test(username)) {
      message(status, "Username must be 3–24 characters and contain only letters, numbers or underscores.", true); return;
    }
    if (website && !safeHttpUrl(website)) { message(status, "Enter a valid website URL starting with https:// or http://.", true); return; }
    if (avatar_url && !safeHttpUrl(avatar_url)) { message(status, "Profile photo URL must start with https:// or http://.", true); return; }
    const button = $("profile-save");
    button.disabled = true; button.textContent = "Saving profile…";
    message(status, "Saving your profile securely…");
    const values = {
      display_name, username,
      job_title: $("profile-job-title").value.trim() || null,
      location: $("profile-location").value.trim() || null,
      website: website || null,
      avatar_url: avatar_url || null,
      bio: $("profile-bio").value.trim() || null,
      updated_at: new Date().toISOString()
    };
    const { error } = await sb.from("profiles").update(values).eq("id", signedInUser.id);
    if (error) {
      const text = /duplicate key|unique constraint/i.test(error.message)
        ? "That username is already taken. Choose another one."
        : "Profile could not be saved: " + error.message;
      message(status, text, true);
      button.disabled = false; button.textContent = "Save profile changes ↗";
      return;
    }
    const { error: metadataError } = await sb.auth.updateUser({ data: { display_name } });
    signedInUser.user_metadata = { ...(signedInUser.user_metadata || {}), display_name };
    $("profile-summary-name").textContent = display_name;
    setAvatar(avatar_url, display_name);
    message(status, metadataError
      ? "Profile saved. Your sign-in profile name could not be refreshed, but your details are safe."
      : "Profile saved successfully.");
    button.disabled = false; button.textContent = "Save profile changes ↗";
  });

  $("profile-password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("profile-new-password").value;
    const confirmPassword = $("profile-confirm-password").value;
    const target = $("profile-password-status");
    if (password.length < 8) { message(target, "Choose a password with at least 8 characters.", true); return; }
    if (password !== confirmPassword) { message(target, "The passwords do not match.", true); return; }
    const button = $("profile-password-save");
    button.disabled = true; button.textContent = "Updating…";
    const { error } = await sb.auth.updateUser({ password });
    button.disabled = false; button.textContent = "Update password ↗";
    if (error) { message(target, "Password update failed: " + error.message, true); return; }
    $("profile-password-form").reset();
    message(target, "Password updated successfully.");
  });

  $("profile-signout").addEventListener("click", async () => {
    const button = $("profile-signout");
    button.disabled = true; button.textContent = "Signing out…";
    const { error } = await sb.auth.signOut();
    if (error) { button.disabled = false; button.textContent = "Sign out ↗"; message(status, error.message, true); return; }
    location.replace("/login.html");
  });

  loadProfile().catch(error => message(status, "Could not load your profile: " + error.message, true));
});