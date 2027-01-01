import { rateLimit } from "../_shared/ai.js";
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
const MODEL_CANDIDATES = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
const recentRequests = new Map();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function canonicalYouTubeUrl(raw) {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let id = "";
  if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
  else if (["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(host)) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
    else if (["shorts", "live", "embed", "v"].includes(parts[0])) id = parts[1] || "";
  } else return null;
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  return "https://www.youtube.com/watch?v=" + id;
}

function parseModelJson(raw) {
  const text = String(raw || "").trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
  try { return JSON.parse(text); } catch {}
  const first = text.indexOf("{"), last = text.lastIndexOf("}");
  if (first >= 0 && last > first) {
    try { return JSON.parse(text.slice(first, last + 1)); } catch {}
  }
  throw new Error("The video model returned an unreadable result.");
}

function validateAnalysis(data) {
  const clips = Array.isArray(data.clips) ? data.clips.slice(0, 8) : [];
  const valid = clips.map((clip, index) => {
    const start = Number(clip.startSeconds), end = Number(clip.endSeconds);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end - start > 90) return null;
    return {
      rank: Number.isFinite(Number(clip.rank)) ? Math.max(1, Math.min(8, Number(clip.rank))) : index + 1,
      startSeconds: Math.round(start), endSeconds: Math.round(end), durationSeconds: Math.round(end - start),
      startTime: String(clip.startTime || ""), endTime: String(clip.endTime || ""),
      score: Number.isFinite(Number(clip.score)) ? Math.max(1, Math.min(100, Number(clip.score))) : null,
      moment: String(clip.moment || "").slice(0, 420), hook: String(clip.hook || "").slice(0, 180),
      overlay: String(clip.overlay || "").slice(0, 150), reason: String(clip.reason || "").slice(0, 650),
      caption: String(clip.caption || "").slice(0, 500),
      hashtags: Array.isArray(clip.hashtags) ? clip.hashtags.slice(0, 12).map(x => String(x).slice(0, 50)) : [],
      subtitles: Array.isArray(clip.subtitles) ? clip.subtitles.slice(0, 40).map(item => ({ startSeconds: Number(item.startSeconds), endSeconds: Number(item.endSeconds), text: String(item.text || "").slice(0, 110) })).filter(item => Number.isFinite(item.startSeconds) && Number.isFinite(item.endSeconds) && item.startSeconds >= 0 && item.endSeconds > item.startSeconds && item.endSeconds <= end - start + 5 && item.text.trim()) : [],
      editNotes: Array.isArray(clip.editNotes) ? clip.editNotes.slice(0, 6).map(x => String(x).slice(0, 180)) : []
    };
  }).filter(Boolean).sort((a, b) => a.rank - b.rank);

  return {
    videoTitle: String(data.videoTitle || "YouTube video").slice(0, 220),
    detectedLanguage: String(data.detectedLanguage || "Not certain").slice(0, 80),
    estimatedDuration: String(data.estimatedDuration || "Not provided").slice(0, 80),
    summary: String(data.summary || "").slice(0, 1800),
    audienceInsights: Array.isArray(data.audienceInsights) ? data.audienceInsights.slice(0, 7).map(x => String(x).slice(0, 240)) : [],
    contentArc: String(data.contentArc || "").slice(0, 800),
    clips: valid,
    reviewNotes: Array.isArray(data.reviewNotes) ? data.reviewNotes.slice(0, 6).map(x => String(x).slice(0, 240)) : [],
    coverageNote: String(data.coverageNote || "AI analysis is an estimate. Verify the suggested moments against the original video.").slice(0, 500)
  };
}

