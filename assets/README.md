# Assets

This folder intentionally contains **no binary asset files**.

Everything the game needs is generated procedurally at runtime:

| Asset type          | Source                                                            |
| ------------------- | ----------------------------------------------------------------- |
| Visuals             | Canvas vector drawing (stick figures, arena, projectiles)         |
| Choice icons        | Unicode emoji (`🪨 📄 ✂️`) — no images required                    |
| Sound effects       | WebAudio synthesis in `game.js` (oscillators + filtered noise)    |
| Fonts               | System font stack (no external webfonts, no network requests)     |

Keeping assets procedural means:
- Zero network dependency after initial load (offline capable)
- Tiny total size (~60 KB, far under the 10 MB Playables limit)
- No copyrighted material
- No loading screen — the game is playable instantly
