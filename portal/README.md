# IPEM 187 · Connected test portal

[Обновить работающий портал](UPDATE.ru.md) · [Первый вход на русском](START.ru.md) · [Configuración de Supabase](../supabase/README.md)

The standalone demo remains usable offline. This separate build includes the official Supabase JS client and embeds the existing planner. It removes sample stories before connecting to a test feed. Calendar and timetable samples are replaced independently on first publication. Other school data remains illustrative. The portal treats news as plain text.

## 1.99.9 · Portal en español y cursos por turno

Los cambios de divisiones entran en vigencia al publicar la configuración. Tanto la vista semanal como el detalle filtran los cursos del turno activo. En Inicio solo se elige el curso desde **Mi curso**. Si se quita la división guardada, se conserva el turno y se selecciona la primera división disponible del mismo año. La preferencia queda en el dispositivo.

La versión conectada usa `es-AR` aunque el navegador tenga una preferencia anterior. `spanish.js` conserva las traducciones que ya tienen contenido y completa los pares nuevos con texto en español. Al borrar una descripción opcional de un evento o el horario de atención se vacían los dos campos según la validación de la base. No se necesita una migración. Para importar mesas, usá fecha, hora, curso, turno, materia y, opcionalmente, aula y docentes. Ejemplo ficticio en formato de planilla.

```text
2027-03-12;08:30;2A;M;Historia;12;Equipo docente
```

Para probar la versión actual, instalá las dependencias de `portal` y `tests` con `npm ci --prefix portal` y `npm ci --prefix tests` y usá Python con Playwright, Chromium y Firefox. Ejecutá desde la raíz. Reemplazá las rutas de los ZIP por las de los paquetes locales. Para probar el sitio en el navegador, serví el ZIP descomprimido con `python -m http.server 8000 --bind 127.0.0.1 --directory CARPETA`. Un ZIP configurado se conecta a su proyecto real. Usá los datos simulados de los tests para probar escrituras.

```sh
node portal/build.mjs
IPEM_CSP_ORIGIN="$SUPABASE_URL" node portal/build.mjs --pwa
node tests/spanish.mjs
npm test --prefix tests
PWA_TEST=1 python tests/planner.py
PWA_TEST=1 python tests/session.py
PWA_TEST=1 python tests/account-security.py
for test in interface modules press launch search my-course news-desk connected pwa; do
  python "tests/$test.py" || exit 1
done
python tests/security-headers.py ../IPEM187-PWA-1.99.9.zip
python tests/pwa-install.py ../IPEM187-PWA-1.99.9.zip ../IPEM187-PWA-1.99.8.zip
```

## 1.99.8 · PWA security headers

Use a trusted project origin for the target build. Set `IPEM_CSP_ORIGIN` to the same public project URL used in setup, without a trailing slash. This narrows the generated connection policy to that origin. Leaving it unset builds a portable template that permits HTTPS requests to Supabase subdomains. Use an exact origin for a school release. Changing the project requires rebuilding the package. The standalone HTML does not have Vercel response headers.

```sh
node portal/build.mjs
IPEM_CSP_ORIGIN="$SUPABASE_URL" node portal/build.mjs --pwa
PWA_REPORT_ONLY=1 python tests/security-headers.py
python tests/security-headers.py
PWA_TEST=1 python tests/account-security.py
PWA_TEST=1 python tests/session.py
python tests/pwa.py
python tests/pwa-install.py ../IPEM187-PWA-1.99.8.zip ../IPEM187-PWA-1.99.7.zip
```

Use the generated `portal/dist/pwa/vercel.json` alongside the matching HTML and assets. The build calculates the two launch script hashes and updates the worker version when the configuration changes. The report-only flag affects local test fixtures only. To verify an assembled release and the exact project restriction, pass the ZIP as the argument to both runs of `tests/security-headers.py`. The test substitutes a synthetic origin and key before the browser opens. Only local data is used.

## 1.99.7 · Divisions by shift and site status

The two shift tabs share the existing 1.99.6 schema. If upgrading from 1.99.5, apply the class shifts migration once. Build with `node portal/build.mjs` and `node portal/build.mjs --pwa`. Keep the separate SQL copy helper `portal/dist/class-shifts-install.html` outside the public package.

