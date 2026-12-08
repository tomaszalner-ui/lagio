# Tests: Lagio in Android's Share menu (version 0.10.0)

✔ = passed in headless Edge on 2026-12-08 (`node tools/browser.mjs`, the share simulated by posting a form to `./share-target` like the phone does; in both `localhost` and `[::1]` production mode). "Phone" = to check on an Android phone with Lagio installed.

| # | Steps | Expected | Result |
| --- | --- | --- | --- |
| 1 | No trips yet: share a PDF to Lagio. | "Gauta į Lagio" with the file name and size; "Pirmiausia sukurkite kelionę" + Sukurti kelionę. Home shows the strip "Gauta į Lagio – pasirinkite, kur išsaugoti". | ✔ |
| 2 | Create a trip, tap the strip. | The share screen; trips listed current/upcoming first, then past; archived trips not offered. 360 px. | ✔ |
| 3 | Nauja rezervacija → Tęsti, fill in the title, Sukurti. | The form shows "Bus pridėta: <file>"; after saving, the booking page lists the file; nothing is waiting any more. | ✔ |
| 4 | Share an image → Esama rezervacija → choose the booking → Pridėti. | Opens that booking with the image; toast "Pridėtas 1 dokumentas". "Esama rezervacija" is greyed out when the trip has no bookings. | ✔ |
| 5 | Share a PDF and a .txt together → Kiti dokumentai → Pridėti. | The .txt is listed as "Šio tipo failo Lagio pridėti negali"; the PDF goes to the trip's other documents. | ✔ |
| 6 | Share a Google Maps place (name, address, maps.app.goo.gl link). | Text shown; hint "Tai „Google Maps“ vieta…"; Išsaugoti užrašą → a note titled with the place name, address and link in the body; the link is never opened by the app. | ✔ |
| 7 | Share plain text without a title; share a link only. | Saved as notes with everything in the body (phone numbers stay tappable); line breaks kept. | ✔ |
| 8 | Share a file over 20 MB. | "Didelis failas… Vis tiek pridėti?" before anything is added; Atšaukti keeps the screen. | ✔ |
| 9 | Atmesti. | Home; nothing waiting. | ✔ |
| 10 | A share left for over a day; open #/share. | "Nieko negauta" with how to share; the old share is gone. | ✔ |
| 11 | Network off, English. | Works; "Received in Lagio", "Add it to", "Discard", "Continue". | ✔ |
| 12 | Export the trip, delete it, import the file. | Shared documents (still linked to their booking) and notes come back. | ✔ |
| 13 | Phone: Lagio installed from lagio.lt; Files / Gmail → a PDF → Share. | Lagio is in the Share menu (may take a few days after the update, or appears at once after a fresh install); the PDF reaches "Gauta į Lagio". | Phone |
| 14 | Phone: Google Maps → a place → Share → Lagio. | The place text arrives; saved as a note. | Phone |
| 15 | Phone: Gallery → a photo → Share → Lagio. | The photo arrives as an image. | Phone |
