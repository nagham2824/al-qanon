# ConnectC priority work, 27 December 2026

The public localization work (X1–X3) is in draft PR #94. This stacked branch adds V1 and V3. It is not a production release.

- V1: authoring uses a native, localized visual editor with heading levels 2 and 3, emphasis, underline, lists, quotes, HTTPS links, image with required alt text (only existing approved HTTPS images on aq-law.nl), undo/redo, and plain-text paste. The existing text field retains draft and submission compatibility. Formatted articles have an explicit versioned, validated document-tree representation; the editor, moderation preview, reader, standalone article, and static SEO generator use the same safe renderer. Legacy text is not rewritten. Volunteer edge validation rejects unsupported tags, executable attributes and unsafe URLs. No paid editor or new external image hosting is added. Direct photo uploading for articles is not included.
- V3: add independent profile name and biography fields in four languages, one-time backfill of original values without deleting canonical identity, blank unavailable versions, localized language names, preserved preferred language and avatar. Author attribution remains as before. Saving a localized profile does not modify existing published article author lines.

## Review and release gate

Verified on isolated local previews with synthetic accounts/articles only: rich formatting and draft/preview/submission, profile locale isolation, four-language public reading, article library, volunteer removal and author credentials; SQL migration tested against isolated PostgreSQL (PGlite), and server format validator tested independently. These tests are not evidence of a deployed Supabase Edge Function. The real production database and accounts were not modified.

Before merging/deploying the V1/V3 branch: use an authorized isolated Supabase project (not production data), test the migration and deployed function end-to-end including two-account ownership, backup/restore and old-client compatibility, confirm no additional costs, obtain publication approval, apply additive migration before deploying volunteer-auth, then deploy frontend after successful API verification. Do not deploy frontend V3 against the older Edge Function. Preserve article IDs, translations, author credentials, and all existing production content.
