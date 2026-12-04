# DAX Master Roadmap

Direction set by the boss (Dec 4, 2026). Work phase by phase. A phase is complete only when its acceptance criteria are met and tested, not when the code builds. Status words: DONE (tested), IN PROGRESS, PENDING, BLOCKED. Last updated: Dec 4, 2026 night (local branch, not deployed).

## Baseline (verified)
- Production: commit `824bb35` (deployed Dec 4). Auto-deploy is off.
- `main`: `31af8d4` (not deployed). Phase 1 engine merged there behind `AGENT_V2` (unset in production).
- Local branch `agent-v2-p2`: Phase 1 remainder + Phase 2 items (local only, not deployed, not merged).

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

### Phase 3 - Connector Intelligence: PENDING
Audit all connectors, standardise schemas, missing read/write actions, per-service permission policy, result verification. Depends on Phase 1. Acceptance: every connector has a tested read path and (where allowed) a confirm-gated write path; verified results returned to the model.

### Phase 4 - Advanced Planning: PENDING
Task decomposition, dependencies, safe parallelism, retries, progress, pause/resume/cancel. Depends on Phases 1-3. Acceptance: multi-step plans survive a failing step and report exactly what ran.

### Phase 5 - Browser Agent: PENDING
Research, navigation, extraction, citations. Depends on Phase 4. Needs a free hosting path for a browser (unresolved).

### Phase 6 - File Intelligence: PENDING
PDF, DOCX, XLSX, PPTX, CSV read/analyse/create/export. Depends on Phase 1.

### Phase 7 - Memory and Long-Running Tasks: PENDING
Persistent context, project memory, resumable workflows, user-controlled memory. Depends on Phase 4. Existing memory/history code is reused.

### Phase 8 - Interactive Artifacts: PENDING
Editable documents, code editor, previews, charts, version history, export. Depends on Phase 6.

### Phase 9 - Specialist Agents: PENDING
Research, coding, data, writing, browser, file agents under one main agent. Depends on Phases 4-8.

### Phase 10 - Security, Reliability, Performance: PENDING (partly started)
Started: per-user token isolation work, approval enforcement, audit trail, rate-limit handling. Remaining: prompt-injection tests on tool results, monitoring, cross-platform tests, per-user layout migration (documented, not implemented).

### Phase 11 - Final Release: PENDING
End-to-end tests, benchmarks, real connected-account tests, web + Android, rollout, docs.

## Testing standard (every phase)
Unit, integration, real-provider (where applicable), failure/recovery, security/permission, regression, and a written list of untested limits.

## Engineering rules (from the boss)
1 follow the roadmap in order. 2-4 keep this doc, the architecture doc and the decision log current. 5-7 reuse tested code, no duplicate systems, no replacing working code without reason. 8-9 keep legacy compatibility, feature flags, rollback. 10-12 never fake tool execution, results or completion; return tool results to the model; verify before saying done. 13-15 writes follow server-side confirm rules; delete/overwrite/public-share disabled; Slack/Telegram/Discord/Notion writes blocked. 16 no secrets in reports or logs. 17 free infrastructure only. 18 no protected-file edits without approval. 19 no theoretical blockers. 20 no deploy without a reviewed test report and approval.
