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

  characterClasses: {
    Beastmaster: {
      name: "Beastmaster",
      desc: "+15% Pet Combat Stats & higher wild capture rate",
      talents: [
        { id: "bm_bond", name: "Primal Bond", max: 3, desc: "+10% Pet Damage & HP per rank" },
        { id: "bm_tame", name: "Master Tracker", max: 3, desc: "+15% Wild Capture Chance per rank" },
        { id: "bm_pack", name: "Pack Leader", max: 1, desc: "Unlocks dual-pet synergy aura" }
      ]
    },
    Merchant: {
      name: "Merchant",
      desc: "+25% Pet Coins from chores & battles + shop discounts",
      talents: [
        { id: "mc_greed", name: "Golden Ledger", max: 3, desc: "+15% Pet Coins earned per rank" },
        { id: "mc_haggle", name: "Savvy Trader", max: 2, desc: "-10% Shop & Egg prices per rank" },
        { id: "mc_jackpot", name: "Treasure Trove", max: 1, desc: "15% chance for double battle drops" }
      ]
    },
    Tinkerer: {
      name: "Tinkerer",
      desc: "+30% Offline Idle speed & 1-piece Set Bonus activation",
      talents: [
        { id: "tk_idle", name: "Clockwork Engine", max: 3, desc: "+20% Offline Idle speed per rank" },
        { id: "tk_set", name: "Set Synergy", max: 1, desc: "2-Piece Set Bonuses activate with 1 piece" },
        { id: "tk_overdrive", name: "Aether Overdrive", max: 2, desc: "+15% Special Skill damage per rank" }
      ]
    }
  },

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
