# AQ Law isolated preview database restore point

Captured before the reader/volunteer test schema work on 2026-12-22.

- Supabase project: `aq-law-push-preview` (`lpzcheracvlenxdfjozj`), region `eu-west-1`, status `ACTIVE_HEALTHY`.
- Applied migration: `20261218151609_create_web_push_preview_tables`.
- Existing public tables and row counts at capture: `web_push_subscriptions` 0, `web_push_dispatches` 0, `web_push_rate_windows` 0. RLS was enabled on all three.
- No production project or production database was accessed for this snapshot.

## Restore

All subsequent test schema work is additive. To return to this baseline, apply the rollback SQL in reverse migration order from the corresponding `preview_test_*` migration(s), then verify the three baseline tables above remain and each is empty. Do not restore or edit `vmrhohvvdapvebxxiilu`.

Because this project held no subscriber rows at capture time, this schema-and-count snapshot is sufficient to recreate the recorded test baseline. The original preview push migration remains the source of truth for its three tables and RLS policies.
