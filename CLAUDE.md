# Lagio

Lagio (from Lithuanian *lagaminas*, suitcase) is a Lithuanian-first travel organizer that runs as a phone web app (PWA). It keeps everything for a trip in one place: itinerary, bookings, ticket PDFs, packing list, spending and notes. Everything is stored on the device and works offline.

Full plan and decisions: https://claude.ai/artifact/FFVHvmndgw6YtoSiQNHyfN

## About the owner
- Knows basic HTML, CSS and some JavaScript. Explain new ideas (components, state, IndexedDB, service workers) in a sentence or two the first time they come up.
- Prefers small steps: propose the plan, wait for an OK, build, then test together.
- Earlier app built the same way: Mokis (bills PWA on GitHub Pages). Copy and adapt useful parts from it; no shared library.

## Stack
- Preact + htm, **no build step**. Library files are downloaded into `/vendor/` and imported as ES modules. Never load them from a CDN at runtime.
- IndexedDB for all records and files (PDFs, images).
- Service worker + web manifest, so the app works offline and can be installed.
- JSZip for the trip file; Web Crypto (AES-GCM + PBKDF2) for the password lock.
- Hosted on GitHub Pages.

## Run locally
Serve the folder over localhost (service workers need localhost or HTTPS), for example:
- VS Code "Live Server" extension, or
- `node tools/serve.mjs`, then open http://localhost:8080 (Python is not installed on the owner's PC)

Automated checks in a headless Edge at phone size: `node tools/browser.mjs <scenario.mjs> <screenshot folder> <profile folder>` (see the comment at the top of the file). `http://[::1]:8080` runs the service worker in production mode (saved copy first).

On localhost the service worker loads the newest files first; on the published site it uses its saved copy first.
Run `node tools/check.mjs` before every commit (language keys, hard-coded text, offline file list, storage rule, samples/ not tracked), and `node tools/test-tickets.mjs` when the ticket reading rules change (`node tools/make-samples.mjs` makes the made-up tickets in the git-ignored `samples/`).

## Folder map
```
/index.html  /manifest.json  /sw.js  /CHANGELOG.md
/js/          app.js db.js store.js router.js i18n.js pwa.js transfer.js crypto.js rates.js config.js share.js pdfjs.js ticket-scan.js
/js/modules/  trips itinerary bookings checklist spending notes (one .js file each)
/js/ui/       screens and shared components (html.js, shell.js, empty-state.js, …)
/lang/        lt.json en.json (flat keys like "home.title"; plurals as {one, few, many, other})
/css/  /icons/  /vendor/ (preact, htm, jszip + README with versions)
/tools/       serve.mjs (local server) check.mjs (pre-commit checks) update-sw.mjs (offline file list + version) browser.mjs (headless Edge test runner) make-samples.mjs (made-up tickets → samples/) test-tickets.mjs (ticket reading rules)
/docs/tests/  written test cases per milestone
```
When adding a file the app loads, run `node tools/update-sw.mjs` (rewrites the `FILES` list in `sw.js`; `node tools/update-sw.mjs 0.3.3` also sets the version).

## Rules that must never break
1. Only `js/db.js` touches IndexedDB. Everything else calls its functions.
2. No visible text in code: always `t('key')`, with the key in both `lang/lt.json` and `lang/en.json`. Lithuanian is the default language.
3. Every record has the base fields `id` (UUID), `tripId`, `createdAt`, `updatedAt`, `deletedAt` (soft delete) and `version`.
4. Every record type and attached file is included in trip export and import.
5. No network calls except the optional exchange-rate fetch. The app must work with the network off.
6. Mobile first: everything works at 360 px wide.
7. Plain, readable code with short comments.

## Workflow
- Skills, if available: `lagio-core` (context), `lagio-feature` (recipe for each feature), `lagio-ship` (checklist before commits and releases).
- For every feature: agree the scope, then data, module logic, screen, LT and EN text, export support, written test cases.
- Before every commit: works offline, no hard-coded text, Lithuanian checked, export then import loses nothing, 360 px layout, no console errors, data from the previous version still opens.
- Commit messages: one line in English saying what the user gets.
- Every release the user can notice gets a "Kas naujo" entry: add `{ version, date }` at the top of `NEWS` in `js/modules/news.js` and the text `news.v<version>` (dots → underscores) in both lang files. check.mjs fails if a listed version has no text.

