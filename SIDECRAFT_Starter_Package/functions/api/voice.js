import { rateLimit } from "../_shared/ai.js";
const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

const SUPABASE_URL = "https://vwjykcjzfnbpksgcvojr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_AsxkagJXt3RV_Kv7f3kXhw_u361TaZp";
const ELEVEN_API = "https://api.elevenlabs.io/v1";
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_SECONDS = 120;
const ALLOWED_LANGUAGES = new Set(["auto", "mr", "hi", "en"]);
const LANGUAGE_CODES = { mr: "mar", hi: "hin", en: "eng" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

async function verifyUser(request) {
  const authorization = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(authorization)) return false;
  try {
    const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: authorization
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return false;
    const user = await response.json();
    return Boolean(user && user.id && !user.is_anonymous);
  } catch {
    return false;
  }
}

function apiError(status) {
  const messages = {
    401: "Sign in to use BREVIMO Voice.",
    402: "ElevenLabs usage is unavailable for this account right now.",
    403: "The ElevenLabs API key does not have permission for this voice feature.",
    413: "The audio recording is too large. Keep each voice turn under 25 MB.",
    422: "ElevenLabs could not process this audio or text. Try speaking again.",
    429: "The ElevenLabs free allowance or request rate limit has been reached. Try again later.",
    503: "ElevenLabs is not configured on the BREVIMO Pages production environment."
  };
  return messages[status] || "The voice service could not complete this request. Please try again.";
}

async function elevenFetch(url, options, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get("action") === "voices") {
    if (!env.ELEVENLABS_API_KEY) return json({ error: apiError(503) }, 503);
    if (!(await verifyUser(request))) return json({ error: apiError(401) }, 401);
  if (!await rateLimit(request, env, "voice")) {
    return json({ error: "You've reached the daily BREVIMO Voice limit (30 actions). Please try again tomorrow." }, 429);
  }
    try {
      const response = await elevenFetch("https://api.elevenlabs.io/v2/voices?page_size=30", {
        headers: { "xi-api-key": env.ELEVENLABS_API_KEY, Accept: "application/json" }
      }, 15000);
      if (!response.ok) return json({ error: apiError(response.status) }, response.status);
      const data = await response.json();
      const voices = (Array.isArray(data.voices) ? data.voices : [])
        .slice(0, 30)
        .map(voice => ({
          voice_id: String(voice.voice_id || ""),
          name: String(voice.name || "Voice"),
          category: String(voice.category || ""),
          labels: voice.labels && typeof voice.labels === "object" ? voice.labels : {}
        }))
        .filter(voice => /^[A-Za-z0-9_-]{8,64}$/.test(voice.voice_id));
      return json({ ok: true, voices });
    } catch {
      return json({ error: "Could not load your ElevenLabs voices right now." }, 502);
    }
  }

  return json({
    ok: true,
    provider: "ElevenLabs",
    configured: Boolean(env.ELEVENLABS_API_KEY),
    transcriptionModel: "scribe_v2",
    maxRecordingSeconds: MAX_AUDIO_SECONDS,
    speechModel: "eleven_v4",
    speechTransport: "http-streaming",
    languages: ["mr", "hi", "en"],
    maxAudioBytes: MAX_AUDIO_BYTES,
    requiresSignIn: true
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.ELEVENLABS_API_KEY) return json({ error: apiError(503) }, 503);
  if (!(await verifyUser(request))) return json({ error: apiError(401) }, 401);

  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";
  if (action === "transcribe") {
    let input;
    try { input = await request.formData(); }
    catch { return json({ error: "Send a valid audio recording." }, 400); }

    const file = input.get("file");
    const language = String(input.get("language") || "auto");
    if (!(file instanceof File)) return json({ error: "No audio recording was provided." }, 400);
    if (file.size < 500) return json({ error: "The recording is too short or contains no clear audio. Hold Speak and talk for a little longer." }, 400);
    if (file.size > MAX_AUDIO_BYTES) return json({ error: "The recording is too large. Keep each voice turn under 25 MB." }, 413);
    if (!ALLOWED_LANGUAGES.has(language)) return json({ error: "Choose Marathi, Hindi, English or automatic language detection." }, 400);

    const payload = new FormData();
    payload.append("file", file, file.name || "brevimo-voice-recording.webm");
    payload.append("model_id", "scribe_v2");
    payload.append("tag_audio_events", "false");
    if (language !== "auto") payload.append("language_code", LANGUAGE_CODES[language]);

    try {
      const response = await elevenFetch(ELEVEN_API + "/speech-to-text", {
        method: "POST",
        headers: { "xi-api-key": env.ELEVENLABS_API_KEY, Accept: "application/json" },
        body: payload
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return json({ error: apiError(response.status) }, response.status);
      const transcript = String(data.text || "").trim().slice(0, 6000);
      if (!transcript) return json({ error: "No speech was detected. Please try again." }, 422);
      return json({
        ok: true,
        text: transcript,
        languageCode: String(data.language_code || ""),
        languageProbability: Number(data.language_probability || 0)
      });
    } catch (error) {
      return json({ error: error?.name === "AbortError" ? "Transcription timed out. Please try a shorter recording." : "Speech recognition is temporarily unavailable." }, 504);
    }
  }

  if (action === "speak") {
    let body;
    try { body = await request.json(); }
    catch { return json({ error: "Send a valid speech request." }, 400); }

    const text = String(body.text || "").trim();
    const voiceId = String(body.voiceId || "");
    if (!text) return json({ error: "There is no text to speak." }, 400);
    if (text.length > 5000) return json({ error: "Keep each spoken answer under 5,000 characters." }, 413);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(voiceId)) return json({ error: "Choose an available ElevenLabs voice first." }, 400);

    try {
      const language = String(body.language || "auto");
      if (!ALLOWED_LANGUAGES.has(language)) return json({ error: "Choose Marathi, Hindi, English or automatic language detection." }, 400);

      // Stream the first audio chunks while synthesis continues. Keep v4 for
      // Marathi and the wider Indian language set instead of switching to an
      // English/Hindi-only fast model.
      const response = await elevenFetch(ELEVEN_API + "/text-to-speech/" + encodeURIComponent(voiceId) + "/stream?output_format=mp3_44100_128", {
        method: "POST",
        headers: {
          "xi-api-key": env.ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg"
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_v4",
          language_code: language === "auto" ? undefined : language,
          voice_settings: {
            stability: 0.58,
            similarity_boost: 0.82,
            style: 0.28,
            use_speaker_boost: true
          }
        })
      }, 25000);
      if (!response.ok) return json({ error: apiError(response.status) }, response.status);
      return new Response(response.body, {
        status: 200,
        headers: {
          "Content-Type": response.headers.get("content-type") || "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Accel-Buffering": "no",
          "X-Voice-Transport": "http-streaming"
        }
      });
    } catch (error) {
      return json({ error: error?.name === "AbortError" ? "Speech generation timed out. Try a shorter answer." : "Voice generation is temporarily unavailable." }, 504);
    }
  }

  return json({ error: "Unknown voice action." }, 400);
}
