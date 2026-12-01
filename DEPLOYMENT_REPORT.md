# SignalDraft AI deployment audit

Audited on 1 December 2026. The hosted app is ready for a supervised Zamp case-study demo. Search coverage, provider limits and Render free-instance startup can affect a fresh run. Keep the saved Atlassian run available during the demo. [Hosted application](https://signaldraft-ai.onrender.com) · [Repository](https://github.com/sumankr247/signaldraft-ai) · [Demo guide](DEMO_GUIDE.md)

## Release and availability

- Audited application revision `bf3978f4446af1eb280ab34e1645ca7cb19c4fe0`. GitHub accepted the push and Render returned that exact commit in the `X-SignalDraft-Revision` header. The hosted page loaded the same asset names as the verified production build.
- The home page, intake route and authenticated run deep links loaded. Public health returned HTTP 200 and `{"status":"ok"}`. Requests to the stats and runs endpoints without a workspace key returned HTTP 401.
- **36 automated tests passed**, with zero failures or skips. The workflow tests used real local MongoDB with provider fixtures. The Vite production build passed. The hosted browser runs exercised the configured real providers.

## Hosted browser verification

| Run | Observed outcome |
| --- | --- |
| [Avani Prabhakar, Atlassian](https://signaldraft-ai.onrender.com/runs/6b0e5877c1f1c9f9a5ae88a1) | Confirmed identity and selected the ShipIt evidence at **86/100**. The source, quote and all four weighted contributions were visible. Saved an edited draft, approved it, copied it and compared the clipboard with the edited body. The edited draft and approval survived reload and remained visible after the deployment. |
| [Jensen Huang, NVIDIA](https://signaldraft-ai.onrender.com/runs/6b0e594c2919c93b03dec263) | Confirmed identity and generated a draft from NVIDIA developer-training evidence at **79.2/100** on the deployed fix. The email is usable as a backup demo. The CEO is a broad buying persona for a training offer, and the introduction is less specific than Atlassian's. |
| [Atlassian with an unrelated farm-equipment offer](https://signaldraft-ai.onrender.com/runs/6b0e595d2919c93b03dec281) | Confirmed identity. All three candidates were excluded, and the run stopped before drafting. The page showed low relevance scores and separate evidence exclusions. |

The final dashboard showed **7 total, 0 active, 1 pending review, 2 approved, 4 insufficient evidence, 0 failed and 0 interrupted**. All seven persisted rows were visible and matched the counters. Regression tests separately exercised nonzero active, failed and interrupted counts.

## Review of the original stops

| Stored run | Assessment |
| --- | --- |
| [Xenotix Labs, CTO](https://signaldraft-ai.onrender.com/runs/6b0e5412c1f1c9f9a5ae8708) | The stop was justified for the supplied CTO title. The cited profile lists co-founder at Xenotix Labs and CTO at Verdicto. Those roles can coexist, so the on-screen explanation overstated the conflict. |
| [Verdicto, CTO](https://signaldraft-ai.onrender.com/runs/6b0e5559c1f1c9f9a5ae874c) | The retrieved excerpt was consistent with the supplied employer and role, but the literal evidence placed the full name apart from the role. That makes the citation requirement conservative. The candidates shown were a heading, a reshared post and a sales job duty, so the record still lacked a clearly usable signal for outreach. |
| [Xenotix Labs, co-founder](https://signaldraft-ai.onrender.com/runs/6b0e55a9c1f1c9f9a5ae8762) | The retrieved profile title supported the submitted role, but the model could not cite a matching passage. The visible candidate text was general services and positioning. The source format may cause a false negative on identity, and the stored candidates do not justify generating a draft. |

The extraction prompt now distinguishes insufficient corroboration from a genuine conflict and allows for concurrent roles at different companies. Draft eligibility still requires the literal identity and signal checks. The historical runs remain available for review.

## Intermittent network error

The prior polling code preserved last-loaded history and displayed the next request's raw error. This explains how history could appear beside “Failed to fetch.” The original Render interruption was not observed during the audit, so its trigger is unknown. A local browser test against the production build injected a Render-style HTTP 503. The dashboard kept the history visible, displayed a clear status, retried automatically and cleared the warning when the next request succeeded.

Browser requests now have a 15-second deadline, and transient failures back off to a maximum of 30 seconds between polls. Users can retry immediately once the current request finishes. Writes require an explicit retry or state check, and research submission uses its existing idempotency key. Render can take about a minute to wake a free instance after idle time. [Render idle behaviour](https://render.com/docs/free#spinning-down-on-idle)

## Credential audit and limitations

- A redacted Gitleaks scan found no leaks in reachable Git history. `.env` and `node_modules/` are ignored and absent from tracked paths. The local and served JS/CSS, public HTML, health response and unauthenticated API responses had no configured local credential matches or checked provider-key and authenticated MongoDB URI patterns.
- Reviewed the protected response serializers, persisted provider metadata and server logging calls. They emit run records and bounded error metadata. Production provider keys and database connection settings stay on the server. The authenticated workflow produced no browser warnings or errors during the observed checks.
- The production workspace key is deliberately sent from the unlocked browser to the same-origin API for authentication. Share it privately for the demo. The private Render runtime log stream was outside the public verification surface.
