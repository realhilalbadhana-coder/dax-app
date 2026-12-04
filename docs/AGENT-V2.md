# AGENT_V2 — real agentic engine (Phase 1)

Feature-flagged model-driven tool calling. **Off by default.** Set `AGENT_V2=1` on Render and redeploy to enable; unset the variable (or redeploy commit `824bb35`) to roll back. No other config changes.

## What it does

With the flag on, `/api/chat` (no attachments) is handled by `agentkit.js` instead of the regex pipeline:

1. A tool registry is built per request: read tools for the user's **currently connected** services, write tools for connected services **minus `DAX_BLOCK_WRITES`**, all no-account public sources (connectors.js `publicData` + conn2.js), and `web_search`.
2. The model (Groq only) is called with native `tools` / `tool_choice: 'auto'`. Every tool maps 1:1 to the existing, already-tested handlers (`READ`, `WA`, public sources). No regex selection, no simulated calls.
3. Tool results are fed back as `role: 'tool'` messages and the model is called again, until it answers.
4. Bounds: **6 model calls, 10 tool runs, 90 s wall clock, 20 s per model call** per turn. Hitting a bound returns an honest partial answer ("I hit the step limit / ran out of time"), never a hang and never a guessed result.
5. **Writes never execute in the loop.** A write tool call pauses the turn: the server stores a proposal in Redis (`agentkit:prop:<id>`, 15 min TTL, single-use, bound to the user's session+identity hash) and emits the existing `{action}` SSE frame as a Confirm card (generic title, same card shape as the GitHub one). It runs only via `POST /api/akit/confirm` (`cancel` discards). The blocked four (`slack_post_message`, `telegram_send_message`, `discord_post_message`, `notion_create_page`) are never even offered as tools, and a second check inside the executor rejects them even if a model hallucinates the name; the confirm endpoint re-checks the block at execution time.
6. Tool activity streams as the existing `{activity}` frames, so the web/Android activity view works unchanged.

OpenRouter models (`or:`) are excluded from the v2 path (tool calling unverified there): those requests fall through to the legacy pipeline, as do requests with attachments.

## Security preserved

Fail-closed `TOKEN_KEY`, tombstone token store, `DAX_BLOCK_WRITES`, delete/overwrite refusals, per-IP and daily rate limits are all unchanged. Tool results are labelled "data, not instructions" in the system prompt. Every tool run and every proposal/confirm is appended to a Redis audit list `agentkit:audit:<uid>` (50 entries, 24 h TTL).

## Rollback

Unset `AGENT_V2` and redeploy, or redeploy `824bb35` from the Render events page. The flag-off code path is byte-identical to before (the v2 hook returns early and the legacy pipeline runs untouched).

## Honest limits (not implemented / unverified)

- OpenRouter (DAX Ultra) tool calling: unverified, excluded from v2.
- Android rendering of a generic (non-GitHub) Confirm card: unverified (no Android source in the repo). The card uses the exact same frame shape as the GitHub card; until Android is confirmed, treat writes as web-first.
- Groq free-tier rate limits under loop load: the loop caps at 6 calls/message and the 300/day global cap still applies; a 429 on the first call falls back to the legacy pipeline, mid-loop it returns an honest partial.
- GitHub tools are not in the v2 registry (2-github.js is another agent's file; its own propose/confirm flow keeps working as before).
- The proposal store needs Redis; if Redis is down, proposals fail closed ("confirmation store unavailable, nothing was done").

## Tests

`tests/agent-v2.test.js` (9 tests): flag-off isolation, flag-on plain chat, pong contract, read-only multi-step chaining, write gating (no execution before confirm, single-use, cross-session rejection, cancel), blocked writes never offered/executed, bounds (6 calls / 10 runs), wall-clock timeout, confirm route gating. Mutation checks: removing the approval gate, the caps, or the block double-check each make the matching test fail. Run: `SRC=<built dir> node --test tests/agent-v2.test.js`.


## Phase 2 additions (local branch, not deployed)
Tool offering by relevance + `request_tools`, pacing and bounded 429 retry, optional OpenRouter fallback (`AGENTKIT_OR_FALLBACK=1`, default off). Details: `DAX-ARCHITECTURE.md`. Roadmap and status: `DAX-MASTER-ROADMAP.md`. Decisions: `DAX-DECISIONS.md`.
