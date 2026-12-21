# IPEM 187 · Connected test portal

[Обновить работающий портал](UPDATE.ru.md) · [Первый вход на русском](START.ru.md) · [Configuración de Supabase](../supabase/README.md)

The standalone demo remains usable offline. This separate build includes the official Supabase JS client and embeds the existing planner. It removes sample stories before connecting to a test feed. Calendar and timetable samples are replaced independently on first publication. Other school data remains illustrative. The portal treats news as plain text.

Run from the repository root with Node.js 22.18 or later.

```sh
npm ci --prefix portal --ignore-scripts
npm run build --prefix portal
python3 tests/connected.py
```

Open `portal/dist/setup.html` locally. It accepts the standard project URL and an `sb_publishable_` key. It produces a configured `index.html` on the device. Keep generated files out of Git. The setup file does not contact Supabase. Opening the generated file queries the project's public news feed. The code is bundled locally, with no CDN. Use a trusted browser or loopback HTTP server. Keep the generator private and check the project URL before entering any login details. Never give the browser a privileged key.

## Dated changes · 1.8

Install [changes.sql](../supabase/migrations/20261221000100_timetable_changes.sql) after the planner migration. The local helper `portal/dist/changes-install.html` copies the SQL for the Supabase SQL Editor. Only the configured index.html belongs on the host.

Open **Administration → Timetable → Dated changes** and select a published weekday lesson. Cancel just that occurrence, change its teacher, room or subject, or move the lesson to a different time or weekday in the same class and shift. Save, review the shared changes draft and publish it. Remove a change and publish again to restore the regular slot. The weekly and dated drafts share a revision lock but publish independently. The same admin may review and publish. Switching weeks updates both public formats. My class uses Córdoba dates. Refresh open pages after publication.

The database rejects overlaps including breaks within a class and shift. It does not check rooms or teachers across classes. Resolve affected changes before editing their weekly source. Publishing a new weekly timetable retires elapsed changes. The school calendar does not cancel lessons automatically.

Run `node tests/changes.cjs`, `python3 tests/planner.py` and `python3 tests/my-course.py` after building. These exercise SQL and browser behavior locally with test data.

## Mi curso / My class · 1.7

On the home page, choose a year (1–6), division (A or B) and shift (morning or afternoon). The pencil button edits or removes this choice. The browser stores just the group and shift under a project-specific key. When storage is unavailable, the choice lasts until reload. Browsing other classes leaves the saved preference unchanged.

The daily planner uses the same weekly rows as the timetable and refreshes every minute in Córdoba time. The school calendar does not imply lesson cancellations. Personal notices use the public audience field for the school, year, class or shift. The full notice board remains public. No database migration is needed from 1.6.1.

After building, run `python3 tests/my-course.py` with Playwright, Chromium and Firefox. It uses simulated public data and a controlled clock, including a device outside Argentina. Run `python3 tests/planner.py` for the local SQL integration.

## Passwords and sessions · Panel 1.6.1

No migration is required for installations on 1.6. Use the published HTTPS page and register its exact origin and path in Supabase Auth → URL Configuration → Redirect URLs. Admins can copy this value under Account → Security → Recovery settings. Exclude fragments and query strings. Use the standard recovery email link with `{{ .ConfirmationURL }}` and check SMTP delivery restrictions.

The Supabase client uses PKCE for password recovery. Open the latest single-use link on the requesting device in the same browser profile. The temporary verifier uses local storage. Recovery tokens stay in a separate in-memory session. The page removes callback credentials from the URL, checks the recovery type and staff role and requires a fresh sign-in after reset. A local file cannot request a reset. Password changes verify the current password in an isolated sign-in before the update. The password length and predictability hint is local, and the server enforces the project policy. “Sign out other sessions” revokes other refresh tokens. Existing access tokens may work until expiration.

After building, run `python3 tests/account-security.py`, `python3 tests/session.py` and `python3 tests/connected.py` with Playwright Chromium and Firefox. The tests use simulated Auth, not real emails. Check the deployed URL, SMTP delivery and actual reset separately with a test staff account.

## Notices

Apply [the notices migration](../supabase/migrations/20261220000200_notices.sql) after the news media migration. The build generates a local copy page at `portal/dist/avisos-install.html`. Check for `avisos ready` and keep the SQL and the installer off the public site. The standalone demo retains examples. Once installed, the connected portal replaces samples with the active feed or an empty state.

