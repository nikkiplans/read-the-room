import { useMemo, useState } from "react";
import { loadProfiles, upsertProfile } from "../lib/storage";
import {
  buildProfile,
  TONE_LANDS_WELL_OPTIONS,
  TONE_BACKFIRES_OPTIONS,
} from "../lib/profileSchema";
import { generateProfileMarkdown, parseProfileMarkdown } from "../lib/profileMarkdown";
import { generateProfilePdfFromMarkdown, downloadBlob } from "../lib/profilePdf";
import { importProfileFromPdf } from "../lib/profilePdfImport";
import { copyToClipboard } from "../lib/clipboard";

const FIELD = {
  input: "input",
  textarea: "textarea",
  select: "select",
};

const styles = {
  fieldBlock: {
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
    alignItems: "center",
    textAlign: "center",
  },
  label: {
    display: "block",
    textAlign: "center",
  },
  control: {
    width: "100%",
    maxWidth: "520px",
  },
  textarea: {
    width: "100%",
    maxWidth: "520px",
    minHeight: "96px",
    resize: "vertical",
  },
  helper: {
    fontSize: "0.9rem",
    textAlign: "center",
    margin: 0,
  },
  checkboxWrap: {
    width: "100%",
    maxWidth: "520px",
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "0.75rem",
  },
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    alignItems: "center",
    width: "100%",
  },
  panelRow: {
    display: "flex",
    gap: "0.75rem",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  errorText: {
    color: "var(--red)",
    fontSize: "0.9rem",
    margin: 0,
  },
  warningText: {
    color: "var(--black)",
    opacity: 0.8,
    fontSize: "0.85rem",
    margin: 0,
  },
  successText: {
    color: "var(--black)",
    fontSize: "0.9rem",
    margin: 0,
  },
  fileInput: {
    width: "100%",
    maxWidth: "520px",
  },
};

const QUESTIONS = [
  // Room basics
  { key: "profileName", label: "Profile name", type: FIELD.input, placeholder: "Ex: digital girl cave" },
  { key: "platform", label: "Platform", type: FIELD.select, options: ["Facebook group", "Slack", "Discord", "Circle", "Other"] },
  { key: "groupSize", label: "Group size", type: FIELD.select, options: ["Under 1k", "1k–10k", "10k–50k", "50k+"] },
  { key: "paidOrFree", label: "Paid or free", type: FIELD.select, options: ["Free", "Paid", "Mixed / unclear"] },
  { key: "modsPresence", label: "Mod presence", type: FIELD.select, options: ["High (active + visible)", "Medium", "Low", "Unclear"] },

  // Promo rules
  { key: "promoTolerance", label: "Promo tolerance", type: FIELD.select, options: ["High (promo welcome)", "Medium (limited / specific days)", "Low (mostly no promo)", "Unclear"] },
  { key: "promoFormat", label: "How promo is expected here", type: FIELD.select, options: ["Threads only", "Specific days", "Soft mentions okay", "Direct promo okay", "Unclear"] },
  { key: "linkTolerance", label: "Links allowed", type: FIELD.select, options: ["Often okay", "Sometimes (with context)", "Rare / discouraged", "Not allowed", "Unclear"] },
  { key: "emojiTolerance", label: "Emoji tolerance", type: FIELD.select, options: ["Normal", "Low", "High", "Unclear"] },

  // Comment behavior + your goal
  { key: "commentCulture", label: "Comment style", type: FIELD.select, options: ["Short + fast", "Long + thoughtful", "Mostly reactions", "Debate-y", "Quiet / low engagement"] },
  { key: "yourGoal", label: "Your goal in this group (right now)", type: FIELD.select, options: ["Observe + learn", "Soft visibility", "Credibility", "Light selling", "Community + relationships"] },
];

function toggleInArray(list, item) {
  const set = new Set(list || []);
  if (set.has(item)) set.delete(item);
  else set.add(item);
  return Array.from(set);
}

function CheckboxGroup({ options, values, onToggle }) {
  return (
    <div style={styles.checkboxWrap}>
      {options.map((opt) => (
        <label
          key={opt.id}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "0.75rem",
            color: "var(--black)",
            width: "100%",
          }}
        >
          <input
            type="checkbox"
            className="rr-checkbox"
            checked={(values || []).includes(opt.id)}
            onChange={() => onToggle(opt.id)}
            style={{ marginTop: "0.25rem" }}
          />
          <span style={{ textAlign: "left" }}>{opt.label}</span>
        </label>
      ))}
    </div>
  );
}

