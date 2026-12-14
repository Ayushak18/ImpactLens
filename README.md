# ImpactLens

ImpactLens is a programme intelligence application for NGOs. The Next.js app includes CSV validation, a numerical dashboard and an optional AI insights API. The dashboard loads numerical results first, then requests AI insights.

## Local development

Tested with Node.js 22.17.1 and pnpm 12.29.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [ImpactLens](http://localhost:3000) or check [GET /api/health](http://localhost:3000/api/health). A healthy server returns HTTP 200 with `{"status":"ok"}`.

Choose **Try sample data** and then **Generate analysis** to explore three
months of fictional data. The dashboard includes monthly charts, review
alerts and data limitations. For optional AI insights, enter your own [Groq key](https://console.groq.com/keys)
before generating the analysis. Expand **Supporting evidence** to check the sources behind each finding.

## CSV template

With the development server running, [download the programme CSV](http://localhost:3000/templates/programme-template.csv). It includes three fictional Project Udaan examples from [the sample dataset](src/data/sample-programme.ts).

Replace the example rows with fictional data. Keep all nine headers and use one row per month in `YYYY-MM` format. Enter attendance as a number such as `82` for 82% and expenditure in INR. Leave unavailable numerical values blank. Use `0` only for a recorded zero.

## Validate a CSV

Run this command from the project root while the development server is running.

```sh
curl -i -F "file=@public/templates/programme-template.csv" http://localhost:3000/api/programme/validate
```

Send one CSV in the multipart field `file`. The file limit is 1,048,576 bytes and the record limit is 1,000 months. A successful response includes chronologically sorted records and any warnings. Blocking errors return an empty records array.

## Analyse programme records

Send a JSON object to `POST /api/programme/analyze` with `programme` and the
`records` array returned by successful CSV validation. Use only fictional data.
Organisation and programme names accept up to 150 characters each. The
objective and beneficiaries fields accept up to 500 each.
For example, run this single-month request from a terminal.

```sh
curl -i http://localhost:3000/api/programme/analyze \
  -H 'Content-Type: application/json' \
  --data-binary @- <<'JSON'
{
  "programme": {
    "organisation": "Project Udaan",
    "name": "After-school Reading Programme",
    "objective": "Improve children's reading abilities",
    "beneficiaries": "Children enrolled in learning centres"
  },
  "records": [
    {
      "month": "2026-09", "enrolled": 200, "attendance": 82,
      "sessions_planned": 90, "sessions_conducted": 85,
      "reading_score": 46, "assessed": 180, "teachers": 10, "expenditure": 80000
    }
  ]
}
JSON
```

The server revalidates 1–1,000 records, sorts them by month and recomputes
the summary and warnings. HTTP 200 returns `success`, `programme` and `summary`.
One month supports current values only. Trend detection requires at least
three consecutive months with complete values for the metric.

Malformed JSON returns 400, unsupported content types return 415 and invalid
data returns 422. Failures include `success: false` and an `errors` array.
Error paths use zero-based JSON indexes. Warning rows use one-based positions
in the submitted array before sorting. Keep the CSV validation response for
original file row numbers.

## Generate programme insights

With the optional key field blank, the app skips AI entirely. With a key,
the app requests insights after numerical analysis. Each request to
`POST /api/programme/insights` requires an `Authorization: Bearer <visitor-key>`
header and the same JSON as the analysis example. Keep the key out of the
JSON, programme fields, notes and URL. Missing or rejected credentials return
HTTP 401. Choose **Edit inputs** to enter a replacement key.
The optional `fieldObservations` string accepts up to 2,000 characters.
Separate notes with blank lines. Use fictional data only. This endpoint sends
programme details, calculated facts and field observations to Groq and can
consume paid quota. The server ignores submitted summaries and recalculates
facts from the records.

HTTP 200 returns `success: true`, `result` and `evidence`. The result includes
`executive_summary`, `insights`, `recommendations` and `data_gaps`. Evidence
is an array of original cited sources with `type` and `data`. Match references
using `data.id`. Retain the complete numerical analysis separately.

Failures return `success: false` and `errors`. Input errors follow the same
400, 415 and 422 statuses as analysis. HTTP 429 includes `Retry-After` and
`retryAfterSeconds`. Invalid provider output or references return 502,
unavailable AI returns 503, timeouts return 504 and unexpected errors return
500. Keep numerical results available in all of these cases.

## Environment

ImpactLens has no shared Groq credential. Leave keys out of server configuration.
The visitor's key passes through the ImpactLens server to authenticate the
Groq request. Use a trusted HTTPS deployment. The app clears the input on
submission and retains a key in memory for a retryable failure until retry,
editing or reload. It does not persist keys in browser storage or a database.
Keep authorization headers out of proxy logs and analytics.

The optional server variable `GROQ_MODEL` defaults to `openai/gpt-oss-120b`.
The insights service uses a 15-second timeout per attempt and retries a
connection failure or server error once. It returns timeouts and rate limits
without an automatic retry.

Each server process allows up to 30 attempts per key and model in a rolling
60-second window. A temporary keyed fingerprint separates quota windows.
A Groq 429 pauses that key and model locally for the provider's Retry-After
period, or 60 seconds if absent. Groq may enforce additional shared quotas.

## Optional live checks

The regular suite uses mocks. Only for the opt-in commands below, supply
`GROQ_TEST_KEY` through a temporary test process environment. Do not put it
in a file or the command line. The running app never reads this variable.
The smoke check sends one synthetic request and may consume paid quota.

```sh
RUN_GROQ_SMOKE=1 node node_modules/vitest/vitest.mjs run src/features/ai/server/groq-client.test.ts
```

To evaluate the system prompt, run the opt-in command below. It sends four
fictional scenarios to Groq, spaced apart to reduce rate limiting. The calls
may use paid quota. Review the summaries and citations alongside test results.
Valid evidence IDs alone cannot establish that an interpretation is correct.

```sh
RUN_GROQ_PROMPT=1 node node_modules/vitest/vitest.mjs run src/features/ai/prompts/system-prompt.test.ts --reporter=verbose
```

The optional service check sends a fictional Project Udaan analysis to Groq
and checks its structure with Zod and its references against the original
analysis. An unknown citation rejects the whole result without a retry.
The original data gaps remain independent of any AI explanations.
The check uses API quota and can
retry once during a transient outage. Run it separately from the prompt tests.

```sh
RUN_GROQ_SERVICE=1 node node_modules/vitest/vitest.mjs run src/features/ai/server/generate-programme-insights.test.ts -t 'checks live structured analysis'
```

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

## Deploy on Vercel

Import the GitHub repository as a Next.js project from the repository root.
Use the pnpm version pinned in `package.json` and the `pnpm build` command.
The dashboard and API routes run in the same deployment.

No server API key is required. To override the model, set `GROQ_MODEL`
in the intended [Vercel environment](https://vercel.com/docs/deployments/environments) and
redeploy after changing its variables. Check `/api/health`, sample analysis
and CSV uploads on the deployed URL.

## Known limitations

- Use fictional data only. The app has no sign-in. The local request counter
  does not enforce a shared token or daily budget across server instances.
  Configure deployment-level request limits before enabling public AI access.
- File and field limits apply after request parsing. Verify overall request
  size limits on the hosting platform.
- AI validation can reject a correctly formatted spending range or miss
  unsupported interpretations, including cost inferences. Review findings
  against the original records before making programme decisions.