Each tab edits just that shift. A year with B hidden in both shifts is stored in `single_years`. The holiday radio uses the existing `holiday` flag, keeping the saved public or prototype visibility. After maintenance the fallback is prototype.

Run `npm test --prefix tests`, `PWA_TEST=1 ONLY_SETTINGS=1 python tests/planner.py`, `python tests/my-course.py` and `python tests/pwa.py` to exercise drafts, staff permissions, editing, saved classes, PE, off-shift groups and offline startup. Check the upgrade with `python tests/pwa-install.py /path/to/IPEM187-PWA-1.99.7.zip /path/to/IPEM187-PWA-1.99.6.zip`.

## 1.99.5 · School holidays and class divisions

Apply the academic options migration after the settings module. Build both variants with `node portal/build.mjs` and `node portal/build.mjs --pwa`. The copy helper `portal/dist/academic-options-install.html` is for the administrator only. Keep it outside the public package.

Run `npm test --prefix tests`, `PWA_TEST=1 ONLY_SETTINGS=1 python tests/planner.py` and `python tests/pwa.py` locally. The browser tests use a local PGlite schema or simulated API responses. They exercise the settings draft and publication, the home page for guests and saved classes, both languages, offline restart and reconnection. For upgrades use `python tests/pwa-install.py /path/to/IPEM187-PWA-1.99.5.zip /path/to/IPEM187-PWA-1.99.4.zip`.

## 1.99.4 · Touch feedback

Run `node portal/build.mjs --pwa` and `python tests/press.py` from the repository root. The test uses the same local fixtures as `tests/interface.py`. At 360 px it checks touch feedback, release and cancellation, scrolling, rapid menu toggling, keyboard focus and reduced motion in Chromium, including the settings dialog in a shadow root. Use a physical Android device to check native rendering in Chrome and the installed PWA separately.

## 1.99.3 · Responsive interface and loading states

The planner, calendar, exam dates and next lesson share the launch layer until the visibility settings arrive. Independent feeds, attachments and staff views use local placeholders. The 160 ms visual delay for list placeholders never delays a response. Reduced motion keeps them static.

Build both variants with `node portal/build.mjs` and `node portal/build.mjs --pwa`. Run `python tests/interface.py`, `python tests/search.py`, `python tests/my-course.py` and the browser tests below. The new interface test simulates a short visual viewport and a failed staff request. Check an actual mobile keyboard separately.

## 1.98.3.2 · Public portal and staff modules

`client.js` reads published data anonymously with PostgREST and the Storage download endpoint. It loads `staff.js` and the desk stylesheet for sign-in, password recovery or a saved session. A restored session updates the shortcut without fetching private lists. Opening the workspace with a verified role loads `editors.js`. Supabase remains responsible for authorization. Treat all shipped scripts as public.

The PWA build derives its offline allowlist from the static module imports, styles, images, fonts and installation assets. Each file has a SHA-256 digest. Installation reuses matching files from previous versions and the browser's HTTP cache. Failed verification leaves the previous offline version in place. Dynamic imports and API responses stay outside the shell cache. The separate public planner snapshot still uses its own field allowlist. The optional CSS-only timetable example lives in `example.html`. The single-file generator continues to inline both code paths.

After building both variants, run these checks from the repository root with the browser dependencies below. The planner tests also need `npm ci --prefix tests` for PGlite.

```sh
python tests/modules.py
python tests/launch.py
python tests/news-desk.py
python tests/connected.py
PWA_TEST=1 python tests/account-security.py
PWA_TEST=1 python tests/session.py
PWA_TEST=1 python tests/planner.py
python tests/pwa.py
python tests/pwa-install.py
# For an upgrade test supply the configured archives in this order.
python tests/pwa-install.py /path/to/IPEM187-PWA-1.99.4.zip /path/to/IPEM187-PWA-1.99.3.zip
```

Measured with `tests/pwa-install.py` using both configured ZIP files, a clean browser profile and mocked public API calls. The figures count HTTP response bodies including worker installation, with Brotli quality 5 except for PNG. API data, news attachments and HTTP headers are excluded.

