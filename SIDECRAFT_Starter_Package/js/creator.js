document.addEventListener("DOMContentLoaded", () => {
  const tabs = [...document.querySelectorAll(".creator-tab")];
  const panels = [...document.querySelectorAll(".creator-panel")];
  const lastRequests = new WeakMap();

  function selectTool(name) {
    tabs.forEach(tab => {
      const active = tab.dataset.tool === name;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    panels.forEach(panel => {
      const active = panel.dataset.panel === name;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  }
  tabs.forEach(tab => tab.addEventListener("click", () => selectTool(tab.dataset.tool)));
  if (tabs.length) {
    tabs.forEach(tab => tab.setAttribute("role", "tab"));
    const requestedTool = new URLSearchParams(location.search).get("tool");
    const initialTool = tabs.some(tab => tab.dataset.tool === requestedTool)
      ? requestedTool
      : tabs[0].dataset.tool;
    selectTool(initialTool);
  }

  function buildInstruction(kind, values) {
    const idea = values.idea.trim();
    if (kind === "prompt") return "Act as an expert prompt engineer. Turn this idea into one polished, ready-to-copy " + values.type + " prompt. Detail level: " + values.detail + ". Include relevant context, objective, constraints, output format and quality criteria. Do not answer the prompt; write the prompt itself. Idea: " + idea;
    if (kind === "caption") return "Act as a professional social media copywriter. Create one strong " + values.platform + " caption for this post. Tone: " + values.tone + ". Include an engaging opening, useful body, appropriate call to action and relevant hashtags. Keep it natural and ready to publish; do not invent facts, prices or offers. Post details: " + idea;
    if (kind === "script") return "Act as an experienced video scriptwriter. Write a " + values.duration + " script for " + values.format + ". Style: " + values.style + ". Structure it with a strong hook, spoken dialogue, suggested visual/action cues, main points and a clear closing CTA. Keep pacing suitable for the duration. Topic: " + idea;
    if (kind === "hook") return "Act as an ethical short-form content strategist. Generate 12 distinct opening hooks for " + values.platform + ". Hook style: " + values.style + ". Make each concise, specific, truthful and curiosity-building. Avoid fake urgency, false claims and clickbait. Topic: " + idea;
    if (kind === "title") return "Act as an SEO editor. Create 8 clear, non-clickbait titles for this " + values.format + " for " + values.audience + ". Include one recommended title, a concise meta description, primary keyword, related keyword ideas and a short URL slug. Do not promise rankings. Brief: " + idea;
    if (kind === "product") return "Act as an ecommerce copywriter. Write customer-friendly product copy for " + values.platform + " in a " + values.tone + " tone. Include a concise title, description, factual feature bullets and a short CTA. Use only facts provided; do not invent specifications, warranties, medical benefits or discounts. Product details: " + idea;
    if (kind === "bio") return "Act as a professional profile writer. Create three versions of a " + values.platform + " bio in a " + values.style + " style: concise, balanced and detailed. Use only supplied facts and do not invent credentials or achievements. Details: " + idea;
    return "Act as a brand naming strategist. Generate 15 distinctive name ideas for this " + values.category + ". Style: " + values.style + ". For each name give a short rationale. Avoid obvious existing famous brands and explain that trademark/domain availability must be checked separately. Brief: " + idea;
  }

  async function generate(form, instruction) {
    const output = form.parentElement.querySelector(".creator-output");
    const result = output.querySelector(".creator-result");
    const submit = form.querySelector('button[type="submit"]');
    const again = output.querySelector(".creator-again");
    output.hidden = false;
    output.dataset.result = "";
    result.textContent = "Filex is creating your result…";
    if (again) again.textContent = "Retry ↻";
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 18000);
    submit.disabled = true;
    submit.textContent = "Creating…";
    again.disabled = true;
    try {
      const response = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ outputMode: form.dataset.kind === "prompt" ? "long" : "standard", contents: [{ role: "user", parts: [{ text: instruction.slice(0, 4000) }] }] })
      });
      const raw = await response.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; }
      catch { throw new Error("AI service returned an unreadable response (HTTP " + response.status + ")."); }
      if (!response.ok) throw new Error(data.error || ("AI request failed (HTTP " + response.status + ")."));
      if (!data.text || data.complete === false) throw new Error(data.error || "Filex could not complete this result. Please try again.");
      result.textContent = data.text;
      output.dataset.result = data.text;
      if (again) again.hidden = false;
    } catch (error) {
      result.textContent = error.name === "AbortError" ? "This is taking longer than expected. Please retry." : (error.message || "Creator Studio is temporarily unavailable. Please try again.");
      output.dataset.result = "";
      if (again) again.hidden = false;
    } finally {
      window.clearTimeout(timeoutId);
      submit.disabled = false;
      const labels = {
        prompt: "Build my prompt ↗",
        caption: "Generate caption ↗",
        script: "Generate script ↗",
        name: "Generate names ↗",
        hook: "Generate hooks ↗",
        title: "Create title & SEO ↗",
        product: "Write product copy ↗",
        bio: "Write my bio ↗"
      };
      submit.textContent = labels[form.dataset.kind] || "Generate ↗";
      again.disabled = false;
    }
  }

  document.querySelectorAll(".creator-form").forEach(form => {
    form.addEventListener("submit", event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      if (!values.idea || !values.idea.trim()) return;
      const instruction = buildInstruction(form.dataset.kind, values);
      lastRequests.set(form, instruction);
      generate(form, instruction);
    });
    const output = form.parentElement.querySelector(".creator-output");
    output.querySelector(".creator-again").addEventListener("click", () => {
      const instruction = lastRequests.get(form);
      if (instruction) generate(form, instruction);
    });
    output.querySelector(".creator-copy").addEventListener("click", async event => {
      const text = output.dataset.result || "";
      if (!text) return;
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied ✓";
      } catch {
        button.textContent = "Select and copy result";
      }
      window.setTimeout(() => { button.textContent = "Copy ↗"; }, 1800);
    });
  });
});