# AQ legal alerts

This integration uses separate Supabase projects for preview and production. The database is accessed through token-checked RPCs; the Supabase service-role key is not stored in Vercel.

API routing:
- The GitHub Pages front end calls the Vercel API origin directly; it does not call `/api/push` on the static site.
- The Vercel API returns CORS headers only to the exact production origin or a Vercel preview origin.

Preview:
- Browser consent creates a subscription in the isolated preview database.
- A subscribed device may send a test alert only to its own subscription.
- Preview deployments cannot send a broadcast.
- The production admin auth project is used only to validate the existing administrator session.

Production:
- Public subscriptions are stored only after browser consent.
- Broadcast delivery is limited to the configured administrator and published articles.
- The server-side VAPID private key and database bridge token are encrypted Vercel variables.

User controls and privacy:
- The visitor can unsubscribe from the same alerts page.
- Push endpoints and authentication material stay server-side; only a one-way endpoint hash and consent language are indexed.
- The preview deployment is the first acceptance target before production activation.
