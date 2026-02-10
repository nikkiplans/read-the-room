// Response Appropriateness Detection (RAD)
// Decides WHETHER and HOW a user should respond to a post

function norm(s = "") {
  return String(s).toLowerCase();
}

function includesAny(text, phrases = []) {
  const t = norm(text);
  return phrases.some((p) => t.includes(norm(p)));
}

function detectPostType(postText = "") {
  // TODO(RAD v2): Replace this heuristic with post-intent detection v2.
  const t = norm(postText);

  if (!t.trim()) return "unknown";

  if (includesAny(t, ["what are you working", "drop a", "check in", "today"])) {
    return "checkin_prompt";
  }

  if (includesAny(t, ["any tips", "what do you use", "how do you", "recommend"])) {
    return "question";
  }

  if (includesAny(t, ["announcement", "update", "reminder", "rules", "please read"])) {
    return "announcement";
  }

  if (includesAny(t, ["launch", "enroll", "sign up", "buy", "sale"])) {
    return "promotion";
  }

  if (t.length > 400) {
    return "story_share";
  }

  return "general_post";
}

export default function responseGuidance(groupProfile = {}, postIntake = {}) {
  // TODO(RAD v2): Expand silence-as-output logic (wait/react/skip) with richer post-intent + room rules.
  const postType = detectPostType(postIntake.postText || "");
  const commentCulture = groupProfile.commentCulture || "";
  const promoTolerance = groupProfile.promoTolerance || "";
  const modsHigh = (groupProfile.modsPresence || "").includes("High");

  // ANNOUNCEMENTS
  if (postType === "announcement") {
    return {
      action: "skip",
      headline: "Skip replying",
      explanation: "This post is informational. Replies aren’t expected here."
    };
  }

  // PROMO POSTS IN SENSITIVE ROOMS
  if (postType === "promotion" && promoTolerance.includes("Low")) {
    return {
      action: "react_only",
      headline: "React only",
      explanation: "Replies here are closely moderated. Engagement is safer than commenting."
    };
  }

  // CHECK-IN PROMPTS (Her Digital Desk style)
  if (postType === "checkin_prompt") {
    return {
      action: "reply_short",
      headline: "Reply, but keep it short",
      explanation: "Brief personal updates land better than detailed replies here."
    };
  }

  // QUESTIONS
  if (postType === "question") {
    if (commentCulture.includes("Short")) {
      return {
        action: "reply_short",
        headline: "Reply, but keep it short",
        explanation: "Personal experience fits better than long explanations in this group."
      };
    }

    return {
      action: "reply_normal",
      headline: "Reply normally",
      explanation: "Direct answers are welcome here."
    };
  }

  // STORY SHARES
  if (postType === "story_share") {
    return {
      action: "reply_normal",
      headline: "Reply normally",
      explanation: "Supportive acknowledgment is appropriate here."
    };
  }

  // FAST-MOVING THREADS + ACTIVE MODS
  if (modsHigh && commentCulture.includes("Short")) {
    return {
      action: "wait",
      headline: "Wait",
      explanation: "This thread is moving fast. Waiting avoids repeating what’s already said."
    };
  }

  // DEFAULT
  return {
    action: "reply_normal",
    headline: "Reply normally",
    explanation: "A reply is appropriate here."
  };
}
