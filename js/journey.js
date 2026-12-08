// Pathbound Journey (Phase 9) — the early & mid game (Lvl 1 → ~17).
//
// • 🧭 Journey: a story quest chain for each Path, told by a guide in the hub town
//   (Ranger Hazel / Captain Nova / Marshal Bram). One step at a time, always shown in
//   the quest tracker, so a kid always knows what to do next. Steps pay small rewards.
// • 📋 Daily Bounties: 3 small jobs a day picked for your level (+ a bonus chest for all 3).
//   Bounty Board in every hub town; claim them from the 📖 Journal anywhere.
// • 🐾 Creature Journal: every species, zone by zone — seen / caught. Catching every
//   species in a zone pays a one-time "page complete" reward. Uncaught species show
//   "✨ New" in the world and turn up a bit more often.
//
// Save data:
//   char.journey  = { step, prog, done, started }        (per hero — each hero has a Path)
//   char.bounties = { day, list: [{ kind, zone, n, prog, claimed, reward }], bonus }
//   acc.caughtSpecies = [species]   acc.journalPages = { zoneId: dayKey }   (account-wide)

window.Journey = (() => {
  const el = id => document.getElementById(id);
  const dayKey = () => (window.Progression ? Progression.dayKey() : new Date().toISOString().slice(0, 10));
  const esc = s => (typeof escapeHtml === "function" ? escapeHtml(s) : String(s));

  // ---------- GUIDES (one per hub town) ----------
  const GUIDES = {
    fablewood: {
      name: "Ranger Hazel", icon: "🏹",
      appearance: { look: "Rogue", body: "girl", face: "Rogue", hair: "braid", hairColor: "#c98a4b", gear: "crossbow", tint: "#86efac", headgear: true, cape: true }
    },
    starlight: {
      name: "Captain Nova", icon: "🚀",
      appearance: { look: "Mage", body: "girl", face: "Rogue", hair: "ponytail", hairColor: "#38bdf8", gear: "wand", tint: "#7dd3fc", headgear: false, cape: true }
    },
    citadel: {
      name: "Marshal Bram", icon: "🛡️",
      appearance: { look: "Knight", gear: "swordShield", tint: "#fde68a", headgear: false, cape: true }
    }
  };
  const guideFor = path => GUIDES[path] || GUIDES.fablewood;

  // ---------- JOURNEY STEPS ----------
  // kind: talk | win (zone tier) | capture | gather | chest | hidden | feed | elite | bounties
  //       talent | stars | pets | discover (tier) | guardian (tier) | page
  // Counters only count while their step is active. The rest are checked from the save.
  const CHAPTERS = [
    { id: 1, name: "A New Home" },
    { id: 2, name: "Into the Wild" },
    { id: 3, name: "Deeper Paths" },
    { id: 4, name: "Champion's Road" }
  ];
  const STEP_DEFS = [
    // Chapter 1 — the hub town (Lvl 1–3)
    { ch: 1, kind: "talk", title: "Meet {guide} in {t1}", hint: "Look for the ❗ near the Waystone and press F (or tap !).", r: { coins: 50 } },
    { ch: 1, kind: "win", tier: 1, n: 3, title: "Win 3 battles in {t1}", hint: "Walk up to a wild creature and press F. Look for 🟢 Good match!", r: { coins: 30, treats: 1 } },
    { ch: 1, kind: "capture", n: 1, title: "Catch a wild creature", hint: "Get it under 50% HP, then tap 🔮 Capture. ✨ New species are easier to catch!", r: { orbs: 2 } },
    { ch: 1, kind: "gather", n: 3, title: "Gather from 3 nodes", hint: "Glowing gold veins and orb shrines — stand close and press F.", r: { coins: 60 } },
    { ch: 1, kind: "chest", n: 1, title: "Open a treasure chest", hint: "Every zone has chests that refill each day. One is always hidden!", r: { shards: 1 } },
    { ch: 1, kind: "talent", title: "Spend a Talent Point", hint: "Tap 🌳 Talents. Your pet's role tree gets a point each time a pet reaches a new level.", r: { coins: 40, treats: 1 } },
    { ch: 1, kind: "feed", n: 1, title: "Feed your pet a Treat", hint: "Tap 🍖 Feed Treat on your pet's panel — it grows Bond and Attunement.", r: { treats: 2 } },
    { ch: 1, kind: "stars", n: 2, title: "Evolve your pet to 2★", hint: "Needs Lvl 3 and 2 ✨ Star Shards — then tap 🌟 Evolve.", r: { coins: 50, shards: 2 } },
    { ch: 1, kind: "talk", title: "Report back to {guide}", hint: "{guide} is waiting in {t1}.", r: { coins: 75 }, end: true },
    // Chapter 2 — tier 2 (Lvl 3–9)
    { ch: 2, kind: "discover", tier: 2, title: "Travel to {t2}", hint: "Take the glowing portal at the north edge of {t1}. It opens at Lvl 3.", r: { coins: 100 } },
    { ch: 2, kind: "win", tier: 2, n: 6, title: "Win 6 battles in {t2}", hint: "Creatures here are Lvl {l2}.", r: { treats: 2, coins: 40 } },
    { ch: 2, kind: "pets", n: 3, title: "Have 3 pets in your Sanctuary", hint: "Catch more creatures! Resting pets in 🐾 Pets still earn XP.", r: { orbs: 2 } },
    { ch: 2, kind: "elite", n: 1, title: "Defeat an ⭐ Elite creature", hint: "Elites stand on a gold ring. If one says 🔴 Danger, level up first!", r: { shards: 1, orbs: 1 } },
    { ch: 2, kind: "stars", n: 3, title: "Evolve your pet to 3★", hint: "Needs Lvl 6 and 5 ✨ Star Shards.", r: { shards: 2 } },
    { ch: 2, kind: "guardian", tier: 2, title: "Defeat the Guardian {g2}", hint: "Follow the side trail to the 👑 arena in {t2}. Best at Lvl {gl2}+ — Guard and Heal help!", r: { coins: 150, shards: 1 } },
    { ch: 2, kind: "talk", title: "Tell {guide} about your victory", hint: "Fast travel to {t1} with the 🗺️ Map.", r: { coins: 100 }, end: true },
    // Chapter 3 — tier 3 (Lvl 9–13)
    { ch: 3, kind: "discover", tier: 3, title: "Travel to {t3}", hint: "The portal at the north edge of {t2}.", r: { coins: 150 } },
    { ch: 3, kind: "bounties", n: 1, title: "Finish all 3 Daily Bounties in one day", hint: "Check the 📋 Bounty Board in {t1}, or 📖 Journal → Bounties.", r: { shards: 2 } },
    { ch: 3, kind: "hidden", n: 1, title: "Find a hidden chest", hint: "Hidden chests hide near the edge of a zone. 🧰 shows on the minimap when you're close.", r: { orbs: 2, coins: 100 } },
    { ch: 3, kind: "win", tier: 3, n: 8, title: "Win 8 battles in {t3}", hint: "Creatures here are Lvl {l3}.", r: { treats: 3, coins: 60 } },
    { ch: 3, kind: "page", n: 1, title: "Complete a Creature Journal page", hint: "Catch every species in one zone. 📖 Journal → Creatures shows what's missing.", r: { shards: 1, orbs: 2 } },
    { ch: 3, kind: "stars", n: 4, title: "Evolve your pet to 4★", hint: "Needs Lvl 10 and 10 ✨ Star Shards.", r: { shards: 3 } },
    { ch: 3, kind: "guardian", tier: 3, title: "Defeat the Guardian {g3}", hint: "The 👑 arena in {t3}. Best at Lvl {gl3}+.", r: { coins: 250, shards: 2 } },
    { ch: 3, kind: "talk", title: "Visit {guide} in {t1}", hint: "{guide} has news about the road ahead.", r: { coins: 150 }, end: true },
    // Chapter 4 — tier 4 (Lvl 13–17)
    { ch: 4, kind: "discover", tier: 4, title: "Travel to {t4}", hint: "The portal at the north edge of {t3}.", r: { coins: 200 } },
    { ch: 4, kind: "win", tier: 4, n: 8, title: "Win 8 battles in {t4}", hint: "Creatures here are Lvl {l4}.", r: { treats: 3, orbs: 2 } },
    { ch: 4, kind: "guardian", tier: 4, title: "Defeat the Guardian {g4}", hint: "The 👑 arena in {t4}. Best at Lvl {gl4}+.", r: { coins: 400, shards: 3 } },
    { ch: 4, kind: "talk", title: "Return to {guide} a hero", hint: "{guide} wants to see you in {t1}.", r: { coins: 300, shards: 2 }, end: true }
  ];
  const COUNTER_KINDS = ["win", "capture", "gather", "chest", "hidden", "feed", "elite", "bounties"];

  // What the guide says when a "talk" step is turned in (by chapter) and at the very start.
  const STORY = {
    1: ["Welcome to {t1}, {name}! I'm {guide} — I help new explorers find their feet here.",
        "This town is safe, but the critters around it love a friendly battle. Win a few, catch one for your team, and gather what you find.",
        "Check your 📖 Journal any time — it keeps your Journey, your Daily Bounties, and every creature you've met."],
    2: ["Look at {pet} — a {stars}★ already! You're ready for the wild.",
        "North of town, a portal leads to {t2}. It's home to the Guardian {g2}.",
        "Beat the Guardian and the way deeper opens. Take Heal and Guard seriously — Guardians get ANGRY at half health!"],
    3: ["You beat {g2}?! Everyone in town is talking about it!",
        "Past {t2} lies {t3}. The creatures there are stronger — and so is {g3}.",
        "Keep up your Daily Bounties and fill your Creature Journal. Explorers who do both never run short of shards."],
    4: ["{g3}, defeated... you're becoming a real legend, {name}.",
        "Beyond {t3} is {t4}, guarded by {g4}. Few explorers have made it that far.",
        "Come back when you've beaten it. I'll have something special for you."],
    5: ["You did it! {g4} is beaten — the whole Path knows your name.",
        "Past {t4} glows a Mythic land where creatures grow as strong as your pet, forever. Its Guardian guards the Mythic Spire.",
        "Your Journey with me is complete — but every day brings new Bounties. Go explore, {name}!"]
  };

  // ---------- STATE ----------
  function zonesOf(path) { return window.Zones ? Zones.forPath(path) : []; }
  function tierZone(path, tier) { return zonesOf(path).find(z => z.tier === tier) || null; }
  function stepsFor(path) { return STEP_DEFS; } // same structure for every Path; names fill in per Path

  function vars(path, extra = {}) {
    const v = { guide: guideFor(path).name };
    [1, 2, 3, 4].forEach(t => {
      const z = tierZone(path, t);
      v[`t${t}`] = z ? `${z.icon} ${z.name}` : "the next zone";
      v[`l${t}`] = z && window.Zones ? Zones.rangeText(z).replace("Lvl ", "") : "?";
      v[`g${t}`] = z && z.guardian ? `👑 ${z.guardian.species}` : "the Guardian";
      v[`gl${t}`] = z && z.guardian ? z.guardian.level : "?";
    });
    return Object.assign(v, extra);
  }
  function fill(text, v) { return String(text).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)); }

  function onPath(char) { return Boolean(char && char.theme && char.theme !== "meadow" && tierZone(char.theme, 1)); }

  function highestTierFound(char) {
    const z = char.zones || {};
    return (z.discovered || []).reduce((m, id) => {
      const zone = window.Zones && Zones.ZONES[id];
      return zone && zone.path === char.theme ? Math.max(m, zone.tier) : m;
    }, 0);
  }

  function ensure(acc, char) {
    if (!acc || !char) return null;
    if (!Array.isArray(acc.caughtSpecies)) acc.caughtSpecies = Object.values(acc.caughtSpecies || {});
    (acc.pets || []).forEach(p => { if (p.species && p.species !== "Hatchling" && !acc.caughtSpecies.includes(p.species)) acc.caughtSpecies.push(p.species); });
    if (!acc.journalPages || typeof acc.journalPages !== "object") acc.journalPages = {};
    if (!onPath(char)) return null;
    let j = char.journey;
    const fresh = !j || typeof j !== "object" || typeof j.step !== "number";
    if (fresh) {
      j = char.journey = { step: 0, prog: 0, done: false, started: dayKey() };
      // Existing heroes (older saves) skip ahead past steps they've clearly outgrown.
      fastForward(acc, char);
    }
    j.prog = Number(j.prog) || 0;
    j.done = Boolean(j.done) || j.step >= STEP_DEFS.length;
    return j;
  }

  function fastForward(acc, char) {
    const j = char.journey;
    const top = highestTierFound(char);
    if (top <= 1 && char.level <= 2) return;
    while (j.step < STEP_DEFS.length) {
      const s = STEP_DEFS[j.step];
      const chapterTier = s.ch; // chapter N is about tier N
      const passed = top > chapterTier || (s.kind !== "talk" && derivedDone(acc, char, s));
      if (!passed) break;
      j.step += 1;
    }
    j.prog = 0;
    if (j.step >= STEP_DEFS.length) j.done = true;
  }

  function current(acc, char) {
    const j = ensure(acc, char);
    if (!j || j.done) return null;
    return STEP_DEFS[j.step] || null;
  }

  // ---------- DERIVED CHECKS ----------
  function talentSpent(acc, char) {
    const classSpent = Object.values(char.talents || {}).some(r => r > 0);
    const roleSpent = Object.values(acc.roleTalents || {}).some(t => Object.values(t || {}).some(r => r > 0));
    return classSpent || roleSpent;
  }
  function pagesDone(acc) { return Object.keys(acc.journalPages || {}).length; }
  function derivedDone(acc, char, s) {
    switch (s.kind) {
      case "talent": return talentSpent(acc, char);
      case "stars": return (acc.pets || []).some(p => (p.stars || 1) >= s.n);
      case "pets": return (acc.pets || []).length >= s.n;
      case "discover": { const z = tierZone(char.theme, s.tier); return Boolean(z && (char.zones.discovered || []).includes(z.id)); }
      case "guardian": { const z = tierZone(char.theme, s.tier); return Boolean(z && window.Zones && Zones.guardianBeaten(char, z.id)); }
      case "page": return pagesDone(acc) >= s.n;
      default: return false;
    }
  }
  function stepProgress(acc, char, s) {
    const j = char.journey;
    if (COUNTER_KINDS.includes(s.kind)) return { cur: Math.min(j.prog, s.n), max: s.n };
    if (s.kind === "stars") return { cur: Math.min(s.n, (acc.pets || []).reduce((m, p) => Math.max(m, p.stars || 1), 1)), max: s.n };
    if (s.kind === "pets") return { cur: Math.min(s.n, (acc.pets || []).length), max: s.n };
    return null;
  }

  // ---------- REWARDS ----------
  function rewardText(r) {
    const parts = [];
    if (r.coins) parts.push(`🪙 ${r.coins}`);
    if (r.treats) parts.push(`🍖 ${r.treats}`);
    if (r.orbs) parts.push(`🔮 ${r.orbs}`);
    if (r.shards) parts.push(`✨ ${r.shards}`);
    if (r.loot) parts.push(`🎁 ${r.loot} loot`);
    return parts.join(" • ");
  }
  function giveReward(acc, r) {
    acc.coins += r.coins || 0;
    acc.petTreats += r.treats || 0;
    acc.captureOrbs += r.orbs || 0;
    acc.starShards += r.shards || 0;
  }

  function completeStep(acc, char) {
    const j = char.journey;
    const s = STEP_DEFS[j.step];
    if (!s) return;
    const v = vars(char.theme, { name: char.name });
    giveReward(acc, s.r);
    const pet = typeof getAccountActivePet === "function" ? getAccountActivePet(acc) : null;
    const xp = 30 + 25 * s.ch;
    if (window.Progression) {
      Progression.grantCharXp(acc, char, xp, "Journey");
      if (pet) Progression.grantPetXp(acc, pet, xp, "Journey");
    }
    j.step += 1;
    j.prog = 0;
    if (j.step >= STEP_DEFS.length) j.done = true;
    const next = STEP_DEFS[j.step];
    if (s.end) {
      const ch = CHAPTERS.find(c => c.id === s.ch);
      window.pushRealmChat("Journey", `${char.name} finished Chapter ${s.ch}: ${ch ? ch.name : ""}!`);
    }
    showPathboundToast(`🧭 Quest complete: ${fill(s.title, v)}`,
      `${rewardText(s.r)} • +${xp} XP${next ? ` • Next: ${fill(next.title, v)}` : " • Journey complete!"}`, "#4ade80");
    afterChange();
    // A step that's already true (e.g. evolved earlier) completes right away.
    setTimeout(() => check(), 900);
  }

  // ---------- EVENTS ----------
  // type: win | capture | gather | chest | hidden | feed | elite | bounties | guardian
  // data: { zoneId, elite, boss, good }
  function event(type, data = {}) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char) return;
    const zone = data.zoneId && window.Zones ? Zones.ZONES[data.zoneId] : null;
    // Bounties first (they can complete the "all 3 bounties" journey step).
    bountyEvent(acc, char, type, data, zone);
    // Phase 11: townsfolk side quests count the same events.
    if (window.SideQuests) SideQuests.event(type, data);
    const s = current(acc, char);
    if (s && COUNTER_KINDS.includes(s.kind)) {
      let hit = false;
      if (s.kind === "win" && type === "win") hit = Boolean(zone && zone.path === char.theme && zone.tier === s.tier);
      else if (s.kind === "elite" && type === "win") hit = Boolean(data.elite);
      else if (s.kind === "chest" && (type === "chest" || type === "hidden")) hit = true;
      else hit = s.kind === type;
      if (hit) {
        char.journey.prog += 1;
        if (char.journey.prog >= s.n) return completeStep(acc, char);
      }
    }
    afterChange(true);
  }

  function check() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char) return;
    checkPages(acc);
    const s = current(acc, char);
    if (s && !COUNTER_KINDS.includes(s.kind) && s.kind !== "talk" && derivedDone(acc, char, s)) completeStep(acc, char);
  }

  // ---------- GUIDE NPC ----------
  function talk() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char) return;
    const g = guideFor(char.theme);
    const pet = getActivePet();
    const v = vars(char.theme, { name: char.name, pet: pet ? pet.name : "your pet", stars: pet ? pet.stars : 1 });
    const s = current(acc, char);
    if (typeof playerHero !== "undefined" && playerHero) playerHero.play("interact");
    const say = (lines, done) => window.Onboarding ? Onboarding.say(g.name, lines.map(l => fill(l, v)), done) : (done && done());
    if (!s) return say(STORY[5].slice(2).concat(bountyNudge(acc, char)));
    if (s.kind === "talk") {
      const story = STORY[s.ch === 1 && char.journey.step === 0 ? 1 : s.ch + 1] || [];
      return say(story, () => completeStep(acc, char));
    }
    say([`Your next step: ${fill(s.title, v)}.`, fill(s.hint, v)].concat(bountyNudge(acc, char)));
  }
  function bountyNudge(acc, char) {
    const b = ensureBounties(acc, char);
    if (!b) return [];
    const ready = b.list.filter(x => x.prog >= x.n && !x.claimed).length;
    if (ready) return [`You have ${ready} finished Bount${ready === 1 ? "y" : "ies"} to claim! Open 📖 Journal → Bounties.`];
    const left = b.list.filter(x => x.prog < x.n).length;
    return left ? [`The 📋 Bounty Board has ${left} job${left === 1 ? "" : "s"} left today.`] : [];
  }

  // ---------- DAILY BOUNTIES ----------
  function seeded(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // The zone that fits the active pet best (highest unlocked, non-Mythic, that the pet is ready for).
  function bestZone(acc, char) {
    const pet = getAccountActivePet(acc);
    const lvl = pet ? pet.level : char.level;
    const open = zonesOf(char.theme).filter(z => !z.mythic && Zones.unlockInfo(acc, char, z.id).ok);
    const fit = open.filter(z => lvl >= z.levels[0] - 1);
    return (fit.length ? fit : open)[(fit.length ? fit : open).length - 1] || null;
  }

  const BOUNTY_KINDS = {
    win:     { icon: "⚔️", text: b => `Win ${b.n} battles in ${b.zoneName}` },
    good:    { icon: "🟢", text: b => `Win ${b.n} battles that are a 🟢 Good match or harder` },
    capture: { icon: "🔮", text: b => `Catch ${b.n} creature${b.n > 1 ? "s" : ""}` },
    gather:  { icon: "⛏️", text: b => `Gather from ${b.n} nodes` },
    chest:   { icon: "🧰", text: b => `Open ${b.n} treasure chests` },
    elite:   { icon: "⭐", text: b => `Defeat ${b.n} ⭐ Elite creature${b.n > 1 ? "s" : ""}` },
    feed:    { icon: "🍖", text: b => `Feed your pets ${b.n} Treats` },
    guardian:{ icon: "👑", text: b => `Win a Guardian battle (rematches count)` }
  };

  function makeBounties(acc, char) {
    const day = dayKey();
    const rnd = seeded(`${acc.id}|${char.slotId}|${day}`);
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const zone = bestZone(acc, char);
    const tier = zone ? zone.tier : 1;
    const pet = getAccountActivePet(acc);
    const lvl = pet ? pet.level : 1;
    const coinsFor = w => Math.round((25 + 8 * Math.min(lvl, 30)) * w);
    const list = [];
    // 1) Always: win battles in your best zone.
    list.push({ kind: "win", zone: zone ? zone.id : null, zoneName: zone ? `${zone.icon} ${zone.name}` : "any zone", n: 4 + Math.floor(rnd() * 3), r: { coins: coinsFor(1), treats: 1 } });
    // 2) Something to do between fights.
    const b2 = pick(["capture", "gather", "chest", "gather"]);
    list.push(b2 === "capture" ? { kind: "capture", n: 1, r: { coins: coinsFor(0.8), orbs: 1 } }
      : b2 === "chest" ? { kind: "chest", n: 2, r: { coins: coinsFor(0.8), orbs: 1 } }
      : { kind: "gather", n: 3 + Math.floor(rnd() * 2), r: { coins: coinsFor(0.8), treats: 1 } });
    // 3) A small stretch goal that fits how far you've come.
    const beaten = zonesOf(char.theme).some(z => Zones.guardianBeaten(char, z.id));
    const opts3 = ["good", "feed"];
    if (tier >= 2) opts3.push("elite", "elite");
    if (beaten) opts3.push("guardian");
    const b3 = pick(opts3);
    list.push(b3 === "elite" ? { kind: "elite", n: 1, r: { coins: coinsFor(1.2), shards: 1 } }
      : b3 === "guardian" ? { kind: "guardian", n: 1, r: { coins: coinsFor(1.2), shards: 1 } }
      : b3 === "feed" ? { kind: "feed", n: 2, r: { coins: coinsFor(0.6), orbs: 1 } }
      : { kind: "good", n: 3, r: { coins: coinsFor(1), treats: 1 } });
    list.forEach(b => { b.prog = 0; b.claimed = false; });
    return { day, list, bonus: false };
  }

  function ensureBounties(acc, char) {
    if (!acc || !char || !onPath(char)) return null;
    let b = char.bounties;
    if (!b || typeof b !== "object" || b.day !== dayKey() || !b.list) {
      b = char.bounties = makeBounties(acc, char);
    }
    if (!Array.isArray(b.list)) b.list = Object.values(b.list);
    b.list.forEach(x => { x.prog = Number(x.prog) || 0; x.claimed = Boolean(x.claimed); if (!x.r) x.r = {}; });
    return b;
  }

  function bountyEvent(acc, char, type, data, zone) {
    const b = ensureBounties(acc, char);
    if (!b) return;
    let changed = false;
    b.list.forEach(x => {
      if (x.prog >= x.n) return;
      let hit = false;
      if (x.kind === "win") hit = type === "win" && (!x.zone || (zone && zone.id === x.zone));
      else if (x.kind === "good") hit = type === "win" && data.good;
      else if (x.kind === "elite") hit = type === "win" && data.elite;
      else if (x.kind === "guardian") hit = type === "win" && data.boss;
      else if (x.kind === "chest") hit = type === "chest" || type === "hidden";
      else hit = x.kind === type;
      if (hit) {
        x.prog += 1; changed = true;
        if (x.prog >= x.n) showPathboundToast("📋 Bounty done!", `${BOUNTY_KINDS[x.kind].text(x)} — claim it in 📖 Journal.`, "#38bdf8");
      }
    });
    if (changed) afterChange(true);
  }

  function claimBounty(i) {
    const acc = getActiveAccount(), char = getActiveChar();
    const b = ensureBounties(acc, char);
    const x = b && b.list[i];
    if (!x || x.claimed || x.prog < x.n) return;
    x.claimed = true;
    giveReward(acc, x.r);
    showPathboundToast("📋 Bounty claimed!", rewardText(x.r), "#38bdf8");
    afterChange();
    render();
  }

  function claimBonus() {
    const acc = getActiveAccount(), char = getActiveChar();
    const b = ensureBounties(acc, char);
    if (!b || b.bonus || !b.list.every(x => x.claimed)) return;
    b.bonus = true;
    acc.starShards += 1;
    showPathboundToast("🎁 Bounty Chest!", "All 3 Bounties done today • ✨ +1 Star Shard + 2 loot rolls", "#f472b6");
    if (window.Progression) Progression.rollLoot(acc, "Bounty Chest", 2);
    window.pushRealmChat("Bounties", `${char.name} finished every Daily Bounty today!`);
    event("bounties");
    afterChange();
    render();
  }

  function bountyCounts(acc, char) {
    const b = ensureBounties(acc, char);
    if (!b) return null;
    return {
      done: b.list.filter(x => x.prog >= x.n).length,
      claimable: b.list.filter(x => x.prog >= x.n && !x.claimed).length + (b.list.every(x => x.claimed) && !b.bonus ? 1 : 0),
      total: b.list.length
    };
  }

  // ---------- CREATURE JOURNAL ----------
  function isCaught(acc, species) {
    if (!acc) return true;
    return (acc.caughtSpecies || []).includes(species) || (acc.pets || []).some(p => p.species === species);
  }
  function isSeen(acc, species) { return isCaught(acc, species) || (acc.seenCreatures || []).includes(species); }
  function onCaught(acc, species) {
    if (!acc || !species) return;
    if (!Array.isArray(acc.caughtSpecies)) acc.caughtSpecies = [];
    const isNew = !acc.caughtSpecies.includes(species);
    if (isNew) acc.caughtSpecies.push(species);
    return isNew;
  }

  function uniquePool(zone) { return [...new Map((zone.pool || []).map(p => [p.species, p])).values()]; }
  function journalZones(char) {
    if (!char) return [];
    const list = onPath(char) ? zonesOf(char.theme) : [];
    return list;
  }
  function pageReward(zone) { return { coins: 60 * Math.max(1, zone.tier), shards: 1, orbs: zone.tier >= 3 ? 2 : 1 }; }

  function checkPages(acc) {
    const char = getActiveChar();
    if (!acc || !char) return;
    if (!acc.journalPages || typeof acc.journalPages !== "object") acc.journalPages = {};
    journalZones(char).forEach(zone => {
      if (acc.journalPages[zone.id]) return;
      const pool = uniquePool(zone);
      if (!pool.length || !pool.every(p => isCaught(acc, p.species))) return;
      acc.journalPages[zone.id] = dayKey();
      const r = pageReward(zone);
      giveReward(acc, r);
      showPathboundToast(`📖 Journal page complete: ${zone.icon} ${zone.name}!`, `Caught every species here • ${rewardText(r)}`, "#a78bfa");
      window.pushRealmChat("Journal", `${char.name} caught every creature in ${zone.name}!`);
      afterChange(true);
    });
  }

  // Wild spawns lean toward species you haven't caught yet (35%).
  function biasTemplate(pool, template) {
    const acc = getActiveAccount();
    if (!acc || !pool || !pool.length || Math.random() > 0.35) return template;
    const missing = pool.filter(p => !isCaught(acc, p.species));
    return missing.length ? { ...missing[Math.floor(Math.random() * missing.length)], originTheme: template.originTheme } : template;
  }

  // ---------- BATTLE HOOK ----------
  // Called from world3d's onWildBattleEnded with what combat recorded at the start.
  function onBattle(outcome, info) {
    if (!info || info.spire) return;
    const acc = getActiveAccount();
    if (!acc) return;
    if (outcome === "captured") {
      const isNew = onCaught(acc, info.species);
      if (isNew) setTimeout(() => showPathboundToast("📖 New Journal entry!", `${info.species} added to your Creature Journal.`, "#a78bfa"), 700);
      event("capture", { zoneId: info.zoneId });
    }
    if (outcome === "won" || outcome === "captured") {
      const d = (info.level || 1) - (info.petLevel || 1) + (info.elite ? 2 : info.boss ? 1 : 0);
      event("win", { zoneId: info.zoneId, elite: info.elite, boss: info.boss, good: d >= -2 });
    }
    check();
  }

  // ---------- AFTER CHANGES ----------
  let saveTimer = null;
  function afterChange(soft) {
    renderTracker();
    updateBadge();
    if (soft) { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (typeof saveState === "function") saveState(); }, 300); }
    else if (typeof saveState === "function") saveState();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    if (!el("modal-journal") || el("modal-journal").classList.contains("hidden")) return;
    render();
  }

  // ---------- QUEST TRACKER ----------
  let trackerMin = false;
  try { trackerMin = localStorage.getItem("pathbound_tracker_min") === "1"; } catch (_) {}
  function renderTracker() {
    const tracker = el("quest-tracker");
    const acc = getActiveAccount(), char = getActiveChar();
    if (!tracker || !acc || !char) return;
    if (!acc.onboarding || acc.onboarding.stage !== "done" || !onPath(char)) return; // Onboarding owns it until then
    const s = current(acc, char);
    const bc = bountyCounts(acc, char);
    const v = vars(char.theme, { name: char.name });
    const bountyLine = bc ? `<div class="qt-bounty">📋 Bounties ${bc.done}/${bc.total}${bc.claimable ? ` • <b>${bc.claimable} to claim!</b>` : ""}</div>` : "";
    const sideLine = window.SideQuests ? SideQuests.trackerLine(acc, char) : "";
    tracker.classList.remove("hidden");
    tracker.classList.add("journey");
    tracker.classList.toggle("min", trackerMin);
    if (trackerMin) {
      tracker.innerHTML = `<div class="qt-min">🧭 ${s ? esc(fill(s.title, v)) : "Journey complete"}${bc && bc.claimable ? " • 📋 !" : ""}</div>`;
      return;
    }
    const chapter = s ? CHAPTERS.find(c => c.id === s.ch) : null;
    const prog = s ? stepProgress(acc, char, s) : null;
    tracker.innerHTML = s
      ? `<button class="qt-toggle" title="Make smaller" onclick="event.stopPropagation();Journey.toggleTracker()">–</button>
         <div class="qt-label">Journey • Chapter ${s.ch}: ${chapter ? chapter.name : ""}</div>
         <div class="qt-title">${esc(fill(s.title, v))}</div>
         ${prog && prog.max > 1 ? `<div class="qt-bar"><div style="width:${(prog.cur / prog.max) * 100}%"></div></div><div class="qt-count">${prog.cur}/${prog.max}</div>` : ""}
         <div class="qt-hint">${esc(fill(s.hint, v))}</div>${bountyLine}${sideLine}`
      : `<button class="qt-toggle" title="Make smaller" onclick="event.stopPropagation();Journey.toggleTracker()">–</button>
         <div class="qt-label">Journey complete ✔</div>${bountyLine || `<div class="qt-hint">Explore, fill your Journal, and climb higher!</div>`}${sideLine}`;
  }
  function toggleTracker() {
    trackerMin = !trackerMin;
    try { localStorage.setItem("pathbound_tracker_min", trackerMin ? "1" : "0"); } catch (_) {}
    renderTracker();
  }

  function updateBadge() {
    const btn = el("btn-journal");
    if (!btn) return;
    const acc = getActiveAccount(), char = getActiveChar();
    const bc = acc && char ? bountyCounts(acc, char) : null;
    btn.classList.toggle("has-badge", Boolean(bc && bc.claimable));
    btn.classList.toggle("hidden", !char || !onPath(char));
  }

  // ---------- JOURNAL MODAL ----------
  let tab = "journey";
  function open(startTab) {
    const m = el("modal-journal");
    if (!m) return;
    if (startTab) tab = startTab;
    m.classList.remove("hidden");
    if (window.onModalOpened) window.onModalOpened("modal-journal");
    render();
  }
  function setTab(t) { tab = t; render(); }

  function render() {
    const body = el("journal-body");
    const acc = getActiveAccount(), char = getActiveChar();
    if (!body || !acc || !char) return;
    if (!onPath(char)) {
      body.innerHTML = `<p class="map-note">🐣 Choose your Path at the 🔮 Path Stone to start your Journal!</p>`;
      return;
    }
    ensure(acc, char);
    const bc = bountyCounts(acc, char);
    const { caught, total } = journalTotals(acc, char);
    const tabs = [["journey", "🧭 Journey"], ["bounties", `📋 Bounties (${bc.done}/${bc.total})${bc.claimable ? " ❗" : ""}`], ["creatures", `🐾 Creatures (${caught}/${total})`]]
      .map(([id, label]) => `<button class="btn-small role-tab ${tab === id ? "active" : ""}" onclick="Journey.setTab('${id}')">${label}</button>`).join("");
    const content = tab === "bounties" ? bountiesHtml(acc, char) : tab === "creatures" ? creaturesHtml(acc, char) : journeyHtml(acc, char);
    body.innerHTML = `<div class="role-tabs">${tabs}</div>${content}`;
  }

  function journeyHtml(acc, char) {
    const j = char.journey;
    const v = vars(char.theme, { name: char.name });
    const g = guideFor(char.theme);
    const curCh = j.done ? 5 : STEP_DEFS[j.step].ch;
    const chapters = CHAPTERS.map(c => {
      const steps = STEP_DEFS.map((s, i) => ({ s, i })).filter(x => x.s.ch === c.id);
      if (c.id > curCh) return `<div class="jr-chapter locked"><div class="jr-ch-title">Chapter ${c.id}: ???</div><small>Keep exploring to unlock it.</small></div>`;
      const rows = steps.map(({ s, i }) => {
        const done = j.done || i < j.step;
        const now = !j.done && i === j.step;
        const prog = now ? stepProgress(acc, char, s) : null;
        return `<li class="jr-step ${done ? "done" : now ? "now" : "todo"}">
          <span class="jr-mark">${done ? "✔" : now ? "➤" : "•"}</span>
          <div class="jr-text"><b>${esc(fill(s.title, v))}</b>${prog && prog.max > 1 ? ` <span class="jr-prog">${prog.cur}/${prog.max}</span>` : ""}
          ${now ? `<small>${esc(fill(s.hint, v))}</small>` : ""}</div>
          <span class="jr-reward">${rewardText(s.r)}</span></li>`;
      }).join("");
      const finished = j.done || c.id < curCh;
      return `<div class="jr-chapter ${finished ? "finished" : ""}"><div class="jr-ch-title">Chapter ${c.id}: ${c.name}${finished ? " ✔" : ""}</div><ul>${rows}</ul></div>`;
    }).join("");
    const side = window.SideQuests ? SideQuests.journalHtml(acc, char) : "";
    return `<p class="map-note">${g.icon} <b>${g.name}</b> in ${esc(v.t1)} guides your Journey. Each step pays a reward and some XP — and some steps finish on their own once you've done them.</p>${side}${chapters}`;
  }

  function bountiesHtml(acc, char) {
    const b = ensureBounties(acc, char);
    const cards = b.list.map((x, i) => {
      const k = BOUNTY_KINDS[x.kind] || { icon: "📋", text: () => x.kind };
      const done = x.prog >= x.n;
      return `<div class="bounty-card ${x.claimed ? "claimed" : done ? "ready" : ""}">
        <div class="bounty-head"><span class="bounty-icon">${k.icon}</span><b>${esc(k.text(x))}</b></div>
        <div class="week-bar"><div style="width:${Math.min(100, (x.prog / x.n) * 100)}%"></div></div>
        <div class="bounty-foot"><small>${Math.min(x.prog, x.n)}/${x.n} • ${rewardText(x.r)}</small>
        ${x.claimed ? `<span class="mz-chip found">✔ Claimed</span>` : done ? `<button class="btn-action" onclick="Journey.claimBounty(${i})">Claim</button>` : ""}</div>
      </div>`;
    }).join("");
    const all = b.list.every(x => x.claimed);
    const bonus = `<div class="bounty-card bonus ${b.bonus ? "claimed" : all ? "ready" : ""}">
      <div class="bounty-head"><span class="bounty-icon">🎁</span><b>Bounty Chest — claim all 3 Bounties</b></div>
      <div class="bounty-foot"><small>✨ 1 Star Shard + 2 loot rolls</small>
      ${b.bonus ? `<span class="mz-chip found">✔ Opened</span>` : all ? `<button class="btn-action" onclick="Journey.claimBonus()">Open!</button>` : `<span class="mz-chip locked">${b.list.filter(x => x.claimed).length}/3 claimed</span>`}</div>
    </div>`;
    return `<p class="map-note">📋 New Bounties every day, picked for your level. Finish them anywhere, then claim them here.</p>
      <div class="bounty-grid">${cards}${bonus}</div>`;
  }

  function journalTotals(acc, char) {
    const species = new Set();
    journalZones(char).forEach(z => uniquePool(z).forEach(p => species.add(p.species)));
    const all = [...species];
    return { caught: all.filter(s => isCaught(acc, s)).length, total: all.length };
  }

  function creaturesHtml(acc, char) {
    const pages = journalZones(char).map(zone => {
      const pool = uniquePool(zone);
      const caughtN = pool.filter(p => isCaught(acc, p.species)).length;
      const unlocked = Zones.unlockInfo(acc, char, zone.id).ok || (char.zones.discovered || []).includes(zone.id);
      const done = Boolean(acc.journalPages[zone.id]);
      const tiles = pool.map(p => {
        const c = isCaught(acc, p.species), s = isSeen(acc, p.species);
        const pic = s ? ((window.Creatures && Creatures.portraitHtml(p.species, p.art, p.species)) || `<span>${p.art}</span>`) : `<span class="jc-unknown">❔</span>`;
        const trait = s && window.PetMastery ? PetMastery.traitFor(p.species, p.role) : null;
        return `<div class="jc-tile ${c ? "caught" : s ? "seen" : "unseen"}" title="${s ? esc(`${p.species} • ${p.role}${trait ? ` • ${trait.icon} ${trait.name}: ${trait.desc}` : ""}`) : "Not seen yet"}">
          <div class="jc-pic">${pic}</div>
          <div class="jc-name">${s ? esc(p.species) : "???"}</div>
          <div class="jc-tag">${c ? "✔ Caught" : s ? "👀 Seen" : ""}</div></div>`;
      }).join("");
      const r = pageReward(zone);
      return `<div class="jc-page ${done ? "done" : ""} ${unlocked ? "" : "locked"}">
        <div class="jc-head"><b>${zone.icon} ${esc(zone.name)}</b> <small>${Zones.rangeText(zone)}</small>
          <span class="jc-count">${caughtN}/${pool.length}</span>
          <span class="mz-chip ${done ? "found" : "open"}">${done ? "✔ Page complete" : `Complete: ${rewardText(r)}`}</span></div>
        <div class="jc-grid">${tiles}</div></div>`;
    }).join("");
    return `<p class="map-note">🐾 Catch every species in a zone to complete its page. Uncaught species show <b>✨ New</b> when you walk up to them, and they turn up a little more often.</p>${pages}`;
  }

  // ---------- WORLD: GUIDE + BOUNTY BOARD ----------
  // Called by world3d's buildHubZone. Spots are clear in all three hub layouts.
  function buildHub(themeName) {
    const g = guideFor(themeName);
    if (typeof createNpc === "function") createNpc(0.9, -6.3, g.appearance, g.name, "guide", 0.3);
    if (typeof createBountyBoard === "function") createBountyBoard(3.9, -10.4, -0.5);
  }

  function boardPrompt() {
    const acc = getActiveAccount(), char = getActiveChar();
    const bc = acc && char ? bountyCounts(acc, char) : null;
    return bc ? `[F] 📋 Bounty Board (${bc.done}/${bc.total} done${bc.claimable ? ` • ${bc.claimable} to claim!` : ""})` : "[F] 📋 Bounty Board";
  }
  function npcPrompt(d) {
    const acc = getActiveAccount(), char = getActiveChar();
    const s = acc && char ? current(acc, char) : null;
    return `[F] Talk to ${d.label}${s && s.kind === "talk" ? " ❗" : ""}`;
  }

  // ---------- GM TOOLS ----------
  function gmSkip() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !hasGMPowers(acc) || !current(acc, char)) return showPathboundToast("🧭 Journey", "Nothing to skip.", "#94a3b8");
    completeStep(acc, char);
  }
  function gmReset() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !hasGMPowers(acc) || !char) return;
    char.journey = { step: 0, prog: 0, done: false, started: dayKey() };
    showPathboundToast("🧭 Journey restarted", "Back to step 1 (no fast-forward).", "#94a3b8");
    afterChange();
  }
  function gmFinishBounties() {
    const acc = getActiveAccount(), char = getActiveChar();
    const b = hasGMPowers(acc) ? ensureBounties(acc, char) : null;
    if (!b) return;
    b.list.forEach(x => { x.prog = x.n; });
    showPathboundToast("📋 Bounties finished", "Claim them in 📖 Journal.", "#94a3b8");
    afterChange();
  }
  function gmNewBounties() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !hasGMPowers(acc) || !char) return;
    char.bounties = null;
    ensureBounties(acc, char);
    char.bounties.list = makeBounties(Object.assign({}, acc, { id: acc.id + Date.now() }), char).list;
    showPathboundToast("📋 New Bounties", "Rolled a fresh set (test only).", "#94a3b8");
    afterChange();
  }

  // ---------- HOOKS ----------
  document.addEventListener("DOMContentLoaded", () => {
    const btn = el("btn-journal");
    if (btn) btn.addEventListener("click", () => open());
    const tracker = el("quest-tracker");
    if (tracker) tracker.addEventListener("click", () => {
      const acc = getActiveAccount();
      if (acc && acc.onboarding && acc.onboarding.stage === "done") open("journey");
    });
    window.addEventListener("keydown", e => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key.toLowerCase() !== "j" || !currentUserId || document.body.classList.contains("no-hud")) return;
      const m = el("modal-journal");
      if (!m) return;
      if (m.classList.contains("hidden")) {
        if (document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)")) return;
        open();
      } else m.classList.add("hidden");
    });
  });
  // Derived steps (evolve, talents, Guardians...) and the day rolling over.
  setInterval(() => {
    if (typeof currentUserId === "undefined" || !currentUserId || document.body.classList.contains("no-hud")) return;
    if (typeof activeBattle !== "undefined" && activeBattle) return;
    check();
    renderTracker();
    updateBadge();
  }, 1500);

  const prevOpened = window.onModalOpened;
  window.onModalOpened = function (modalId) {
    if (prevOpened) prevOpened(modalId);
    if (modalId === "modal-journal") render();
  };

  return {
    GUIDES, CHAPTERS, STEP_DEFS, BOUNTY_KINDS,
    ensure, current, event, check, talk, onBattle, onCaught, isCaught, isSeen, biasTemplate,
    ensureBounties, bountyCounts, claimBounty, claimBonus,
    renderTracker, toggleTracker, updateBadge, open, setTab, render, buildHub, boardPrompt, npcPrompt,
    guideFor, vars, fill, journalTotals, gmSkip, gmReset, gmFinishBounties, gmNewBounties
  };
})();
