# DAX Real-Provider Validation Plan

Date: Dec 5, 2026. Status: PROPOSED, awaiting approval. Nothing in this plan has run against a real provider.

Purpose: controlled validation of the central write gateway (PR #6, branch gateway-dec5) against real providers, using free-tier disposable test accounts only. This plan is document-only until Gate A is approved.

## Hard rules (always)
- Free tiers only. No paid services, no credits, no card. Hilal has no card and no phone access during the day; every step that needs him is marked [HILAL] and kept short enough for an evening.
- Disposable test accounts only. Never a real personal or work account.
- API tokens go through the vault only. Never printed, never in logs or reports. Local key files are shredded after use.
- Blocked connectors stay blocked: slack_post_message, telegram_send_message, discord_post_message, notion_create_page are never executed; they are only tested to confirm the block holds.
- No write executes before its gateway Confirm card is approved. A write that happens without a card is an automatic FAIL and stops the run.
- Validation never runs on production. It runs on a separate free Render instance of gateway-dec5 (or locally). Production stays on main.

## Approval gates
- Gate A: approve this plan and the creation of one separate free Render test instance of gateway-dec5.
- Gate B: SEPARATE approval for each real write, given before that write is confirmed. No batch approvals (boss decision, Dec 5).
- Real-provider writes stay disabled until the test instance, the test accounts and the exact test actions have been reviewed (boss decision, Dec 5).
- Merging or deploying PR #6 is NOT part of this plan and needs its own separate approval.

## Test accounts to create (Tier 1 first)
All have free plans and token-based or OAuth access that does not require a phone number or card.
| Service | Free plan | Auth | Write action(s) | Undo by hand |
|---|---|---|---|---|
| Todoist | Yes | API token from settings | todoist_add_task | Delete task |
| Raindrop.io | Yes | Test token from app settings | raindrop_save_bookmark | Delete bookmark |
| Trello | Yes | API key + token | trello_create_card, trello_move_card | Archive card |
| Linear | Yes | Personal API key | linear_create_issue | Delete issue |
| Asana | Yes | Personal access token | asana_create_task | Delete task |
| GitLab | Yes | Personal access token | gitlab_create_issue | Close/delete issue |

Tier 2 (later, after the Tier 1 report): clickup_create_task, monday_create_item, airtable_create_record, jira_create_issue (free tiers; Monday free limits need checking), then the Tier 2 resource creates: dropbox_upload, canva_create_design, miro_create_board, bitbucket_create_repo, sentry_create_project, vercel_create_project.

## Per-action test procedure (each write action)
1. Read path first: run the matching read action and confirm real data comes back.
2. Preview: ask DAX for the write. Expect a gateway card showing the action, the resolved target and the exact fields. Verify in the provider UI/API that NOTHING was created yet.
3. Tamper checks (mock-free, against the real gateway): confirm with an expired id, a reused id, a different session, and cancel by a non-owner. All must refuse and create nothing.
4. Approve ONE real write. Verify the created object exists in the provider with exactly the fields shown on the card. Check the audit record (proposal, approval, execution).
5. Undo the object by hand and confirm it is gone.
6. Blocked check: attempt slack_post_message (and one telegram/discord/notion attempt). It must be refused at proposal, and a forged confirm must also be refused.

## Who does what
[HILAL] steps (evening, when he has his phone):
1. Create the 6 Tier 1 test accounts (links provided when Gate A is approved; all signups are email-only).
2. Connect each account: official OAuth inside DAX where the connector supports it, otherwise paste the token into a vault link only - never in chat (see docs/TEST-INSTANCE-SETUP-PLAN.md, connection checklist).
3. Give the Gate B approval separately for each real write.
Agent steps (everything else): deploy and configure the test instance, run previews and tamper checks, verify created objects via the provider APIs, undo and cleanup verification, and the written report.

## Report format (per action)
Preview shown (Y/N), target correct (Y/N), tamper checks refused (Y/N), created object matches card (Y/N), audit rows present (Y/N), undo done (Y/N). Plus a written list of every limit found.
