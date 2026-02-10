// Async AI provider wiring for RAD v2.
// Uses Vite env variables for client-side configuration.

const PROVIDER = (import.meta?.env?.VITE_AI_PROVIDER || "none").toLowerCase();
const PROXY_URL = "/api/rad";

export async function classifyWithAI({ groupProfile, postIntake }) {
  if (PROVIDER === "none") {
    return { ok: false, reason: "AI provider is disabled (VITE_AI_PROVIDER=none)." };
  }

  const response = await fetch(PROXY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: PROVIDER, groupProfile, postIntake }),
  });

  if (!response.ok) {
    return { ok: false, reason: `AI proxy error: ${response.status}` };
  }

  const data = await response.json();
  if (!data?.ok) {
    return { ok: false, reason: data?.reason || "AI proxy error." };
  }

  return { ok: true, result: data.result };
}

export function getProviderStatus() {
  return { provider: PROVIDER };
}