| First visit to / | 1.98.2 | 1.98.3.2 | Reduction |
| --- | ---: | ---: | ---: |
| Chromium, 360 px | 763,834 B | 366,725 B | 52.0% |
| Firefox, 1280 px | 796,232 B | 366,725 B | 53.9% |

Both engines reused the assets and scripts on a repeat visit. A simulated mismatch in either HTML or CSS preserved the previous offline cache. The uncompressed index shrank from 1,157,954 to 43,491 bytes. Actual timings and transfers depend on the hosting configuration, the connection, and the content the school publishes.

## 1.98.2 · Reusing the first navigation

During installation the service worker checks the HTTP cache for the scope root and `index.html` using `only-if-cached` in same-origin mode. The public shell must match the build's SHA-256 after normalizing the two public settings filled by the setup page. This identifies the template, not the configured project. Serve each project from its own origin and deploy the eight matching files together. Redirects, private responses and mismatched builds are rejected. Hosts that inject markup can prevent offline installation.

A miss triggers a clean network fetch without cookies or query parameters. A first visit with a query string can therefore still download two HTML bodies. Online navigations stay network-first. The planner snapshot and role permissions are unchanged.

Run `node portal/build.mjs --pwa` then `python tests/pwa-install.py` and `python tests/pwa.py`. To exercise upgrades, pass both archives in order, for example `python tests/pwa-install.py /path/to/IPEM187-PWA-1.98.2.zip /path/to/IPEM187-PWA-1.98.1.zip`. The local test counts HTTP response bodies at the server, including service-worker requests. It uses Brotli quality 5 and simulated API responses. The baseline excludes headers and Supabase traffic.

| First visit to / | 1.98.1 | 1.98.2 | HTML transfers |
| --- | ---: | ---: | ---: |
| Chromium, 360 px | 1,086,618 B | 763,834 B | 2 → 1 |
| Firefox, 1280 px | 1,119,016 B | 796,232 B | 2 → 1 |

## 1.98.1 · First paint

Build with `node portal/build.mjs` and `node portal/build.mjs --pwa` from the repository root. The connected build inserts the launch markup and CSS before the static preview. A head script enables the loading layer before the first render. Without JavaScript the original static preview remains available. The latest planner request controls the handoff and uses the existing public snapshot on timeout in the PWA. The layer has no minimum display time. The offline cache policy and database schema are unchanged.

Run `python tests/launch.py` with Playwright, system Chromium and Playwright Firefox. The test holds the planner response, checks every pending frame for exposed navigation and sample lessons, then tests direct links, maintenance, timeout and retry. Widths include 320, 360, 390 and 1280 px. Use `python tests/pwa.py` for offline starts, reconnect and cache isolation. The existing session, course, connected and planner tests cover saved language, staff access, filtering and visibility changes. This release targets the transition. The second HTML transfer on PWA installation is still pending.

## 1.97.2 · Settings writes

The API role loads safeupdate. Use the [one-function migration](../supabase/migrations/20261228000200_settings_safeupdate.sql) for existing 1.97.1 databases. Fresh installs include the predicate. The build produces `portal/dist/settings-fix-install.html` for manual upgrades. Keep this file outside the deployment. Run `node tests/settings.cjs` and `ONLY_SETTINGS=1 python tests/planner.py` after building to check the legacy migration, the explicit predicate and error handling in both browsers.

## 1.97.1 · Connected school settings

Build both variants as described below. Run `supabase/migrations/20261228000100_settings.sql` after the 1.96 prerequisites. Only the administrator sees **Cuenta → Configuración**. The staff panel explains when the RPC is missing. Keep the generated `portal/dist/settings-install.html` outside the site.

The shared UI in `prototypes/settings-1971` mounts inside the staff panel through `settings.js`. In connected mode it reads and writes revisions through Supabase. The standalone demo remains local. The preview summarizes available sections and up to three published items per category. It does not simulate the full public router. The portal uses `site.js` for navigation, the public identity, maintenance and section visibility. A custom crest changes the page and favicon. Installed PWA launch icons remain static.

From the repository root, run `npm --prefix tests test` and `ONLY_SETTINGS=1 python tests/planner.py` for SQL and the settings workflow with local PostgreSQL fixtures. Use `python tests/pwa.py` to check the public cache and disabled links after offline restart. The full planner suite also checks installer copy accuracy. Test rapid transitions and both directions in the [standalone preview](../prototypes/settings-1971/README.md).

