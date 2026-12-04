# PolicyTrellis Insurance and SmartSupport AI

PolicyTrellis is a fictional U.S. insurance portal and a customer-support engineering demo. The portal includes six insurance guides, calculators, profile access, and browser-local member policy, claim, and billing views. SmartSupport opens from the bottom of any portal page. The same chat workspace is also available at /support.

The assessment deployment uses the existing [PolicyTrellis Render service](https://policytrellis.onrender.com). Follow the deployment runbook to publish this source there.

## Run locally

Use Node.js 22.16+ (Node 24 recommended).

```bash
npm ci
cp .env.example .env
npm run dev
```

Open http://localhost:3000. Use fictional details only. The guest support workspace, guest guidance, vector retrieval, and failure simulations run without external credentials. Use HTTPS or localhost for passkeys and microphone access. No real policy, payment, or claim is processed. Signed-in members can save optional phone, mailing address, and insurance preferences in Your profile → Contact & insurance details. The details endpoint keeps these fields separate from the chatbot session response.

```bash
npm test
npm run build
```

## Browser acceptance tests

Run the build, then use Python Playwright to run the browser tests. The runner starts a localhost server with a temporary SQLite database. Provider and speech fixtures make the tests repeatable.

```bash
npm run build
python3 -m venv .qa-venv
source .qa-venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python qa/policytrellis_browser_qa.py
```

## Reviewer walkthrough

1. Open the footer launcher **Chat with SmartSupport AI**. Keep **Premium · Active** selected and ask “How do I track my claim status?”.
2. Ask “Open a support case for an account login issue.” Watch identify, tier, contract, retrieval, and action events. A repeat of the same request in the same conversation returns the same reference.
3. Choose **Basic · Active** or **Premium · Expired** and compare the simulated workflow. An expired contract or unverified identity routes to simulated human review.
4. Ask “How far is the moon?” to test the confidence gate. Select **LLM timeout**, **LLM rate limit**, or **Plan tier tool failure** and try a billing question. Reset the failure selector before continuing.
5. Open the published site at `/support?voice=1` in a regular desktop Chrome tab. Select **Ask by voice** and allow the microphone if Chrome prompts you. Speak one question and check the live transcript and waveform. Select **Interrupt and ask** during a response, or **Ask next question** once it finishes. Select **Chat** to continue by text with the same conversation history. Embedded previews can block the browser permission prompt.
6. In the portal, create a demo account with a fictional email, open **Your profile**, and review **Profile settings**, **Change password**, **Billing access**, and **Claims**. Register a passkey there to try device-based sign-in.

See [LOOM_WALKTHROUGH.md](LOOM_WALKTHROUGH.md) for a seven-minute recording outline.

## Architecture

- **UI:** React for the embedded and standalone SmartSupport interface. The browser streams named SSE events from a Node.js HTTP application locally or a Worker when hosted. The app shows step states, sources, first-delta latency, total latency, provider, tokens, and estimated cost.
- **Voice:** Browser Web Speech recognition and synthesis, interim and final transcripts, and a microphone-level waveform from an AudioContext analyser. New audio input interrupts synthesis and cancels an active SSE turn. Browser speech support and permission availability vary.
- **Retrieval:** Direct public guidance matches high-confidence FAQ intents before vector search. Pricing and document replies share the product data and calculation modules used by the website. Member questions and claim-reference lookup route to account records before retrieval. Each short policy passage covers one support intent and retains its important limitations. Tier-specific documents are filtered before ranking. The default stores normalized sparse lexical vectors in SQLite or hosted D1 and calculates exact cosine scores in SQL. Insurance-domain synonyms improve paraphrase recall in the sparse index. A relevance threshold, term overlap, and best-versus-runner-up margin gate the answer. When evidence is weak, the agent offers next steps and records a simulated support handoff with a reference. The handoff stores the reference and action type. Requests that require a real insurer’s review receive next steps without an invented coverage decision.
- **Optional retrieval providers:** Qdrant uses the same vectors. The collection and SQLite index version are derived from the vocabulary, policy IDs, tiers, and vectors so updates build a separate index. Supabase pgvector can use OpenAI embeddings. Apply `supabase/relay.sql`, configure the server-only credentials in `.env`, and run `npm run seed:pgvector`. An unavailable external vector store falls back to SQLite/D1 when present or to in-memory cosine search otherwise.
- **Generation:** With `OPENAI_API_KEY`, the model ranks approved policy sentences. The server validates the selection, retains conditions and exclusions, and streams only approved text. Without a key, templates return the approved passage directly. The trace reports which path was used and shows actual model token counts and a cost estimate only when model usage and rates are available.
- **Orchestration:** A bounded state machine verifies synthetic identity, checks the support plan and contract, retrieves restricted policy evidence, and executes an idempotent simulated support case or handoff. All account-action tools are mock tools, even when a portal member has signed in. No credentials are included in chat prompts.
- **Member access:** Server-side SQLite or hosted D1 stores accounts and passkey public keys. Passwords use salted PBKDF2, with the Worker-compatible iteration count shown in source. Member sessions use hashed tokens and HttpOnly cookies. WebAuthn challenges expire and are consumed once. The demo does not verify ownership of the email address or send recovery email. Existing member policy and payment records are browser-local. The portal does not create active policies from pricing estimates.
- **Trade-offs:** The small corpus permits exact SQLite ranking without an external service. The default templates keep the demo deterministic, and configured model generation is constrained to policy evidence. Voice uses browser services, so the live microphone walkthrough should be recorded on a browser with speech recognition support. The sample case store preserves the anonymous reference and action type rather than customer messages.

## Custom domain and public launch

See [CUSTOM_DOMAIN_DEPLOYMENT.md](CUSTOM_DOMAIN_DEPLOYMENT.md) for the owner-operated steps to register a domain, deploy the Worker with D1, configure secrets, attach `www` and apex hostnames, and verify HTTPS. Use [the Render runbook](DEPLOYMENT_RUNBOOK.md) for the assessment deployment. A `.com` domain must be purchased and configured in an account controlled by the site owner.

## CI and production readiness

GitHub Actions installs dependencies, runs the test suite, builds the application, and exercises chat and account access behind an HTTPS proxy. Use [DEPLOYMENT_RUNBOOK.md](DEPLOYMENT_RUNBOOK.md) for Render configuration, persistent storage, live model setup, semantic retrieval prerequisites, and the pre-submission evidence checklist. The `/api/health` endpoint reports configured capabilities without exposing secrets.

## Evidence and deployment checks

### Hosted Qdrant and model observability

1. Use an HTTPS Qdrant cluster. In an untracked local `.env`, set `QDRANT_URL` and a write-enabled `QDRANT_API_KEY`, then run `npm run seed`. The script creates the matching collection and verifies a search.
2. Set the hosted runtime's `QDRANT_URL` and a read-enabled `QDRANT_API_KEY` for that collection. Set `OPENAI_API_KEY` as a hosted secret and `OPENAI_MODEL=gpt-4o-mini`. Redeploy the source used to seed the collection.
3. In the hosted chatbot, leave failure simulation off and ask **Where can I download my billing invoices?** The Observability drawer should show **Qdrant**, model **gpt-4o-mini**, provider token counts, and estimated cost. Use this turn to verify the actual backend. Without a provider key, retrieval-backed turns show **Model key required**. Simulated workflows and policy-only turns show **Policy or workflow only**. If OpenAI reports a quota error, the agent returns approved guidance and shows the provider status.

- Run the tests for shared pricing, claim reference normalization, screenshot questions, policy retrieval, tool failure, and account access before publishing.
- The Homeowners Basic calculation uses $35 fixed monthly plus a $70 variable monthly charge scaled against a $250,000 dwelling limit. This is an educational budgeting model. The rate does not bind coverage or determine a claim payout.
- Verify the live site, microphone, and model-backed usage on the target account before recording. The hosted provider needs a configured key for live model calls. Use `node qa/check-live.mjs https://YOUR-PUBLIC-SITE` to check real provider usage. Append `qdrant` or `pgvector` to check the retrieval path on the same turn.
- An external reviewer needs access to the hosted URL, a source repository, and a recorded walkthrough. A local ZIP and a recording outline are preparatory deliverables.
