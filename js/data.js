const GAME_DATA = {
  // Base combat stats per pet role at level 1. Each level adds +12 HP / +3 ATK.
  roleStats: {
    Tank:   { hp: 80, atk: 9 },
    Healer: { hp: 65, atk: 10 },
    Melee:  { hp: 60, atk: 13 },
    Ranged: { hp: 55, atk: 14 }
  },

  themes: {
    fablewood: {
      id: "fablewood",
      name: "Fablewood (Fantasy & Cozy)",
      gmOnly: false,
      skyColor: 0x87ceeb,
      groundColor: 0x3b6e3c,
      accentHex: "#f5b041",
      starterPets: [
        { species: "Ember Fox", role: "Melee", art: "🦊" },
        { species: "Acorn Dragon", role: "Ranged", art: "🐉" },
        { species: "Moss Axolotl", role: "Healer", art: "🦎" }
      ],
      wildPool: [
        { species: "Ember Fox", role: "Melee", art: "🦊" },
        { species: "Acorn Dragon", role: "Ranged", art: "🐉" },
        { species: "Moss Axolotl", role: "Healer", art: "🦎" },
        { species: "Bramble Sprite", role: "Ranged", art: "🧚" },
        { species: "Grove Badger", role: "Tank", art: "🦡" },
        { species: "Dewdrop Toad", role: "Healer", art: "🐸" },
        { species: "Lantern Owl", role: "Ranged", art: "🦉" },
        { species: "Honeycomb Bear", role: "Tank", art: "🐻" }
      ]
    },
    starlight: {
      id: "starlight",
      name: "Starlight Armada (Sci-Fi)",
      gmOnly: false,
      skyColor: 0x090d16,
      groundColor: 0x1e293b,
      accentHex: "#38bdf8",
      starterPets: [
        { species: "Rover Bot", role: "Tank", art: "🤖" },
        { species: "Nebula Blob", role: "Healer", art: "👾" },
        { species: "Astro Gecko", role: "Ranged", art: "🛸" }
      ],
      wildPool: [
        { species: "Rover Bot", role: "Tank", art: "🤖" },
        { species: "Nebula Blob", role: "Healer", art: "👾" },
        { species: "Astro Gecko", role: "Ranged", art: "🛸" },
        { species: "Void Crawler", role: "Melee", art: "🪲" },
        { species: "Pulse Drone", role: "Ranged", art: "🛰️" },
        { species: "Shield Slime", role: "Tank", art: "🫧" },
        { species: "Comet Lynx", role: "Melee", art: "🐆" },
        { species: "Chrono Jelly", role: "Healer", art: "🪼" }
      ]
    },
    meadow: {
      id: "meadow",
      name: "Hatchling Meadow (Tutorial)",
      gmOnly: false,
      skyColor: 0xa5d8ff,
      groundColor: 0x5a9e4b,
      accentHex: "#facc15",
      starterPets: [{ species: "Hatchling", role: "Melee", art: "🐣" }],
      wildPool: [
        { species: "Puffball Bunny", role: "Healer", art: "🐰" },
        { species: "Pebble Turtle", role: "Tank", art: "🐢" },
        { species: "Dandelion Mouse", role: "Melee", art: "🐭" }
      ]
    },
    citadel: {
      id: "citadel",
      name: "Citadel of Valor (GM Exclusive)",
      gmOnly: true,
      skyColor: 0x1e2638,
      groundColor: 0x3f3f46,
      accentHex: "#eab308",
      starterPets: [
        { species: "Valorguard Gryphon", role: "Tank", art: "🦁" },
        { species: "Runeforge Wolf", role: "Melee", art: "🐺" }
      ],
      wildPool: [
        { species: "Valorguard Gryphon", role: "Tank", art: "🦁" },
        { species: "Runeforge Wolf", role: "Melee", art: "🐺" },
        { species: "Runic Construct", role: "Tank", art: "🗿" },
        { species: "Shadow Stalker", role: "Melee", art: "🐈‍⬛" },
        { species: "Astral Phoenix", role: "Healer", art: "🦅" }
      ]
    }
  },

  // Trainer classes. Pets do the fighting; your class shapes HOW you adventure.
  characterClasses: {
    Beastmaster: {
      name: "Beastmaster", icon: "🐾", looks: ["Barbarian"],
      desc: "Pets hit harder and are easier to capture.",
      perks: ["+15% pet HP & damage", "+10% capture chance"],
      talents: [
        { id: "bm_bond", name: "Primal Bond", max: 3, desc: "+10% pet damage & HP per rank" },
        { id: "bm_tame", name: "Master Tracker", max: 3, desc: "+15% capture chance per rank" },
        { id: "bm_pack", name: "Pack Leader", max: 1, desc: "Pets earn +25% XP" }
      ]
    },
    Ranger: {
      name: "Ranger", icon: "🏹", looks: ["Rogue_Hooded", "Rogue"],
      desc: "Fast explorer who finds extra treasure.",
      perks: ["+15% movement speed", "25% chance of bonus loot when gathering"],
      talents: [
        { id: "rn_stride", name: "Fleet Foot", max: 3, desc: "+8% movement speed per rank" },
        { id: "rn_eye", name: "Keen Eye", max: 3, desc: "+10% bonus loot chance per rank" },
        { id: "rn_focus", name: "Steady Aim", max: 2, desc: "+15% Heavy Strike damage per rank" }
      ]
    },
    Artisan: {
      name: "Artisan", icon: "⛏️", looks: ["Knight"],
      desc: "Master gatherer — more coins from every node.",
      perks: ["+50% coins from gathering", "Nodes come back faster"],
      talents: [
        { id: "ar_gather", name: "Prospector", max: 3, desc: "+20% gathering coins per rank" },
        { id: "ar_quick", name: "Quick Hands", max: 2, desc: "Nodes respawn 25% faster per rank" },
        { id: "ar_luck", name: "Lucky Strike", max: 1, desc: "15% chance to gather twice" }
      ]
    },
    Merchant: {
      name: "Merchant", icon: "🪙", looks: ["Mage"],
      desc: "Earns more Pet Coins and gets shop discounts.",
      perks: ["+25% coins from chores & battles", "-10% shop prices"],
      talents: [
        { id: "mc_greed", name: "Golden Ledger", max: 3, desc: "+15% Pet Coins earned per rank" },
        { id: "mc_haggle", name: "Savvy Trader", max: 2, desc: "-10% shop prices per rank" },
        { id: "mc_jackpot", name: "Treasure Trove", max: 1, desc: "15% chance for double battle loot" }
      ]
    }
  },

  // Character looks (KayKit Adventurers, CC0). Mesh names come from the .glb files.
  looks: {
    Knight: {
      label: "Knight", headgear: ["Knight_Helmet"], cape: ["Knight_Cape"],
      gear: {
        none: { label: "Empty hands", meshes: [] },
        sword: { label: "Sword", meshes: ["1H_Sword"] },
        swordShield: { label: "Sword & Shield", meshes: ["1H_Sword", "Round_Shield"] },
        greatsword: { label: "Great Sword", meshes: ["2H_Sword"] }
      }
    },
    Barbarian: {
      label: "Barbarian", headgear: ["Barbarian_Hat"], cape: ["Barbarian_Cape"],
      gear: {
        none: { label: "Empty hands", meshes: [] },
        axe: { label: "Axe", meshes: ["1H_Axe"] },
        axeShield: { label: "Axe & Shield", meshes: ["1H_Axe", "Barbarian_Round_Shield"] },
        greataxe: { label: "Great Axe", meshes: ["2H_Axe"] },
        mug: { label: "Root Beer Mug", meshes: ["Mug"] }
      }
    },
    Mage: {
      label: "Mage", headgear: ["Mage_Hat"], cape: ["Mage_Cape"],
      gear: {
        none: { label: "Empty hands", meshes: [] },
        wand: { label: "Wand", meshes: ["1H_Wand"] },
        staff: { label: "Staff", meshes: ["2H_Staff"] },
        book: { label: "Spellbook", meshes: ["Spellbook"] }
      }
    },
    Rogue: {
      label: "Rogue", headgear: [], cape: ["Rogue_Cape"],
      gear: {
        none: { label: "Empty hands", meshes: [] },
        knife: { label: "Dagger", meshes: ["Knife"] },
        twin: { label: "Twin Daggers", meshes: ["Knife", "Knife_Offhand"] },
        crossbow: { label: "Crossbow", meshes: ["1H_Crossbow"] }
      }
    },
    Rogue_Hooded: {
      label: "Hooded Rogue", headgear: [], cape: ["Rogue_Cape"],
      gear: {
        none: { label: "Empty hands", meshes: [] },
        knife: { label: "Dagger", meshes: ["Knife"] },
        twin: { label: "Twin Daggers", meshes: ["Knife", "Knife_Offhand"] },
        crossbow: { label: "Crossbow", meshes: ["1H_Crossbow"] }
      }
    }
  },
  // Hero body + face. Every KayKit outfit shares one skeleton, so any face can be
  // worn with any outfit (hero.js re-binds the head mesh). Hooded outfits keep their
  // own head because the hood is part of it.
  bodies: {
    girl: { label: "Girl", icon: "👧", defaultFace: "Rogue", defaultHair: "ponytail" },
    boy: { label: "Boy", icon: "👦", defaultFace: "Knight", defaultHair: "none" }
  },
  faces: {
    Rogue: { label: "Bob Cut", body: "girl", source: "Rogue", mesh: "Rogue_Head", hair: "#a7664c", hairLum: 0.2 },
    Knight: { label: "Spiky", body: "boy", source: "Knight", mesh: "Knight_Head", hair: "#e1ba8b", hairLum: 0.54 },
    Mage: { label: "Neat", body: "boy", source: "Mage", mesh: "Mage_Head", hair: "#1c1a1c", hairLum: 0.012 },
    Barbarian: { label: "Bearded", body: "boy", source: "Barbarian", mesh: "Barbarian_Head", hair: "#98908a", hairLum: 0.29 }
  },
  // Native heads, so hair recolor knows each head's original hair brightness.
  nativeHeads: {
    Rogue_Head: 0.2, Rogue_Head_Hooded: 0.2, Knight_Head: 0.54, Mage_Head: 0.012, Barbarian_Head: 0.29
  },
  // Extra hair pieces, built in hero.js and attached to the head bone.
  // underHat: still shown when a helmet/hat/hood is on (tails poke out the back).
  hairStyles: {
    none: { label: "Just Bob", icon: "✂️", underHat: true },
    ponytail: { label: "Ponytail", icon: "🎀", underHat: true },
    pigtails: { label: "Pigtails", icon: "👯", underHat: false },
    bun: { label: "Bun", icon: "🍩", underHat: false },
    braid: { label: "Braid", icon: "🪢", underHat: true },
    long: { label: "Long Hair", icon: "💇", underHat: true, noHood: true }
  },
  hairColors: ["#2a1d18", "#5a3825", "#a7664c", "#c98a4b", "#e8c27a", "#f3e2b5", "#b83a2e", "#f472b6", "#a78bfa", "#38bdf8", "#4ade80", "#d1d5db"],

  // Outfits from other classes can be bought in the Shop's Wardrobe.
  wardrobePrice: 400,
  outfitTints: ["#ffffff", "#f87171", "#fb923c", "#facc15", "#4ade80", "#38bdf8", "#818cf8", "#f472b6", "#a3a3a3", "#7c5c3b"],

  // Paths chosen after the tutorial + 3 approved chores.
  paths: {
    fablewood: { icon: "🌳", blurb: "Cozy enchanted forests, glowing mushrooms, and magical woodland critters." },
    starlight: { icon: "🚀", blurb: "Neon space stations, nebula clouds, and robot & alien companions." }
  },

  // Tutorial zone creatures (gentle practice battles after the egg hatches).
  tutorialPool: [
    { species: "Puffball Bunny", role: "Healer", art: "🐰" },
    { species: "Pebble Turtle", role: "Tank", art: "🐢" },
    { species: "Dandelion Mouse", role: "Melee", art: "🐭" }
  ],

  choresToUnlockPath: 3,

  petRoleTalents: {
    Tank: [
      { id: "tk_armor", name: "Iron Hide", max: 3, desc: "+20% Max HP & Armor per rank" },
      { id: "tk_taunt", name: "Guardian Roar", max: 1, desc: "Reduces incoming damage by 30% for 2 turns" }
    ],
    Healer: [
      { id: "hl_mend", name: "Soothing Light", max: 3, desc: "+20% Healing power per rank" },
      { id: "hl_regen", name: "Renewing Aura", max: 1, desc: "Restores 10% HP automatically every turn" }
    ],
    Melee: [
      { id: "ml_claw", name: "Savage Strike", max: 3, desc: "+18% Melee Attack per rank" },
      { id: "ml_crit", name: "Ambush Frenzy", max: 1, desc: "+25% Critical Strike chance" }
    ],
    Ranged: [
      { id: "rg_blast", name: "Arcane / Plasma Volley", max: 3, desc: "+18% Ranged Damage per rank" },
      { id: "rg_volley", name: "Chain Ricochet", max: 1, desc: "Hits all enemies in multi-battles" }
    ]
  },

  gearSets: [
    { id: "merchant_set", name: "Gilded Merchant", role: "Coin Gain", cost: 120, bonus2: "+20% Coins", bonus3: "15% Double Coin Proc" },
    { id: "dream_set", name: "Dreamweaver", role: "Idle Progress", cost: 120, bonus2: "+25% Idle Speed", bonus3: "16h Offline Cap + Rare Loot" },
    { id: "scout_set", name: "Chrono-Scout", role: "Travel Speed", cost: 120, bonus2: "-15% Travel Time", bonus3: "Unlocks Secret Map Shortcuts" },
    { id: "titan_set", name: "Dragonscale / Titan", role: "Combat Tank", cost: 150, bonus2: "+20% Max HP", bonus3: "Reflects 25% Damage" },
    { id: "striker_set", name: "Arcane / Plasma Striker", role: "Combat DPS", cost: 150, bonus2: "+25% Skill Damage", bonus3: "Every 3rd hit auto-crits" }
  ],

  defaultChores: [
    { id: "c1", title: "Make Bed & Tidy Floor", usd: 0.50, coins: 40, xp: 50 },
    { id: "c2", title: "Brush Teeth & Morning Routine", usd: 0.25, coins: 25, xp: 30 },
    { id: "c3", title: "Deep Clean Bedroom", usd: 2.00, coins: 150, xp: 180 },
    { id: "c4", title: "Help Sort Family Inventory / Dishes", usd: 1.00, coins: 80, xp: 100 }
  ]
};

// `const` globals are not properties of window; other files read window.GAME_DATA.
window.GAME_DATA = GAME_DATA;
