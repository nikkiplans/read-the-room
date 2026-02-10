import { useEffect, useState } from "react";
import mockAnalyze, { mockAnalyzeAsync } from "../lib/mockAnalyze";
import { copyToClipboard } from "../lib/clipboard";

const RED = "var(--red, #b10000)";
const OFFWHITE = "rgba(0,0,0,0.02)";

const styles = {
  page: {
    display: "flex",
    flexDirection: "column",
    gap: "3rem",
    alignItems: "center",
    textAlign: "center",
  },

  header: {
    display: "flex",
    flexDirection: "column",
    gap: "1.1rem",
    alignItems: "center",
  },

  helper: {
    maxWidth: "520px",
    fontSize: "0.9rem",
    margin: 0,
  },

  // Snapshot block
  snapshot: {
    width: "100%",
    maxWidth: "520px",
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    alignItems: "center",
  },

  snapshotBox: {
    width: "100%",
    borderRadius: "18px",
    padding: "1.1rem 1.1rem",
    background: OFFWHITE,
    border: `1px solid ${RED}`,
    display: "flex",
    flexDirection: "column",
    gap: "0.9rem",
    textAlign: "center",
  },

  snapshotRow: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
    alignItems: "center",
  },

  capsule: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0.3rem 0.55rem",
    borderRadius: "999px",
    background: RED,
    color: "var(--white, #fff)",
    fontSize: "0.65rem",
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    lineHeight: 1,
    whiteSpace: "nowrap",
  },

  snapshotText: {
    margin: 0,
    lineHeight: 1.55,
    fontSize: "0.95rem",
    maxWidth: "480px",
  },

  // Post detail
  postBlock: {
    width: "100%",
    maxWidth: "520px",
    display: "flex",
    flexDirection: "column",
    gap: "0.8rem",
    alignItems: "center",
  },

  postBox: {
    width: "100%",
    borderRadius: "18px",
    padding: "1.1rem 1.1rem",
    background: OFFWHITE,
    border: `1px solid ${RED}`,
    lineHeight: 1.5,
    textAlign: "left",
    fontSize: "0.95rem",
  },

  // Engagement rank
  engagementBlock: {
    width: "100%",
    maxWidth: "520px",
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
    alignItems: "center",
  },

  rankList: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    display: "flex",
    flexDirection: "column",
    gap: "0.4rem",
    width: "100%",
  },

  rankItem: {
    width: "100%",
    borderRadius: "14px",
    padding: "0.75rem 0.9rem",
    border: `1px solid ${RED}`,
    textAlign: "left",
    fontSize: "0.95rem",
    background: "white",
  },

  // Guidance box
  guidance: {
    width: "100%",
    maxWidth: "520px",
    borderRadius: "18px",
    padding: "1.1rem 1.1rem",
    background: OFFWHITE,
    border: `1px solid ${RED}`,
    lineHeight: 1.5,
    textAlign: "left",
    fontSize: "0.95rem",
  },

  // Reply boxes
  replyBlock: {
    width: "100%",
    maxWidth: "520px",
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    alignItems: "center",
  },

  replyBox: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
  },

  replyTextarea: {
    width: "100%",
    minHeight: "130px",
    borderRadius: "16px",
    border: `1px solid ${RED}`,
    padding: "0.85rem",
    fontFamily: "inherit",
    fontSize: "0.95rem",
    lineHeight: 1.5,
  },

  actionsRow: {
    display: "flex",
    gap: "0.75rem",
    flexWrap: "wrap",
    justifyContent: "center",
  },

  dividerSpace: { height: "0.35rem" },
};

