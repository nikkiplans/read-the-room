// RAD v2 — Response Appropriateness Detection (AI-first, deterministic fallback)
// Async path uses a provider; sync path always returns deterministic output.

import { classifyWithAI } from "./radProvider";

function norm(value = "") {
  return String(value || "").toLowerCase();
}

function includesAny(text = "", phrases = []) {
  const t = norm(text);
  return phrases.some((p) => t.includes(norm(p)));
}

function detectIntentFallback(postText = "") {
  const t = norm(postText);
  if (!t.trim()) return "question";

  if (
    includesAny(t, [
      "admin", "moderator", "mods only", "announcement", "rules", "please read", "reminder",
      "template", "format", "use this format", "copy and paste", "daily thread", "weekly thread",
      "structured", "prompt", "in this thread",
    ])
  ) {
    return "admin_prompt";
  }

  if (includesAny(t, ["announcement", "reminder", "update", "rules", "please read"])) {
    return "announcement";
  }

  if (
    includesAny(t, [
      "launch", "enroll", "sign up", "buy", "sale", "offer", "spots", "webinar", "masterclass",
      "book", "limited", "application",
    ])
  ) {
    return "promo";
  }

  if (
    includesAny(t, [
      "struggling", "overwhelmed", "hard", "anxious", "panic", "crying", "burned out", "exhausted",
      "need support", "need help", "vulnerable", "grief", "loss",
    ])
  ) {
    return "vulnerable_share";
  }

  if (includesAny(t, ["check in", "check-in", "working on", "today", "wins", "introduce yourself", "drop a"])) {
    return "check_in";
  }

  if (t.includes("?") || includesAny(t, ["any tips", "how do", "what do you use", "recommend"])) {
    return "question";
  }

  return "question";
}

function detectEmotionalState(postText = "", intent = "") {
  const t = norm(postText);
  if (intent === "promo") return "promotional";
  if (intent === "vulnerable_share") return "vulnerable";
  if (includesAny(t, ["panic", "crying", "devastated", "shaking", "furious", "rage", "sobbing"])) {
    return "high_emotion";
  }
  return "neutral";
}

function getRoomSignals(groupProfile = {}) {
  const commentCulture = groupProfile.commentCulture || "";
  const promoTolerance = groupProfile.promoTolerance || "";
  const modsHigh = (groupProfile.modsPresence || "").includes("High");
  const linkTolerance = groupProfile.linkTolerance || "";

  return {
    keepShort: commentCulture.includes("Short"),
    promoSensitive: promoTolerance.includes("Low"),
    modsHigh,
    linksDiscouraged: linkTolerance.includes("Rare") || linkTolerance.includes("Not allowed"),
  };
}

function decideAction(intent, emotionalState, roomSignals = {}) {
  if (intent === "announcement") return "skip";
  if (intent === "admin_prompt") return "skip";
  if (intent === "promo" && roomSignals.promoSensitive) return "react_only";

  if (emotionalState === "high_emotion") return "wait";

  if (intent === "check_in") return "reply_short";
  if (intent === "vulnerable_share") return "reply_short";
  if (intent === "question") return roomSignals.keepShort ? "reply_short" : "reply_normal";

  if (roomSignals.modsHigh && roomSignals.keepShort) return "wait";

  return "reply_normal";
}

function buildSilenceGuidance(intent, action) {
  if (!["wait", "skip", "react_only"].includes(action)) return "";

  if (action === "react_only") {
    return "Not this post. A light reaction keeps you aligned without pulling focus.";
  }

  if (action === "wait") {
    return "Not right now. Let the thread settle, then decide if a reply adds value.";
  }

  if (intent === "announcement" || intent === "admin_prompt") {
    return "Not in this format. This is informational, so replies usually aren’t expected.";
  }

  return "Not this post. Silence keeps your signal clean here.";
}

function buildPosture(intent, action) {
  if (action === "reply_short") {
    if (intent === "vulnerable_share") return "Affirm first, keep it short, avoid advice.";
    if (intent === "check_in") return "Share a short update. Keep it contained.";
    return "Answer directly, short and specific.";
  }

  if (action === "reply_normal") {
    return "Answer the question being asked. Stay aligned to the thread.";
  }

  if (action === "react_only") return "React only. Save words for invited moments.";
  if (action === "wait") return "Wait and watch. Timing matters more than visibility here.";
  if (action === "skip") return "Skip replying. Respect the thread and move on.";

  return "Stay aligned to the room.";
}