Clients receive changes on reload or reconnection. Previously downloaded content on disconnected devices cannot be revoked remotely. PWA snapshots store only selected public fields. Reconnection replaces hidden planner entries with empty slots. A hidden section retains its records in the database.

## 1.96 · School day on the public home page

Build from the repository root with `node portal/build.mjs` and `node portal/build.mjs --pwa` after installing the existing dependencies. Use the matching setup page in `portal/dist` to generate the connected HTML. For PWA testing, put it in the generated PWA folder as `index.html`, run `python -m http.server 8000 --directory portal/dist/pwa` and open `http://localhost:8000/`. Keep the setup pages out of the web root. No new migrations after 1.95.

- `home.js` and `home.css` arrange the existing public sections, header, mobile language switch and shortcuts. `my-course.js` uses the Córdoba clock and the same weekly rows as the full timetable, including breaks, PE and the saved contraturno group. Without a preference, the notebook keeps its quick class preview.
- The date buttons project the weekly timetable onto Monday through Friday. Weekends open the coming Monday. Calendar events do not automatically cancel or replace lessons. The device clock must be correct.
- Run `python tests/my-course.py`, `python tests/search.py`, `python tests/pwa.py`, `python tests/planner.py`, `python tests/connected.py` and `python tests/session.py` with Playwright, Chromium and Firefox. Fixtures in the test scripts simulate Supabase. Coverage includes language alignment, navigation, time changes, empty days, course persistence, published content, staff features and the offline cache. These checks do not change the deployed site.

## 1.95 · Staff profiles and publishing history

Apply `20261227000100_profiles.sql` after the existing staff, timetable, notices and school page migrations. It is transactional and safe to rerun. The installer at `portal/dist/profiles-install.html` copies SQL for a project owner. Keep this page and the SQL file outside the web root. Build the two variants with `node portal/build.mjs` and `node portal/build.mjs --pwa`.

The profile belongs to the authenticated, confirmed staff member. The private table has RLS enabled and no direct client grants. The API accepts no user ID or role. A revision check prevents simultaneous edits from silently overwriting each other. Removing a staff assignment removes the profile. Profile photos are square JPEG thumbnails (192 px, up to 32 KiB), stored in the private row. Photos do not use a public bucket. Profile preferences load when opening the staff panel. Language follows the site unless explicitly selected. An explicit choice switches the portal language on panel entry.

Opt-in bylines are off by default. The original draft author's name is copied at first publication and retained across edits, archiving and subsequent changes to the profile or role. Changing the setting only affects future publications. Public feeds do not expose profile IDs, titles, photos or emails. A client running against an older schema can still read news and use the existing editors.

The admin activity log begins at installation. It records the latest 300 changes to publications, notice and planning sections, school pages and deleted news drafts. It does not record logins or a full revision history. The UI resolves staff email and available titles at read time. Deleted records are represented by short IDs. It is not a backup.

Run `npm --prefix tests test` for local database policies and `ONLY_PROFILES=1 python3 tests/planner.py` for browser checks with PGlite. The latter covers both languages, photo selection and removal, profile settings, returning sessions, the byline and activity at 360 and 1280 px. The public demo remains standalone.

## 1.94.1 · Integrated staff workspace

Build the connected client with `node portal/build.mjs` and the PWA with `node portal/build.mjs --pwa` from the repository root after installing the dependencies below. The offline demo has no staff login. The admin menu now groups school pages, FAQs, notices and news under **Content**, and the timetable, calendar, exams and agenda under **Academic**. The latter uses the original editor, with shared revisions and whole-section publication. The draft centre counts each shared section once, including an empty list awaiting publication. The existing editor role keeps Home, News, Drafts and Account. The role is checked on navigation and the database still enforces permissions.

`staff-workspace.js` and `workspace.css` implement the dashboard, menus and staff search. On opening the admin dashboard, seven existing section reads run in parallel with the news queries. The snapshot can be reused for 30 seconds within the open panel. Opening a section editor, closing the panel or changing roles clears it. A failed section is identified in the draft summary. The account directory is queried only inside Team. The search filters loaded records locally, including both translations, and never indexes attachment contents. No new migration follows 1.93.

