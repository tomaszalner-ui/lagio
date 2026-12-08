# Tests: Pildyti iš bilieto (version 0.12.0, 0.12.1)

✔ = passed in headless Edge on 2026-12-08 (`node tools/browser.mjs`, with the made-up tickets from `node tools/make-samples.mjs`; in both `localhost` and `[::1]` production mode). The reading rules alone: `node tools/test-tickets.mjs` (125 checks). "Phone" = to check on a phone with real tickets.

| # | Steps | Expected | Result |
| --- | --- | --- | --- |
| 1 | Nauja rezervacija → Pildyti iš bilieto → Ryanair boarding pass PDF (PDF417 barcode). | "Skaitomas bilietas…", then Skrydis, VNO → STN, 2026-12-20 06:25 → 07:40, Ryanair FR 2861, K7QW2P, note "Vieta 17C"; filled fields highlighted; "Užpildyta iš bilieto…". The file is listed under "Bus pridėta". | ✔ |
| 2 | airBaltic boarding pass (Aztec barcode, date 22DEC26). | RIX → VNO, 22 Dec 14:10 → 15:05, airBaltic BT 341, 5XQ9TR, Vieta 3A. | ✔ |
| 3 | Wizz Air boarding pass with a return flight in the barcode (QR). | First flight filled; notice "Bilietas turi ir kitą skrydį (LTN → VNO, gruodžio 28 d.) – jį pridėkite kaip atskirą rezervaciją." | ✔ |
| 4 | Booking.com confirmation in Lithuanian, and one in English. | Nakvynė, hotel name, address, check-in/out dates and times (check-out "iki 11:00"), booking number, total price € (not the per-night price), Booking.com; the order date is not taken as the stay date. | ✔ |
| 4b | Booking.com's printed confirmation (0.12.1): dates in a table (day / month / weekday / times, no year), "PRICE" heading, booking number only in the file name `Confirmation_<number>.pdf`. Made-up copy + the owner's real one (local only). | Name without the table headings, address without "19 27 1 / 8", check-in 15:00 / check-out 10:00 on the right days (the weekday confirms the year), total "Price € 471.04" (not the apartment line), booking number from the file name. | ✔ |
| 5 | LTG Link and Trenitalia train tickets. | Traukinys, "Vilnius → Kaunas" / "Roma Termini → Firenze S.M.N.", times, "LTG Link 704" / "Trenitalia 9531", code, price, note "Vagonas 3, vieta 42". | ✔ |
| 6 | A PDF with no booking in it. | "Šiame faile rezervacijos duomenų rasti nepavyko. Užpildykite ranka – failas vis tiek bus pridėtas." Nothing highlighted. | ✔ |
| 7 | A boarding pass screenshot (PNG, QR). | Filled from the barcode: STN → VNO, 28 Dec, Ryanair FR 2862, Z9PL4M, Vieta 21A. | ✔ |
| 8 | Type a title first, then read a ticket; then edit a filled field; Sukurti. | The typed title stays; the edited field loses its highlight; the booking is saved with the PDF attached. Nothing is saved before Sukurti. | ✔ |
| 9 | Share a PDF to Lagio → Nauja rezervacija → Tęsti. | The form reads it by itself; after Sukurti the file is attached and nothing is waiting. | ✔ |
| 10 | The phone has BarcodeDetector (Android, simulated). | It is used first; zxing only if it finds nothing. | ✔ |
| 11 | A file over 20 MB. | "Didelis failas…" asked before reading or attaching; Atšaukti does neither. | ✔ |
| 12 | Read a second ticket into an already filled form. | "Bilieto duomenys rasti, bet tie laukai jau užpildyti – Lagio jų nekeitė." | ✔ |
| 13 | Editing an existing booking. | No "Pildyti iš bilieto" box (new bookings only for now). | ✔ |
| 14 | Network off, English, a fresh page. | The barcode reader loads from its own cache (`lagio-zxing-3.1.8`); everything works; no request outside the app. | ✔ |
| 15 | The PDF viewer (PDF.js loading moved to js/pdfjs.js). | Opens and draws pages as before. | ✔ |
| 16 | Phone (Android): share a real boarding pass PDF / e-mail attachment to Lagio. | Filled correctly; the phone's own barcode reader finds the barcode. | Phone |
| 17 | Phone (iPhone): Pildyti iš bilieto with a real PDF and a boarding pass screenshot from the airline app. | Filled correctly (zxing reader). | Phone |
| 18 | Phone: a real Booking.com confirmation PDF and a train ticket. | Dates, name, address, price right; anything missed can be typed. | Phone |