function uniqueList(list = []) {
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const key = String(item || "").trim();
    if (!key) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export default function Results({ groupProfile, postIntake, onBack, onStartOver }) {
  const [demo, setDemo] = useState(() => mockAnalyze(groupProfile, postIntake));
  const [startKey, setStartKey] = useState(0);

  // Local editable textareas
  const [groupSafeText, setGroupSafeText] = useState(demo?.replies?.groupSafe || "");
  const [toneAdjustedText, setToneAdjustedText] = useState(demo?.replies?.toneAdjusted || "");

  // If RAD says we should not reply, allow user to override and generate anyway
  const [forceGenerate, setForceGenerate] = useState(false);

  useEffect(() => {
    let isActive = true;

    Promise.resolve().then(() => {
      if (!isActive) return;
      setForceGenerate(false);
      setDemo(mockAnalyze(groupProfile, postIntake));
      setStartKey((k) => k + 1);
    });

    (async () => {
      try {
        const next = await mockAnalyzeAsync(groupProfile, postIntake);
        if (isActive) setDemo(next);
      } catch {
        // Keep sync fallback
      }
    })();

    return () => {
      isActive = false;
    };
  }, [groupProfile, postIntake]);

  const shouldShowReplies =
    ["reply_normal", "reply_short"].includes(demo?.responseGuidance?.action) || forceGenerate;

  useEffect(() => {
    Promise.resolve().then(() => {
      if (shouldShowReplies) {
        setGroupSafeText(demo?.replies?.groupSafe || "");
        setToneAdjustedText(demo?.replies?.toneAdjusted || "");
      } else {
        setGroupSafeText("");
        setToneAdjustedText("");
      }
    });
  }, [demo, shouldShowReplies, startKey]);

  const engagementRanked = uniqueList(demo?.engagementRanked || []);

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <h1>results</h1>
        <p style={styles.helper}>Designed for the room you described — not for engagement metrics.</p>
      </header>

      {/* Snapshot */}
      <section style={styles.snapshot}>
        <h2>room snapshot</h2>
        <div style={styles.snapshotBox}>
          <div style={styles.snapshotRow}>
            <span style={styles.capsule}>room vibe</span>
            <p style={styles.snapshotText}>{demo?.roomLabel || "Room vibe unavailable."}</p>
          </div>
          <div style={styles.snapshotRow}>
            <span style={styles.capsule}>tuned for</span>
            <p style={styles.snapshotText}>{demo?.roomWhy || ""}</p>
          </div>
        </div>
      </section>

      {/* Post detail */}
      <section style={styles.postBlock}>
        <h2>post context</h2>
        <div style={styles.postBox}>{postIntake?.postText || "No post text provided."}</div>
      </section>

      {/* Risk + engagement */}
      <section style={styles.engagementBlock}>
        <h2>engagement context</h2>
        <div style={styles.guidance}>{demo?.riskLevel || ""}</div>
        <ul style={styles.rankList}>
          {engagementRanked.map((item) => (
            <li key={item} style={styles.rankItem}>
              {item}
            </li>
          ))}
        </ul>
      </section>

      {/* Guidance */}
      <section style={styles.engagementBlock}>
        <h2>best posture</h2>
        <div style={styles.guidance}>{demo?.posture || ""}</div>
        {demo?.microGuidance && <div style={styles.guidance}>{demo.microGuidance}</div>}
      </section>

      {/* Replies */}
      <section style={styles.replyBlock}>
        <h2>reply options</h2>

        {!shouldShowReplies && (
          <div style={styles.guidance}>
            This engine recommends not responding to this post right now. You can still override and generate.
          </div>
        )}

        {!shouldShowReplies && (
          <div style={styles.actionsRow}>
            <button type="button" className="rr-button" onClick={() => setForceGenerate(true)}>
              generate anyway
            </button>
          </div>
        )}

        {shouldShowReplies && (
          <>
            <div style={styles.replyBox}>
              <h3>group-safe reply</h3>
              <textarea
                className="rr-field rr-field--textarea"
                style={styles.replyTextarea}
                value={groupSafeText}
                onChange={(e) => setGroupSafeText(e.target.value)}
              />
              <div style={styles.actionsRow}>
                <button type="button" className="rr-button" onClick={() => copyToClipboard(groupSafeText)}>
                  copy reply
                </button>
              </div>
            </div>

            <div style={styles.replyBox}>
              <h3>tone-adjusted reply</h3>
              <textarea
                className="rr-field rr-field--textarea"
                style={styles.replyTextarea}
                value={toneAdjustedText}
                onChange={(e) => setToneAdjustedText(e.target.value)}
              />
              <div style={styles.actionsRow}>
                <button type="button" className="rr-button" onClick={() => copyToClipboard(toneAdjustedText)}>
                  copy reply
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <div style={styles.actionsRow}>
        <button type="button" className="rr-button" onClick={onBack}>
          back
        </button>
        <button type="button" className="rr-button rr-button--ghost" onClick={onStartOver}>
          start over
        </button>
      </div>
    </div>
  );
}
