# Tests: getting ready for lagio.lt and testers

Backup of all trips (0.9.0): see [export-import.md](export-import.md).

## Apie Lagio, Privatumas, automatic exchange rate switch (version 0.9.1)

✔ = passed in headless Edge on 2026-11-30 (`node tools/browser.mjs`). "Phone" = to check on the owner's phone.

| # | Steps | Expected | Result |
| --- | --- | --- | --- |
| 1 | Home, bottom. | "Lagio 0.9.1 · Kas naujo · Apie Lagio". | ✔ |
| 2 | **Apie Lagio**. | What Lagio is; "Jūsų duomenys" (only on this phone, nothing sent); link Privatumas; "Atsarginė kopija" with a button to Nustatymai; "Atsiliepimai" with labas@lagio.lt (mailto, subject "Lagio 0.9.1"); version · Kas naujo. 360 px. | ✔ |
| 3 | **Privatumas**. | 6 points: no personal data / accounts / analytics / ads; stored only on the device; the only request = exchange rate from Frankfurter (api.frankfurter.dev, ECB data), only currency and date, can be turned off; the app comes from the website (GitHub Pages) which sees ordinary technical data; map links only when tapped; exported files made and shared only by the user, password never stored. "Atnaujinta 2026 m. lapkričio 30 d." Back → Apie Lagio. | ✔ |
| 4 | ⚙ → Valiutos kursas: switch off; reload. | On by default; off text "Išjungta: Lagio nesiunčia jokių užklausų…"; stays off after reload. Links Apie Lagio, Privatumas, Kas naujo. | ✔ |
| 5 | Switch off: a trip in GBP with a GBP hotel → Išlaidos → new expense 20 GBP. | Hotel: "Kita valiuta: neįskaičiuota, nes automatinis kursas išjungtas"; euro field empty with "Automatinis kursas išjungtas (Nustatymai)…"; **0 requests** to the exchange-rate service. | ✔ |
| 6 | Switch on again. | The hotel counts (≈ 359,25 €), the expense fills in (23,95 €); 1 request. | ✔ |
| 7 | Network off: open Privatumas; EN. | Works offline; "About Lagio", "Privacy", "Automatic exchange rate". | ✔ |
| 8 | Phone: tap the e-mail address. | The mail app opens with labas@lagio.lt and the version in the subject. | Phone |
