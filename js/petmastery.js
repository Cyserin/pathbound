// Pathbound Pet Mastery (Phase 5)
// • Role talents are SHARED: every Tank uses the same Tank tree, every Healer the
//   Healer tree, etc. Points come from Role Mastery = the highest level any of your
//   pets of that role has reached, so a newly caught pet never starts from zero.
// • Attunement (0–100%) is per pet: how well THIS pet has learned the shared tree.
//   Talents work at attunement strength. One-rank "special" talents switch on at 50%.
// • Species traits: every species has one passive trait. Wild creatures use theirs too.
// • Catch-up XP: pets behind your best pet earn bonus XP, and resting pets in the
//   Sanctuary pick up a share of what your active pet earns.
//
// Every talent / trait is a list of effect keys (fx) that combat.js reads:
//   hpPct atkPct critPct healPct guardPct regenPct reflectPct dmgTakenPct dodge
//   lifesteal firstStrike heavyPct executePct doubleHit captureBonus
//   guardReduce (special) lastStand (special) healCd (special)

(function () {
  const ROLES = ["Tank", "Healer", "Melee", "Ranged"];
  const TIER_LEVELS = [1, 5, 10];       // Role Mastery level needed for tier 1 / 2 / 3
  const SPECIAL_ATTUNE = 50;            // one-rank specials need 50% attunement

  const ROLE_ICONS = { Tank: "🛡️", Healer: "💚", Melee: "⚔️", Ranged: "🏹" };

  // per = value of ONE rank (before attunement).
  const TREES = {
    Tank: [
      { id: "tk_armor", tier: 1, name: "Iron Hide", icon: "🪨", max: 3, fx: { hpPct: 0.12 }, desc: "+12% Max HP per rank" },
      { id: "tk_brace", tier: 1, name: "Brace", icon: "🧱", max: 3, fx: { guardPct: 0.2 }, desc: "Guard makes a 20% bigger shield per rank" },
      { id: "tk_thorns", tier: 2, name: "Bramble Thorns", icon: "🌵", max: 3, fx: { reflectPct: 0.08 }, desc: "Bounce 8% of damage taken back at the attacker per rank" },
      { id: "tk_taunt", tier: 2, name: "Guardian Roar", icon: "🦁", max: 1, special: true, fx: { guardReduce: 0.3 }, desc: "Guard also cuts damage taken by 30% for 2 turns" },
      { id: "tk_stone", tier: 3, name: "Stoneskin", icon: "🗿", max: 3, fx: { dmgTakenPct: -0.05 }, desc: "Take 5% less damage per rank" },
      { id: "tk_bulwark", tier: 3, name: "Last Stand", icon: "🏰", max: 1, special: true, fx: { lastStand: 1 }, desc: "Once per battle, survive a knockout with 1 HP" }
    ],
    Healer: [
      { id: "hl_mend", tier: 1, name: "Soothing Light", icon: "✨", max: 3, fx: { healPct: 0.2 }, desc: "+20% healing per rank" },
      { id: "hl_vigor", tier: 1, name: "Vigor", icon: "🌿", max: 3, fx: { hpPct: 0.08 }, desc: "+8% Max HP per rank" },
      { id: "hl_leech", tier: 2, name: "Life Drain", icon: "🩸", max: 3, fx: { lifesteal: 0.06 }, desc: "Heal 6% of the damage you deal per rank" },
      { id: "hl_regen", tier: 2, name: "Renewing Aura", icon: "💫", max: 1, special: true, fx: { regenPct: 0.08 }, desc: "Restore 8% HP every turn" },
      { id: "hl_bolt", tier: 3, name: "Radiant Bolt", icon: "🌟", max: 3, fx: { atkPct: 0.08 }, desc: "+8% attack damage per rank" },
      { id: "hl_swift", tier: 3, name: "Quick Mend", icon: "⏱️", max: 1, special: true, fx: { healCd: 1 }, desc: "Heal cooldown is 1 turn shorter" }
    ],
    Melee: [
      { id: "ml_claw", tier: 1, name: "Savage Strike", icon: "🐾", max: 3, fx: { atkPct: 0.12 }, desc: "+12% attack damage per rank" },
      { id: "ml_hide", tier: 1, name: "Scrappy", icon: "🦴", max: 3, fx: { hpPct: 0.06 }, desc: "+6% Max HP per rank" },
      { id: "ml_rend", tier: 2, name: "Rend", icon: "💥", max: 3, fx: { heavyPct: 0.12 }, desc: "+12% Heavy Strike damage per rank" },
      { id: "ml_crit", tier: 2, name: "Ambush Frenzy", icon: "🎯", max: 1, special: true, fx: { critPct: 0.2 }, desc: "+20% critical hit chance" },
      { id: "ml_finish", tier: 3, name: "Finisher", icon: "🗡️", max: 3, fx: { executePct: 0.12 }, desc: "+12% damage per rank to enemies under 30% HP" },
      { id: "ml_frenzy", tier: 3, name: "Double Swipe", icon: "🌀", max: 1, special: true, fx: { doubleHit: 0.2 }, desc: "20% chance to attack twice" }
    ],
    Ranged: [
      { id: "rg_blast", tier: 1, name: "Arcane / Plasma Volley", icon: "🔮", max: 3, fx: { atkPct: 0.12 }, desc: "+12% attack damage per rank" },
      { id: "rg_first", tier: 1, name: "Opening Shot", icon: "🏹", max: 3, fx: { firstStrike: 0.2 }, desc: "+20% damage on your first hit each battle per rank" },
      { id: "rg_focus", tier: 2, name: "Eagle Eye", icon: "👁️", max: 3, fx: { critPct: 0.05 }, desc: "+5% critical hit chance per rank" },
      { id: "rg_volley", tier: 2, name: "Chain Ricochet", icon: "⚡", max: 1, special: true, fx: { doubleHit: 0.25 }, desc: "25% chance for attacks to bounce and hit twice" },
      { id: "rg_snipe", tier: 3, name: "Snipe", icon: "🎯", max: 3, fx: { heavyPct: 0.15 }, desc: "+15% Heavy Strike damage per rank" },
      { id: "rg_dodge", tier: 3, name: "Hover Step", icon: "🍃", max: 1, special: true, fx: { dodge: 0.12 }, desc: "12% chance to dodge attacks" }
    ]
  };

  // ---------- SPECIES TRAITS ----------
  const TRAITS = {
    thickhide: { name: "Thick Hide", icon: "🪵", fx: { dmgTakenPct: -0.08 }, desc: "Takes 8% less damage" },
    quick:     { name: "Quick Paws", icon: "💨", fx: { critPct: 0.08 }, desc: "+8% critical hit chance" },
    sunsoak:   { name: "Sun Soaker", icon: "☀️", fx: { regenPct: 0.04 }, desc: "Heals 4% HP every turn" },
    fierce:    { name: "Fierce", icon: "🔥", fx: { atkPct: 0.08 }, desc: "+8% attack damage" },
    sturdy:    { name: "Sturdy", icon: "🧱", fx: { hpPct: 0.1 }, desc: "+10% Max HP" },
    slippery:  { name: "Slippery", icon: "🫧", fx: { dodge: 0.08 }, desc: "8% chance to dodge attacks" },
    spiky:     { name: "Spiky", icon: "🦔", fx: { reflectPct: 0.1 }, desc: "Bounces 10% of damage back" },
    pounce:    { name: "Pounce", icon: "🐆", fx: { firstStrike: 0.3 }, desc: "+30% damage on the first hit" },
    siphon:    { name: "Siphon", icon: "🌙", fx: { lifesteal: 0.08 }, desc: "Heals 8% of damage dealt" },
    lucky:     { name: "Lucky Charm", icon: "🍀", fx: { captureBonus: 0.08, critPct: 0.03 }, desc: "+8% capture chance, +3% crit" },
    overcharge:{ name: "Overcharge", icon: "⚡", fx: { heavyPct: 0.15 }, desc: "+15% Heavy Strike damage" },
    kind:      { name: "Kind Heart", icon: "💗", fx: { healPct: 0.15 }, desc: "+15% healing" },
    shell:     { name: "Shell Guard", icon: "🐢", fx: { guardPct: 0.25 }, desc: "Guard shields are 25% bigger" },
    royal:     { name: "Guardian's Might", icon: "👑", fx: { hpPct: 0.08, atkPct: 0.05 }, desc: "+8% HP and +5% damage" }
  };

  const SPECIES_TRAIT = {
    // Meadow / tutorial
    "Hatchling": "lucky", "Puffball Bunny": "kind", "Pebble Turtle": "shell", "Dandelion Mouse": "quick",
    // Fablewood
    "Ember Fox": "fierce", "Acorn Dragon": "overcharge", "Moss Axolotl": "sunsoak", "Bramble Sprite": "spiky",
    "Grove Badger": "thickhide", "Dewdrop Toad": "slippery", "Lantern Owl": "quick", "Honeycomb Bear": "sturdy",
    "Glowcap Snail": "shell", "Spore Moth": "siphon", "Bog Wisp": "kind", "Pine Marten": "pounce",
    "Howl Wolf": "fierce", "Moon Moth": "siphon", "Ash Hawk": "pounce", "Cinder Newt": "sunsoak",
    "Magma Tortoise": "thickhide", "Ash Drake": "fierce", "Cinder Imp": "overcharge",
    "Queen Glowcap": "royal", "Old Mossback": "royal", "Emberwing Drake": "royal",
    // Starlight
    "Rover Bot": "thickhide", "Nebula Blob": "slippery", "Astro Gecko": "quick", "Void Crawler": "spiky",
    "Pulse Drone": "overcharge", "Shield Slime": "shell", "Comet Lynx": "pounce", "Chrono Jelly": "kind",
    "Prism Beetle": "spiky", "Shard Sprite": "lucky", "Star Ray": "slippery", "Orbit Otter": "quick",
    "Plasma Wisp": "siphon", "Gear Mite": "fierce", "Sentinel Unit": "sturdy",
    "Prism Colossus": "royal", "Leviathan Prime": "royal", "Overseer Mech": "royal",
    // Citadel (GM)
    "Valorguard Gryphon": "sturdy", "Runeforge Wolf": "fierce", "Runic Construct": "thickhide",
    "Shadow Stalker": "pounce", "Astral Phoenix": "sunsoak", "Stone Gargoyle": "spiky", "Moat Serpent": "slippery",
    "Snow Yeti": "sturdy", "Frost Hare": "kind", "Ice Wisp": "siphon", "Frost Wyrmling": "overcharge",
    "Magma Golem": "thickhide", "Drowned Knight": "royal", "Frost Titan": "royal", "Ashen Wyrm": "royal",
    // Phase 7: Mythic zones
    "Sunpetal Fox": "quick", "Gilded Owl": "lucky", "Bloomheart Bear": "sturdy", "Dawnwing Moth": "kind",
    "Quasar Lynx": "pounce", "Gravity Slime": "shell", "Nova Moth": "siphon",
    "Radiant Seraph": "sunsoak", "Templar Golem": "thickhide", "Oathsworn Hound": "fierce",
    "Eldertree Ancient": "royal", "Void Sovereign": "royal", "Ageless King": "royal"
  };
  const ROLE_FALLBACK = { Tank: "sturdy", Healer: "kind", Melee: "fierce", Ranged: "quick" };

  function traitIdFor(species, role) {
    if (SPECIES_TRAIT[species]) return SPECIES_TRAIT[species];
    const s = String(species || "").toLowerCase();
    if (/turtle|tortoise|snail|shell/.test(s)) return "shell";
    if (/wisp|moth|ghost/.test(s)) return "siphon";
    if (/golem|bot|mech|construct/.test(s)) return "thickhide";
    if (/fox|wolf|drake|dragon/.test(s)) return "fierce";
    return ROLE_FALLBACK[role] || "sturdy";
  }
  function traitFor(species, role) {
    const id = traitIdFor(species, role);
    return { id, ...TRAITS[id] };
  }

  // ---------- ACCOUNT DATA ----------
  function ensureAccount(acc) {
    if (!acc) return;
    if (!acc.roleTalents || typeof acc.roleTalents !== "object") acc.roleTalents = {};
    if (!acc.roleMastery || typeof acc.roleMastery !== "object") acc.roleMastery = {};
    if (!acc.roleResets || typeof acc.roleResets !== "object") acc.roleResets = {};
    ROLES.forEach(r => {
      if (!acc.roleTalents[r] || typeof acc.roleTalents[r] !== "object") acc.roleTalents[r] = {};
      if (!acc.roleResets[r] || typeof acc.roleResets[r] !== "object") acc.roleResets[r] = { free: 1, cost: 100 };
      const best = (acc.pets || []).filter(p => p.role === r).reduce((m, p) => Math.max(m, p.level || 1), 0);
      acc.roleMastery[r] = Math.max(Number(acc.roleMastery[r]) || 0, best);
    });
    (acc.pets || []).forEach(p => {
      if (typeof p.attune !== "number") {
        // Existing pets: experienced pets arrive well attuned.
        p.attune = Math.min(100, 30 + (p.level || 1) * 8);
      }
      p.attune = Math.max(0, Math.min(100, Math.round(p.attune)));
      if (window.Ascension) Ascension.ensurePet(p);
    });
    // One-time move from the old per-pet talents to the shared role trees.
    if (acc.petTalentsV !== 2) {
      (acc.pets || []).forEach(p => {
        const tree = TREES[p.role];
        if (!tree || !p.talents) return;
        tree.forEach(t => {
          const old = Number(p.talents[t.id]) || 0;
          if (old > 0) acc.roleTalents[p.role][t.id] = Math.min(t.max, Math.max(acc.roleTalents[p.role][t.id] || 0, old));
        });
      });
      ROLES.forEach(r => trimToFit(acc, r));
      acc.petTalentsV = 2;
      acc.petTalentsMigratedNotice = (acc.pets || []).length > 0;
    }
  }

  function spent(acc, role) {
    return Object.values((acc.roleTalents || {})[role] || {}).reduce((s, n) => s + (Number(n) || 0), 0);
  }
  function masteryLevel(acc, role) { return Math.max(0, Number((acc.roleMastery || {})[role]) || 0); }
  function pointsFree(acc, role) { return Math.max(0, masteryLevel(acc, role) - spent(acc, role)); }
  function tierUnlocked(acc, role, tier) { return masteryLevel(acc, role) >= TIER_LEVELS[tier - 1]; }

  // If ranks ever exceed points or tier rules (migration, trades), drop the top ones.
  function trimToFit(acc, role) {
    const ranks = acc.roleTalents[role];
    const tree = TREES[role] || [];
    tree.forEach(t => { if (ranks[t.id] && !tierUnlocked(acc, role, t.tier)) delete ranks[t.id]; });
    for (let i = tree.length - 1; i >= 0 && spent(acc, role) > masteryLevel(acc, role); i--) {
      const t = tree[i];
      while (ranks[t.id] > 0 && spent(acc, role) > masteryLevel(acc, role)) ranks[t.id] -= 1;
      if (!ranks[t.id]) delete ranks[t.id];
    }
  }

  function canSpend(acc, role, id) {
    const t = (TREES[role] || []).find(x => x.id === id);
    if (!t) return false;
    const cur = (acc.roleTalents[role] || {})[id] || 0;
    return pointsFree(acc, role) > 0 && cur < t.max && tierUnlocked(acc, role, t.tier);
  }
  function spend(acc, role, id) {
    if (!canSpend(acc, role, id)) return false;
    acc.roleTalents[role][id] = (acc.roleTalents[role][id] || 0) + 1;
    return true;
  }
  // Returns { ok, cost } — first reset per role free, then 100 coins (+50 each time).
  function reset(acc, role) {
    const rs = acc.roleResets[role];
    const n = spent(acc, role);
    if (!n) return { ok: false, reason: "Nothing to reset." };
    let cost = 0;
    if (rs.free > 0) rs.free -= 1;
    else {
      cost = rs.cost;
      if (acc.coins < cost) return { ok: false, reason: `Need ${cost} Pet Coins to reset ${role} talents.` };
      acc.coins -= cost;
      rs.cost += 50;
    }
    acc.roleTalents[role] = {};
    return { ok: true, cost };
  }

  // ---------- ATTUNEMENT ----------
  function addAttune(pet, amount) {
    if (!pet) return 0;
    const before = typeof pet.attune === "number" ? pet.attune : 0;
    pet.attune = Math.max(0, Math.min(100, Math.round(before + amount)));
    return pet.attune - before;
  }
  const attuneMult = pet => Math.max(0, Math.min(100, typeof pet.attune === "number" ? pet.attune : 100)) / 100;

  // ---------- EFFECTS ----------
  function addFx(into, fx, scale = 1) {
    Object.keys(fx).forEach(k => { into[k] = (into[k] || 0) + fx[k] * scale; });
  }

  // Sum of every effect for this pet: shared role talents (× attunement) + species trait
  // + Ascension rank (Phase 8). ctx = { spire } for Spire-only weekly bonuses.
  function effectsFor(acc, pet, ctx = {}) {
    const fx = {};
    if (!pet) return fx;
    const ranks = ((acc && acc.roleTalents) || {})[pet.role] || {};
    const a = attuneMult(pet);
    (TREES[pet.role] || []).forEach(t => {
      const r = ranks[t.id] || 0;
      if (!r) return;
      if (t.special) { if (pet.attune >= SPECIAL_ATTUNE || typeof pet.attune !== "number") addFx(fx, t.fx, 1); }
      else addFx(fx, t.fx, r * a);
    });
    addFx(fx, traitFor(pet.species, pet.role).fx, 1);
    const asc = window.Ascension ? Ascension.fx(pet, ctx) : null;
    if (asc) addFx(fx, asc, 1);
    return fx;
  }
  function enemyEffects(template) {
    const fx = {};
    if (template) addFx(fx, traitFor(template.species, template.role).fx, 1);
    return fx;
  }

  // ---------- CATCH-UP XP ----------
  function topPetLevel(acc) { return (acc.pets || []).reduce((m, p) => Math.max(m, p.level || 1), 1); }
  // Pets 2+ levels behind your best pet earn +25% XP per level behind (max ×3).
  function catchUpMult(acc, pet) {
    const gap = topPetLevel(acc) - (pet.level || 1) - 1;
    return gap > 0 ? 1 + Math.min(2, gap * 0.25) : 1;
  }
  const SANCTUARY_SHARE = 0.2; // resting pets get 20% of what the active pet earns

  window.PetMastery = {
    ROLES, ROLE_ICONS, TREES, TRAITS, TIER_LEVELS, SPECIAL_ATTUNE, SANCTUARY_SHARE,
    ensureAccount, spent, masteryLevel, pointsFree, tierUnlocked, canSpend, spend, reset, trimToFit,
    addAttune, attuneMult, effectsFor, enemyEffects, traitFor, traitIdFor,
    topPetLevel, catchUpMult
  };
})();
