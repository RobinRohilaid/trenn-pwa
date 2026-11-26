# AGENTS.md — Trenn & Reaalaja Agent (PWA)

## Projekti arhitektuur
- **Tüüp:** 100% võrguvaba (Offline-first) Progressive Web App (PWA), puhta HTML/CSS/JS moodularhitektuuriga, null välist CDN-sõltuvust.
- **Andmehoidla:** `db.js` kasutab `IndexedDB` andmebaasi (`trenn_agent_pwa_db`) koos sünkroonse `localStorage` peegeldusega (`est_8week_gym_tracker_v1`).
- **Moodulid:**
  - `program.js` — treeningkava struktuur, variandid, lihasgruppide kaalud ja kordusvahemikud.
  - `seed_data.js` — eellaetud varukoopia (N1–N5 reaalne ajalugu).
  - `analyzer.js` — deterministlik reaalaja treeninguagent (e1RM, topeltprogressiooni sihtraskused, seeriasisese väsimuse kontroll, valmisolekuindeks, nädalamahu audit).
  - `app.js` — kasutajaliides, taimerid, vaba vormi logija, Gemini API integratsioon ja JSON eksport/import.
  - `sw.js` & `manifest.json` — Service Worker ja PWA paigalduskonfiguratsioon.

## Reeglid muudatusteks Antigravity (`agy`) agendile
1. Ära lisa väliseid CDN-linke (Tailwind CDN, Google Fonts vms) — kogu kujundus asub failis `styles.css`, et rakendus töötaks tõrgeteta ka levita jõusaalis.
2. Andmeskeemi muutmisel säilita tagasiühilduvus funktsioonis `TrennDB.mergeStates()`, et olemasolevad `workouts` ja `diary` kirjed ei läheks kaduma.
3. Kui uuendad faile, suurenda `sw.js` sees `CACHE_NAME` versiooninumbrit, et telefoni koduekraani PWA laeks uue versiooni automaatselt alla.
