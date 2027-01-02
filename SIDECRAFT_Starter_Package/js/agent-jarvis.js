(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cloudToggle = $("agent-cloud-mode");
  const input = $("agent-input");
  const mic = $("agent-voice-button");
  const micLabel = $("agent-voice-button-label");
  const voiceStatus = $("agent-voice-status");
  const language = $("agent-voice-language");
  const replies = $("agent-voice-replies");
  const autoSafe = $("agent-desktop-auto-safe");
  const pairButton = $("agent-desktop-pair-start");
  const pairKeyRow = $("agent-desktop-key-row");
  const pairKey = $("agent-desktop-pair-key");
  const pairCopy = $("agent-desktop-copy-key");
  const pairStatus = $("agent-desktop-pair-status");
  const refreshDevices = $("agent-desktop-refresh");
  const devicesList = $("agent-desktop-devices");

  const AUTO_SAFE_KEY = "brevimo_jarvis_auto_safe";
  const VOICE_REPLY_KEY = "brevimo_jarvis_voice_replies";
  let recognition = null;
  let transcript = "";
  let voiceBusy = false;

  function status(message, state = "info") {
    if (!voiceStatus) return;
    voiceStatus.textContent = message;
    voiceStatus.dataset.state = state;
  }

  function setMicState(active) {
    if (!mic) return;
    mic.classList.toggle("is-listening", active);
    mic.setAttribute("aria-pressed", String(active));
    if (micLabel) micLabel.textContent = active ? "Stop listening" : "Speak to Jarvis";
  }

  function cloudReady() {
    return Boolean(cloudToggle?.checked && window.BREVIMO_AGENT_CLOUD?.sendMessage);
  }

  function startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      status("Speech recognition is not available in this browser. Open BREVIMO Agent in the latest Chrome or Edge, or type your command.", "error");
      return;
    }
    if (!cloudReady()) {
      status("First enable Persistent Cloud Agent. Voice commands are sent to your private signed-in Agent session.", "error");
      cloudToggle?.focus();
      return;
    }
    if (voiceBusy) return;

    try {
      recognition = new SpeechRecognition();
      recognition.lang = language?.value || "mr-IN";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      transcript = "";
      voiceBusy = true;
      setMicState(true);
      status("Listening… Speak your instruction clearly.", "working");

      recognition.onresult = (event) => {
        let finalText = "";
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const part = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalText += part;
          else interim += part;
        }
        if (finalText.trim()) transcript += (transcript ? " " : "") + finalText.trim();
        if (interim.trim()) status("Hearing: " + interim.trim().slice(0, 140), "working");
      };

      recognition.onerror = (event) => {
        const descriptions = {
          "not-allowed": "Microphone permission was blocked. Allow microphone access for BREVIMO in your browser settings.",
          "no-speech": "No speech detected. Tap the microphone and try again.",
          "audio-capture": "No microphone was found. Check your Windows microphone.",
          "network": "Browser speech recognition needs an active network connection."
        };
        status(descriptions[event.error] || ("Speech recognition error: " + event.error), "error");
      };

      recognition.onend = () => {
        voiceBusy = false;
        setMicState(false);
        const command = transcript.trim();
        if (!command) {
          status("No final transcript received. Try again or type your command.", "info");
          return;
        }
        if (!cloudReady()) {
          if (input) input.value = command;
          status("Transcript ready. Enable Persistent Cloud Agent and send it.", "error");
          return;
        }
        if (input) input.value = command;
        status("Sending your voice command to BREVIMO JARVIS…", "working");
        try {
          window.BREVIMO_AGENT_CLOUD.sendMessage(command);
          status("Voice command sent. Jarvis is working in the Agent workspace.", "success");
        } catch (error) {
          status(error?.message || "Could not send the voice command.", "error");
        }
      };

      recognition.start();
    } catch (error) {
      voiceBusy = false;
      setMicState(false);
      status(error?.message || "Could not start speech recognition.", "error");
    }
  }

  mic?.addEventListener("click", () => {
    if (voiceBusy && recognition) {
      try { recognition.stop(); } catch {}
      return;
    }
    startVoice();
  });

  function stripUiPayload(value) {
    return String(value || "")
      .replace(/:::BREVIMO_UI[\s\S]*?:::END_BREVIMO_UI/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[\x60*_#>]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1800);
  }

  function speak(text) {
    if (!replies?.checked || !("speechSynthesis" in window)) return;
    const clean = stripUiPayload(text);
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = language?.value || "mr-IN";
    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }

  try {
    autoSafe.checked = localStorage.getItem(AUTO_SAFE_KEY) === "true";
    replies.checked = localStorage.getItem(VOICE_REPLY_KEY) !== "false";
  } catch {}

  autoSafe?.addEventListener("change", () => {
    try { localStorage.setItem(AUTO_SAFE_KEY, String(autoSafe.checked)); } catch {}
  });
  replies?.addEventListener("change", () => {
    try { localStorage.setItem(VOICE_REPLY_KEY, String(replies.checked)); } catch {}
  });
  window.addEventListener("brevimo:agent-answer", (event) => speak(event.detail?.text));

  function pairStatusText(message, isError = false) {
    if (!pairStatus) return;
    pairStatus.textContent = message;
    pairStatus.dataset.state = isError ? "error" : "info";
  }

  pairButton?.addEventListener("click", async () => {
    if (!cloudReady()) {
      pairStatusText("Enable Persistent Cloud Agent and sign in before generating a pairing key.", true);
      cloudToggle?.focus();
      return;
    }
    pairButton.disabled = true;
    pairStatusText("Generating a short-lived pairing key…");
    try {
      const data = await window.BREVIMO_AGENT_CLOUD.startDesktopPairing();
      if (!data?.pairingKey) throw new Error("The server did not return a pairing key.");
      pairKey.textContent = data.pairingKey;
      pairKeyRow.hidden = false;
      pairStatusText("Key generated. Paste it into BREVIMO JARVIS Companion on your Windows PC within 5 minutes.");
    } catch (error) {
      pairStatusText(error?.message || "Could not generate a pairing key.", true);
    } finally {
      pairButton.disabled = false;
    }
  });

  pairCopy?.addEventListener("click", async () => {
    const value = pairKey?.textContent || "";
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      pairCopy.textContent = "Copied";
      window.setTimeout(() => { pairCopy.textContent = "Copy"; }, 1600);
    } catch {
      pairStatusText("Clipboard access is blocked. Select and copy the pairing key manually.", true);
    }
  });

  function renderDevices(devices) {
    if (!devicesList) return;
    devicesList.replaceChildren();
    if (!devices.length) {
      const empty = document.createElement("p");
      empty.textContent = "No Windows PCs are paired yet.";
      devicesList.append(empty);
      return;
    }
    devices.forEach((device) => {
      const row = document.createElement("div");
      row.className = "agent-desktop-device";
      const copy = document.createElement("div");
      copy.className = "agent-desktop-device-copy";
      const name = document.createElement("strong");
      name.textContent = String(device.name || "Windows PC");
      const meta = document.createElement("span");
      const last = device.lastSeen ? new Date(device.lastSeen).toLocaleString() : "No recent connection";
      meta.textContent = (device.status === "online" ? "Online" : "Offline") + " · Last seen " + last;
      copy.append(name, meta);
      const revoke = document.createElement("button");
      revoke.type = "button";
      revoke.className = "agent-btn agent-btn-subtle";
      revoke.textContent = "Disconnect";
      revoke.addEventListener("click", async () => {
        if (!window.confirm("Disconnect " + String(device.name || "this Windows PC") + "? Its stored device token will stop working.")) return;
        revoke.disabled = true;
        try {
          await window.BREVIMO_AGENT_CLOUD.revokeDesktopDevice(device.id);
          await loadDevices();
        } catch (error) {
          pairStatusText(error?.message || "Could not disconnect this device.", true);
          revoke.disabled = false;
        }
      });
      row.append(copy, revoke);
      devicesList.append(row);
    });
  }

  async function loadDevices() {
    if (!cloudReady()) {
      pairStatusText("Enable Persistent Cloud Agent and sign in to view paired PCs.", true);
      return;
    }
    if (refreshDevices) refreshDevices.disabled = true;
    try {
      const devices = await window.BREVIMO_AGENT_CLOUD.getDesktopDevices();
      renderDevices(devices);
    } catch (error) {
      pairStatusText(error?.message || "Could not load paired devices.", true);
    } finally {
      if (refreshDevices) refreshDevices.disabled = false;
    }
  }

  refreshDevices?.addEventListener("click", () => void loadDevices());
  document.querySelectorAll('[data-work-tab="plugins"], [data-mobile-tab="plugins"]').forEach((button) => {
    button.addEventListener("click", () => void loadDevices());
  });

  window.BREVIMO_JARVIS_VOICE = Object.freeze({
    speak,
    get listening() { return voiceBusy; },
    stop() {
      if (recognition && voiceBusy) recognition.stop();
    }
  });
})();