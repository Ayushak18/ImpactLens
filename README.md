# ImpactLens

ImpactLens is a programme intelligence application for NGOs. The current version includes a Next.js starter page, a backend health check and a CSV validation API. CSV analysis and AI insights are planned.

## Local development

Tested with Node.js 22.17.1 and pnpm 12.29.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [ImpactLens](http://localhost:3000) or check [GET /api/health](http://localhost:3000/api/health). A healthy server returns HTTP 200 with `{"status":"ok"}`.

## CSV template

With the development server running, [download the programme CSV](http://localhost:3000/templates/programme-template.csv). It includes three fictional Project Udaan examples from [the sample dataset](src/data/sample-programme.ts).

Replace the example rows with fictional data. Keep all nine headers and use one row per month in `YYYY-MM` format. Enter attendance as a number such as `82` for 82% and expenditure in INR. Leave unavailable numerical values blank. Use `0` only for a recorded zero.

## Validate a CSV

Run this command from the project root while the development server is running.

```sh
curl -i -F "file=@public/templates/programme-template.csv" http://localhost:3000/api/programme/validate
```

Send one CSV in the multipart field `file`. The file limit is 1,048,576 bytes and the record limit is 1,000 months. A successful response includes chronologically sorted records and any warnings. Blocking errors return an empty records array.

## Environment

No credentials are required to run the current version. The future Groq integration will use `GROQ_API_KEY` for server-side authentication and `GROQ_MODEL` for model selection. Keep values in the ignored `.env.local` file. Leave the placeholders in `.env.example` empty.

## Verification

Run `pnpm test` for a single Vitest run or `pnpm test:watch` to rerun tests as files change. Press `q` to exit watch mode. These unit tests run without the Next.js server.

Other checks

```sh
pnpm lint
pnpm exec next typegen
pnpm exec tsc --noEmit
pnpm build
```

Run `pnpm start` after a successful production build.
