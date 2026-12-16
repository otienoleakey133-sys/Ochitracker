# OchiTracker Recovery and Workspace Programme

Status: active programme; implementation is released in reviewed increments.

## Safety baseline

- Preserve the current `main` branch as the known recovery point.
- All changes in this programme are developed on `feature/workspace-order-and-recovery-programme` until reviewed.
- No live trade records, Supabase rows, Auth accounts, or storage objects are to be changed as part of the workspace refactor.
- Never place service-role keys, secret API keys, passwords, recovery passphrases, or session tokens in browser code or backup files.
- A successful download is not proof of a successful restore.

## Six recovery stages

### Stage 1 — Complete application-data inventory and export
- Inventory every persistent data source used by OchiTracker: localStorage, IndexedDB, evidence files/images, authenticated Supabase tables, profile and consent data, and any additional stores discovered in the source.
- Map each dataset to its source, owner scope, export method, row/object count, integrity hash, and restore dependency.
- Make export fail closed when a required source is unavailable; do not silently produce an incomplete package.
- Confirm that the manifest clearly reports included, skipped, unavailable, and intentionally excluded items.
- Acceptance: a repeatable export inventory with source counts and integrity checks, verified against read-only source queries.

### Stage 2 — Encrypted phone-portable backup
- Encrypt the package in the browser using Web Crypto authenticated encryption (AES-GCM) and a password-based key derivation function with a unique salt and suitable work factor.
- Keep the passphrase and derived key out of localStorage, IndexedDB, URLs, logs, and analytics.
- Provide clear confirmation that losing the passphrase makes the backup unrecoverable.
- Acceptance: wrong-password rejection, tamper detection, and successful decrypt/verify round trip on the supported mobile browser.

### Stage 3 — Application and source recovery
- Record the exact application commit, source files, runtime/library versions, configuration keys (names only), and required static assets.
- Package a source snapshot or provide a verifiable source archive reference and manifest.
- Document how to rebuild the static app without copying secrets into the archive.
- Acceptance: a clean rebuild from the recorded source revision with matching asset checksums.

### Stage 4 — Supabase and hosting infrastructure recovery
- Capture schema definitions, migrations, indexes, constraints, RLS enablement and policies, triggers, functions, grants, and relevant database settings.
- Inventory Auth configuration and recovery requirements without exporting passwords, access tokens, or live sessions.
- Inventory Storage buckets and object metadata/policies, Edge Functions, scheduled jobs, and hosting/deployment configuration where present.
- Use read-only inspection first. Any cloud mutation requires a separate explicit approval and a reviewed migration.
- Acceptance: a documented infrastructure manifest and a safe reconstruction plan for a separate test project.

### Stage 5 — Restore, integrity, and disaster-recovery drill
- Build a restore workflow that validates the complete package before writing anything.
- Require explicit confirmation, show a preview of affected datasets, and prevent accidental overwrite or duplicate trade imports.
- Test restore in an isolated test environment first; never use the live account as the first restore target.
- Verify counts, checksums, ownership, timestamps, relationships, and representative records after restoration.
- Acceptance: a written test report showing a successful isolated restore and a rollback plan.

### Stage 6 — Phone storage, retention, and operational routine
- Make encrypted packages easy to save to Android Downloads and copy to another independent location when available.
- Use timestamped, versioned filenames and a visible backup history/verification status.
- Define retention rules (for example, recent daily plus periodic monthly copies) only after storage capacity and user workflow are confirmed.
- Provide a recovery checklist that explains where the file is stored and how to restore it.
- Acceptance: the user can locate, verify, and retain a backup without needing a USB drive.

## Workspace order

The sidebar order is the canonical sequence:

1. Overview
2. Record a Trade
3. Historical Data
4. Trading Calendar
5. Fundamental Analysis
6. Live Market
7. Performance Charts
8. Equity & Drawdown
9. Setup Intelligence
10. Session & Time
11. Reports
12. Risk Engine
13. Ochi Intelligence
14. Trader Score
15. Trade Management
16. Create Full Backup

