# Dragon Sneak

*Sneak, hatch, and save all five dragon lands!*

A cozy, kid-friendly (ages 5–8) dragon egg-sneaking adventure built for [Pocket Giggles](https://pocketgiggles.com).

## Features
- **5 Playable Dragons:** Pebble (Earth), Splash (Water), Ember (Fire), Gust (Wind), and Twinkle (Star/Cloak)
- **5 Whimsical Biomes & 25 Quests:** Pebble Canyon, Splashy Lagoon, Ember Hollow, Breezy Peaks, and Starlight Sky-Isles — Biomes 1–4 open from minute 1 with zero soft-locks
- **Goofy Stealth & Adaptive Mercy:** 3-state Momma Dragons (`ZZZ` / `?` / `!`), leaf-bush disguise, silly boop-sneeze resets, and 3-tap egg hatching
- **Secret Lair Finale:** 3 bite-sized heist rooms against Baron Nabbers ending in a 5-Dragon Team High-Five and the wearable Master Dragon Rescuer Crown
- **5-Minute Daily Timer & Grown-Ups Gate:** 4:00 AM local reset, 20s egg-finish grace window, multi-tab sync, 2s hold-gear + times-table gate
- **Solo + Optional 2-Player Online Co-op:** 4-digit room codes relayed via a zero-storage Cloudflare Durable Object (`DragonRoom`)
- **Zero-Build Stack:** Plain HTML + CSS + vanilla JS, 100% Web Audio synthesized SFX, PWA-ready

## Architecture
- Static assets served directly from the repo root via Cloudflare Workers Static Assets (`wrangler.jsonc`).
- Only `/room/<code>` runs `worker.js` (`DragonRoom` Durable Object WebSocket relay; nothing is stored).
- All progress saves locally in `localStorage` under `ds:save`.

## Local Preview
Serve the repo root with any static HTTP server for Solo play, or run `npx wrangler dev` to test the `/room/*` co-op WebSocket relay locally.
