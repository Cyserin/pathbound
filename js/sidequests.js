// Pathbound Side Quests & Guide Arrow (Phase 11) — early-game polish.
//
// • 📜 Townsfolk side quests: every hub town has 3 friendly NPCs (a Helper, a Scout and
//   a Tamer), each with a short 3-quest chain. Talk to them to get a quest, do it, then
//   come back to turn it in. Finishing a chain gives a hero title.
//   Marks over their heads: ❗ = new quest, ❓ = ready to turn in.
//   The Helper's first quest hides 3 lost items (✨ light beams) in the fields outside town.
// • 🎯 Guide arrow: a bobbing gold arrow (and a 🎯 on the minimap rim) points to the next
//   thing to do — the tutorial step, the current Journey step, or a side quest.
//
// Save data (per hero): char.side = { helper|scout|tamer: { step, prog, active, ready, got: [i] } }
// Titles join the hero's title list (char.spire.titles) — see Spire.titleById.

window.SideQuests = (() => {
  const esc = s => (typeof escapeHtml === "function" ? escapeHtml(s) : String(s));
  const ROLES = ["helper", "scout", "tamer"];

  // ---------- TOWNSFOLK (one set per hub town) ----------
  // pos: clear spots in all three hub layouts (checked against colliders + wild packs).
  const POS = { helper: [-11, 12], scout: [12.5, -13], tamer: [-12.5, -13] };
  const NPCS = {
    fablewood: {
      helper: { name: "Baker Bramble", icon: "🥧", item: "Berry Basket", items: "Berry Baskets", itemIcon: "🧺", color: 0xf472b6,
        appearance: { look: "Barbarian", face: "Barbarian", gear: "mug", tint: "#fecaca", headgear: false, cape: false } },
      scout: { name: "Scout Pip", icon: "🔭",
        appearance: { look: "Rogue_Hooded", body: "boy", gear: "none", tint: "#fde68a", headgear: false, cape: true } },
      tamer: { name: "Tamer Willow", icon: "🌿",
        appearance: { look: "Mage", body: "girl", face: "Rogue", hair: "long", hairColor: "#4ade80", gear: "staff", tint: "#bbf7d0", headgear: false, cape: true } }
    },
    starlight: {
      helper: { name: "Mechanic Bolt", icon: "🔧", item: "Lost Gear", items: "Lost Gears", itemIcon: "⚙️", color: 0xfacc15,
        appearance: { look: "Knight", body: "boy", face: "Knight", gear: "none", tint: "#fdba74", headgear: false, cape: false } },
      scout: { name: "Cadet Lumi", icon: "🛰️",
        appearance: { look: "Rogue", body: "girl", face: "Rogue", hair: "pigtails", hairColor: "#f472b6", gear: "twin", tint: "#c4b5fd", headgear: false, cape: true } },
      tamer: { name: "Professor Quark", icon: "🧪",
        appearance: { look: "Mage", body: "boy", face: "Mage", gear: "book", tint: "#a5f3fc", headgear: true, cape: true } }
    },
    citadel: {
      helper: { name: "Smith Garrick", icon: "🔨", item: "Lucky Horseshoe", items: "Lucky Horseshoes", itemIcon: "🐴", color: 0xe5e7eb,
        appearance: { look: "Barbarian", face: "Barbarian", gear: "axe", tint: "#d6d3d1", headgear: false, cape: false } },
      scout: { name: "Squire Tamsin", icon: "🏇",
        appearance: { look: "Knight", body: "girl", face: "Rogue", hair: "braid", hairColor: "#e8c27a", gear: "sword", tint: "#fef3c7", headgear: false, cape: true } },
      tamer: { name: "Keeper Rowan", icon: "🦅",
        appearance: { look: "Rogue_Hooded", body: "boy", gear: "knife", tint: "#86efac", headgear: false, cape: true } }
    }
  };
  const npcsFor = path => NPCS[path] || NPCS.fablewood;

  const TITLES = [
    { id: "sq_helper", icon: "🤝", title: "Helping Hand" },
    { id: "sq_scout",  icon: "🧭", title: "Trailblazer" },
    { id: "sq_tamer",  icon: "🐾", title: "Beast Friend" }
  ];

  // ---------- QUEST CHAINS ----------
  // kind: fetch | gather | feed | spot | capture | good (counters)   explore | spots | petlvl (checked from the save)
  const CHAINS = {
    helper: [
      { kind: "fetch", n: 3, title: "Find {npc}'s 3 lost {items}", hint: "They're out in the fields around {t1}. Look for ✨ light beams!", r: { coins: 40, treats: 2 },
        ask: ["Oh dear, oh dear! A gust of wind blew my {items} right out of town!", "There were three of them. Could you find them for me? Look for the ✨ sparkly light beams in the fields."],
        done: ["My {items}! All three! You're a star, {name}."] },
      { kind: "gather", n: 4, title: "Gather from 4 nodes for {npc}", hint: "Gold veins and orb shrines in any zone — stand close and press F.", r: { coins: 60, orbs: 2 },
        ask: ["Now I need supplies to get back to work.", "Gather from 4 nodes — any zone counts — and come tell me."],
        done: ["Perfect, that's just what I needed!"] },
      { kind: "feed", n: 2, title: "Feed your pets 2 Treats", hint: "Tap 🍖 Feed Treat on your pet's panel. Fed pets grow Bond and Attunement.", r: { coins: 100, shards: 2 },
        ask: ["Your pet works so hard for you. Have you been feeding it?", "Give your pets 2 Treats, then come back. Here — I tucked a couple in your bag earlier."],
        done: ["Look how happy {pet} is! You're a real Helping Hand. Take this title — you've earned it!"], final: true }
    ],
    scout: [
      { kind: "spot", n: 2, title: "Discover 2 📍 Places", hint: "Hidden places sit out past the town. Walk close to one to find it — {t1} has 3!", r: { coins: 50, orbs: 1 },
        ask: ["Psst! I'm making a map of everything around here.", "There are secret 📍 Places out past the town — old camps, shrines, lairs. Find 2 of them for me!"],
        done: ["Ooh, I'll add those to my map. Nice work, explorer!"] },
      { kind: "explore", tier: 1, pct: 50, title: "Explore 50% of {t1}", hint: "Walk all around town and the fields. The fog on your map clears as you go (🧭 under the minimap).", r: { coins: 70, treats: 2 },
        ask: ["My map still has big foggy spots.", "Walk around until you've explored half of {t1}. Watch the 🧭 number under your minimap!"],
        done: ["Half the map — filled in! You've got good eyes."] },
      { kind: "spots", tier: 2, n: 3, title: "Find 3 📍 Places in {t2}", hint: "{t2} opens at Lvl 3 — take the portal at the north edge of {t1}.", r: { coins: 150, shards: 2 },
        ask: ["Now for the real adventure. Past the north portal is {t2}.", "Find 3 📍 Places out there and you'll be a true Trailblazer! (The portal opens at Lvl 3.)"],
        done: ["Three Places in {t2}?! My map is the best in town now — thanks to you, Trailblazer!"], final: true }
    ],
    tamer: [
      { kind: "capture", n: 2, title: "Catch 2 creatures", hint: "Get a wild creature under half HP, then tap 🔮 Capture. ✨ New ones are easier!", r: { coins: 50, orbs: 2 },
        ask: ["I study the creatures around {t1}. Every explorer needs a team!", "Catch 2 creatures — any kind. Weaken them below half HP first, then use a 🔮 Capture Orb."],
        done: ["Wonderful catches! Your Sanctuary is filling up."] },
      { kind: "petlvl", n: 5, title: "Train a pet to Lvl 5", hint: "Battles, Bounties and quests all give pet XP. Resting pets learn too!", r: { coins: 80, treats: 2 },
        ask: ["A strong team starts with training.", "Get any one of your pets to Level 5, then show me."],
        done: ["Level 5 already? You're a natural trainer."] },
      { kind: "good", n: 4, title: "Win 4 🟢 Good-match battles", hint: "Before a fight, check the label: 🟢 Good match, 🟠 Tough or 🔴 Danger all count. ⚪ Easy ones don't.", r: { coins: 130, shards: 2 },
        ask: ["The best trainers pick fair fights.", "When you walk up to a creature, look for 🟢 Good match. Win 4 battles that are 🟢 or tougher!"],
        done: ["Four fair fights, four wins. You're a true Beast Friend — wear this title with pride!"], final: true }
    ]
  };
  const COUNTERS = ["fetch", "gather", "feed", "spot", "capture", "good"];

  // ---------- STATE ----------
  const zonesOf = path => (window.Zones ? Zones.forPath(path) : []);
  const tierZone = (path, tier) => zonesOf(path).find(z => z.tier === tier) || null;
  function onPath(char) { return Boolean(char && char.theme && char.theme !== "meadow" && tierZone(char.theme, 1)); }

  function ensure(char) {
    if (!char || !onPath(char)) return null;
    if (!char.side || typeof char.side !== "object") char.side = {};
    ROLES.forEach(k => {
      const q = char.side[k] && typeof char.side[k] === "object" ? char.side[k] : {};
      q.step = Math.max(0, Number(q.step) || 0);
      q.prog = Math.max(0, Number(q.prog) || 0);
      q.active = Boolean(q.active);
      q.ready = Boolean(q.ready);
      if (!Array.isArray(q.got)) q.got = Object.values(q.got || {});
      char.side[k] = q;
    });
    return char.side;
  }
  // Side quests open after you've met the town guide (Journey step 1).
  function unlocked(acc, char) {
    if (!onPath(char)) return false;
    const j = window.Journey ? Journey.ensure(acc, char) : null;
    return !j || j.done || j.step >= 1;
  }
  const questOf = (char, role) => { const s = ensure(char); const q = s && s[role]; return q ? CHAINS[role][q.step] || null : null; };

  function vars(char, role, extra = {}) {
    const n = npcsFor(char.theme)[role] || {};
    const pet = typeof getActivePet === "function" ? getActivePet() : null;
    const v = window.Journey ? Journey.vars(char.theme) : {};
    return Object.assign({}, v, { npc: n.name, item: n.item, items: n.items, name: char.name, pet: pet ? pet.name : "your pet" }, extra);
  }
  const fill = (t, v) => String(t).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));

  function derivedDone(acc, char, d) {
    switch (d.kind) {
      case "explore": { const z = tierZone(char.theme, d.tier); return Boolean(z && window.Explore && Explore.statsFor(char, z).pct >= d.pct); }
      case "spots": { const z = tierZone(char.theme, d.tier); return Boolean(z && window.Explore && Explore.statsFor(char, z).found >= d.n); }
      case "petlvl": return (acc.pets || []).some(p => p.level >= d.n);
      default: return false;
    }
  }
  function progress(acc, char, role) {
    const q = ensure(char)[role], d = CHAINS[role][q.step];
    if (!d) return null;
    if (COUNTERS.includes(d.kind)) return { cur: Math.min(q.prog, d.n), max: d.n };
    if (d.kind === "explore") { const z = tierZone(char.theme, d.tier); return { cur: Math.min(d.pct, z && window.Explore ? Explore.statsFor(char, z).pct : 0), max: d.pct, pct: true }; }
    if (d.kind === "spots") { const z = tierZone(char.theme, d.tier); return { cur: Math.min(d.n, z && window.Explore ? Explore.statsFor(char, z).found : 0), max: d.n }; }
    if (d.kind === "petlvl") return { cur: Math.min(d.n, (acc.pets || []).reduce((m, p) => Math.max(m, p.level), 1)), max: d.n };
    return null;
  }
  function isReady(acc, char, role) {
    const q = ensure(char)[role], d = CHAINS[role][q.step];
    if (!d || !q.active) return false;
    return COUNTERS.includes(d.kind) ? q.prog >= d.n : derivedDone(acc, char, d);
  }
  // "new" | "active" | "ready" | "done" | "locked"
  function status(acc, char, role) {
    const s = ensure(char);
    if (!s) return "locked";
    const q = s[role];
    if (q.step >= CHAINS[role].length) return "done";
    if (!unlocked(acc, char)) return "locked";
    if (!q.active) return "new";
    return isReady(acc, char, role) ? "ready" : "active";
  }

  // ---------- REWARDS ----------
  function rewardText(r) {
    const p = [];
    if (r.coins) p.push(`🪙 ${r.coins}`);
    if (r.treats) p.push(`🍖 ${r.treats}`);
    if (r.orbs) p.push(`🔮 ${r.orbs}`);
    if (r.shards) p.push(`✨ ${r.shards}`);
    return p.join(" • ");
  }
  function grantTitle(char, role) {
    const t = TITLES.find(x => x.id === `sq_${role}`);
    if (!t || !window.Spire) return null;
    const sp = Spire.ensure(char);
    if (!sp.titles.includes(t.id)) sp.titles.push(t.id);
    if (!sp.title) sp.title = t.id;
    return t;
  }

  function accept(acc, char, role) {
    const q = ensure(char)[role], d = CHAINS[role][q.step];
    if (!d) return;
    q.active = true; q.prog = 0; q.ready = false; q.got = [];
    // The Feed quest needs treats — make sure there are some.
    if (d.kind === "feed" && acc.petTreats < d.n) acc.petTreats = d.n;
    const v = vars(char, role);
    showPathboundToast(`📜 New side quest: ${fill(d.title, v)}`, fill(d.hint, v), "#fbbf24");
    if (d.kind === "fetch") spawnItems();
    after();
    setTimeout(check, 600);
  }

  function turnIn(acc, char, role) {
    const q = ensure(char)[role], d = CHAINS[role][q.step];
    if (!d) return null;
    const r = d.r;
    acc.coins += r.coins || 0; acc.petTreats += r.treats || 0; acc.captureOrbs += r.orbs || 0; acc.starShards += r.shards || 0;
    const xp = 25 + 15 * (q.step + 1);
    const pet = typeof getAccountActivePet === "function" ? getAccountActivePet(acc) : null;
    if (window.Progression) { Progression.grantCharXp(acc, char, xp, "Side Quest"); if (pet) Progression.grantPetXp(acc, pet, xp, "Side Quest"); }
    q.step += 1; q.prog = 0; q.active = false; q.ready = false; q.got = [];
    const v = vars(char, role);
    const title = d.final ? grantTitle(char, role) : null;
    showPathboundToast(`📜 Side quest complete: ${fill(d.title, v)}`, `${rewardText(r)} • +${xp} XP${title ? ` • New title: ${title.icon} ${title.title}!` : ""}`, "#4ade80");
    if (title) window.pushRealmChat("Side Quest", `${char.name} helped ${v.npc} and earned the title ${title.icon} ${title.title}!`);
    return title;
  }

  // ---------- TALKING ----------
  function talk(role) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || !ensure(char)) return;
    const n = npcsFor(char.theme)[role];
    const v = vars(char, role);
    const say = (lines, done) => window.Onboarding ? Onboarding.say(n.name, lines.map(l => fill(l, v)), done) : (done && done());
    if (typeof playerHero !== "undefined" && playerHero) playerHero.play("interact");
    const st = status(acc, char, role);
    if (st === "locked") return say([`Hi there! Have you met ${v.guide} yet? They're by the Waystone — say hello first, then come see me!`]);
    if (st === "done") return say([`${n.icon} Thanks again for all your help, ${char.name}! Come visit anytime.`]);
    const d = CHAINS[role][ensure(char)[role].step];
    if (st === "new") return say(d.ask, () => accept(acc, char, role));
    if (st === "ready") {
      return say(d.done, () => {
        turnIn(acc, char, role);
        const next = CHAINS[role][ensure(char)[role].step];
        after();
        if (next) setTimeout(() => say(next.ask, () => accept(acc, char, role)), 350);
      });
    }
    const p = progress(acc, char, role);
    say([`How's it going? ${fill(d.title, v)}${p && p.max > 1 ? ` — ${p.cur}${p.pct ? "%" : ""}/${p.max}${p.pct ? "%" : ""}` : ""}.`, fill(d.hint, v)]);
  }

  // ---------- EVENTS (from Journey.event) ----------
  // type: win | capture | gather | chest | hidden | feed | elite | spot ...   data: { zoneId, good, elite, boss }
  function event(type, data = {}) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || !ensure(char)) return;
    let changed = false;
    ROLES.forEach(role => {
      const q = char.side[role], d = CHAINS[role][q.step];
      if (!d || !q.active || !COUNTERS.includes(d.kind) || q.prog >= d.n) return;
      const hit = d.kind === "good" ? (type === "win" && data.good) : d.kind === type;
      if (hit) { q.prog += 1; changed = true; }
    });
    if (changed) { check(); after(true); }
  }

  // Polled + after events: announce quests that just became ready.
  function check() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || !ensure(char)) return;
    ROLES.forEach(role => {
      const q = char.side[role];
      if (!q.active || q.ready || !isReady(acc, char, role)) return;
      q.ready = true;
      const n = npcsFor(char.theme)[role];
      showPathboundToast(`📜 Side quest done!`, `Go back to ${n.icon} ${n.name} in town to get your reward (❓ over their head).`, "#fbbf24");
      after(true);
    });
  }

  let saveTimer = null;
  function after(soft) {
    if (window.Journey) { Journey.renderTracker(); }
    refreshMarks();
    if (soft) { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (typeof saveState === "function") saveState(); }, 300); }
    else if (typeof saveState === "function") saveState();
    const m = document.getElementById("modal-journal");
    if (m && !m.classList.contains("hidden") && window.Journey) Journey.render();
  }

  // ---------- WORLD: NPCs + LOST ITEMS ----------
  let items = []; // { group, beam, i, role, baseY }
  function inMyHub() {
    const char = getActiveChar();
    return Boolean(char && typeof currentZone !== "undefined" && currentZone && currentZone.hub && currentZone.path === char.theme && onPath(char));
  }
  function buildHub(themeName) {
    items = [];
    const set = NPCS[themeName];
    if (!set || typeof createNpc !== "function") return;
    ROLES.forEach(role => {
      const [x, z] = POS[role];
      const hero = createNpc(x, z, set[role].appearance, set[role].name, `sq_${role}`, Math.atan2(-x, -z));
      hero.group.userData.role = role;
    });
    spawnItems();
    refreshMarks();
  }

  // Lost items: seeded spots in the fields outside town, so they're the same on every device.
  function itemSpots(path) {
    let h = 2166136261;
    const key = `lost_${path}`;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const R = (typeof currentZone !== "undefined" && currentZone && currentZone.radius) || 46;
    const out = [];
    const busy = () => (typeof interactiveObjects !== "undefined" ? interactiveObjects : []).map(o => o.position)
      .concat((typeof obstacleColliders !== "undefined" ? obstacleColliders : []).map(c => ({ x: c.x, z: c.z })));
    for (let i = 0; i < 3; i++) {
      // Spread the three around the town (one per third of the circle), away from the north portal.
      let best = null;
      for (let tries = 0; tries < 30 && !best; tries++) {
        const a = (i / 3) * Math.PI * 2 + 0.5 + rnd() * 1.6;
        const r = 19 + rnd() * Math.min(17, R - 26);
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (Math.hypot(x, z + R) < 14) continue;               // north portal
        if (busy().some(p => Math.hypot(p.x - x, p.z - z) < 3.2)) continue;
        best = [x, z];
      }
      out.push(best || [Math.sin(i * 2.1) * 24, Math.cos(i * 2.1) * 24]);
    }
    return out;
  }

  function makeItemMesh(n) {
    const group = new THREE.Group();
    const col = n.color || 0xfacc15;
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.6 });
    const obj = new THREE.Group();
    if (n.itemIcon === "🧺") {
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.26, 12), new THREE.MeshStandardMaterial({ color: 0xb7793e, roughness: 0.9 }));
      basket.position.y = 0.13; obj.add(basket);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
      handle.position.y = 0.26; obj.add(handle);
      [[-0.1, 0.04], [0.09, -0.06], [0.02, 0.1]].forEach(([bx, bz]) => {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), mat);
        berry.position.set(bx, 0.3, bz); obj.add(berry);
      });
    } else if (n.itemIcon === "⚙️") {
      const gear = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 6, 8), new THREE.MeshStandardMaterial({ color: col, metalness: 0.7, roughness: 0.35, emissive: col, emissiveIntensity: 0.2 }));
      gear.position.y = 0.36; obj.add(gear);
      for (let k = 0; k < 8; k++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.12), gear.material);
        const a = (k / 8) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * 0.37, 0.36 + Math.sin(a) * 0.37, 0); obj.add(tooth);
      }
    } else {
      const shoe = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 16, Math.PI * 1.4), new THREE.MeshStandardMaterial({ color: col, metalness: 0.8, roughness: 0.3, emissive: 0xfacc15, emissiveIntensity: 0.15 }));
      shoe.position.y = 0.34; shoe.rotation.z = -Math.PI * 0.2 + Math.PI; obj.add(shoe);
    }
    obj.scale.setScalar(1.7);
    group.add(obj);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 9, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.y = 4.5;
    group.add(beam);
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 20), new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04;
    group.add(glow);
    return { group, obj, beam };
  }

  function clearItems() {
    items.forEach(it => {
      if (typeof propsGroup !== "undefined" && propsGroup) propsGroup.remove(it.group);
      const k = interactiveObjects.indexOf(it.group);
      if (k >= 0) interactiveObjects.splice(k, 1);
    });
    items = [];
  }
  function spawnItems() {
    clearItems();
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || !inMyHub() || !ensure(char)) return;
    ROLES.forEach(role => {
      const q = char.side[role], d = CHAINS[role][q.step];
      if (!d || d.kind !== "fetch" || !q.active) return;
      const n = npcsFor(char.theme)[role];
      itemSpots(char.theme).forEach(([x, z], i) => {
        if (q.got.includes(i)) return;
        const m = makeItemMesh(n);
        const y = typeof heightAt === "function" ? heightAt(x, z) : 0;
        m.group.position.set(x, y, z);
        m.group.userData = { type: "lostitem", role, i, label: n.item, icon: n.itemIcon };
        propsGroup.add(m.group);
        interactiveObjects.push(m.group);
        items.push({ group: m.group, obj: m.obj, beam: m.beam, role, i, baseY: y });
      });
    });
  }

  function pickUp(data) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || !ensure(char)) return;
    const q = char.side[data.role], d = CHAINS[data.role][q.step];
    if (!d || d.kind !== "fetch" || q.got.includes(data.i)) return;
    q.got.push(data.i);
    q.prog = q.got.length;
    if (typeof playerHero !== "undefined" && playerHero) playerHero.play("pickup");
    const it = items.find(x => x.role === data.role && x.i === data.i);
    if (it) {
      propsGroup.remove(it.group);
      const k = interactiveObjects.indexOf(it.group);
      if (k >= 0) interactiveObjects.splice(k, 1);
      items = items.filter(x => x !== it);
    }
    const n = npcsFor(char.theme)[data.role];
    showPathboundToast(`${n.itemIcon} Found a ${n.item}! (${q.prog}/${d.n})`, q.prog >= d.n ? `That's all of them — bring them back to ${n.name}!` : "Keep looking for the ✨ light beams.", "#fbbf24");
    check();
    after();
  }

  // ---------- QUEST MARKS (❗ / ❓ over heads) ----------
  const markTex = {};
  function markTexture(ch) {
    if (markTex[ch]) return markTex[ch];
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d");
    g.font = "bold 54px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 7; g.strokeStyle = "#422006"; g.strokeText(ch, 32, 35);
    g.fillStyle = ch === "?" ? "#fde047" : "#facc15"; g.fillText(ch, 32, 35);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return (markTex[ch] = tex);
  }
  function setMark(group, ch) {
    let s = group.userData.markSprite;
    if (!ch) { if (s) s.visible = false; return; }
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTexture(ch), transparent: true, depthTest: false }));
      s.scale.set(0.7, 0.7, 1);
      s.renderOrder = 5;
      group.add(s);
      group.userData.markSprite = s;
    }
    if (s.userData.ch !== ch) { s.material.map = markTexture(ch); s.material.needsUpdate = true; s.userData.ch = ch; }
    s.visible = true;
  }
  function markFor(npcData) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char) return null;
    if (npcData.id === "guide") {
      const s = window.Journey && onPath(char) ? Journey.current(acc, char) : null;
      return s && s.kind === "talk" ? "!" : null;
    }
    if (npcData.id === "elder" && window.Onboarding) {
      const o = acc.onboarding;
      const id = o && o.stage === "tutorial" ? (Onboarding.STEPS[o.step] || {}).id : null;
      return id === "walk" || id === "talk" || id === "hatch" ? "!" : null;
    }
    if (!npcData.role) return null;
    const st = status(acc, char, npcData.role);
    return st === "new" ? "!" : st === "ready" ? "?" : null;
  }
  function refreshMarks() {
    if (typeof npcHeroes === "undefined") return;
    npcHeroes.forEach(h => { if (h.group && h.group.userData) setMark(h.group, markFor(h.group.userData)); });
  }
  function minimapIcon(npcData) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!npcData.role || !acc || !char) return null;
    const st = status(acc, char, npcData.role);
    return { icon: st === "new" ? "❗" : st === "ready" ? "❓" : st === "active" ? "💬" : "🙂", pin: st === "new" || st === "ready" };
  }
  function prompt(npcData) {
    const acc = getActiveAccount(), char = getActiveChar();
    const st = acc && char ? status(acc, char, npcData.role) : "locked";
    return `[F] Talk to ${npcData.label}${st === "new" ? " ❗" : st === "ready" ? " ❓" : ""}`;
  }

  // ---------- 🎯 GUIDE ARROW ----------
  let arrow = null, goalCache = null, goalAt = 0;
  const objOfType = (type, pred = () => true) => (typeof interactiveObjects !== "undefined" ? interactiveObjects : []).filter(o => o.userData && o.userData.type === type && pred(o.userData));
  function nearest(list, x, z) {
    let best = null, bd = Infinity;
    list.forEach(p => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  // Which portal in this zone leads toward zone `target` (same Path)?
  function towardZone(target) {
    if (!target || !currentZone || currentZone.id === target.id) return null;
    if (currentZone.path !== target.path) return null;
    const up = target.tier > currentZone.tier;
    const ports = objOfType("portal").filter(o => {
      const z = Zones.ZONES[o.userData.to];
      return z && (up ? z.tier > currentZone.tier && z.tier <= target.tier : z.tier < currentZone.tier && z.tier >= target.tier);
    });
    const p = ports[0];
    if (p) return { x: p.position.x, z: p.position.z, label: Zones.ZONES[p.userData.to].name, portal: true };
    const w = objOfType("waystone")[0];
    return w ? { x: w.position.x, z: w.position.z, label: "Waystone" } : null;
  }
  const pos = o => ({ x: o.position.x, z: o.position.z });

  function tutorialGoal(acc, px, pz) {
    const o = acc.onboarding;
    if (!o) return null;
    const elder = objOfType("npc", d => d.id === "elder")[0];
    if (o.stage === "pathWait") {
      const stone = objOfType("pathstone")[0];
      return stone && (acc.isPlaytest || acc.totalChoresDone >= GAME_DATA.choresToUnlockPath) ? pos(stone) : null;
    }
    if (o.stage !== "tutorial" || !window.Onboarding) return null;
    const id = (Onboarding.STEPS[o.step] || {}).id;
    if ((id === "walk" || id === "talk" || id === "hatch") && elder) return pos(elder);
    if (id === "gather") { const n = objOfType("resource", d => d.label === "Sun Crystal")[0]; return n ? pos(n) : null; }
    if (id === "egg") { const n = objOfType("nest")[0]; return n ? pos(n) : null; }
    if (id === "battle") return nearest(wildCreatures.filter(c => c.alive).map(c => pos(c.mesh)), px, pz);
    return null;
  }

  function journeyGoal(acc, char, px, pz) {
    const s = window.Journey ? Journey.current(acc, char) : null;
    if (!s) return null;
    const hub = tierZone(char.theme, 1);
    const tz = s.tier ? tierZone(char.theme, s.tier) : null;
    switch (s.kind) {
      case "talk": {
        if (currentZone.id !== hub.id) return towardZone(hub);
        const g = objOfType("npc", d => d.id === "guide")[0];
        return g ? Object.assign(pos(g), { npc: true }) : null;
      }
      case "discover": return towardZone(tz);
      case "win": {
        if (currentZone.id !== tz.id) return towardZone(tz);
        return nearest(wildCreatures.filter(c => c.alive && c.mesh.visible !== false).map(c => pos(c.mesh)), px, pz);
      }
      case "guardian": {
        if (currentZone.id !== tz.id) return towardZone(tz);
        const g = objOfType("guardian")[0];
        return g && g.visible !== false ? pos(g) : null;
      }
      case "gather": return nearest(objOfType("resource", d => !(d.nextAvailableAt && Date.now() < d.nextAvailableAt)).map(pos), px, pz);
      case "chest": return nearest(objOfType("chest", d => d.ready && !(d.chest && d.chest.hidden)).map(pos), px, pz);
      case "elite": return nearest(wildCreatures.filter(c => c.alive && c.elite).map(c => pos(c.mesh)), px, pz);
      default: return null;
    }
  }

  function sideGoal(acc, char, px, pz) {
    if (!ensure(char)) return null;
    const ready = ROLES.find(r => status(acc, char, r) === "ready");
    const hub = tierZone(char.theme, 1);
    if (ready) {
      if (currentZone.id !== hub.id) return null;
      const n = objOfType("npc", d => d.role === ready)[0];
      return n ? Object.assign(pos(n), { npc: true }) : null;
    }
    return items.length ? nearest(items.map(it => pos(it.group)), px, pz) : null;
  }

  function computeGoal() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || typeof playerMesh === "undefined" || !playerMesh || !currentZone) return null;
    const px = playerMesh.position.x, pz = playerMesh.position.z;
    if (currentZone.tutorial) return tutorialGoal(acc, px, pz);
    if (!onPath(char) || char.theme !== currentZone.path) return null;
    return journeyGoal(acc, char, px, pz) || sideGoal(acc, char, px, pz);
  }
  function goal() {
    const now = Date.now();
    if (now - goalAt > 400) { goalCache = enabled() ? computeGoal() : null; goalAt = now; }
    return goalCache;
  }

  function enabled() { try { return localStorage.getItem("pathbound_guide_arrow") !== "0"; } catch (_) { return true; } }
  function setEnabled(on) {
    try { localStorage.setItem("pathbound_guide_arrow", on ? "1" : "0"); } catch (_) {}
    goalAt = 0;
    showPathboundToast(on ? "🎯 Guide arrow ON" : "🎯 Guide arrow OFF", on ? "A gold arrow shows where to go next." : "Turn it back on from 📖 Journal → Journey.", "#fbbf24");
    if (window.Journey) Journey.render();
  }

  function ensureArrow() {
    if (arrow && arrow.parent === scene) return arrow;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.6, roughness: 0.4 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 4), mat);
    cone.rotation.x = Math.PI; g.add(cone);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), mat);
    stem.position.y = 0.66; g.add(stem);
    g.visible = false;
    scene.add(g);
    return (arrow = g);
  }

  function minimapMarkers() {
    const out = [];
    const px = playerMesh ? playerMesh.position.x : 0, pz = playerMesh ? playerMesh.position.z : 0;
    items.forEach(it => { if (Math.hypot(it.group.position.x - px, it.group.position.z - pz) < 26) out.push({ kind: "poi", x: it.group.position.x, z: it.group.position.z, icon: "✨" }); });
    const g = goal();
    if (g && !g.npc) out.push({ kind: "poi", x: g.x, z: g.z, icon: "🎯", pin: true });
    return out;
  }

  // ---------- PER FRAME ----------
  let t = 0, markTimer = 0;
  function tick(dt) {
    t += dt;
    items.forEach((it, k) => {
      it.obj.position.y = 0.15 + Math.sin(t * 2.4 + k) * 0.12;
      it.obj.rotation.y += dt * 1.2;
      it.beam.material.opacity = 0.24 + Math.sin(t * 3 + k) * 0.08;
    });
    if (typeof npcHeroes !== "undefined") npcHeroes.forEach(h => {
      const s = h.group.userData.markSprite;
      if (s && s.visible) s.position.y = 2.95 + Math.sin(t * 3) * 0.1;
    });
    markTimer += dt;
    if (markTimer > 1) { markTimer = 0; refreshMarks(); }
    if (typeof scene === "undefined" || !scene) return;
    const a = ensureArrow();
    const g = goal();
    const hidden = document.body.classList.contains("no-hud") || (typeof activeBattle !== "undefined" && activeBattle);
    const far = g && playerMesh && Math.hypot(g.x - playerMesh.position.x, g.z - playerMesh.position.z) > 3.2;
    a.visible = Boolean(g && far && !g.npc && !hidden);
    if (a.visible) {
      const y = typeof heightAt === "function" ? heightAt(g.x, g.z) : 0;
      a.position.set(g.x, y + (g.portal ? 4.6 : 2.6) + Math.sin(t * 3.2) * 0.25, g.z);
      a.rotation.y += dt * 2;
    }
  }

  // ---------- JOURNAL + TRACKER ----------
  function trackerLine(acc, char) {
    if (!ensure(char) || !unlocked(acc, char)) return "";
    const ready = ROLES.find(r => status(acc, char, r) === "ready");
    if (ready) return `<div class="qt-side">📜 Return to <b>${esc(npcsFor(char.theme)[ready].name)}</b> ❓</div>`;
    const act = ROLES.find(r => status(acc, char, r) === "active");
    if (act) {
      const d = questOf(char, act), p = progress(acc, char, act), v = vars(char, act);
      return `<div class="qt-side">📜 ${esc(fill(d.title, v))}${p && p.max > 1 ? ` <span>${p.cur}${p.pct ? "%" : ""}/${p.max}${p.pct ? "%" : ""}</span>` : ""}</div>`;
    }
    const fresh = ROLES.filter(r => status(acc, char, r) === "new").length;
    return fresh ? `<div class="qt-side dim">📜 ${fresh} townsfolk need help (❗ in town)</div>` : "";
  }

  function journalHtml(acc, char) {
    if (!ensure(char)) return "";
    const v0 = vars(char, "helper");
    const rows = ROLES.map(role => {
      const n = npcsFor(char.theme)[role];
      const q = char.side[role];
      const st = status(acc, char, role);
      const chain = CHAINS[role];
      const d = chain[q.step];
      const v = vars(char, role);
      const t = TITLES.find(x => x.id === `sq_${role}`);
      const p = st === "active" || st === "ready" ? progress(acc, char, role) : null;
      const line = st === "done" ? `✔ All done! Title earned: ${t.icon} ${t.title}`
        : st === "locked" ? `Meet ${esc(v0.guide)} first.`
        : st === "new" ? `❗ Has a quest for you — find ${esc(n.name)} in town.`
        : st === "ready" ? `❓ <b>${esc(fill(d.title, v))}</b> — done! Go back for your reward.`
        : `<b>${esc(fill(d.title, v))}</b>${p && p.max > 1 ? ` <span class="jr-prog">${p.cur}${p.pct ? "%" : ""}/${p.max}${p.pct ? "%" : ""}</span>` : ""}<small>${esc(fill(d.hint, v))}</small>`;
      return `<li class="jr-step ${st === "done" ? "done" : st === "active" || st === "ready" ? "now" : "todo"}">
        <span class="jr-mark">${n.icon}</span>
        <div class="jr-text"><b>${esc(n.name)}</b> <small class="sq-count">Quest ${Math.min(q.step + 1, chain.length)}/${chain.length}</small><br>${line}</div>
        <span class="jr-reward">${st === "done" ? "" : d ? rewardText(d.r) : ""}${d && d.final && st !== "done" ? ` • ${t.icon} title` : ""}</span></li>`;
    }).join("");
    return `<div class="jr-chapter sq-chapter"><div class="jr-ch-title">📜 Townsfolk Side Quests</div>
      <ul>${rows}</ul>
      <div class="sq-arrow-row"><small>🎯 Guide arrow points to your next goal.</small>
      <button class="btn-small" onclick="SideQuests.setEnabled(${!enabled()})">🎯 Arrow: ${enabled() ? "ON" : "OFF"}</button></div></div>`;
  }

  // ---------- GM TOOLS ----------
  function gmFinish() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !hasGMPowers(acc) || !ensure(char)) return;
    let n = 0;
    ROLES.forEach(role => {
      const q = char.side[role], d = CHAINS[role][q.step];
      if (!d) return;
      if (!q.active) { q.active = true; q.prog = 0; q.got = []; }
      if (COUNTERS.includes(d.kind)) { q.prog = d.n; q.got = [0, 1, 2]; }
      q.ready = false; n++;
    });
    spawnItems();
    showPathboundToast("📜 Side quests", n ? "Current counters finished — talk to the townsfolk to turn in (map/level steps still need doing)." : "Nothing left.", "#94a3b8");
    check(); after();
  }
  function gmReset() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !hasGMPowers(acc) || !char) return;
    char.side = null;
    ensure(char);
    if (char.spire) char.spire.titles = (char.spire.titles || []).filter(id => !String(id).startsWith("sq_"));
    if (char.spire && String(char.spire.title).startsWith("sq_")) char.spire.title = "";
    spawnItems();
    showPathboundToast("📜 Side quests reset", "All townsfolk quests start over.", "#94a3b8");
    after();
  }

  // Polls ready-state for map/level quests.
  setInterval(() => {
    if (typeof currentUserId === "undefined" || !currentUserId || document.body.classList.contains("no-hud")) return;
    if (typeof activeBattle !== "undefined" && activeBattle) return;
    check();
  }, 2000);

  function reset() { items = []; goalAt = 0; goalCache = null; }

  return {
    reset, NPCS, CHAINS, TITLES, POS, ensure, status, progress, talk, event, check, buildHub, spawnItems, pickUp,
    prompt, minimapIcon, minimapMarkers, refreshMarks, goal, tick, trackerLine, journalHtml, enabled, setEnabled,
    gmFinish, gmReset, items: () => items
  };
})();