On Home → Notices, administrators can save a bilingual draft, publish immediately, schedule, edit, withdraw or permanently delete a notice. An existing publication stays visible during edits. Withdrawing keeps the draft if one exists. Only active publications and their attachments are visible to guests. Urgent or pinned items link to their full text above the timetable. Class, year and shift filters are public navigation aids. They do not restrict readership. The start and optional end dates are inclusive in Córdoba. The feed refreshes at the local date boundary. Reload to pick up changes from another device.

Run `npm test --prefix tests` and `python3 tests/planner.py` after building. The latter checks the SQL installer, admin workflow, ES/EN, filtering, dates, a simulated day change, attachments and direct links in Chromium and Firefox with local PostgreSQL and mock Auth and Storage. No live database is needed.

## Calendar and timetable

On an existing installation with staff roles, run the [planner migration](../supabase/migrations/20261220000100_planner.sql) in the project SQL Editor. The build also generates a local SQL copy page in `portal/dist/planner-install.html`. Keep it off the host. The result should be `planner ready`. The public site only requires the configured index.html.

Administrators can open Calendar or Timetable from Home. Each section has one shared draft. Save changes, review the entire section, and publish or discard it. The same administrator can review and publish. Staff cannot read or write these drafts. Each public snapshot replaces the corresponding sample data, including when the last item is removed. Visitors see changes on reload. Events use Córdoba time, allow several entries on a date and support years 2000–2099. The timetable supports years 1–6, groups A/B, weekdays, morning and afternoon shifts. Lesson and break times must not overlap within the same class, shift and day. Check these groups and times with the school.

Run `npm ci --prefix tests --ignore-scripts`, `npm test --prefix tests` and `python3 tests/planner.py` after building. The latter connects Chromium and Firefox to PGlite with simulated authentication. It checks the SQL copy page, ES/EN views, calendar navigation, publication, draft isolation, editing, deletion and overlapping periods. Live project configuration is unverified.

## School pages · Panel 1.6

After news media is enabled, run the [school pages migration](../supabase/migrations/20261220000300_school_pages.sql). The copy page at `portal/dist/escuela-install.html` is for local use. Expect `school pages ready`. Use only the generated index.html on the host.

Home → Our school and Contact let administrators edit each page independently. Our school requires a bilingual heading and description to publish and accepts up to six approved photos. Contact supports an address, two phones, email, bilingual office hours and HTTPS profiles on Instagram, Facebook and YouTube. Empty fields stay hidden. Data must be confirmed by the school. Save draft, preview both languages and publish the chosen page. Withdrawing restores the original placeholder. The shared draft takes precedence over a withdrawn version.

After building, run `npm test --prefix tests` and `python3 tests/planner.py`. These cover access checks, file visibility, concurrent edits, validation, independent publishing, preview, ES/EN, contact links and photo gallery in local Chromium and Firefox. Auth and file transfers use mocks. Production data and permissions require a separate check.

## Staff workspace

The sign-in form and Account display the panel version. Administrators can select New notice directly on Home. Notices has its own mobile navigation item. Archive is available from Home or News. Account lets staff switch between browser persistence and the current tab. On local files or with blocked storage the setting stays visible with an explanation. No additional migration is required after `avisos ready`.

## Remembered staff sessions

On HTTPS and secure loopback origins, **Keep me signed in** is checked by default on the password and invitation activation forms. Uncheck it on shared devices. The Supabase SDK maintains the session in origin-local browser storage only after the password is set and the database confirms a staff role. The portal never saves the typed password. A local file, a blocked storage provider or opting out leaves only a temporary in-memory session. Private browsing, clearing site data, a change of domain or Supabase session limits may require signing in again.

On return, Auth verifies the account and the database checks the current role before enabling the panel shortcut. The desk opens on request. **Account → Sign out** clears this browser's saved login. Session storage is accessible to scripts on this origin. Host the portal on a dedicated HTTPS origin without untrusted scripts.

Run `python3 tests/session.py` after the build. This test closes Chromium and Firefox, reopens temporary profiles, and checks refresh, retries, temporary sessions, role changes, sign-out and blocked storage using simulated Auth responses.

## Staff and news