export async function onRequestGet({ env }) {
  return json({
    ok: true, service: "BREVIMO AI Clip Studio", configured: Boolean(env.GEMINI_API_KEY),
    provider: "Google Gemini video understanding", model: MODEL_CANDIDATES[0],
    accepts: ["Hindi", "Marathi", "English"], note: "YouTube URL analysis only. Video download is not performed."
  });
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
  if (!env.GEMINI_API_KEY) return json({
    error: "Gemini API key is not connected to this Cloudflare Pages deployment. Add GEMINI_API_KEY as a server-side secret, then redeploy."
  }, 503);

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now(), previous = recentRequests.get(ip) || 0;
  if (now - previous < 12000) return json({ error: "Please wait a few seconds before starting another analysis." }, 429);
  recentRequests.set(ip, now);
  if (recentRequests.size > 500) for (const [key, time] of recentRequests) if (now - time > 120000) recentRequests.delete(key);

  let body;
  try { body = await request.json(); } catch { return json({ error: "The request body is not valid JSON." }, 400); }
  const videoUrl = canonicalYouTubeUrl(body.url);
  if (!videoUrl) return json({ error: "Paste a valid public YouTube watch, youtu.be, Shorts or live URL." }, 400);
  if (!await rateLimit(request, env, "clip-studio")) {
    return json({ error: "You've reached the daily AI Clip Studio limit (5 video analyses). Please try again tomorrow." }, 429);
  }

  const language = ["auto", "Hindi", "Marathi", "English"].includes(body.language) ? body.language : "auto";
  const maxClips = Math.max(2, Math.min(8, Number(body.maxClips) || 5));
  const maxDuration = [15, 30, 45, 60].includes(Number(body.maxDuration)) ? Number(body.maxDuration) : 45;
  const prompt = [
    "You are BREVIMO's senior short-form video editor, retention analyst and Gen Z culture-aware clip strategist.",
    "Analyze the WHOLE supplied YouTube video from beginning to end, not only its opening. Do not invent footage, spoken words, identities, context or timestamps. If the video cannot be accessed fully, say so in coverageNote and do not pretend it was fully checked.",
    "Language preference: " + language + ". Spoken language may be Hindi, Marathi, English or mixed Hinglish. Detect actual spoken language and preserve natural phrasing. Do not force translation unless needed for the hook.",
    "Find up to " + maxClips + " distinct, self-contained vertical short-video candidates, ideally 15 to " + maxDuration + " seconds (never over 90 seconds). Rank by short-form potential, not generic popularity.",
    "Use a practical Gen Z audience lens: a clear cold open in the first 1–2 seconds, surprise, humour, tension, a strong opinion with context, useful insight, emotional payoff, relatable moment, visual reaction, story payoff, quotability, replay/share value and whether a new viewer can understand it without watching the full video.",
    "Do not reward harassment, humiliating private people, dangerous stunts, misinformation, hate, outrage bait or misleading edits. Keep enough context that meaning is not distorted.",
    "For each candidate, choose precise startSeconds and endSeconds measured from the beginning of the original video. Provide timestamps as HH:MM:SS or MM:SS. If exact timing is uncertain, say so in reason and lower the score. Prefer no repeated/overlapping clips.",
    "Return ONLY valid JSON with keys: videoTitle, detectedLanguage, estimatedDuration, summary, audienceInsights (array), contentArc, clips (array), reviewNotes (array), coverageNote.",
    "Each clips item must contain rank, startSeconds, endSeconds, startTime, endTime, score (heuristic 1–100, not predicted views), moment (what actually happens), hook (faithful opening line), overlay (short on-screen title), reason (why it may retain/share and any context risk), caption, hashtags (array), subtitles (array of up to 40 faithful subtitle segments with startSeconds/endSeconds measured from the beginning of this selected clip and exact text in the spoken language), editNotes (array). Do not invent or overfill subtitle words; omit unclear speech.",
    "Never claim a clip will go viral. Be specific and honest about whole-video coverage, timing uncertainty and any model limitations."
  ].join("\n");

  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 56000);
  try {
    let data, usedModel = "", lastStatus = 0;
    for (const model of MODEL_CANDIDATES) {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ fileData: { fileUri: videoUrl } }, { text: prompt }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: 6000, responseMimeType: "application/json" }
        }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) { data = payload; usedModel = model; break; }
      lastStatus = response.status;
      const message = String(payload.error?.message || "").slice(0, 500);
      if (response.status === 429) return json({ error: "Gemini free-tier quota is busy or exhausted. Please retry after the quota resets.", detail: message }, 429);
      if (response.status === 400 || response.status === 404) continue;
      if (response.status === 403) return json({ error: "Gemini refused this YouTube video. Check that it is public and accessible to Gemini.", detail: message }, 403);
      return json({ error: "Gemini video analysis could not start.", detail: message }, 502);
    }
    if (!data) return json({
      error: lastStatus === 404 ? "The configured Gemini model does not support this video request in this project." : "Gemini could not process this YouTube URL. It may be private, age-restricted, region-blocked or unsupported."
    }, 422);

    const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("\n") || "";
    if (!text.trim()) return json({ error: "Gemini returned no analysis. The video may be too long or unavailable." }, 502);
    const analysis = validateAnalysis(parseModelJson(text));
    if (!analysis.clips.length) return json({ error: "The video was reviewed, but no reliable clip timestamps could be extracted. Try another video.", analysis }, 422);
    return json({ ok: true, url: videoUrl, provider: "Google Gemini", model: usedModel, analysis });
  } catch (error) {
    if (error?.name === "AbortError") return json({ error: "The video analysis timed out. Try a shorter public video or try again later." }, 504);
    return json({ error: "The video could not be analyzed. Please retry.", detail: String(error?.message || "").slice(0, 260) }, 502);
  } finally {
    clearTimeout(timer);
  }
}
