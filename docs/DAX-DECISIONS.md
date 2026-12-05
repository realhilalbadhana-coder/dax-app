# DAX technical decision log

| Date | Decision | Why | Source |
|---|---|---|---|
| Dec 4 | Engine is flag-gated (`AGENT_V2`), legacy pipeline kept | Rollback and compatibility until proven | boss rules 8, 9 |
| Dec 4 | Writes pause behind a server-side Confirm card; single use, session bound, 15 min | Approval must not depend on the model | boss rule 13 |
| Dec 4 | Slack/Telegram/Discord/Notion writes blocked even with a card | Boss gate | boss rule 15 |
| Dec 4 | Groq primary | Tool calling verified with real runs | boss decision 10:38 PM |
| Dec 4 | Dynamic tool offering by deterministic scoring + `request_tools` | Full registry on every call caused Groq 429s; boss: no regex simulation of the model's decision, only which tools to offer | boss decision, Phase 2 brief |
| Dec 4 | Bounded 429 retry inside the 90 s cap; honest failure, never fabricate | Boss rule 10 | boss decision |
| Dec 4 | OpenRouter fallback behind its own flag, default off, free model only | Free: 20 RPM, 50/day; no $10 credit | boss decision |
| Dec 4 | NVIDIA NIM not used | Phone OTP, inputs logged, prototyping-only free terms | research, reported 10:31 PM |
| Dec 4 | APInex not used | Unknown reseller, 4-month-old domain, crypto/gambling promo, unverifiable model | due diligence, reported 10:37 PM |
| Dec 4 | System rule 8 added: no claim of a card or prepared action without a tool result in this turn | Real test: the model claimed a card without calling a tool when the tool was not offered | real Groq test, Dec 4 11 PM |
| Dec 4 | Confirm route is `/api/akit/*` | `/api/agent*` is swallowed by an existing route regex | code inspection |
