// Read the Room — mockAnalyze v6
// Adds: Response Appropriateness Detection (RAD) using postText
// Goals:
// 1) Outputs feel tied to group profile + post + user intent.
// 2) Tone-adjusted ALWAYS differs from group-safe.
// 3) Translation-only: no new ideas, no fabricated claims.
// 4) If RAD says react/wait/skip, do NOT generate replies by default.

import { analyzeRADv2, analyzeRADv2Async } from "./radV2";

function norm(s = "") {
  return String(s || "").toLowerCase();
}

function includesAny(hay, needles = []) {
  const h = norm(hay);
  return needles.some((n) => h.includes(norm(n)));
}

function tighten(s = "") {
  return String(s || "").replace(/\s{2,}/g, " ").trim();
}

function firstSentence(s = "") {
  const t = tighten(s);
  if (!t) return "";
  const parts = t.split(/(?<=[.!?])\s+/);
  return parts[0] || t;
}

function applyConstraints(text, constraints = []) {
  let out = String(text || "");

  if (constraints.includes("no_emojis")) out = out.replace(/[\u{1F300}-\u{1FAFF}]/gu, "");
  if (constraints.includes("no_links")) out = out.replace(/https?:\/\/\S+/gi, "");
  if (constraints.includes("no_cta")) {
    out = out.replace(
      /\b(dm me|message me|link in bio|sign up|join|book|buy|purchase|enroll|click|grab it|get it here)\b/gi,
      ""
    );
  }
  if (constraints.includes("no_credentials")) {
    out = out.replace(/\b(i am a|i’m a|as a)\b[^.!\n]{0,60}/gi, "");
  }

  return tighten(out);
}

// --- Tone Profile (from Group Profile) -----------------------------------

function buildToneProfile(profile = {}) {
  const lands = new Set(profile.toneLandsWell || []);
  const backfires = new Set(profile.toneBackfires || []);

  const roomText = [
    profile.rulesHard,
    profile.unspokenNorms,
    profile.modStyle,
    profile.landmines,
    profile.recurringThreads,
    profile.praiseSignals,
    profile.toneNuance,
    profile.profileName,
  ]
    .filter(Boolean)
    .join(" | ");

  const cues = {
    girlsGirl: includesAny(roomText, ["girls girl", "sister", "sis", "sisterhood", "support-first", "help a sis"]),
    noLurking: includesAny(roomText, ["lurking", "parking", "pull up"]),
    permissionPromo: includesAny(roomText, ["ask first", "permission", "approved", "admin approval", "threads only"]),
    noSpam: includesAny(roomText, ["no spam", "no spamming", "no random links", "no promotions"]),
  };

  const preferences = {
    shortAffirmations: lands.has("lands_affirm"),
    meTooEnergy: lands.has("lands_me_too"),
    containedVulnerability: lands.has("lands_contained"),
    personalNoAdvice: lands.has("lands_personal"),
    tacticalAllowed: lands.has("lands_tactical") || lands.has("lands_steps"),
    proofAllowed: lands.has("lands_proof_no_income"),

    avoidLong: backfires.has("risk_long") || profile.commentCulture?.includes("Short"),
    avoidTeaching: backfires.has("risk_teach_unasked"),
    avoidCorrections: backfires.has("risk_correct_public"),
    avoidGuru: backfires.has("risk_authority"),
  };

  const outputStyle = {
    keepShort: profile.commentCulture?.includes("Short") || preferences.avoidLong,
    emojiOK: profile.emojiTolerance?.includes("High"),
    promoSensitive: profile.promoTolerance?.includes("Low"),
  };

  return { cues, preferences, outputStyle, roomText };
}

// --- Room label (public-facing) ------------------------------------------

