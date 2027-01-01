(() => {
  "use strict";
  const form = document.getElementById("fd-main-form");
  const status = document.getElementById("fd-main-status");
  if (!form || !status) return;
  const config = window.SIDECRAFT_CONFIG || {};
  const openAssistant = document.querySelector("[data-open-frontdesk]");
  openAssistant?.addEventListener("click", () => {
    const launcher = document.querySelector(".fd-launcher");
    if (launcher) launcher.click();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    status.textContent = "";
    const submit = form.querySelector("button[type=submit]");
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    if (!email && !phone) {
      status.textContent = "Please provide an email address or phone number.";
      return;
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      status.textContent = "Please check the email address.";
      return;
    }
    if (phone && !/^[+0-9 ()-]{7,24}$/.test(phone)) {
      status.textContent = "Please check the phone number.";
      return;
    }
    if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
      status.textContent = "The form is not configured yet. Please use the Contact page.";
      return;
    }
    submit.disabled = true;
    submit.textContent = "Sending…";
    try {
      const response = await fetch(config.SUPABASE_URL + "/rest/v1/frontdesk_leads", {
        method: "POST",
        headers: {
          "apikey": config.SUPABASE_PUBLISHABLE_KEY,
          "Authorization": "Bearer " + config.SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify({
          workspace_slug: "brevimo",
          name: String(data.get("name") || "").trim(),
          business_name: String(data.get("business_name") || "").trim() || null,
          email: email || null,
          phone: phone || null,
          message: String(data.get("message") || "").trim(),
          source_path: "/frontdesk",
          consent: data.get("consent") === "on"
        })
      });
      if (!response.ok) throw new Error("Request could not be saved.");
      form.reset();
      status.textContent = "Thanks — your request has been saved for the BREVIMO team.";
    } catch (_) {
      status.textContent = "We could not save the request right now. Please try again.";
    } finally {
      submit.disabled = false;
      submit.innerHTML = 'Send demo request <span>↗</span>';
    }
  });
})();