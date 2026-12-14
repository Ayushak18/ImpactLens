# ImpactLens

ImpactLens helps NGO teams review monthly education programme data. Upload a CSV to see what changed in attendance, reading scores, staffing and spending. Add field observations if you want optional AI suggestions about what to investigate next.

**[Try the live app](https://impact-lens-silk.vercel.app)** · [Download the sample CSV](https://impact-lens-silk.vercel.app/templates/programme-template.csv) · [Run locally](#run-locally)

## Try the dashboard without an API key

1. Open the [live app](https://impact-lens-silk.vercel.app) and select **Try sample data**.
2. Leave **Groq API key** blank and select **Generate analysis**.
3. Under **Monthly performance**, choose **Assessment coverage**. Open **View reported values** to see the monthly figures.

In the fictional Project Udaan example, the team assessed **195 children in November**, up from **180 in September**. Yet coverage fell from **90% to 75%** because enrolment grew faster. The team reached more children, but the reading scores now represent a smaller share of the programme. Open **Data gaps and limitations** to see what conclusions the data supports.

## Use your own fictional CSV

Use fictional data only. Leave out names and other personal details about beneficiaries.

1. Enter the organisation, programme name, objective and beneficiaries.
2. Replace the rows in the [CSV template](public/templates/programme-template.csv). Keep all nine headers and use one row per month.
3. Upload the file under **Monthly data**. Fix any errors and upload again. Warnings let you continue with partial results.
4. Optionally add field observations, then select **Generate analysis**.

| CSV fields | What to enter |
| --- | --- |
| `month` | A unique reporting month in `YYYY-MM` format |
| `enrolled`, `assessed`, `teachers` | Whole numbers of zero or more. Assessed children cannot exceed enrolment. |
| `sessions_planned`, `sessions_conducted` | Whole numbers of zero or more. Extra sessions trigger a warning. |
| `attendance`, `reading_score` | A number from 0 to 100. Enter 82% attendance as `82`. |
| `expenditure` | Monthly spending in INR, such as `80000` |

**Leave unknown numbers blank.** Enter `0` only for a measured zero. A missing month or expense makes the period spending total unavailable. A trend requires at least three consecutive months with complete values for that metric.

The upload limit is 1 MiB and 1,000 monthly records. Organisation and programme names allow 150 characters each. The objective and beneficiaries fields allow 500 each.

## Optional AI insights

The dashboard works without AI. To request insights, enter [your own Groq API key](https://console.groq.com/keys) before generating the analysis. You can add up to 2,000 characters of field observations. Separate notes with a blank line.

- **What gets shared?** The ImpactLens server uses your key to send Groq the programme details, calculated summary and notes. This consumes your Groq quota. Use a deployment you trust.
- **What happens to the key?** The field clears on submission. The app keeps the key in memory for the request and any available retry. It does not save the key in browser storage or a database.
- **What if AI fails?** Your dashboard stays available. Use **Retry AI insights** for temporary failures or **Edit inputs** to replace a rejected key.

Expand **Supporting evidence** to check each finding. AI can suggest unsupported explanations, and automated checks can reject valid wording. Review the original records before acting on a recommendation.

## Run locally

Use Node.js 22 and pnpm 12.29.0. One Next.js process serves the interface and the API. No database or environment file is required.

```sh
git clone https://github.com/Ayushak18/ImpactLens.git
cd ImpactLens
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). If you already have a local checkout, run the last two commands from its root.

## Developer reference

ImpactLens uses Next.js App Router and TypeScript. Papa Parse reads CSVs, Zod validates inputs, and TypeScript calculates the eight dashboard metrics. Recharts displays trends. The optional Groq integration checks the response structure, citations and selected numerical claims before displaying insights.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Check that the server responds with `{"status":"ok"}`. |
| `POST /api/programme/validate` | Upload one CSV as multipart field `file`. Returns sorted records and warnings. |
| `POST /api/programme/analyze` | Send `programme` and validated `records` as JSON. Returns metrics, alerts and data gaps. |
| `POST /api/programme/insights` | Send the same JSON with optional `fieldObservations` and an `Authorization: Bearer <visitor-key>` header. Returns insights, recommendations and cited evidence. |

<details>
<summary>Try the local API</summary>

With the development server running, open a second terminal in the project root.

```sh
curl -F "file=@public/templates/programme-template.csv" http://localhost:3000/api/programme/validate
```

This single-month example returns current values without a trend.

```sh
curl http://localhost:3000/api/programme/analyze \
  -H 'Content-Type: application/json' --data-binary @- <<'JSON'
{
  "programme": {
    "organisation": "Project Udaan",
    "name": "After-school Reading Programme",
    "objective": "Improve reading skills",
    "beneficiaries": "Children enrolled in learning centres"
  },
  "records": [{
    "month": "2026-09", "enrolled": 200, "attendance": 82,
    "sessions_planned": 90, "sessions_conducted": 85, "reading_score": 46,
    "assessed": 180, "teachers": 10, "expenditure": 80000
  }]
}
JSON
```

For input errors, inspect the `errors` array. CSV row numbers refer to the original file. JSON error paths use zero-based indexes. The insights endpoint returns HTTP 401 for missing or rejected credentials and HTTP 429 with `Retry-After` for rate limits.

</details>

<details>
<summary>Run tests and build for production</summary>

The default test suite mocks Groq and uses no API quota.

```sh
pnpm test
pnpm lint
pnpm exec next typegen
pnpm exec tsc --noEmit
pnpm build
pnpm start
```

For watch mode, use `pnpm test:watch`. For an optional live check, supply `GROQ_TEST_KEY` through a temporary test process environment. These commands consume Groq quota. Run them separately.

```sh
RUN_GROQ_SMOKE=1 pnpm exec vitest run src/features/ai/server/groq-client.test.ts
RUN_GROQ_PROMPT=1 pnpm exec vitest run src/features/ai/prompts/system-prompt.test.ts --reporter=verbose
RUN_GROQ_SERVICE=1 pnpm exec vitest run src/features/ai/server/generate-programme-insights.test.ts -t 'checks live structured analysis'
```

</details>

<details>
<summary>Deploy on Vercel</summary>

Import the repository as a Next.js project from the repository root. Use the pnpm version pinned in `package.json` and `pnpm build`. After deployment, check `/api/health` and run the sample workflow.

The default model is `openai/gpt-oss-120b`. To change it, set `GROQ_MODEL` in the target environment and redeploy. Do not configure a shared Groq key. Use HTTPS and keep authorization headers out of logs.

The app limits each key and model to 30 attempts per minute per server process, including retries. This does not enforce a shared daily or token budget. Configure request limits on the hosting platform, including body size limits before parsing.

</details>
