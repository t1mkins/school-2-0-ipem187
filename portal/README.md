# IPEM 187 · Connected test portal

[Обновить работающий портал](UPDATE.ru.md) · [Первый вход на русском](START.ru.md) · [Configuración de Supabase](../supabase/README.md)

The original standalone demo is unchanged. This separate build includes the official Supabase JS client and embeds the existing planner. It removes sample stories before connecting to a test feed. All other school data remains illustrative. The portal uses an in-memory session and treats news as plain text.

Run from the repository root with Node.js 22 or later.

```sh
npm ci --prefix portal --ignore-scripts
npm run build --prefix portal
python3 tests/connected.py
```

Open `portal/dist/setup.html` locally. It accepts the standard project URL and an `sb_publishable_` key. It produces a configured `index.html` on the device. Keep generated files out of Git. The setup file does not contact Supabase. Opening the generated file queries the project's public news feed. The code is bundled locally, with no CDN. Use a trusted browser or loopback HTTP server. Keep the generator private and check the project URL before entering any login details. Never give the browser a privileged key.

For an existing project with working news and sign-in, apply only [the incremental SQL](../supabase/migrations/20261218000300_delete_news.sql) in the SQL Editor. Expect `news deletion ready`. Regenerate the portal with the new setup file. Select your trusted previous index.html to copy the URL and public key locally, then verify the project URL. The import reads plain text without executing the old page. Keep your existing account.

Administrators can search Published, Drafts and Archive by title or text in either language. Unpublish moves a story to Archive. Restore brings it back. Delete requires a second confirmation and permanently removes the selected story and its completed versions, or just the selected draft. An unfinished revision blocks deletion of its parent. Editors have no deletion access.

Keep the default Supabase invite template for the initial test with a team member. Follow the bootstrap instructions in the Supabase guide. In a trusted local copy choose **News → Staff sign-in → I have an invitation**. Enter the invited email and copy the original **Accept invitation** link without opening it. This one-time link is private. The client accepts only an invite link from the configured project, submits the token hash using the official Auth client, ignores redirects, and compares the verified email before password setup. With custom SMTP and the optional code template, **I have a code** remains available. There is no open registration. A project operator currently sends invitations via the dashboard. An authenticated administrator can assign a role using the database RPC. A server-backed invitation and account management screen is pending. No personal student data is needed.

The Playwright integration test loads the generated page in Firefox at 360 px and Chromium at 1280 px using a mocked fetch boundary, including default invite links, invalid projects and mismatched email, invitation codes, configuration import, drafts, publishing, editing archived stories, restore, search, cancellation, error handling and deletion. Run the separate PGlite SQL tests with `npm test --prefix tests`. Real email delivery, Auth, CORS and API permissions still require a test project. Publishing to a test project exposes the story through its public API even without a website deployment.
