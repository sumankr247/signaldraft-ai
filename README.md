# SignalDraft AI

A research workspace for the Zamp AI Solutions Analyst case study. Enter a prospect and your offer, follow the public evidence through scoring, then review and copy a personalised email. A run can also finish with an explanation of why the evidence fell short.

## Run locally

Use Node.js 24 and a running MongoDB instance, either local or Atlas. From the repository root:

```sh
npm ci
test -f .env || cp .env.example .env
```

Set the following values in `.env`. Generate a workspace key with `openssl rand -hex 24`. Keep the resulting file private. Quote local dotenv values that contain comment characters.

| Setting | Purpose |
| --- | --- |
| `MONGODB_URI` | Database URI with a database name. The example points to local MongoDB on port 27017. |
| `DEMO_ACCESS_KEY` | Shared workspace key, at least 16 characters. Enter it in the dashboard’s unlock dialog. The browser keeps it for the tab session. |
| `TAVILY_API_KEY` | Server credential for Tavily Search. |
| `LLM_PROVIDER` | Defaults to `groq`. Select `openai` explicitly to use the original provider. |
| `GROQ_API_KEY` | Required in Groq mode. Keep it exclusively on the server. |
| `LLM_MODEL` | Defaults to `openai/gpt-oss-120b` on Groq or `gpt-4o-mini` on OpenAI. The requested model must support strict JSON Schema. |
| `LLM_BASE_URL` | Defaults to the selected service’s official URL. Groq uses `https://api.groq.com/openai/v1`, OpenAI uses `https://api.openai.com/v1`. |
| `OPENAI_API_KEY` | Required only in OpenAI mode. The legacy `OPENAI_MODEL` setting is supported in that mode when `LLM_MODEL` is absent. |
| `PORT` | Defaults to 3000. Render supplies its own port. |

```sh
npm run build
npm start
```

