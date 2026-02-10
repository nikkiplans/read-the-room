import {
  SCHEMA_VERSION,
  REQUIRED_SECTIONS,
  LABELS,
  FIELD_MAP,
  SECTION_TITLE_MAP,
  TONE_LANDS_WELL_LABEL_MAP,
  TONE_BACKFIRES_LABEL_MAP,
  TONE_LANDS_WELL_ID_MAP,
  TONE_BACKFIRES_ID_MAP,
  buildProfile,
  normalizeHeading,
  normalizeLabel,
} from "./profileSchema";

function normalizeLines(value = "") {
  return String(value || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function parseDate(value) {
  const match = String(value || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ts = Date.UTC(year, month - 1, day);
  return Number.isNaN(ts) ? null : ts;
}

function ensureNotes(profile) {
  if (!profile.notes) profile.notes = {};
  if (!profile.notes.sections) profile.notes.sections = {};
  if (!profile.notes.sectionOrder) profile.notes.sectionOrder = [];
  if (!profile.notes.unmapped) profile.notes.unmapped = [];
}

function addUnmapped(profile, entry) {
  ensureNotes(profile);
  profile.notes.unmapped.push(entry);
}

function formatBullet(label, value) {
  const safeLabel = String(label || "").trim();
  const safeValue = String(value ?? "").trim();
  if (!safeValue) return `- ${safeLabel}:`;
  const lines = safeValue.split(/\n/);
  if (lines.length === 1) return `- ${safeLabel}: ${lines[0]}`;
  return [`- ${safeLabel}: ${lines[0]}`, ...lines.slice(1).map((line) => `  ${line}`)].join("\n");
}

function formatList(label, items = [], idMap = {}) {
  const lines = [`- ${label}:`];
  if (!items.length) return lines.join("\n");
  items.forEach((item) => {
    lines.push(`  - ${idMap[item] || item}`);
  });
  return lines.join("\n");
}

export function generateProfileMarkdown(profileObj = {}) {
  // Canonical export: Markdown is the portable source of truth for a Group Profile.
  const profile = buildProfile(profileObj || {});
  const meta = profile.meta || {};
  const profileName = (profile.profileName || "untitled profile").trim() || "untitled profile";

  const sections = [];

  sections.push(
    [
      "## Metadata",
      `- ${LABELS.profileId}: ${profile.id}`,
      `- ${LABELS.schemaVersion}: ${SCHEMA_VERSION}`,
      `- ${LABELS.lastUpdated}: ${formatDate(profile.updatedAt)}`,
      `- ${LABELS.source}: ${meta.source || "app"}`,
    ].join("\n")
  );

  sections.push(
    [
      "## Room basics",
      formatBullet(LABELS.platform, profile.platform),
      formatBullet(LABELS.groupSize, profile.groupSize),
      formatBullet(LABELS.paidOrFree, profile.paidOrFree),
      formatBullet(LABELS.modsPresence, profile.modsPresence),
    ].join("\n")
  );

  sections.push(
    [
      "## Promo + links",
      formatBullet(LABELS.promoTolerance, profile.promoTolerance),
      formatBullet(LABELS.promoFormat, profile.promoFormat),
      formatBullet(LABELS.linkTolerance, profile.linkTolerance),
      formatBullet(LABELS.emojiTolerance, profile.emojiTolerance),
    ].join("\n")
  );

  sections.push(
    [
      "## Comment culture + intent",
      formatBullet(LABELS.commentCulture, profile.commentCulture),
      formatBullet(LABELS.yourGoal, profile.yourGoal),
    ].join("\n")
  );

  sections.push(
    [
      "## Tone + culture",
      formatList(LABELS.toneLandsWell, profile.toneLandsWell, TONE_LANDS_WELL_ID_MAP),
      formatList(LABELS.toneBackfires, profile.toneBackfires, TONE_BACKFIRES_ID_MAP),
      formatBullet(LABELS.toneNuance, profile.toneNuance),
    ].join("\n")
  );

  sections.push(
    [
      "## Room-specific notes",
      formatBullet(LABELS.rulesHard, profile.rulesHard),
      formatBullet(LABELS.recurringThreads, profile.recurringThreads),
      formatBullet(LABELS.modStyle, profile.modStyle),
      formatBullet(LABELS.praiseSignals, profile.praiseSignals),
      formatBullet(LABELS.unspokenNorms, profile.unspokenNorms),
      formatBullet(LABELS.landmines, profile.landmines),
    ].join("\n")
  );

  if (profile.notes?.sections && profile.notes.sectionOrder?.length) {
    profile.notes.sectionOrder.forEach((key) => {
      const entry = profile.notes.sections?.[key];
      if (!entry?.title) return;
      const content = entry.content || "";
      sections.push([`## ${entry.title}`, content].filter(Boolean).join("\n"));
    });
  }

  const header = `# Group Profile: ${profileName}`;
  return [header, ...sections].join("\n\n");
}

function parseListValue(value, labelMap, warnings, contextLabel, onUnknown) {
  const parts = String(value || "")
    .split(/,|\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  const results = [];
  parts.forEach((part) => {
    const norm = normalizeLabel(part);
    const id = labelMap[norm];
    if (id) results.push(id);
    else {
      warnings.push(`Unrecognized list item${contextLabel ? ` for ${contextLabel}` : ""}: ${part}`);
      if (onUnknown) onUnknown();
    }
  });
  return results;
}

function parseH1Title(value = "") {
  const title = String(value || "").trim();
  if (!title) return "";
  const match = title.match(/^Group Profile\s*[:\-—–]\s*(.*)$/i);
  if (match && match[1]) return match[1].trim();
  return title;
}

export function parseProfileMarkdown(mdString = "") {
  // Import path: UI state is hydrated from the Markdown profile (single source of truth).
  const errors = [];
  const warnings = [];
  const lineWarnings = [];
  const profile = buildProfile({});
  ensureNotes(profile);

  const raw = normalizeLines(mdString);
  if (!raw.trim()) {
    return { profile, errors: ["No Markdown content found. Paste the v1 Group Profile Markdown."], warnings };
  }

  const lines = raw.split("\n");
  let profileName = "";
  let currentSection = null;
  const sections = {};
  const sectionOrder = [];
  let sawBulletConversion = false;
  let sawH1 = false;
  let hasUnknownSection = false;
  let hasUnknownLabel = false;

  lines.forEach((line) => {
    if (/^#\s+/.test(line) && !/^##\s+/.test(line)) {
      sawH1 = true;
      profileName = parseH1Title(line.replace(/^#\s+/, ""));
      return;
    }

    if (/^##\s+/.test(line)) {
      const title = line.replace(/^##\s+/, "").trim();
      const key = normalizeHeading(title);
      if (!sections[key]) {
        sections[key] = { title, lines: [] };
        sectionOrder.push(key);
      }
      currentSection = key;
      return;
    }

    if (!currentSection) return;
    sections[currentSection].lines.push(line);
  });

  if (!sawH1) {
    warnings.push("Missing H1 title. Expected '# Group Profile: <name>'.");
  }

  if (profileName) profile.profileName = profileName;

  const normalizedSections = new Set(sectionOrder);
  const missingSections = REQUIRED_SECTIONS.filter((section) => !normalizedSections.has(normalizeHeading(section)));
  if (missingSections.length) {
    errors.push(
      `Missing required sections: ${missingSections.join(", ")}. Use the v1 template to restore them.`
    );
  }

  let schemaVersion = "";

  sectionOrder.forEach((sectionKey) => {
    const section = sections[sectionKey];
    if (!section) return;
    const canonicalTitle = SECTION_TITLE_MAP[sectionKey];

    if (!canonicalTitle) {
      hasUnknownSection = true;
      profile.notes.sections[sectionKey] = {
        title: section.title,
        content: section.lines.join("\n").trim(),
      };
      profile.notes.sectionOrder.push(sectionKey);
      warnings.push(`Unrecognized section '${section.title}' stored as notes.`);
      return;
    }

    let currentListKey = null;
    let lastFieldKey = null;

    section.lines.forEach((line) => {
      const rawLine = line;
      const trimmed = String(line || "");
      if (!trimmed.trim()) return;

      const bulletMatch = trimmed.match(/^(\s*)([-•*—–])\s+(.*)$/);
      if (bulletMatch) {
        const bulletSymbol = bulletMatch[2];
        const content = bulletMatch[3].trim();

        if (bulletSymbol !== "-" && bulletSymbol !== "•") {
          errors.push(
            `Unsupported bullet symbol '${bulletSymbol}' in section '${canonicalTitle}'. Use '-' bullets only.`
          );
        }

        if (bulletSymbol === "•" && !sawBulletConversion) {
          warnings.push("Converted bullet symbols (•) to '- ' during import.");
          sawBulletConversion = true;
        }

        const colonIndex = content.indexOf(":");
        if (colonIndex !== -1) {
          const label = content.slice(0, colonIndex).trim();
          const value = content.slice(colonIndex + 1).trim();
          const fieldKey = FIELD_MAP[normalizeLabel(label)];
          currentListKey = null;
          lastFieldKey = null;

          if (!fieldKey) {
            hasUnknownLabel = true;
            addUnmapped(profile, { section: canonicalTitle, label, value, raw: rawLine.trim() });
            warnings.push(`Unrecognized field label '${label}' in section '${canonicalTitle}'.`);
            return;
          }

          if (fieldKey === "schemaVersion") {
            schemaVersion = value || schemaVersion;
            profile.meta.schemaVersion = value || profile.meta.schemaVersion;
            return;
          }

          if (fieldKey === "profileId") {
            if (value) profile.id = value;
            return;
          }

          if (fieldKey === "lastUpdated") {
            const parsed = parseDate(value);
            if (parsed) profile.updatedAt = parsed;
            else warnings.push(`Unrecognized date format for Last updated: ${value}`);
            return;
          }

          if (fieldKey === "source") {
            profile.meta.source = value || profile.meta.source;
            return;
          }

          if (fieldKey === "toneLandsWell") {
            if (!value) {
              currentListKey = "toneLandsWell";
            } else {
              profile.toneLandsWell = parseListValue(
                value,
                TONE_LANDS_WELL_LABEL_MAP,
                warnings,
                label,
                () => {
                  hasUnknownLabel = true;
                }
              );
            }
            return;
          }

          if (fieldKey === "toneBackfires") {
            if (!value) {
              currentListKey = "toneBackfires";
            } else {
              profile.toneBackfires = parseListValue(
                value,
                TONE_BACKFIRES_LABEL_MAP,
                warnings,
                label,
                () => {
                  hasUnknownLabel = true;
                }
              );
            }
            return;
          }

          profile[fieldKey] = value;
          lastFieldKey = fieldKey;
          return;
        }

        if (currentListKey) {
          const listMap =
            currentListKey === "toneLandsWell" ? TONE_LANDS_WELL_LABEL_MAP : TONE_BACKFIRES_LABEL_MAP;
          const list = currentListKey === "toneLandsWell" ? profile.toneLandsWell : profile.toneBackfires;
          const id = listMap[normalizeLabel(content)];
          if (id) list.push(id);
          else {
            warnings.push(`Unrecognized list item: ${content}`);
            hasUnknownLabel = true;
          }
          return;
        }

        addUnmapped(profile, { section: canonicalTitle, label: "", value: content, raw: rawLine.trim() });
        lineWarnings.push(
          `Line in section '${canonicalTitle}' looks like a bullet but has no label. Stored as notes.`
        );
        return;
      }

      if (currentListKey) {
        const listMap =
          currentListKey === "toneLandsWell" ? TONE_LANDS_WELL_LABEL_MAP : TONE_BACKFIRES_LABEL_MAP;
        const list = currentListKey === "toneLandsWell" ? profile.toneLandsWell : profile.toneBackfires;
        const id = listMap[normalizeLabel(trimmed.trim())];
        if (id) {
          list.push(id);
          lineWarnings.push(
            `List item in '${canonicalTitle}' was missing a bullet. Treated as a list item anyway.`
          );
        } else {
          warnings.push(`Unrecognized list item: ${trimmed.trim()}`);
          hasUnknownLabel = true;
        }
        return;
      }

      if (lastFieldKey) {
        profile[lastFieldKey] = profile[lastFieldKey]
          ? `${profile[lastFieldKey]}\n${trimmed.trim()}`
          : trimmed.trim();
        lineWarnings.push(
          `Line in '${canonicalTitle}' was not a bullet. Treated as a continuation of '${LABELS[lastFieldKey] || lastFieldKey}'.`
        );
        return;
      }

      addUnmapped(profile, { section: canonicalTitle, label: "", value: trimmed.trim(), raw: rawLine.trim() });
      lineWarnings.push(
        `Line in section '${canonicalTitle}' was not a bullet. Stored as notes. Use '-' bullets for schema fields.`
      );
    });
  });

  if (schemaVersion && schemaVersion.toLowerCase() !== SCHEMA_VERSION) {
    errors.push(`Schema version '${schemaVersion}' is not supported. Expected ${SCHEMA_VERSION}.`);
  }

  if (!schemaVersion && profile.meta.schemaVersion && profile.meta.schemaVersion.toLowerCase() !== SCHEMA_VERSION) {
    errors.push(`Schema version '${profile.meta.schemaVersion}' is not supported. Expected ${SCHEMA_VERSION}.`);
  }

  if (!schemaVersion && !profile.meta.schemaVersion) {
    errors.push("Schema version missing. Include '- Schema Version: v1' under Metadata.");
  }

  const versionValue = String(schemaVersion || profile.meta.schemaVersion || "").toLowerCase();
  const isCanonicalSchema =
    versionValue === SCHEMA_VERSION.toLowerCase() &&
    !hasUnknownSection &&
    !hasUnknownLabel &&
    missingSections.length === 0;

  if (!isCanonicalSchema) {
    warnings.push(...lineWarnings);
  }

  const validation = validateProfile(profile);
  validation.errors.forEach((err) => errors.push(err));
  validation.warnings.forEach((warn) => warnings.push(warn));

  return { profile, errors, warnings };
}

export function validateProfile(profileObj = {}) {
  const errors = [];
  const warnings = [];
  const profile = profileObj || {};

  if (!profile.id) warnings.push("Profile ID missing; a new ID will be generated.");
  if (!profile.profileName) warnings.push("Profile name is empty.");

  const requiredFields = [
    "platform",
    "groupSize",
    "paidOrFree",
    "modsPresence",
    "promoTolerance",
    "promoFormat",
    "linkTolerance",
    "emojiTolerance",
    "commentCulture",
    "yourGoal",
  ];

  requiredFields.forEach((field) => {
    if (!profile[field]) warnings.push(`Missing field: ${field}`);
  });

  if (!Array.isArray(profile.toneLandsWell)) warnings.push("Tone that lands well should be a list.");
  if (!Array.isArray(profile.toneBackfires)) warnings.push("Tone that backfires should be a list.");

  if (!profile.updatedAt || Number.isNaN(new Date(profile.updatedAt).getTime())) {
    warnings.push("Updated timestamp missing or invalid; using current time.");
  }

  return { errors, warnings };
}
