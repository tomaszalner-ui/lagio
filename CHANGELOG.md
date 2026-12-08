# Changelog

One line per version: date, version, what changed in plain words.

- 2026-12-08 · 0.12.1 · Printed Booking.com confirmations (dates in a table, no year, booking number only in the file name) now fill in correctly: name, address, check-in/out with times, total price, booking number.
- 2026-12-08 · 0.12.0 · New bookings fill themselves in from a ticket: "Pildyti iš bilieto" (or a ticket shared to Lagio) reads a PDF ticket, hotel confirmation or boarding pass screenshot on the phone, including the boarding pass barcode, and highlights what it filled in. Nothing is saved until you tap Sukurti.
- 2026-12-08 · 0.11.0 · "Norimos vietos" in the trip plan: places without a day yet. A Google Maps place shared to Lagio (or pasted on iPhone) fills in name, address and the exact map link; pick a day now or later.
- 2026-12-08 · 0.10.0 · On Android, Lagio is in the Share menu: a PDF or photo goes to a new booking, an existing booking or the trip's other documents; shared text (a Google Maps place too) becomes a note.
- 2026-11-30 · 0.9.2 · Lagio now lives at lagio.lt. No feedback address yet: Apie Lagio says it is coming soon.
- 2026-11-30 · 0.9.1 · "Apie Lagio" (linked under the trip list) and "Privatumas" pages; the automatic exchange rate can be switched off in Settings, then Lagio makes no requests at all.
- 2026-11-30 · 0.9.0 · Settings (⚙ at the top): export all trips (archived too) and your own packing templates into one backup file, optionally locked with a password; importing it lets you choose per trip (import, skip, replace, add as a copy) and saves all or nothing. Language can also be changed there.
- 2026-11-17 · 0.8.3 · Fix: the "Lagio atnaujinta" strip on Home disappears as soon as it is tapped or "Kas naujo" is opened (it is remembered at once, not only after saving).
- 2026-11-17 · 0.8.2 · "Kas naujo" in the app (link under the trip list, and a one-time strip after an update); tiles show the number of bookings and plan items; "Šiandien" shows end times and (+1); long trip names stay on one line at the top; the trip currency hint now says what it is for.
- 2026-11-17 · 0.8.1 · Password lock: an exported trip file can be locked with a password (typed twice, at least 8 characters); the file name ends "-uzrakinta"; Lagio asks for the password when importing it. Unlocked export works as before.
- 2026-11-17 · 0.8.0 · Notes: keep addresses, phrases, contacts and codes per trip; they save by themselves while you type; phone numbers, e-mails and web addresses can be tapped; copy a note or show it in big letters. Duplicating a trip copies its notes.
- 2026-11-17 · 0.7.1 · Spending: euro amounts fill in from the day's exchange rate (ECB, kept for offline use; you can type your bank's amount instead); booking prices in other currencies now count; trip budget with optional amounts per category; who paid how much; a spending summary on the trip screen after the trip. "Šiandien" marks the next entry (Kitas) and dims what is over; plan items can end after midnight (23:00–00:30 (+1)).
- 2026-11-17 · 0.7.0 · Spending: add expenses in any currency (euro amount typed for now), by category and day, with who paid; booking prices count automatically; totals in EUR, also on the trip screen.
- 2026-11-17 · 0.6.2 · During the trip, the trip screen shows "Šiandien": today's plan with one-tap ticket buttons. Days can have a title (e.g. Florencija); items without a time can be moved up and down.
- 2026-11-17 · 0.6.1 · The app version is shown in small grey text at the bottom of Home.
- 2026-11-17 · 0.6.0 · Itinerary: a card per trip day with your bookings placed automatically (departure, check-in, check-out) and your own plan items (activity, food, transport, note) with time, address with a map pin, and note.
- 2026-11-16 · 0.5.2 · Travelers: add names to a trip; the packing list then has tabs Visi · Bendri · each person, with their own items, templates and progress. Removing a traveler moves their items to Bendri.
- 2026-11-16 · 0.5.1 · Packing templates: Būtiniausi, Paplūdimys, Miestas, Žiema (socks and underwear per trip day, up to ×7), your own templates (save, rename, delete), no duplicates, Undo. Duplicating a trip copies its packing list unticked.
- 2026-11-16 · 0.5.0 · Packing list: add items by category, tick them off, quantity ×N, hide packed, start over (with Undo); progress on the trip screen. Travels in the trip file.
- 2026-11-16 · 0.4.2 · Backup reminder: a slim strip on the trip screen when bookings or tickets changed since the last export; Eksportuoti or ✕ (hidden until the next change). Not shown for finished or archived trips.
- 2026-11-16 · 0.4.1 · Import a trip file: Importuoti kelionę on Home checks the file, shows a summary and adds the trip (or a copy, or replaces the one on the phone); all or nothing. App updates no longer download PDF.js again.
- 2026-11-16 · 0.4.0 · Export a trip: ⋯ → Eksportuoti kelionę makes one .lagio file with the trip, its bookings and all tickets, to share or keep as a backup. Works offline.
- 2026-11-16 · 0.3.3 · Tickets on bookings: attach PDFs and photos to a booking, see 📎 counts in the list, move a document between bookings and "Kiti dokumentai" (with Undo).
- 2026-11-16 · 0.3.2 · PDFs now show every page inside the app with pinch and +/− zoom (PDF.js, works offline). Flights, trains, buses and ferries may arrive "before" they leave when crossing time zones (a note instead of an error); date errors use the field names. Space of deleted files is freed after 7 days.
- 2026-11-16 · 0.3.1 · Bookings: add flights, trains, stays and more with times, code, address, price and note; list grouped by day; copy the code, open the address in maps, edit and delete (with Undo).
- 2026-11-16 · 0.3.0 · Documents: add PDFs and photos to a trip, view them full screen, share, download or delete them (with Undo). Everything opens offline.
- 2026-11-16 · 0.2.1 · Trip form: start and end date stay level when an error shows. Duplicating a trip leaves the copy without dates.
- 2026-11-16 · 0.2.0 · Trips: create, edit, duplicate, archive and delete trips (with Undo); trip list grouped by now / no dates / past; each trip has a dashboard with a countdown or "day 3 of 7".
- 2026-11-16 · 0.1.0 · First version: app shell in Lithuanian and English, empty trip list, works offline and can be installed.