function buildRoomLabel(profile = {}, intake = {}) {
  const t = buildToneProfile(profile);

  const tags = [];

  if (t.cues.girlsGirl) tags.push("girls-girl sisterhood");
  else tags.push("neutral professional");

  if (t.outputStyle.keepShort) tags.push("short replies");
  else tags.push("longer replies ok");

  if (t.cues.permissionPromo || profile.promoFormat?.includes("Threads")) tags.push("permission-based promo");
  if (t.outputStyle.promoSensitive) tags.push("promo-sensitive");
  if (profile.modsPresence?.includes("High")) tags.push("active mods");

  if (t.cues.noLurking) tags.push("participation expected");

  if (intake.visibility === "blend_in") tags.push("blend-in mode");
  if (intake.visibility === "soft_positioning") tags.push("soft positioning");

  const label = `room vibe: ${tags.slice(0, 4).join(" + ")}`;

  const whyBits = [];
  if (t.preferences.meTooEnergy || t.preferences.shortAffirmations) whyBits.push("affirmation-heavy comments land well");
  if (t.preferences.avoidTeaching) whyBits.push("unasked teaching tends to backfire");
  if (t.outputStyle.promoSensitive) whyBits.push("promotion needs extra restraint");
  if (t.cues.permissionPromo) whyBits.push("links/promo are safest with approval or in threads");

  const why = whyBits.length ? `tuned for: ${whyBits.slice(0, 2).join(" + ")}` : "";

  return { roomLabel: label, roomWhy: why };
}

// --- Risk + engagement rank ----------------------------------------------

function riskLevel(profile = {}, intake = {}) {
  let score = 0;

  const goal = String(intake.goal || "").toLowerCase();
  const visibility = String(intake.visibility || "").toLowerCase();
  const constraints = intake.constraints || [];

  if (profile.promoTolerance?.includes("Low")) score += 2;
  if (profile.promoTolerance?.includes("Medium")) score += 1;

  if (profile.linkTolerance?.includes("Not allowed")) score += 2;
  if (profile.linkTolerance?.includes("Rare")) score += 1;

  if (profile.modsPresence?.includes("High")) score += 1;

  if (visibility === "soft positioning") score += 1;

  if (constraints.includes("no_links")) score -= 1;
  if (constraints.includes("no_cta")) score -= 1;

  if (goal === "soft_visibility" || goal === "soft visibility") {
    if (profile.promoTolerance?.includes("Low")) score += 1;
  }

  if (score <= 0) return "Open room. Engagement usually lands.";
  if (score === 1) return "Sensitive room. Light touch works best.";
  if (score === 2) return "Tight room. Keep it minimal.";
  return "Low-return room. Engagement won’t travel far.";
}

function engagementRank(profile = {}, intake = {}) {
  const t = buildToneProfile(profile);
  const c = new Set(intake.constraints || []);

  // Base ordering
  const list = ["React only", "One-line acknowledgment", "Short personal update", "Neutral value add", "Full reply"];

  // Tight rooms: push React + One-line up
  if (t.outputStyle.keepShort || t.outputStyle.promoSensitive || profile.modsPresence?.includes("High")) {
    return ["React only", "One-line acknowledgment", "Short personal update", "Neutral value add", "Full reply"];
  }

  // If links are allowed and user didn’t forbid links, “neutral value add” can move up
  if (!c.has("no_links") && !profile.linkTolerance?.includes("Not allowed") && !profile.linkTolerance?.includes("Rare")) {
    return ["One-line acknowledgment", "Neutral value add", "Short personal update", "Full reply", "React only"];
  }

  return list;
}

// --- Micro guidance -------------------------------------------------------

