# Stick Duel: Rock Paper Scissors

A complete, YouTube Playables–ready HTML5 game built with **zero dependencies** —
pure HTML, CSS and Canvas. No build tools, no frameworks, no backend, no assets
to download. Just open `index.html`.

## Play

Open `index.html` in any modern browser (Chrome, Safari, Edge, Firefox).
Works on desktop (keyboard: `1`/`2`/`3` or `R`/`P`/`S`) and is fully
touch-optimized for mobile portrait.

## Features

- 3-2-1-GO countdown; **hand-gesture signs roll above each fighter's head**
  until you lock a pick, then tap ✊ Rock / ✋ Paper / ✌️ Scissors
- Animated duel: anticipation → energy blast → impact → knockback
- **Life-steal combat**: win a round to regain a heart (+♥), lose one to drop
  one (💔); after 24 rounds it's ☠ SUDDEN DEATH (no more healing)
- **Retention systems**: 3-win POWER MODE (golden aura, super blast),
  PERFECT VICTORY (confetti), cosmetic 10% CRITICAL HIT, combo text,
  quick rematch
- **Loss gets a quick ↻ REPLAY** (appears fast so you jump right back in),
  wins keep the longer ▶ PLAY AGAIN pause
- **Progression (100% offline, localStorage):**
  - 🏆 Achievements with unlock toasts (First Victory, 10/50 wins, Perfect,
    3-streak)
  - 👤 local profile (games, win rate, best streak, perfect wins)
  - ⚙️ Settings: music / SFX / vibration toggles + reset progress
- Juicy feel: hit-stop, camera shake, screen flash, squash & stretch,
  shockwaves, pooled particles, floating damage, vibration
- Synthesized audio (WebAudio, ambient music loop) + mute button
- Hidden debug mode: press `D` (FPS, memory, state, HP, streak)
- Adaptive quality keeps a stable 60 FPS

## Structure

```
index.html   — page, HUD, buttons, overlays
style.css    — all UI styling
game.js      — modular game (state · UI · animation · combat · RPS · audio · effects)
assets/      — intentionally empty: all assets are procedural
```

## Submitting to YouTube Playables

1. Zip `index.html`, `style.css`, `game.js` and the `assets/` folder.
   `index.html` must be at the zip root.
2. Upload the zip in YouTube Studio → Create → Playables.
3. Optional: set the preview mode to **Portrait** and test on mobile.

The game follows Playables best practices: instant gameplay, no login, no ads,
no analytics, no permissions, no age gate, no network calls, no tracking, and
a total size well under the 10 MB limit.
