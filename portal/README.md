# IPEM 187 · Connected test portal

[Первый вход на русском](START.ru.md) · [Configuración de Supabase](../supabase/README.md)

The original standalone demo is unchanged. This separate build includes the official Supabase JS client and embeds the existing planner. It removes sample stories before connecting to a test feed. All other school data remains illustrative. The portal uses an in-memory session and treats news as plain text.

Run from the repository root with Node.js 22 or later.

```sh
npm ci --prefix portal --ignore-scripts
npm run build --prefix portal
python3 tests/connected.py
```

Open `portal/dist/setup.html` locally. It accepts the standard project URL and an `sb_publishable_` key. It produces a configured `index.html` on the device. Keep generated files out of Git. The setup file does not contact Supabase. Opening the generated file queries the project's public news feed. The code is bundled locally, with no CDN. Use a trusted browser or loopback HTTP server. Keep the generator private and check the project URL before entering any login details. Never give the browser a privileged key.

Use the invitation email template and bootstrap instructions in the Supabase guide. There is no open registration. A project operator currently sends invitations via the dashboard. An authenticated administrator can assign a role using the database RPC. A server-backed invitation and account management screen is pending. No personal student data is needed.

The Playwright integration test loads the generated page in Firefox at 360 px and Chromium at 1280 px using a mocked fetch boundary, including invited access, drafts, publishing, archive and restore. Run the separate PGlite SQL tests with `npm test --prefix tests`. Real email delivery, Auth, CORS and API permissions still require a test project. Publishing to a test project exposes the story through its public API even without a website deployment.