function microGuidance(profile = {}, intake = {}) {
  const t = buildToneProfile(profile);
  const lines = [];

  if (t.cues.girlsGirl) lines.push("This room favors sisterhood energy and contained sharing over performance.");
  if (t.outputStyle.keepShort) lines.push("Short replies tend to land better than long explanations here.");
  if (t.cues.permissionPromo || profile.promoFormat?.includes("Threads")) lines.push("Promo is safest in threads or with permission.");
  if ((intake.constraints || []).includes("no_links")) lines.push("Keeping it link-free protects your standing.");

  // Post-aware nudge
  const post = tighten(intake.postText || "");
  if (post) {
    if (includesAny(post, ["what are you working", "working on today", "check in"])) {
      lines.push("This post is a check-in, so quick updates usually outperform advice.");
    } else if (post.includes("?")) {
      lines.push("This post reads like a question. Direct answers land better than positioning.");
    } else if (includesAny(post, ["reminder", "rules", "please read", "announcement"])) {
      lines.push("This post is informational. Replies often aren’t expected.");
    }
  }

  return lines.slice(0, 2).join(" ");
}

// --- Intent mapping (goal + visibility) ----------------------------------

function applyGoalFrame(core, goal) {
  const c = tighten(core);
  if (!c) return "";

  if (goal === "support") return `same. ${c}`;
  if (goal === "share_experience") return `currently: ${c}`;
  if (goal === "clarify") return `quick clarity: ${c}`;
  if (goal === "add_value") return `${c}`;
  if (goal === "soft_visibility") return `${c}`;
  return c;
}

function applyVisibilityShape(text, visibility, constraints = []) {
  let out = tighten(text);

  if (visibility === "blend_in") out = firstSentence(out);

  if (visibility === "knowledgeable" && constraints.includes("no_teaching")) {
    out = firstSentence(out);
  }

  // soft_positioning: we do not invent a role; we only keep what's already present
  return out;
}

function coreFromDraft(intake = {}) {
  const raw = tighten(intake.yourIdea || "");
  const oneLine = tighten(raw.split("\n").join(" "));
  return { raw, oneLine };
}

function makeGroupSafe(profile = {}, intake = {}) {
  const { raw, oneLine } = coreFromDraft(intake);
  const t = buildToneProfile(profile);

  if (!oneLine) return "Paste what you were about to reply and I’ll translate it into the room.";

  let out = t.outputStyle.keepShort ? firstSentence(oneLine) : raw;

  // Group-safe is always blend-in by default
  out = applyVisibilityShape(out, "blend_in", intake.constraints);

  out = applyConstraints(out, intake.constraints);

  return out;
}

function makeToneAdjusted(profile = {}, intake = {}) {
  const { oneLine } = coreFromDraft(intake);
  const t = buildToneProfile(profile);

  if (!oneLine) return "Optional: add a messy draft and we’ll tighten it without changing your meaning.";

  let out = oneLine;

  // Keep it aligned with room pace
  if (t.outputStyle.keepShort && out.length > 180) out = out.slice(0, 180).trim();

  // Apply goal framing if it fits the room
  const framed = applyGoalFrame(out, intake.goal);

  if (t.preferences.meTooEnergy || t.preferences.shortAffirmations || t.cues.girlsGirl) {
    out = framed;
  } else {
    out = intake.goal === "share_experience" ? framed : out;
  }

  // Girls-girl rooms: soften slightly
  if (t.cues.girlsGirl) {
    out = out.replace(/\blol\b/gi, "").trim();
    if ((t.preferences.meTooEnergy || t.preferences.shortAffirmations) && !/^(same|me too)/i.test(out)) {
      out = `same. ${out}`;
    }
  }

  // No-lurking rooms: subtle “presence” marker
  if (t.cues.noLurking && intake.visibility === "blend_in") {
    if (!/^(here|same|currently:|quick clarity:)/i.test(out)) out = `here today. ${out}`;
  }

  // Avoid guru/correction vibes
  if (t.preferences.avoidGuru) {
    out = out.replace(/\bthe best way\b/gi, "a way that helps");
    out = out.replace(/\byou should\b/gi, "you could");
  }
  if (t.preferences.avoidCorrections) out = out.replace(/\bactually\b/gi, "");

  // Apply user's chosen visibility dial (tone-adjusted respects their dial)
  out = applyVisibilityShape(out, intake.visibility, intake.constraints);

  out = applyConstraints(out, intake.constraints);

  return out;
}

