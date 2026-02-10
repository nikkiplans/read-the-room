# Deployment Notes (v1)

This app is Vite + React and is compatible with Vercel and Netlify.

## Build
- Install: `npm install`
- Build: `npm run build`
- Preview: `npm run preview`

## AI Provider Toggle
RAD v2 supports environment-based AI classification:
- `VITE_AI_PROVIDER=none` (default)
- `VITE_AI_PROVIDER=openai`
- `VITE_AI_PROVIDER=gemini`

If AI is disabled or unavailable, the app uses deterministic fallback.

### OpenAI
- `VITE_OPENAI_API_KEY`
- `VITE_OPENAI_MODEL` (default: `gpt-4o-mini`)

### Gemini
- `VITE_GEMINI_API_KEY`
- `VITE_GEMINI_MODEL` (default: `gemini-1.5-flash`)

## Notes
- No server required; requests are made client-side when AI is enabled.
- For production, configure environment variables in the host (Vercel/Netlify).
