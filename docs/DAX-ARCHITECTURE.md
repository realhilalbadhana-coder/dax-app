# DAX architecture (agent engine)

Updated Dec 4, 2026. Applies to `11-agentkit.js` (built as `agentkit.js`), loaded by `6-server.js` and active only when `AGENT_V2=1`.

## Request path
`POST /api/chat` -> (flag off, no Groq model, attachments, or pre-stream failure) -> legacy pipeline unchanged.
Flag on -> `agentkit.handleChat` -> bounded loop -> SSE (same frame shapes as legacy: `activity`, `sources`, OpenAI-style `choices` deltas, `action` for Confirm cards).
`POST /api/akit/confirm|cancel` -> `handleConfirm` (single-use, session-bound, blocked-writes re-check, then the existing tested write handler).

## Registry (all tools, per request)
Built from the user's connected services: `<svc>_read` (read), write tools (`WSVC` minus `DAX_BLOCK_WRITES`), public sources (`pub_*`, `pub2_*`), `web_search`. Every tool maps 1:1 to an existing handler.

## Tool offering (Phase 1, dynamic selection)
Only a subset is sent to the model each call. Deterministic scoring, no model-decision simulation:
- The latest user message is split into lowercase words (3+ letters).
- For each registry tool: +3 per name word found in the message (exact, or 5+ letter prefix match; generic words read/pub/create/add/append/new count +1 for create/add/append/new and 0 for read/pub), +1 per description word of 5+ letters (not in a stop list) found in the message.
- Offering is by service family: the best-scoring tool of each service group decides, then ALL tools of that group are offered (so a question about "tasks" offers todoist_read and todoist_add_task and the model picks read vs write). Public sources (`pub_*`, `pub2_*`) stay individual tools. At most 8 tools plus `web_search` and `request_tools` are offered.
- Words are lightly stemmed for scoring ("tasks" -> "task"), so plural variants match.
- `request_tools` (meta-tool): the model gives exact names or a short need; up to 6 more tools (exact names, then the same family scoring on the need and on non-exact names, for example "todoist") are offered from the next call on. The offered set only grows during a turn, so tools already used stay available.
- A call to a tool that was not offered is rejected with a message telling the model to call `request_tools`; it does not run and does not count as a tool run. A blocked write is still reported as BLOCKED.
- Known limit: matching is lexical. A message that names no service (for example "what's pending?") offers only `web_search` + `request_tools`; the model must ask via `request_tools`. Non-English messages (Hinglish with Roman letters works for service names, not for descriptions).

## Loop bounds
6 model calls, 10 tool runs, 90 s wall clock (`AGENTKIT_WALL_MS` override for tests), 20 s per model call, 2000 chars per tool result. Hitting a bound ends the turn with an honest message.

## Providers (Phase 2)
- Groq primary (model from the chat's selected Groq model).
- Pacing: `AGENTKIT_GAP_MS` (default 350 ms) between model steps of one turn.
- 429/5xx/timeout: up to 2 retries per provider per step, wait = Retry-After or 1.5 s doubling (`AGENTKIT_BACKOFF_MS`), cap 8 s, only if the wait fits inside the 90 s cap. Retries are not counted as model steps.
- Fallback: `AGENTKIT_OR_FALLBACK=1` + `OPENROUTER_API_KEY` -> OpenRouter, only after Groq failed mid-task (a tool already ran or the stream started). Model `AGENTKIT_OR_MODEL` (default `nvidia/nemotron-3-ultra-550b-a55b:free`, free). `AGENTKIT_OPENROUTER_BASE` overrides the URL for tests. After a switch the turn stays on OpenRouter. OpenRouter free limit: 20 requests/min, 50/day.
- If every provider fails: the turn ends with "The model endpoint failed mid-task (...) ... no result was invented" and `task.failed`. A 429 is never turned into a result or a completion.
- Each model call writes an audit record with provider, status, attempt and the tools offered.

## Audit
Redis list `agentkit:audit:<uid>` (last 50, 24 h): `model`, `tool` (done/blocked/card), `propose`, `confirm` (executed/failed/blocked). No tokens or secrets are logged.
