# IPEM 187 · Connected test portal

[Обновить работающий портал](UPDATE.ru.md) · [Первый вход на русском](START.ru.md) · [Configuración de Supabase](../supabase/README.md)

The original standalone demo is unchanged. This separate build includes the official Supabase JS client and embeds the existing planner. It removes sample stories before connecting to a test feed. All other school data remains illustrative. The portal uses an in-memory session and treats news as plain text.

Run from the repository root with Node.js 22.18 or later.

```sh
npm ci --prefix portal --ignore-scripts
npm run build --prefix portal
python3 tests/connected.py
```

Open `portal/dist/setup.html` locally. It accepts the standard project URL and an `sb_publishable_` key. It produces a configured `index.html` on the device. Keep generated files out of Git. The setup file does not contact Supabase. Opening the generated file queries the project's public news feed. The code is bundled locally, with no CDN. Use a trusted browser or loopback HTTP server. Keep the generator private and check the project URL before entering any login details. Never give the browser a privileged key.

If **Team** already loads invited accounts, the invitation update needs no SQL. Install [invite-staff](../supabase/functions/invite-staff/index.ts) in the same Supabase project as described in the [function guide](../supabase/README.md#invitaciones-desde-el-portal). The local generator includes a copy button for the function source. Use the Edge Functions editor, never SQL Editor. Select your previous trusted index.html in the generator, verify the project URL and download the new file. The generated portable page contains no server code or privileged key. Earlier projects without the roles directory need the [roles migration](../supabase/migrations/20261218000400_staff_roles.sql) first.

After sign-in, the full-screen planner uses bottom navigation on phones and a sidebar on desktop. Home shows the Córdoba date, counts, the latest public stories and up to three accessible drafts. The current schema has no draft timestamps, so these are not an activity log. Account contains the session email, role, language and sign-out. View site returns to the public page while keeping the in-memory session.

Authors can preview both languages locally without writing to the database. On small screens a check marks each completed translation. Leaving a modified form asks for confirmation. Save drafts explicitly before closing the browser. There is no autosave or file upload.

Administrators can search Published, Drafts and Archive by title or text in either language. Unpublish moves a story to Archive. Restore brings it back. Delete requires a second confirmation and permanently removes the selected story and its completed versions, or just the selected draft. An unfinished revision blocks deletion of its parent. Editors have no deletion access.

Keep the default Supabase invite template for the initial test with a team member. Follow the bootstrap instructions in the Supabase guide. In a trusted local copy choose **News → Staff sign-in → I have an invitation**. Enter the invited email and copy the original **Accept invitation** link without opening it. This one-time link is private. The client accepts only an invite link from the configured project, submits the token hash using the official Auth client, ignores redirects, and compares the verified email before password setup. With custom SMTP and the optional code template, **I have a code** remains available. There is no open registration. A project operator sends the initial administrator invitation via the dashboard. Subsequent invitations are available in **Team → Invite a team member**. Select a role, review the recipient and click **Send invitation** only when ready to send real mail. The default role is Staff. External recipients typically need custom SMTP. Only administrators can open **Team** to search invited accounts by email, filter by role, see pending invitations and grant, change or revoke another account's role. The directory is fetched on demand and is never persisted in browser storage. Role changes require confirmation and check the email and previous role on the server. Personal access is rechecked on navigation. Already rendered pages may remain visible until navigation. If Auth accepts the email but assignment is uncertain, refresh Team and check the role manually before taking further action. No personal student data is needed.

The Playwright integration test loads the generated page in Firefox at 360 px and Chromium at 1280 px using a mocked fetch boundary, including default invite links, invalid projects and mismatched email, invitation codes, configuration import, full-screen navigation, drafts, bilingual previews, unsaved edits, publishing, editing archived stories, restore, search, cancellation, error handling, deletion, directory privacy, role changes, stale confirmations, invitation review, partial success, SMTP errors, rate limits and session revocation. The home layout is also checked from 320 to 1440 px. Run the separate PGlite SQL tests with `npm test --prefix tests`. Real email delivery, Auth, CORS and API permissions still require a test project. Publishing to a test project exposes the story through its public API even without a website deployment.
