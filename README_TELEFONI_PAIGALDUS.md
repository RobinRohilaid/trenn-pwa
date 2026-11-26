# Trenn & Reaalaja Agent — Telefoni Paigaldamise Juhend

## Variant A: Päris mobiiliäpina paigaldamine (GitHub Pages + Antigravity) — SOOVITATUD
See viis annab sulle telefonis koduekraani ikooni, täisekraani vaate ja automaatsed uuendused iga kord, kui teed arvutis `git push`. Andmed püsivad privaatselt ainult sinu telefoni mälus (`IndexedDB`).

1. Paki `Trenn_Agent_PWA_Antigravity.zip` arvutis lahti (nt `C:\Users\rohil\Desktop\TrennPWA`).
2. Loo GitHubis uus repositoorium (nt `trenn-pwa`) ja käivita kaustas PowerShellis:
   ```powershell
   git init
   git add .
   git commit -m "Initial Trenn Agent PWA with W1-W5 data"
   git branch -M main
   git remote add origin https://github.com/<SINU_KASUTAJA>/trenn-pwa.git
   git push -u origin main
   ```
3. Ava GitHubis repositooriumi **Settings -> Pages -> Source: Deploy from a branch (`main` / `root`) -> Save**.
4. Ava ~1 minuti pärast tekkinud `https://<SINU_KASUTAJA>.github.io/trenn-pwa/` link oma telefonis:
   - **iPhone (Safari):** vajuta all **Share (Jaga)** nuppu -> **Add to Home Screen (Lisa avakuvale)**.
   - **Android (Chrome):** vajuta rakenduse sees nuppu **Paigalda** või brauseri menüüst **Add to Home screen / Install app**.

## Variant B: Kohene kasutamine ühe failina (`TRENN_agent_v6.html`)
Kui soovid rakendust kohe ilma GitHubita kasutada, saada `TRENN_agent_v6.html` telefoni ja ava brauseris — kogu sinu N1–N5 ajalugu ja reaalaja agent on faili sisse ehitatud.
