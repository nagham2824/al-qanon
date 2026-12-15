# Legal alerts review
This branch contains a Web Push gateway and service worker. No push service is enabled by default. Preview deployments cannot send notifications.

## Configuration
Use a separately approved staging Supabase project for any integration test. Review the SQL migration before applying it there. No migration is applied by the website build. Do not point preview credentials at production.

Set server-only environment variables on the intended environment:
- AQ_PUSH_ENABLED=true
- AQ_PUSH_SUPABASE_URL and AQ_PUSH_SERVICE_ROLE_KEY (staging only for previews)
- AQ_PUSH_VAPID_PUBLIC, AQ_PUSH_VAPID_PRIVATE and AQ_PUSH_VAPID_SUBJECT
- AQ_PUSH_ORIGIN (exact HTTPS origin, no trailing slash)
- AQ_PUSH_ADMIN_ID (the existing approved administrator UUID)

Generate VAPID keys locally with the pinned web-push package. Keep the private key and service role secret on the server. Review the privacy disclosure, retention policy and service providers before activation. Configure periodic cleanup of old rate-limit windows. Browser support requires HTTPS and Web Push; iOS generally requires a Home Screen web app.

Sending additionally requires AQ_PUSH_SEND_ENABLED=true in the production environment and an explicit administrator confirmation. Preview sending is rejected server-side. The current bounded synchronous dispatcher is suitable only for small audiences; use a durable job queue before larger sends. A unique fingerprint prevents repeat dispatch of the same title and path. Expired endpoints are removed on 404/410. An interrupted dispatch remains marked sending and requires operator investigation.

The existing preview account store is browser-local synthetic IndexedDB. Production authentication and data policies require separate staging verification. Existing email subscription records are untouched.

## Checks
Run `node --test tests/push.test.cjs` and `node scripts/build-vercel-seo-preview.mjs`. Build reads published articles from the configured public Supabase API. No push delivery is performed by either command.
