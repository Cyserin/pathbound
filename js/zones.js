// Pathbound Zones — each Path is a chain of 4 zones (a hub town + 3 wild biomes).
// Zones have level ranges, a Guardian boss (beat it to open the next zone early),
// daily treasure chests, a Waystone for fast travel, and portals to their neighbors.
//
// Save data lives on the character: char.zones = {
//   current: "fw_hollow", discovered: [zoneIds], guardians: { zoneId: firstWinDay },
//   guardianToday: { zoneId: dayKey }, chests: { chestId: dayKey } }

(function () {
  // deg: portal direction from the zone center (0 = north / far side, 180 = south / near side).
  const ZONES = {
    // ================= FABLEWOOD =================
    fw_glade: {
      path: "fablewood", tier: 1, hub: true, name: "Fablewood Glade", icon: "🌳", levels: [1, 4], radius: 34,
      sky: 0x87ceeb, fog: 0.012, ground: { style: "grass", base: "#3b7a3e", a: "rgba(134,239,172,0.22)", b: "rgba(20,83,45,0.25)" },
      hill: 0x2d5a2a, light: { hemi: 0xffffff, hemiI: 0.88, sun: 0xfffbeb, sunI: 1.08 }, particles: { mode: "float", color: 0xfef08a },
      scatter: [["tree", 18], ["bush", 8], ["flower", 6], ["rock", 4], ["mushroom", 3]],
      links: [{ to: "fw_hollow", deg: 0 }],
      chests: [{ id: "fw_glade_c1", label: "Picnic Basket" }, { id: "fw_glade_c2", label: "Hollow Log Stash", hidden: true }],
      pool: [
        { species: "Ember Fox", role: "Melee", art: "🦊" }, { species: "Acorn Dragon", role: "Ranged", art: "🐉" },
        { species: "Moss Axolotl", role: "Healer", art: "🦎" }, { species: "Bramble Sprite", role: "Ranged", art: "🧚" },
        { species: "Grove Badger", role: "Tank", art: "🦡" }, { species: "Dewdrop Toad", role: "Healer", art: "🐸" }
      ]
    },
    fw_hollow: {
      path: "fablewood", tier: 2, name: "Glowcap Hollow", icon: "🍄", levels: [4, 8], radius: 40, unlock: { level: 3 },
      sky: 0x2e2350, fog: 0.022, ground: { style: "grass", base: "#2f4a3a", a: "rgba(167,139,250,0.2)", b: "rgba(10,30,20,0.3)" },
      hill: 0x1f2f2a, light: { hemi: 0xc4b5fd, hemiI: 0.75, sun: 0xe9d5ff, sunI: 0.65 }, particles: { mode: "rise", color: 0xc4b5fd },
      scatter: [["giantMushroom", 14], ["mushroom", 14], ["tree", 8], ["bush", 6], ["rock", 4], ["flower", 5]],
      landmarks: [{ type: "pond", color: 0x38bdf8, glow: true }],
      crystal: [0xa78bfa, 0x38bdf8],
      links: [{ to: "fw_glade", deg: 180 }, { to: "fw_pines", deg: 0 }],
      nodes: [["gold", "Moonpetal Cluster"], ["orb", "Fairy Ring Shrine"], ["gold", "Glimmering Stump"]],
      chests: [{ id: "fw_hollow_c1", label: "Mushroom Hut Chest" }, { id: "fw_hollow_c2", label: "Pixie Hoard", hidden: true }],
      guardian: { species: "Queen Glowcap", role: "Healer", art: "🍄", level: 9 },
      pool: [
        { species: "Glowcap Snail", role: "Tank", art: "🐌" }, { species: "Spore Moth", role: "Ranged", art: "🦋" },
        { species: "Moss Axolotl", role: "Healer", art: "🦎" }, { species: "Lantern Owl", role: "Ranged", art: "🦉" },
        { species: "Dewdrop Toad", role: "Healer", art: "🐸" }, { species: "Bramble Sprite", role: "Ranged", art: "🧚" }
      ]
    },
    fw_pines: {
      path: "fablewood", tier: 3, name: "Whispering Pines", icon: "🌲", levels: [8, 12], radius: 42, unlock: { guardian: "fw_hollow", level: 10 },
      sky: 0xb8c9d6, fog: 0.026, ground: { style: "grass", base: "#3d5c45", a: "rgba(220,230,240,0.14)", b: "rgba(20,40,30,0.3)" },
      hill: 0x4a5d52, light: { hemi: 0xdbeafe, hemiI: 0.85, sun: 0xfff7ed, sunI: 0.9 }, particles: { mode: "float", color: 0xffffff },
      scatter: [["pine", 34], ["rock", 10], ["bush", 6], ["log", 6]],
      landmarks: [{ type: "pond", color: 0x60a5fa }],
      links: [{ to: "fw_hollow", deg: 180 }, { to: "fw_ridge", deg: 0 }],
      nodes: [["gold", "Amber Sap Vein"], ["orb", "Owl Totem Shrine"], ["gold", "Pinecone Cache"], ["gold", "Silver Brook Stones"]],
      chests: [{ id: "fw_pines_c1", label: "Ranger's Footlocker" }, { id: "fw_pines_c2", label: "Squirrel's Secret Stash", hidden: true }],
      guardian: { species: "Old Mossback", role: "Tank", art: "🐻", level: 13 },
      pool: [
        { species: "Pine Marten", role: "Melee", art: "🦦" }, { species: "Frost Hare", role: "Healer", art: "🐇" },
        { species: "Honeycomb Bear", role: "Tank", art: "🐻" }, { species: "Grove Badger", role: "Tank", art: "🦡" },
        { species: "Howl Wolf", role: "Melee", art: "🐺" }, { species: "Lantern Owl", role: "Ranged", art: "🦉" }
      ]
    },
    fw_ridge: {
      path: "fablewood", tier: 4, name: "Emberfall Ridge", icon: "🌋", levels: [12, 16], radius: 42, unlock: { guardian: "fw_pines", level: 14 },
      sky: 0x6b2a1a, fog: 0.02, ground: { style: "ash", base: "#3a2a24", a: "rgba(251,146,60,0.2)", b: "rgba(0,0,0,0.3)" },
      hill: 0x2a1c18, light: { hemi: 0xfed7aa, hemiI: 0.7, sun: 0xffb070, sunI: 1.0 }, particles: { mode: "ember", color: 0xfb923c },
      scatter: [["lavaRock", 16], ["rock", 14], ["deadTree", 10], ["crystal", 4]],
      landmarks: [{ type: "lava" }, { type: "lava" }],
      crystal: [0xfb923c, 0xfacc15],
      links: [{ to: "fw_pines", deg: 180 }, { to: "fw_crown", deg: 0 }],
      nodes: [["gold", "Fire Opal Seam"], ["orb", "Phoenix Feather Shrine"], ["gold", "Obsidian Shards"], ["orb", "Ember Altar"]],
      chests: [{ id: "fw_ridge_c1", label: "Dragon's Tribute" }, { id: "fw_ridge_c2", label: "Forgotten Forge Chest", hidden: true }],
      guardian: { species: "Emberwing Drake", role: "Ranged", art: "🐉", level: 17 },
      pool: [
        { species: "Ember Fox", role: "Melee", art: "🦊" }, { species: "Acorn Dragon", role: "Ranged", art: "🐉" },
        { species: "Cinder Newt", role: "Ranged", art: "🦎" }, { species: "Magma Tortoise", role: "Tank", art: "🐢" },
        { species: "Ash Hawk", role: "Ranged", art: "🦅" }
      ]
    },

    // Phase 7: Mythic zone — no level ceiling (wilds + Guardian grow with your pet) and home of the Mythic Spire.
    fw_crown: {
      path: "fablewood", tier: 5, mythic: true, endless: true, spire: true, name: "Eldertree Crown", icon: "🌟", levels: [16, 20], radius: 44,
      unlock: { guardian: "fw_ridge", level: 18 },
      sky: 0xffcf8a, fog: 0.016, ground: { style: "grass", base: "#4d7a3a", a: "rgba(250,204,21,0.22)", b: "rgba(20,60,20,0.22)" },
      hill: 0x3f6a33, light: { hemi: 0xfff1c1, hemiI: 0.95, sun: 0xffd27a, sunI: 1.15 }, particles: { mode: "float", color: 0xfde047 },
      scatter: [["tree", 22], ["flower", 12], ["bush", 8], ["giantMushroom", 6], ["crystal", 6], ["log", 3]],
      landmarks: [{ type: "pond", color: 0x5eead4, glow: true }],
      crystal: [0xfacc15, 0xfde68a],
      links: [{ to: "fw_ridge", deg: 180 }],
      nodes: [["gold", "Golden Sap Bloom"], ["orb", "Elder Spirit Shrine"], ["gold", "Sunlit Acorn Hoard"], ["orb", "Starfall Blossom"]],
      chests: [{ id: "fw_crown_c1", label: "Elder's Offering" }, { id: "fw_crown_c2", label: "Canopy Nest Hoard", hidden: true }],
      guardian: { species: "Eldertree Ancient", role: "Healer", art: "🌳", level: 21, endless: true },
      pool: [
        { species: "Sunpetal Fox", role: "Melee", art: "🦊" }, { species: "Gilded Owl", role: "Ranged", art: "🦉" },
        { species: "Bloomheart Bear", role: "Tank", art: "🐻" }, { species: "Dawnwing Moth", role: "Healer", art: "🦋" },
        { species: "Howl Wolf", role: "Melee", art: "🐺" }, { species: "Emberwing Drake", role: "Ranged", art: "🐉" }
      ]
    },

    // ================= STARLIGHT =================
    sl_plaza: {
      path: "starlight", tier: 1, hub: true, name: "Starport Plaza", icon: "🚀", levels: [1, 4], radius: 34,
      sky: 0x090d16, fog: 0.012, ground: { style: "grid", base: "#162038", a: "rgba(56,189,248,0.24)", b: "rgba(168,85,247,0.14)" },
      hill: 0x111827, light: { hemi: 0xffffff, hemiI: 0.88, sun: 0xfffbeb, sunI: 1.08 }, particles: { mode: "float", color: 0x38bdf8 },
      scatter: [["pylon", 8], ["console", 4], ["rock", 6], ["crystal", 4]],
      crystal: [0x38bdf8, 0xa855f7],
      links: [{ to: "sl_moon", deg: 0 }],
      chests: [{ id: "sl_plaza_c1", label: "Supply Crate" }, { id: "sl_plaza_c2", label: "Smuggler's Locker", hidden: true }],
      pool: [
        { species: "Rover Bot", role: "Tank", art: "🤖" }, { species: "Nebula Blob", role: "Healer", art: "👾" },
        { species: "Astro Gecko", role: "Ranged", art: "🛸" }, { species: "Shield Slime", role: "Tank", art: "🫧" },
        { species: "Pulse Drone", role: "Ranged", art: "🛰️" }
      ]
    },
    sl_moon: {
      path: "starlight", tier: 2, name: "Crystal Moon", icon: "🌙", levels: [4, 8], radius: 40, unlock: { level: 3 },
      sky: 0x1e1b4b, fog: 0.018, ground: { style: "moon", base: "#6b6f86", a: "rgba(255,255,255,0.12)", b: "rgba(30,27,75,0.3)" },
      hill: 0x4b4f66, light: { hemi: 0xe0e7ff, hemiI: 0.9, sun: 0xc7d2fe, sunI: 0.85 }, particles: { mode: "float", color: 0xe9d5ff },
      scatter: [["crystal", 18], ["rock", 14]],
      landmarks: [{ type: "crater" }, { type: "crater" }, { type: "crater" }],
      crystal: [0xc4b5fd, 0x67e8f9, 0xf0abfc],
      links: [{ to: "sl_plaza", deg: 180 }, { to: "sl_reef", deg: 0 }],
      nodes: [["gold", "Moonstone Deposit"], ["orb", "Lunar Beacon"], ["gold", "Prism Geode"]],
      chests: [{ id: "sl_moon_c1", label: "Lunar Lander Cache" }, { id: "sl_moon_c2", label: "Crater Time Capsule", hidden: true }],
      guardian: { species: "Prism Colossus", role: "Tank", art: "🗿", level: 9 },
      pool: [
        { species: "Prism Beetle", role: "Tank", art: "🪲" }, { species: "Moon Moth", role: "Healer", art: "🦋" },
        { species: "Astro Gecko", role: "Ranged", art: "🛸" }, { species: "Comet Lynx", role: "Melee", art: "🐆" },
        { species: "Shard Sprite", role: "Ranged", art: "✨" }
      ]
    },
    sl_reef: {
      path: "starlight", tier: 3, name: "Nebula Reef", icon: "🪼", levels: [8, 12], radius: 42, unlock: { guardian: "sl_moon", level: 10 },
      sky: 0x0b1a3a, fog: 0.024, ground: { style: "reef", base: "#12324a", a: "rgba(45,212,191,0.18)", b: "rgba(236,72,153,0.12)" },
      hill: 0x0d2236, light: { hemi: 0x99f6e4, hemiI: 0.8, sun: 0xa5f3fc, sunI: 0.75 }, particles: { mode: "rise", color: 0x5eead4 },
      scatter: [["coral", 22], ["jellyPlant", 12], ["rock", 8], ["crystal", 4]],
      landmarks: [{ type: "pond", color: 0x2dd4bf, glow: true }],
      crystal: [0x2dd4bf, 0xf472b6],
      links: [{ to: "sl_moon", deg: 180 }, { to: "sl_dread", deg: 0 }],
      nodes: [["gold", "Pearl Bed"], ["orb", "Bioluminescent Bloom"], ["gold", "Sunken Probe"], ["gold", "Coral Treasure"]],
      chests: [{ id: "sl_reef_c1", label: "Diver's Strongbox" }, { id: "sl_reef_c2", label: "Giant Clam", hidden: true }],
      guardian: { species: "Leviathan Prime", role: "Healer", art: "🐋", level: 13 },
      pool: [
        { species: "Chrono Jelly", role: "Healer", art: "🪼" }, { species: "Star Ray", role: "Ranged", art: "🐠" },
        { species: "Void Crawler", role: "Melee", art: "🪲" }, { species: "Nebula Blob", role: "Healer", art: "👾" },
        { species: "Orbit Otter", role: "Melee", art: "🦦" }
      ]
    },
    sl_dread: {
      path: "starlight", tier: 4, name: "Derelict Dreadnought", icon: "🛸", levels: [12, 16], radius: 42, unlock: { guardian: "sl_reef", level: 14 },
      sky: 0x120a0a, fog: 0.022, ground: { style: "plating", base: "#26282e", a: "rgba(239,68,68,0.2)", b: "rgba(0,0,0,0.35)" },
      hill: 0x18191d, light: { hemi: 0xfecaca, hemiI: 0.7, sun: 0xfca5a5, sunI: 0.85 }, particles: { mode: "ember", color: 0xef4444 },
      scatter: [["scrap", 16], ["pylon", 8], ["console", 6], ["rock", 6]],
      landmarks: [{ type: "lava", color: 0xef4444 }],
      pylonCore: 0xef4444,
      links: [{ to: "sl_reef", deg: 180 }, { to: "sl_horizon", deg: 0 }],
      nodes: [["gold", "Salvage Heap"], ["orb", "Escape Pod Beacon"], ["gold", "Reactor Core Fragment"], ["orb", "Shield Generator"]],
      chests: [{ id: "sl_dread_c1", label: "Captain's Safe" }, { id: "sl_dread_c2", label: "Hidden Cargo Hold", hidden: true }],
      guardian: { species: "Overseer Mech", role: "Tank", art: "🤖", level: 17 },
      pool: [
        { species: "Rover Bot", role: "Tank", art: "🤖" }, { species: "Pulse Drone", role: "Ranged", art: "🛰️" },
        { species: "Gear Mite", role: "Melee", art: "⚙️" }, { species: "Sentinel Unit", role: "Tank", art: "🤖" },
        { species: "Plasma Wisp", role: "Ranged", art: "⚡" }
      ]
    },

    // Phase 7: Mythic zone.
    sl_horizon: {
      path: "starlight", tier: 5, mythic: true, endless: true, spire: true, name: "Event Horizon", icon: "🌌", levels: [16, 20], radius: 44,
      unlock: { guardian: "sl_dread", level: 18 },
      sky: 0x07031a, fog: 0.02, ground: { style: "grid", base: "#140b2e", a: "rgba(192,132,252,0.24)", b: "rgba(56,189,248,0.12)" },
      hill: 0x0c0620, light: { hemi: 0xddd6fe, hemiI: 0.85, sun: 0xc4b5fd, sunI: 0.95 }, particles: { mode: "rise", color: 0xc084fc },
      scatter: [["crystal", 16], ["pylon", 8], ["rock", 8], ["jellyPlant", 6], ["console", 4]],
      landmarks: [{ type: "crater" }, { type: "crater" }, { type: "pond", color: 0x7c3aed, glow: true }],
      crystal: [0xc084fc, 0x38bdf8, 0xf0abfc],
      pylonCore: 0xc084fc,
      links: [{ to: "sl_dread", deg: 180 }],
      nodes: [["gold", "Neutron Star Fragment"], ["orb", "Gravity Well Beacon"], ["gold", "Dark Matter Crystal"], ["orb", "Wormhole Echo"]],
      chests: [{ id: "sl_horizon_c1", label: "Lost Probe Vault" }, { id: "sl_horizon_c2", label: "Edge-of-Space Capsule", hidden: true }],
      guardian: { species: "Void Sovereign", role: "Ranged", art: "👁️", level: 21, endless: true },
      pool: [
        { species: "Quasar Lynx", role: "Melee", art: "🐆" }, { species: "Gravity Slime", role: "Tank", art: "🫧" },
        { species: "Nova Moth", role: "Healer", art: "🦋" }, { species: "Plasma Wisp", role: "Ranged", art: "⚡" },
        { species: "Sentinel Unit", role: "Tank", art: "🤖" }, { species: "Star Ray", role: "Ranged", art: "🐠" }
      ]
    },

    // ================= CITADEL (GM test path) =================
    ct_court: {
      path: "citadel", tier: 1, hub: true, name: "Citadel Courtyard", icon: "🏰", levels: [1, 4], radius: 34,
      sky: 0x1e2638, fog: 0.014, ground: { style: "tiles", base: "#313642", a: "rgba(234,179,8,0.18)", b: "rgba(0,0,0,0.09)" },
      hill: 0x2a2f3a, light: { hemi: 0xffffff, hemiI: 0.88, sun: 0xfffbeb, sunI: 1.08 }, particles: { mode: "float", color: 0xfacc15 },
      scatter: [["pillar", 6], ["rock", 6], ["tree", 6], ["brazier", 4]],
      links: [{ to: "ct_bastion", deg: 0 }],
      chests: [{ id: "ct_court_c1", label: "Quartermaster's Chest" }, { id: "ct_court_c2", label: "Knight's Hidden Coffer", hidden: true }],
      pool: [
        { species: "Valorguard Gryphon", role: "Tank", art: "🦁" }, { species: "Runeforge Wolf", role: "Melee", art: "🐺" },
        { species: "Runic Construct", role: "Tank", art: "🗿" }, { species: "Shadow Stalker", role: "Melee", art: "🐈‍⬛" },
        { species: "Astral Phoenix", role: "Healer", art: "🦅" }
      ]
    },
    ct_bastion: {
      path: "citadel", tier: 2, name: "Sunken Bastion", icon: "🏯", levels: [4, 8], radius: 40, unlock: { level: 3 },
      sky: 0x334155, fog: 0.024, ground: { style: "grass", base: "#2f3d33", a: "rgba(56,189,248,0.12)", b: "rgba(0,0,0,0.3)" },
      hill: 0x26302a, light: { hemi: 0xcbd5e1, hemiI: 0.8, sun: 0xe2e8f0, sunI: 0.75 }, particles: { mode: "float", color: 0x86efac },
      scatter: [["ruin", 14], ["deadTree", 8], ["rock", 10], ["bush", 8], ["mushroom", 4]],
      landmarks: [{ type: "pond", color: 0x3f6b5a }, { type: "pond", color: 0x3f6b5a }],
      links: [{ to: "ct_court", deg: 180 }, { to: "ct_frost", deg: 0 }],
      nodes: [["gold", "Sunken Coin Pile"], ["orb", "Moonwell Shrine"], ["gold", "Rusted Armory Rack"]],
      chests: [{ id: "ct_bastion_c1", label: "Barracks Footlocker" }, { id: "ct_bastion_c2", label: "Drowned Treasury", hidden: true }],
      guardian: { species: "Drowned Knight", role: "Melee", art: "🛡️", level: 9 },
      pool: [
        { species: "Runic Construct", role: "Tank", art: "🗿" }, { species: "Moat Serpent", role: "Ranged", art: "🐍" },
        { species: "Shadow Stalker", role: "Melee", art: "🐈‍⬛" }, { species: "Stone Gargoyle", role: "Tank", art: "🗿" },
        { species: "Bog Wisp", role: "Healer", art: "✨" }
      ]
    },
    ct_frost: {
      path: "citadel", tier: 3, name: "Frostspire Peaks", icon: "🏔️", levels: [8, 12], radius: 42, unlock: { guardian: "ct_bastion", level: 10 },
      sky: 0xcbd5e1, fog: 0.026, ground: { style: "snow", base: "#e8eef5", a: "rgba(148,163,184,0.25)", b: "rgba(255,255,255,0.4)" },
      hill: 0xdfe7f0, light: { hemi: 0xf1f5f9, hemiI: 0.95, sun: 0xe0f2fe, sunI: 0.9 }, particles: { mode: "snow", color: 0xffffff },
      scatter: [["pine", 20], ["iceSpike", 14], ["rock", 10]],
      landmarks: [{ type: "pond", color: 0xbae6fd, ice: true }],
      snowy: true,
      links: [{ to: "ct_bastion", deg: 180 }, { to: "ct_maw", deg: 0 }],
      nodes: [["gold", "Frozen Gold Vein"], ["orb", "Aurora Shrine"], ["gold", "Ice Cave Cache"], ["gold", "Glacier Gems"]],
      chests: [{ id: "ct_frost_c1", label: "Mountaineer's Pack" }, { id: "ct_frost_c2", label: "Yeti's Hoard", hidden: true }],
      guardian: { species: "Frost Titan", role: "Tank", art: "🧊", level: 13 },
      pool: [
        { species: "Frost Wyrmling", role: "Ranged", art: "🐉" }, { species: "Snow Yeti", role: "Tank", art: "🦍" },
        { species: "Runeforge Wolf", role: "Melee", art: "🐺" }, { species: "Ice Wisp", role: "Healer", art: "❄️" },
        { species: "Valorguard Gryphon", role: "Tank", art: "🦁" }
      ]
    },
    ct_maw: {
      path: "citadel", tier: 4, name: "Dragon's Maw", icon: "🐲", levels: [12, 16], radius: 42, unlock: { guardian: "ct_frost", level: 14 },
      sky: 0x1c0f0f, fog: 0.022, ground: { style: "ash", base: "#2e2220", a: "rgba(239,68,68,0.2)", b: "rgba(0,0,0,0.35)" },
      hill: 0x1d1412, light: { hemi: 0xfecaca, hemiI: 0.65, sun: 0xff9a6a, sunI: 1.0 }, particles: { mode: "ember", color: 0xf97316 },
      scatter: [["lavaRock", 18], ["ruin", 6], ["rock", 10], ["crystal", 4]],
      landmarks: [{ type: "lava" }, { type: "lava" }, { type: "lava" }],
      crystal: [0xef4444, 0xf97316],
      links: [{ to: "ct_frost", deg: 180 }, { to: "ct_throne", deg: 0 }],
      nodes: [["gold", "Dragon Hoard Spill"], ["orb", "Wyrmfire Altar"], ["gold", "Molten Gold Seam"], ["orb", "Ancient Rune Circle"]],
      chests: [{ id: "ct_maw_c1", label: "Fallen Champion's Chest" }, { id: "ct_maw_c2", label: "Wyrm's Secret Vault", hidden: true }],
      guardian: { species: "Ashen Wyrm", role: "Ranged", art: "🐲", level: 17 },
      pool: [
        { species: "Astral Phoenix", role: "Healer", art: "🦅" }, { species: "Magma Golem", role: "Tank", art: "🗿" },
        { species: "Ash Drake", role: "Melee", art: "🐲" }, { species: "Cinder Imp", role: "Ranged", art: "🔥" },
        { species: "Shadow Stalker", role: "Melee", art: "🐈‍⬛" }
      ]
    },
    // Phase 7: Mythic zone.
    ct_throne: {
      path: "citadel", tier: 5, mythic: true, endless: true, spire: true, name: "Throne of Ages", icon: "👑", levels: [16, 20], radius: 44,
      unlock: { guardian: "ct_maw", level: 18 },
      sky: 0x7aa2e3, fog: 0.014, ground: { style: "tiles", base: "#3a3f52", a: "rgba(250,204,21,0.25)", b: "rgba(0,0,0,0.08)" },
      hill: 0x56607a, light: { hemi: 0xffffff, hemiI: 1.0, sun: 0xfff3c4, sunI: 1.15 }, particles: { mode: "float", color: 0xfef08a },
      scatter: [["pillar", 12], ["brazier", 8], ["ruin", 6], ["crystal", 6], ["rock", 4]],
      landmarks: [{ type: "pond", color: 0x93c5fd, glow: true }],
      crystal: [0xfacc15, 0xfef9c3],
      links: [{ to: "ct_maw", deg: 180 }],
      nodes: [["gold", "Royal Treasury Spill"], ["orb", "Oath Shrine"], ["gold", "Crown Jewel Cache"], ["orb", "Hall of Heroes Altar"]],
      chests: [{ id: "ct_throne_c1", label: "King's Tribute Chest" }, { id: "ct_throne_c2", label: "Forgotten Crown Vault", hidden: true }],
      guardian: { species: "Ageless King", role: "Tank", art: "👑", level: 21, endless: true },
      pool: [
        { species: "Radiant Seraph", role: "Healer", art: "🕊️" }, { species: "Templar Golem", role: "Tank", art: "🗿" },
        { species: "Oathsworn Hound", role: "Melee", art: "🐕" }, { species: "Astral Phoenix", role: "Healer", art: "🦅" },
        { species: "Runeforge Wolf", role: "Melee", art: "🐺" }, { species: "Frost Wyrmling", role: "Ranged", art: "🐉" }
      ]
    }
  };
  Object.keys(ZONES).forEach(id => { ZONES[id].id = id; });

  // Phase 10: bigger zones for exploring. Hubs keep their hand-built town in the middle
  // and gain wide outer fields; wild zones grow ~1.5–1.6× wider. Scenery, creature packs
  // and the hidden 📍 places (js/explore.js) scale with the new size.
  const WIDER = { 1: 46, 2: 62, 3: 66, 4: 68, 5: 70 };
  Object.values(ZONES).forEach(z => {
    z.baseRadius = z.radius;
    z.radius = WIDER[z.tier] || z.radius;
    z.scatterScale = Math.pow(z.radius / z.baseRadius, 2) * 0.8;
  });

  // Tutorial meadow isn't part of a Path, but the terrain builder still needs a size.
  const MEADOW = { id: "meadow", path: "meadow", tier: 0, name: "Hatchling Meadow", icon: "🐣", levels: [1, 2], radius: 30, tutorial: true };

  const el = id => document.getElementById(id);
  const dayKey = () => (window.Progression ? Progression.dayKey() : new Date().toISOString().slice(0, 10));

  // "Lvl 12–16", or "Lvl 16+" for Mythic zones (no ceiling).
  function rangeText(zone) {
    return zone.endless ? `Lvl ${zone.levels[0]}+` : `Lvl ${zone.levels[0]}–${zone.levels[1]}`;
  }

  function forPath(path) {
    return Object.values(ZONES).filter(z => z.path === path).sort((a, b) => a.tier - b.tier);
  }
  function hubFor(path) { return forPath(path)[0] || null; }

  function ensureState(char) {
    if (!char) return null;
    const z = char.zones && typeof char.zones === "object" ? char.zones : {};
    if (!Array.isArray(z.discovered)) z.discovered = Object.values(z.discovered || {});
    ["guardians", "guardianToday", "chests"].forEach(k => { if (!z[k] || typeof z[k] !== "object") z[k] = {}; });
    const hub = hubFor(char.theme);
    if (hub) {
      if (!z.current || !ZONES[z.current] || ZONES[z.current].path !== char.theme) z.current = hub.id;
      if (!z.discovered.includes(hub.id)) z.discovered.push(hub.id);
    }
    char.zones = z;
    return z;
  }

  function current(char) {
    if (!char) return MEADOW;
    if (char.theme === "meadow") return MEADOW;
    const z = ensureState(char);
    return ZONES[z.current] || hubFor(char.theme) || MEADOW;
  }

  function guardianBeaten(char, zoneId) { return Boolean(char && char.zones && char.zones.guardians && char.zones.guardians[zoneId]); }
  function guardianDoneToday(char, zoneId) { return Boolean(char && char.zones && char.zones.guardianToday && char.zones.guardianToday[zoneId] === dayKey()); }
  function chestReady(char, chestId) { return !(char && char.zones && char.zones.chests && char.zones.chests[chestId] === dayKey()); }

  // Unlocked if: hub, GM, enough character level, OR the previous zone's Guardian is beaten.
  function unlockInfo(acc, char, zoneId) {
    const zone = ZONES[zoneId];
    if (!zone) return { ok: false, reason: "Unknown zone" };
    if (zone.hub || !zone.unlock) return { ok: true };
    if (hasGMPowers(acc)) return { ok: true, gm: true };
    const u = zone.unlock;
    if (u.level && char.level >= u.level) return { ok: true };
    if (u.guardian && guardianBeaten(char, u.guardian)) return { ok: true };
    const parts = [];
    if (u.guardian) parts.push(`defeat ${ZONES[u.guardian].guardian.species}`);
    if (u.level) parts.push(`reach Lvl ${u.level}`);
    return { ok: false, reason: parts.join(" or ").replace(/^./, c => c.toUpperCase()) };
  }

  function afterReward() {
    saveState();
    renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  }

  function discover(acc, char, zoneId) {
    const z = ensureState(char);
    if (z.discovered.includes(zoneId)) return false;
    z.discovered.push(zoneId);
    const zone = ZONES[zoneId];
    const xp = 75 * zone.tier;
    Progression.grantCharXp(acc, char, xp, `Discovered ${zone.name}`);
    showPathboundToast(`🗺️ New Zone Discovered!`, `${zone.icon} ${zone.name} • +${xp} XP • Waystone attuned`, "#a78bfa");
    window.pushRealmChat("Explorer", `${char.name} discovered ${zone.name}!`);
    afterReward();
    return true;
  }

  function openChest(acc, char, zone, chest) {
    const z = ensureState(char);
    if (!chestReady(char, chest.id)) return false;
    z.chests[chest.id] = dayKey();
    const tier = zone.tier || 1;
    const mult = chest.hidden ? 2 : 1;
    const coins = Math.round((25 * tier + Math.floor(Math.random() * 15 * tier)) * mult);
    acc.coins += coins;
    let extra = "";
    if (chest.hidden) { acc.captureOrbs += 1; extra = " • 🔮 +1 Orb"; }
    if (tier >= 3 && Math.random() < 0.35) { acc.starShards += 1; extra += " • ✨ +1 Star Shard"; }
    showPathboundToast(`🧰 ${chest.label}`, `🪙 +${coins} Pet Coins${extra}${chest.hidden ? " • Secret chest!" : ""}`, "#facc15");
    Progression.rollLoot(acc, chest.label, chest.hidden ? 2 : 1);
    afterReward();
    if (window.Journey) Journey.event(chest.hidden ? "hidden" : "chest", { zoneId: zone.id });
    return true;
  }

  function onGuardianDefeated(acc, char, zoneId) {
    const zone = ZONES[zoneId];
    if (!zone || !zone.guardian) return;
    const z = ensureState(char);
    const first = !z.guardians[zoneId];
    z.guardianToday[zoneId] = dayKey();
    const tier = zone.tier;
    if (first) {
      z.guardians[zoneId] = dayKey();
      const coins = 150 * tier;
      acc.coins += coins;
      acc.starShards += 2;
      Progression.grantCharXp(acc, char, 150 * tier, `Defeated ${zone.guardian.species}`);
      Progression.rollLoot(acc, zone.guardian.species, 3);
      const next = forPath(zone.path).find(n => n.unlock && n.unlock.guardian === zoneId);
      const spire = zone.spire ? " • 🗼 The Mythic Spire is open!" : "";
      showPathboundToast(`👑 Guardian Defeated!`, `${zone.guardian.species} • 🪙 +${coins} • ✨ +2 Star Shards${next ? ` • ${next.icon} ${next.name} unlocked!` : ""}${spire}`, "#f472b6");
      window.pushRealmChat("Milestone", `${char.name} defeated the Guardian ${zone.guardian.species} in ${zone.name}!`);
    } else {
      const coins = 60 * tier;
      acc.coins += coins;
      Progression.rollLoot(acc, zone.guardian.species, 1);
      showPathboundToast(`👑 Guardian Rematch Won!`, `🪙 +${coins} Pet Coins • Back tomorrow for more`, "#f472b6");
    }
    afterReward();
  }

  // ---------- TRAVEL ----------
  let traveling = false;
  function travel(zoneId, opts = {}) {
    const acc = getActiveAccount();
    const char = getActiveChar();
    const zone = ZONES[zoneId];
    if (!acc || !char || !zone || traveling) return false;
    if (zone.path !== char.theme) return false;
    const info = unlockInfo(acc, char, zoneId);
    if (!info.ok) { showPathboundToast(`🔒 ${zone.name}`, info.reason, "#f87171"); return false; }
    const z = ensureState(char);
    const from = z.current;
    traveling = true;
    const fade = el("zone-fade");
    if (fade) fade.classList.add("on");
    if (el("modal-map")) el("modal-map").classList.add("hidden");
    setTimeout(() => {
      z.current = zoneId;
      saveState();
      window.zoneArrival = { from: opts.viaPortal ? from : null, waystone: !opts.viaPortal };
      if (typeof buildThemeWorld === "function") buildThemeWorld();
      renderHUD();
      discover(acc, char, zoneId);
      if (fade) fade.classList.remove("on");
      showBanner(zone);
      traveling = false;
    }, 420);
    return true;
  }

  function showBanner(zone) {
    const b = el("zone-banner");
    if (!b || !zone) return;
    const pathName = GAME_DATA.themes[zone.path] ? GAME_DATA.themes[zone.path].name.split(" (")[0] : "";
    b.innerHTML = `<div class="zb-icon">${zone.icon}</div><div class="zb-name">${escapeHtml(zone.name)}</div>
      <div class="zb-sub">${zone.tutorial ? "Tutorial" : `${rangeText(zone)}${zone.mythic ? " • ✨ Mythic" : ""} • ${pathName}`}</div>`;
    b.classList.remove("show");
    void b.offsetWidth;
    b.classList.add("show");
  }

  // ---------- WORLD MAP ----------
  function renderMap() {
    const acc = getActiveAccount();
    const char = getActiveChar();
    const body = el("map-body");
    if (!acc || !char || !body) return;
    if (char.theme === "meadow") {
      body.innerHTML = `<p class="map-note">🐣 Finish the Hatchling Meadow tutorial and choose your Path to unlock the world map!</p>`;
      return;
    }
    const z = ensureState(char);
    const zones = forPath(char.theme);
    const cards = zones.map((zone, i) => {
      const here = z.current === zone.id;
      const found = z.discovered.includes(zone.id);
      const info = unlockInfo(acc, char, zone.id);
      const chestsOpen = (zone.chests || []).filter(c => !chestReady(char, c.id)).length;
      const totalChests = (zone.chests || []).length;
      let guardianLine = "";
      if (zone.guardian) {
        const beaten = guardianBeaten(char, zone.id);
        const today = guardianDoneToday(char, zone.id);
        const range = !beaten ? "" : zone.guardian.endless ? "+" : `–${zone.guardian.level + (window.Balance ? Balance.GUARDIAN_REMATCH_MAX : 0)}`;
        guardianLine = `<div class="mz-line">👑 ${escapeHtml(zone.guardian.species)} (Lvl ${zone.guardian.level}${range}) — ${beaten ? (today ? "✅ beaten today" : "✅ defeated • rematch ready") : "⚔️ undefeated"}</div>`;
      }
      if (zone.spire && window.Spire) guardianLine += Spire.mapLine(acc, char, zone);
      let status, btn = "";
      if (here) status = `<span class="mz-chip here">📍 You are here</span>`;
      else if (!info.ok) status = `<span class="mz-chip locked">🔒 ${escapeHtml(info.reason)}</span>`;
      else if (found) status = `<span class="mz-chip found">✨ Waystone attuned</span>`;
      else status = `<span class="mz-chip open">🧭 Unexplored — walk through a portal to find it</span>`;
      const canWarp = !here && info.ok && (found || hasGMPowers(acc));
      if (canWarp) btn = `<button class="btn-action" onclick="Zones.travel('${zone.id}')">${found ? "✨ Fast Travel" : "🛡️ GM Warp"}</button>`;
      const pet = typeof getActivePet === "function" ? getActivePet() : null;
      let lvlWarn = info.ok && !here && char.level < zone.levels[0] - 1 ? `<div class="mz-line warn">⚠️ Recommended Lvl ${zone.levels[0]}+ — creatures here are tough!</div>` : "";
      if (info.ok && pet && zone.endless && pet.level >= zone.levels[0] - 1) lvlWarn += `<div class="mz-line good">✨ Mythic zone — creatures grow with ${escapeHtml(pet.name)}, no level cap</div>`;
      else if (info.ok && pet && !zone.hub && pet.level >= zone.levels[1] + 3) lvlWarn += `<div class="mz-line easy">⚪ ${escapeHtml(pet.name)} has outgrown this zone — less XP here</div>`;
      else if (info.ok && pet && !zone.hub && pet.level >= zone.levels[0] - 1 && pet.level <= zone.levels[1] + 2) lvlWarn += `<div class="mz-line good">🟢 Good level for ${escapeHtml(pet.name)}</div>`;
      return `${i ? `<div class="mz-link ${info.ok ? "" : "locked"}"></div>` : ""}
        <div class="map-zone ${here ? "here" : ""} ${info.ok ? "" : "locked"}" style="--zc:#${(zone.sky).toString(16).padStart(6, "0")}">
          <div class="mz-icon">${info.ok || found ? zone.icon : "❔"}</div>
          <div class="mz-info">
            <div class="mz-title">${escapeHtml(zone.name)} <small>${rangeText(zone)}${zone.hub ? " • Town" : ""}${zone.mythic ? " • ✨ Mythic" : ""}</small></div>
            ${status}
            ${guardianLine}
            <div class="mz-line">🧰 Chests today: ${chestsOpen}/${totalChests} opened${totalChests > 1 ? " (one is hidden!)" : ""}</div>
            ${window.Explore && (found || here) ? (st => `<div class="mz-line">🧭 Explored ${st.pct}%${st.total ? ` • 📍 Places found ${st.found}/${st.total}` : ""}</div>`)(Explore.statsFor(char, zone)) : ""}
            ${lvlWarn}
            ${!here && info.ok && found && window.Travel ? (h => h ? `<div class="mz-camps"><small>🔥 Camp travel:</small> ${h}</div>` : "")(Travel.mapCampsHtml(char, zone)) : ""}
          </div>
          <div class="mz-act">${btn}</div>
        </div>`;
    }).join("");
    const pathName = GAME_DATA.themes[char.theme].name.split(" (")[0];
    const zoneMap = window.Explore ? Explore.zoneMapHtml(acc, char, current(char)) : "";
    body.innerHTML = `${zoneMap}<p class="map-note">${GAME_DATA.paths[char.theme] ? GAME_DATA.paths[char.theme].icon : "🏰"} <b>${escapeHtml(pathName)}</b> — explore each zone, beat its 👑 Guardian to open the next one, and touch a ✨ Waystone to fast travel later. Chests refill every day!</p>
      <div class="map-chain">${cards}</div>`;
    if (zoneMap) Explore.drawZoneMap();
  }

  // ---------- MINIMAP ----------
  let miniCtx = null;
  function drawMinimap(state) {
    const canvas = el("minimap");
    if (!canvas) return;
    if (!miniCtx) miniCtx = canvas.getContext("2d");
    const ctx = miniCtx, W = canvas.width, H = canvas.height, R = W / 2 - 4;
    const zone = state.zone;
    // Phase 10: big zones → the minimap follows you (shows ~30 units around the hero).
    const VIEW = 30;
    const follow = zone.radius + 2 > VIEW;
    const viewR = follow ? VIEW : zone.radius + 2;
    const scale = R / viewR;
    const cx = follow ? state.x : 0, cz = follow ? state.z : 0;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2); ctx.clip();
    const sky = "#" + ((zone.sky || 0x335533) >>> 0).toString(16).padStart(6, "0");
    ctx.fillStyle = "rgba(15,23,42,0.82)"; ctx.fillRect(0, 0, W, H);
    const P = (x, z) => [W / 2 + (x - cx) * scale, H / 2 + (z - cz) * scale];
    const [ox, oy] = P(0, 0);
    ctx.globalAlpha = 0.35; ctx.fillStyle = sky; ctx.beginPath(); ctx.arc(ox, oy, zone.radius * scale, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (window.Explore) Explore.drawFog(ctx, P, scale, { x: cx, z: cz, r: viewR });
    if (follow) { ctx.strokeStyle = "rgba(250,204,21,0.45)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox, oy, zone.radius * scale, 0, Math.PI * 2); ctx.stroke(); }
    state.markers.forEach(m => {
      let [mx, my] = P(m.x, m.z);
      // Off-screen portals / Guardian / Waystone stick to the rim as direction hints.
      const rim = Math.hypot(mx - W / 2, my - H / 2);
      if (rim > R - 8) {
        if (!(m.pin || (follow && (m.kind === "portal" || m.kind === "guardian" || m.kind === "waystone" || m.kind === "spire")))) return;
        mx = W / 2 + (mx - W / 2) * (R - 8) / rim; my = H / 2 + (my - H / 2) * (R - 8) / rim;
      }
      if (m.kind === "wild") { ctx.fillStyle = "#f87171"; ctx.beginPath(); ctx.arc(mx, my, 2, 0, 7); ctx.fill(); return; }
      if (m.kind === "node") { ctx.fillStyle = m.orb ? "#38bdf8" : "#facc15"; ctx.globalAlpha = m.ready ? 1 : 0.3; ctx.fillRect(mx - 2, my - 2, 4, 4); ctx.globalAlpha = 1; return; }
      ctx.font = "13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.globalAlpha = m.dim ? 0.35 : 1;
      ctx.fillText(m.icon, mx, my);
      ctx.globalAlpha = 1;
    });
    // player arrow (yaw: 0 faces +z which is "down" on the map)
    const [px, py] = P(state.x, state.z);
    ctx.translate(px, py);
    ctx.rotate(-state.yaw);
    ctx.fillStyle = "#fde047"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(5, -5); ctx.lineTo(0, -2); ctx.lineTo(-5, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "rgba(250,204,21,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#fde047"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center"; ctx.fillText("N", W / 2, 10);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const mm = el("minimap-wrap");
    if (mm) mm.addEventListener("click", () => {
      el("modal-map").classList.remove("hidden");
      if (window.onModalOpened) window.onModalOpened("modal-map");
    });
    window.addEventListener("keydown", e => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key.toLowerCase() !== "m" || !currentUserId || document.body.classList.contains("no-hud")) return;
      const modal = el("modal-map");
      if (modal.classList.contains("hidden")) {
        if (document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)")) return;
        modal.classList.remove("hidden");
        if (window.onModalOpened) window.onModalOpened("modal-map");
      } else modal.classList.add("hidden");
    });
  });

  const prevOpened = window.onModalOpened;
  window.onModalOpened = function (modalId) {
    if (prevOpened) prevOpened(modalId);
    if (modalId === "modal-map") renderMap();
  };

  window.Zones = {
    ZONES, MEADOW, rangeText, forPath, hubFor, ensureState, current, unlockInfo, discover, openChest,
    chestReady, guardianBeaten, guardianDoneToday, onGuardianDefeated, travel, showBanner, renderMap, drawMinimap
  };
})();
