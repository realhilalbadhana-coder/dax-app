# DAX Master Roadmap

Direction set by the boss (Dec 4, 2026). Work phase by phase. A phase is complete only when its acceptance criteria are met and tested, not when the code builds. Status words: DONE (tested), IN PROGRESS, PENDING, BLOCKED. Last updated: Dec 6, 2026 (Phase 6 DONE; Phase 7 memory part 1 merged as a210f49, reminders part 2 on branch). agent-v2-p2 merged to main and deployed with AGENT_V2 OFF (verified); boss decisions recorded below.

## Baseline (verified)
- Production: commit `549634f` (main, merge of PR #3, `agent-v2-p2`), manual Render deploy on Dec 5, 2026 ~8:40 AM IST. Auto-deploy is off. Previous production `824bb35` is the rollback target.
- `AGENT_V2` is NOT set in production and `AGENTKIT_OR_FALLBACK` is not set. The v2 engine is shipped but dormant; production chat uses the legacy path.
- Post-deploy checks (Dec 5): `/` 200; `/api/app/version` 200 (versionCode 90, 5.9.35-native, unchanged); pong check on `groq:openai/gpt-oss-20b` returned 200, text `pong`, no activity frames. There is no `/api/health` route (404). The full regression suite was not run against production; locally it is 71 tests = 69 pass + 2 todo + 0 fail in both flag modes. No connector or agent write was exercised on production.

## Boss decisions (Dec 5, 2026, relayed by Hilal)
1. APPROVED: merge `agent-v2-p2` to main and manual deploy with `AGENT_V2` OFF. Done (above).
2. APPROVED architecture change: ALL legacy and v2 writes go through ONE central server-side approval gateway. Audit and classify the legacy writes first (below), then implement confirmation, user and session ownership checks and blocked-action enforcement. No write executes before confirmation. Legacy writes must not break suddenly: migrate behind a flag and test with mocked connectors. Slack, Telegram, Discord, Notion writes stay blocked. The gateway is its own reviewed step: no deploy without a test report and a separate approval.
3. APPROVED: no English-only rule for chat replies. DAX replies in the user's language (English, Hinglish in Roman script, Hindi, others). UI strings stay English.
Order of work: (1) this doc, (2) language matching on its own branch and PR, (3) central write gateway on its own branch and PR. Tier 1 writes first, then Tier 2.

### Write classification (21 write actions, 19 services)
- Tier 1, private create/append, easy to undo by hand (11): todoist_add_task, raindrop_save_bookmark, trello_create_card, trello_move_card, asana_create_task, linear_create_issue, clickup_create_task, monday_create_item, airtable_create_record, gitlab_create_issue, jira_create_issue.
- Tier 2, creates a resource or file in the account, costlier to clean up (6): dropbox_upload (autorename, never overwrites), canva_create_design, miro_create_board (forced private), bitbucket_create_repo, sentry_create_project, vercel_create_project.
- Tier 3, outbound to people or channels, BLOCKED by default (4): slack_post_message, telegram_send_message, discord_post_message, notion_create_page.
- Tier 1 + Tier 2 = the 17 live legacy writes. GitHub writes (2-github.js, protected, unchanged) already use a session-owned Confirm card with a 15-minute action id.
- Resolved-target gaps the gateway card must show: airtable (first base and table), asana (first workspace), linear (first team), gitlab (most recent project), jira (first project), trello (first list when none matches).

### Gateway requirements (boss, Dec 5)
One server-side approval path for legacy and v2 writes. Single-use ids, 15-minute expiry. Strict user and session ownership. The card shows the actual resolved target or resource. Audit records for proposal, approval, rejection, expiry and execution. Blocked actions enforced centrally, also after confirm. No write before a successful confirm. Safe migration so the 17 legacy writes never silently execute unconfirmed. Preserve existing protections and the GitHub confirm behavior. Test every action with mocked connectors before any production write test.

## Milestone status (Dec 6, 2026)
Review authority changed Dec 5, 5:16 PM (Hilal): Hilal now reviews and merges code PRs himself phase by phase when each phase passes its own tests. Still needs his explicit yes each: production deploy, AGENT_V2 or DAX_WRITE_GATE in production, any real-provider write or test instance, paid services, protected files. Production is NOT deployed from main; live = `549634f`, rollback target `824bb35`.
| Milestone | PR | Branch | Scope | Status |
|---|---|---|---|---|
| M1 | #4 | docs-roadmap-dec5 | This roadmap + connector audit, docs only | MERGED (`30a0fcb`) |
| M2 | #5 | lang-matching-dec5 | Reply language matching in system prompts; write-success facts language-neutral English; tests/language.test.js | MERGED (`22ff7a3`) |
| M3 | #6 | gateway-dec5 | Central write gateway (12-writegate.js) wired into 5-connectors.js, 6-server.js, 11-agentkit.js; tool-history ledger | MERGED (`f1ecaf6`) after boss's 3 review fixes; main head `f1ecaf6` |
| M4 | #7 | planning-dec5 | Phase 4: plan_steps tool + server plan state, safe parallel read batches, one bounded retry, plan resume | MERGED (`e831705`) |
| M5 | #8 | phase3-dec5 | Phase 3 part 1: per-action write schemas | MERGED (`b3a5746`) |
| M6 | - | phase3-verify-dec5 | Phase 3 part 2: post-write result verification on 6 of 21 write actions | MERGED (`48c521a`) |
| M7 | #11 | phase3-tests-dec5 | Phase 3 part 3: fake-host read tests for all 32 account connectors | MERGED (`6206238`) |
| M8 | #12 | phase3-writes-dec5 | Phase 3 final: fake-host tests for the 11 remaining allowed write handlers | MERGED (`427a695`) |
| M8b | #13 | v2-step-budget-dec5 | v2 step budget: bookkeeping iterations count half a model step; prompt tightened | MERGED (`7ffd72c`), deployed to prod |
| M9 | #14 | phase6-office-dec6 | Phase 6 part 1: XLSX/PPTX/CSV attachment reading + 10 tests | MERGED (`78e88b0`) |
| M10 | #15 | phase6-create-dec6 | Phase 6 part 2: create_file tool (CSV/XLSX/DOCX/PDF/PPTX) + owner-locked downloads + 11 tests | MERGED (`4976776`) |
| M11 | #16 | phase7-memory-dec6 | Phase 7 memory part 1: remember tool (user + chat scope) + 6 tests | MERGED (`a210f49`) |
| M12 | - | phase7-reminders-dec6 | Phase 7 part 2: reminder tool (add/list/cancel) + due surfacing + 6 tests | On branch; suite 203 = 201 pass + 2 todo + 0 fail both modes |

Dependencies: #4 is docs-only and independent. #5 branches off main. #6 is stacked on #5 (contains the #5 commits) and must be merged only after #5. Real Groq language tests passed on #5 (single-turn and 4-turn). Gateway suite on #6 head `033842b`: 106 tests = 104 pass + 2 todo + 0 fail in both AGENT_V2 modes, all with mocked connectors.

### Tool-history accuracy issue (found Dec 5, fixed on #6)
Real-model finding: in a 4-turn real Groq run the model said it had called todoist_read twice when the server had run it 3 times. A model can miscount its own earlier tool calls, so any self-reported recap of tool use is unreliable. Fix on `gateway-dec5`: a server-side tool-history ledger in 11-agentkit.js. The server records each executed tool run per turn (per user+chat Redis key, 24 h TTL; blocked runs and request_tools are not counted) and injects the exact per-turn counts as a system message ("Never guess or round them") before the model answers a later turn. Regression test tests/tool-history.test.js (3 tests): exact counts across turns, multi-tool single turn, no history message on the first turn, per-user ledger isolation. Negative control: on the pre-ledger build tests 1-2 fail, so the test detects the fix.
Known limits of the M3 work: the ledger key is session-scoped when the client sends no chatId; server-built card text is fixed English; connector labels on cards appear only when the lookup objects carry names; the gateway is mock-tested only - no real provider write has run through it; merging #6 changes production write behavior because the gateway covers the legacy path too, so it needs its own approval. Boss review fixes (Dec 5, on the branch): one approval executes exactly ONE mutating provider request (an identical repeat is stopped); rollback `DAX_WRITE_GATE=0` is fail closed - it DISABLES legacy writes and never restores unconfirmed direct writes; a runtime guard stops any mutating request through raw http/https/undici during a gateway run, and static tests prove the writer code uses only the intercepted global fetch. Suite on the updated branch: 112 tests = 110 pass + 2 todo + 0 fail in both AGENT_V2 modes (tests/writegate-hardening.test.js added).

## Gates that always hold
No production deploy or `AGENT_V2` in production without a reviewed test report and explicit approval. No paid services or credits. Slack/Telegram/Discord/Notion writes stay blocked. Delete, overwrite and public-share actions stay disabled. No edits to protected files (`2-github.js`, `2-auth.js`, `17-weather.js`) without approval. Never fake results.

## Phases

### Phase 1 - Real Agentic Engine: IN PROGRESS (core DONE, closing)
Scope: native model tool calling, dynamic tool selection, bounded loop, server-side approvals, legacy compatibility.
Depends on: nothing.
Acceptance criteria and state:
| Criterion | State | Evidence |
|---|---|---|
| Native tool calling, results fed back to model | DONE | agent-v2 tests; real Groq 1-3 lookup chains |
| Bounded loop 6 model calls / 10 tool runs / 90 s | DONE | bounds + wall-clock tests (mutation-proven); real 5-lookup chain stopped honestly at the step cap |
| Writes never run before server-side Confirm; single use; session bound; blocked writes re-checked | DONE | write-gating, blocked-writes, tampered-proposal tests; real model produced a Confirm card and nothing executed |
| Legacy pipeline unchanged when flag off or pre-stream failure | DONE | regression suites in both flag modes |
| Dynamic tool selection (only relevant tools offered) | DONE locally | relevance scoring + request_tools, see DAX-ARCHITECTURE.md; unit + real tests |
| Real Groq tests | DONE for small and medium chains | heavier chains depend on free-tier limits |
| Android Confirm card | UNTESTED | generic card shape only verified on web |
Remaining: boss review of this report; Android check.

### Phase 2 - Provider Intelligence: IN PROGRESS (code + fake tests done, real tests partial)
Scope: Groq primary, OpenRouter fallback, adapters, rate-limit handling, request budgets, controlled recovery.
Depends on: Phase 1 engine.
Done locally: pacing between model calls; bounded 429 retry (max 2 per provider per call, Retry-After honoured, capped 8 s, only inside the 90 s cap); OpenRouter adapter behind `AGENTKIT_OR_FALLBACK=1` (default off), free model only; per-call provider audit; honest failure text after a persistent 429.
Not done: real in-loop fallback test with a live OpenRouter key inside the server (key not exported to the test server); model compatibility matrix; per-user request budgets; persistent fallback key setup (separate approval).

### Phase 3 - Connector Intelligence: IN PROGRESS (audit done, nothing built yet)
Audit all connectors, standardise schemas, missing read/write actions, per-service permission policy, result verification. Depends on Phase 1. Acceptance: every connector has a tested read path and (where allowed) a confirm-gated write path; verified results returned to the model.

Audit, Dec 4 2026 (read-only code inspection; nothing changed):
- 32 account connectors in 5-connectors.js; all 32 have a read handler. 12 are read-only by design: huggingface, cloudflare, gdrive, gmail, gcal, gdocs, gsheets, ics, render, netlify, figma, stripe.
- 21 write actions on 19 services (trello has create and move). Default DAX_BLOCK_WRITES blocks 4 (slack_post_message, telegram_send_message, discord_post_message, notion_create_page); 17 are allowed.
- 26 no-account public sources: 15 in connectors.js (wikipedia, openlibrary, crossref, arxiv, frankfurter, hackernews, stackexchange, npm, pypi, itunes, wikidata, archive, devto, trivia, osm) and 11 in conn2.js (prayer, airquality, route, worldtime, crypto, stocks, food, news, domain active; holidays and translate dormant).

Findings (reproducible, from code):
1. LEGACY WRITE GAP (pre-existing, important; boss decision Dec 5: close it with the central write gateway, see Boss decisions; status: BUILT on PR #6 (`gateway-dec5`), mock-tested, awaiting review; not merged, not deployed): with AGENT_V2 off, the legacy write path runs the 17 non-blocked write actions DIRECTLY, no confirmation card; only the 4 in DAX_BLOCK_WRITES are gated (5-connectors.js writeContext). In v2 every write pauses for a server-side Confirm. Boss rule 13 says all writes follow confirmation rules. Recommendation, needs a decision, not changed: once v2 is approved on, route every write intent through the v2 Confirm path (or block all legacy writes).
2. DONE Dec 5 (branch phase3-dec5): one generic WRITE_SCHEMA replaced by a schema per write action (WRITE_SCHEMAS in 11-agentkit.js) - exactly the fields each handler reads, required[] where the handler hard-fails (raindrop url; monday name+board; trello_move_card card+list; todoist content). Also fixed a real mismatch the generic schema hid: miro_create_board reads args.description, which the generic schema never listed. Tests tests/write-schemas.test.js (unit: all 21 actions covered, required fields declared, no unused fields; e2e: offered tool carries the per-action schema).
3. PARTLY DONE Dec 5 (merged, `48c521a`): post-write result verification (boss rule 12). A shared vfy helper re-reads the created object after a successful write and appends "Verified: <fact>"; a failed or empty re-read is reported in parentheses and never breaks the write result. Wired into 6 of 21 write actions: todoist_add_task, trello_create_card, raindrop_save_bookmark, gitlab_create_issue, linear_create_issue, monday_create_item. The other 15 (mostly message posts and one-object-per-call creates whose provider response is the only confirmation available) are not yet wired. Tests tests/write-verify.test.js (unit: vfy success/empty/throw branches; e2e: confirmed write re-reads exactly once, verified fact in the result, link extraction unaffected).
4. Test coverage per connector: only todoist (read), the 4 blocked writes, plus mentions for google services, trello, render and ics. Most read handlers and all 17 allowed write handlers have no per-service test. Phase 3: a fake-host test per connector.
   PARTLY DONE Dec 5 (branch phase3-tests-dec5): all 32 account-connector read handlers now have a fake-host test (tests/connector-reads.test.js, 32 subtests; one canned mock per host; asserts the handler completes and the mocked data reaches the reply; v2 reads call the same READ map). DONE Dec 5 (branch phase3-writes-dec5): the 11 allowed write handlers not covered by the writegate and write-verify suites now have a per-service fake-host test (tests/connector-writes.test.js, 11 subtests: a Confirm card comes back, confirm executes the write once against the mock, the success string is returned; jira and sentry use the documented honest-failure bar where one canned JSON per host cannot satisfy a multi-shape call chain). Every allowed write handler now has a per-service fake-host test.
Improvements made during the audit night (committed): request_tools accepts non-exact names via the same scoring (real-model finding: the model asked for "todoist" instead of "todoist_read" and got nothing); offering is service-family based with light stemming (real-model finding: "tasks" matched nothing and only the write tool of a service could be offered without its read tool).
5. Write success strings are Hinglish ("task bana", "ho gayi"). Decided Dec 5: replies follow the user's language (language matching, next on the order of work), so these strings become language-neutral facts for the model to phrase.
6. Public sources holidays and translate are shipped dormant; translate documents its privacy limit. OK.

### Phase 4 - Advanced Planning: DONE on branch planning-dec5 (Dec 5)
Shipped in 11-agentkit.js:
- plan_steps tool: the model records a plan (max 12 steps, ids, depends_on), updates step status (done/failed/skipped + note), or cancels (remaining steps become skipped). The plan lives server-side in Redis per user+chat (24 h TTL), so it survives model mistakes.
- Resume: at the start of a turn an open plan is injected as a system message ("OPEN PLAN FROM EARLIER") with exact per-step state and dependencies; after a cancel nothing is injected.
- Safe parallelism: a batch of 2+ offered read-only calls (read/public/public2/search kinds only - never a write, never a meta tool) runs concurrently; results map back to their exact tool_call_ids; the 10-run-per-turn cap still holds inside a batch (over-cap calls get the limit notice instead of running).
- Bounded retry: a failing read/public/search tool is retried once after 500 ms only for transient errors (429, 5xx, timeout, ETIMEDOUT, ECONNRESET); the activity stream shows "retrying once"; the final failure says "(tried twice)". Writes are never retried.
- SYS rule 9: plan first for multi-step requests, follow dependency order, mark failures honestly.
Acceptance met: tests/planning.test.js (5 tests) proves a failing step ends honestly with the turn completing and nothing invented, plan state resumes exactly across turns, a two-read batch runs concurrently (two 1000 ms reads in ~1000 ms) with correct result mapping, and a write in a batch never runs in parallel (it pauses behind the Confirm card). Full suite on the branch: 117 tests = 115 pass + 2 todo + 0 fail in both AGENT_V2 modes. tests/preload.js gained test-only per-host delay support (TEST_DELAY_<HOST>); the old offering test now expects plan_steps in the always-on set.

### Phase 5 - Browser Agent: PENDING
Research, navigation, extraction, citations. Depends on Phase 4. Needs a free hosting path for a browser (unresolved).

### Phase 6 - File Intelligence: DONE (part 1 MERGED `78e88b0`, part 2 MERGED `4976776`, Dec 6)
PDF, DOCX, XLSX, PPTX, CSV read/analyse/create/export. Depends on Phase 1.
Part 1 (read), in 7-attach.js: attachments now read XLSX (all sheets up to 8, shared + inline strings, numbers; caps 500 rows x 40 cols per sheet, 300 chars per cell, over-limit rows reported as a count), PPTX (text per slide in slide order, up to 40 slides) and CSV (already worked via the plain-text path; now pinned by a route test). Zip-based formats are identified by central-directory contents (word/ vs xl/ vs ppt/), not by file name; unknown zips still get 415 with the updated supported list. PDF and DOCX paths unchanged. Zero new dependencies (minimal zip reader extended). tests/attach-office.test.js (10 tests): unit parsing (entity decoding, rich-text runs, slide order, empty workbook), route 200/415, DOCX regression, CSV route, and the extracted sheet text reaching the model in a chat call. Full suite on the branch: 180 tests = 178 pass + 2 todo + 0 fail in both AGENT_V2 modes.
Limits (untested/not handled): XLSX dates stay serial numbers, formula cells show their cached value, no merged-cell expansion, styles ignored; test fixtures are store-method zips (deflate entries are handled by the same reader but not exercised by these fixtures); PPTX notes/handout text not read. Part 2 (create/export), in 18-filegen.js + wiring in 11-agentkit.js and 6-server.js: a new always-on v2 tool create_file builds real CSV, XLSX (multi-sheet, numbers stay numeric), DOCX (paragraphs), PDF (base-14 Helvetica, multi-page) and PPTX (slides with title + bullets, full master/layout/theme) with zero new dependencies (minimal zip writer with CRC32). Caps: 200 rows x 40 cols, 8 sheets, 20K text chars, 30 slides, 2 MB output. Files land in an owner-locked in-memory store (15-minute TTL, 20 files per user, 30 downloads per user per hour); GET /api/chat/file/<id>/<name> returns 404 for anyone but the creator. SYS rule 10 tells the model to put real conversation content in the file and hand out the exact link with its 15-minute validity; PDF is Latin-only and says so (non-Latin chars become ? and the tool result tells the model to suggest DOCX instead). Audit rows: done / bad_args / busy. tests/file-create.test.js (11 tests): round-trips of generated XLSX/DOCX/PPTX through the part-1 readers, PDF structure and pagination, Latin-replacement note, validation errors, caps, and three v2 e2e tests (link download with magic bytes, stranger gets 404, bad-format correction). Full suite on the branch: 191 tests = 189 pass + 2 todo + 0 fail in both AGENT_V2 modes. Generated files re-validated with openpyxl, python-docx, python-pptx, pypdf, pdftotext and LibreOffice conversion.
Limits (untested/not handled): PDF has no bold/italic or non-Latin scripts (by design, disclosed); store is in-memory so files vanish on restart and the 15-minute TTL is not extended on download; XLSX has no styling or formulas; PPTX bullets are flat paragraphs; DOCX has paragraphs only (no headings/tables); CSV is UTF-8 without BOM (Excel may mis-detect encoding on open).

### Phase 7 - Memory and Long-Running Tasks: DONE (memory part 1 MERGED `a210f49`; reminders part 2 on branch phase7-reminders-dec6, Dec 6)
Persistent context, project memory, resumable workflows, user-controlled memory. Depends on Phase 4. Existing memory/history code is reused.
Already in place before this phase (verified Dec 6): v2 injects stored user facts into the system prompt (11-agentkit.js) and runs passive fact extraction after each turn; the /api/mem endpoint gives the user full control (list, disable, clear, remove one); Phase 4's plan_steps persists plans in Redis with open-plan injection on later turns (resumable workflows, 24h TTL); the tool-call ledger also persists 24h.
Memory part 1 (this branch): an explicit always-on remember tool so the model can deliberately save a fact when the user says "remember..." and honestly confirm it. Scope user (all chats, the existing mem:<uid> store) or chat (this conversation/project only, mem:<uid>:c:<chatId>, injected only for that chatId). Case-insensitive dedupe (repeat saves report "already saved, no change"), 40-fact cap per scope (oldest dropped, and the tool result says exactly which fact was dropped), 200 chars per fact, memory-off honored (refuses and points at the Memory page), Memory-page summary cache staled on user-scope saves. SYS rule 11 requires the tool call before any "I'll remember that" claim. Audit rows: saved/dup/blocked with scope. tests/memory-v2.test.js (6): save + next-turn recall in the system prompt, dedupe, memory-off refusal stores nothing, cap drops oldest with disclosure, chat scope visible in that chat only (not other chats, not other users with the same chatId), /api/mem round-trip (list, remove, clear). Full suite on the branch: 197 tests = 195 pass + 2 todo + 0 fail in both AGENT_V2 modes.
Limits (untested/not handled): chat-scoped facts are not listed or cleared by /api/mem (they die with the chat's data; user-scope clear does not touch them); passive extraction (memExtract) still decides on its own what to keep; plan and ledger persistence stay at 24h TTL.
Long-running tasks part 2 (this branch): an always-on reminder tool (add with in_minutes or absolute at, list, cancel by id; Redis list rem:<uid>). Due reminders surface as an exact server-record system note at the start of the next message on or after their due time and are marked delivered so they never repeat; upcoming reminders are announced as a pending count plus the next one, so the model can answer "what's my next reminder". SYS rule 12 makes the no-push honesty explicit: DAX cannot interrupt the user, reminders appear when they next message. Caps: 25 pending per user, 200 chars text, 1 minute to 30 days horizon. Audit rows: added/cancelled/listed/bad_args. tests/reminders-v2.test.js (6): add with due time + no-push disclosure, due surfacing + delivered marking + no repeat, list/cancel (incl. cancelling twice), validation errors (missing time, past time), the 25-cap refusal, per-user isolation. Full suite on the branch: 203 tests = 201 pass + 2 todo + 0 fail in both AGENT_V2 modes.
Part 2 limits: reminders only fire when the user sends a message (no background tick or push channel exists on this stack); a reminder added and never revisited never surfaces; delivered reminders stay in the store (pruned to the last 80 entries); times are stored and shown in UTC, the model converts to the user's timezone in words.

### Phase 8 - Interactive Artifacts: PENDING
Editable documents, code editor, previews, charts, version history, export. Depends on Phase 6.

### Phase 9 - Specialist Agents: PENDING
Research, coding, data, writing, browser, file agents under one main agent. Depends on Phases 4-8.

### Phase 10 - Security, Reliability, Performance: PENDING (partly started)
Started: per-user token isolation work, approval enforcement, audit trail, rate-limit handling. Remaining: prompt-injection tests on tool results, monitoring, cross-platform tests, per-user layout migration (documented, not implemented).

### Phase 11 - Final Release: PENDING
End-to-end tests, benchmarks, real connected-account tests, web + Android, rollout, docs.
Named release requirement (boss, Dec 5): Android Confirm card testing is a SEPARATE release requirement. The gateway Confirm/cancel/expiry flow must be tested on Android before release; web-only verification is not sufficient (the Phase 1 Android Confirm card row stays UNTESTED until then).

## Testing standard (every phase)
Unit, integration, real-provider (where applicable), failure/recovery, security/permission, regression, and a written list of untested limits.

## Engineering rules (from the boss)
1 follow the roadmap in order. 2-4 keep this doc, the architecture doc and the decision log current. 5-7 reuse tested code, no duplicate systems, no replacing working code without reason. 8-9 keep legacy compatibility, feature flags, rollback. 10-12 never fake tool execution, results or completion; return tool results to the model; verify before saying done. 13-15 writes follow server-side confirm rules; delete/overwrite/public-share disabled; Slack/Telegram/Discord/Notion writes blocked. 16 no secrets in reports or logs. 17 free infrastructure only. 18 no protected-file edits without approval. 19 no theoretical blockers. 20 no deploy without a reviewed test report and approval.
