# SignalDraft AI live integration report

**30 November 2026 · Local production build · Groq and Tavily**

The final Atlassian run produced an evidence-backed draft in 3.638 seconds. Its winning passage scored 79.7/100. A reviewer edited, approved and copied the draft, then edited it again. MongoDB retained the new revision and returned it to pending review. The application is running at [localhost:3000](http://localhost:3000/).

## Results and interview demo

All 12 application runs are included below. Four generated drafts, seven stopped and one failed. These include development iterations, deliberately weak inputs and repeated tests of the same brief. They are unsuitable for estimating a population success rate.

| Attempt | Prospect | Result | Candidates / eligible | Seconds | Reported LLM tokens |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | [John Rettig](http://localhost:3000/runs/6b0da1360eeade31db7b9b89) | stopped | 3 / 0 | 7.319 | 2724 |
| 2 | [Avani Prabhakar](http://localhost:3000/runs/6b0da13e0eeade31db7b9ba1) | stopped | 3 / 0 | 7.109 | 3162 |
| 3 | [Unlisted Research Contact](http://localhost:3000/runs/6b0da1b40eeade31db7b9bbd) | stopped | 0 / 0 | 4.195 | 2140 |
| 4 | [J. Rettig](http://localhost:3000/runs/6b0da1b90eeade31db7b9bd0) | stopped | 0 / 0 | 9.961 | 2242 |
| 5 | [Avani Prabhakar](http://localhost:3000/runs/6b0da1c40eeade31db7b9be9) | failed | 0 / 0 | 7.880 | unreported |
| 6 | [Michelle Zatlyn](http://localhost:3000/runs/6b0da583ee5dad2fba8e91fc) | completed | 3 / 1 | 9.493 | 3625 |
| 7 | [John Rettig](http://localhost:3000/runs/6b0da66dee5dad2fba8e921e) | stopped | 3 / 0 | 8.509 | 3043 |
| 8 | [Avani Prabhakar](http://localhost:3000/runs/6b0da676ee5dad2fba8e9235) | completed | 3 / 2 | 7.372 | 3879 |
| 9 | [Avani Prabhakar](http://localhost:3000/runs/6b0da67dee5dad2fba8e924d) | stopped | 0 / 0 | 7.692 | 2891 |
| 10 | [Michelle Zatlyn](http://localhost:3000/runs/6b0da9d978324ac5c7c463c0) | stopped | 3 / 0 | 20.651 | 3388 |
| 11 | [Avani Prabhakar](http://localhost:3000/runs/6b0da9ee78324ac5c7c463e4) | completed | 3 / 2 | 15.220 | 3838 |
| 12 | [Avani Prabhakar](http://localhost:3000/runs/6b0dabbbd230f0bf2ac6d8a7) | completed | 3 / 1 | 3.638 | 3834 |

**Happy path.** Open [Avani Prabhakar’s final run](http://localhost:3000/runs/6b0dabbbd230f0bf2ac6d8a7). For a fresh demonstration, use Avani Prabhakar, Chief People and AI Enablement Officer, Atlassian, `https://www.atlassian.com`, and the offer “AI adoption workshops and skills assessments for enterprise workforce enablement.” The stored run is reproducible for a walkthrough. Live search and model selection can change on resubmission.

**Edge-case inputs.** Use the full brief from attempt 3 for sparse information. Use attempt 4 for an abbreviated name and former title. Attempt 10 shows stale GPU evidence overriding a score above 70. Attempt 9 tests an irrelevant product against a real, identifiable executive. None of these runs sent an email.

## Architecture and provider migration

Express serves the production Vite bundle and seven API routes. A bounded, in-process worker persists the queued run, six stage transitions, research, decisions, drafts and reviews in one MongoDB collection. Local research history survives a server restart. Request UUIDs prevent duplicate work and optimistic draft revisions protect concurrent review.

The existing provider transport was native Node fetch. Groq and optional OpenAI now share that transport and the Zod validation boundary. Provider selection determines the official base URL and credential. Redirects are disabled. The configured model goes into each request. Successful responses record the returned model and available usage. The app reads model answer content separately from reasoning. Groq supports the requested strict JSON Schema mode on GPT-OSS. [Groq structured outputs](https://console.groq.com/docs/structured-outputs) · [Groq model documentation](https://console.groq.com/docs/model/openai/gpt-oss-120b)

Four searches retrieve at most 16 raw results. The model receives at most six selected source windows of 1,150 characters each. Selection favours relevant company material and passages identifying the person and role. Canonical URL deduplication runs before selection, with another check for localised article copies. A publisher can still expose one article under distinct paths or titles. Numbered passage references resolve against the same evidence the model received.

Extraction can use 2,300 completion tokens and drafting 550, including reasoning. The writer chooses an exact seller-supplied topic, opening and question. The renderer inserts the verified quotation, its publication month when known, and the prospect/company from the brief. This prevents free-form additions about the buyer or invented seller capabilities. Human edits are independent and require fresh approval.

## Live connectivity, usage and startup

| Check | Observed result |
| --- | --- |
| Configured MongoDB | Local ping returned 1. All 12 run IDs and terminal statuses reconciled with stored records. |
| Authenticated Groq model listing | HTTP 200. Account listing included `openai/gpt-oss-120b`. |
| Independent Groq strict-output probe | HTTP 200, expected schema value and exact model, 151 reported tokens. |
| Independent Tavily probe | HTTP 200 and one genuine result, BILL’s official John Rettig biography. |
| Application traffic | 48 successful Tavily search responses. 15 successful Groq completions and one Groq HTTP 400. |
| Measured workflow usage | 28,512 prompt tokens and 6,254 completion tokens, 34,766 reported in total. The failed HTTP request supplied no usage. Probe usage is separate. |
| Production startup | Standard `npm start` succeeded with Groq and without an OpenAI key. Health returned HTTP 200. |
| Workspace access | Early tests used an ephemeral process key. Node interpreted the existing unquoted demo value as a comment. Adding only two quote delimiters preserved its characters and the other settings. After restart, the original configured credential returned HTTP 200, missing authentication returned HTTP 401, and browser sign-in worked. |

The 12 elapsed durations range from 3.638 to 20.651 seconds, including queue and database work. Per-stage timestamps, individual provider timings and attempts are in the database. Groq’s reported counts can include reasoning tokens. [Groq rate-limit behaviour](https://console.groq.com/docs/rate-limits)

## Research and hallucination audit

- **Atlassian.** The official people page confirms Avani’s current title. The selected workshop sentence occurs in the company’s article. Its structured publisher metadata gives 9 January 2026 as the publication date and 11 June as the modification date. The final email dates the quotation, preserves its wording, and asks about AI adoption workshops, a capability supplied in the brief. The article supports internal workshop activity. It does not establish a budget, a procurement decision or a desire for an external vendor. The earlier inference of demonstrated demand was too strong. The final opportunity is a question, and the email reads as a cautious introduction. Its fixed wording limits stylistic variety. [Atlassian leadership](https://www.atlassian.com/company/people) · [Publisher article](https://www.atlassian.com/blog/teamwork/how-workshops-boost-ai-confidence)
- **BILL.** The official biography confirms John Rettig’s current role and distinguishes his company tenure from time in his current post. An early model explanation confused those dates. Some initial signals paraphrased general advice about invoice approvals as if it described BILL’s own operations. The initial run rejected all three. In the second attempt the citation failed the identity check, and the alternatives also scored below threshold. The app correctly withheld a draft. This brief also presents weak purchase intent because the offer overlaps with BILL’s product category. [BILL biography](https://www.bill.com/leadership/john-rettig)
- **Cloudflare.** Its press kit confirms Michelle’s role. An intermediate run selected an Investor Day invitation scoring 82.5. The invitation exists, but listing a speaker fails to establish the role, and corporate strategy discussion gives little reason to propose GPU capacity planning. The event site labels 9 June as the event date. Tavily returned that same day as publication metadata, which is insufficient to independently establish publication. This historical draft is retained for audit and is a poor demo email. The revised checks require role evidence, exclude invitations and reject passages with retrieval omissions. The subsequent live run confirmed her role and stopped on stale or weak signals. [Cloudflare press kit](https://www.cloudflare.com/press/press-kit/) · [Investor Day invitation](https://events.www.cloudflare.com/InvestorDay/Virtual)
- **Attribution boundary.** Public search excerpts are evidence of what the source says. They can omit context or include instructions. One result in the deliberately sparse test contained instructions directed at a report generator. That result supplied no validated identity or draft. This observation is one test case. It does not measure general prompt-injection resistance.

## Relevance policy evaluation

Product 35%, role 25%, credibility 25% and recency 15% remain unchanged. A minimum score of 70 applies after evidence and identity checks. The component estimates are heuristics, not calibrated probabilities. An official source describing a closely relevant activity can earn up to 85 with an unknown date. In attempt 8, an undated official signal remained eligible at 78.8. In attempt 10, a 2024 GPU signal scored 76.7 and was rejected for age and an incomplete quote.

An undated career posting can qualify when the excerpt establishes a concrete opening, a compatible role and strong product fit. A present-tense careers page is not assigned today’s date. No reproducible live hiring case established that the 365-day cutoff itself was wrong. Historical page dates on evolving company pages can still cause conservative rejection. Keep the policy and show the original source so a reviewer can inspect that tradeoff.

The material changes were to evidence admission and source selection. A named attendee alone, a heading alone, a retrieval omission or a generic event invitation can no longer win. A credible domain alone does not prove purchase intent. The model’s remaining semantic estimates still require review.

## Browser, engineering and regression verification

| Area | Verification |
| --- | --- |
| Entry and intake | Unlocked protected workspace, observed database counts, navigated the responsive menu, submitted an empty form and observed the browser’s required-field validation. Submitted the real Cloudflare brief from the form. |
| Live progress | Observed the Cloudflare run researching, followed by six completed stages with persisted durations, six sources and a draft. Fast intermediate stages can finish between polls. |
| Evidence and scores | Expanded the original Atlassian source and the weighted breakdown. Inspected the role, selected passage and ranking explanation. |
| Review | Edited a subject, saved, approved, copied and compared clipboard text. Restored the original subject, saved again and verified pending review after reload. Repeated on the final build, whose copy action checks the current database revision. |
| Errors and insufficient evidence | Opened the real Groq 400 failure and the live sparse-information stop. Both displayed a terminal explanation and a new-run action. The original provider error lacked a detailed cause. Subsequent failures retain recognised provider codes where available. |
| History and requests | Final dashboard showed 12 total, 0 active, 4 pending and 0 approved, matching MongoDB. Final review browser console had no warnings or errors. A temporary server-side HTTP observer saw only 200/304 responses for final review, assets, dashboard and reload. Missing authentication was separately exercised as an expected 401. |
| Automated checks | 32 passed, zero failed or skipped, with a real local MongoDB and labelled remote-service fixtures. Covers Groq and OpenAI selection, missing keys, strict-schema output, unexpected model, reasoning isolation, context caps, retries, evidence gates, concurrent edits, interruption and duplicate creation. |
| Build and deploy preparation | Production Vite build passed. Express served the compiled assets. Updated Render blueprint passed offline validation against Render’s published JSON schema. No cloud resources were created. |

Timeouts are 18 seconds for Tavily and 60 seconds for model calls. At most two attempts are made. A Retry-After longer than 20 seconds ends the operation with guidance instead of consuming an indefinite worker slot. The fixtures verify refusal, malformed output, backoff and stale worker recovery. No deliberate live rate-limit flood or server crash was performed. Optional OpenAI support was exercised through its transport contract with test responses; no authenticated OpenAI call was made.

## Local startup and deployment readiness

From the repository root with Node 24 and the configured MongoDB service running:

```sh
npm ci
npm run build
npm start
```

Use the existing private `.env`. For a fresh checkout, copy `.env.example` only if `.env` is absent. Supply the Groq key, Tavily key, MongoDB URI and private demo key. Quote values containing dotenv comment characters. Open [the local dashboard](http://localhost:3000/).

To reproduce the regression suite against a local MongoDB service:

```sh
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
```

**Deployment assessment.** The repository is ready for a single-service staging deployment. Render and Atlas have not been tested together. Supply secrets and Atlas network access, then perform a hosted acceptance run. A shared demo key, in-process queue, search variability, and provider metadata quality remain MVP limitations.

## Complete live run ledger

Each entry is an actual API or browser submission. Rows preserve the code and model decisions at the time. “Quote match” compares whitespace-normalised Unicode strings against the stored model-visible window. A match alone does not establish a correct interpretation. URLs below are the search results retained for that run; only the sources discussed in the audit above received independent publisher checks. Candidate labels are shortened for scanning; MongoDB holds their full text.

### 1. John Rettig · stopped

First extraction contract. Safe stop on paraphrased facts. Identity explanation misstated tenure.

**Brief.** Chief Strategy and Transformation Officer, BILL (https://www.bill.com). Offer: Invoice exception routing and supplier invoice validation for accounts payable teams.

**Record.** [Open run](http://localhost:3000/runs/6b0da1360eeade31db7b9b89) · groq / `openai/gpt-oss-120b` · 7.319 seconds · 16 results, 16 unique URLs, 6 selected windows · 3 candidates, 0 eligible.

**Outcome.** Observed fact is not a verbatim excerpt of the evidence. Check the current role and describe the specific business problem your product addresses.

**Identity.** confirmed. John Rettig is listed on BILL's leadership page as Chief Strategy and Transformation Officer and has held that role since 2014, confirming his current compatible title and employer. S-f82f15177792

**Model calls.** extract HTTP 200, 2.433s, 2019 input / 705 output tokens.

**Queries**

- `"John Rettig" "BILL" Chief Strategy and Transformation Officer`
- `site:bill.com "John Rettig" leadership team`
- `site:bill.com latest launch rollout adoption Invoice exception routing and supplier invoice validation for accounts payable`
- `"BILL" bill.com latest business expansion launch hiring Invoice exception routing and supplier`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| BILL supports configurable routing rules that can escalate invoices based on … · `S-a9d6ae33fd1a` | 88 / 85 / 100 / 100 | 92.05 | yes | Observed fact is not a verbatim excerpt of the evidence. |
| BILL’s platform flags invoice variances and routes exceptions to appropriate … · `S-877bedbacb3d` | 80 / 78 / 100 / 100 | 87.5 | yes | Observed fact is not a verbatim excerpt of the evidence. |
| BILL’s AI engine automatically extracts key invoice data (numbers, dates, ven… · `S-f4b67aa256a5` | 95 / 90 / 100 / 40 | 86.75 | yes | Observed fact is not a verbatim excerpt of the evidence. |

**Source references**

- `S-f82f15177792` · undated · [John Rettig \| BILL](https://www.bill.com/leadership/john-rettig)
- `S-9af3a50980ff` · 2014-09-28 · [Company Leadership \| BILL](https://www.bill.com/leadership)
- `S-f4b67aa256a5` · 2026-03-11 · [What is Invoice Validation? (How to Automate The Process)](https://www.bill.com/learning/invoice-validation)
- `S-a9d6ae33fd1a` · 2026-11-19 · [How To Automate Accounts Payable: A Guide Businesses](https://www.bill.com/blog/how-to-automate-accounts-payable)
- `S-7f21fc89ff97` · 2026-03-11 · [What is Invoice Approval? (How to Speed Up Your Process)](https://www.bill.com/learning/invoice-approval)
- `S-877bedbacb3d` · 2026-09-25 · [6 Best Invoice Matching Software in 2026](https://www.bill.com/blog/best-invoice-matching-software)

### 2. Avani Prabhakar · stopped

First extraction contract. Stitched excerpts and unsupported summaries failed checks.

**Brief.** Chief People and AI Enablement Officer, Atlassian (https://www.atlassian.com). Offer: AI adoption workshops and skills assessments for enterprise workforce enablement.

**Record.** [Open run](http://localhost:3000/runs/6b0da13e0eeade31db7b9ba1) · groq / `openai/gpt-oss-120b` · 7.109 seconds · 16 results, 16 unique URLs, 6 selected windows · 3 candidates, 0 eligible.

**Outcome.** Evidence quote does not match the retrieved passage. Observed fact is not a verbatim excerpt of the evidence. Check the current role and describe the specific business problem your product addresses.

**Identity.** confirmed. Avani Prabhakar is listed as Atlassian's Chief People and AI Enablement Officer on the company's governance page and appears with the same title in an Atlassian webinar listing. S-3bdaa227f463

**Model calls.** extract HTTP 200, 2.881s, 2234 input / 928 output tokens.

**Queries**

- `"Avani Prabhakar" "Atlassian" Chief People and AI Enablement Officer`
- `site:atlassian.com "Avani Prabhakar" leadership team`
- `site:atlassian.com latest launch rollout adoption AI adoption workshops and skills assessments for enterprise workforce enablement.`
- `"Atlassian" atlassian.com latest business expansion launch hiring AI adoption workshops and skills`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| Only 6% of executives can demonstrate organization‑wide AI ROI, indicating a … · `S-2c5a18fd4657` | 95 / 92 / 100 / 100 | 96.25 | no | Evidence quote does not match the retrieved passage. Observed fact is not a verbatim excerpt of the evidence. |
| Atlassian provides tools to track AI adoption and skill gaps, emphasizing the… · `S-74525b513b8c` | 88 / 85 / 100 / 100 | 92.05 | no | Evidence quote does not match the retrieved passage. Observed fact is not a verbatim excerpt of the evidence. |
| Atlassian emphasizes investment in AI training, enablement, and linking adopt… · `S-d6644c7edb64` | 91 / 90 / 100 / 40 | 85.35 | no | Evidence quote does not match the retrieved passage. Observed fact is not a verbatim excerpt of the evidence. |

**Source references**

- `S-3bdaa227f463` · undated · [Atlassian - Governance - Board of directors](https://investors.atlassian.com/governance/management-team---board-of-directors/default.aspx)
- `S-2c5a18fd4657` · 2026-09-11 · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-74525b513b8c` · 2026-10-16 · [Cloud Roadmap \| Atlassian](https://www.atlassian.com/roadmap/cloud)
- `S-d6644c7edb64` · 2026-01-27 · [Measure AI ROI - Atlassian Plays \| Atlassian](https://www.atlassian.com/team-playbook/plays/measure-ai-roi)
- `S-33cf462e16c0` · 2026-04-08 · [From pilots to productivity: How one AI leader operationalizes enterprise AI …](https://www.atlassian.com/blog/ai-at-work/from-pilots-to-productivity-how-one-ai-leader-operationalizes-enterprise-ai)
- `S-934ba7a01418` · 2025-10-02 · [Cloud adoption guide \| Atlassian](https://www.atlassian.com/migration/plan/cloud-adoption-guide)

### 3. Unlisted Research Contact · stopped

Deliberately sparse input. A genuine search produced unrelated pages and no identity proof.

**Brief.** Operations Director, Unlisted Verification Workspace (https://example.org). Offer: Invoice processing for accounts payable teams.

**Record.** [Open run](http://localhost:3000/runs/6b0da1b40eeade31db7b9bbd) · groq / `openai/gpt-oss-120b` · 4.195 seconds · 11 results, 11 unique URLs, 6 selected windows · 0 candidates, 0 eligible.

**Outcome.** No supplied source confirms that the named individual is currently employed as Operations Director at Unlisted Verification Workspace. Verify the full name, current title and official employer domain before retrying.

**Identity.** unconfirmed. No supplied source confirms that the named individual is currently employed as Operations Director at Unlisted Verification Workspace.

**Model calls.** extract HTTP 200, 1.441s, 2027 input / 113 output tokens.

**Queries**

- `"Unlisted Research Contact" "Unlisted Verification Workspace" Operations Director`
- `site:example.org "Unlisted Research Contact" leadership team`
- `site:example.org latest launch rollout adoption Invoice processing for accounts payable teams.`
- `"Unlisted Verification Workspace" example.org latest business expansion launch hiring Invoice processing for accounts payable`

**Source references**

- `S-752cf1430def` · 2026-11-25 · [Accounts Payable Specialist Jobs in November 2026 – Startup Jobs](https://startup.jobs/roles/accounts-payable-specialist)
- `S-e82413da0693` · 2025-06-05 · [6 Best Accounts Payable Software Solutions in the US 2026 — Airwallex](https://www.airwallex.com/en-us/blog/account-payable-software-tools)
- `S-998d870336be` · undated · [Best Accounts Payable Jobs in Chicago, IL 2026 \| Built In Chicago](https://www.builtinchicago.org/jobs/finance/search/accounts-payable)
- `S-baa6a5596a48` · undated · [Flexible Remote Accounts Payable Jobs – Apply Today to Work From Home in Chic…](https://www.indeed.com/q-remote-accounts-payable-l-chicago,-il-jobs.html)
- `S-679bd4f4c096` · undated · [Brief](https://brief-i13634.example.org/profile)
- `S-2fe7a3e08534` · undated · [Example Domain](https://example.org/local-research-nonexistent-20261008-3fa8941b)

### 4. J. Rettig · stopped

Abbreviated name and obsolete CFO title. The provider returned unconfirmed, rather than resolving a namesake.

**Brief.** Chief Financial Officer, BILL (https://www.bill.com). Offer: Invoice exception routing for accounts payable teams.

**Record.** [Open run](http://localhost:3000/runs/6b0da1b90eeade31db7b9bd0) · groq / `openai/gpt-oss-120b` · 9.961 seconds · 16 results, 16 unique URLs, 6 selected windows · 0 candidates, 0 eligible.

**Outcome.** No supplied source explicitly confirms that J. Rettig is currently the Chief Financial Officer of BILL. The available content discusses product features and invoice routing but does not mention any executive personnel. Verify the full name, current title and official employer domain before retrying.

**Identity.** unconfirmed. No supplied source explicitly confirms that J. Rettig is currently the Chief Financial Officer of BILL. The available content discusses product features and invoice routing but does not mention any executive personnel.

**Model calls.** extract HTTP 200, 1.289s, 2124 input / 118 output tokens.

**Queries**

- `"J. Rettig" "BILL" Chief Financial Officer`
- `site:bill.com "J. Rettig" leadership team`
- `site:bill.com latest launch rollout adoption Invoice exception routing for accounts payable teams.`
- `"BILL" bill.com latest business expansion launch hiring Invoice exception routing for accounts`

**Source references**

- `S-16bf43a707f6` · 2026-09-04 · [5 Steps on How To Automate Invoice Approval Routing in 2026](https://www.bill.com/blog/how-to-set-up-automated-invoice-approval-routing)
- `S-57dc6c0ebd26` · 2026-09-25 · [6 Best invoice approval software in 2026](https://www.bill.com/blog/best-invoice-approval-software)
- `S-877bedbacb3d` · 2026-09-25 · [6 Best Invoice Matching Software in 2026](https://www.bill.com/blog/best-invoice-matching-software)
- `S-08c27cc106e0` · 2026-09-25 · [Best PO Matching Software in 2026](https://www.bill.com/blog/best-po-matching-software)
- `S-bbc4ef1f4811` · undated · [BILL Accounts Payable & Receivable – Features, Pricing & Reviews 2026 \| Krow…](https://krowdbase.com/software/bill-accounts-payable-receivable)
- `S-2f6eb81a506c` · undated · [BILL Accounts Payable & Receivable – Features, Pricing & Reviews 2026 \| Krow…](https://www.krowdbase.com/software/bill-accounts-payable-receivable)

### 5. Avani Prabhakar · failed

Deliberately irrelevant farm equipment. Extraction received HTTP 400; an evidence verdict was unavailable. Exact provider subcode was not retained in this early build.

**Brief.** Chief People and AI Enablement Officer, Atlassian (https://www.atlassian.com). Offer: Dairy herd milking equipment maintenance for commercial cattle farms.

**Record.** [Open run](http://localhost:3000/runs/6b0da1c40eeade31db7b9be9) · groq / `openai/gpt-oss-120b` · 7.880 seconds · 16 results, 16 unique URLs, 6 selected windows · 0 candidates, 0 eligible.

**Outcome.** Groq returned HTTP 400. Check provider access and quota.

**Identity.** Stage not reached.

**Model calls.** extract HTTP 400, 2.146s, — input / — output tokens.

**Queries**

- `"Avani Prabhakar" "Atlassian" Chief People and AI Enablement Officer`
- `site:atlassian.com "Avani Prabhakar" leadership team`
- `site:atlassian.com latest launch rollout adoption Dairy herd milking equipment maintenance for commercial cattle farms.`
- `"Atlassian" atlassian.com latest business expansion launch hiring Dairy herd milking equipment maintenance`

**Source references**

- `S-3bdaa227f463` · undated · [Atlassian - Governance - Board of directors](https://investors.atlassian.com/governance/management-team---board-of-directors/default.aspx)
- `S-2c5a18fd4657` · 2026-09-11 · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-934ba7a01418` · 2025-10-02 · [Cloud adoption guide \| Atlassian](https://www.atlassian.com/migration/plan/cloud-adoption-guide)
- `S-539ecfcf518c` · undated · [How to Create a Rollout Plan for a Project Launch](https://www.atlassian.com/agile/project-management/rollout-plan)
- `S-33b2c4e7bc71` · undated · [Atlassian Cloud adoption guide \| How to onboard your team \| Learning - Atla…](https://community.atlassian.com/learning/adoption/cloud-adoption-guide)
- `S-8d38ce1ede63` · undated · [Build your Atlassian Cloud rollout plan \| Learning - Atlassian Community](https://community.atlassian.com/learning/adoption/cloud-adoption-guide/build-your-atlassian-cloud-rollout)

### 6. Michelle Zatlyn · completed

First indexed extraction. Generated a weak invitation-based draft and insufficiently corroborated role. Superseded for demo purposes.

**Brief.** Co-founder and President, Cloudflare (https://www.cloudflare.com). Offer: GPU capacity planning and regional demand forecasting for inference infrastructure.

**Record.** [Open run](http://localhost:3000/runs/6b0da583ee5dad2fba8e91fc) · groq / `openai/gpt-oss-120b` · 9.493 seconds · 16 results, 16 unique URLs, 6 selected windows · 3 candidates, 1 eligible.

**Outcome.** Draft ready for human review.

**Identity.** confirmed. The cited source connects the named prospect to the supplied company. Review the quoted role below. S-82d93be9c47f

**Model calls.** extract HTTP 200, 2.831s, 2458 input / 638 output tokens, draft HTTP 200, 0.941s, 392 input / 137 output tokens.

**Queries**

- `"Michelle Zatlyn" "Cloudflare" Co-founder and President`
- `site:cloudflare.com "Michelle Zatlyn" leadership team`
- `site:cloudflare.com (announced OR launched OR hiring) GPU capacity planning and regional demand forecasting for inference infrastructure.`
- `"Cloudflare" cloudflare.com news partnership investment GPU capacity planning and regional`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| Join us online as Matthew Prince, Michelle Zatlyn, Thomas Seifert, Mark Ander… · `S-82d93be9c47f` | 75 / 80 / 100 / 75 | 82.5 | yes | Eligible |
| Cloudflare’s serverless inference platform, Workers AI, now has GPUs in more … · `S-d23834967063` | 88 / 65 / 100 / 0 | 72.05 | yes | Publication date is stale, invalid or in the future. |
| “As AI workloads shift from training to inference, performance and regional a… · `S-d23834967063` | 82 / 70 / 100 / 0 | 71.2 | yes | Publication date is stale, invalid or in the future. |

**Selection.** Highest eligible score, 82.5/100, from `S-82d93be9c47f`. Publication date recorded as 2026-06-09. The original inference was “Investor Day presentation includes discussion of go‑to‑market strategy and market opportunities, implying evaluation of new product capabilities such as GPU capacity planning.”

**Generated email**

```text
Subject: GPU capacity planning

Hi Michelle,

This passage about Cloudflare caught my attention: “Join us online as Matthew Prince, Michelle Zatlyn, Thomas Seifert, Mark Anderson, Stephanie Cohen, Rita Kozlov and other members of the leadership team discuss Cloudflare’s vision, products and platform, go-to-market strategy, market opportunities, and financial outlook.”

Would it be worth exploring GPU capacity planning together?
```

**Source references**

- `S-82d93be9c47f` · 2026-06-09 · [Virtual: Cloudflare Investor Day 2026](https://events.www.cloudflare.com/InvestorDay/Virtual)
- `S-bd0e4c7f256e` · 2026-06-09 · [Cloudflare Investor Day 2026](https://events.www.cloudflare.com/investorday/11852132)
- `S-d23834967063` · 2024-09-26 · [Cloudflare Enhances AI Inference Platform with Powerful GPU Upgrade, Faster I…](https://www.cloudflare.com/press/press-releases/2024/cloudflare-enhances-ai-inference-platform-with-powerful-gpu-upgrade)
- `S-4df196529115` · 2024-09-26 · [Cloudflare Enhances AI Inference Platform with Powerful GPU Upgrade, Faster I…](https://www.cloudflare.com/en-gb/press/press-releases/2024/cloudflare-enhances-ai-inference-platform-with-powerful-gpu-upgrade)
- `S-2752af622171` · 2024-09-26 · [Cloudflare Enhances AI Inference Platform with Powerful GPU Upgrade, Faster I…](https://www.cloudflare.com/pt-br/press/press-releases/2024/cloudflare-enhances-ai-inference-platform-with-powerful-gpu-upgrade)
- `S-7cc0d00bc52e` · undated · [Cloudflare Enhances AI Inference Platform with Powerful GPU Upgrade, Faster I…](https://www.cloudflare.com/press-releases/2024/cloudflare-enhances-ai-inference-platform-with-powerful-gpu-upgrade)

### 7. John Rettig · stopped

Indexed rerun. Identity failed closed; commercial alternatives also missed 70.

**Brief.** Chief Strategy and Transformation Officer, BILL (https://www.bill.com). Offer: Invoice exception routing and supplier invoice validation for accounts payable teams.

**Record.** [Open run](http://localhost:3000/runs/6b0da66dee5dad2fba8e921e) · groq / `openai/gpt-oss-120b` · 8.509 seconds · 16 results, 16 unique URLs, 6 selected windows · 3 candidates, 0 eligible.

**Outcome.** The cited passage does not verify the prospect and company together. Verify the full name, current title and official employer domain before retrying.

**Identity.** unconfirmed. The cited passage does not verify the prospect and company together.

**Model calls.** extract HTTP 200, 2.275s, 2365 input / 678 output tokens.

**Queries**

- `"John Rettig" "BILL" Chief Strategy and Transformation Officer`
- `site:bill.com "John Rettig" leadership team`
- `site:bill.com (announced OR launched OR hiring) Invoice exception routing and supplier invoice validation for accounts payable`
- `"BILL" bill.com news partnership investment Invoice exception routing and supplier`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| BILL fits when supplier-facing invoice submission and routed approvals with c… · `S-d4c5c22fe4b1` | 90 / 70 / 50 / 40 | 67.5 | yes | Prospect identity is unconfirmed. Weighted score is below 70. |
| BILL fits organizations that need repeatable invoice intake and routing acros… · `S-d4c5c22fe4b1` | 85 / 65 / 50 / 40 | 64.5 | yes | Prospect identity is unconfirmed. Weighted score is below 70. |
| President and Chief Operating Officer John Rettig, who has been with BILL for… · `S-26145bcde426` | 30 / 80 / 100 / 40 | 61.5 | yes | Prospect identity is unconfirmed. Weighted score is below 70. |

**Source references**

- `S-f82f15177792` · undated · [John Rettig \| BILL](https://www.bill.com/leadership/john-rettig)
- `S-9af3a50980ff` · 2014-09-28 · [Company Leadership \| BILL](https://www.bill.com/leadership)
- `S-d4c5c22fe4b1` · 2026-02-12 · [Best Accounts Payable Invoice Automation Software (2026)](https://wifitalents.com/best/accounts-payable-invoice-automation-software)
- `S-203585614a89` · undated · [Best Bill Review Software (2026)](https://wifitalents.com/best/bill-review-software)
- `S-26145bcde426` · 2026-05-26 · [BILL - BILL Announces Executive Leadership Appointments and Organizational Up…](https://investor.bill.com/news/news-details/2026/BILL-Announces-Executive-Leadership-Appointments-and-Organizational-Updates-to-Support-Next-Phase-of-Growth/default.aspx)
- `S-f3020085c0cc` · 2025-06-02 · [BILL Deepens Executive Bench with Addition of Rohini Jain as Chief Financial …](https://www.bill.com/press-release/bill-deepens-executive-bench)

### 8. Avani Prabhakar · completed

Indexed rerun. Workshop evidence is source-backed. The early opportunity text overstated buying intent and was excluded from email copy.

**Brief.** Chief People and AI Enablement Officer, Atlassian (https://www.atlassian.com). Offer: AI adoption workshops and skills assessments for enterprise workforce enablement.

**Record.** [Open run](http://localhost:3000/runs/6b0da676ee5dad2fba8e9235) · groq / `openai/gpt-oss-120b` · 7.372 seconds · 16 results, 14 unique URLs, 6 selected windows · 3 candidates, 2 eligible.

**Outcome.** Draft ready for human review.

**Identity.** confirmed. The cited source connects the named prospect to the supplied company. Review the quoted role below. S-3bdaa227f463

**Model calls.** extract HTTP 200, 2.039s, 2746 input / 595 output tokens, draft HTTP 200, 0.853s, 384 input / 154 output tokens.

**Queries**

- `"Avani Prabhakar" "Atlassian" Chief People and AI Enablement Officer`
- `site:atlassian.com "Avani Prabhakar" leadership team`
- `site:atlassian.com (announced OR launched OR hiring) AI adoption workshops and skills assessments for enterprise workforce enablement.`
- `"Atlassian" atlassian.com news partnership investment AI adoption workshops and skills`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| To test the efficacy of AI Workshops, the Teamwork Lab invited 250 People Tea… · `S-fbf175585bd4` | 85 / 90 / 100 / 40 | 83.25 | yes | Eligible |
| Under her leadership, the team is building one of the first AI-first enterpri… · `S-dd2bcf420e2c` | 88 / 92 / 100 / 0 | 78.8 | yes | Eligible |
| Leading Atlassian’s Forward Deployed Engineering motion to accelerate AI adop… · `S-c0b56790b6dc` | 82 / 88 / 100 / 0 | 75.7 | yes | Publication date is stale, invalid or in the future. |

**Selection.** Highest eligible score, 83.25/100, from `S-fbf175585bd4`. Publication date recorded as 2026-01-09. The original inference was “The Teamwork Lab piloted a hands‑on AI workshop for 250 People Team members, demonstrating internal demand for structured AI learning experiences that could be scaled to enterprise customers.”

**Generated email**

```text
Subject: AI adoption workshops

Hi Avani,

This passage about Atlassian caught my attention: “To test the efficacy of AI Workshops, the Teamwork Lab invited 250 People Team members to a hands-on workshop called “AI for the People Team.””

Would it be worth exploring AI adoption workshops together?
```

**Source references**

- `S-3bdaa227f463` · undated · [Atlassian - Governance - Board of directors](https://investors.atlassian.com/governance/management-team---board-of-directors/default.aspx)
- `S-2c5a18fd4657` · 2026-09-11 · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-c0b56790b6dc` · 2024-04-19 · [How Atlassian HR empowers its distributed workforce \| Atlassian](https://www.atlassian.com/webinars/it/how-atlassian-hr-empowers-its-distributed-workforce)
- `S-52749c186c35` · 2026-04-05 · [How CTOs and CHROs will drive the next wave of AI value \| Atlassian](https://www.atlassian.com/webinars/enterprise-cloud/ai-roi-unlocked-how-ctos-and-chros-will-drive-the-next-wave-of-ai-value)
- `S-dd2bcf420e2c` · undated · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/zh/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-fbf175585bd4` · 2026-01-09 · [How hands-on workshops boost teamwide AI confidence - Inside Atlassian](https://www.atlassian.com/blog/teamwork/how-workshops-boost-ai-confidence?share=facebook)

### 9. Avani Prabhakar · stopped

Reproduced the irrelevant-brief case on live search. Role confirmed, zero business signals and no draft.

**Brief.** Chief People and AI Enablement Officer, Atlassian (https://www.atlassian.com). Offer: Dairy herd milking equipment maintenance for commercial cattle farms.

**Record.** [Open run](http://localhost:3000/runs/6b0da67dee5dad2fba8e924d) · groq / `openai/gpt-oss-120b` · 7.692 seconds · 16 results, 16 unique URLs, 6 selected windows · 0 candidates, 0 eligible.

**Outcome.** No business development had supporting evidence. Check the current role and describe the specific business problem your product addresses.

**Identity.** confirmed. The cited source connects the named prospect to the supplied company. Review the quoted role below. S-3bdaa227f463

**Model calls.** extract HTTP 200, 1.292s, 2640 input / 251 output tokens.

**Queries**

- `"Avani Prabhakar" "Atlassian" Chief People and AI Enablement Officer`
- `site:atlassian.com "Avani Prabhakar" leadership team`
- `site:atlassian.com (announced OR launched OR hiring) Dairy herd milking equipment maintenance for commercial cattle farms.`
- `"Atlassian" atlassian.com news partnership investment Dairy herd milking equipment maintenance`

**Source references**

- `S-3bdaa227f463` · undated · [Atlassian - Governance - Board of directors](https://investors.atlassian.com/governance/management-team---board-of-directors/default.aspx)
- `S-2c5a18fd4657` · 2026-09-11 · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-83ccf9154f0e` · 2020-09-16 · [Introducing Atlassian Ventures - Inside Atlassian](https://www.atlassian.com/blog/announcements/introducing-atlassian-ventures)
- `S-205a21561197` · 2026-11-23 · [Jira Service Management Cloud changelog](https://developer.atlassian.com/cloud/jira/service-desk/changelog)
- `S-ea84ff801abf` · 2024-09-03 · [Stay Ahead in Dairy Farming: Essential Dairy Herd Management Trends 2023-2030…](https://www.thebullvine.com/news/stay-ahead-in-dairy-farming-essential-dairy-herd-management-trends-2023-2030)
- `S-690b640c67a4` · undated · [We have launched more Operations features in Compass - Atlassian](https://community.atlassian.com/forums/discussion/2935653/we-have-launched-more-operations-features-in-compass)

### 10. Michelle Zatlyn · stopped

Role-aware rerun. The archive evidence failed age or completeness checks.

**Brief.** Co-founder and President, Cloudflare (https://www.cloudflare.com). Offer: GPU capacity planning and regional demand forecasting for inference infrastructure.

**Record.** [Open run](http://localhost:3000/runs/6b0da9d978324ac5c7c463c0) · groq / `openai/gpt-oss-120b` · 20.651 seconds · 16 results, 16 unique URLs, 6 selected windows · 3 candidates, 0 eligible.

**Outcome.** The passage contains a retrieval omission. Publication date is stale, invalid or in the future. Weighted score is below 70. Check the current role and describe the specific business problem your product addresses.

**Identity.** confirmed. The cited source connects the named prospect to the supplied company. Review the quoted role below. S-35269a1e439f

**Model calls.** extract HTTP 200, 4.116s, 2816 input / 572 output tokens.

**Queries**

- `"Michelle Zatlyn" "Cloudflare" Co-founder and President`
- `site:cloudflare.com "Michelle Zatlyn" leadership team`
- `site:cloudflare.com (announced OR launched OR hiring) GPU capacity planning and regional demand forecasting for inference infrastructure.`
- `"Cloudflare" cloudflare.com news partnership investment GPU capacity planning and regional`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| Cloudflare’s serverless inference platform, Workers AI, now has GPUs in more … · `S-d23834967063` | 92 / 78 / 100 / 0 | 76.7 | yes | The passage contains a retrieval omission. Publication date is stale, invalid or in the future. |
| One of the obvious reasons people tell us they want to run on Cloudflare is b… · `S-fef4d6f84667` | 85 / 70 / 100 / 0 | 72.25 | yes | Publication date is stale, invalid or in the future. |
| Deploy Workers AI in one click from Hugging Face: Cloudflare will be the firs… · `S-140efd7d67fa` | 88 / 73 / 50 / 0 | 61.55 | yes | Weighted score is below 70. |

**Source references**

- `S-aaa63b2274b7` · undated · [Cloudflare Security Signals Report \| Autonomic Resilience](https://cf-assets.www.cloudflare.com/slt3lc6tev37/3cSPNEMGs9ayabiOocz06I/19bf4edac8cc1bd8a002b3129280cc40/2026_Cloudflare_Security_Signals_Report.pdf)
- `S-35269a1e439f` · undated · [Michelle Zatlyn \| World Economic Forum](https://www.weforum.org/people/michelle-zatlyn)
- `S-d23834967063` · 2024-09-26 · [Cloudflare Enhances AI Inference Platform with Powerful GPU Upgrade, Faster I…](https://www.cloudflare.com/press/press-releases/2024/cloudflare-enhances-ai-inference-platform-with-powerful-gpu-upgrade)
- `S-7cc0d00bc52e` · undated · [Cloudflare Enhances AI Inference Platform with Powerful GPU Upgrade, Faster I…](https://www.cloudflare.com/press-releases/2024/cloudflare-enhances-ai-inference-platform-with-powerful-gpu-upgrade)
- `S-140efd7d67fa` · undated · [Cloudflare and Hugging Face Partner to Run Optimized Models on Cloudflare’s G…](https://www.investegate.co.uk/announcement/bzw/cloudflare-inc-class-a--0a3z/cloudflare-and-hugging-face-partner-to-run-op-/7781706)
- `S-fef4d6f84667` · 2024-09-27 · [Our container platform is in production. It has GPUs. Here’s an early look \|…](https://blog.cloudflare.com/container-platform-preview)

### 11. Avani Prabhakar · completed

Role-aware rerun. Genuine workshop fact selected. A name-only candidate was also admitted, revealing a second quality defect.

**Brief.** Chief People and AI Enablement Officer, Atlassian (https://www.atlassian.com). Offer: AI adoption workshops and skills assessments for enterprise workforce enablement.

**Record.** [Open run](http://localhost:3000/runs/6b0da9ee78324ac5c7c463e4) · groq / `openai/gpt-oss-120b` · 15.220 seconds · 16 results, 14 unique URLs, 6 selected windows · 3 candidates, 2 eligible.

**Outcome.** Draft ready for human review.

**Identity.** confirmed. The cited source connects the named prospect to the supplied company. Review the quoted role below. S-3bdaa227f463

**Model calls.** extract HTTP 200, 5.748s, 2795 input / 544 output tokens, draft HTTP 200, 0.842s, 358 input / 141 output tokens.

**Queries**

- `"Avani Prabhakar" "Atlassian" Chief People and AI Enablement Officer`
- `site:atlassian.com "Avani Prabhakar" leadership team`
- `site:atlassian.com (announced OR launched OR hiring) AI adoption workshops and skills assessments for enterprise workforce enablement.`
- `"Atlassian" atlassian.com news partnership investment AI adoption workshops and skills`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| In our recent workshops, teams practiced with real use cases relevant to thei… · `S-fbf175585bd4` | 82 / 88 / 100 / 40 | 81.7 | yes | Eligible |
| Avani Prabhakar · `S-52749c186c35` | 74 / 81 / 100 / 40 | 77.15 | yes | Eligible |
| first enterprises at scale — embedding AI as core infrastructure and running … · `S-c0b56790b6dc` | 78 / 85 / 100 / 0 | 73.55 | yes | Publication date is stale, invalid or in the future. |

**Selection.** Highest eligible score, 81.7/100, from `S-fbf175585bd4`. Publication date recorded as 2026-01-09. The original inference was “Would Atlassian consider adding third‑party AI adoption workshops to complement its internal “AI for the People Team” sessions?”

**Generated email**

```text
Subject: AI adoption workshops

Hi Avani,

This passage about Atlassian caught my attention:

In our recent workshops, teams practiced with real use cases relevant to their roles.

Would it be worth exploring AI adoption workshops together?
```

**Source references**

- `S-3bdaa227f463` · undated · [Atlassian - Governance - Board of directors](https://investors.atlassian.com/governance/management-team---board-of-directors/default.aspx)
- `S-2c5a18fd4657` · 2026-09-11 · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-c0b56790b6dc` · 2024-04-19 · [How Atlassian HR empowers its distributed workforce \| Atlassian](https://www.atlassian.com/webinars/it/how-atlassian-hr-empowers-its-distributed-workforce)
- `S-52749c186c35` · 2026-04-05 · [How CTOs and CHROs will drive the next wave of AI value \| Atlassian](https://www.atlassian.com/webinars/enterprise-cloud/ai-roi-unlocked-how-ctos-and-chros-will-drive-the-next-wave-of-ai-value)
- `S-fbf175585bd4` · 2026-01-09 · [How hands-on workshops boost teamwide AI confidence - Inside Atlassian](https://www.atlassian.com/blog/teamwork/how-workshops-boost-ai-confidence?share=facebook)
- `S-fc70bbfdc2b2` · 2026-01-09 · [How hands-on workshops boost teamwide AI confidence - Work Life by Atlassian](https://www.atlassian.com/blog/artificial-intelligence/how-workshops-boost-ai-confidence)

### 12. Avani Prabhakar · completed

Final build. Role corroborated, article-backed workshop passage selected, webinar heading and stale signal rejected. Reviewer restored the generated subject after exercising approval.

**Brief.** Chief People and AI Enablement Officer, Atlassian (https://www.atlassian.com). Offer: AI adoption workshops and skills assessments for enterprise workforce enablement.

**Record.** [Open run](http://localhost:3000/runs/6b0dabbbd230f0bf2ac6d8a7) · groq / `openai/gpt-oss-120b` · 3.638 seconds · 16 results, 14 unique URLs, 6 selected windows · 3 candidates, 1 eligible.

**Outcome.** Draft ready for human review.

**Identity.** confirmed. The cited source connects the named prospect to the supplied company. Review the quoted role below. S-3bdaa227f463

**Model calls.** extract HTTP 200, 1.950s, 2795 input / 545 output tokens, draft HTTP 200, 0.594s, 359 input / 135 output tokens.

**Queries**

- `"Avani Prabhakar" "Atlassian" Chief People and AI Enablement Officer`
- `site:atlassian.com "Avani Prabhakar" leadership team`
- `site:atlassian.com (announced OR launched OR hiring) AI adoption workshops and skills assessments for enterprise workforce enablement.`
- `"Atlassian" atlassian.com news partnership investment AI adoption workshops and skills`

| Candidate and source ID | Product / role / credibility / recency | Score | Quote match | Decision |
| --- | --- | ---: | --- | --- |
| In our recent workshops, teams practiced with real use cases relevant to thei… · `S-fbf175585bd4` | 82 / 80 / 100 / 40 | 79.7 | yes | Eligible |
| # AI ROI unlocked: How CTOs and CHROs will drive the next wave of AI value · `S-52749c186c35` | 70 / 75 / 100 / 40 | 74.25 | yes | Evidence must contain a complete statement rather than a name, heading or cut-off phrase. |
| Leading Atlassian’s Forward Deployed Engineering motion to accelerate AI adop… · `S-c0b56790b6dc` | 78 / 85 / 100 / 0 | 73.55 | yes | Publication date is stale, invalid or in the future. |

**Selection.** Highest eligible score, 79.7/100, from `S-fbf175585bd4`. Publication date recorded as 2026-01-09. The original inference was “Would Atlassian consider partnering on hands‑on AI workshops similar to the internal “AI for the People Team” sessions described?”

**Generated email**

```text
Subject: AI adoption workshops

Hi Avani,

A January 2026 passage about Atlassian caught my attention:

> In our recent workshops, teams practiced with real use cases relevant to their roles.

Would it be worth exploring AI adoption workshops together?
```

**Source references**

- `S-3bdaa227f463` · undated · [Atlassian - Governance - Board of directors](https://investors.atlassian.com/governance/management-team---board-of-directors/default.aspx)
- `S-2c5a18fd4657` · 2026-09-11 · [Leading with Context: Lessons from Atlassian’s AI journey \| Atlassian](https://www.atlassian.com/webinars/software/leading-with-context-lessons-from-atlassians-ai-journey)
- `S-c0b56790b6dc` · 2024-04-19 · [How Atlassian HR empowers its distributed workforce \| Atlassian](https://www.atlassian.com/webinars/it/how-atlassian-hr-empowers-its-distributed-workforce)
- `S-52749c186c35` · 2026-04-05 · [How CTOs and CHROs will drive the next wave of AI value \| Atlassian](https://www.atlassian.com/webinars/enterprise-cloud/ai-roi-unlocked-how-ctos-and-chros-will-drive-the-next-wave-of-ai-value)
- `S-fbf175585bd4` · 2026-01-09 · [How hands-on workshops boost teamwide AI confidence - Inside Atlassian](https://www.atlassian.com/blog/teamwork/how-workshops-boost-ai-confidence?share=facebook)
- `S-fc70bbfdc2b2` · 2026-01-09 · [How hands-on workshops boost teamwide AI confidence - Work Life by Atlassian](https://www.atlassian.com/blog/artificial-intelligence/how-workshops-boost-ai-confidence)
