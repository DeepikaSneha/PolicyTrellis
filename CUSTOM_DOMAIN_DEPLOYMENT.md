# PolicyTrellis public launch and custom `.com` domain

## Important: a `.com` domain is a separate purchase

The current `*.chatgpt.site` address is a platform-hosted preview address. Source code cannot rename it. To use `https://www.yourdomain.com`, you must register a domain you control and deploy this application on a hosting provider that supports custom domains and HTTPS certificates.

The project contains a Worker build (`npm run build`) and a D1-oriented hosting configuration. A Cloudflare Workers + D1 deployment is a natural fit, but the account, database binding, secrets, and domain must be configured by the owner.

## Before buying a domain

1. Decide the exact public brand/domain spelling. `policytrellis.com` is only a candidate name; its availability and trademark status have not been checked here.
2. Search the exact name with a domain registrar and check relevant trademark/business-name conflicts before purchase.
3. Buy the domain in your own registrar account. Enable registrar account MFA and domain auto-renewal.

## Cloudflare deployment outline

1. Create/verify a Cloudflare account and add the purchased domain to it.
2. Update nameservers at the registrar if Cloudflare asks you to do so. Wait for DNS activation.
3. Create a Cloudflare D1 database and apply the SQL migrations in `drizzle/` in numeric order. Confirm the expected D1 binding name is `DB` or update the Worker configuration consistently.
4. Configure the Worker build/deploy using the generated `dist/server/index.js` entry point and static assets bundled by `scripts/build-worker.mjs`.
5. Set the D1 binding `DB` and server-side secrets such as `OPENAI_API_KEY`, `OPENAI_MODEL`, and whichever vector provider credentials you have configured. Never put secrets in frontend files, Git, or `.env.example`.
6. If using Supabase pgvector, apply `supabase/relay.sql`, set `SUPABASE_URL` and `SUPABASE_SERVER_KEY` as Worker secrets, and run `npm run seed:pgvector` from a trusted local environment. If using Qdrant, seed the collection and configure the Worker with its URL and read-only API key.
7. Deploy the Worker and test `/api/health`, authentication, chat, all mock tools, failure paths, and voice on the deployed HTTPS hostname.
8. In Cloudflare Workers > Settings > Domains & Routes, attach the apex domain and `www` hostname to the Worker. Configure the preferred canonical hostname and redirect the other hostname to it. Confirm HTTPS is active.
9. Re-run the full test suite and production build, then record the Loom walkthrough and share the GitHub repository and live URL.

## Launch blockers / limitations to resolve

- The current browser voice implementation uses Web Speech recognition and synthesis. It is not a server-side, full-duplex realtime voice model. Browser support varies. If the assessment reviewer expects natural barge-in while the assistant is speaking, implement and test a realtime voice transport before claiming that requirement is complete.
- The current chat route streams text to the browser as SSE. The OpenAI request now also consumes provider SSE, but the model returns a JSON selection plan that must be validated before policy text is sent to the user. This preserves grounding; it does not make the assistant's speech audio itself a realtime audio stream.
- The mock identity, tier, contract, and support-case tools are synthetic assessment fixtures, not connections to a real insurer.
- A public domain does not make this a production insurance service. Do not collect real identity, medical, payment, or policy documents. Add privacy, security, abuse protection, monitoring, backups, and legal review before any real-customer use.
- Do not describe deployment, provider connectivity, DNS, or domain ownership as verified until each has been tested in the owner's accounts.
