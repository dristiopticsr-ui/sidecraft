(() => {
  "use strict";
  if (window.__BREVIMO_FRONTDESK_WIDGET__) return;
  if (document.body && document.body.dataset.frontdeskDisabled === "true") return;
  window.__BREVIMO_FRONTDESK_WIDGET__ = true;

  let config = window.SIDECRAFT_CONFIG || {};
  async function getPublicConfig() {
    if (config.SUPABASE_URL && config.SUPABASE_PUBLISHABLE_KEY) return config;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/js/config.js?v=20270101-1";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    config = window.SIDECRAFT_CONFIG || {};
    return config;
  }
  const messages = [];
  let busy = false;
  const root = document.createElement("div");
  root.className = "fd-widget-root";
  root.innerHTML = [
    '<button class="fd-launcher" type="button" aria-label="Open BREVIMO AI Frontdesk" aria-expanded="false"><span class="fd-launcher-mark" aria-hidden="true">B</span><span class="fd-launcher-label">Ask BREVIMO</span></button>',
    '<section class="fd-panel" role="dialog" aria-label="BREVIMO AI Frontdesk" aria-modal="false" hidden>',
    '<header class="fd-panel-head"><div class="fd-panel-brand"><span class="fd-avatar">B</span><div><strong>BREVIMO Frontdesk</strong><small><i></i> AI reception · Online when available</small></div></div><button class="fd-close" type="button" aria-label="Close chat">×</button></header>',
    '<div class="fd-panel-note">Ask about BREVIMO, its tools, or request a callback.</div>',
    '<div class="fd-conversation" aria-live="polite"><div class="fd-message fd-message-ai"><span class="fd-message-label">BREVIMO</span><p>Hi! I’m BREVIMO’s AI Frontdesk. What can I help you with today?</p></div></div>',
    '<div class="fd-suggestions"><button type="button" data-question="What can I do with BREVIMO?">Explore BREVIMO</button><button type="button" data-question="I want to request a demo for my business.">Request a demo</button></div>',
    '<form class="fd-composer"><label class="fd-sr-only" for="fd-chat-input">Your message</label><textarea id="fd-chat-input" rows="1" maxlength="1400" placeholder="Write a message…" required></textarea><button class="fd-send" type="submit" aria-label="Send message">↑</button></form>',
    '<button class="fd-contact-toggle" type="button" aria-expanded="false">Prefer a human? Request a callback ↗</button>',
    '<form class="fd-contact-form" hidden><div class="fd-contact-title"><strong>Request a callback</strong><span>Your details go only to the BREVIMO team.</span></div>',
    '<label>Name<input name="name" type="text" minlength="2" maxlength="100" autocomplete="name" required></label>',
    '<label>Email or phone<input name="contact" type="text" maxlength="254" autocomplete="email" placeholder="Email address or phone number" required></label>',
    '<label>What do you need?<textarea name="message" rows="3" minlength="2" maxlength="2000" required placeholder="Tell us a little about your request"></textarea></label>',
    '<label class="fd-consent"><input name="consent" type="checkbox" required><span>I agree that BREVIMO may use these details to respond to this request. <a href="/privacy" target="_blank" rel="noopener">Privacy</a>.</span></label>',
    '<button class="fd-lead-submit" type="submit">Send request</button><p class="fd-lead-status" role="status" aria-live="polite"></p></form>',
    '<p class="fd-powered">AI replies may be inaccurate. Do not share passwords or one-time codes.</p></section>'
  ].join("");
  document.body.append(root);

  const homeHero = document.body.id === "top" ? document.querySelector(".hero") : null;
  if (homeHero) {
    const setHeroState = visible => document.body.classList.toggle("sc-home-hero-in-view", visible);
    const rect = homeHero.getBoundingClientRect();
    setHeroState(rect.bottom > 0 && rect.top < window.innerHeight);
    if ("IntersectionObserver" in window) {
      const heroObserver = new IntersectionObserver(entries => {
        setHeroState(entries.some(entry => entry.isIntersecting));
      }, { threshold: 0 });
      heroObserver.observe(homeHero);
    } else {
      const updateHero = () => {
        const bounds = homeHero.getBoundingClientRect();
        setHeroState(bounds.bottom > 0 && bounds.top < window.innerHeight);
      };
      window.addEventListener("scroll", updateHero, { passive: true });
      window.addEventListener("resize", updateHero);
    }
  }

  const launcher = root.querySelector(".fd-launcher");
  const panel = root.querySelector(".fd-panel");
  const close = root.querySelector(".fd-close");
  const conversation = root.querySelector(".fd-conversation");
  const composer = root.querySelector(".fd-composer");
  const input = root.querySelector("#fd-chat-input");
  const contactToggle = root.querySelector(".fd-contact-toggle");
  const contactForm = root.querySelector(".fd-contact-form");
  const leadStatus = root.querySelector(".fd-lead-status");

  function toggle(open) {
    if (open) {
      const autoPanel = document.querySelector("#sc-autopilot .sc-auto-panel:not([hidden])");
      autoPanel?.querySelector(".sc-auto-close")?.click();
      document.body.classList.add("fd-open");
    } else {
      document.body.classList.remove("fd-open");
    }
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    launcher.classList.toggle("is-active", open);
    if (open) input.focus();
  }
  launcher.addEventListener("click", () => toggle(panel.hidden));
  close.addEventListener("click", () => toggle(false));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) toggle(false);
  });

  function addMessage(role, text) {
    const item = document.createElement("div");
    item.className = role === "user" ? "fd-message fd-message-user" : "fd-message fd-message-ai";
    const label = document.createElement("span");
    label.className = "fd-message-label";
    label.textContent = role === "user" ? "YOU" : "BREVIMO";
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    item.append(label, paragraph);
    conversation.append(item);
    conversation.scrollTop = conversation.scrollHeight;
  }

  function setBusy(value) {
    busy = value;
    composer.querySelector("button").disabled = value;
    input.disabled = value;
  }

  async function send(text) {
    const clean = String(text || "").trim();
    if (!clean || busy) return;
    addMessage("user", clean);
    messages.push({ role: "user", text: clean });
    if (messages.length > 8) messages.splice(0, messages.length - 8);
    input.value = "";
    setBusy(true);
    const pending = document.createElement("div");
    pending.className = "fd-message fd-message-ai fd-pending";
    pending.textContent = "BREVIMO is thinking…";
    conversation.append(pending);
    conversation.scrollTop = conversation.scrollHeight;
    try {
      const response = await fetch("/api/frontdesk-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ messages })
      });
      const data = await response.json().catch(() => ({}));
      pending.remove();
      if (!response.ok || !data.answer) throw new Error(data.error || "The assistant could not reply.");
      addMessage("assistant", data.answer);
      messages.push({ role: "assistant", text: data.answer });
      if (messages.length > 8) messages.splice(0, messages.length - 8);
    } catch (error) {
      pending.remove();
      addMessage("assistant", error.message || "The assistant is temporarily unavailable. Please use the callback form.");
    } finally {
      setBusy(false);
      input.focus();
    }
  }

  composer.addEventListener("submit", event => {
    event.preventDefault();
    send(input.value);
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      composer.requestSubmit();
    }
  });
  root.querySelectorAll("[data-question]").forEach(button => {
    button.addEventListener("click", () => send(button.dataset.question));
  });

  contactToggle.addEventListener("click", () => {
    contactForm.hidden = !contactForm.hidden;
    contactToggle.setAttribute("aria-expanded", String(!contactForm.hidden));
    if (!contactForm.hidden) contactForm.querySelector('input[name="name"]').focus();
  });

  contactForm.addEventListener("submit", async event => {
    event.preventDefault();
    leadStatus.textContent = "";
    const formData = new FormData(contactForm);
    const contact = String(formData.get("contact") || "").trim();
    const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact);
    const isPhone = /^[+0-9 ()-]{7,24}$/.test(contact);
    if (!isEmail && !isPhone) {
      leadStatus.textContent = "Enter a valid email address or phone number.";
      return;
    }
    try { await getPublicConfig(); } catch (_) {
      leadStatus.textContent = "The contact form is not configured yet. Please use the Contact page.";
      return;
    }
    if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
      leadStatus.textContent = "The contact form is not configured yet. Please use the Contact page.";
      return;
    }
    const submit = contactForm.querySelector(".fd-lead-submit");
    submit.disabled = true;
    submit.textContent = "Sending…";
    try {
      const payload = {
        workspace_slug: "brevimo",
        name: String(formData.get("name") || "").trim(),
        email: isEmail ? contact : null,
        phone: isPhone ? contact : null,
        message: String(formData.get("message") || "").trim(),
        source_path: (location.pathname || "/").replace(/[^A-Za-z0-9/_-]/g, "").slice(0, 160) || "/",
        consent: formData.get("consent") === "on"
      };
      const response = await fetch(config.SUPABASE_URL + "/rest/v1/frontdesk_leads", {
        method: "POST",
        headers: {
          "apikey": config.SUPABASE_PUBLISHABLE_KEY,
          "Authorization": "Bearer " + config.SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error("The request could not be saved.");
      contactForm.reset();
      leadStatus.textContent = "Request received. Thank you — the BREVIMO team can now review it.";
    } catch (_) {
      leadStatus.textContent = "Could not send your request right now. Please try again or use the Contact page.";
    } finally {
      submit.disabled = false;
      submit.textContent = "Send request";
    }
  });
})();