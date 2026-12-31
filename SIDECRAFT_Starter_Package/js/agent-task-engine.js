(() => {
  "use strict";
  const KEY = "brevimo_agent_task_runs_v1";
  const root = document.getElementById("agent-task-monitor");
  if (!root) return;
  const stateEl = document.getElementById("agent-task-monitor-state");
  const summaryEl = document.getElementById("agent-task-monitor-summary");
  const stepsEl = document.getElementById("agent-task-steps");
  const historyEl = document.getElementById("agent-task-monitor-history");
  const retryBtn = document.getElementById("agent-task-retry");
  const input = document.getElementById("agent-input");
  const form = document.getElementById("agent-form");
  const steps = ["understand", "execute", "save"];
  let runs = [];
  let current = null;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (Array.isArray(saved)) runs = saved.filter(x => x && typeof x.id === "string").slice(0, 8);
  } catch (_) {}
  const short = (value, max = 150) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(runs.slice(0, 8))); } catch (_) {}
  }
  function render() {
    const run = current || runs[0];
    const status = run?.status || "idle";
    stateEl.textContent = status.toUpperCase();
    stateEl.dataset.state = status;
    summaryEl.textContent = run ? run.prompt : "Your recent task runs and execution steps will appear here.";
    stepsEl.replaceChildren();
    const labels = {
      understand: ["Understand request", "Classify the goal and required scope"],
      execute: ["Execute with AI", "Run the configured AI provider request"],
      save: ["Save and verify output", "Store generated files and deliver the response"]
    };
    steps.forEach((key, index) => {
      const step = run?.steps?.[key] || { status: "queued", note: "" };
      const li = document.createElement("li");
      li.dataset.step = key;
      li.dataset.status = step.status;
      const num = document.createElement("span"); num.textContent = String(index + 1).padStart(2, "0");
      const copy = document.createElement("div");
      const title = document.createElement("strong"); title.textContent = labels[key][0];
      const note = document.createElement("small"); note.textContent = step.note || labels[key][1];
      copy.append(title, note);
      const state = document.createElement("i"); state.textContent = step.status;
      li.append(num, copy, state); stepsEl.append(li);
    });
    historyEl.textContent = runs.length ? "Saved locally · " + runs.length + " recent task run(s)" : "No previous runs in this browser";
    retryBtn.disabled = !runs[0] || !["failed", "stopped"].includes(runs[0].status);
  }
  function updateStep(key, status, note) {
    if (!current) return;
    current.steps[key] = { status, note: short(note, 180) };
    persist(); render();
  }
  window.addEventListener("brevimo:task", event => {
    const data = event.detail || {};
    if (data.type === "start") {
      current = {
        id: "task-" + Date.now().toString(36),
        prompt: short(data.prompt, 500),
        status: "running",
        startedAt: Date.now(),
        steps: {
          understand: { status: "done", note: "Request captured; execution scope established" },
          execute: { status: "active", note: "Waiting for configured AI provider" },
          save: { status: "queued", note: "Waiting for the response" }
        }
      };
      runs.unshift(current); runs = runs.slice(0, 8); persist(); render();
    } else if (data.type === "step") {
      updateStep(data.step, data.status, data.note);
    } else if (data.type === "complete" && current) {
      updateStep("save", "done", data.note || "Output delivered");
      current.status = "completed"; current.finishedAt = Date.now(); persist(); render();
      current = null;
    } else if ((data.type === "failed" || data.type === "stopped") && current) {
      current.status = data.type; current.finishedAt = Date.now();
      const active = steps.find(key => current.steps[key]?.status === "active") || "save";
      updateStep(active, data.type, short(data.note, 180));
      current = null; persist(); render();
    }
  });
  retryBtn.addEventListener("click", () => {
    const last = runs[0];
    if (!last || !["failed", "stopped"].includes(last.status) || !input || !form) return;
    input.value = last.prompt;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    form.requestSubmit();
  });
  render();
})();