Open [the local workspace](http://localhost:3000). Unlock the dashboard, select **New research run**, and enter a real prospect. Inspect the timeline, source passages, identity decision and score. Save any changes before approving. Copy becomes available for the approved revision. Editing an approved draft reopens review.

For development, run `npm run dev:api` and `npm run dev` in separate terminals. Open the local URL printed by Vite. It proxies API requests to Express.

## Architecture

One Express process serves the API, the compiled React application and a bounded in-process worker queue. One MongoDB collection, `researchruns`, stores each brief, ordered stages, query provenance, source excerpts, extraction output, identity assessment, candidate scores, selected signal, draft revision, review state, provider call metadata and errors. The public detail route omits private worker state and raw model extraction.

| Service | Responsibility |
| --- | --- |
| `researchService` | Build four deterministic queries spanning person/company identity, first-party leadership, company initiatives and external news. Search Tavily with four results per query. Deduplicate canonical URLs, preserving original links and query references. Derive stable IDs from SHA-256. Prioritise identity corroboration and relevant first-party initiatives, collapse localised copies, and pass up to six windows of 1,150 characters to extraction. |
| `signalService` | Use a strict provider JSON schema and validate the result with Zod. Select numbered literal passages and keep inferred opportunities separate. Check the employer, full name and current role, source IDs, verbatim quotes and publication dates. |
| `scoringService` | Apply the weighted policy and evidence gates in plain JavaScript. Retain rejected candidates and reasons. |
| `outreachService` | Give the second structured-output call the prospect brief and one eligible signal. Constrain the model’s composition choices, validate the seller topic against the brief and assemble the subject and body using a short phrase validated against the exact passage and the supplied product description. Attach the verified source ID on the server. |
| `workflowService` | Create the persistent run before returning its ID. Save real transitions and outputs, enforce worker ownership and record terminal outcomes. |

The UI polls the selected run every two seconds until it reaches a terminal state. The dashboard fetches aggregate counts and paginated records every six seconds. Locked and loading screens use dashes until counts are available. All outbound email handling is manual.

## Evidence and scoring policy

Product and role relevance are model estimates from 0 to 100. Source credibility and recency are deterministic. The total is `0.35 × product + 0.25 × role + 0.25 × credibility + 0.15 × recency`. Compare the unrounded value with **70**.

| Component | Policy |
| --- | --- |
| Product relevance · 35% | Direct connection between the verified development and the seller’s offer. |
| Role relevance · 25% | How directly the development relates to the prospect’s responsibilities. |
| Source credibility · 25% | 100 for the supplied company domain or its subdomains. 85 for the maintained list of SEC, Companies House, Reuters and AP domains. 50 for other public sources. |
| Recency · 15% | 100 for 0–90 days, 75 for 91–180, 40 for 181–365 and 0 for unknown dates. More than 365 days old or in the future makes a signal ineligible. Ages use UTC calendar days. |

The identity check accepts a literal, attributable name and role in prose or an adjacent staff-card heading. It recognises common executive abbreviations, compound titles and legal company suffixes. An official leadership listing can supply the employer context. A third-party passage must state the employment relationship. Separately cited components of a compound title must each name the person and employer, with the same source or official publisher connecting the evidence. Missing evidence produces an unconfirmed decision. Conflicting current evidence or unresolved namesakes block drafting as ambiguous.

Two of the initial six source slots prioritise name-bearing excerpts. The search keeps windows around name and role mentions before truncation. When identity verification fails, one additional domain-restricted Tavily query can supply up to three dedicated excerpts. When the search returns only product material, the verifier can read the employer homepage and up to two directory links actually published there via Tavily Extract. It accepts an exact named staff card or attributable citations from the identity-only model review. A cited conflict still blocks drafting. Fallback excerpts are stored separately so a second retrieval of the same URL cannot alter the original evidence for a business signal. The run detail shows the decision, literal citations and source links. An external signal’s quote must name the company. Each fact must be a verbatim excerpt of its matching quote, allowing Unicode normalisation and whitespace differences.

Tavily publication metadata takes precedence. An explicitly labelled ISO publication date in the retrieved text can supply a missing date. Unknown dates remain null. An unsupported model date excludes the candidate. The system never substitutes the search time. A rejected candidate cannot win irrespective of its score. Ties among eligible signals use source ID, then quote text.

## Reliability and access

- Two workflows execute concurrently. At most eight are admitted, including queued and currently admitting requests.
- The browser supplies a UUID idempotency key. Retrying the same submission reuses its run. MongoDB enforces uniqueness, including concurrent submissions.
- Tavily requests time out after 18 seconds and model requests after 60 seconds. The transport uses exponential backoff with at most two attempts, honours Retry-After and ends the run when the requested delay exceeds 20 seconds. Network failures, HTTP 408, 429 and server errors get at most one retry per request. Provider refusal, malformed output and search failure produce explicit failed runs. An empty result or failed research gate produces a stopped run.
- The research policy requires all four queries to complete. This avoids treating a partial search as complete identity research. A fully successful run usually makes four search calls and two model calls.
- Graceful shutdown interrupts this process’s unfinished work. After abrupt loss, a 90-second lease and 20-second sweep identify abandoned work. A subsequent server must be running for cleanup to occur. Terminal writes require matching ownership. Recovery preserves prior stages and lets the reviewer start a fresh run explicitly.
- API access uses a server-side shared key, a bounded JSON body and per-IP rate limits of 180 protected requests per minute and 10 create attempts per 10 minutes. The health endpoint is public. A shared demo key gives access to the entire workspace.
- The app sends the search queries to Tavily, and the prospect brief plus selected excerpts to the configured LLM provider. Retrieved text and user fields are untrusted data. Provider endpoints are fixed. The server does not fetch user-supplied website URLs directly.
- Edits and approvals compare the expected draft revision in an atomic database update. A stale write returns HTTP 409.

## API

Send `Authorization: Bearer <workspace-key>` on the protected routes and `Content-Type: application/json` on requests with JSON bodies.

| Method and path | Request and response |
| --- | --- |
| `POST /api/runs` | Body with `name`, `title`, `company`, `website`, `product`. Optional UUID `Idempotency-Key` header. Returns HTTP 202 with `id`, `status` and a Location header. |
| `GET /api/runs?page=1` | Newest first, 10 per page. Returns `runs`, `total`, `page` and `pageSize`. |
| `GET /api/runs/:id` | Run detail and evidence. Poll while queued or running. |
| `PATCH /api/runs/:id/draft` | Body with `subject`, `body`, `revision`. Returns the updated run. |
| `POST /api/runs/:id/approve` | Body with `revision`. Returns the approved run. |
| `GET /api/stats` | Database-derived counts for total runs, active runs, drafts pending review, approved drafts, insufficient evidence, failures and interruptions. |
| `GET /api/health` | Public database connection readiness, HTTP 200 or 503. |

## Tests and verification

```sh
npm test
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
```

The first command runs the policy and provider-contract tests. The second also starts an HTTP test server and exercises the workflow against a real MongoDB instance. The suite creates a uniquely named test database and drops it on teardown. The test database user needs permission to create and remove that database. Fixtures and the mocked provider transport live under `tests/`. Production always uses the real provider endpoints.

The Phase 2 suite passed 32 tests with a real MongoDB server and deterministic provider fixtures. Production verification used actual Tavily and Groq calls. The report includes every live attempt, original drafts, audit findings and the browser review results. [Live integration report](LIVE_INTEGRATION_REPORT.md)

Both model calls use strict Chat Completions structured outputs. Groq GPT-OSS uses low reasoning effort. Extraction has a 2,300 completion-token cap and composition has a 550-token cap. Only final answer content enters validation. Per-call token usage and returned model IDs are recorded when supplied. Relevance numbers are business heuristics and carry no probabilistic confidence interpretation.

## Deploy to Render

1. Push this repository to a supported Git host. In Render create a Blueprint from its `render.yaml`, which defines one Node web service on the free plan.
2. Create an Atlas database user with access to the application database. Set `MONGODB_URI` to the Atlas connection string, including the database name. Allow the Render service’s outbound IP ranges in Atlas Network Access. For the hosting provider’s network setup, see [Render’s Atlas instructions](https://render.com/docs/connect-to-mongodb-atlas).
3. Enter `TAVILY_API_KEY`, `GROQ_API_KEY` and `DEMO_ACCESS_KEY` as private Render environment variables. The blueprint selects Node 24 and Groq and `openai/gpt-oss-120b`.
4. Deploy. The build command is `npm ci --include=dev && npm run build`. The start command is `npm start`. Express serves the frontend, API and deep links on the same origin. Check `/api/health`, then unlock the workspace and submit a real prospect to verify provider access.
5. For acceptance, compare the selected fact to its linked passage, inspect the component scores and verify the approval revision. A well-explained stop is a valid research result.

For a manually configured service, use the same environment variables, commands and health path. [Render Express deployment guide](https://render.com/docs/deploy-node-express-app)

## MVP limits

The service is designed for one shared demo workspace and one server instance. The in-process queue and IP limits suit a case study. Interrupted runs require a new submission. Search coverage depends on publicly indexed passages, and strict company/name checks may reject valid aliases. A domain credibility score is a transparent heuristic. A matching quote proves that the passage was retrieved, while its interpretation and the generated email still need human review.

Integration references include [Groq structured outputs](https://console.groq.com/docs/structured-outputs), [Tavily Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search) · [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat).

The [interview demo guide](DEMO_GUIDE.md) includes the Phase 3 live runs, side-by-side outreach comparison and deployment checks.
