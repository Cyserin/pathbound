# Pathbound

A 3D pet-collecting exploration game where real-life chores earn allowance, coins and loot.

**Play:** https://cyserin.github.io/pathbound/

## How it fits together
- `js/config.js` — Firebase cloud-save address and realm settings (the only file to edit by hand)
- `js/state.js` — accounts, cloud sync, profile login
- `js/hero.js` — animated characters (KayKit Adventurers, CC0)
- `js/creatures.js` — animated pet / wild / Guardian models, species recolors, menu portraits
- `js/battlestage.js` — the 3D face-off at the top of the battle window
- `js/creator.js` — character creator
- `js/onboarding.js` — Hatchling Meadow tutorial, egg hatching, Path choice
- `js/world3d.js` — 3D world, movement, roaming creatures, gathering
- `js/combat.js` — turn-based pet battles
- `js/loops.js` — XP, levels, loot, chore streaks, evolution
- `js/journey.js` — Journey quests (hub guides), Daily Bounties, Creature Journal
- `js/explore.js` — hidden places, campfire fast travel, shrines, fog-of-war map & exploration rewards
- `js/sidequests.js` — townsfolk side quests in each hub town, lost items, ❗/❓ quest marks, 🎯 guide arrow
- `js/tips.js` — first-battle coach (❓ Help in battle), glowing move hints, first-time tips
- `js/ui.js` — talents, pets, chores, shop, GM tools, 🧪 Playtest (play as a kid)

The game must be opened from a web address (GitHub Pages, or a local server),
not by double-clicking `index.html`, because browsers block loading 3D model files that way.

Character models: KayKit Character Pack: Adventurers by Kay Lousberg (CC0) — see `assets/characters/KayKit_LICENSE.txt`.
Creature models: Quaternius packs and a rabbit by Snabisch (all CC0) — see `assets/creatures/CREDITS.txt`.
