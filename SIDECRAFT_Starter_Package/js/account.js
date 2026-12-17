document.addEventListener("DOMContentLoaded", () => {
  const config = window.SIDECRAFT_CONFIG || {};
  const form = document.getElementById("account-form");
  const status = document.getElementById("account-status");
  const submit = document.getElementById("account-submit");
  const reset = document.getElementById("reset-password");
  const googleButton = document.getElementById("google-signin");
  const socialAuth = document.getElementById("social-auth");
  const googleButtonMarkup = googleButton?.innerHTML || "";
  if (!form || !status || !submit) return;

  const mode = form.dataset.accountMode === "signup" ? "signup" : "signin";
  const field = id => document.getElementById(id);
  const emailInput = field("account-email");
  const passwordInput = field("account-password");
  const passwordWrap = field("password-wrap");
  const newPasswordWrap = field("new-password-wrap");
  const emailRedirectTo = location.origin + "/login.html";
  let recoveryMode = false;
  let pendingConfirmationEmail = "";

  if (!window.supabase || !config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
    status.textContent = "Account service is not configured yet. Please try again later.";
    submit.disabled = true;
    if (googleButton) googleButton.disabled = true;
    return;
  }

  const client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  function setBusy(busy, label) {
    submit.disabled = busy;
    if (label) submit.textContent = label;
    else submit.textContent = recoveryMode ? "Update password ↗" : mode === "signup" ? "Create account ↗" : "Sign in ↗";
  }
  function safeMessage(error) {
    const message = String(error?.message || "Something went wrong. Please try again.");
    if (/rate limit|email rate|over_email_send_rate_limit/i.test(message)) return "Email sending is temporarily rate-limited. Wait before requesting another email.";
    if (/invalid login credentials/i.test(message)) return "Email or password is incorrect. Check both and try again.";
    if (/email not confirmed/i.test(message)) return "Your email is not confirmed yet. Use the button below to request a new confirmation email.";
    if (/password should be at least|weak password/i.test(message)) return "Choose a stronger password with at least 8 characters.";
    if (/provider is not enabled|unsupported provider|google.*not enabled/i.test(message)) return "Google sign-in is not enabled yet. Complete the Google provider setup in Supabase Authentication settings.";
    if (/redirect.*allow|invalid redirect url/i.test(message)) return "The Google sign-in redirect URL is not allowed yet. Add the SIDECRAFT login and register URLs to Supabase Auth URL Configuration.";
    return message;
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

    const guidance = document.createElement("div");
    guidance.className = "password-guidance";
    guidance.id = passwordField.id + "-guidance";

    const heading = document.createElement("div");
    heading.className = "password-guidance-heading";
    const headingLabel = document.createElement("span");
    headingLabel.textContent = "PASSWORD STRENGTH";
    const strengthText = document.createElement("strong");
    strengthText.textContent = "Not entered";
    heading.append(headingLabel, strengthText);

    const meter = document.createElement("div");
    meter.className = "password-strength-track";
    meter.setAttribute("role", "meter");
    meter.setAttribute("aria-label", "Password strength");
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", "4");
    meter.setAttribute("aria-valuenow", "0");
    const meterFill = document.createElement("span");
    meter.append(meterFill);

    const checks = [
      ["At least 8 characters", value => value.length >= 8],
      ["Uppercase and lowercase letters", value => /[a-z]/.test(value) && /[A-Z]/.test(value)],
      ["At least one number", value => /[0-9]/.test(value)],
      ["A symbol for extra protection", value => /[^A-Za-z0-9]/.test(value)]
    ];
    const list = document.createElement("ul");
    list.className = "password-check-list";
    const checkRows = checks.map(([text]) => {
      const item = document.createElement("li");
      const mark = document.createElement("span");
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "○";
      const copy = document.createElement("span");
      copy.textContent = text;
      item.append(mark, copy);
      list.append(item);
      return { item, mark };
    });

    guidance.append(heading, meter, list);
    label.append(guidance);
    passwordField.setAttribute("aria-describedby", guidance.id);

    let matchNote = null;
    if (confirmField) {
      const confirmLabel = confirmField.closest("label");
      if (confirmLabel) {
        matchNote = document.createElement("span");
        matchNote.className = "password-match-note";
        matchNote.setAttribute("aria-live", "polite");
        matchNote.textContent = "Re-enter the same password.";
        confirmLabel.append(matchNote);
        confirmField.setAttribute("aria-describedby", passwordField.id + "-match");
        matchNote.id = passwordField.id + "-match";
      }
    }

    const update = () => {
      const value = passwordField.value || "";
      const results = checks.map(([, test]) => test(value));
      const score = results.filter(Boolean).length;
      const strength = !value ? "Not entered" : value.length < 8 ? "Too short" :
        score >= 4 ? "Strong" : score === 3 ? "Good" : score === 2 ? "Fair" : "Needs improvement";
      strengthText.textContent = strength;
      meter.setAttribute("aria-valuenow", String(score));
      meterFill.style.width = (score / checks.length * 100) + "%";
      meter.dataset.strength = !value ? "empty" : value.length < 8 ? "short" :
        score >= 4 ? "strong" : score === 3 ? "good" : score === 2 ? "fair" : "weak";
      checkRows.forEach(({ item, mark }, index) => {
        item.classList.toggle("is-met", results[index]);
        mark.textContent = results[index] ? "✓" : "○";
      });
      if (confirmField && matchNote) {
        const confirmValue = confirmField.value || "";
        const matches = !!confirmValue && value === confirmValue;
        const hasInput = !!confirmValue;
        matchNote.textContent = matches ? "Passwords match." : hasInput ? "Passwords do not match yet." : "Re-enter the same password.";
        matchNote.classList.toggle("is-match", matches);
        matchNote.classList.toggle("is-mismatch", hasInput && !matches);
        if (hasInput) confirmField.setAttribute("aria-invalid", matches ? "false" : "true");
        else confirmField.removeAttribute("aria-invalid");
      }
    };

    passwordField.addEventListener("input", update);
    confirmField?.addEventListener("input", update);
    update();
  }

  if (mode === "signup") {
    attachPasswordGuidance(passwordInput, field("account-password-confirm"));
  }

  function getResendButton() {
    let button = field("resend-confirmation");
    if (button) return button;
    button = document.createElement("button");
    button.type = "button";
    button.id = "resend-confirmation";
    button.className = "account-resend-button";
    button.textContent = "Resend confirmation email";
    button.hidden = true;
    status.insertAdjacentElement("afterend", button);
    button.addEventListener("click", async () => {
      const email = (pendingConfirmationEmail || emailInput?.value || "").trim().toLowerCase();
      if (!email) { status.textContent = "Enter your email address first."; emailInput?.focus(); return; }
      button.disabled = true;
      button.textContent = "Sending…";
      try {
        const { error } = await client.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo }
        });
        if (error) throw error;
        status.textContent = "A confirmation email was requested. Check your inbox and spam folder.";
      } catch (error) {
        status.textContent = safeMessage(error);
      } finally {
        button.disabled = false;
        button.textContent = "Resend confirmation email";
      }
    });
    return button;
  }
  function showResend(email) {
    pendingConfirmationEmail = email || "";
    getResendButton().hidden = false;
  }
  function hideResend() {
    const button = field("resend-confirmation");
    if (button) button.hidden = true;
    pendingConfirmationEmail = "";
  }
  function showRecoveryForm() {
    recoveryMode = true;
    if (passwordWrap) passwordWrap.hidden = true;
    if (newPasswordWrap) newPasswordWrap.hidden = false;
    const name = field("account-name"), confirm = field("account-password-confirm");
    if (name?.closest("label")) { name.closest("label").hidden = true; name.required = false; }
    if (confirm?.closest("label")) { confirm.closest("label").hidden = true; confirm.required = false; }
    form.hidden = false;
    if (emailInput) emailInput.required = false;
    if (passwordInput) passwordInput.required = false;
    const next = field("new-password"), repeat = field("new-password-confirm");
    if (next) next.required = true;
    if (repeat) repeat.required = true;
    if (next) attachPasswordGuidance(next, repeat);
    const emailLabel = emailInput?.closest("label");
    if (emailLabel) emailLabel.hidden = true;
    const links = document.querySelector(".account-links");
    if (links) links.hidden = true;
    hideResend();
    status.textContent = "Choose a new password for your SIDECRAFT account.";
    setBusy(false);
  }
  function showSignedIn(user) {
    const query = new URLSearchParams(location.search);
    status.textContent = query.has("email-change")
      ? "Email change confirmation processed. Open Manage account to check the active email. Complete any remaining confirmation requested by Supabase."
      : "You are already signed in as " + (user.email || "your account") + ". Your account is ready.";
    form.hidden = true;
    if (socialAuth) socialAuth.hidden = true;
    const links = document.querySelector(".account-links");
    if (links) links.hidden = true;
    hideResend();
    let actions = field("account-session-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.id = "account-session-actions";
      actions.className = "account-session-actions";
      const profile = document.createElement("a");
      profile.className = "btn dark";
      profile.href = "/profile.html";
      profile.textContent = "Manage account ↗";
      const workspace = document.createElement("a");
      workspace.className = "btn";
      workspace.href = "/ai.html";
      workspace.textContent = "Open workspace ↗";
      const logout = document.createElement("button");
      logout.type = "button";
      logout.className = "btn";
      logout.textContent = "Sign out";
      logout.addEventListener("click", async () => {
        logout.disabled = true;
        logout.textContent = "Signing out…";
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) {
          status.textContent = "Could not sign out: " + error.message;
          logout.disabled = false;
          logout.textContent = "Sign out";
          return;
        }
        location.replace("/login.html?signedout=1");
      });
      actions.append(profile, workspace, logout);
      status.insertAdjacentElement("afterend", actions);
    }
  }

  client.auth.onAuthStateChange(event => {
    if (event === "PASSWORD_RECOVERY") showRecoveryForm();
  });

  if (googleButton) {
    googleButton.addEventListener("click", async () => {
      if (googleButton.disabled) return;
      googleButton.disabled = true;
      googleButton.setAttribute("aria-busy", "true");
      googleButton.innerHTML = '<span class="google-auth-spinner" aria-hidden="true"></span><span>Connecting to Google…</span>';
      status.textContent = "Opening Google's secure sign-in page…";
      try {
        const { data, error } = await client.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: location.origin + location.pathname + "?oauth=google",
            queryParams: { prompt: "select_account" }
          }
        });
        if (error) throw error;
        if (!data?.url) throw new Error("Google sign-in could not be started. Please try again.");
      } catch (error) {
        status.textContent = safeMessage(error);
        googleButton.innerHTML = googleButtonMarkup;
        googleButton.disabled = false;
        googleButton.removeAttribute("aria-busy");
      }
    });
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const email = (emailInput?.value || "").trim().toLowerCase();
    const password = passwordInput?.value || "";
    if (recoveryMode) {
      const next = field("new-password")?.value || "";
      const confirm = field("new-password-confirm")?.value || "";
      if (next.length < 8) { status.textContent = "Choose a password with at least 8 characters."; return; }
      if (next !== confirm) { status.textContent = "The new passwords do not match."; return; }
      setBusy(true, "Updating password…");
      status.textContent = "Updating your password securely…";
      try {
        const { error } = await client.auth.updateUser({ password: next });
        if (error) throw error;
        const { error: signOutError } = await client.auth.signOut({ scope: "local" });
        if (signOutError) throw signOutError;
        location.replace("/login.html?password-updated=1");
      } catch (error) {
        status.textContent = "Password update failed: " + safeMessage(error);
        setBusy(false);
      }
      return;
    }

    if (!email) { status.textContent = "Enter your email address."; return; }
    hideResend();
    setBusy(true, mode === "signup" ? "Creating account…" : "Signing in…");
    status.textContent = mode === "signup" ? "Creating your SIDECRAFT account…" : "Connecting securely to SIDECRAFT…";
    try {
      if (mode === "signup") {
        const name = (field("account-name")?.value || "").trim();
        const confirm = field("account-password-confirm")?.value || "";
        if (!name) throw new Error("Enter your name.");
        if (password.length < 8) throw new Error("Choose a password with at least 8 characters.");
        if (password !== confirm) throw new Error("The passwords do not match.");
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo, data: { display_name: name } }
        });
        if (error) throw error;
        if (data.session) {
          status.textContent = "Account created. Complete your profile…";
          location.href = "/profile.html?welcome=1";
          return;
        }
        status.textContent = "Account created. Confirm your email using the link we sent. Once verified, sign in to continue.";
        form.reset();
        showResend(email);
      } else {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!data.session) throw new Error("Sign-in did not create a session. Please try again.");
        status.textContent = "Signed in successfully. Opening your workspace…";
        location.href = "/ai.html";
        return;
      }
    } catch (error) {
      status.textContent = safeMessage(error);
      if (/email not confirmed/i.test(String(error?.message || ""))) showResend(email);
    } finally {
      setBusy(false);
    }
  });

  if (reset) reset.addEventListener("click", async () => {
    const email = (emailInput?.value || "").trim().toLowerCase();
    if (!email) {
      status.textContent = "Enter your email address above, then choose Forgot password again.";
      emailInput?.focus();
      return;
    }
    reset.disabled = true;
    status.textContent = "Requesting a password reset email…";
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: emailRedirectTo });
      if (error) throw error;
      status.textContent = "If this email belongs to an account, a password reset link has been sent. Check your inbox and spam folder.";
    } catch (error) {
      status.textContent = safeMessage(error);
    } finally {
      reset.disabled = false;
    }
  });

  const params = new URLSearchParams(location.search);
  const oauthReturn = params.get("oauth") === "google";
  if (params.has("password-updated")) status.textContent = "Your password has been updated. Sign in with your new password.";
  else if (params.get("signedout") === "all") status.textContent = "You have requested sign out across all SIDECRAFT devices.";
  else if (params.has("signedout")) status.textContent = "You have signed out of this device.";
  else if (oauthReturn && (params.has("error") || params.has("error_description"))) {
    status.textContent = "Google sign-in was not completed: " + (params.get("error_description") || params.get("error") || "Please try again.");
  } else if (oauthReturn) status.textContent = "Google sign-in complete. Opening your SIDECRAFT workspace…";
  client.auth.getSession().then(({ data, error }) => {
    if (error || recoveryMode) return;
    if (!data?.session) {
      if (oauthReturn) status.textContent = "Google sign-in did not create a session. Check the Google provider and redirect URL setup, then try again.";
      return;
    }
    if (oauthReturn) {
      location.replace(mode === "signup" ? "/profile.html?welcome=1" : "/ai.html");
      return;
    }
    showSignedIn(data.session.user);
  }).catch(() => {});
});
