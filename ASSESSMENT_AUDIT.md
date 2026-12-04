# PolicyTrellis assessment verification

PolicyTrellis uses a fictional insurance corpus, mock account fixtures, and simulated support cases. The reviewer workflow is available from `/support`.

| Assessment area | Implementation and evidence |
| --- | --- |
| Streaming chat and observability | React renders live SSE tool steps, cited policy evidence, prompt information, and time to first response and total latency. The provider path reports actual usage and estimated cost when the upstream response supplies token counts. |
| Voice and shared session | Browser Web Speech provides interim transcripts and audio playback. An AudioContext analyser drives the waveform. Interrupting stops playback or aborts the active SSE turn. Voice and text use the same workspace and preceding question. Use desktop Chrome at the public URL to check the physical microphone. |
| Vector grounding | SQLite or hosted D1 stores versioned sparse vectors and calculates cosine scores in SQL. Tier filters, overlap, and score thresholds gate grounding. Qdrant and Supabase pgvector are configurable alternatives. |
| Low-confidence handling | Weak evidence can trigger a simulated handoff with a reference and contact guidance. The agent declines to decide claim coverage or guess at real account data. |
| Multi-step orchestration | The case flow streams the identity, tier, contract, policy retrieval, and simulated action steps. Ineligible cases route to handoff. Retrying an eligible case in the same session returns its existing reference. |
| Resilience | The provider timeout and rate-limit fixtures exercise grounded fallback. The plan-tier failure fixture exercises the support escalation path. |
| HTTPS launch | The Node adapter uses Render's public origin or the configured `PUBLIC_ORIGIN`. The regression test verifies streamed chat, secure session cookies, and rejection of requests from another origin. |

## Account access fixes

The original Render deployment returned HTTP 403 on a registration request from its own HTTPS origin. The Node adapter now uses the configured public origin behind the proxy and preserves same-origin validation.

The portal keeps Create account and Sign in visible in guest mode, preserves the requested member page after authentication, and displays a clear message if the account API returns a page instead of account data.

## Local verification

- Clean dependency install and production build using Node 24.
- 35 passing automated tests covering the agent, provider fixtures, account routes, insurance guidance, and voice capture.
- A passing HTTPS proxy regression against the production Node bundle.
- Eleven passing Chromium browser tests for the guest-to-member flow, failed sign-in, malformed API responses, saved profile and claim lookup, streamed workflows, guardrails, shared history, and simulated speech capture and interruption.
- Manual browser verification of account creation, My policies empty state, sign-out, and sign-in with the same fictional account.

The local verification ran with the sparse index and policy-template mode. Live model token and cost values require a working OpenAI API key and a model call. The provider tests use fixtures. Dense pgvector retrieval requires a seeded database and working embedding credentials.

Use [DEPLOYMENT_RUNBOOK.md](DEPLOYMENT_RUNBOOK.md) for hosting and provider setup. Use [LOOM_WALKTHROUGH.md](LOOM_WALKTHROUGH.md) to record the screen and webcam demo.

This release was verified locally and with a proxy simulation. Deploy it to the existing Render service and run the account and microphone checks there before recording Loom.
