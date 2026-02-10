export const SCHEMA_VERSION = "v1";

export const SECTION_ORDER = [
  "Metadata",
  "Room basics",
  "Promo + links",
  "Comment culture + intent",
  "Tone + culture",
  "Room-specific notes",
];

export const REQUIRED_SECTIONS = [
  "Metadata",
  "Room basics",
  "Promo + links",
  "Comment culture + intent",
  "Tone + culture",
  "Room-specific notes",
];

export const LABELS = {
  profileId: "Profile ID",
  schemaVersion: "Schema Version",
  lastUpdated: "Last updated (YYYY-MM-DD)",
  source: "Source",

  platform: "Platform",
  groupSize: "Group size",
  paidOrFree: "Paid or free",
  modsPresence: "Mod presence",

  promoTolerance: "Promo tolerance",
  promoFormat: "Promo format",
  linkTolerance: "Link tolerance",
  emojiTolerance: "Emoji tolerance",

  commentCulture: "Comment style",
  yourGoal: "Your goal (right now)",

  toneLandsWell: "Tone that lands well",
  toneBackfires: "Tone that backfires",
  toneNuance: "Tone nuance",

  rulesHard: "Hard rules or boundaries",
  recurringThreads: "Recurring structures",
  modStyle: "Moderation style",
  praiseSignals: "Praise signals",
  unspokenNorms: "Unspoken norms",
  landmines: "Landmines",
};

export const TONE_LANDS_WELL_OPTIONS = [
  { id: "lands_personal", label: "Personal experience without advice" },
  { id: "lands_affirm", label: 'Short affirmations ("same", "this resonates")' },
  { id: "lands_contained", label: "Vulnerable but contained sharing" },
  { id: "lands_me_too", label: '"Me too" energy over expertise' },
  { id: "lands_tactical", label: "Tactical tips without pitching" },
  { id: "lands_steps", label: "Step-by-step explanations" },
  { id: "lands_tools_no_links", label: "Tool recommendations without links" },
  { id: "lands_proof_no_income", label: "Proof without income claims" },
  { id: "lands_soft_mention", label: "Soft mentions of what you do/build" },
  { id: "lands_answer_then_role", label: "Answer first, then name your role" },
  { id: "lands_offer_help_no_link", label: "Offer help without linking" },
  { id: "lands_wait_for_ask", label: "Wait for follow-up before expanding" },
];

export const TONE_BACKFIRES_OPTIONS = [
  { id: "risk_long", label: "Long explanations" },
  { id: "risk_teach_unasked", label: "Teaching without being asked" },
  { id: "risk_cta", label: "Direct CTAs in comments" },
  { id: "risk_correct_public", label: "Correcting people publicly" },
  { id: "risk_authority", label: "Authority / guru language" },
];

export function normalizeHeading(value = "") {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\+/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\band\b/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeLabel(value = "") {
  return normalizeHeading(value);
}

export function isValidBullet(line = "") {
  return /^\s*-\s+/.test(String(line || ""));
}

export const FIELD_MAP = Object.entries(LABELS).reduce((acc, [key, label]) => {
  acc[normalizeLabel(label)] = key;
  return acc;
}, {});

export const SECTION_TITLE_MAP = SECTION_ORDER.reduce((acc, title) => {
  acc[normalizeHeading(title)] = title;
  return acc;
}, {});

export const TONE_LANDS_WELL_LABEL_MAP = TONE_LANDS_WELL_OPTIONS.reduce((acc, opt) => {
  acc[normalizeLabel(opt.label)] = opt.id;
  acc[normalizeLabel(opt.id)] = opt.id;
  return acc;
}, {});

export const TONE_BACKFIRES_LABEL_MAP = TONE_BACKFIRES_OPTIONS.reduce((acc, opt) => {
  acc[normalizeLabel(opt.label)] = opt.id;
  acc[normalizeLabel(opt.id)] = opt.id;
  return acc;
}, {});

export const TONE_LANDS_WELL_ID_MAP = TONE_LANDS_WELL_OPTIONS.reduce((acc, opt) => {
  acc[opt.id] = opt.label;
  return acc;
}, {});

export const TONE_BACKFIRES_ID_MAP = TONE_BACKFIRES_OPTIONS.reduce((acc, opt) => {
  acc[opt.id] = opt.label;
  return acc;
}, {});

export function makeId() {
  return (globalThis.crypto?.randomUUID?.() || String(Date.now())).toString();
}

export function buildProfile(base = {}) {
  return {
    id: base.id || makeId(),
    profileName: base.profileName || "",
    platform: base.platform || "Facebook group",
    groupSize: base.groupSize || "1k–10k",
    paidOrFree: base.paidOrFree || "Free",
    modsPresence: base.modsPresence || "Unclear",
    promoTolerance: base.promoTolerance || "Unclear",
    promoFormat: base.promoFormat || "Unclear",
    linkTolerance: base.linkTolerance || "Unclear",
    emojiTolerance: base.emojiTolerance || "Unclear",
    commentCulture: base.commentCulture || "Quiet / low engagement",
    yourGoal: base.yourGoal || "Soft visibility",
    toneLandsWell: Array.isArray(base.toneLandsWell) ? base.toneLandsWell : [],
    toneBackfires: Array.isArray(base.toneBackfires) ? base.toneBackfires : [],
    toneNuance: base.toneNuance || "",
    rulesHard: base.rulesHard || "",
    recurringThreads: base.recurringThreads || "",
    modStyle: base.modStyle || "",
    praiseSignals: base.praiseSignals || "",
    unspokenNorms: base.unspokenNorms || "",
    landmines: base.landmines || "",
    updatedAt: base.updatedAt || Date.now(),
    meta: base.meta ? { ...base.meta } : {},
    notes: base.notes ? { ...base.notes } : {},
  };
}