If **Team** already loads invited accounts, the invitation update needs no SQL. Install [invite-staff](../supabase/functions/invite-staff/index.ts) in the same Supabase project as described in the [function guide](../supabase/README.md#invitaciones-desde-el-portal). The local generator includes a copy button for the function source. Use the Edge Functions editor, never SQL Editor. Select your previous trusted index.html in the generator, verify the project URL and download the new file. The generated portable page contains no server code or privileged key. Earlier projects without the roles directory need the [roles migration](../supabase/migrations/20261218000400_staff_roles.sql) first.

Staff can sign in using the profile icon in the header or **News → Sign in**. The news button shows **Open my panel** and the user's role when signed in. The footer contains school information and six bilingual links. No database change is needed for this update.

Home and News show excerpts. Select a story to read its full text in a full-screen dialog. Each link uses `#story-<publication id>` and resolves against the same public feed, including on reload. Unpublished or missing stories show an unavailable message. The language switch, gallery and PDF downloads work inside the reader. Back returns to the source card, or News for a direct link opened in a new tab. No database migration is required.

Published photos share in-flight requests and object URLs across Home, News, the reader and the gallery. The tab keeps up to 24 completed photos or 24 MiB of compressed files, whichever comes first. It clears the cache on feed refresh and sign-out. Failed requests can retry. Drafts, staff previews and PDF downloads bypass this cache. No photo is written to persistent app storage. Reloading the page starts a fresh cache.

Home can preload one cover and the gallery can fetch the next photo. Covers start loading within 640 px of the viewport and thumbnails within 120 px. Browsers reporting Save-Data, 2G or slow 2G skip speculative preloading. The first transfer still depends on Storage and network speed. The browser tests simulate concurrent requests, language changes, failed downloads and session revocation.

For file uploads, run the [optional media SQL](../supabase/migrations/20261218000500_news_media.sql) once after the news schema. It is available from the first disclosure in setup.html. Keep the bucket private. See [storage rules and limitations](../supabase/README.md#archivos-de-noticias). Use the updated editor for stories with attachments. An older editor will omit the attachment list when it saves.

After sign-in, the full-screen planner uses bottom navigation on phones and a sidebar on desktop. Home shows the Córdoba date, counts, the latest public stories and up to three accessible drafts. The current schema has no draft timestamps, so these are not an activity log. Account contains the session email, role, language and sign-out. View site returns to the public page without signing out.

Authors can preview both languages locally without writing to the database. On small screens a check marks each completed translation. Leaving a modified form asks for confirmation. Save drafts explicitly before closing the browser. There is no autosave. Saving uploads selected attachments to Supabase Storage. Set cover promotes an image to the first position.

Administrators can search Published, Drafts and Archive by title or text in either language. Unpublish moves a story to Archive. Restore brings it back. Delete requires a second confirmation and permanently removes the selected story and its completed versions, or just the selected draft. An unfinished revision blocks deletion of its parent. Editors have no deletion access.

Keep the default Supabase invite template for the initial test with a team member. Follow the bootstrap instructions in the Supabase guide. In a trusted local copy choose **News → Sign in → I have an invitation**. Enter the invited email and copy the original **Accept invitation** link without opening it. This one-time link is private. The client accepts only an invite link from the configured project, submits the token hash using the official Auth client, ignores redirects, and compares the verified email before password setup. With custom SMTP and the optional code template, **I have a code** remains available. There is no open registration. A project operator sends the initial administrator invitation via the dashboard. Subsequent invitations are available in **Team → Invite a team member**. Select a role, review the recipient and click **Send invitation** only when ready to send real mail. The default role is Staff. External recipients typically need custom SMTP. Only administrators can open **Team** to search invited accounts by email, filter by role, see pending invitations and grant, change or revoke another account's role. The directory is fetched on demand and is never persisted in browser storage. Role changes require confirmation and check the email and previous role on the server. Personal access is rechecked on navigation. Already rendered pages may remain visible until navigation. If Auth accepts the email but assignment is uncertain, refresh Team and check the role manually before taking further action. No personal student data is needed.

The Playwright integration test loads the generated page in Firefox at 360 px and Chromium at 1280 px using a mocked fetch boundary, including default invite links, invalid projects and mismatched email, invitation codes, configuration import, full-screen navigation, drafts, bilingual previews, unsaved edits, publishing, editing archived stories, restore, search, cancellation, error handling, deletion, directory privacy, role changes, stale confirmations, invitation review, partial success, SMTP errors, rate limits, session revocation, entry points, image compression, gallery, upload errors, draft recovery and PDF downloads. The home layout is also checked from 320 to 1440 px. Run the separate PGlite SQL tests with `npm test --prefix tests`. Real email delivery, Auth, Storage, CORS and API permissions still require a test project. Publishing to a test project exposes the story through its public API even without a website deployment.