After building both variants, run `npm --prefix tests test` for database permissions and `python3 tests/planner.py`, `python3 tests/connected.py`, `python3 tests/news-desk.py`, `python3 tests/session.py`, `python3 tests/account-security.py` and `python3 tests/pwa.py` for the browser flows. The fixtures use local PGlite or simulated services. Tested at 360 and 1280 px with ES/EN in Chromium and Firefox. Production configuration and delivery of real email are outside these tests.

## 1.93 · Frequently asked questions

Apply [the FAQ migration](../supabase/migrations/20261226000100_faq.sql) **after** exams. It adds one row to the private planner, preserves the previous validator under a versioned name and delegates other sections to it. The existing read RPC returns published rows only. The existing write RPC enforces the administrator role and revision checks. The six initial ES/EN questions are inserted once as a private draft. Rerunning the FAQ migration does not reset edits or restore discarded drafts. Do not rerun earlier planner migrations over this one.

Use the admin home shortcut to edit questions. Both translations are required. Choose timetable, exams, portal or school. Only nonempty categories are displayed. Limit 100 entries, 180 characters per question and 1,500 per answer. Answers are plain text. Publication replaces the whole FAQ. The public route is `#faq`. Search opens `#faq-<id>` and expands that answer. Search and offline use only published data from the existing planner response. No new endpoint, file storage or browser key is required.

Build both variants below. The generated `portal/dist/faq-install.html` copies the migration for mobile users and stays outside the public package. Run `node tests/planner.cjs` for local PostgreSQL checks, `ONLY_FAQ=1 python3 tests/planner.py` for the browser workflow, and `python3 tests/pwa.py` for offline checks. Omit ONLY_FAQ to include the other planner sections. The local PostgreSQL and browser fixtures use synthetic accounts and never change a live project.

## 1.92 · Portal search

Build the connected portal or PWA as below. No database migration or new configuration is needed on 1.91. The magnifying glass and the `/` shortcut open the same dialog. Both languages are indexed together. Use a class code like `5B`, a subject, or words from the body of an article. Enter opens the first match. Escape closes the dialog. Click a section with more than three matches to see the rest.

The index is built in memory from the public views, never the staff desk. It covers published lessons (excluding breaks), exams from today onward in Córdoba, loaded public stories, current notices and published calendar entries. Mi curso prioritizes matching lessons and exams. Selecting a result sets the visible timetable filters without saving a new class. The PWA can search saved planner data offline. No search history is stored by the app. Search cannot find text inside attachments or records the page has not loaded. Edit content in the existing administration screens. Synthetic cases belong in `tests/search.py`.

Build both variants and run `python3 tests/search.py` and `python3 tests/pwa.py` with Playwright Chromium and Firefox. Tests cover both locales, direct navigation including cross-month events and Contraturno, empty results, keyboard use, offline search and unchanged fetch count during typing. Set `PANEL_SCREENSHOTS` to a temporary directory to capture screenshots.

## 1.91 · Exam dates

After installing the planner and Contraturno, apply [the exams migration](../supabase/migrations/20261223000100_exams.sql) in the same project. Do not reinstall the old planner over it. Both builds include `#exams`. The school supplies all dates. Only an administrator can edit or publish the shared exams draft. Publishing replaces the whole exam list, including past dates. A stale revision must be reloaded. There is a limit of 2,000 entries including the archive.

