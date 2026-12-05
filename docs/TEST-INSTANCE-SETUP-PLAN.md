# DAX Test-Instance Setup Plan

Date: Dec 5, 2026. Status: PROPOSED, awaiting approval. Boss decision (Dec 5): this is a SETUP PLAN ONLY - no external infrastructure is created or activated without explicit approval.

## What will be built (after Gate A approval)
One separate free Render web service running branch gateway-dec5, used only for gateway validation. It never touches production.

| Item | Production (untouched) | Test instance (proposed) |
|---|---|---|
| Service | dax-hilal (srv-dc5gq095efls73ffsk20) | new free service, name dax-gw-test |
| Branch | main at 549634f | gateway-dec5 (PR #6 head) |
| AGENT_V2 | unset (OFF, stays off) | toggled per test run (0 and 1) |
| DAX_WRITE_GATE | n/a (code not deployed) | default ON; rollback DAX_WRITE_GATE=0 DISABLES writes (fail closed, boss Dec 5) - it never restores direct writes |
| DAX_BLOCK_WRITES | as today | same list; Slack/Telegram/Discord/Notion stay blocked |
| Redis | production instance | separate free Redis (Render Key Value free tier or Upstash free) for gateway/ledger state |
| Model key | production Groq key | SEPARATE free Groq key from a disposable account; no production secret is reused |

Free-tier notes: Render free web services spin down when idle (first request is slow); free Redis tiers are small but enough for preview/ledger keys. No paid resource anywhere.

## Setup steps (after Gate A)
1. [HILAL] Create a disposable Groq account and paste its free API key into a vault link (never in chat).
2. Agent: prepare the Render service definition (repo, branch gateway-dec5, build/start commands identical to production) and the free Redis, as a written config for review - created only after approval.
3. Agent: set env vars on the test instance (names reviewed first; values only via the dashboard/vault path, never logged).
4. Agent: smoke-check the test instance: `/` 200, `/api/app/version` 200, pong check (200, text "pong", no activity frames). Report URLs and results.
5. Agent: run the full suite against the test build in both AGENT_V2 modes and attach the log summary.
6. Review checkpoint: instance config, env var NAMES (no values), account list and the exact test actions are reported for review before any real-provider write is enabled (boss decision: writes stay disabled until reviewed).

## Secure test-account connection checklist
For every connector test account (Tier 1: Todoist, Raindrop, Trello, Linear, Asana, GitLab):
1. [HILAL] Create the account with a disposable email; email-only signup; no card, no phone.
2. Connect it to the TEST instance only, never to production.
3. Prefer the official OAuth flow inside DAX where the connector supports it. Where only a personal token exists, [HILAL] pastes the token into a vault link - never in chat, WhatsApp, screenshots or GitHub.
4. After connecting, verify it is the disposable account: read the account id/email through the connector's read path and confirm it matches the test account, not any real one.
5. Confirm the read path returns real data before any write is even proposed.
6. Keep a list of every token issued so each one is revoked at cleanup.

## Teardown (after the validation report)
Revoke every test token, disconnect the test accounts, delete the Render test service and test Redis, delete the disposable accounts where the provider allows it. Confirm each step and report it.