function buildVisibilityNote(action, roomSignals = {}) {
  if (action === "reply_short") return "Short replies keep you present without drawing extra attention.";
  if (action === "reply_normal") return "A direct, room-aligned reply builds steady recognition.";
  if (action === "react_only") return "Reactions keep you visible without taking space.";
  if (action === "wait") return "Waiting preserves signal and avoids thread fatigue.";
  if (action === "skip") return "Skipping protects your standing and keeps trust intact.";

  if (roomSignals.promoSensitive) return "Light visibility is safest in promo-sensitive rooms.";
  return "Visibility should follow the room’s current tone.";
}

function buildGuidanceHeadline(action) {
  if (action === "reply_short") return "Reply, keep it short";
  if (action === "reply_normal") return "Reply normally";
  if (action === "react_only") return "React only";
  if (action === "wait") return "Wait";
  if (action === "skip") return "Skip replying";
  return "Proceed with care";
}

function buildGuidanceExplanation(intent, action) {
  if (action === "skip") {
    if (intent === "announcement" || intent === "admin_prompt") {
      return "This post is informational. Replies aren’t expected here.";
    }
    return "This isn’t the right thread to reply in.";
  }

  if (action === "react_only") return "Engagement is safer than commenting in this context.";
  if (action === "wait") return "Timing matters more than speed right now.";
  if (action === "reply_short") return "Short, contained replies fit the room best.";
  if (action === "reply_normal") return "A direct response is appropriate here.";

  return "Stay aligned to the thread.";
}

function normalizeAction(action = "") {
  const raw = String(action || "").toLowerCase();
  if (raw === "wait_and_watch") return "wait";
  if (raw === "do_not_reply") return "skip";
  if (["reply_normal", "reply_short", "wait", "skip", "react_only"].includes(raw)) return raw;
  return "reply_normal";
}

function buildRadResult(intent, emotionalState, action, roomSignals) {
  const normalizedAction = normalizeAction(action);
  return {
    intent,
    emotionalState,
    action: normalizedAction,
    posture: buildPosture(intent, normalizedAction),
    microGuidance: buildSilenceGuidance(intent, normalizedAction),
    visibilityNote: buildVisibilityNote(normalizedAction, roomSignals),
    headline: buildGuidanceHeadline(normalizedAction),
    explanation: buildGuidanceExplanation(intent, normalizedAction),
  };
}

export function analyzeRADv2(groupProfile = {}, postIntake = {}) {
  const postText = postIntake.postText || "";
  const intent = detectIntentFallback(postText);
  const emotionalState = detectEmotionalState(postText, intent);
  const roomSignals = getRoomSignals(groupProfile);
  const action = decideAction(intent, emotionalState, roomSignals);
  return buildRadResult(intent, emotionalState, action, roomSignals);
}

export async function analyzeRADv2Async(groupProfile = {}, postIntake = {}) {
  const fallback = analyzeRADv2(groupProfile, postIntake);

  try {
    const ai = await classifyWithAI({ groupProfile, postIntake });
    if (!ai.ok || !ai.result) {
      if (ai.reason) console.warn(`[RAD v2] ${ai.reason}`);
      return { ...fallback, meta: { provider: "none", reason: ai.reason || "AI unavailable" } };
    }

    const intent = ai.result.intent || fallback.intent;
    const emotionalState = ai.result.emotionalState || fallback.emotionalState;
    const action = ai.result.action || fallback.action;
    const roomSignals = getRoomSignals(groupProfile);

    return {
      ...buildRadResult(intent, emotionalState, action, roomSignals),
      posture: ai.result.posture || buildPosture(intent, normalizeAction(action)),
      microGuidance: ai.result.microGuidance || buildSilenceGuidance(intent, normalizeAction(action)),
      visibilityNote: ai.result.visibilityNote || buildVisibilityNote(normalizeAction(action), roomSignals),
      headline: ai.result.headline || buildGuidanceHeadline(normalizeAction(action)),
      explanation: ai.result.explanation || buildGuidanceExplanation(intent, normalizeAction(action)),
      meta: { provider: "ai" },
    };
  } catch (err) {
    console.warn("[RAD v2] AI classification failed.", err);
    return fallback;
  }
}