For bulk entry paste 6–8 tab- or semicolon-separated columns without headers. Use date (YYYY-MM-DD), time (HH:MM in Córdoba), year with optional division (1–6, A/B), shift (M/T/*), subject in Spanish, subject in English, optional room and optional teachers. The archive starts the day after each exam in Córdoba. Mi curso includes exams for the whole year and both shifts when applicable. Only the last successfully fetched public exam list is available offline in the PWA.

After building both variants, run `node tests/planner.cjs`, `python3 tests/planner.py`, `python3 tests/pwa.py`, `python3 tests/my-course.py` and `python3 tests/session.py` with the test dependencies and Playwright browsers installed. These use local fixtures, including synthetic exam dates, and do not publish to Supabase.

## Standard build

Run from the repository root with Node.js 22.18 or later.

```sh
npm ci --prefix portal --ignore-scripts
npm run build --prefix portal
python3 tests/connected.py
```

Open `portal/dist/setup.html` locally. It accepts the standard project URL and an `sb_publishable_` key. It produces a configured `index.html` on the device. Keep generated files out of Git. The setup file does not contact Supabase. Opening the generated file queries the project's public news feed. The code is bundled locally, with no CDN. Use a trusted browser or loopback HTTP server. Keep the generator private and check the project URL before entering any login details. Never give the browser a privileged key.

## Contraturno and Physical Education · 1.9.0

Upgrade a working planner with [the additional validation migration](../supabase/migrations/20261222000100_contraturno.sql). Both build commands produce a local SQL copy page in `portal/dist/contraturno-install.html`. Never put this helper on the public host. Install the migration after the original planner. Update the site before publishing the new types. Existing timetables and revisions are preserved. This branch extends 1.7.3, excluding the separate dated exceptions experiment.

The base shift identifies the class. Times are local to Córdoba. Years 5 and 6 support a single pair of named groups per class and shift. Enter both names in the editor. Only periods of different subgroups can overlap. PE and breaks include both groups. Saving a group in My class personalizes the home page and both timetable views. The timetable dropdown only changes the current view. The offline cache stores public subgroup numbers and public subject names. No student records or sign-in are required.

After both builds, run `node tests/planner.cjs`, `python3 tests/planner.py`, `python3 tests/my-course.py` and `python3 tests/pwa.py`. Local PGlite tests cover upgrades, draft access, paired subjects, conflict checks and publication. Browser fixtures exercise both languages, layouts, group selection, the next lesson and offline timetables. Test names and times are illustrative.

## News desk · 1.7.3

Editors see their own drafts first on Home. The status filters use the two titles and bodies. Readiness indicates nonblank fields only. It does not approve a story. Incomplete drafts can be saved in Supabase with Save and continue or Ctrl/Cmd+S. Save draft returns to the list. Both require network access. No automatic saving, migration or new role is involved. The most recently saved draft ID stays in memory for ordering during this session. The public offline cache excludes drafts.

Build both variants, then run `python3 tests/news-desk.py` for the PWA editor and `python3 tests/connected.py` for shared staff flows. The editor test uses simulated Auth and data in Chromium at 360 px and Firefox at 1280 px, with extra layout checks, ES/EN, partial drafts, status and search filters, rejected saves, retry, keyboard save and publication. Use `python3 tests/pwa.py` for the service worker and `npm test --prefix tests` for local database policy tests.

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

## Optional PWA for Vercel

The optional PWA build introduced in 1.7.2 reuses the Supabase schema from 1.7.1. The standard single-file build stays available. Run these commands from the repository root with Node.js 22.18+, ImageMagick 7 (`magick`), Python Playwright, Chromium on PATH and Playwright Firefox.

```sh
npm ci --prefix portal --ignore-scripts
npm run build:pwa --prefix portal
python3 tests/pwa.py
```

Open `portal/dist/setup-pwa.html` locally and select the previous configured portal. Place the generated `index.html` in `portal/dist/pwa/` alongside the manifest, four icons, worker and Vercel configuration. Keep generated files out of Git. For a plain static Vercel project, publish the entire contents of `portal/dist/pwa/` at the project root, including `assets/`, `scripts/` and `example.html`. Merge the headers if the project has custom Vercel settings. Keep the existing public HTTPS origin and serve the root without authentication or a redirect. A local file preview cannot install a PWA.

Open the site online first. Choose **Instalar aplicación** in the mobile menu or footer. Offline mode saves the public shell and published timetable and calendar fields, including their save time. It never queues edits. Authentication uses the existing staff session settings separately. The service worker skips API traffic and query strings. Clear site data to remove offline copies and local preferences. Use a new build when changing the shell, worker or icons.

The local test serves a temporary portal with simulated Supabase responses and a real service worker. It checks the Chromium manifest and installability diagnostics, simulated install buttons, offline navigation after closing a tab, ES/EN, a saved class, reconnect, partial service failure, missing data and cache contents at 360 px in Chromium and 1280 px in Firefox. Device installation, live data and Vercel routing require separate testing on the published origin.
