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
  let pendingAvatarBlob = null;
  let pendingAvatarPreviewUrl = "";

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
  function currentDeviceLabel() {
    const ua = navigator.userAgent || "";
    const browser = /Edg\//.test(ua) ? "Microsoft Edge" :
      /SamsungBrowser\//.test(ua) ? "Samsung Internet" :
      /Firefox\//.test(ua) ? "Firefox" :
      /Chrome\//.test(ua) ? "Chrome" :
      /Safari\//.test(ua) ? "Safari" : "Current browser";
    const platform = /Android/i.test(ua) ? "Android" :
      /iPhone|iPad|iPod/i.test(ua) ? "iOS" :
      /Windows/i.test(ua) ? "Windows" :
      /Mac OS/i.test(ua) ? "macOS" :
      /Linux/i.test(ua) ? "Linux" : "this device";
    return browser + " on " + platform;
  }
  function showAccountActivity(profile, user) {
    const lastSignIn = profile.last_sign_in_at || user.last_sign_in_at;
    $("profile-last-signin").textContent = lastSignIn
      ? new Date(lastSignIn).toLocaleString()
      : "No sign-in record available yet";
    $("profile-activity-created").textContent = user.created_at
      ? new Date(user.created_at).toLocaleDateString()
      : "Not available";
    $("profile-activity-email").textContent = user.email_confirmed_at ? "Verified" : "Pending verification";
    $("profile-activity-device").textContent = currentDeviceLabel();
  }
  function initials(value) {
    return String(value || "S").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase() || "S";
  }
  function setAvatar(url, name) {
    const image = $("profile-avatar-preview"), fallback = $("profile-avatar-fallback");
    const safe = url ? (String(url).startsWith("blob:") ? url : safeHttpUrl(url)) : "";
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
    $("profile-avatar-url").value = profile.avatar_url || metadata.avatar_url || metadata.picture || metadata.photo_url || "";
    $("profile-bio").value = profile.bio || "";
    $("profile-bio-count").textContent = ($("profile-bio").value || "").length;
    $("profile-summary-name").textContent = name || "Your SIDECRAFT profile";
    $("profile-summary-email").textContent = profile.email || user.email || "Email unavailable";
    $("profile-created").textContent = "Joined " + (user.created_at ? new Date(user.created_at).toLocaleDateString() : "date unavailable");
    $("profile-verification").textContent = user.email_confirmed_at ? "Email verified" : "Email not yet verified";
    showAccountActivity(profile, user);
    $("profile-new-email").placeholder = user.email || "new-address@example.com";
    $("profile-resend-confirmation").hidden = Boolean(user.email_confirmed_at);
    setAvatar(profile.avatar_url || metadata.avatar_url || metadata.picture || metadata.photo_url || "", name);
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
  function attachPasswordGuidance(passwordField, confirmField) {
    if (!passwordField || passwordField.dataset.guidanceAdded === "true") return;
    passwordField.dataset.guidanceAdded = "true";
    const label = passwordField.closest("label");
    if (!label) return;
    const box = document.createElement("div");
    box.className = "password-guidance";
    const heading = document.createElement("div");
    heading.className = "password-guidance-heading";
    const title = document.createElement("span"); title.textContent = "PASSWORD STRENGTH";
    const state = document.createElement("strong"); state.textContent = "Not entered";
    heading.append(title, state);
    const track = document.createElement("div"); track.className = "password-strength-track";
    track.setAttribute("role", "meter"); track.setAttribute("aria-valuemin", "0"); track.setAttribute("aria-valuemax", "4");
    const fill = document.createElement("span"); track.append(fill);
    const tests = [
      ["At least 8 characters", value => value.length >= 8],
      ["Uppercase and lowercase", value => /[a-z]/.test(value) && /[A-Z]/.test(value)],
      ["At least one number", value => /[0-9]/.test(value)],
      ["A symbol for extra protection", value => /[^A-Za-z0-9]/.test(value)]
    ];
    const list = document.createElement("ul"); list.className = "password-check-list";
    const rows = tests.map(([text]) => {
      const item = document.createElement("li"), mark = document.createElement("span"), copy = document.createElement("span");
      mark.textContent = "○"; mark.setAttribute("aria-hidden", "true"); copy.textContent = text;
      item.append(mark, copy); list.append(item); return { item, mark };
    });
    box.append(heading, track, list); label.append(box);
    let match = null;
    if (confirmField?.closest("label")) {
      match = document.createElement("span"); match.className = "password-match-note"; match.setAttribute("aria-live", "polite");
      match.textContent = "Re-enter the same password."; confirmField.closest("label").append(match);
    }
    const update = () => {
      const value = passwordField.value || "", results = tests.map(([, test]) => test(value)), score = results.filter(Boolean).length;
      state.textContent = !value ? "Not entered" : value.length < 8 ? "Too short" : score === 4 ? "Strong" : score === 3 ? "Good" : score === 2 ? "Fair" : "Needs improvement";
      track.setAttribute("aria-valuenow", String(score)); track.dataset.strength = !value ? "empty" : value.length < 8 ? "short" : score === 4 ? "strong" : score === 3 ? "good" : score === 2 ? "fair" : "weak";
      fill.style.width = (score / 4 * 100) + "%";
      rows.forEach(({item,mark}, index) => { item.classList.toggle("is-met", results[index]); mark.textContent = results[index] ? "✓" : "○"; });
      if (match && confirmField) {
        const has = !!confirmField.value, matched = has && confirmField.value === value;
        match.textContent = matched ? "Passwords match." : has ? "Passwords do not match yet." : "Re-enter the same password.";
        match.classList.toggle("is-match", !!matched); match.classList.toggle("is-mismatch", has && !matched);
      }
    };
    passwordField.addEventListener("input", update); confirmField?.addEventListener("input", update); update();
  }
  attachPasswordGuidance($("profile-new-password"), $("profile-confirm-password"));

  async function loadProfile() {
    const { data: userData, error: userError } = await sb.auth.getUser();
    if (userError) throw userError;
    signedInUser = userData && userData.user;
    if (!signedInUser) {
      location.replace("/login.html");
      return;
    }
    const { data, error } = await sb.from("profiles")
      .select("id,email,display_name,username,avatar_url,bio,website,location,job_title,created_at,updated_at,last_sign_in_at")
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

  function providerAvatarUrl(user) {
    const metadata = user?.user_metadata || {};
    return metadata.avatar_url || metadata.picture || metadata.photo_url || "";
  }
  function clearPendingAvatar() {
    pendingAvatarBlob = null;
    if (pendingAvatarPreviewUrl) URL.revokeObjectURL(pendingAvatarPreviewUrl);
    pendingAvatarPreviewUrl = "";
  }
  $("profile-photo-choose").addEventListener("click", () => $("profile-photo-file").click());
  $("profile-photo-file").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const photoStatus = $("profile-photo-status");
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!allowed.includes(file.type)) {
      message(photoStatus, "Choose a JPG, PNG, WEBP or AVIF image.", true);
      event.target.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      message(photoStatus, "Image is larger than 8 MB. Choose a smaller photo.", true);
      event.target.value = "";
      return;
    }
    try {
      if (!window.SidecraftImageCropper) throw new Error("The image crop tool could not load. Refresh the page and try again.");
      message(photoStatus, "Open the crop tool and frame your photo…");
      const blob = await window.SidecraftImageCropper.open(file, {
        aspectRatio: 1, outputWidth: 720, quality: 0.9, title: "Crop profile photo"
      });
      if (!blob) {
        message(photoStatus, "Photo selection cancelled. Your current photo is unchanged.");
        return;
      }
      clearPendingAvatar();
      pendingAvatarBlob = blob;
      pendingAvatarPreviewUrl = URL.createObjectURL(blob);
      $("profile-avatar-url").value = "";
      setAvatar(pendingAvatarPreviewUrl, $("profile-display-name").value);
      updateCompleteness(currentProfileDraft());
      message(photoStatus, "Photo cropped and ready. Select Save profile changes to apply it.");
    } catch (error) {
      message(photoStatus, "Photo could not be prepared: " + (error.message || "Please try another image."), true);
    } finally {
      event.target.value = "";
    }
  });
  $("profile-photo-reset").addEventListener("click", () => {
    clearPendingAvatar();
    const accountPhoto = providerAvatarUrl(signedInUser);
    $("profile-avatar-url").value = accountPhoto;
    setAvatar(accountPhoto, $("profile-display-name").value);
    updateCompleteness(currentProfileDraft());
    message($("profile-photo-status"), accountPhoto
      ? "Your email account photo is selected. Save your profile to apply it."
      : "No email account photo is available. Your initials will be shown instead.");
  });
  ["profile-display-name", "profile-username", "profile-job-title", "profile-location", "profile-website", "profile-bio"].forEach(id => {
    $(id).addEventListener("input", () => {
      if (id === "profile-display-name") setAvatar($("profile-avatar-url").value.trim(), $("profile-display-name").value);
      if (id === "profile-bio") $("profile-bio-count").textContent = $("profile-bio").value.length;
      updateCompleteness(currentProfileDraft());
    });
  });

  function managedAvatarPath(url) {
    const base = String(cfg.SUPABASE_URL || "").replace(/\/$/, "") + "/storage/v1/object/public/profile-avatars/";
    if (!url || !String(url).startsWith(base)) return "";
    try { return decodeURIComponent(String(url).slice(base.length).split("?")[0]); }
    catch (_) { return ""; }
  }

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
    if (draft.avatar_url && !safeHttpUrl(draft.avatar_url)) { message(status, "The selected profile photo is not a valid image URL.", true); return; }

    const button = $("profile-save");
    const previousAvatarUrl = profileData?.avatar_url || "";
    let avatarUrl = draft.avatar_url;
    let uploadedPath = "";
    button.disabled = true;
    button.textContent = pendingAvatarBlob ? "Uploading photo…" : "Saving profile…";
    message(status, pendingAvatarBlob ? "Uploading your cropped photo securely…" : "Saving your profile securely…");

    try {
      if (pendingAvatarBlob) {
        const fileName = (window.crypto?.randomUUID?.() || (Date.now() + "-" + Math.random().toString(36).slice(2))) + ".webp";
        uploadedPath = signedInUser.id + "/" + fileName;
        const { error: uploadError } = await sb.storage.from("profile-avatars").upload(uploadedPath, pendingAvatarBlob, {
          contentType: "image/webp", cacheControl: "31536000", upsert: false
        });
        if (uploadError) throw uploadError;
        const { data: publicData } = sb.storage.from("profile-avatars").getPublicUrl(uploadedPath);
        avatarUrl = publicData?.publicUrl || "";
        if (!avatarUrl) throw new Error("The uploaded photo URL could not be created.");
      }

      const values = {
        display_name: draft.display_name, username,
        job_title: draft.job_title || null,
        location: draft.location || null,
        website: draft.website || null,
        avatar_url: avatarUrl || null,
        bio: draft.bio || null,
        updated_at: new Date().toISOString()
      };
      button.textContent = "Saving profile…";
      const { data, error } = await sb.from("profiles").update(values)
        .eq("id", signedInUser.id)
        .select("id,email,display_name,username,avatar_url,bio,website,location,job_title,created_at,updated_at")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No profile row was updated. Refresh the page and try again.");

      profileData = data;
      const { error: metadataError } = await sb.auth.updateUser({
        data: { display_name: draft.display_name, avatar_url: avatarUrl || null }
      });
      signedInUser.user_metadata = {
        ...(signedInUser.user_metadata || {}),
        display_name: draft.display_name,
        avatar_url: avatarUrl || null
      };
      $("profile-avatar-url").value = avatarUrl || "";
      $("profile-summary-name").textContent = draft.display_name;
      setAvatar(avatarUrl || providerAvatarUrl(signedInUser), draft.display_name);
      clearPendingAvatar();
      message($("profile-photo-status"), avatarUrl ? "Profile photo saved successfully." : "Your email photo or initials will be used.");
      updateCompleteness(data);

      const authState = window.SIDECRAFT_AUTH || {};
      authState.profile = { ...(authState.profile || {}), ...data };
      authState.user = signedInUser;
      window.SIDECRAFT_AUTH = authState;
      window.dispatchEvent(new CustomEvent("sidecraft:profile-updated", { detail: { profile: authState.profile } }));

      const oldManagedPath = managedAvatarPath(previousAvatarUrl);
      if (oldManagedPath && oldManagedPath !== uploadedPath && oldManagedPath.startsWith(signedInUser.id + "/")) {
        await sb.storage.from("profile-avatars").remove([oldManagedPath]).catch(() => {});
      }
      message(status, metadataError
        ? "Profile saved. Your sign-in profile name or photo could not be refreshed, but your profile details are safe."
        : "Profile saved successfully.");
    } catch (error) {
      if (uploadedPath) await sb.storage.from("profile-avatars").remove([uploadedPath]).catch(() => {});
      const text = /duplicate key|unique constraint/i.test(error.message)
        ? "That username is already taken. Choose another one."
        : "Profile could not be saved: " + error.message;
      message(status, text, true);
    } finally {
      button.disabled = false;
      button.textContent = "Save profile changes ↗";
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
        { emailRedirectTo: location.origin + "/login.html?email-change=1" }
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
      try {
        const { data: refreshed } = await sb.auth.getUser();
        if (refreshed?.user) {
          signedInUser = refreshed.user;
          const { data: latestProfile } = await sb.from("profiles").select("last_sign_in_at").eq("id", signedInUser.id).maybeSingle();
          if (latestProfile) showAccountActivity(latestProfile, signedInUser);
        }
      } catch (_) { /* The password change already succeeded; keep the existing activity summary. */ }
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
        created_at: signedInUser.created_at || null,
        last_sign_in_at: profileData.last_sign_in_at || signedInUser.last_sign_in_at || null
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
