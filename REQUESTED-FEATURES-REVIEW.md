# Review of requested additions

Base: production deployment commit 9ea399ac9e444ee24f51fca794934bde3f40f41e.
The existing hero, branding, page content and styling are retained. The added navigation, reading typography and feature controls are scoped to the requested functionality.

## Backend activation
Review and apply the three new Supabase migrations to an isolated staging project first. Deploy the updated volunteer-auth function to that staging project. Configure staging credentials in the frontend and server separately before verifying real account flows. The default preview deliberately does not connect to production accounts.

Web Push requires HTTPS, a supported browser, a service worker, VAPID keys and the server-only AQ_PUSH_* variables documented in WEB-PUSH-PREVIEW.md. Sending is disabled outside production and requires explicit server configuration and administrator confirmation. Review privacy disclosures, retention and legal glossary content before launch. No migrations or service configuration are applied by the build.