function ensureDifferent(a, b) {
  if (tighten(a) !== tighten(b)) return [a, b];

  if (!/^same\.|^currently:|^quick clarity:|^here today\./i.test(b)) {
    return [a, `currently: ${b}`];
  }
  return [a, `${b} `];
}

function visibilityNote(profile = {}, intake = {}) {
  const t = buildToneProfile(profile);
  const v = String(intake.visibility || "").toLowerCase();

  const promoSensitive = profile.promoTolerance?.includes("Low") || t.outputStyle.promoSensitive;
  const activeMods = profile.modsPresence?.includes("High");
  const threadsOnly = profile.promoFormat?.includes("Threads") || t.cues.permissionPromo;
  const shortRoom = profile.commentCulture?.includes("Short") || t.outputStyle.keepShort;

  if (v === "blend_in") {
    if (promoSensitive && activeMods) return "Low visibility. Low risk. Keeps you clean with active mods.";
    if (promoSensitive) return "Low visibility. Safer in a promo-sensitive room.";
    if (shortRoom) return "Low visibility. Matches the room’s short-comment rhythm.";
    return "Low visibility. Keeps you neutral in the room.";
  }

  if (v === "lightly_visible") {
    if (threadsOnly) return "Builds recognition quietly. Saves promo for threads or permission.";
    if (promoSensitive) return "Builds recognition, but keep it restraint-forward here.";
    return "Builds recognition without pushing traffic.";
  }

  if (v === "knowledgeable") {
    if (t.preferences.avoidTeaching) return "Signals competence quietly. Avoid teaching unless asked.";
    return "Signals expertise without dominating the room.";
  }

  if (v === "soft_positioning") {
    if (promoSensitive && activeMods) return "Soft positioning, but be extra careful in this room.";
    if (promoSensitive) return "Soft positioning works best without links or CTAs here.";
    return "Softly positions without pushing.";
  }

  return "Builds presence inside the room.";
}

// --- Main ---------------------------------------------------------------

function buildAnalysis(groupProfile = {}, postIntake = {}, rad = {}) {
  const { roomLabel, roomWhy } = buildRoomLabel(groupProfile, postIntake);

  const guidance = {
    action: rad.action,
    headline: rad.headline,
    explanation: rad.explanation,
  };

  const risk = riskLevel(groupProfile, postIntake);
  const engagementRanked = engagementRank(groupProfile, postIntake);
  const micro = rad.microGuidance || microGuidance(groupProfile, postIntake);

  // Replies default: empty unless reply is appropriate.
  let groupSafe = "";
  let toneAdjusted = "";

  if (["reply_normal", "reply_short"].includes(guidance.action)) {
    const groupSafeRaw = makeGroupSafe(groupProfile, postIntake);
    const toneAdjustedRaw = makeToneAdjusted(groupProfile, postIntake);
    [groupSafe, toneAdjusted] = ensureDifferent(groupSafeRaw, toneAdjustedRaw);
  }

  const vis = rad.visibilityNote || visibilityNote(groupProfile, postIntake);

  return {
    roomLabel,
    roomWhy,
    responseGuidance: guidance,
    risk,
    engagementRanked,
    microGuidance: micro,
    replies: { groupSafe, toneAdjusted },
    visibilityNote: vis,
  };
}

export function mockAnalyzeSync(groupProfile = {}, postIntake = {}) {
  // RAD v2: AI-first reasoning with deterministic fallback. Keeps replies secondary to appropriateness.
  const rad = analyzeRADv2(groupProfile, postIntake);
  return buildAnalysis(groupProfile, postIntake, rad);
}

export async function mockAnalyzeAsync(groupProfile = {}, postIntake = {}) {
  const rad = await analyzeRADv2Async(groupProfile, postIntake);
  return buildAnalysis(groupProfile, postIntake, rad);
}

export default function mockAnalyze(groupProfile = {}, postIntake = {}) {
  return mockAnalyzeSync(groupProfile, postIntake);
}
