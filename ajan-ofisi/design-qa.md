# Ajan Ofisi design QA — 29 Kasım 2026

final result: passed

Scope: existing Ajan Ofisi, selected user's single-floor reference. This report does not replace the repository's separate website design QA.

## Evidence and comparison

Reference: user attachment `OtoTR Ajan Ofisi_ canlı operasyon.png`, 1672 × 941.
Rendered comparison: isolated Chromium fixture `stations-operation-fixture.png`, 1672 × 941 at DPR 1. Local browser capture and interactions also checked through the in-app browser.
Additional captures: `stations-1672.png`, `stations-1024.png`, `stations-390.png`, `handoffs-1600.png`, `handoffs-390.png` under the task's `outputs/website-review` folder. Reference and rendered captures were viewed together; no customer data used in the captures.

The operation fixture uses synthetic ERP protocol messages to match the reference's 25/85/15/55/0 state. Those percentages are not stored in the production view. The unconnected screen instead displays missing progress.

## Findings and fixes

- P1 resolved: first desktop capture cropped the bottom of the office. Scene now fits the available viewport at the original 3:2 aspect ratio, without cropping the front stations.
- P2 resolved: inline panel was too vertically sparse. Connection information collapses when connected; stage spacing and overall progress were tightened. Additional stage detail remains scrollable within the same desktop panel.
- P2 resolved: inherited handoff labels crossed desk names. Route labels and path geometry now use the new station coordinates and open floor space.
- P2 resolved: unchanged polling re-created interactive nodes. Handoff rendering is now signature-driven, preserving focus and open details while data remains unchanged.
- Mobile: actual button labels remain available through full-size, 44px quick-access controls under the scene. Panel follows below the visual; no horizontal page overflow at 390px.

## Five fidelity surfaces

- Typography: clear light-gray system type, readable real DOM labels, strongest hierarchy in overall report progress and coordinator console. No text baked into the generated scene.
- Layout: 4 rear, 3 middle, 5 front stations on a continuous single floor. No stairs or raised coordinator platform. Stable 360px desktop panel (320px medium, 420px wide); a single column below 800px.
- Color: anthracite floor and panels, OTOTR red selection/progress, purple environmental lighting only at the inspection lift. Actual company logo reused, not regenerated.
- Imagery: generated 1536 × 1024 architectural scene; no placeholders, embedded fake percentages or UI screenshot background.
- Copy/content: existing ERP names/IDs mapped explicitly. Franchise Yönetimi remains FRA; Raportör retains GUARD/RAP-01 mapping. Missing owners, progress, KPI scope and API access are visible, not assumed zero.

## Interaction checks

12 station selections, keyboard-compatible buttons, fixed panel width, mobile layout, existing detail links, zero vs missing progress, separate vehicle selection, changing ERP percentages, same-origin/request/window binding, stale/closed source clearing, stage details, existing review draft/approval flow, real-record-only arrows and click-through to the same review panel passed.

## Remaining limitations (not visual blockers)

Person-level HR/complaint lists and Ads are not connected to this office. TASK2 and Saha Satış summaries do not expose per-person task detail. Existing reporter snapshots provide only the metric/dimension coverage they actually contain; unsupported target comparisons remain unknown. Operation data requires the existing authorized ERP source tab. Publishing the UI does not certify those source integrations as complete.
