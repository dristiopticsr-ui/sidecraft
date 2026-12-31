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
  let cloudTasks = [];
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
    const cloudTask = cloudTasks[0] || null;
    const status = run?.status || cloudTask?.status || "idle";
    stateEl.textContent = status.toUpperCase();
    stateEl.dataset.state = status;
    const audit = Array.isArray(cloudTask?.audit) ? cloudTask.audit.slice(-4) : [];
    const auditText = audit.length ? " · Audit: " + audit.map(item => "Step " + item.stepNumber + " " + short(item.toolName, 42) + " (" + item.status + ")").join(" → ") : "";
    summaryEl.textContent = (run ? run.prompt : cloudTask ? short(cloudTask.prompt, 500) : "Your recent task runs and execution steps will appear here.") + auditText;
    stepsEl.replaceChildren();
    const labels = {
      understand: ["Understand request", "Classify the goal and required scope"],
      execute: ["Execute with AI", "Run the configured AI provider request"],
      save: ["Save and verify output", "Store generated files and deliver the response"]
    };
    steps.forEach((key, index) => {
      const cloudStep = cloudTask ? (
        key === "understand" ? { status: "done", note: "Task is saved in your signed-in Cloud Agent account" } :
        key === "execute" ? { status: cloudTask.status === "waiting_approval" ? "active" : cloudTask.status === "running" ? "active" : cloudTask.status === "failed" ? "failed" : cloudTask.status === "stopped" ? "stopped" : "done", note: "Step " + cloudTask.stepNumber + " of " + cloudTask.maxSteps + " · " + cloudTask.status.replace(/_/g, " ") } :
        { status: cloudTask.status === "completed" ? "done" : "queued", note: cloudTask.status === "completed" ? "Persistent task completed" : "Waiting for remaining approved steps" }
      ) : null;
      const step = run?.steps?.[key] || cloudStep || { status: "queued", note: "" };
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
    const localLabel = runs.length ? "Local · " + runs.length : "Local · 0";
    const cloudLabel = cloudTasks.length ? "Cloud account · " + cloudTasks.length + " persistent task(s)" : "Cloud account · no saved tool tasks";
    historyEl.textContent = localLabel + " · " + cloudLabel;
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
    } else if (data.type === "cloud-tasks") {
      cloudTasks = Array.isArray(data.tasks) ? data.tasks.slice(0, 8) : [];
      render();
    } else if (data.type === "cloud-task-active") {
      if (current) current.cloudTaskId = String(data.taskId || "");
      render();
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