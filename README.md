# ImpactLens

ImpactLens is a programme intelligence application for NGOs. The current version includes a Next.js starter page and a backend health check. CSV analysis and AI insights are planned.

## Local development

Tested with Node.js 22.17.1 and pnpm 12.29.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [ImpactLens](http://localhost:3000) or check [GET /api/health](http://localhost:3000/api/health). A healthy server returns HTTP 200 with `{"status":"ok"}`.

## Environment

No credentials are required to run the current version. The future Groq integration will use `GROQ_API_KEY` for server-side authentication and `GROQ_MODEL` for model selection. Keep values in the ignored `.env.local` file. Leave the placeholders in `.env.example` empty.

## Verification

```sh
pnpm lint
pnpm exec next typegen
pnpm exec tsc --noEmit
pnpm build
```

Run `pnpm start` after a successful production build.