## Decisions
Technical decisions made while building (the full list is in the plan doc and the `lagio-core` skill).

| Topic | Decision |
| --- | --- |
| Trip stage | Calculated from the dates each time (`getTripStage`); no saved `status` field |
| Preact version | Stay on 10.x (10.29.8) until 11 has settled; upgrade = swap two vendor files |
| Persistent storage | Requested when the first trip is saved, not at startup (Firefox shows a popup) |
| Domain | https://lagio.lt since 30 Nov 2026 (`CNAME` file, GitHub Pages; the old tomaszalner-ui.github.io/lagio/ redirects). Its own origin, so storage is no longer shared with Mokis; data from the old address moves over by export → import. Cache names still start with `lagio-`, the service worker only deletes `lagio-` caches, and Lagio never clears storage site-wide. `CONTACT_EMAIL` stays empty until a mailbox exists |
| Trip's own tripId | A trip's `tripId` is its own `id`, so one tripId lookup per store finds everything of a trip |
| Duplicating a trip | Copies name, places, colour, currency, travelers, budget, the packing list (unticked) and notes; no dates |
| Document ↔ booking | Only the document's `bookingId` links them; bookings have no `documentIds[]` |
| Files | PDF or image; ask before adding a file over 20 MB; show space used per trip. File content in `files`, description in `documents` |
| PDF viewer | PDF.js 6.5.438 legacy build in `vendor/pdfjs/` (with cmaps and standard fonts), loaded only when a PDF opens; pages drawn to canvas near the screen; pinch and +/− zoom |
| Deleted files | Content freed on app start once deleted more than 7 days ago (`purgeDeletedFiles`); the record stays with `deletedAt` and `contentRemovedAt` |
| Travel times | Flight, train, bus, ferry may end up to 26 h "before" they start (time zones): a note, not an error. Stays and car rentals stay strict |
| Trip file | `.lagio` zip: `trip.json` (`app`, `formatVersion` 1, `appVersion`, records per store) + `files/<id>` stored uncompressed. Deleted records are left out. Every store except `files`/`settings` must be in `EXPORTED_STORES` (check.mjs) |
| Password lock | Optional extra step in the export box ("Užrakinti slaptažodžiu…"); unlocked stays the default. Password ≥ 8 characters, typed twice, 👁 toggle, never stored; no recovery. `js/crypto.js`: PBKDF2-SHA-256 600 000 rounds (16-byte salt) → AES-GCM 256, in 4 MB pieces (IV = 8 random bytes + piece number; header + piece number as extra data). File: "LAGIO-LOCKED\n" + header length + JSON header + pieces; name "-uzrakinta.lagio", type application/octet-stream. Import: `readTripFile(file, { password })`, errors locked / wrongPassword; header limits (rounds ≤ 5 M, piece ≤ 16 MB, exact length) checked before any work |
| Backup of all trips | Nustatymai (⚙ in the top bar, `#/settings`) → **Eksportuoti visas keliones**: a .lagio zip with `backup.json` (`kind: 'backup'`, trips `[{ id, name }]`, own `packingTemplates`) + `trips/<id>.lagio` (normal trip files, stored). All trips incl. archived; 400 MB in total (`tooLarge` → export big trips separately). Optional lock as for one trip. Import: `readTripFile` returns `kind: 'backup'` with a bundle per trip (each read with the single-trip checks; no nesting, no extra/missing/swapped entries); per trip new → Importuoti/Praleisti, existing → Praleisti (default)/Pakeisti/Kopija; `importBackup` saves the chosen trips in one transaction, then adds templates whose name is not on the phone. Each exported/imported trip counts as backed up |
| Apie Lagio, Privatumas | `#/about` (Home footer, Nustatymai) and `#/privacy` (from Apie), texts in lang files. `js/config.js` holds `CONTACT_EMAIL` (empty for now → "coming soon" on Apie, no contact line on Privatumas; set to labas@lagio.lt once the mailbox exists → mailto with the version as subject) and `HOSTING_NAME` (GitHub Pages; change when moving to lagio.lt). Privacy page date: `PRIVACY_UPDATED` in about.js — change it with the text. The privacy text names the rate source (`RATES_SOURCE` in rates.js), the website host, and map links opening only on tap |
| Automatic exchange rate | Switch in Nustatymai (setting `autoRates`, on by default). Off: `getRate` returns null without any request or saved rate; the expense form says the rate is off, foreign-currency booking prices are not counted ("…automatinis kursas išjungtas") |
| Export flow | Two taps: prepare the file, then Bendrinti (if the phone can share it; iPhone yes, Android Chrome no) or Atsisiųsti. The app version lives in `js/version.js`, written by `update-sw.mjs` |
| Import | File checked fully before saving: only `trip.json` and `files/<uuid>` entries; limits 400 MB per file, 100 MB per attached file, 10 MB for trip.json (read in pieces, so zip bombs stop early). Same trip on the phone: copy (new ids, links remapped, "(kopija)") or replace; otherwise saved with its ids. One transaction (`importBundle`) |
| Offline caches | `lagio-v<version>` for app files; `lagio-pdfjs-<PDF.js version>` for PDF.js and `lagio-zxing-<zxing version>` for the barcode reader, filled only with missing files and kept between releases |
| Backup reminder | Slim strip on the dashboard when the trip has bookings/documents and changed (any record updatedAt) since the last export and since ✕; before and during the trip, never after or when archived. Import counts as a backup |
| Packing list | One list per trip (`listName` "packing"), 6 fixed categories (keys), optional `quantity` ×2–99, `ownerId` null = shared. Steps: 5a list, 5b templates (built-in texts in lang files; own templates in settings), 5c travelers on the trip + per-person lists |
| Packing templates | Built-in: Būtiniausi (pre-ticked), Paplūdimys, Miestas, Žiema; item texts are lang keys, saved as text in the current language; `perDay` = trip days up to 7, ×1 means none. Own templates in setting `packingTemplates` keep the quantities they were saved with. Duplicate copies the list unticked |
| Travelers | Optional `travelers: [{ id, name }]` on the trip; packing items point to one with `ownerId` (null = Bendri). Removing a traveler moves their items to Bendri. Traveler ids only matter inside one trip, so copies keep them. Templates and "already on the list" work per person |
| Itinerary | Plan items store their own `date` (not a dayId), so they keep their real date when the trip's dates change; dates outside the trip show under "Kitos dienos". Day records only for day titles (6b). Bookings appear on the timeline automatically (start, and end for travel/stay/car); no `bookingId` on items. Types: activity, food, transport, note. Timed entries sorted by time; untimed get ↑↓ (6b). A plan item's end time earlier than its start means the next day: allowed, shown "23:00–00:30 (+1)" (`endsNextDay`) |
| Today | During the trip (stage active) the dashboard shows a "Šiandien" card under the stage card: today's timeline; a booking with 1 file gets **Bilietas** (opens the viewer directly, no delete there), with more files a link to the booking. `dayProgress` marks the first entry still to start as **Kitas** and dims ended ones (end time passed; without an end, once the next entry started; past-midnight items never end that day). The clock is re-read when the card opens and when the app returns to the front (visibilitychange, focus, pageshow) |
| Spending | Expenses store amount + currency + amountEur + rateUsed (+ rateSource, rateDate, paidBy); totals always EUR. Categories: transport, accommodation, food, activities, shopping, other. Booking prices count automatically; other currencies get `priceEur` (+ priceRate, priceRateDate) at the rate of the start day, cleared on every booking save so it is converted again. Budget: `trip.budget` { total, byCategory } in euro cents, total empty = categories added up; duplicates copy it. "Kas mokėjo" = expenses only. After the trip the stage card shows the summary |
| Exchange rates | `js/rates.js` is the only network call: `api.frankfurter.dev/v1/<date or latest>?from=XXX&to=EUR` (ECB; future days use latest). Every rate saved in setting `rates` for offline use; offline falls back to the newest saved rate of that currency ("Išsaugotas kursas"), else the user types the euro amount. Typing the euro amount makes it manual; clearing it brings the rate back. check.mjs allows the line marked "allowed network call" only in rates.js |
| Notes | `note { title, body }`, plain text; list sorted by last change. Saves by itself 600 ms after typing, on Baigti, on leaving the screen and when the app goes to the background; an empty note is never saved and an emptied one is deleted (Undo). Viewing: phone numbers (+… or 0/8…, 8+ digits), e-mails and web addresses are links (`linkParts`); Kopijuoti; Dideliu šriftu (full-screen). Pinning notes: later |
| Kas naujo | `#/news` lists versions from `NEWS` (newest first; older milestones grouped as 0.1–0.6), texts in lang files. Home shows a one-time strip after an update (setting `newsSeen` ≠ app version and the version has news); tapping it, opening the list or ✕ marks it seen. A fresh install with no trips is marked seen silently. Footer: "Lagio x.y.z · Kas naujo" |
| Share target | manifest `share_target` (POST multipart to `./share-target`; PDF and images as `files`, plus title/text/url). Android only (installed app); iPhone has no web share target. sw.js `receiveShare` keeps it in the `lagio-share` cache (meta + files under `share-inbox/`, one share at a time, never deleted on activate) and redirects 303 to `#/share`; `js/share.js` reads/clears it, drops it after 24 h. Screen `#/share`: trip (not archived; current/upcoming first) → PDF/image to Nauja rezervacija (files handed over in memory, attached when the booking is saved), Esama rezervacija or Kiti dokumentai; Google Maps place → plan (see Norimos vietos) or note; other text → note (shared title = note title, the rest in the body). Over 20 MB asks first. Home strip while a share waits. Next steps: C2 place files (KML/GPX/GeoJSON/Takeout), D OCR |
| Ticket reading | New booking form: **Pildyti iš bilieto** (PDF or image) and a shared file are read on the phone, never saved by themselves. `js/ticket-scan.js`: PDF.js text of the first 5 pages grouped into lines; barcodes on the first 2 pages (rendered 2000 px wide) or in an image: `BarcodeDetector` first (Android), else zxing-wasm 3.1.8 reader in `vendor/zxing/` (its CDN address replaced by a local path; check.mjs fails on any web address there). `js/modules/ticket-read.js` (pure): labels in LT/EN (Unicode-aware word edges, not `\b`), dates in many formats (year from the trip start when missing), brand list → type and provider, price from total labels, stays: name + address, Booking.com's printed table layout (`tableDates`: day/month/weekday/time columns, the weekday picks the year), booking code from the file name `Confirmation_<n>.pdf` when the text has none, price = largest total/price on its own line; `js/modules/bcbp.js`: IATA BCBP (barcode wins: route, PNR, airline + flight number, day of year, seat). Only empty, untouched fields are filled and highlighted (`is-filled`, removed on edit); seat → note; more flights in the barcode → a notice. Images: barcode only (text needs OCR, step D). Samples: `tools/make-samples.mjs` → git-ignored `samples/` (real tickets in `samples/real/`, never committed); `tools/test-tickets.mjs` checks the rules |
| Norimos vietos | Places = plan items with `date` '' (no DB change), shown in a card at the top of the plan (also when the trip has no dates); the item form's Diena is a select of trip days + "Dar nežinau". New optional item fields: `mapsUrl` (only real Google Maps https links, `safeMapsUrl`), `lat`/`lng` (dropped pins, long links), `source` ('', share, paste). `js/modules/maps-text.js` `parseMapsText` reads name/address/link/coordinates from the text only; the link is never opened by Lagio. Map pin: mapsUrl, else coordinates, else address search. Share screen: Maps place → Į kelionės planą (form opens filled in via an in-memory handoff, taken once; share cleared on save) or Kaip užrašą. iPhone: paste a copied place into Pavadinimas/Adresas. Moving to a day puts it last there |
| Booking types | flight, train, bus, ferry, car, stay, event, other; start/end labels follow the type. Address opens a Google Maps search link (tapped by the user, not fetched) |

## Build order (phase 1)
1. Foundation ✓ (0.1.0, phone-tested 16 Nov 2026)
2. Trips ✓ (0.2.1, phone-tested 16 Nov 2026)
3. Bookings and documents ✓ (0.3.3, phone-tested 16 Nov 2026)
4. Trip file export/import ✓ (0.4.2, phone-tested 16 Nov 2026)
5. Packing checklist ✓ (0.5.2, phone-tested 17 Nov 2026)
6. Itinerary ✓ (0.6.2, phone-tested 17 Nov 2026)
7. Spending ✓ (0.7.1, phone-tested 17 Nov 2026)
8. Password lock, notes, polish ✓ (0.8.3, phone-tested 17 Nov 2026)
9. Real test on the owner's own trip ✓ (trip in late Nov 2026; then moved to lagio.lt, 0.9.2)
10. Testers (people the owner knows first; feedback to the owner directly)  ← current

Update the "current" marker when a milestone is finished.