function sanitizeFilename(value) {
  const base = String(value || "").trim() || "group_profile";
  return (
    base
      .replace(/[^a-z0-9-_]+/gi, "_")
      .replace(/^_+/, "")
      .replace(/_+$/, "")
      .slice(0, 80) || "group_profile"
  );
}

export default function GroupProfile({ onContinue }) {
  const savedProfiles = useMemo(() => loadProfiles(), []);
  const [profiles, setProfiles] = useState(savedProfiles);

  const [activeId, setActiveId] = useState(profiles[0]?.id || null);

  const activeProfile = useMemo(() => {
    if (!activeId) return null;
    return profiles.find((p) => p.id === activeId) || null;
  }, [profiles, activeId]);

  // UI state is always derived from the active/imported profile (single source of truth).
  const [form, setForm] = useState(() => buildProfile(activeProfile || {}));

  const markdown = useMemo(() => generateProfileMarkdown(form), [form]);
  const [importText, setImportText] = useState("");
  const [importErrors, setImportErrors] = useState([]);
  const [importWarnings, setImportWarnings] = useState([]);
  const [importSuccess, setImportSuccess] = useState("");
  const [exportError, setExportError] = useState("");

  function pickProfile(id) {
    setActiveId(id);
    const p = profiles.find((x) => x.id === id);
    if (!p) return;
    setForm(buildProfile({ ...p, updatedAt: Date.now() }));
  }

  function newProfile() {
    setActiveId(null);
    setForm(buildProfile({ updatedAt: Date.now() }));
  }

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value, updatedAt: Date.now() }));
  }

  function saveProfile() {
    // Export/import are canonical; local storage is convenience only.
    const cleanedName = (form.profileName || "").trim();
    const next = buildProfile({
      ...form,
      profileName: cleanedName || "untitled profile",
      updatedAt: Date.now(),
    });
    const nextProfiles = upsertProfile(next);
    setProfiles(nextProfiles);
    setActiveId(next.id);
    setForm(next);
    return next;
  }

  function save() {
    saveProfile();
  }

  function continueNext() {
    const next = saveProfile();
    onContinue?.(next);
  }

  function applyImportResult(result) {
    if (!result) return;
    const { profile, errors = [], warnings = [] } = result;
    if (errors.length) {
      setImportErrors(errors);
      setImportWarnings(warnings);
      setImportSuccess("");
      return;
    }

    // Import overwrites the in-progress form immediately.
    const hydrated = buildProfile({ ...profile, updatedAt: Date.now() });
    const nextProfiles = upsertProfile(hydrated);
    setProfiles(nextProfiles);
    setActiveId(hydrated.id);
    setForm(hydrated);
    setImportErrors([]);
    setImportWarnings(warnings);
    setImportSuccess("Profile imported successfully.");
  }

  function handleImportMarkdown() {
    setImportSuccess("");
    const result = parseProfileMarkdown(importText);
    applyImportResult(result);
  }

  async function handleImportMarkdownFile(file) {
    try {
      setImportSuccess("");
      const text = await file.text();
      setImportText(text);
      const result = parseProfileMarkdown(text);
      applyImportResult(result);
    } catch {
      setImportErrors(["Unable to read Markdown file."]);
      setImportWarnings([]);
      setImportSuccess("");
    }
  }

  async function handleImportPdfFile(file) {
    setImportSuccess("");
    const result = await importProfileFromPdf(file);
    applyImportResult(result);
  }

  async function handleImportFile(file) {
    if (!file) return;
    const name = String(file.name || "").toLowerCase();
    const type = String(file.type || "").toLowerCase();

    if (type === "application/pdf" || name.endsWith(".pdf")) {
      await handleImportPdfFile(file);
      return;
    }

    if (type === "text/markdown" || name.endsWith(".md") || name.endsWith(".markdown")) {
      await handleImportMarkdownFile(file);
      return;
    }

    setImportErrors(["Unsupported file type. Upload a .md or .pdf file."]);
    setImportWarnings([]);
    setImportSuccess("");
  }

  function handleDownloadMarkdown() {
    // Exported Markdown is portable and canonical.
    const safeName = sanitizeFilename(form.profileName);
    const filename = `GroupProfile_${safeName}_v1.md`;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    downloadBlob(blob, filename);
  }

  async function handleDownloadPdf() {
    try {
      setExportError("");
      const safeName = sanitizeFilename(form.profileName);
      const filename = `GroupProfile_${safeName}_v1.pdf`;
      const blob = await generateProfilePdfFromMarkdown(markdown);
      downloadBlob(blob, filename);
    } catch {
      setExportError("Unable to generate PDF. Please try again.");
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "3rem", alignItems: "center", textAlign: "center" }}>
      <header style={{ display: "flex", flexDirection: "column", gap: "1.25rem", alignItems: "center" }}>
        <h1>Group profile</h1>
        <p style={{ maxWidth: "520px" }}>
          This profile becomes the lens for the room you’re posting in. Keep it simple and accurate.
        </p>
      </header>

      <section style={{ display: "flex", flexDirection: "column", gap: "1.25rem", alignItems: "center", width: "100%" }}>
        <h2>saved profiles</h2>

        {profiles.length === 0 ? (
          <p style={{ maxWidth: "520px" }}>No saved profiles yet. Create your first one below.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", alignItems: "center", width: "100%" }}>
            <select
              value={activeId || ""}
              onChange={(e) => pickProfile(e.target.value)}
              aria-label="Select saved profile"
              className="rr-field rr-field--select"
              style={styles.control}
            >
              <option value="" disabled>
                Select a saved profile…
              </option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.profileName || "untitled profile"}
                </option>
              ))}
            </select>

            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" onClick={newProfile} className="rr-button">
                New profile
              </button>
            </div>
          </div>
        )}
      </section>

      <section style={styles.panel}>
        <h2>import</h2>
        <textarea
          value={importText}
          onChange={(e) => {
            setImportText(e.target.value);
            setImportSuccess("");
          }}
          className="rr-field rr-field--textarea"
          style={styles.textarea}
          placeholder="Paste Markdown here..."
        />
        <div style={styles.panelRow}>
          <button type="button" className="rr-button" onClick={handleImportMarkdown}>
            import markdown
          </button>
        </div>
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "0.75rem", alignItems: "center" }}>
          <input
            type="file"
            accept=".md,.markdown,.pdf,text/markdown,application/pdf"
            className="rr-field"
            style={styles.fileInput}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportFile(file);
              e.target.value = "";
            }}
          />
        </div>
        {importErrors.length > 0 && (
          <div style={{ maxWidth: "520px", textAlign: "left" }}>
            {importErrors.map((err, idx) => (
              <p key={`err-${idx}`} style={styles.errorText}>
                {err}
              </p>
            ))}
          </div>
        )}
        {importWarnings.length > 0 && (
          <div style={{ maxWidth: "520px", textAlign: "left" }}>
            {importWarnings.map((warn, idx) => (
              <p key={`warn-${idx}`} style={styles.warningText}>
                {warn}
              </p>
            ))}
          </div>
        )}
        {importSuccess && <p style={styles.successText}>{importSuccess}</p>}
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: "2rem", alignItems: "center", width: "100%" }}>
        <h2>profile details</h2>

        {/* Basics + promo + goal */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem", width: "100%", alignItems: "center" }}>
          {QUESTIONS.map((q) => (
            <div key={q.key} style={styles.fieldBlock}>
              <label htmlFor={q.key} style={styles.label}>
                {q.label}
              </label>

              {q.type === FIELD.input && (
                <input
                  id={q.key}
                  value={form[q.key] || ""}
                  placeholder={q.placeholder || ""}
                  onChange={(e) => update(q.key, e.target.value)}
                  className="rr-field"
                  style={styles.control}
                />
              )}

              {q.type === FIELD.textarea && (
                <textarea
                  id={q.key}
                  value={form[q.key] || ""}
                  placeholder={q.placeholder || ""}
                  onChange={(e) => update(q.key, e.target.value)}
                  className="rr-field rr-field--textarea"
                  style={styles.textarea}
                />
              )}

              {q.type === FIELD.select && (
                <select
                  id={q.key}
                  value={form[q.key] || ""}
                  onChange={(e) => update(q.key, e.target.value)}
                  className="rr-field rr-field--select"
                  style={styles.control}
                >
                  {q.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>

        {/* Tone + culture */}
        <section style={{ display: "flex", flexDirection: "column", gap: "1.25rem", alignItems: "center", width: "100%" }}>
          <h2>tone + culture</h2>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem", width: "100%", alignItems: "center" }}>
            <div style={styles.fieldBlock}>
              <label style={styles.label}>What tends to land well here?</label>
              <CheckboxGroup
                options={TONE_LANDS_WELL_OPTIONS}
                values={form.toneLandsWell}
                onToggle={(id) => update("toneLandsWell", toggleInArray(form.toneLandsWell, id))}
              />
              <p style={styles.helper}>Pick what you’ve actually seen rewarded. Mixed is normal.</p>
            </div>

            <div style={styles.fieldBlock}>
              <label style={styles.label}>What tends to backfire here?</label>
              <CheckboxGroup
                options={TONE_BACKFIRES_OPTIONS}
                values={form.toneBackfires}
                onToggle={(id) => update("toneBackfires", toggleInArray(form.toneBackfires, id))}
              />
              <p style={styles.helper}>This helps the tool avoid unforced errors.</p>
            </div>

            <div style={styles.fieldBlock}>
              <label htmlFor="toneNuance" style={styles.label}>
                Anything nuanced about tone here?
              </label>
              <textarea
                id="toneNuance"
                value={form.toneNuance || ""}
                placeholder="Optional. One or two sentences max."
                onChange={(e) => update("toneNuance", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>
          </div>
        </section>

        {/* Room-specific dump blocks */}
        <section style={{ display: "flex", flexDirection: "column", gap: "1.25rem", alignItems: "center", width: "100%" }}>
          <h2>room-specific things that matter</h2>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem", width: "100%", alignItems: "center" }}>
            <div style={styles.fieldBlock}>
              <label htmlFor="rulesHard" style={styles.label}>
                Hard rules or boundaries
              </label>
              <textarea
                id="rulesHard"
                value={form.rulesHard || ""}
                placeholder="What gets removed, corrected, or shut down?"
                onChange={(e) => update("rulesHard", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>

            <div style={styles.fieldBlock}>
              <label htmlFor="recurringThreads" style={styles.label}>
                Recurring structures
              </label>
              <textarea
                id="recurringThreads"
                value={form.recurringThreads || ""}
                placeholder="Promo days, weekly threads, required formats..."
                onChange={(e) => update("recurringThreads", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>

            <div style={styles.fieldBlock}>
              <label htmlFor="modStyle" style={styles.label}>
                Moderation style
              </label>
              <textarea
                id="modStyle"
                value={form.modStyle || ""}
                placeholder="Silent removal, public correction, warnings, DM follow-ups..."
                onChange={(e) => update("modStyle", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>

            <div style={styles.fieldBlock}>
              <label htmlFor="praiseSignals" style={styles.label}>
                Praise signals
              </label>
              <textarea
                id="praiseSignals"
                value={form.praiseSignals || ""}
                placeholder='What gets praised, pinned, echoed, or "yes bestie" energy?'
                onChange={(e) => update("praiseSignals", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>

            <div style={styles.fieldBlock}>
              <label htmlFor="unspokenNorms" style={styles.label}>
                Unspoken norms
              </label>
              <textarea
                id="unspokenNorms"
                value={form.unspokenNorms || ""}
                placeholder="Not in the rules, but real anyway..."
                onChange={(e) => update("unspokenNorms", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>

            <div style={styles.fieldBlock}>
              <label htmlFor="landmines" style={styles.label}>
                Landmines you’ve noticed
              </label>
              <textarea
                id="landmines"
                value={form.landmines || ""}
                placeholder="Topics, phrases, behaviors that cause backlash or silence..."
                onChange={(e) => update("landmines", e.target.value)}
                className="rr-field rr-field--textarea"
                style={styles.textarea}
              />
            </div>
          </div>

          <p style={styles.helper}>Messy is allowed. Copy/paste is allowed. This is for accuracy, not polish.</p>
        </section>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
          <button type="button" onClick={save} className="rr-button">
            Save profile
          </button>

          <button type="button" onClick={continueNext} className="rr-button">
            Continue
          </button>
        </div>

        <p style={styles.helper}>You can keep this light. This is not a personality test.</p>
      </section>

      <section style={styles.panel}>
        <h2>export</h2>
        <textarea
          readOnly
          value={markdown}
          className="rr-field rr-field--textarea"
          style={styles.textarea}
        />
        <div style={styles.panelRow}>
          <button type="button" className="rr-button" onClick={() => copyToClipboard(markdown)}>
            copy markdown
          </button>
          <button type="button" className="rr-button" onClick={handleDownloadMarkdown}>
            download .md
          </button>
          <button type="button" className="rr-button" onClick={handleDownloadPdf}>
            download pdf
          </button>
        </div>
        {exportError && <p style={styles.errorText}>{exportError}</p>}
      </section>

    </div>
  );
}
