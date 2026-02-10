// Netlify Function: /.netlify/functions/rad
// Proxies RAD v2 classification to OpenAI or Gemini with basic validation + rate limiting.

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;

const limiter = globalThis.__radLimiter || (globalThis.__radLimiter = new Map());

function rateLimitOk(clientId) {
  const now = Date.now();
  const entry = limiter.get(clientId) || { count: 0, start: now };

  if (now - entry.start > RATE_LIMIT_WINDOW_MS) {
    limiter.set(clientId, { count: 1, start: now });
    return true;
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }

  entry.count += 1;
  limiter.set(clientId, entry);
  return true;
}

function normalizeAction(action = "") {
  const raw = String(action || "").toLowerCase();
  if (raw === "wait_and_watch") return "wait";
  if (raw === "do_not_reply") return "skip";
  if (["reply_normal", "reply_short", "wait", "skip", "react_only"].includes(raw)) return raw;
  return "reply_normal";
}

function validatePayload(payload = {}) {
  if (!payload || typeof payload !== "object") return "Invalid JSON payload.";
  if (!payload.groupProfile || !payload.postIntake) return "Missing groupProfile or postIntake.";
  if (!payload.provider || typeof payload.provider !== "string") return "Missing provider.";
  return "";
}

function validateResult(result = {}) {
  if (!result || typeof result !== "object") return "AI result was not an object.";
  if (!result.intent || !result.emotionalState || !result.action) return "AI result missing required fields.";
  return "";
}

function buildPrompt({ groupProfile, postIntake }) {
  return {
    system: [
      "You are Read The Room RAD v2. You decide response appropriateness first.",
      "Do not optimize for engagement. Silence is valid.",
      "Return strict JSON only.",
    ].join(" "),
    user: JSON.stringify({
      groupProfile,
      postIntake,
      required: {
        intent: ["announcement", "check_in", "question", "vulnerable_share", "promo", "admin_prompt"],
        emotionalState: ["neutral", "high_emotion", "vulnerable", "promotional"],
        action: ["reply_normal", "reply_short", "wait_and_watch", "do_not_reply", "react_only", "wait", "skip"],
      },
      output: [
        "intent",
        "emotionalState",
        "action",
        "posture",
        "microGuidance",
        "visibilityNote",
        "headline",
        "explanation",
      ],
    }),
  };
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function callOpenAI({ system, user }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  if (!apiKey) throw new Error("Missing OPENAI_API_KEY.");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      input: [
        { role: "system", content: [{ type: "input_text", text: system }] },
        { role: "user", content: [{ type: "input_text", text: user }] },
      ],
      text: { format: { type: "json_object" } },
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI error: ${response.status}`);
  }

  const data = await response.json();
  const text = data?.output_text || data?.output?.[0]?.content?.[0]?.text || "";
  return safeJsonParse(text);
}

async function callGemini({ system, user }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY.");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${system}\n\n${user}` }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini error: ${response.status}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return safeJsonParse(text);
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ ok: false, reason: "Method not allowed." }) };
  }

  const clientId = (event.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (!rateLimitOk(clientId)) {
    return { statusCode: 429, body: JSON.stringify({ ok: false, reason: "Rate limit exceeded. Please try again shortly." }) };
  }

  let payload = null;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: JSON.stringify({ ok: false, reason: "Invalid JSON body." }) };
  }

  const error = validatePayload(payload);
  if (error) return { statusCode: 400, body: JSON.stringify({ ok: false, reason: error }) };

  const { groupProfile, postIntake, provider } = payload;
  const prompt = buildPrompt({ groupProfile, postIntake });

  try {
    let result = null;
    if (provider === "openai") result = await callOpenAI(prompt);
    else if (provider === "gemini") result = await callGemini(prompt);
    else {
      return { statusCode: 400, body: JSON.stringify({ ok: false, reason: `Unsupported provider '${provider}'.` }) };
    }

    const validation = validateResult(result);
    if (validation) return { statusCode: 422, body: JSON.stringify({ ok: false, reason: validation }) };

    result.action = normalizeAction(result.action);

    return { statusCode: 200, body: JSON.stringify({ ok: true, result }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, reason: err.message || "AI provider error." }) };
  }
};
