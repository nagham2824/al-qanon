# Editorial workspace preview (not production)
Baseline: main cf1e094c4cf74e69a804f0b635322c2fbfae483d.
PR #57 remains open; implementation uses the components on main, does not merge it.
- Reuses existing authenticated admin/volunteer views and privileged operations.
- Local device drafts are keyed per authenticated user, role and origin. They do not publish or send anything; not a cross-device sync service.
- Article subtitle and additional source URLs require the additive migration and matching volunteer-auth deployment. Never run these against production before approval.
- Resubmit is restricted by authenticated active volunteer, matching owner, and rejected status at update time.
- Production URL selects production backend; other origins select the separate preview Supabase.
- Notification network requests are blocked outside production; no notification tests are run.
- Offline preview: run `python tests/build-workspace-preview.py AQ_Workspace_Preview.html`; open in browser and use the bottom role buttons. The adapter is in tests only and never loaded by index.html. All external connections are blocked by CSP.
- Browser checks: `tests/check-workspace.cjs` requires Playwright and installed Chromium. JavaScript syntax checked. Actual visual/end-to-end checks remain pending in the current runner because the Chromium executable is unavailable. No claim is made that the production auth/policies or real Edge Function work end-to-end.
