# SignalDraft AI interview demo

## Hosted demo

Open the workspace in advance to let the Render free instance start if it has been idle. Wait for the dashboard or check the health endpoint for HTTP 200 and `{"status":"ok"}`. If a refresh is interrupted, the dashboard keeps the last loaded results, explains the interruption, and retries. Use **Retry** for an immediate refresh. Unlock with the workspace key supplied privately by the owner. [Hosted workspace](https://signaldraft-ai.onrender.com) · [Health](https://signaldraft-ai.onrender.com/api/health) · [Render free instance behaviour](https://render.com/docs/free#spinning-down-on-idle)

## Start locally

Use Node 24 and a running MongoDB. From the repository root run the following. On a new checkout copy .env.example to .env and populate the four required private settings first. Preserve an existing .env.

```sh
npm ci --include=dev
npm run build
NODE_ENV=production npm start
```

Open http://localhost:3000 (or the assigned PORT). Unlock the workspace with DEMO_ACCESS_KEY. Check readiness with `curl -fsS http://localhost:3000/api/health`. Verification during Phase 3 used alternate ports to keep the original local demo available. Run `TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test` for deterministic policy and API regression tests against an isolated real database.

## Five scenarios

For each row choose **New research run**, copy the five fields into the form, then start research. Follow the live timeline. For a repeatable presentation on the hosted database, use the saved production run links below after unlocking.

| Scenario | Name · title | Company · website | Product context | Expected behaviour |
| --- | --- | --- | --- | --- |
| Primary | Avani Prabhakar · Chief People and AI Enablement Officer | Atlassian · https://www.atlassian.com | AI adoption workshops and skills assessments for enterprise workforce enablement. | Expect an evidence-backed draft when the search returns an eligible people-enablement signal. The hosted run selected ShipIt at 86/100. [Saved Atlassian run](https://signaldraft-ai.onrender.com/runs/6b0e5877c1f1c9f9a5ae88a1) |
| Second | Jensen Huang · Chief Executive Officer | NVIDIA · https://www.nvidia.com | Developer training workshops for enterprises adopting open AI models on NVIDIA infrastructure. | Expect a draft if the research establishes a relevant training or open-model initiative. The hosted run selected NVIDIA developer training at 79.2/100. [Saved NVIDIA run](https://signaldraft-ai.onrender.com/runs/6b0e594c2919c93b03dec263) |
| Sparse | Unlisted Research Contact · Operations Director | Unlisted Verification Workspace · https://example.org | Invoice processing for accounts payable teams. | Synthetic prospect sent through real providers in Phase 2. Stop for missing corroboration. |
| Ambiguous | J. Rettig · Chief Financial Officer | BILL · https://www.bill.com | Invoice exception routing for accounts payable teams. | Deliberately incomplete name and conflicting title, tested live in Phase 2. Stop before drafting. |
| Irrelevant | Avani Prabhakar · Chief People and AI Enablement Officer | Atlassian · https://www.atlassian.com | Dairy herd milking equipment maintenance for commercial cattle farms. | Expect confirmed identity and a stop when no evidence connects the offer to a qualifying initiative. The hosted run excluded all three candidates. [Saved irrelevance stop](https://signaldraft-ai.onrender.com/runs/6b0e595d2919c93b03dec281) |

Search rankings, index dates and model selections vary. For deterministic edge cases use the test command above. The fixture transport exists only under tests. Use the primary example first. NVIDIA has a concrete product connection, though the CEO is a less precise buyer for a training offer.

## Five-minute narration

| Time | Action and talking point |
| --- | --- |
| 0:00–0:40 | Unlock the dashboard. “Each number comes from saved runs. A stop is a research outcome worth inspecting.” Open New Research. |
| 0:40–1:20 | Submit the primary brief. Explain why the title and seller context matter. Watch the recorded stages progress. If the fresh search stops or a provider is unavailable, open the saved primary run. |
| 1:20–2:20 | Open the selected passage, source and identity evidence. “The saved hosted run found that Atlassian runs ShipIt and employees can try AI tools. That record supports a conversation about training. Purchasing intent would require separate evidence.” |
| 2:20–3:15 | Expand the weighted breakdown and a rejected candidate. “Product contributes up to 35 points, role and source up to 25 each, and recency 15. Identity and evidence can veto even a high score.” |
| 3:15–4:10 | Read the email alongside the evidence. Edit and save one sentence, approve, then copy. Save another edit to show that approval belongs to a specific revision. Reapprove if you want to leave the record ready for the next demo. |
| 4:10–5:00 | Open the irrelevant-product stop and its timeline. Explain the conditional drafting call, single-process architecture and the limits of a shared demo key. |

## Architecture and operating assumptions

React polls Express. One MongoDB document holds the brief, stages, timings, provider metadata, numbered source passages (reconstructed from stored excerpts), scores and review history state. The in-process worker searches Tavily, deduplicates and bounds the evidence, then requests structured extraction from Groq. JavaScript verifies identity, passage references, dates and scores. Only an eligible selection triggers composition. Groq selects source and seller phrases. The server checks them and renders the email. Saving edits invalidates approval. A human reviews and copies the final revision.

Unknown dates earn zero recency points. Dates older than 365 days exclude a signal. A case-sensitive extractive phrase protects the evidence boundary but can sound generic or fail on punctuation. Reviewers should check context and all seller claims. One shared key and one worker process suit a controlled demonstration. There is no automated delivery.

## Phase 3 live verification

All seven submissions below used the application API, real Tavily and Groq, and local MongoDB. The durations include research and persistence. Counts and tokens reflect stored records.

| Prospect | Run ID | Sources / candidates | Seconds | Reported Groq tokens | Outcome |
| --- | --- | ---: | ---: | ---: | --- |
| Avani Prabhakar | 6b0db1a17349ef4e72d3f65a | 6 / 3 | 20.63 | 3534 | The cited passage does not establish the full name, current role and company together. Verify the full name, current title and official employer domain before retrying. |
| Michelle Zatlyn | 6b0db1b67349ef4e72d3f684 | 6 / 3 | 28.47 | 3870 | Publication date is stale, invalid or in the future. Evidence must contain a complete statement rather than a name, heading or cut-off phrase. The passage contains a retrieval omission. Check the current role and describe the specific business problem your product addresses. |
| Avani Prabhakar | 6b0db1d37349ef4e72d3f6b8 | 6 / 0 | 24.01 | 2848 | No business development had supporting evidence. Check the current role and describe the specific business problem your product addresses. |
| Avani Prabhakar | 6b0db281405fe52a2a88e42c | 6 / 3 | 3.83 | 3896 | Draft ready for human review. |
| John Rettig | 6b0db285405fe52a2a88e440 | 6 / 0 | 10.75 | 2782 | The cited passage does not establish the full name, current role and company together. Verify the full name, current title and official employer domain before retrying. |
| Jensen Huang | 6b0db2ca405fe52a2a88e45e | 6 / 3 | 7.60 | 3688 | The research reference was not a usable excerpt of the verified passage. |
| Jensen Huang | 6b0db32d65d1ac770069ffac | 6 / 3 | 4.63 | 3636 | Draft ready for human review. |

The first Atlassian stop exposed an identity citation that failed the literal name/title check despite a usable leadership heading. The extraction prompt now requests the shortest contiguous citation and prefers that heading. The identity check itself still applies. On Cloudflare, stale or incomplete evidence made the stop appropriate. On BILL, the extraction yielded no signals. The dairy-equipment run returned an empty candidate set, so the earlier Groq HTTP 400 did not recur. Its original subcode was unavailable. An exact cause remains unknown.

The first NVIDIA draft failed the literal excerpt check. The composition prompt now specifies matching punctuation and hyphens and receives only the verified passage and brief. The next NVIDIA run completed with different retrieved evidence. This does not establish which character caused the first rejection. Its email exposed an article-agreement issue with October. The final renderer places the month after “from”; a regression assertion covers October.

### Paired comparison

Both emails below use the same original validated Atlassian signal. The second was generated in a separate real Groq composition call against that saved evidence. It did not change the historical run.

**Original**

**AI adoption workshops**

> Hi Avani,
>
> A January 2026 passage about Atlassian caught my attention:
>
> > In our recent workshops, teams practiced with real use cases relevant to their roles.
>
> Would it be worth exploring AI adoption workshops together?

**Final renderer**

**AI adoption workshops**

> Hi Avani,
>
> I was reading about Atlassian in a piece from January 2026. The mention of real use cases caught my eye.
>
> Our focus is AI adoption workshops and skills assessments for enterprise workforce enablement. I thought there might be some overlap with your work.
>
> Would a short conversation about how that might fit be useful?

The revised email names both the workshops and the skills assessments from the seller brief. It asks a low-pressure question and avoids claiming a training gap. “Real use cases” is grounded but less distinctive than the named workshop in the fresh run. The common sentence about overlap still benefits from human editing.

### Complete Phase 3 drafts as originally generated

**AI adoption workshops**

> Hi Avani,
>
> I was reading a January 2026 piece about Atlassian. The mention of AI for the People Team caught my eye.
>
> Our focus is AI adoption workshops and skills assessments for enterprise workforce enablement. I thought there might be some overlap with your work.
>
> Would a short conversation about how that might fit be useful?

Selected score 86.6/100. [Supporting passage at original publisher](https://www.atlassian.com/blog/teamwork/how-workshops-boost-ai-confidence?share=facebook)

**Developer training workshops**

> Hi Jensen,
>
> I was reading a October 2026 piece about NVIDIA. The mention of NVIDIA Nemotron open models caught my eye.
>
> Our focus is developer training workshops for enterprises adopting open AI models on NVIDIA infrastructure. I thought there might be some overlap with your work.
>
> Would a short conversation about how that might fit be useful?

Selected score 88.5/100. [Supporting passage at original publisher](https://nvidianews.nvidia.com/news/nvidia-nokia-and-leading-telecom-operators-turn-networks-into-distributed-intelligence-platforms)

## Render and MongoDB Atlas

1. Use a repository with package.json and render.yaml at its root. Push the verified commit to your chosen Git host.
2. In Atlas select a free cluster or use an existing cluster. Create an application database user with readWrite on signaldraft. Under Connect → Drivers copy its SRV connection string, insert the URL-encoded credentials and set the path to /signaldraft before the query string.
3. In Render select New → Blueprint, connect the repository and branch, and review one free Node web service. Set MONGODB_URI, GROQ_API_KEY, TAVILY_API_KEY and a random DEMO_ACCESS_KEY of at least 16 characters in the private prompts. Keep one instance. The Blueprint sets the provider and model. Render assigns PORT.
4. Copy the service’s outbound IP ranges from the Render dashboard into Atlas Network Access. If the first startup raced this change, redeploy after Atlas applies the allowlist.
5. The Blueprint builds with `npm ci --include=dev && npm run build` and starts with `npm start`. Open /api/health for database readiness. Without a workspace key /api/stats should return 401. Open /new directly, unlock and submit the primary brief. Refresh its detail URL and verify that the saved run is visible.
6. Verify the resource estimate before provisioning anything. The deployment audit records what was verified on the existing hosted service. [Deployment report](DEPLOYMENT_REPORT.md)

[Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Render and Atlas networking](https://render.com/docs/connect-to-mongodb-atlas)
