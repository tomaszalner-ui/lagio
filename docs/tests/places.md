# Tests: Norimos vietos and Google Maps places (version 0.11.0)

✔ = passed in headless Edge on 2026-12-08 (`node tools/browser.mjs`, the share simulated by posting a form to `./share-target` like the phone does; in both `localhost` and `[::1]` production mode). "Phone" = to check on a phone.

| # | Steps | Expected | Result |
| --- | --- | --- | --- |
| 1 | Share a Google Maps place (name, address, maps.app.goo.gl link) to Lagio. | "Gauta į Lagio" shows the place as name + address; trip choice; "Kur pridėti?": Į kelionės planą (chosen) / Kaip užrašą; Tęsti. 360 px. | ✔ |
| 2 | Tęsti. | The trip's plan opens with "Nauja vieta" filled in: name, address, Diena "Dar nežinau (Norimos vietos)", the line "Žemėlapyje atsidarys tiksli „Google Maps“ vieta". Išsaugoti → toast "Vieta pridėta į Norimas vietas"; the place is in "Norimos vietos" at the top; its pin opens the shared link; nothing is waiting any more. | ✔ |
| 3 | Share another place → Tęsti → Diena 2, 10:00 → Išsaugoti. | Time fields appear once a day is chosen; the place is on day 2 at 10:00; toast "Vieta pridėta į planą". | ✔ |
| 4 | Tap a place in Norimos vietos → choose a day → Išsaugoti. | It moves to that day (last among untimed items) and keeps its link; Norimos vietos shows how to add places when empty. | ✔ |
| 5 | Pridėti vietą → paste a copied Maps place (name, address, link) into Pavadinimas. | Name, address and link fill in; ordinary text pastes as usual; "Pašalinti nuorodą" removes the link. | ✔ |
| 6 | Share a dropped pin (coordinates + link) → Kaip užrašą. | Saved as a note. A look-alike link (google.com.evil.net/maps) is treated as plain text. | ✔ |
| 7 | Tęsti, then Atšaukti in the form; open the plan again. | The form does not open again; the share is still waiting (Home strip). | ✔ |
| 8 | Share a place into a trip without dates. | Only "Dar nežinau" offered; the place shows under "Nurodykite kelionės datas". | ✔ |
| 9 | A plan item saved by 0.10 (no link fields). | Shows, its pin searches the address, it edits and saves. | ✔ |
| 10 | Export the trip, delete it, import the file. | Places (no day), days, links and sources come back unchanged. | ✔ |
| 11 | Network off, English. | Works: "To the trip plan", "Places to visit", "Day 1 · 20 December". | ✔ |
| 12 | Phone (Android): Google Maps → a place → Share → Lagio → Tęsti. | Name and address filled in correctly from what Maps really sends; the pin opens the place in Maps. | Phone |
| 13 | Phone (iPhone): Google Maps → a place → Share → Copy; in Lagio, Pridėti vietą → paste into Pavadinimas. | Same fields fill in. | Phone |
