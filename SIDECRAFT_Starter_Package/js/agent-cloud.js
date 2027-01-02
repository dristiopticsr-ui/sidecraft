(() => {
  "use strict";

  const RUNTIME_ORIGIN = "https://brevimo-agent-runtime.dristiopticsr.workers.dev";
  const CLOUD_MODE_KEY = "sc_agent_cloud_mode_v1";
  const $ = (id) => document.getElementById(id);

  const cloudToggle = $("agent-cloud-mode");
  const cloudHistoryButton = $("agent-cloud-history");
  const composer = $("agent-form");
  const composerInput = $("agent-input");
  const composerSend = $("agent-send");
  const statusPill = $("agent-status");
  const statusLabel = statusPill?.querySelector(".agent-status-label");
  const feed = $("agent-feed");
  const starters = $("agent-starters");
  const chatTitle = $("agent-chat-title");

  const pluginSummary = $("agent-plugin-summary");
  const pluginForm = $("agent-plugin-connect-form");
  const pluginNameInput = $("agent-plugin-name");
  const pluginUrlInput = $("agent-plugin-url");
  const pluginConsent = $("agent-plugin-consent");
  const pluginFormStatus = $("agent-plugin-form-status");
  const pluginList = $("agent-plugin-list");
  const pluginTools = $("agent-plugin-tools");
  const pluginCount = $("agent-plugin-count");
  const pluginServerCount = $("agent-plugin-server-count");
  const pluginToolCount = $("agent-plugin-tool-count");
  const pluginRefresh = $("agent-plugins-refresh");
  const pluginSearchInput = $("agent-plugin-search");
  const pluginFilterCount = $("agent-plugin-filter-count");
  const pluginNoResults = $("agent-plugin-no-results");

  if (!composer || !feed || !cloudToggle) return;

  let runtimeHealth = false;
  let pluginState = { servers: [], tools: [], totalTools: 0 };
  let runtimeToken = "";
  let runtimeTokenExpiresAt = 0;
  let cloudBusy = false;
  let cloudMessages = [];
  let pendingActionIds = new Set();
  let cloudOwnerUserId = "";

  function emitTaskEvent(detail) {
    try {
      window.dispatchEvent(new CustomEvent("brevimo:task", { detail }));
    } catch (_) {}
  }

  function setStatus(message, state = "ready") {
    if (statusLabel) statusLabel.textContent = message;
    if (statusPill) statusPill.dataset.state = state;
  }

  function setPluginSummary(message, state = "info") {
    if (!pluginSummary) return;
    pluginSummary.textContent = message;
    pluginSummary.dataset.state = state;
  }

  function setPluginFormStatus(message, error = false) {
    if (!pluginFormStatus) return;
    pluginFormStatus.textContent = message;
    pluginFormStatus.dataset.state = error ? "error" : "ready";
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }

  function safeHttpsUrl(value) {
    try {
      const url = new URL(String(value));
      if (url.protocol !== "https:" || url.username || url.password) return "";
      return url.href;
    } catch {
      return "";
    }
  }

  function waitForAuth() {
    const current = window.SIDECRAFT_AUTH;
    if (current?.ready) return Promise.resolve(current);

    return new Promise((resolve, reject) => {
      let finished = false;
      const timeout = setTimeout(() => {
        if (finished) return;
        finished = true;
        window.removeEventListener("sidecraft:auth-state", onReady);
        reject(new Error("BREVIMO sign-in is still loading. Refresh the page and try again."));
      }, 12000);

      function onReady() {
        if (finished) return;
        const state = window.SIDECRAFT_AUTH;
        if (!state?.ready) return;
        finished = true;
        clearTimeout(timeout);
        window.removeEventListener("sidecraft:auth-state", onReady);
        resolve(state);
      }

      window.addEventListener("sidecraft:auth-state", onReady);
      onReady();
    });
  }

  async function getSupabaseSession() {
    const auth = await waitForAuth();
    if (!auth.user || !auth.client || typeof auth.getSession !== "function") {
      throw new Error("Sign in to your BREVIMO account to use Persistent Cloud Agent.");
    }

    const result = await auth.getSession();
    const session = result?.data?.session || auth.session || null;
    if (!session?.access_token) {
      throw new Error("Your BREVIMO login session has expired. Sign in again.");
    }
    const userId = String(session.user?.id || auth.user?.id || "");
    if (!userId) throw new Error("Your signed-in account could not be identified.");
    if (cloudOwnerUserId && cloudOwnerUserId !== userId) {
      cloudMessages = [];
      pendingActionIds.clear();
      feed.replaceChildren();
      if (cloudToggle.checked) {
        cloudToggle.checked = false;
        try { localStorage.removeItem(CLOUD_MODE_KEY); } catch {}
      }
      appendChatMessage("assistant", "The signed-in account changed. Enable Persistent Cloud Agent again to load the new account's private history.", "ACCOUNT CHANGED");
    }
    cloudOwnerUserId = userId;
    return session;
  }

  async function issueRuntimeToken() {
    const session = await getSupabaseSession();
    const response = await fetch(RUNTIME_ORIGIN + "/session", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.access_token,
        "Content-Type": "application/json"
      },
      cache: "no-store"
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) {
      throw new Error(data.error || "Could not authenticate with the BREVIMO Agent runtime.");
    }

    runtimeToken = String(data.token);
    runtimeTokenExpiresAt = Date.now() + Math.max(60, Number(data.expiresIn) || 300) * 1000;
    return runtimeToken;
  }

  async function getRuntimeToken(forceRefresh = false) {
    if (!forceRefresh && runtimeToken && Date.now() < runtimeTokenExpiresAt - 30000) {
      return runtimeToken;
    }
    return issueRuntimeToken();
  }

  async function runtimeFetch(path, options = {}, retried = false) {
    const token = await getRuntimeToken(retried);
    const headers = new Headers(options.headers || {});
    headers.set("Authorization", "Bearer " + token);
    headers.set("Accept", "application/json");
    if (options.body !== undefined) headers.set("Content-Type", "application/json");

    let response;
    try {
      response = await fetch(RUNTIME_ORIGIN + path, {
        ...options,
        headers,
        cache: "no-store"
      });
    } catch {
      throw new Error("Cannot reach the Cloud Agent runtime. It may not be deployed yet.");
    }

    if (response.status === 401 && !retried) {
      runtimeToken = "";
      runtimeTokenExpiresAt = 0;
      return runtimeFetch(path, options, true);
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Agent runtime request failed (" + response.status + ").");
    return data;
  }

  function appendPlainTextWithLinks(target, value) {
    const text = String(value ?? "");
    const urlPattern = /https:\/\/[^\s<>"']+/gi;
    let cursor = 0;
    let match;
    while ((match = urlPattern.exec(text)) !== null) {
      let rawUrl = match[0];
      let suffix = "";
      while (/[),.!?]$/.test(rawUrl)) {
        suffix = rawUrl.slice(-1) + suffix;
        rawUrl = rawUrl.slice(0, -1);
      }
      const safeUrl = safeHttpsUrl(rawUrl);
      target.append(document.createTextNode(text.slice(cursor, match.index)));
      if (safeUrl) {
        const link = createElement("a", "agent-chat-link", rawUrl);
        link.href = safeUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        target.append(link, document.createTextNode(suffix));
      } else {
        target.append(document.createTextNode(match[0]));
      }
      cursor = match.index + match[0].length;
    }
    target.append(document.createTextNode(text.slice(cursor)));
  }

  function splitStructuredContent(value) {
    const source = String(value ?? "");
    const pattern = /:::BREVIMO_UI\s*([\s\S]*?)\s*:::END_BREVIMO_UI/g;
    const segments = [];
    let cursor = 0;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      let payload = null;
      try {
        const parsed = JSON.parse(match[1]);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
            ["plan", "choices", "form", "chart", "table"].includes(parsed.type)) {
          payload = parsed;
        }
      } catch {}
      if (!payload) continue;
      segments.push({ type: "text", value: source.slice(cursor, match.index) });
      segments.push({ type: "card", value: payload });
      cursor = match.index + match[0].length;
    }
    if (!segments.length) return [{ type: "text", value: source }];
    segments.push({ type: "text", value: source.slice(cursor) });
    return segments;
  }

  function renderStructuredCard(payload, interactive = true) {
    const card = createElement("section", "agent-structured-card");
    card.dataset.cardType = String(payload.type || "unknown");
    card.append(createElement("h3", "agent-structured-title", String(payload.title || "BREVIMO workspace")));
    if (payload.summary) card.append(createElement("p", "agent-structured-summary", String(payload.summary).slice(0, 500)));

    const safeArray = (value, max) => Array.isArray(value) ? value.slice(0, max) : [];
    const textValue = (value, max = 240) => String(value ?? "").slice(0, max);

    if (payload.type === "plan") {
      const steps = createElement("ol", "agent-plan-list");
      safeArray(payload.items, 8).forEach((item, index) => {
        const row = createElement("li", "agent-plan-step");
        const number = createElement("span", "agent-plan-number", String(index + 1).padStart(2, "0"));
        const copy = createElement("div", "agent-plan-copy");
        copy.append(createElement("strong", "", textValue(item?.title, 120)));
        if (item?.detail) copy.append(createElement("p", "", textValue(item.detail, 320)));
        const statusText = textValue(item?.status || "planned", 24).toLowerCase();
        const status = createElement("span", "agent-plan-status", statusText.replace(/_/g, " "));
        status.dataset.status = statusText;
        row.append(number, copy, status);
        steps.append(row);
      });
      card.append(steps);

      const meta = createElement("div", "agent-plan-meta");
      const tools = safeArray(payload.tools, 8).map((item) => textValue(item, 60)).filter(Boolean);
      const risks = safeArray(payload.risks, 6).map((item) => textValue(item, 220)).filter(Boolean);
      if (tools.length) {
        const toolBox = createElement("div", "agent-plan-detail");
        toolBox.append(createElement("strong", "", "Tools / connections needed"));
        toolBox.append(createElement("p", "", tools.join(" · ")));
        meta.append(toolBox);
      }
      if (risks.length) {
        const riskBox = createElement("div", "agent-plan-detail");
        riskBox.append(createElement("strong", "", "Risks and approvals"));
        risks.forEach((risk) => riskBox.append(createElement("p", "", "• " + risk)));
        meta.append(riskBox);
      }
      if (meta.childNodes.length) card.append(meta);

      const choices = safeArray(payload.choices, 4);
      if (choices.length) {
        const choiceWrap = createElement("div", "agent-choice-grid");
        choices.forEach((option) => {
          const button = createElement("button", "agent-choice-button", textValue(option?.label || option?.id, 80));
          button.type = "button";
          button.disabled = !interactive;
          if (option?.description) button.append(createElement("small", "", textValue(option.description, 180)));
          button.addEventListener("click", () => {
            if (!interactive || cloudBusy) return;
            choiceWrap.querySelectorAll("button").forEach((item) => { item.disabled = true; });
            void sendCloudMessage(textValue(option?.message || ("Continue with: " + option?.label), 700));
          });
          choiceWrap.append(button);
        });
        card.append(choiceWrap);
      }
    } else if (payload.type === "choices") {
      const choices = safeArray(payload.options, 8);
      const wrap = createElement("div", "agent-choice-grid");
      choices.forEach((option) => {
        const button = createElement("button", "agent-choice-button", textValue(option?.label || option?.id, 100));
        button.type = "button";
        button.disabled = !interactive;
        if (option?.description) button.append(createElement("small", "", textValue(option.description, 220)));
        button.addEventListener("click", () => {
          if (!interactive || cloudBusy) return;
          wrap.querySelectorAll("button").forEach((item) => { item.disabled = true; });
          void sendCloudMessage(textValue(option?.message || ("Choose: " + option?.label), 900));
        });
        wrap.append(button);
      });
      card.append(wrap);
    } else if (payload.type === "form") {
      const form = createElement("form", "agent-inline-form");
      const controls = new Map();
      safeArray(payload.fields, 12).forEach((field, index) => {
        const id = /^[a-z0-9_-]{1,40}$/i.test(String(field?.id || "")) ? String(field.id) : "field-" + index;
        const kind = ["text", "url", "email", "number", "textarea", "select", "checkbox"].includes(field?.type) ? field.type : "text";
        const label = createElement("label", "agent-inline-field");
        label.append(createElement("span", "", textValue(field?.label || id, 100)));
        let control;
        if (kind === "textarea") {
          control = createElement("textarea", "");
          control.rows = 3;
        } else if (kind === "select") {
          control = createElement("select", "");
          safeArray(field.options, 12).forEach((choice) => {
            const option = createElement("option", "", textValue(choice?.label || choice?.value, 100));
            option.value = textValue(choice?.value ?? choice?.label, 100);
            control.append(option);
          });
        } else {
          control = createElement("input", "");
          control.type = kind;
        }
        control.id = "brevimo-inline-" + id + "-" + index;
        control.name = id;
        control.required = Boolean(field?.required);
        if (kind !== "checkbox" && kind !== "select") control.placeholder = textValue(field?.placeholder || "", 120);
        label.htmlFor = control.id;
        label.append(control);
        if (kind === "checkbox" && field?.description) label.append(createElement("span", "agent-inline-check-copy", textValue(field.description, 160)));
        controls.set(id, { control, label: textValue(field?.label || id, 100), kind });
        form.append(label);
      });
      const submit = createElement("button", "agent-inline-submit", textValue(payload.submitLabel || "Continue", 60));
      submit.type = "submit";
      submit.disabled = !interactive;
      form.append(submit);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!interactive || cloudBusy) return;
        const values = {};
        for (const entry of controls.values()) {
          values[entry.label] = entry.kind === "checkbox" ? entry.control.checked : String(entry.control.value || "").trim().slice(0, 1200);
        }
        submit.disabled = true;
        void sendCloudMessage("Here are the details to continue with my original task: " + JSON.stringify(values));
      });
      card.append(form);
    } else if (payload.type === "chart") {
      const points = safeArray(payload.data, 12)
        .map((point) => ({ label: textValue(point?.label, 64), value: Number(point?.value) }))
        .filter((point) => point.label && Number.isFinite(point.value) && point.value >= 0);
      const max = Math.max(1, ...points.map((point) => point.value));
      const chart = createElement("div", "agent-chart");
      points.forEach((point) => {
        const row = createElement("div", "agent-chart-row");
        const label = createElement("div", "agent-chart-label", point.label);
        const track = createElement("div", "agent-chart-track");
        const bar = createElement("span", "agent-chart-bar");
        bar.style.width = Math.max(point.value === 0 ? 0 : 2, Math.min(100, point.value / max * 100)) + "%";
        track.append(bar);
        const value = createElement("strong", "agent-chart-value", point.value.toLocaleString() + textValue(payload.unit || "", 16));
        row.append(label, track, value);
        chart.append(row);
      });
      if (!points.length) chart.append(createElement("p", "agent-structured-summary", "No valid numeric data was supplied for this chart."));
      card.append(chart);
    } else if (payload.type === "table") {
      const columns = safeArray(payload.columns, 8).map((item) => textValue(item, 80));
      const rows = safeArray(payload.rows, 20);
      if (columns.length) {
        const table = document.createElement("table");
        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");
        columns.forEach((column) => headerRow.append(createElement("th", "", column)));
        thead.append(headerRow);
        const tbody = document.createElement("tbody");
        rows.forEach((row) => {
          const tr = document.createElement("tr");
          columns.forEach((column, index) => tr.append(createElement("td", "", textValue(Array.isArray(row) ? row[index] : row?.[column], 220))));
          tbody.append(tr);
        });
        table.append(thead, tbody);
        const wrap = createElement("div", "agent-table-wrap");
        wrap.append(table);
        card.append(wrap);
      }
    }

    return card;
  }

  function appendChatMessage(role, content, meta, options = {}) {
    const message = createElement("div", "agent-message " + role);
    const tag = createElement("span", "meta", meta || (role === "user" ? "YOU" : "BREVIMO CLOUD AGENT"));
    const body = createElement("div", "agent-message-body", "");
    const interactive = options.interactive !== false;
    const segments = role === "assistant" ? splitStructuredContent(content) : [{ type: "text", value: String(content ?? "") }];
    segments.forEach((segment) => {
      if (segment.type === "card") body.append(renderStructuredCard(segment.value, interactive));
      else if (segment.value) {
        const textNode = createElement("div", "agent-message-text");
        appendPlainTextWithLinks(textNode, segment.value);
        body.append(textNode);
      }
    });
    message.append(tag, body);
    feed.append(message);
    feed.scrollTop = feed.scrollHeight;
    return message;
  }
  function renderCloudHistory(messages) {
    cloudMessages = Array.isArray(messages) ? messages : [];
    feed.replaceChildren();

    if (!cloudMessages.length) {
      const welcome = appendChatMessage(
        "assistant",
        "Persistent Cloud Agent is ready. Conversations are stored in your BREVIMO account, not only in this browser.",
        "BREVIMO CLOUD AGENT"
      );
      welcome.dataset.cloudWelcome = "true";
    } else {
      for (let index = 0; index < cloudMessages.length; index += 1) {
        const message = cloudMessages[index];
        if (!message || !["user", "assistant"].includes(message.role)) continue;
        const hasLaterUserReply = cloudMessages.slice(index + 1).some((entry) => entry?.role === "user");
        appendChatMessage(
          message.role,
          String(message.content || ""),
          message.role === "user" ? "YOU" : "BREVIMO CLOUD AGENT",
          { interactive: !hasLaterUserReply }
        );
      }
    }

    if (starters) starters.hidden = cloudMessages.length > 0;
    if (chatTitle) {
      chatTitle.textContent = cloudMessages.length
        ? "Persistent cloud history · " + cloudMessages.length + " messages"
        : "Persistent cloud chat · Ready";
    }
  }

  function formatJson(value) {
    try { return JSON.stringify(value ?? {}, null, 2).slice(0, 10000); }
    catch { return "{}"; }
  }

  function redactApprovalInput(value, depth = 0) {
    const secretKey = /password|passwd|secret|token|authorization|cookie|api[_-]?key|private[_-]?key|refresh[_-]?token/i;
    if (depth > 6) return "[nested value omitted]";
    if (Array.isArray(value)) return value.slice(0, 40).map((item) => redactApprovalInput(item, depth + 1));
    if (value && typeof value === "object") {
      const result = {};
      for (const [key, item] of Object.entries(value).slice(0, 60)) {
        result[key] = secretKey.test(key) ? "[hidden sensitive value]" : redactApprovalInput(item, depth + 1);
      }
      return result;
    }
    if (typeof value === "string") return value.slice(0, 2000);
    return value;
  }

  function appendApprovalCard(action, requestId) {
    if (!requestId || pendingActionIds.has(requestId)) return;
    pendingActionIds.add(requestId);

    const card = createElement("section", "agent-approval-card");
    card.dataset.requestId = requestId;

    const stepNumber = Number(action.stepNumber) || 0;
    const maxSteps = Math.max(1, Number(action.maxSteps) || 8);
    const stepLabel = stepNumber ? "Step " + stepNumber + " of " + maxSteps + " · " : "";
    const title = createElement("strong", "agent-approval-title", stepLabel + "Review requested action");
    const description = createElement("p", "agent-approval-description", String(action.description || "A connected service requested permission to run this action."));
    const toolName = createElement("p", "agent-approval-tool", String(action.title || action.toolName || "Connected tool"));
    const notice = createElement("div", "agent-approval-scope");
    notice.append(createElement("strong", "", "Allow this action once?"));
    notice.append(createElement("p", "", "Only this single tool action will run. Any next action requires a new approval. Nothing has run yet."));
    const input = action.input && typeof action.input === "object" ? action.input : {};
    const safeInput = redactApprovalInput(input);
    const details = document.createElement("details");
    details.className = "agent-approval-details";
    const summary = createElement("summary", "", "Review exact action inputs");
    const pre = document.createElement("pre");
    pre.textContent = formatJson(safeInput);
    details.append(summary, pre);

    const actions = createElement("div", "agent-approval-actions");
    const approve = createElement("button", "agent-approval-allow", "Allow once · Run this step");
    approve.type = "button";
    approve.dataset.approve = "true";
    const deny = createElement("button", "agent-approval-deny", "Deny");
    deny.type = "button";
    deny.dataset.approve = "false";
    const result = createElement("div", "agent-approval-result", "Waiting for your decision.");
    actions.append(approve, deny);
    card.append(title, description, toolName, notice, details, actions, result);
    feed.append(card);
    feed.scrollTop = feed.scrollHeight;

    const resolve = async (decision) => {
      approve.disabled = true;
      deny.disabled = true;
      result.textContent = decision ? "Executing approved plugin action…" : "Declining the action…";
      try {
        await runtimeFetch("/chat/approval", {
          method: "POST",
          body: JSON.stringify({ requestId, approved: decision })
        });
        result.textContent = decision
          ? "Approval recorded. The plugin result is being added to this chat."
          : "Action declined. No plugin call was made.";
        emitTaskEvent({
          type: decision ? "step" : "stopped",
          step: "execute",
          status: decision ? "active" : "stopped",
          note: decision ? "Approval recorded; waiting for the connected tool result" : "You declined the requested plugin action"
        });
        await loadCloudHistory();
        if (decision && pendingActionIds.size === 0) {
          emitTaskEvent({ type: "complete", note: "Approved plugin action completed and cloud history refreshed" });
        } else if (decision) {
          emitTaskEvent({ type: "step", step: "execute", status: "active", note: "Another connected tool action is waiting for your review" });
        }
      } catch (error) {
        result.textContent = error.message || "Could not resolve this approval.";
        approve.disabled = false;
        deny.disabled = false;
      }
    };

    approve.addEventListener("click", () => resolve(true));
    deny.addEventListener("click", () => resolve(false));

    const autoSafeTools = new Set([
      "desktop_check_pc", "desktop_open_app", "desktop_open_url",
      "desktop_browser_read_page", "desktop_file_list",
      "desktop_file_search", "desktop_file_read"
    ]);
    try {
      const optedIn = localStorage.getItem("brevimo_jarvis_auto_safe") === "true";
      if (optedIn && autoSafeTools.has(String(action.toolName || ""))) {
        notice.replaceChildren(
          createElement("strong", "", "Auto-run enabled for this safe read / launch action."),
          createElement("p", "", "You opted into this limited category. This does not permit file edits, typing, clicks, shortcuts or destructive actions.")
        );
        result.textContent = "Running the opted-in safe action…";
        void resolve(true);
      }
    } catch {}
  }

  async function loadPendingActions() {
    const data = await runtimeFetch("/chat/pending");
    const actions = Array.isArray(data.actions) ? data.actions : [];
    for (const action of actions) appendApprovalCard(action, action.requestId);
  }

  async function loadCloudTasks() {
    const data = await runtimeFetch("/chat/tasks");
    emitTaskEvent({
      type: "cloud-tasks",
      tasks: Array.isArray(data.tasks) ? data.tasks : []
    });
    return Array.isArray(data.tasks) ? data.tasks : [];
  }

  window.addEventListener("brevimo:task-control", async (event) => {
    const detail = event.detail || {};
    const taskId = String(detail.taskId || "");
    const action = detail.action === "retry" ? "retry" : detail.action === "cancel" ? "cancel" : "";
    if (!/^[0-9a-f-]{36}$/i.test(taskId) || !action) return;
    try {
      if (action === "cancel") {
        await runtimeFetch("/chat/tasks/" + taskId + "/cancel", { method: "POST", body: "{}" });
        emitTaskEvent({ type: "task-control-result", action, taskId, ok: true, message: "Task cancelled. No further steps will be scheduled." });
      } else {
        const result = await runtimeFetch("/chat/tasks/" + taskId + "/retry", { method: "POST", body: "{}" });
        if (result.taskId) emitTaskEvent({ type: "cloud-task-active", taskId: result.taskId, stepNumber: result.stepNumber || 1 });
        emitTaskEvent({ type: "task-control-result", action, taskId, ok: true, message: "A new retry attempt has started from the saved task context." });
        if (result.text) appendChatMessage("assistant", result.text, "RETRY ATTEMPT");
        await loadCloudHistory();
      }
      await loadCloudTasks();
    } catch (error) {
      emitTaskEvent({ type: "task-control-result", action, taskId, ok: false, message: error.message || "Task control request failed." });
    }
  });

  async function loadCloudHistory() {
    const [historyData] = await Promise.all([
      runtimeFetch("/chat/history")
    ]);
    pendingActionIds.clear();
    renderCloudHistory(historyData.messages);
    await loadPendingActions();
    await loadCloudTasks();
    setStatus("PERSISTENT CLOUD AGENT READY", "ready");
  }

  function isLocalProjectBuildRequest(prompt) {
    const sourceCodeWorkflow = /\b(github|repository|repo|pull request|production|live website|live site|deploy|publish)\b/i.test(prompt);
    if (sourceCodeWorkflow) return false;
    const createIntent = /\b(build|create|make|generate|develop|scaffold|implement|give me|i need|i want|banav|banva|bana|dya|tayaar kar)\b|बनव|बनाओ|बनाना|तयार कर|द्या/i.test(prompt);
    const appTarget = /\b(app|application|website|web app|site|portfolio|landing page|project|game|server|tool|dashboard|panel|calculator|tracker|mini[- ]app)\b|ॲप|अॅप|वेबसाइट|गेम|सर्व्हर|टूल/i.test(prompt);
    return createIntent && appTarget;
  }

  async function sendCloudMessage(message) {
    if (cloudBusy) return;
    const prompt = String(message || "").trim();
    if (prompt.length < 2) return;

    // The persistent Worker Agent handles connected MCP tools and saved conversations;
    // it does not write into the browser Project Files/Preview store.
    if (isLocalProjectBuildRequest(prompt)) {
      try {
        sessionStorage.setItem("sc_agent_pending_local_prompt", prompt);
        localStorage.removeItem(CLOUD_MODE_KEY);
        cloudToggle.checked = false;
        runtimeToken = "";
        runtimeTokenExpiresAt = 0;
        window.location.reload();
        return;
      } catch (_) {
        appendChatMessage("assistant", "To create Project Files and Live Preview, turn off Persistent Cloud Agent and resend this request in Local Project Builder. Cloud Agent remains for connected services.", "PROJECT BUILDER");
        return;
      }
    }

    cloudBusy = true;
    emitTaskEvent({ type: "start", prompt });
    emitTaskEvent({ type: "step", step: "understand", status: "done", note: "Cloud Agent accepted the task and is checking its connected tools" });
    emitTaskEvent({ type: "step", step: "execute", status: "active", note: "Planning the request and checking available connected tools" });
    if (composerSend) composerSend.disabled = true;
    setStatus("CLOUD AGENT WORKING", "working");
    appendChatMessage("user", prompt, "YOU");
    if (starters) starters.hidden = true;
    const thinking = appendChatMessage("assistant", "Thinking and checking available tools…", "BREVIMO CLOUD AGENT");

    try {
      const data = await runtimeFetch("/chat/message", {
        method: "POST",
        body: JSON.stringify({ message: prompt })
      });
      thinking.remove();

      if (data.status === "approval_required") {
        emitTaskEvent({ type: "step", step: "execute", status: "active", note: "A connected tool action is paused until you review and approve it" });
        appendChatMessage(
          "assistant",
          "A connected plugin wants to run a tool. Review the exact request below before approving it.",
          "APPROVAL NEEDED"
        );
        appendApprovalCard(data.action || {}, data.requestId);
      } else if (data.status === "answered") {
        appendChatMessage("assistant", String(data.text || "No answer was returned."), "BREVIMO CLOUD AGENT");
        window.dispatchEvent(new CustomEvent("brevimo:agent-answer", { detail: { text: String(data.text || "") } }));
        emitTaskEvent({ type: "step", step: "save", status: "done", note: "Cloud response and conversation history received" });
        emitTaskEvent({ type: "complete", note: "Cloud Agent returned a response" });
      } else {
        throw new Error("The Agent returned an unrecognised response.");
      }

      cloudMessages = Array.isArray(data.history) ? data.history : cloudMessages;
      if (data.taskId) emitTaskEvent({ type: "cloud-task-active", taskId: data.taskId, stepNumber: data.stepNumber || 1 });
      await loadCloudTasks();
      if (chatTitle) chatTitle.textContent = "Persistent cloud chat · " + cloudMessages.length + " messages";
      setStatus("PERSISTENT CLOUD AGENT READY", "ready");
    } catch (error) {
      thinking.remove();
      emitTaskEvent({ type: "failed", note: error.message || "The Cloud Agent request failed" });
      appendChatMessage("assistant", error.message || "The Cloud Agent request failed.", "AGENT NOTICE");
      setStatus("CLOUD AGENT NEEDS ATTENTION", "error");
    } finally {
      cloudBusy = false;
      if (composerSend) composerSend.disabled = false;
    }
  }

  function renderPluginList() {
    if (!pluginList || !pluginTools) return;

    pluginList.replaceChildren();
    pluginTools.replaceChildren();

    const servers = Array.isArray(pluginState.servers) ? pluginState.servers : [];
    const tools = Array.isArray(pluginState.tools) ? pluginState.tools : [];
    if (pluginCount) pluginCount.textContent = servers.length + " connected";
    if (pluginServerCount) pluginServerCount.textContent = String(servers.length);
    if (pluginToolCount) pluginToolCount.textContent = String(tools.length);

    if (!servers.length) {
      pluginList.append(createElement("div", "agent-plugin-empty", "No plugins connected yet. Add a trusted MCP server above."));
    }

    for (const server of servers) {
      const card = createElement("article", "agent-plugin-card");
      const top = createElement("div", "agent-plugin-card-top");
      const title = createElement("strong", "", server.name || "Unnamed plugin");
      const rawState = String(server.state || "unknown").toLowerCase();
      const stateText = server.authUrl || rawState.includes("auth") ? "authorization needed"
        : server.error || rawState.includes("error") || rawState.includes("failed") ? "needs attention"
        : rawState.includes("ready") || rawState.includes("connected") ? "connected"
        : rawState.replace(/-/g, " ");
      const state = createElement("span", "agent-plugin-state", stateText);
      state.dataset.state = stateText === "connected" ? "connected" : stateText === "authorization needed" ? "authenticating" : stateText === "needs attention" ? "failed" : rawState;
      top.append(title, state);
      const url = createElement("p", "agent-plugin-url", server.url || "");
      const toolCountText = createElement("p", "agent-plugin-url", (Number(server.toolCount) || 0) + " discovered tools");
      const accessNote = createElement("p", "agent-plugin-access-note", "Access is limited to the tools and permissions granted by this provider account. Each action asks before it runs.");
      card.append(top, url, toolCountText, accessNote);

      if (server.error) card.append(createElement("p", "agent-plugin-error", String(server.error)));

      const actions = createElement("div", "agent-plugin-card-actions");
      if (server.authUrl) {
        const authUrl = safeHttpsUrl(server.authUrl);
        if (authUrl) {
          const authorize = createElement("a", "", "Authorize");
          authorize.href = authUrl;
          authorize.target = "_blank";
          authorize.rel = "noopener noreferrer";
          authorize.className = "agent-plugin-state";
          authorize.style.textDecoration = "none";
          actions.append(authorize);
        }
      }
      const reconnect = createElement("button", "", "Test / reconnect");
      reconnect.type = "button";
      reconnect.dataset.action = "reconnect";
      reconnect.dataset.serverId = server.id;
      const remove = createElement("button", "", "Disconnect");
      remove.type = "button";
      remove.dataset.action = "remove";
      remove.dataset.serverId = server.id;
      actions.append(reconnect, remove);
      card.append(actions);
      pluginList.append(card);
    }

    if (!tools.length) {
      pluginTools.append(createElement("div", "agent-plugin-empty", "No tools discovered. Connect a server and complete its authorization if needed."));
    }
    for (const item of tools) {
      const card = createElement("article", "agent-plugin-tool");
      card.append(createElement("strong", "", item.title || item.name));
      card.append(createElement("p", "", item.description || "No description provided."));
      card.append(createElement("code", "", item.name || ""));
      pluginTools.append(card);
    }
  }

  async function refreshPlugins() {
    if (!pluginSummary) return;
    setPluginSummary("Checking Cloudflare Agent runtime…", "info");
    try {
      const data = await runtimeFetch("/mcp/servers");
      pluginState = {
        servers: Array.isArray(data.servers) ? data.servers : [],
        tools: Array.isArray(data.tools) ? data.tools : [],
        totalTools: Number(data.totalTools) || 0
      };
      renderPluginList();
      setPluginSummary(
        "Connected · " + pluginState.servers.length + " server(s) · " + pluginState.totalTools + " tool(s) discovered.",
        "ready"
      );
    } catch (error) {
      setPluginSummary(error.message || "Plugin runtime unavailable.", "error");
      if (pluginList) {
        pluginList.replaceChildren(createElement("div", "agent-plugin-empty", "Sign in and make sure the Cloud Agent runtime is deployed before connecting plugins."));
      }
      if (pluginTools) {
        pluginTools.replaceChildren(createElement("div", "agent-plugin-empty", "Plugin tools are not available until the runtime is online."));
      }
    }
  }

  const pluginPresets = Object.freeze({
    cloudflare: { name: "Cloudflare", url: "https://mcp.cloudflare.com/mcp" },
    github: { name: "GitHub", url: "https://api.githubcopilot.com/mcp/" },
    supabase: {
      name: "Supabase · BREVIMO project",
      url: "https://mcp.supabase.com/mcp?project_ref=vwjykcjzfnbpksgcvojr&read_only=false&features=docs%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching%2Cfeedback%2Cnotebooks%2Cstorage"
    },
    tinyfish: { name: "TinyFish", url: "https://agent.tinyfish.ai/mcp" },
    netlify: { name: "Netlify", url: "https://mcp.netlify.com/mcp" },
    vercel: { name: "Vercel", url: "https://mcp.vercel.com" },
    posthog: { name: "PostHog", url: "https://mcp.posthog.com/mcp" },
    sentry: { name: "Sentry", url: "https://mcp.sentry.dev/mcp" },
    notion: { name: "Notion", url: "https://mcp.notion.com/mcp" },
    linear: { name: "Linear · read-only", url: "https://mcp.linear.app/mcp/readonly" },
    "cf-docs": { name: "Cloudflare Docs", url: "https://docs.mcp.cloudflare.com/mcp" },
    "cf-container": { name: "Cloudflare Container", url: "https://containers.mcp.cloudflare.com/mcp" },
    "cf-dex": { name: "Cloudflare DEX", url: "https://dex.mcp.cloudflare.com/mcp" },
    "cf-agents": { name: "Cloudflare Agents Docs", url: "https://agents.cloudflare.com/mcp" }
  });

  function filterPluginPresets() {
    const query = String(pluginSearchInput?.value || "").trim().toLowerCase();
    const cards = Array.from(document.querySelectorAll("#agent-plugin-presets .agent-plugin-preset"));
    let visible = 0;
    for (const card of cards) {
      const matches = !query || card.textContent.toLowerCase().includes(query);
      card.hidden = !matches;
      if (matches) visible += 1;
    }
    if (pluginFilterCount) {
      pluginFilterCount.textContent = visible + " of " + cards.length + " integrations";
    }
    if (pluginNoResults) pluginNoResults.hidden = visible > 0;
  }

  async function connectMcpServer(name, serverUrl, button) {
    const safeUrl = safeHttpsUrl(serverUrl);
    if (!safeUrl) throw new Error("The MCP server URL must be a valid HTTPS URL.");
    if (button) button.disabled = true;
    setPluginFormStatus("Connecting " + name + " and discovering its tools…");
    try {
      const data = await runtimeFetch("/mcp/servers", {
        method: "POST",
        body: JSON.stringify({ name, url: safeUrl, userConsent: true })
      });
      pluginState = data.plugins || pluginState;
      renderPluginList();
      const state = data.connection?.state || "connected";
      setPluginFormStatus(
        state === "authenticating"
          ? name + " is connected. Open its Authorize link and complete sign-in."
          : name + " connected and its tools were discovered."
      );
      await refreshPlugins();
      return data;
    } catch (error) {
      setPluginFormStatus(error.message || (name + " connection failed."), true);
      await refreshPlugins();
      throw error;
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function connectPluginPreset(event) {
    const button = event.target.closest("button[data-plugin-preset]");
    if (!button) return;
    const preset = pluginPresets[button.dataset.pluginPreset];
    if (!preset) return;
    if (!pluginConsent?.checked) {
      setPluginFormStatus("Tick the trust and permission checkbox below before connecting a service.", true);
      pluginConsent?.focus();
      return;
    }
    try {
      await connectMcpServer(preset.name, preset.url, button);
    } catch {
      // The connection error is already displayed beside the connector form.
    }
  }

  async function connectPlugin(event) {
    event.preventDefault();
    if (!pluginNameInput || !pluginUrlInput || !pluginConsent?.checked) {
      setPluginFormStatus("Confirm that you trust this MCP server before connecting.", true);
      return;
    }

    const name = pluginNameInput.value.trim();
    const serverUrl = pluginUrlInput.value.trim();
    if (name.length < 2 || name.length > 64) {
      setPluginFormStatus("Enter a plugin name between 2 and 64 characters.", true);
      return;
    }

    const connectButton = $("agent-plugin-connect");
    try {
      await connectMcpServer(name, serverUrl, connectButton);
      pluginForm.reset();
    } catch {
      // The connection error is already displayed beside the connector form.
    }
  }

  async function handlePluginAction(event) {
    const button = event.target.closest("button[data-action][data-server-id]");
    if (!button) return;
    const serverId = button.dataset.serverId;
    if (!serverId) return;
    const action = button.dataset.action;
    if (action === "remove" && !window.confirm("Disconnect this plugin and remove its tools from your Agent?")) return;

    button.disabled = true;
    try {
      const response = action === "remove"
        ? await runtimeFetch("/mcp/servers/" + encodeURIComponent(serverId), { method: "DELETE" })
        : await runtimeFetch("/mcp/servers/" + encodeURIComponent(serverId) + "/reconnect", { method: "POST", body: "{}" });

      pluginState = response.plugins || pluginState;
      renderPluginList();
      setPluginFormStatus(action === "remove" ? "Plugin disconnected." : "Plugin reconnection requested.");
      await refreshPlugins();
    } catch (error) {
      setPluginFormStatus(error.message || "The plugin operation failed.", true);
      button.disabled = false;
    }
  }

  async function checkRuntimeHealth() {
    try {
      const response = await fetch(RUNTIME_ORIGIN + "/health", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      runtimeHealth = Boolean(response.ok && data.ok);
      if (runtimeHealth) {
        setPluginSummary("Runtime online · sign in to view your connected plugins.", "ready");
      } else {
        setPluginSummary("The Agent runtime is not responding.", "error");
      }
    } catch {
      runtimeHealth = false;
      setPluginSummary("Cloud Agent runtime is not deployed or cannot be reached yet.", "error");
    }
  }

  async function enableCloudMode() {
    try {
      await getRuntimeToken();
      await loadCloudHistory();
      localStorage.setItem(CLOUD_MODE_KEY, "true");
      setStatus("PERSISTENT CLOUD AGENT READY", "ready");
    } catch (error) {
      cloudToggle.checked = false;
      localStorage.removeItem(CLOUD_MODE_KEY);
      appendChatMessage("assistant", error.message || "Cloud Agent sign-in failed.", "AGENT NOTICE");
      setStatus("LOCAL AGENT MODE", "ready");
    }
  }

  cloudToggle.addEventListener("change", async () => {
    if (cloudToggle.checked) {
      await enableCloudMode();
    } else {
      const accepted = window.confirm("Switch to the local Agent? The current cloud conversation will remain saved in your account.");
      if (!accepted) {
        cloudToggle.checked = true;
        return;
      }
      localStorage.removeItem(CLOUD_MODE_KEY);
      runtimeToken = "";
      runtimeTokenExpiresAt = 0;
      window.location.reload();
    }
  });

  // Capture the submit event before the legacy local Agent handler. When
  // Cloud mode is off, the existing local workspace flow remains unchanged.
  composer.addEventListener("submit", (event) => {
    if (!cloudToggle.checked) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const message = composerInput?.value || "";
    if (composerInput) composerInput.value = "";
    if (composerInput) composerInput.style.height = "";
    sendCloudMessage(message);
  }, true);

  if (cloudHistoryButton) {
    cloudHistoryButton.addEventListener("click", async () => {
      try {
        await loadCloudHistory();
      } catch (error) {
        appendChatMessage("assistant", error.message || "Cloud history could not be loaded.", "AGENT NOTICE");
      }
    });
  }

  const cloudClearButton = $("agent-cloud-clear");
  if (cloudClearButton) {
    cloudClearButton.addEventListener("click", async () => {
      if (!cloudToggle.checked) {
        appendChatMessage("assistant", "Enable Persistent Cloud Agent before clearing its account history.", "AGENT NOTICE");
        return;
      }
      if (!window.confirm("Delete this BREVIMO account's persistent Cloud Agent chat history and pending approvals?")) return;
      cloudClearButton.disabled = true;
      try {
        await runtimeFetch("/chat/history", { method: "DELETE" });
        pendingActionIds.clear();
        renderCloudHistory([]);
        setStatus("CLOUD HISTORY CLEARED", "ready");
      } catch (error) {
        appendChatMessage("assistant", error.message || "Cloud history could not be cleared.", "AGENT NOTICE");
      } finally {
        cloudClearButton.disabled = false;
      }
    });
  }

  if (pluginForm) pluginForm.addEventListener("submit", connectPlugin);
  if (pluginSearchInput) pluginSearchInput.addEventListener("input", filterPluginPresets);
  filterPluginPresets();
  $("agent-plugin-presets")?.addEventListener("click", connectPluginPreset);
  if (pluginRefresh) pluginRefresh.addEventListener("click", refreshPlugins);
  if (pluginList) pluginList.addEventListener("click", handlePluginAction);

  document.querySelectorAll('[data-work-tab="plugins"], [data-mobile-tab="plugins"]').forEach((button) => {
    button.addEventListener("click", () => {
      void refreshPlugins();
    });
  });

  window.addEventListener("sidecraft:auth-state", (event) => {
    runtimeToken = "";
    runtimeTokenExpiresAt = 0;
    const incomingUserId = String(event.detail?.user?.id || "");
    if (cloudOwnerUserId && incomingUserId !== cloudOwnerUserId) {
      cloudOwnerUserId = incomingUserId;
      pendingActionIds.clear();
      cloudMessages = [];
      feed.replaceChildren();
      if (cloudToggle.checked) {
        cloudToggle.checked = false;
        try { localStorage.removeItem(CLOUD_MODE_KEY); } catch {}
      }
      appendChatMessage("assistant", incomingUserId
        ? "Your BREVIMO account changed. Enable Persistent Cloud Agent to load the new account's history."
        : "You have signed out. Your private cloud chat is no longer shown in this browser.",
        "ACCOUNT SESSION CHANGED");
    }
    if (cloudToggle.checked && incomingUserId) {
      void loadCloudHistory().catch((error) => setStatus(error.message, "error"));
    }
    void refreshPlugins();
  });

  // Expose a minimal, promise-based bridge for other BREVIMO Agent UI modules.
  window.BREVIMO_AGENT_CLOUD = Object.freeze({
    runtimeOrigin: RUNTIME_ORIGIN,
    get health() { return runtimeHealth; },
    loadHistory: loadCloudHistory,
    refreshPlugins,
    sendMessage: sendCloudMessage,
    startDesktopPairing: () => runtimeFetch("/desktop/pair/start", { method: "POST", body: "{}" }),
    getDesktopDevices: async () => {
      const data = await runtimeFetch("/desktop/devices");
      return Array.isArray(data.devices) ? data.devices : [];
    },
    revokeDesktopDevice: (deviceId) => runtimeFetch("/desktop/devices/" + encodeURIComponent(String(deviceId)), { method: "DELETE" })
  });

  try {
    if (localStorage.getItem(CLOUD_MODE_KEY) === "true") {
      cloudToggle.checked = true;
    }
  } catch {}

  void checkRuntimeHealth();
  if (window.SIDECRAFT_AUTH?.ready) {
    if (cloudToggle.checked) void enableCloudMode();
  } else {
    void waitForAuth().then(() => {
      if (cloudToggle.checked) return enableCloudMode();
      return refreshPlugins().catch(() => {});
    }).catch(() => {
      if (pluginSummary) setPluginSummary("Sign in to BREVIMO to use plugin management.", "info");
    });
  }
})();