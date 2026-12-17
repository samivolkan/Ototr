# OpenAI API Migration Decision Ledger

Application: OTOTR Google review replies, Supabase bsjkohwbtrfwrqcyhsfz.
Mode: implementation. User authorized fixing the existing integration, choosing an economical supported model, regenerating 11 failed drafts and checking operation on 2026-12-16.
Credential decision: reuse the existing server-only OpenAI integration as authorized by that repair request. No new keys, secret exports or credential changes.
Current route: direct OpenAI Responses API through google-review-ai; google-business-oauth prepares and persists drafts. Both live source texts matched origin/main fa54b29 after newline normalization.
Selected route: retain that integration and schema, migrate retired gpt-5-mini aliases to gpt-6-luna, preserve low reasoning and the 2048-token output budget. Review-scoped override takes precedence over the legacy shared setting.

## Approved stages

1. Complete: model repair, exact-model price accounting, clear model-not-found error and consistent gateway model reporting. Live google-review-ai v23 and google-business-oauth v67 deployed 2026-12-16; entrypoints match this change.
2. Complete: all 11 original failures checked through the existing single-attempt recovery worker. Ten new Luna generations succeeded and are approval_pending with requires_human_review=true. The remaining review already had a Google reply, verified through reviews.get; its reply was preserved and the case closed as reply_preserved. Eleven recovery workers returned HTTP 200; no publications.
3. Complete: all original outcomes checked. The normal scheduled run at 2026-12-16 20:05:03 UTC finished succeeded at 20:05:08, reviewed 179, published 0, approval_pending 11 (includes one pre-existing approval). No unresolved original draft failures remain.

## Model Selection

Applicable and supported: gpt-6-luna is the current efficient model for focused high-volume tasks and supports Responses structured outputs. Published Standard rates checked 2026-12-16: input 0.10, cached input 0.01, output 0.50 USD per million tokens. Exact-model configured prices override the dated default. Unknown models keep null cost. https://developers.openai.com/api/docs/models/gpt-6-luna and https://developers.openai.com/api/docs/pricing

## Instruction File Naming

Existing instructions retained; no new instruction compatibility files or renames.

## Migrate from Chat Completions to the Responses API

Already present for all required modes: generate, playground and Worker generation. Analytics makes no model request. Keep direct fetch, existing authorizations, single-turn instructions, schema, parse/validation, persistence and response format. No provider/framework migration is needed.

## Streaming

Not applicable: buffered schema validation must finish before an approval-pending draft is saved.

## WebSocket Mode

Not applicable: bounded single-turn requests with no tool loop. Existing HTTP transport retained.

## Data Privacy and Residency

Existing server-only credentials, global endpoint and store:false retained. No new retention, logs containing provider payloads, regional routing or Zero Data Retention claims. Only the public Google review context already used by this integration is submitted. No customer ERP records are added.

## Processing Tiers

Standard retained: current 25-second request timeout and user-requested immediate repair require synchronous completion. Priority, Flex, Batch and Reserved are not part of this model-failure repair; no tier or latency contract change.

## Prompt Caching

Existing stable instruction prefix and provider-reported cached-token accounting retained. No new cache keys or retention extension. Explicit breakpoints and comparison-response diagnostics are not part of this bounded repair; response IDs are not persisted by the existing single-turn service. Cache-write charges remain unpriced rather than guessed. Live successful calls reported cache writes, so cost_usd remains null under the existing safety rule; exact published rates and actual tokens are stored. Do not describe the base tariff calculation as a final billed cost.

## State Management

Existing independent single-turn store:false calls retained. No stored-response chaining or conversation replay. Instructions are sent on every call.

## Reasoning

Preserve established low effort, supported by Luna. No encrypted multi-turn reasoning, reasoning summaries or tool-call preambles are needed by this single-turn schema endpoint. Cross-turn reasoning preservation is not applicable.

## Verbosity

Existing prompt/schema output lengths retained. No new verbosity preference introduced.

## Maximum Output Tokens

Existing max_output_tokens:2048 retained, including reasoning and visible output.

## Assistant Message Phases

Not applicable: no assistant history or commentary replay.

## Context Compaction

Not applicable: no growing conversation context.

## Structured Outputs

Applicable and supported: strict JSON schema and current moderation/personalization/signature checks retained. Regression tests exercise the actual endpoint with external provider mocked. Ten live generations passed parsing/validation and were persisted. All ten texts were also inspected against their Google review comments; no automatic publication approval was issued.

## Tools

Tool choice, tool search/additional tools, parallel tool calls, programmatic calling and model-aligned tool redesign are not applicable: this review writer has no model tools. Existing worker leases and paid-call limits retained.

## Validation and scope

Focused model migration tests cover default and retired aliases, scoped and legacy overrides, explicit low effort, schema/privacy invariants, exact-model costs, cache-write uncertainty and redacted 404 errors. AI/telemetry/automation suite: 116 passed, 0 failed. All 31 Google/review test files were run: 462 tests, 450 passed, 11 failed, 1 skipped; pristine fa54b29 had 458 tests, 446 passed, the identical 11 failures, 1 skipped, with no new failures. These pre-existing failures are in layout/link/notification/demo tests and the SQL harness. The unrelated ERP/mobile/SEO test suites were not run. Live smoke test, 11 outcomes and scheduled-worker validation completed. No changes to unrelated TASK/SEO models. A final visual Chrome check could not be completed: the desktop capture showed wallpaper and activation returned `failed to activate captured window`; no visual-success claim is made.

Live successful generation totals: 10 generations, 22,912 input tokens, 1,572 output tokens, 19,557 cached input tokens, mean provider latency 2,391 ms. This is recorded token usage, not a provider balance or final invoice.
