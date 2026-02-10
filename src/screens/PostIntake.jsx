import { useState } from "react";

const styles = {
  fieldBlock: {
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
    alignItems: "center",
    textAlign: "center",
    width: "100%",
  },
  label: {
    display: "block",
    textAlign: "center",
  },
  helper: {
    fontSize: "0.9rem",
    textAlign: "center",
    margin: 0,
    maxWidth: "520px",
  },
  stack: {
    width: "100%",
    maxWidth: "520px",
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
    alignItems: "center",
  },
};

const VISIBILITY = [
  { id: "blend_in", label: "blend in" },
  { id: "lightly_visible", label: "lightly visible" },
  { id: "knowledgeable", label: "clearly knowledgeable" },
  { id: "soft_positioning", label: "soft positioning" },
];

const GOALS = [
  { id: "support", label: "support / affirm" },
  { id: "add_value", label: "add value" },
  { id: "share_experience", label: "share experience" },
  { id: "clarify", label: "clarify" },
  { id: "soft_visibility", label: "soft visibility" },
];

const CONSTRAINTS = [
  { id: "no_links", label: "no links" },
  { id: "no_cta", label: "no cta" },
  { id: "no_teaching", label: "no teaching" },
  { id: "no_credentials", label: "no credentials" },
  { id: "no_emojis", label: "no emojis" },
];

function ToggleStack({ options, value, onChange }) {
  return (
    <div style={styles.stack}>
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            className={`rr-button rr-choice ${active ? "" : "rr-button--ghost"}`}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function CheckboxStack({ options, values, onToggle }) {
  const set = new Set(values || []);
  return (
    <div style={styles.stack}>
      {options.map((opt) => {
        const active = set.has(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            className={`rr-button rr-choice ${active ? "" : "rr-button--ghost"}`}
            onClick={() => onToggle(opt.id)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export default function PostIntake({ initialValue, onBack, onContinue }) {
  const [form, setForm] = useState(() => ({
    postText: initialValue?.postText || "",
    yourIdea: initialValue?.yourIdea || "",
    goal: initialValue?.goal || "support",
    visibility: initialValue?.visibility || "blend_in",
    constraints: initialValue?.constraints || ["no_links", "no_cta"],
    notes: initialValue?.notes || "",
  }));

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleConstraint(id) {
    setForm((prev) => {
      const next = new Set(prev.constraints || []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...prev, constraints: Array.from(next) };
    });
  }

  function continueNext() {
    onContinue?.(form);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "3rem", alignItems: "center", textAlign: "center" }}>
      <header style={{ display: "flex", flexDirection: "column", gap: "1.25rem", alignItems: "center" }}>
        <h1>post intake</h1>
        <p style={styles.helper}>
          Paste the post you’re responding to, then paste what you were about to say. We’ll translate it into the room.
        </p>
      </header>

      <section style={{ display: "flex", flexDirection: "column", gap: "2rem", width: "100%", alignItems: "center" }}>
        <div style={styles.fieldBlock}>
          <label htmlFor="postText" className="rr-prompt">
            what are you responding to?
          </label>
          <textarea
            id="postText"
            className="rr-field rr-field--textarea"
            style={{ width: "100%", maxWidth: "520px" }}
            value={form.postText}
            placeholder="Paste the group post, mod prompt, thread question..."
            onChange={(e) => update("postText", e.target.value)}
          />
        </div>

        <div style={styles.fieldBlock}>
          <label htmlFor="yourIdea" className="rr-prompt">
            what were you about to reply?
          </label>
          <textarea
            id="yourIdea"
            className="rr-field rr-field--textarea"
            style={{ width: "100%", maxWidth: "520px" }}
            value={form.yourIdea}
            placeholder="Paste your draft reply, or a messy bullet idea..."
            onChange={(e) => update("yourIdea", e.target.value)}
          />
          <p style={styles.helper}>Messy is fine. We’re translating, not inventing.</p>
        </div>

        <div style={styles.fieldBlock}>
          <label className="rr-prompt">what do you want this reply to do?</label>
          <ToggleStack options={GOALS} value={form.goal} onChange={(v) => update("goal", v)} />
        </div>

        <div style={styles.fieldBlock}>
          <label className="rr-prompt">how visible do you want to be?</label>
          <ToggleStack options={VISIBILITY} value={form.visibility} onChange={(v) => update("visibility", v)} />
        </div>

        <div style={styles.fieldBlock}>
          <label className="rr-prompt">constraints</label>
          <CheckboxStack options={CONSTRAINTS} values={form.constraints} onToggle={toggleConstraint} />
          <p style={styles.helper}>These are hard rules the tool will respect.</p>
        </div>

        <div style={styles.fieldBlock}>
          <label htmlFor="notes" className="rr-prompt">
            anything you want to protect?
          </label>
          <textarea
            id="notes"
            className="rr-field rr-field--textarea"
            style={{ width: "100%", maxWidth: "520px" }}
            value={form.notes}
            placeholder='Optional. Ex: "keep it short", "no advice tone", "no personal details"...'
            onChange={(e) => update("notes", e.target.value)}
          />
        </div>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
          <button type="button" onClick={onBack} className="rr-button rr-button--ghost">
            back
          </button>
          <button type="button" onClick={continueNext} className="rr-button">
            continue
          </button>
        </div>
      </section>
    </div>
  );
}