Evidence Lab remains directly after Record a Trade as a supporting workspace panel. Monthly Performance remains within Session & Time.

The same 16-step sequence is displayed above the workspace as numbered navigation links on desktop and mobile. Evidence Lab appears as an unnumbered supporting link between steps 02 and 03. Internal/legacy data panels remain hidden and are not promoted into the user-facing navigation without review.

## Tab-by-tab functionality review

Every tab is to be audited and improved incrementally. For each tab, review: data source and freshness, calculations, empty/error/loading states, mobile usability, accessible labels, input validation, persistence, owner/viewer permissions, and regression tests.

- Overview: equity and P/L summaries, date range clarity, accurate empty states, and consistency with source trade records.
- Record a Trade: required-field validation, instrument/direction consistency, risk/reward calculation, duplicate prevention, safe save feedback, and reset protection.
- Historical Data: reliable filtering/search/sort, pagination or large-history handling, review notes, and read-only viewer behavior.
- Trading Calendar: correct date/time handling, trade-day summaries, month navigation, and empty-day clarity.
- Fundamental Analysis: provider status, timestamps/time zones, source attribution, stale-data handling, and clear separation of analysis from trade signals.
- Live Market: symbol/timeframe controls, provider failure states, loading indicators, and clear disclosure of external data limitations.
- Performance Charts: consistent date filters, currency/percentage labels, missing-data handling, and calculations reconciled to trades.
- Equity & Drawdown: correct peak/trough and drawdown math, period filters, and cross-checks against Overview.
- Setup Intelligence: sample-size disclosure, setup taxonomy consistency, and no misleading conclusions from small samples.
- Session & Time: explicit timezone, weekday/session definitions, and sample counts.
- Reports: reproducible report generation, history integrity, export validation, and reset safeguards.
- Risk Engine: validated settings, clear risk units, boundary checks, and no silent changes to existing settings.
- Ochi Intelligence: transparent rule-based insights, source trade references, uncertainty/sample-size context, and safe failure when data is unavailable.
- Trader Score: explainable scoring rules, stable calculations, and no hidden penalties.
- Trade Management: traceable notes/events linked to trades, validation, and edit permissions.
- Create Full Backup: completeness manifest, encryption, integrity verification, recovery compatibility, and clear failure reporting.

## Initial tab-audit work completed in this branch

- **Overview:** win rate now uses wins divided by decided trades (wins + losses), with breakeven trades excluded and the denominator rule displayed beside the KPI. Average R and expectancy continue to use all recorded trades.
- **Overview:** current and best/worst streak calculations now sort a copy of the journal chronologically by trade date and ID. The stored trade array is not reordered or rewritten.
- **Record a Trade:** profit, risk and R multiple inputs now reject negative values; optional numeric position/price fields are checked for valid non-negative numbers before a trade object is created. Invalid input is rejected before any journal write.
- **Historical Data:** added instrument search, result/direction filters, date-range filtering, four sort modes, clear-filters control, and 25-record pagination. Filtering operates on a copied array and does not edit, reorder, delete, or persist trade records.
- **Trading Calendar:** added monthly net P/L, decided-trade win rate and active-day metrics; selectable trade days now show the underlying journal entries with a review action. Calendar date parsing rejects invalid dates and month navigation avoids end-of-month rollover errors. Calendar calculations are read-only.
- **Fundamental Analysis:** added event-title/currency/category search and a major-release-only filter. Both apply to the displayed event list without altering the provider feed or archived event records.
- **Workspace order:** menu sections are placed immediately after the hero and before non-menu legacy/support panels. Evidence Lab remains immediately after Record a Trade. Existing section IDs and the backup engine are preserved.
- **Verification:** 20 inline JavaScript blocks compiled successfully; the workspace IDs and the new validation/statistics checks were present in the branch source. This is static verification only. No live browser/mobile interaction test, data restore test, or GitHub Pages deployment has been confirmed.

## Current release

Workspace content ordering and navigation-heading synchronization are being introduced first. This is a structural/navigation release, not a claim that all six recovery stages or every tab enhancement are already complete.
