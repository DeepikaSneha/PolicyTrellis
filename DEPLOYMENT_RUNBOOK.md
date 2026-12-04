# PolicyTrellis deployment and verification runbook

## What this project currently is

PolicyTrellis is an insurance-support demonstration using a fixed, synthetic policy corpus and simulated account tools. It is not connected to a real insurer, payment processor, claims platform, or customer identity provider. Never enter real member, health, payment, or identity information.

## CI

The GitHub Actions workflow at `.github/workflows/ci.yml` runs on pushes and pull requests to `main`:

1. Installs the exact dependency tree with `npm ci`.
2. Runs `npm test`.
3. Builds the production client and server with `npm run build`.

A green local test run is not a substitute for a green GitHub Actions run. The workflow must complete successfully in the actual GitHub repository before submission.

## Render Web Service

Use these settings for the existing Node service:

- Runtime: Node
- Branch: `main`
- Build command: `npm ci --include=dev && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`
- Node version: `22.16.0` or newer (the package requires `>=22.16`)

Render's `RENDER_EXTERNAL_URL` tells the Node adapter which public origin browsers use. If serving reviewers on a custom domain or through another HTTPS proxy, set `PUBLIC_ORIGIN` to the canonical origin, such as `https://support.example.com`, and use that URL in the browser. This lets chat and account requests pass same-origin checks and gives HTTPS sessions secure cookies.

For the existing assessment service, use `https://policytrellis.onrender.com`. In Render, deploy the latest commit from the linked `main` branch. A stale `PUBLIC_ORIGIN` from another deployment can prevent sign-in, so remove that override for the default Render hostname or set it to `https://policytrellis.onrender.com`.

After every deploy, open `/api/health`. It reports whether the model key, dense-embedding configuration, member database, and retrieval backend are configured. It does not prove that external provider credentials work; run a real authenticated test request as well.

Open the site in a private Chrome window. Choose **Create account**, use fictional details, and verify **Your profile** and **Sign out** appear. Open **My policies** and check for the empty state. Sign out, sign in with that account, and refresh to confirm the session persists. Then open `/support?voice=1` on the Render hostname to test the mic before recording.

## Persistent member database

The Node server uses SQLite. Render's default filesystem is ephemeral. If member accounts and passkeys must survive restarts and deploys, attach a persistent disk to the service in Render and set:

`EVERSURE_DB_PATH=/var/data/policytrellis.sqlite`

Set the disk mount path to `/var/data`. Persistent disks may require a paid Render plan. Without the disk, account/passkey records may be lost when the instance is replaced. Do not claim persistent storage until the disk is attached and a restart-persistence test passes.

## Live model generation

The application supports OpenAI chat-completion streaming when `OPENAI_API_KEY` is configured. Set these in Render Environment:

- `OPENAI_API_KEY`: secret API key created in the OpenAI API platform
- `OPENAI_MODEL`: `gpt-4o-mini` (or another model enabled for the API project)

A ChatGPT subscription is separate from API billing. If there is no API key or API billing is not active, model generation remains disabled and the application uses approved policy-template fallback. The key must be entered as a secret in Render, never committed to GitHub or placed in frontend JavaScript.

After configuring the key, redeploy and ask a question that requires a policy retrieval. The Observability panel must show the actual model provider and token usage. A public-guide response may correctly show no model call.

## Dense semantic retrieval

The default offline index is a sparse lexical vector index with insurance-domain synonym expansion. It is not dense semantic retrieval. Qdrant in this codebase is seeded from the same sparse vectors.

For dense semantic retrieval, configure Supabase pgvector and the OpenAI embeddings API:

1. Create a Supabase project.
2. Apply `supabase/relay.sql`.
3. Set `SUPABASE_URL`, `SUPABASE_SERVER_KEY`, and `OPENAI_API_KEY` as server-side Render secrets.
4. Run `npm run seed:pgvector` from an environment with those credentials and network access.
5. Redeploy and verify `/api/health` reports `supabase-pgvector-dense`.
6. Ask several paraphrased questions and verify the Observability panel identifies the pgvector path.

Without those credentials and a successful seed, semantic retrieval is not active. A configured URL alone is not proof.

## Voice

Voice capture uses browser Web Speech recognition and browser speech synthesis. It is browser-native voice, not a server-side real-time speech model or a dedicated streaming voice AI provider. Test microphone permissions, speech recognition, interruption, transcript accuracy, and browser compatibility in Chrome over HTTPS.

## Production safeguards and limitations

- The chat endpoint enforces same-origin checks when an Origin header is supplied, an 8 KB request-body limit, and a per-instance IP request limit.
- The in-memory rate limiter is a basic abuse-control layer. For a multi-instance production deployment, add a shared rate limiter or edge/WAF rule.
- Support cases and identity/tier/contract checks are synthetic demonstrations. No real case is filed and no real account action is performed.
- Account access uses the configured server database, but the demo does not verify email ownership or send recovery email.
- Before real public customer use, obtain security/privacy review, legal approval, insurer data/API integrations, shared durable storage, monitoring/alerting, backups, and operational support procedures.

## Submission evidence checklist

- [ ] GitHub Actions workflow is green on the submitted commit.
- [ ] Render deployment for that same commit is live.
- [ ] `/api/health` matches the intended configuration.
- [ ] If using member accounts, confirm persistent disk and verify records survive a redeploy/restart.
- [ ] If claiming live model generation, verify a real provider call and token metrics.
- [ ] If claiming dense semantic retrieval, verify Supabase pgvector and paraphrase tests.
- [ ] Verify voice in the target browser and document browser-native limitations.
- [ ] State clearly that tool actions and insurer integrations are simulated.
