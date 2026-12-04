# Seven-minute PolicyTrellis recording outline

Use screen plus webcam in Loom. Open the public `/support` page in desktop Chrome and allow microphone access. Keep the observability drawer open.

| Time | On screen | Explain |
| --- | --- | --- |
| 0:00–0:45 | PolicyTrellis homepage, guide and member menu | The site is a fictional insurance portal and support demo. Point out Profile, Claims, Billing, and the SmartSupport launcher. |
| 0:45–1:50 | SmartSupport text chat | Ask how to track a claim. Show the partial response, the cited policy, tool durations, total latency and token/cost status. State whether the demo is using policy templates or a configured model. |
| 1:50–3:05 | “Open a support case for an account login issue.” | Follow identity, plan tier, contract, retrieval, and case creation. Show the reference. Change to an expired fixture and compare the guardrail. |
| 3:05–4:05 | Out-of-scope question and failure selector | Ask “How far is the moon?” and show the simulated handoff. Try the LLM rate-limit scenario with a billing question and show the grounded fallback. |
| 4:05–5:40 | Voice toggle and conversation | Ask a billing question in text, then select Live voice and Ask by voice in the same tab. Show the live transcript and waveform. When the microphone stops, select Interrupt and ask during playback, then ask a follow-up. Switch back to text and show the same history. |
| 5:40–7:00 | README, policy records, server code | Explain one intent per chunk, tier filters, cosine/overlap/margin thresholds, non-replayed writes, and the demo’s optional vector and model backends. |

Use fictional examples throughout. After recording, check that the Loom audience can view the video before submitting the three links.

If the provider key is absent, show the policy-template indicator and explain that the token and cost fields depend on a real model call.
