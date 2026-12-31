(() => {
  "use strict";
  if (window.__SIDECRAFT_VOICE_PAGE__) return;
  window.__SIDECRAFT_VOICE_PAGE__ = true;

  const $ = (id) => document.getElementById(id);
  const languageEl = $("voice-language");
  const aiStatus = $("ai-status");
  const aiStateText = $("ai-state-text");
  const aiOrb = $("ai-orb");
  const aiTranscript = $("ai-transcript");
  const aiStart = $("ai-start");
  const aiTalk = $("ai-talk");
  const aiEnd = $("ai-end");
  const aiNote = $("ai-note");
  const userStatus = $("user-status");
  const roomInput = $("room-code");
  const roomCreate = $("room-create");
  const roomJoin = $("room-join");
  const roomShare = $("room-share");
  const roomLink = $("room-link");
  const roomCopy = $("room-copy");
  const userCall = $("user-call");
  const userAccept = $("user-accept");
  const userEnd = $("user-end");
  const peerTitle = $("peer-title");
  const peerSubtitle = $("peer-subtitle");
  const peerAvatar = $("peer-avatar");
  const remoteAudio = $("remote-audio");
  const localAudio = $("local-audio");
  const callDuration = $("call-duration");
  const callQuality = $("call-quality");

  const aiMessages = [];
  let voiceConfigured = false;
  let voiceAuthenticated = false;
  let currentUser = null;
  let currentSession = null;
  let voiceChoices = [];
  let selectedVoiceId = "";
  let aiSessionActive = false;
  let recorder = null;
  let recordingStream = null;
  let recordingTimer = null;
  let recognition = null;
  let isRecording = false;
  let currentAudio = null;
  let currentAudioUrl = "";
  let currentAudioController = null;
  let currentAudioReader = null;
  let channel = null;
  let roomCode = "";
  let instanceId = crypto.randomUUID();
  let peer = null;
  let localStream = null;
  let remotePeerId = "";
  let pendingOffer = null;
  let queuedIce = [];
  let callStartedAt = 0;
  let callTimer = null;
  let connectedPeers = [];

  function setStatus(element, label, state = "idle") {
    if (!element) return;
    element.dataset.state = state;
    const text = element.querySelector("span");
    if (text) text.textContent = label;
  }

  function showMessage(role, text) {
    const empty = aiTranscript.querySelector(".voice-empty");
    if (empty) empty.remove();
    const article = document.createElement("div");
    article.className = "voice-message " + role;
    const label = document.createElement("small");
    label.textContent = role === "user" ? "You" : "Filex";
    const body = document.createElement("div");
    body.textContent = text;
    article.append(label, body);
    aiTranscript.append(article);
    aiTranscript.scrollTop = aiTranscript.scrollHeight;
  }

  function setAIState(state, message) {
    aiStateText.textContent = message;
    aiOrb.classList.toggle("is-listening", state === "listening");
    aiOrb.classList.toggle("is-speaking", state === "speaking");
    setStatus(aiStatus, ({
      idle: "Ready", ready: "Voice session active", listening: "Listening",
      working: "Thinking", speaking: "Speaking", error: "Needs attention"
    })[state] || "Ready", state);
  }

  function languageName(code) {
    return ({ mr: "Marathi", hi: "Hindi", en: "English" })[code] || "Auto";
  }

  function getAuth() {
    const auth = window.SIDECRAFT_AUTH || {};
    return {
      client: auth.client || null,
      session: auth.session || null,
      user: auth.user || null,
      ready: Boolean(auth.ready)
    };
  }

  async function waitForAuth() {
    for (let i = 0; i < 80; i++) {
      const auth = getAuth();
      if (auth.ready && auth.client) return auth;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return getAuth();
  }

  async function apiHeaders() {
    if (!currentSession?.access_token) throw new Error("Sign in to use the ElevenLabs voice service.");
    return { Authorization: "Bearer " + currentSession.access_token };
  }

  async function refreshAuthState() {
    const auth = getAuth();
    currentUser = auth.user;
    currentSession = auth.session;
    voiceAuthenticated = Boolean(currentUser && currentSession?.access_token && !currentUser.is_anonymous);
    if (!voiceAuthenticated) {
      aiNote.textContent = "Sign in to use AI voice. User-to-user audio rooms can still be joined with an invite link.";
      aiStart.disabled = true;
      aiTalk.disabled = true;
      return;
    }
    aiStart.disabled = false;
    aiNote.textContent = "Checking the secure voice service…";
    try {
      const response = await fetch("/api/voice", { cache: "no-store" });
      const data = await response.json();
      voiceConfigured = Boolean(data.configured);
      if (voiceConfigured) {
        await loadVoices();
        aiNote.textContent = "ElevenLabs Scribe transcription + multilingual speech are connected. Your voice is sent for transcription only after you tap Speak.";
      } else {
        aiNote.textContent = "ElevenLabs is not configured. AI voice is paused so it will not switch to clipped browser speech.";
      }
      aiNote.textContent += " Voice processing requires sign-in. Speak naturally; the complete audio is processed after you stop recording.";
    } catch {
      voiceConfigured = false;
      aiNote.textContent = "Voice service health could not be checked. Please retry after the ElevenLabs service is available.";
    }
  }

  async function loadVoices() {
    try {
      const response = await fetch("/api/voice?action=voices", { headers: await apiHeaders(), cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load voices.");
      voiceChoices = Array.isArray(data.voices) ? data.voices : [];
      const labels = ["Marathi / Indian multilingual", "Hindi / Indian multilingual", "English / multilingual"];
      const score = (voice) => {
        const text = (voice.name + " " + Object.values(voice.labels || {}).join(" ")).toLowerCase();
        return (/(indian|india|hindi|marathi)/.test(text) ? 5 : 0) +
          (/(multilingual)/.test(text) ? 3 : 0) +
          (voice.category === "premade" ? 1 : 0);
      };
      voiceChoices.sort((a,b) => score(b)-score(a));
      const preferred = voiceChoices.find(v => /(warm|soft|gentle|calm|friendly|natural|conversational)/i.test(v.name + " " + Object.values(v.labels || {}).join(" ")))
        || voiceChoices.find(v => v.category === "premade") || voiceChoices[0];
      if (preferred) selectedVoiceId = preferred.voice_id;
      renderVoiceChoices();
    } catch (error) {
      voiceChoices = [];
      selectedVoiceId = "";
      aiNote.textContent = error.message + " ElevenLabs voice is unavailable; browser voice will not be substituted.";
    }
  }

  function renderVoiceChoices() {
    const target = document.querySelector(".voice-ai-controls");
    let wrap = $("voice-voice-picker");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "voice-voice-picker";
      wrap.className = "voice-voice-picker";
      const label = document.createElement("label");
      label.className = "voice-voice-label";
      label.textContent = "AI VOICE";
      label.htmlFor = "voice-voice-trigger";
      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.id = "voice-voice-trigger";
      trigger.className = "voice-voice-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      const current = document.createElement("span");
      current.className = "voice-voice-current";
      const chevron = document.createElement("span");
      chevron.className = "voice-voice-chevron";
      chevron.setAttribute("aria-hidden", "true");
      chevron.textContent = "⌄";
      trigger.append(current, chevron);
      const list = document.createElement("div");
      list.id = "voice-voice-list";
      list.className = "voice-voice-list";
      list.setAttribute("role", "listbox");
      list.setAttribute("aria-label", "Available AI voices");
      list.hidden = true;
      wrap.append(label, trigger, list);
      target.parentElement.insertBefore(wrap, target);
      trigger.addEventListener("click", () => {
        const open = trigger.getAttribute("aria-expanded") !== "true";
        trigger.setAttribute("aria-expanded", String(open));
        list.hidden = !open;
      });
      list.addEventListener("click", event => {
        const option = event.target.closest("[role=option]");
        if (!option) return;
        selectedVoiceId = option.dataset.voiceId;
        updateVoicePicker();
        trigger.setAttribute("aria-expanded", "false");
        list.hidden = true;
      });
      document.addEventListener("click", event => {
        if (!wrap.contains(event.target)) {
          trigger.setAttribute("aria-expanded", "false");
          list.hidden = true;
        }
      });
      trigger.addEventListener("keydown", event => {
        if (event.key === "Escape") { trigger.setAttribute("aria-expanded", "false"); list.hidden = true; }
        if (event.key === "ArrowDown") { event.preventDefault(); trigger.click(); list.querySelector("[role=option]")?.focus(); }
      });
    }
    updateVoicePicker();
  }

  function updateVoicePicker() {
    const wrap = $("voice-voice-picker");
    if (!wrap) return;
    const trigger = $("voice-voice-trigger");
    const current = wrap.querySelector(".voice-voice-current");
    const list = $("voice-voice-list");
    const selected = voiceChoices.find(v => v.voice_id === selectedVoiceId) || voiceChoices[0];
    current.textContent = selected ? selected.name + (selected.category ? " · " + selected.category : "") : "No voices available";
    trigger.disabled = !voiceChoices.length;
    list.replaceChildren();
    voiceChoices.forEach(voice => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "voice-voice-option";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(voice.voice_id === selectedVoiceId));
      option.dataset.voiceId = voice.voice_id;
      const name = document.createElement("span");
      name.textContent = voice.name;
      const category = document.createElement("small");
      category.textContent = voice.category || "Voice";
      option.append(name, category);
      list.append(option);
    });
  }

  function speechLang() {
    return ({ mr: "mr-IN", hi: "hi-IN", en: "en-IN" })[languageEl.value] || "en-IN";
  }

  function speakBrowser(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang();
    utterance.rate = 1;
    utterance.onstart = () => setAIState("speaking", "Filex is speaking…");
    utterance.onend = () => setAIState("ready", "Your turn. Tap Speak when you are ready.");
    utterance.onerror = () => setAIState("ready", "Your turn. Tap Speak when you are ready.");
    window.speechSynthesis.speak(utterance);
  }

  function finishAudioPlayback(audio, url, controller) {
    audio.onplay = () => setAIState("speaking", "Filex is speaking…");
    audio.onended = () => {
      if (currentAudio !== audio) return;
      setAIState("ready", "Your turn. Tap Speak when you are ready.");
      URL.revokeObjectURL(url);
      currentAudioUrl = "";
      currentAudio = null;
      currentAudioReader = null;
      if (currentAudioController === controller) currentAudioController = null;
    };
    audio.onerror = () => {
      if (currentAudio !== audio) return;
      setAIState("error", "Audio playback stopped. Tap Speak to try again.");
      URL.revokeObjectURL(url);
      currentAudioUrl = "";
      currentAudio = null;
      if (currentAudioController === controller) currentAudioController = null;
    };
  }

  async function playBufferedSpeech(response, controller) {
    const blob = await response.blob();
    if (controller.signal.aborted || currentAudioController !== controller) return;
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudioUrl = url;
    currentAudio = audio;
    finishAudioPlayback(audio, url, controller);
    await audio.play();
  }

  async function playStreamingSpeech(response, controller) {
    const mimeType = "audio/mpeg";
    if (!response.body || !window.MediaSource || !MediaSource.isTypeSupported(mimeType)) {
      await playBufferedSpeech(response, controller);
      return;
    }

    const mediaSource = new MediaSource();
    const url = URL.createObjectURL(mediaSource);
    const audio = new Audio();
    audio.preload = "auto";
    audio.src = url;
    currentAudioUrl = url;
    currentAudio = audio;

    try {
      await new Promise((resolve, reject) => {
        mediaSource.addEventListener("sourceopen", resolve, { once: true });
        mediaSource.addEventListener("error", () => reject(new Error("The browser could not open the streaming audio player.")), { once: true });
      });
      if (controller.signal.aborted || currentAudioController !== controller) return;
      let sourceBuffer;
      try {
        sourceBuffer = mediaSource.addSourceBuffer(mimeType);
      } catch (_) {
        audio.pause();
        audio.removeAttribute("src");
        URL.revokeObjectURL(url);
        currentAudioUrl = "";
        currentAudio = null;
        await playBufferedSpeech(response, controller);
        return;
      }

      finishAudioPlayback(audio, url, controller);
      const appendChunk = (chunk) => new Promise((resolve, reject) => {
        const onUpdate = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error("A speech audio chunk could not be played.")); };
        const cleanup = () => {
          sourceBuffer.removeEventListener("updateend", onUpdate);
          sourceBuffer.removeEventListener("error", onError);
        };
        sourceBuffer.addEventListener("updateend", onUpdate, { once: true });
        sourceBuffer.addEventListener("error", onError, { once: true });
        try { sourceBuffer.appendBuffer(chunk); }
        catch (error) { cleanup(); reject(error); }
      });

      const reader = response.body.getReader();
      currentAudioReader = reader;
      let receivedBytes = 0;
      let playbackStarted = false;
      while (true) {
        const item = await reader.read();
        if (item.done) break;
        if (!item.value?.byteLength) continue;
        receivedBytes += item.value.byteLength;
        await appendChunk(item.value);
        if (!playbackStarted) {
          playbackStarted = true;
          // Start after the first MP3 segment is appended; do not wait for the full answer.
          await audio.play();
        }
        if (controller.signal.aborted || currentAudioController !== controller) {
          await reader.cancel().catch(() => {});
          return;
        }
      }
      currentAudioReader = null;
      if (!receivedBytes) throw new Error("The voice service returned an empty audio stream.");
      if (mediaSource.readyState === "open") mediaSource.endOfStream();
      if (!playbackStarted) throw new Error("The voice service returned no playable audio.");
    } catch (error) {
      if (currentAudioReader) {
        await currentAudioReader.cancel().catch(() => {});
        currentAudioReader = null;
      }
      if (currentAudio === audio) {
        audio.pause();
        audio.removeAttribute("src");
        URL.revokeObjectURL(url);
        currentAudioUrl = "";
        currentAudio = null;
      }
      throw error;
    }
  }

  async function speakElevenLabs(text) {
    if (!voiceConfigured || !selectedVoiceId) throw new Error("Choose an ElevenLabs voice and verify the API connection first.");
    stopAudio();
    const controller = new AbortController();
    currentAudioController = controller;
    setAIState("working", "Preparing the voice stream…");
    try {
      const response = await fetch("/api/voice?action=speak", {
        method: "POST",
        headers: { ...(await apiHeaders()), "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text: text.slice(0, 1800), voiceId: selectedVoiceId, language: languageEl.value }),
        signal: controller.signal
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not generate the AI voice.");
      }
      await playStreamingSpeech(response, controller);
    } catch (error) {
      if (controller.signal.aborted) return;
      setAIState("error", error.message || "ElevenLabs speech failed.");
      aiNote.textContent = (error.message || "ElevenLabs speech failed.") + " Tap Speak to retry.";
      throw error;
    } finally {
      if (currentAudioController === controller && !currentAudio) currentAudioController = null;
    }
  }

  function stopAudio() {
    if (currentAudioController) currentAudioController.abort();
    currentAudioController = null;
    if (currentAudioReader) {
      currentAudioReader.cancel().catch(() => {});
      currentAudioReader = null;
    }
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.removeAttribute("src");
      currentAudio.load();
      currentAudio = null;
    }
    if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = "";
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  async function askFilex(transcript) {
    const content = languageEl.value === "auto"
      ? "Reply in the same language as my message. I may mix Marathi, Hindi and English. " + transcript
      : "Please reply in " + languageName(languageEl.value) + ". " + transcript;
    aiMessages.push({ role: "user", parts: [{ text: content }] });
    showMessage("user", transcript);
    setAIState("working", "Filex is thinking…");
    aiTalk.disabled = true;
    try {
      const response = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ contents: aiMessages.slice(-12), mode: "voice", outputMode: "short", provider: "auto" })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Filex could not answer right now.");
      const answer = String(data.text || "").trim();
      if (!answer) throw new Error("Filex returned an empty answer. Please try again.");
      aiMessages.push({ role: "model", parts: [{ text: answer }] });
      showMessage("assistant", answer);
      await speakElevenLabs(answer);
    } catch (error) {
      setAIState("error", error.message || "Voice response failed.");
      showMessage("assistant", error.message || "Voice response failed.");
    } finally {
      aiTalk.disabled = !aiSessionActive;
    }
  }

  async function transcribeBlob(blob) {
    if (!voiceConfigured) throw new Error("ElevenLabs transcription is not configured. Browser speech fallback is disabled.");
    const form = new FormData();
    const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
    form.append("file", blob, "sidecraft-voice." + extension);
    form.append("language", languageEl.value);
    const response = await fetch("/api/voice?action=transcribe", {
      method: "POST",
      headers: await apiHeaders(),
      body: form
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Speech recognition failed.");
    return data.text;
  }

  function transcribeBrowser() {
    return new Promise((resolve, reject) => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        reject(new Error("Voice recognition is unavailable in this browser. Enable ElevenLabs API or use a supported browser."));
        return;
      }
      recognition = new SpeechRecognition();
      recognition.lang = speechLang();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      let settled = false;
      recognition.onresult = event => {
        if (settled) return;
        settled = true;
        resolve(String(event.results?.[0]?.[0]?.transcript || "").trim());
      };
      recognition.onerror = event => {
        if (settled) return;
        settled = true;
        reject(new Error(event.error === "not-allowed" ? "Microphone permission was denied." : "Browser speech recognition failed."));
      };
      recognition.onend = () => {
        recognition = null;
        if (!settled) {
          settled = true;
          reject(new Error("No speech was detected. Tap Speak and try again."));
        }
      };
      try { recognition.start(); } catch (error) { reject(error); }
    });
  }

  function showTranscriptReview(transcript) {
    setAIState("ready", "Check the words below, then send them to Filex.");
    const panel = document.createElement("div");
    panel.className = "voice-transcript-review";
    const title = document.createElement("strong");
    title.textContent = "Check your transcript";
    const hint = document.createElement("p");
    hint.textContent = "Names and Marathi-English mixed words can be misheard. Correct anything before sending; this does not use extra AI credits.";
    const editor = document.createElement("textarea");
    editor.className = "voice-transcript-editor";
    editor.rows = 3;
    editor.setAttribute("aria-label", "Edit your speech transcript");
    editor.value = transcript;
    const actions = document.createElement("div");
    actions.className = "voice-review-actions";
    const send = document.createElement("button");
    send.type = "button";
    send.className = "voice-button voice-primary";
    send.textContent = "Send to Filex";
    const discard = document.createElement("button");
    discard.type = "button";
    discard.className = "voice-button voice-secondary";
    discard.textContent = "Record again";
    send.addEventListener("click", async () => {
      const corrected = editor.value.trim();
      if (!corrected) { editor.focus(); return; }
      panel.remove();
      await askFilex(corrected);
    });
    discard.addEventListener("click", () => {
      panel.remove();
      setAIState("ready", "Tap Speak to record again.");
    });
    actions.append(send, discard);
    panel.append(title, hint, editor, actions);
    aiTranscript.append(panel);
    aiTranscript.scrollTop = aiTranscript.scrollHeight;
    editor.focus();
  }

  async function startRecording() {
    stopAudio();
    setAIState("listening", "Listening… tap the microphone again when you finish.");
    aiTalk.classList.add("is-recording");
    aiTalk.querySelector("span").textContent = "Stop and send";
    if (!voiceConfigured) {
      aiTalk.classList.remove("is-recording");
      aiTalk.querySelector("span").textContent = "Tap to speak";
      setAIState("error", "ElevenLabs is not connected. Browser voice recognition is intentionally disabled.");
      return;
    }
    try {
      recordingStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" :
        MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
      recorder = new MediaRecorder(recordingStream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
      recorder.onerror = () => finishRecording();
      recorder.onstop = async () => {
        const recordedMimeType = recorder?.mimeType || chunks[0]?.type || "audio/webm";
        const blob = new Blob(chunks, { type: recordedMimeType });
        releaseRecording();
        aiTalk.classList.remove("is-recording");
        aiTalk.querySelector("span").textContent = "Tap to speak";
        setAIState("working", "Transcribing your message…");
        try {
          const transcript = await transcribeBlob(blob);
          if (transcript) showTranscriptReview(transcript);
          else setAIState("ready", "I didn't hear anything. Tap Speak and try again.");
        } catch (error) {
          setAIState("error", error.message);
          showMessage("assistant", error.message);
        }
      };
      recorder.start(1000);
      isRecording = true;
      clearTimeout(recordingTimer);
      recordingTimer = setTimeout(() => {
        if (isRecording) finishRecording();
      }, 120000);
    } catch (error) {
      aiTalk.classList.remove("is-recording");
      aiTalk.querySelector("span").textContent = "Tap to speak";
      setAIState("error", error.name === "NotAllowedError" ? "Allow microphone access to speak with Filex." : "Could not open the microphone.");
    }
  }

  function releaseRecording() {
    clearTimeout(recordingTimer);
    recordingTimer = null;
    if (recordingStream) recordingStream.getTracks().forEach(track => track.stop());
    recordingStream = null;
    recorder = null;
    isRecording = false;
  }

  function finishRecording() {
    if (recorder && recorder.state !== "inactive") {
      isRecording = false;
      recorder.stop();
    }
  }

  function toggleRecording() {
    if (!aiSessionActive) return;
    if (isRecording) finishRecording();
    else startRecording();
  }

  function startAISession() {
    aiSessionActive = true;
    aiMessages.length = 0;
    aiStart.disabled = true;
    aiTalk.disabled = false;
    aiEnd.disabled = false;
    setAIState("ready", "Voice session is active. Tap Speak to talk to Filex.");
    showMessage("assistant", "Hi! I'm Filex. बोलूया — what would you like help with?");
  }

  function endAISession() {
    aiSessionActive = false;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (recognition) recognition.stop();
    releaseRecording();
    stopAudio();
    aiStart.disabled = !voiceAuthenticated;
    aiTalk.disabled = true;
    aiEnd.disabled = true;
    aiTalk.classList.remove("is-recording");
    aiTalk.querySelector("span").textContent = "Tap to speak";
    setAIState("idle", "Voice session ended.");
  }

  function randomRoomCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function parseRoomInput(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    try {
      const url = new URL(text, location.origin);
      const fromLink = url.searchParams.get("room") || url.searchParams.get("call");
      return (fromLink || text).replace(/[^a-f0-9]/gi, "").slice(0, 24);
    } catch {
      return text.replace(/[^a-f0-9]/gi, "").slice(0, 24);
    }
  }

  function setUserStatus(label, state = "idle") {
    setStatus(userStatus, label, state);
  }

  function getPresentPeers() {
    if (!channel) return [];
    const state = channel.presenceState();
    return Object.values(state).flat().filter(item => item && item.id && item.id !== instanceId);
  }

  function updatePeerPresence() {
    connectedPeers = getPresentPeers();
    const first = connectedPeers[0];
    if (connectedPeers.length > 1) {
      remotePeerId = "";
      peerTitle.textContent = "This invite room is full";
      peerSubtitle.textContent = "A BREVIMO voice room supports two people at a time.";
      peerAvatar.textContent = "2/2";
      userCall.disabled = true;
      setUserStatus("Room full", "error");
      return;
    }
    if (first) {
      remotePeerId = first.id;
      peerTitle.textContent = first.name || "Another BREVIMO user";
      peerSubtitle.textContent = "Connected to the invite room. You can start a call.";
      peerAvatar.textContent = (first.name || "SC").trim().slice(0,2).toUpperCase();
      userCall.disabled = false;
      setUserStatus("Room ready", "connected");
    } else {
      remotePeerId = "";
      peerTitle.textContent = "Waiting for the other person";
      peerSubtitle.textContent = "Share the invite link so they can join.";
      peerAvatar.textContent = "SC";
      userCall.disabled = true;
      setUserStatus(roomCode ? "Waiting" : "Not connected", roomCode ? "ringing" : "idle");
    }
  }

  async function sendSignal(type, data = {}) {
    if (!channel) return;
    await channel.send({ type: "broadcast", event: "signal", payload: { type, from: instanceId, to: remotePeerId || null, ...data } });
  }

  async function connectRoom(code) {
    const clean = String(code || "").replace(/[^a-f0-9]/gi, "").toLowerCase();
    if (clean.length < 16 || clean.length > 24) throw new Error("Enter a valid BREVIMO invite code or link.");
    if (channel) await leaveRoom();
    roomCode = clean;
    roomInput.value = clean;
    const auth = await waitForAuth();
    if (!auth.client) throw new Error("BREVIMO connection is not ready. Refresh and try again.");
    channel = auth.client.channel("sidecraft-voice-" + clean, {
      config: { broadcast: { self: false }, presence: { key: instanceId } }
    });
    channel
      .on("presence", { event: "sync" }, updatePeerPresence)
      .on("presence", { event: "join" }, updatePeerPresence)
      .on("presence", { event: "leave" }, updatePeerPresence)
      .on("broadcast", { event: "signal" }, async ({ payload }) => {
        if (!payload || payload.from === instanceId || (payload.to && payload.to !== instanceId)) return;
        if (payload.type === "ring") {
          remotePeerId = payload.from;
          userAccept.hidden = false;
          peerTitle.textContent = payload.name || "Incoming call";
          peerSubtitle.textContent = "Someone is calling. Accept to open your microphone.";
          setUserStatus("Incoming call", "ringing");
        }
        if (payload.type === "offer") {
          remotePeerId = payload.from;
          pendingOffer = payload.description;
          userAccept.hidden = false;
          peerTitle.textContent = payload.name || "Incoming call";
          peerSubtitle.textContent = "Incoming audio call. Accept to connect.";
          setUserStatus("Incoming call", "ringing");
        }
        if (payload.type === "answer" && peer) {
          await peer.setRemoteDescription(payload.description);
          for (const candidate of queuedIce) await peer.addIceCandidate(candidate).catch(() => {});
          queuedIce = [];
          setUserStatus("In call", "connected");
        }
        if (payload.type === "ice" && payload.candidate) {
          if (peer?.remoteDescription) await peer.addIceCandidate(payload.candidate).catch(() => {});
          else queuedIce.push(payload.candidate);
        }
        if (payload.type === "hangup") {
          closePeer(false);
          setUserStatus("Call ended", "idle");
          peerSubtitle.textContent = "The other person ended the call.";
        }
      });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Could not connect to the call room. Check your connection and try again.")), 12000);
      channel.subscribe(async status => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          try {
            await channel.track({
              id: instanceId,
              name: String(currentUser?.user_metadata?.display_name || "BREVIMO user").slice(0, 32),
              joinedAt: new Date().toISOString()
            });
            resolve();
          } catch (error) { reject(error); }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          clearTimeout(timeout);
          reject(new Error("The call room could not connect. Check Supabase Realtime status."));
        }
      });
    });
    roomShare.hidden = false;
    roomLink.value = location.origin + "/voice.html?room=" + encodeURIComponent(clean);
    setUserStatus("Room connected", "connected");
    updatePeerPresence();
  }

  async function leaveRoom() {
    closePeer(true);
    if (channel) {
      try { await channel.untrack(); } catch (_) {}
      try { await channel.unsubscribe(); } catch (_) {}
      const auth = getAuth();
      try { await auth.client?.removeChannel(channel); } catch (_) {}
    }
    channel = null;
    roomCode = "";
    connectedPeers = [];
    roomShare.hidden = true;
    userCall.disabled = true;
    userAccept.hidden = true;
    setUserStatus("Not connected", "idle");
  }

  async function makePeer() {
    if (peer) return peer;
    localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    localAudio.srcObject = localStream;
    peer = new RTCPeerConnection({
      iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }]
    });
    localStream.getTracks().forEach(track => peer.addTrack(track, localStream));
    peer.ontrack = event => {
      remoteAudio.srcObject = event.streams[0];
      remoteAudio.play().catch(() => {});
    };
    peer.onicecandidate = event => {
      if (event.candidate) sendSignal("ice", { candidate: event.candidate.toJSON() }).catch(() => {});
    };
    peer.onconnectionstatechange = () => {
      if (!peer) return;
      if (peer.connectionState === "connected") {
        setUserStatus("In call", "connected");
        userCall.disabled = true;
        userEnd.disabled = false;
        userAccept.hidden = true;
        callQuality.textContent = "Peer-to-peer audio connected.";
        startCallTimer();
      } else if (["failed","disconnected","closed"].includes(peer.connectionState)) {
        setUserStatus(peer.connectionState === "failed" ? "Connection failed" : "Call ended", peer.connectionState === "failed" ? "error" : "idle");
        if (peer.connectionState !== "disconnected") stopCallTimer();
      }
    };
    userEnd.disabled = false;
    return peer;
  }

  async function startOutgoingCall() {
    if (!channel || !remotePeerId) return;
    try {
      await makePeer();
      await sendSignal("ring", { name: currentUser?.user_metadata?.display_name || "BREVIMO user" });
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendSignal("offer", { description: peer.localDescription.toJSON(), name: currentUser?.user_metadata?.display_name || "BREVIMO user" });
      setUserStatus("Calling…", "ringing");
      peerSubtitle.textContent = "Calling the other person. Waiting for them to accept.";
    } catch (error) {
      setUserStatus("Microphone or call error", "error");
      peerSubtitle.textContent = error.message || "Could not start the audio call.";
    }
  }

  async function acceptIncomingCall() {
    if (!channel || !pendingOffer) {
      userAccept.hidden = true;
      return;
    }
    try {
      await makePeer();
      await peer.setRemoteDescription(pendingOffer);
      for (const candidate of queuedIce) await peer.addIceCandidate(candidate).catch(() => {});
      queuedIce = [];
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal("answer", { description: peer.localDescription.toJSON() });
      pendingOffer = null;
      userAccept.hidden = true;
      setUserStatus("Connecting…", "ringing");
      peerSubtitle.textContent = "Connecting your audio…";
    } catch (error) {
      setUserStatus("Could not accept", "error");
      peerSubtitle.textContent = error.message || "Could not accept the call.";
    }
  }

  async function closePeer(sendHangup) {
    if (sendHangup && channel) await sendSignal("hangup").catch(() => {});
    stopCallTimer();
    if (peer) {
      peer.ontrack = null;
      peer.onicecandidate = null;
      peer.onconnectionstatechange = null;
      peer.close();
      peer = null;
    }
    if (localStream) localStream.getTracks().forEach(track => track.stop());
    localStream = null;
    localAudio.srcObject = null;
    remoteAudio.srcObject = null;
    queuedIce = [];
    pendingOffer = null;
    userEnd.disabled = true;
    userCall.disabled = !connectedPeers.length;
    userAccept.hidden = true;
  }

  function startCallTimer() {
    stopCallTimer();
    callStartedAt = Date.now();
    callTimer = setInterval(() => {
      const seconds = Math.floor((Date.now() - callStartedAt) / 1000);
      callDuration.textContent = String(Math.floor(seconds / 60)).padStart(2,"0") + ":" + String(seconds % 60).padStart(2,"0");
    }, 1000);
  }

  function stopCallTimer() {
    if (callTimer) clearInterval(callTimer);
    callTimer = null;
    callDuration.textContent = "00:00";
  }

  document.querySelectorAll(".voice-tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".voice-tab").forEach(tab => {
        const active = tab === button;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll(".voice-panel").forEach(panel => {
        const active = panel.id === "panel-" + button.dataset.panel;
        panel.hidden = !active;
        panel.classList.toggle("is-active", active);
      });
    });
  });

  aiStart.addEventListener("click", startAISession);
  aiTalk.addEventListener("click", toggleRecording);
  aiEnd.addEventListener("click", endAISession);
  roomCreate.addEventListener("click", async () => {
    try {
      await connectRoom(randomRoomCode());
      roomLink.value = location.origin + "/voice.html?room=" + encodeURIComponent(roomCode);
      peerSubtitle.textContent = "Invite created. Share the link with one person.";
    } catch (error) {
      setUserStatus("Could not create room", "error");
      peerSubtitle.textContent = error.message;
    }
  });
  roomJoin.addEventListener("click", async () => {
    try {
      const code = parseRoomInput(roomInput.value);
      if (!code) throw new Error("Paste the invite link or room code first.");
      await connectRoom(code);
    } catch (error) {
      setUserStatus("Could not join", "error");
      peerSubtitle.textContent = error.message;
    }
  });
  roomCopy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(roomLink.value);
      roomCopy.textContent = "Copied";
      setTimeout(() => roomCopy.textContent = "Copy", 1600);
    } catch {
      roomLink.select();
      document.execCommand("copy");
      roomCopy.textContent = "Copied";
    }
  });
  userCall.addEventListener("click", startOutgoingCall);
  userAccept.addEventListener("click", acceptIncomingCall);
  userEnd.addEventListener("click", async () => {
    await closePeer(true);
    setUserStatus("Call ended", "idle");
    peerSubtitle.textContent = "You ended the call.";
  });
  window.addEventListener("beforeunload", () => {
    if (localStream) localStream.getTracks().forEach(track => track.stop());
    if (recordingStream) recordingStream.getTracks().forEach(track => track.stop());
    if (channel) channel.unsubscribe();
  });

  async function initialize() {
    const auth = await waitForAuth();
    await refreshAuthState();
    window.addEventListener("sidecraft:auth-state", refreshAuthState);
    const roomFromInvite = new URL(location.href).searchParams.get("room");
    if (roomFromInvite) {
      roomInput.value = roomFromInvite;
      document.querySelector('[data-panel="user"]').click();
      peerSubtitle.textContent = "Invite link detected. Press Join to connect to the room.";
    }
  }

  initialize().catch(error => {
    setAIState("error", error.message || "Voice page initialization failed.");
    aiStart.disabled = true;
  });
})();
