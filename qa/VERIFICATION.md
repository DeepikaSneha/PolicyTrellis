# PolicyTrellis QA fixes

| Finding | Verified behavior |
| --- | --- |
| `Account login help` lacked a guidance link | The embedded chatbot opens the sign-in help page. |
| Pet insurance follow-up lost its topic | The document follow-up shows the pet checklist and links to the pet documents guide. |
| Invoice reply gave receipt instructions | The answer directs members to the issuing insurer for official invoices and links to PolicyTrellis Billing & payments for planning records. |
| Low-confidence turns only asked for clarification | The app records a simulated handoff with a reference and gives a contact link. A preview never writes a handoff. |
| Observability used a generic model label | The drawer distinguishes a missing key, policy-only turns, and provider failures. With provider usage, the drawer shows input tokens, output tokens, and estimated generation cost. |
| Live voice needs device verification | Chromium fixtures verified transcript, waveform, mic-track release, interruption, and shared chat history. Real microphone and speech service behavior still need a check on the published page. |

## Run the checks

```bash
npm ci
npm test
npm run build
python qa/policytrellis_browser_qa.py
```

The browser runner needs Python Playwright and Chromium. See the README for the one-time installation commands.

The provider test used a fixture with 200 input tokens, 20 output tokens, and an estimated generation cost of $0.000042. Those values are test evidence. Hosted policy templates work without credentials. Real model usage requires the hosting service to have a valid server-side `OPENAI_API_KEY` and access to `gpt-4o-mini`. The same deployed billing turn verifies the external vector provider when Qdrant is configured and seeded.

```bash
node qa/check-live.mjs https://YOUR-PUBLIC-SITE
node qa/check-live.mjs https://YOUR-PUBLIC-SITE qdrant
```

The updated source was verified locally. The hosted build, real external providers, and physical microphone were outside that verification. The assessment’s Loom walkthrough remains a separate deliverable.
