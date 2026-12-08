// Pathbound Explore (Phase 10) — bigger zones with things to find.
//
//  • 📍 Places: every zone has named hidden spots (camps, ruins, shrines, lairs, bones,
//    crystals, wrecks…). Walk close to discover one → coins + XP, once per hero.
//      🔥 Camps: fast travel inside the zone (from the Map or the campfire itself).
//      ⛩️ Shrines: a small daily blessing (treat / orb).
//      🕳️ Lairs: a creature pack with an ⭐ Elite (tier 2+) guards the spot.
//  • 🧭 Fog of war: the minimap and zone map start dark and fill in as you walk.
//    Explored 25 / 50 / 75 / 100 % pays out once per zone.
//  • Region name: standing near a found place shows its name under the minimap.
//
// Save data (per hero, inside char.zones):
//   explored: { zoneId: "N:base64 bits" }, spots: [spotIds], shrines: { spotId: dayKey },
//   exploreRew: { zoneId: 0..4 milestones claimed }
(function () {
  const CELL = 4;          // fog grid cell size (world units)
  const REVEAL = 10;       // reveal radius around the hero
  const FIND = 7;          // walk this close to discover a place
  const REGION = 13;       // show a found place's name inside this distance
  const MILESTONES = [25, 50, 75, 100];

  const KIND_ICON = { camp: "🔥", ruins: "🏛️", stones: "🪨", lookout: "⛰️", shrine: "⛩️", bones: "🦴", wreck: "🛸", crystal: "💎", statue: "🗿", lair: "🕳️" };

  // [kind, name, lore]
  const SPOTS = {
    // ---------- FABLEWOOD ----------
    fw_glade: [
      ["lookout", "Sunny Lookout Hill", "From up here you can see the whole Glade — and the glowing Hollow to the north!"],
      ["stones", "Fairy Ring", "A perfect circle of stones. Fairies dance here when nobody is watching."],
      ["shrine", "Acorn Shrine", "Leave a wish by the giant acorn. The forest is listening."]
    ],
    fw_hollow: [
      ["camp", "Glowworm Camp", "Glowworms light this camp all night long. A cozy spot to rest."],
      ["lair", "Spore Burrow", "Something big lives down there… and it doesn't like visitors!"],
      ["shrine", "Moonpetal Shrine", "Moonpetal flowers bloom here even in the daytime."],
      ["stones", "Toadstool Circle", "The mushrooms here hum a tiny song if you listen closely."],
      ["ruins", "Old Pixie Village", "Tiny doors, tiny windows… the pixies moved out long ago."]
    ],
    fw_pines: [
      ["camp", "Ranger's Rest", "Rangers stop here to share stories by the fire."],
      ["lair", "Bear Den", "Fresh paw prints lead into the den. Be brave!"],
      ["shrine", "Owl Watch Shrine", "The owl statue's eyes seem to follow you around."],
      ["lookout", "Tall Pine Lookout", "The tallest rock in the pines — you can hear the whole forest whisper."],
      ["ruins", "Mossy Watchtower", "An old ranger tower, now covered in soft green moss."]
    ],
    fw_ridge: [
      ["camp", "Last Ember Camp", "The last safe campfire before the dragon's mountain."],
      ["lair", "Drake's Hollow", "Warm air puffs out of this cave. Something is snoring inside."],
      ["shrine", "Phoenix Altar", "A phoenix feather once landed here and never stopped glowing."],
      ["bones", "Dragon Bones", "Bones of an ancient dragon, bigger than a house!"],
      ["lookout", "Smoke Peak", "From the peak you can see lava rivers glowing below."]
    ],
    fw_crown: [
      ["camp", "Canopy Camp", "A camp built high on the roots of the Eldertree."],
      ["lair", "Ancient Roots", "The oldest creatures of the forest sleep among these roots."],
      ["shrine", "Sunbloom Shrine", "Golden flowers turn to face you as you walk by."],
      ["crystal", "Amber Heart", "A giant drop of golden amber with a glowing leaf inside."],
      ["statue", "The Elder Statue", "A statue of the first Fablewood explorer. You're following her footsteps!"]
    ],

    // ---------- STARLIGHT ----------
    sl_plaza: [
      ["lookout", "Launch Tower Deck", "Watch rockets blast off toward the Crystal Moon!"],
      ["wreck", "Crashed Shuttle", "A practice shuttle that missed the landing pad. Oops!"],
      ["shrine", "Star Beacon", "This beacon guides lost explorers home."]
    ],
    sl_moon: [
      ["camp", "Moon Base Camp", "A little dome base with hot cocoa and moon boots."],
      ["lair", "Geode Cave", "Crystals inside the cave sparkle… and something moves between them."],
      ["shrine", "Moonlight Relay", "This old relay still beams messages to the stars."],
      ["crystal", "Giant Moon Crystal", "The biggest crystal on the moon. It rings like a bell when touched!"],
      ["wreck", "Lost Moon Rover", "A rover that got stuck in a crater years ago."]
    ],
    sl_reef: [
      ["camp", "Diver's Bubble Camp", "An air bubble camp where divers catch their breath."],
      ["lair", "Eel Grotto", "Glowing eyes blink from the dark grotto."],
      ["shrine", "Glowing Pearl Shrine", "A pearl the size of a beach ball glows softly here."],
      ["bones", "Star Whale Bones", "A space whale once swam here. Its bones glow at night."],
      ["crystal", "Coral Castle", "Coral grew into the shape of a castle all by itself!"]
    ],
    sl_dread: [
      ["camp", "Escape Pod Camp", "Old escape pods turned into a cozy camp."],
      ["lair", "Engine Room", "The engines are off… so what's making that noise?"],
      ["shrine", "Repair Station", "A friendly repair bot still keeps this station tidy."],
      ["wreck", "Broken Cannon", "A huge space cannon, snapped right in half."],
      ["wreck", "Fallen Satellite", "This satellite fell off the ship and landed here."]
    ],
    sl_horizon: [
      ["camp", "Edge-of-Space Camp", "The last camp before the black hole. Stars swirl overhead."],
      ["lair", "Void Rift", "A crack in space. Strong creatures slip through it."],
      ["shrine", "Starforge Shrine", "New stars are made here, one sparkle at a time."],
      ["crystal", "Singularity Shard", "A crystal that bends light around it. Whoa."],
      ["statue", "Star Keeper Statue", "A statue of the Star Keeper, who mapped the whole galaxy."]
    ],

    // ---------- CITADEL (Dad) ----------
    ct_court: [
      ["lookout", "Rampart Lookout", "The guards watch the whole kingdom from here."],
      ["statue", "Hero's Statue", "A statue of the Citadel's greatest hero."],
      ["shrine", "Oath Stone", "Knights swear their oath of valor on this stone."]
    ],
    ct_bastion: [
      ["camp", "Squire's Camp", "Squires camp here before their first quest."],
      ["lair", "Flooded Crypt", "Water drips in the dark crypt… and armor clanks."],
      ["shrine", "Tide Chapel", "A little chapel the sea never quite covers."],
      ["ruins", "Drowned Gatehouse", "The old bastion gate, half under the water."],
      ["statue", "Sunken Knight Statue", "A knight statue, still standing guard."]
    ],
    ct_frost: [
      ["camp", "Frost Camp", "A warm fire in the middle of the snow."],
      ["lair", "Yeti Cave", "Huge footprints lead into the icy cave."],
      ["shrine", "Frozen Chapel", "Icicles hang like bells from the chapel roof."],
      ["crystal", "Ice Heart", "A crystal of ice that never melts."],
      ["lookout", "Summit Peak", "The top of the Frostspire. The wind howls up here!"]
    ],
    ct_maw: [
      ["camp", "Dragonslayer Camp", "Brave knights rest here before facing the Wyrm."],
      ["lair", "Wyrm Nest", "Eggshells and scorch marks everywhere…"],
      ["shrine", "Ash Altar", "An altar covered in warm grey ash."],
      ["bones", "Wyrm Bones", "The bones of an old wyrm, still warm to touch."],
      ["ruins", "Burnt Keep", "A keep the dragons burned long ago."]
    ],
    ct_throne: [
      ["camp", "Royal Camp", "The king's own camp, with banners and soft pillows."],
      ["lair", "Vault of Ages", "The oldest guardians of the throne live here."],
      ["shrine", "Crown Shrine", "A shrine for the crowns of every past ruler."],
      ["statue", "First King Statue", "The very first king of the Citadel."],
      ["crystal", "Timeless Crystal", "Time seems to slow down near this crystal."]
    ]
  };
  const spotsFor = zone => (SPOTS[zone.id] || []).map(([kind, name, lore], i) => ({ id: `${zone.id}_s${i}`, zoneId: zone.id, kind, name, lore, icon: KIND_ICON[kind] || "📍" }));

  const dayKey = () => (window.Progression ? Progression.dayKey() : new Date().toISOString().slice(0, 10));
  const el = id => document.getElementById(id);

  // ---------- SAVE STATE ----------
  function ensure(char) {
    if (!char || !char.zones) return null;
    const z = char.zones;
    if (!z.explored || typeof z.explored !== "object") z.explored = {};
    if (!Array.isArray(z.spots)) z.spots = Object.values(z.spots || {});
    if (!z.shrines || typeof z.shrines !== "object") z.shrines = {};
    if (!z.exploreRew || typeof z.exploreRew !== "object") z.exploreRew = {};
    return z;
  }

  // ---------- FOG GRID ----------
  const gridCache = {};
  function grid(zone) {
    if (gridCache[zone.id] && gridCache[zone.id].R === zone.radius) return gridCache[zone.id];
    const R = zone.radius, N = Math.ceil((2 * R) / CELL);
    const inside = new Uint8Array(N * N);
    let total = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -R + (i + 0.5) * CELL, z = -R + (j + 0.5) * CELL;
      if (Math.hypot(x, z) < R - 2.5) { inside[j * N + i] = 1; total++; }
    }
    return (gridCache[zone.id] = { R, N, inside, total });
  }
  function decode(str, N) {
    const bits = new Uint8Array(Math.ceil((N * N) / 8));
    if (typeof str !== "string") return bits;
    const [n, b64] = str.split(":");
    if (Number(n) !== N || !b64) return bits; // zone size changed → start over
    try {
      const raw = atob(b64);
      for (let i = 0; i < Math.min(raw.length, bits.length); i++) bits[i] = raw.charCodeAt(i);
    } catch (_) { /* bad data → empty */ }
    return bits;
  }
  function encode(bits, N) {
    let s = "";
    for (let i = 0; i < bits.length; i++) s += String.fromCharCode(bits[i]);
    return `${N}:${btoa(s)}`;
  }
  const getBit = (bits, k) => (bits[k >> 3] >> (k & 7)) & 1;
  const setBit = (bits, k) => { bits[k >> 3] |= 1 << (k & 7); };
  function countRevealed(g, bits) {
    let c = 0;
    for (let k = 0; k < g.N * g.N; k++) if (g.inside[k] && getBit(bits, k)) c++;
    return c;
  }
  function pctOf(count, total) {
    if (!total) return 0;
    // 98% of the cells counts as fully explored (edges hide behind ponds and rocks).
    return Math.min(100, Math.floor((count / (total * 0.98)) * 100));
  }

  // Exploration stats for any zone (map cards).
  function statsFor(char, zone) {
    const z = ensure(char);
    const spots = spotsFor(zone);
    const found = z ? spots.filter(s => z.spots.includes(s.id)).length : 0;
    let pct = 0;
    if (cur && cur.zone.id === zone.id && cur.char === char) pct = pctOf(cur.count, cur.g.total);
    else if (z && z.explored[zone.id]) { const g = grid(zone); pct = pctOf(countRevealed(g, decode(z.explored[zone.id], g.N)), g.total); }
    return { pct, found, total: spots.length, rew: z ? (z.exploreRew[zone.id] || 0) : 0 };
  }

  // ---------- LIVE STATE (current zone) ----------
  let cur = null;   // { zone, char, g, bits, count, dirty, lastSave, spots: [{...spot, x, z, obj}] }

  function flush(force) {
    if (!cur || !cur.dirty) return;
    const z = ensure(cur.char);
    if (!z) return;
    z.explored[cur.zone.id] = encode(cur.bits, cur.g.N);
    cur.dirty = false;
    cur.lastSave = Date.now();
    if (force !== false) Realm.saveMyAccount();
  }

  function beforeRebuild() { flush(); cur = null; hidePill(); }

  // Called by world3d while laying out a zone (before terrain is built).
  function placeSpots(zone, h) {
    const char = getActiveChar();
    const list = spotsFor(zone);
    const placed = [];
    if (!char || zone.tutorial || !list.length) return placed;
    const z = ensure(char);
    const R = zone.radius;
    const base = h.rnd() * 360;
    list.forEach((spot, i) => {
      for (let tries = 0; tries < 80; tries++) {
        const deg = base + (i / list.length) * 360 + (h.rnd() - 0.5) * (tries < 40 ? 40 : 120);
        if (h.nearPortal(deg)) continue;
        const minD = zone.hub ? 29 : R * 0.42;
        const d = minD + h.rnd() * (R - 6 - minD);
        const p = h.ang(deg, d);
        if (!h.free(p.x, p.z, tries < 60 ? 7 : 5)) continue;
        if (tries < 70 && h.farFrom && h.farFrom.some(q => Math.hypot(p.x - q.x, p.z - q.z) < q.r)) continue; // Phase 14
        h.reserve(p.x, p.z, 5.5);
        addFlatPad(p.x, p.z, spot.kind === "lookout" ? 2.5 : 4);
        const obj = buildSetPiece(spot, p.x, p.z, zone, h.rnd);
        // Camps and shrines get a little side trail, so they can be found by following paths.
        if (spot.kind === "camp" || spot.kind === "shrine") {
          const s = h.ang(deg + (h.rnd() - 0.5) * 20, d * 0.35);
          const m = h.ang(deg + (h.rnd() - 0.5) * 26, d * 0.68);
          createTrail([[s.x, s.z], [m.x, m.z], [p.x * (1 - 3.5 / d), p.z * (1 - 3.5 / d)]], 1.6, trailColorFor(zone));
        }
        placed.push({ ...spot, x: p.x, z: p.z, obj, found: z.spots.includes(spot.id) });
        break;
      }
    });
    // Creature packs gather around the wilder places.
    placed.forEach(s => {
      if (s.kind === "camp" || s.kind === "shrine") return;
      const a = Math.atan2(s.z, s.x) + Math.PI + (h.rnd() - 0.5);
      const gx = s.x + Math.cos(a) * 6, gz = s.z + Math.sin(a) * 6;
      const before = wildCreatures.length;
      spawnWildGroup(gx, gz, zone.path, s.kind === "lair" ? 3 : 2, 3, zone.levels);
      if (s.kind === "lair" && !zone.hub && (zone.tier || 1) >= 2) {
        const c = wildCreatures[before];
        if (c && !c.elite) {
          c.elite = true;
          decorateEliteMesh(c.mesh);
          c.mesh.userData.label = `⭐ Elite ${c.template.species}`;
        }
      }
      h.reserve(gx, gz, 3);
    });
    return placed;
  }

  // Called once the zone is fully built.
  function onZoneBuilt(zone, placed) {
    const char = getActiveChar();
    if (!char || !zone || zone.tutorial || !char.zones) { cur = null; hidePill(); if (window.Explore) window.Explore.arriveAt = null; return; }
    const z = ensure(char);
    const g = grid(zone);
    const bits = decode(z.explored[zone.id], g.N);
    cur = { zone, char, g, bits, count: countRevealed(g, bits), dirty: false, lastSave: Date.now(), spots: placed || [], region: null };
    updatePill();
    const want = window.Explore && window.Explore.arriveAt;
    if (want) { window.Explore.arriveAt = null; arriveAtCamp(want); }
  }

  // ---------- SET PIECES ----------
  function stoneHex(zone) {
    return { snow: 0xa8b4c4, ash: 0x44403c, moon: 0x8d91a8, reef: 0x2b5b6b, plating: 0x52525b, grid: 0x475569, tiles: 0x71717a }[(zone.ground || {}).style] || 0x78716c;
  }
  function accentHex(zone) { return (zone.crystal && zone.crystal[0]) || 0xa78bfa; }
  function add(g, mesh, x, y, z) { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; }

  function buildSetPiece(spot, x, z, zone, rnd) {
    const g = new THREE.Group();
    const stone = stdMat(stoneHex(zone), { roughness: 0.9 });
    const acc = accentHex(zone);
    const glowMat = new THREE.MeshStandardMaterial({ color: acc, emissive: acc, emissiveIntensity: 0.8, roughness: 0.3 });
    const colliders = [];
    let interactive = false;
    switch (spot.kind) {
      case "camp": {
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(g, new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stone), Math.cos(a) * 0.75, 0.12, Math.sin(a) * 0.75); }
        const fireMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.2, transparent: true, opacity: 0.9 });
        const flame = add(g, new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 8), fireMat), 0, 0.55, 0);
        flame.castShadow = false;
        const inner = add(g, new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xfde047 })), 0, 0.4, 0);
        inner.castShadow = false;
        animatedProps.push({ type: "flame", mesh: flame, phase: x }, { type: "flame", mesh: inner, phase: z });
        const wood = stdMat(0x6b4423, { roughness: 0.9 });
        [[-1.9, 0.2], [1.9, -0.4]].forEach(([lx, lz]) => { const log = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 2.0, 8), wood), lx, 0.28, lz); log.rotation.z = Math.PI / 2; log.rotation.y = lz; });
        const tent = add(g, new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.2, 4), stdMat(0xd97706, { roughness: 0.8 })), 0, 1.1, -3);
        tent.rotation.y = Math.PI / 4;
        colliders.push([0, 0, 0.9], [0, -3, 1.3]);
        interactive = true;
        break;
      }
      case "ruins": {
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2, h = 1 + rnd() * 2.4;
          const col = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.8, h, 0.8), stone), Math.cos(a) * 3.2, h / 2, Math.sin(a) * 3.2);
          col.rotation.z = (rnd() - 0.5) * 0.2;
          colliders.push([Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0.6]);
        }
        add(g, new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 2), stone), 0, 0.15, 0).rotation.y = 0.4;
        const arch = add(g, new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 0.7), stone), 0, 3.0, -3.2);
        add(g, new THREE.Mesh(new THREE.BoxGeometry(0.7, 3, 0.7), stone), -1.5, 1.5, -3.2);
        add(g, new THREE.Mesh(new THREE.BoxGeometry(0.7, 3, 0.7), stone), 1.5, 1.5, -3.2);
        arch.rotation.z = 0.05;
        break;
      }
      case "stones": {
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2, h = 1.6 + rnd() * 1.2;
          const st = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.45), stone), Math.cos(a) * 3, h / 2, Math.sin(a) * 3);
          st.rotation.y = -a;
          const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.5), new THREE.MeshBasicMaterial({ color: acc, side: THREE.DoubleSide }));
          rune.position.set(Math.cos(a) * 2.76, h * 0.6, Math.sin(a) * 2.76); rune.rotation.y = -a + Math.PI / 2; g.add(rune);
          colliders.push([Math.cos(a) * 3, Math.sin(a) * 3, 0.5]);
        }
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.7, 32), new THREE.MeshBasicMaterial({ color: acc, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
        break;
      }
      case "lookout": {
        const rock = add(g, new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), stone), 0, 1.0, 0);
        rock.scale.set(1.2, 0.85, 1.1);
        add(g, new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 0), stone), 2.2, 0.5, 1.2);
        const pole = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), stdMat(0xe5e7eb)), 0, 4.0, 0);
        const flag = add(g, new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ color: acc, side: THREE.DoubleSide })), 0.56, 4.9, 0);
        animatedProps.push({ type: "bob", mesh: flag, baseY: 4.9, phase: x });
        pole.castShadow = false;
        colliders.push([0, 0, 2.6], [2.2, 1.2, 1.1]);
        break;
      }
      case "shrine": {
        add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.35, 8), stone), 0, 0.17, 0);
        add(g, new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 0.6), stone), 0, 1.45, 0);
        const gem = add(g, new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMat), 0, 3.1, 0);
        gem.castShadow = false;
        animatedProps.push({ type: "float", mesh: gem, baseY: 3.1, phase: z });
        [-1, 1].forEach(s => add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.2, 6), stone), s * 1.1, 0.6, 0.6));
        colliders.push([0, 0, 0.8]);
        interactive = true;
        break;
      }
      case "bones": {
        const bone = stdMat(0xe7e0cf, { roughness: 0.7 });
        for (let i = 0; i < 5; i++) {
          const rib = add(g, new THREE.Mesh(new THREE.TorusGeometry(1.8 - i * 0.12, 0.13, 6, 16, Math.PI), bone), -2.4 + i * 1.2, 0, 0);
          rib.rotation.y = Math.PI / 2;
        }
        const spine = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 6.4, 6), bone), 0, 1.75, 0);
        spine.rotation.z = Math.PI / 2;
        const skull = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), bone), 4.1, 0.75, 0);
        skull.scale.set(1.4, 0.85, 1);
        colliders.push([4.1, 0, 1.0]);
        break;
      }
      case "wreck": {
        const hull = stdMat(0x94a3b8, { metalness: 0.6, roughness: 0.4 });
        const body = add(g, new THREE.Mesh(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(1.1, 3.2, 6, 12) : new THREE.CylinderGeometry(1.1, 1.1, 4.4, 12), hull), 0, 0.9, 0);
        body.rotation.z = Math.PI / 2 - 0.25; body.rotation.y = 0.3;
        const fin = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 1.4), stdMat(0xef4444)), -2.2, 1.6, -0.6);
        fin.rotation.x = 0.4;
        const light = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), glowMat), 1.6, 1.8, 0.4);
        light.castShadow = false;
        animatedProps.push({ type: "glow", mat: glowMat, phase: x });
        for (let i = 0; i < 4; i++) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.4), hull), (rnd() - 0.5) * 5, 0.1, (rnd() - 0.5) * 4).rotation.y = rnd() * 3;
        colliders.push([0, 0, 2.0]);
        break;
      }
      case "crystal": {
        for (let i = 0; i < 6; i++) {
          const h = i === 0 ? 4.6 : 1.6 + rnd() * 1.8;
          const a = i / 5 * Math.PI * 2, d = i === 0 ? 0 : 1.3;
          const c = add(g, new THREE.Mesh(new THREE.ConeGeometry(i === 0 ? 0.9 : 0.45, h, 6), glowMat), Math.cos(a) * d, h / 2, Math.sin(a) * d);
          c.rotation.z = i === 0 ? 0 : Math.cos(a) * 0.35; c.rotation.x = i === 0 ? 0 : Math.sin(a) * 0.35;
          c.castShadow = false;
        }
        animatedProps.push({ type: "glow", mat: glowMat, phase: z });
        colliders.push([0, 0, 1.6]);
        break;
      }
      case "statue": {
        add(g, new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 2), stone), 0, 0.45, 0);
        const marble = stdMat(0xd6d3d1, { roughness: 0.6 });
        add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 2, 8), marble), 0, 1.9, 0);
        add(g, new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), marble), 0, 3.2, 0);
        const arm = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.3, 6), marble), 0.55, 2.9, 0);
        arm.rotation.z = -0.6;
        const sword = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.06), stdMat(0xfacc15, { metalness: 0.7, roughness: 0.3 })), 1.0, 3.9, 0);
        sword.rotation.z = -0.2;
        colliders.push([0, 0, 1.2]);
        break;
      }
      case "lair": {
        const mound = add(g, new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), stone), 0, 0, 0);
        mound.scale.set(1.2, 0.9, 1);
        const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.2, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.DoubleSide }));
        mouth.position.set(0, 0.02, 2.75); g.add(mouth);
        const eyes = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        [-0.25, 0.25].forEach(ex => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), eyes); e.position.set(ex, 0.6, 2.8); g.add(e); });
        colliders.push([0, 0, 3.1]);
        break;
      }
    }
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z); // face the zone center
    g.userData = interactive ? { type: spot.kind, spotId: spot.id, label: spot.name } : {};
    g.userData.cull = true;
    propsGroup.add(g);
    if (interactive) interactiveObjects.push(g);
    const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
    colliders.forEach(([cx, cz, r]) => addCollider(x + cx * c + cz * s, z - cx * s + cz * c, r));
    return g;
  }

  // ---------- TICK (from the game loop) ----------
  function tick(px, pz) {
    if (!cur) return;
    const { g, bits } = cur;
    const R = g.R, N = g.N;
    const i0 = Math.max(0, Math.floor((px - REVEAL + R) / CELL)), i1 = Math.min(N - 1, Math.floor((px + REVEAL + R) / CELL));
    const j0 = Math.max(0, Math.floor((pz - REVEAL + R) / CELL)), j1 = Math.min(N - 1, Math.floor((pz + REVEAL + R) / CELL));
    let added = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i;
      if (getBit(bits, k)) continue;
      const cx = -R + (i + 0.5) * CELL, cz = -R + (j + 0.5) * CELL;
      if (Math.hypot(cx - px, cz - pz) > REVEAL) continue;
      setBit(bits, k);
      if (g.inside[k]) added++;
    }
    if (added) {
      cur.count += added;
      cur.dirty = true;
      checkMilestones();
    }
    // Discover places.
    let region = null, regionD = REGION;
    cur.spots.forEach(s => {
      const d = Math.hypot(s.x - px, s.z - pz);
      if (!s.found && d < FIND) discoverSpot(s);
      if (s.found && d < regionD) { region = s; regionD = d; }
    });
    if (region !== cur.region) { cur.region = region; updatePill(); }
    else if (added) updatePill();
    if (cur.dirty && Date.now() - cur.lastSave > 15000) flush();
  }

  function rewardText(parts) { return parts.filter(Boolean).join(" • "); }

  function discoverSpot(s) {
    const acc = getActiveAccount(), char = cur.char, z = ensure(char);
    if (!acc || !z || z.spots.includes(s.id)) { s.found = true; return; }
    s.found = true;
    z.spots.push(s.id);
    const t = cur.zone.tier || 1;
    const coins = 15 + 10 * t, xp = 25 * t;
    acc.coins += coins;
    Progression.grantCharXp(acc, char, xp, `Found ${s.name}`);
    const extra = s.kind === "camp" ? " • 🔥 Fast travel unlocked here" : s.kind === "shrine" ? " • ⛩️ Visit daily for a blessing" : "";
    showPathboundToast(`📍 Discovered: ${s.name}`, `${s.lore} 🪙 +${coins} • +${xp} XP${extra}`, "#34d399");
    if (window.Journey) Journey.event("spot", { zoneId: cur.zone.id });
    cur.dirty = true;
    flush();
    saveState();
    renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  }

  function checkMilestones() {
    const z = ensure(cur.char), acc = getActiveAccount();
    if (!z || !acc) return;
    const pct = pctOf(cur.count, cur.g.total);
    let got = z.exploreRew[cur.zone.id] || 0;
    const t = cur.zone.tier || 1;
    let changed = false;
    while (got < MILESTONES.length && pct >= MILESTONES[got]) {
      const m = MILESTONES[got];
      got++;
      changed = true;
      let coins, parts;
      if (m === 25) { coins = 10 + 10 * t; parts = [`🪙 +${coins}`]; }
      else if (m === 50) { coins = 20 + 15 * t; acc.petTreats += 1; parts = [`🪙 +${coins}`, "🍖 +1 Treat"]; }
      else if (m === 75) { coins = 30 + 20 * t; acc.captureOrbs += 1; parts = [`🪙 +${coins}`, "🔮 +1 Orb"]; }
      else {
        coins = 50 + 50 * t; acc.starShards += 1; acc.captureOrbs += 1;
        Progression.grantCharXp(acc, cur.char, 60 * t, `Explored all of ${cur.zone.name}`);
        parts = [`🪙 +${coins}`, "✨ +1 Star Shard", "🔮 +1 Orb", `+${60 * t} XP`];
        window.pushRealmChat("Explorer", `${cur.char.name} explored every corner of ${cur.zone.name}! 🗺️`);
      }
      acc.coins += coins;
      showPathboundToast(m === 100 ? `🗺️ ${cur.zone.name} fully explored!` : `🧭 ${m}% of ${cur.zone.name} explored`, rewardText(parts), "#38bdf8");
    }
    if (changed) {
      z.exploreRew[cur.zone.id] = got;
      cur.dirty = true;
      flush();
      saveState();
      renderHUD();
    }
  }

  // ---------- CAMPS & SHRINES ----------
  function promptFor(data) {
    if (data.type === "camp") return `[F] ${data.label} — 🔥 rest & fast travel`;
    if (data.type === "shrine") {
      const z = ensure(getActiveChar());
      return z && z.shrines[data.spotId] === dayKey() ? `${data.label} (blessed today — come back tomorrow)` : `[F] Pray at ${data.label} ⛩️`;
    }
    return "";
  }
  function interact(data) {
    if (data.type === "camp") {
      showPathboundToast(`🔥 ${data.label}`, "You rest by the fire. Pick a camp on the map to fast travel.", "#fb923c");
      el("modal-map").classList.remove("hidden");
      if (window.onModalOpened) window.onModalOpened("modal-map");
      return;
    }
    if (data.type === "shrine") {
      const acc = getActiveAccount(), char = getActiveChar(), z = ensure(char);
      if (!acc || !z) return;
      if (z.shrines[data.spotId] === dayKey()) return showPathboundToast(`⛩️ ${data.label}`, "Already blessed today. Come back tomorrow!", "#94a3b8");
      z.shrines[data.spotId] = dayKey();
      const t = (cur && cur.zone.tier) || 1;
      const orb = Number(dayKey().slice(-2)) % 2 === 0;
      if (orb) acc.captureOrbs += 1; else acc.petTreats += 1;
      const coins = 5 + 5 * t;
      acc.coins += coins;
      showPathboundToast(`⛩️ Blessing from ${data.label}`, `${orb ? "🔮 +1 Capture Orb" : "🍖 +1 Pet Treat"} • 🪙 +${coins}`, "#a78bfa");
      saveState();
      renderHUD();
      if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    }
  }

  // Fast travel inside the current zone (to a found camp, or the Waystone).
  function warp(spotId) {
    if (!cur || !playerMesh) return;
    let tx = 2.8, tz = 1.8;
    if (spotId !== "waystone") {
      const s = cur.spots.find(q => q.id === spotId);
      if (!s || !s.found) return;
      const d = Math.hypot(s.x, s.z) || 1;
      tx = s.x - (s.x / d) * 4.5; tz = s.z - (s.z / d) * 4.5;
    }
    el("modal-map").classList.add("hidden");
    const fade = el("zone-fade");
    if (fade) fade.classList.add("on");
    setTimeout(() => {
      placePlayer(tx, tz);
      if (fade) fade.classList.remove("on");
    }, 380);
  }
  function placePlayer(tx, tz) {
    playerMesh.position.set(tx, heightAt(tx, tz), tz);
    const yaw = Math.atan2(-tx, -tz);
    playerYaw = yaw; cameraYaw = yaw; playerMesh.rotation.y = yaw;
    if (petGroup) petGroup.position.set(tx - Math.sin(yaw) * 1.4, heightAt(tx, tz), tz - Math.cos(yaw) * 1.4);
    if (window.setBattleCooldown) window.setBattleCooldown(2500);
  }
  // Phase 13: arriving in another zone at one of its camps (World Map → 🔥 camp button).
  function arriveAtCamp(spotId) {
    const s = cur && cur.spots.find(q => q.id === spotId && q.found);
    if (!s || !playerMesh) return false;
    const d = Math.hypot(s.x, s.z) || 1;
    placePlayer(s.x - (s.x / d) * 4.5, s.z - (s.z / d) * 4.5);
    return true;
  }

  // ---------- HUD PILL ----------
  function hidePill() { const p = el("explore-pill"); if (p) p.classList.add("hidden"); }
  function updatePill() {
    const p = el("explore-pill");
    if (!p || !cur) return hidePill();
    const st = { pct: pctOf(cur.count, cur.g.total), found: cur.spots.filter(s => s.found).length, total: cur.spots.length };
    p.innerHTML = `<span>🧭 ${st.pct}%</span>${st.total ? `<span>📍 ${st.found}/${st.total}</span>` : ""}${cur.region ? `<div class="ep-region">${cur.region.icon} ${escapeHtml(cur.region.name)}</div>` : ""}`;
    p.classList.remove("hidden");
  }

  // ---------- MINIMAP & ZONE MAP ----------
  // Dark squares over every cell you haven't walked near yet.
  function drawFog(ctx, P, scale, view) {
    if (!cur) return;
    const { g, bits } = cur;
    const R = g.R, N = g.N, sz = CELL * scale + 0.6;
    ctx.fillStyle = "rgba(2,6,23,0.72)";
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (getBit(bits, k)) continue;
      const x = -R + i * CELL, z = -R + j * CELL;
      if (view && (Math.abs(x + CELL / 2 - view.x) > view.r + CELL || Math.abs(z + CELL / 2 - view.z) > view.r + CELL)) continue;
      const [sx, sy] = P(x, z);
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  function minimapMarkers(px, pz) {
    if (!cur) return [];
    return cur.spots.filter(s => s.found || Math.hypot(s.x - px, s.z - pz) < 16)
      .map(s => ({ kind: "poi", x: s.x, z: s.z, icon: s.found ? s.icon : "❔" }));
  }

  function zoneMapHtml(acc, char, zone) {
    if (!cur || cur.zone.id !== zone.id) return "";
    const st = statsFor(char, zone);
    const next = MILESTONES[st.rew];
    const z = ensure(char);
    const chips = cur.spots.map(s => {
      if (!s.found) return `<div class="zm-spot unknown">❔ <i>Undiscovered place</i></div>`;
      const shrine = s.kind === "shrine" ? (z.shrines[s.id] === dayKey() ? " <small>✅ blessed today</small>" : " <small>⛩️ blessing ready</small>") : "";
      const go = s.kind === "camp" ? `<button class="btn-small" onclick="Explore.warp('${s.id}')">🔥 Go</button>` : "";
      return `<div class="zm-spot" title="${escapeHtml(s.lore)}"><span>${s.icon} <b>${escapeHtml(s.name)}</b>${shrine}</span>${go}</div>`;
    }).join("");
    return `<div class="zone-map">
      <canvas id="zone-map-canvas" width="300" height="300"></canvas>
      <div class="zm-side">
        <div class="zm-title">${zone.icon} ${escapeHtml(zone.name)}</div>
        <div class="zm-bar"><div style="width:${st.pct}%"></div><span>🧭 Explored ${st.pct}%</span></div>
        <div class="zm-next">${next ? `Next reward at ${next}%` : "🗺️ Fully explored — nice work, explorer!"}</div>
        <div class="zm-spot"><span>✨ <b>Waystone</b></span><button class="btn-small" onclick="Explore.warp('waystone')">✨ Go</button></div>
        ${chips}
        <div class="zm-hint">Walk into the dark parts of the map to explore. 🔥 Camps you find become fast-travel points — even from other zones (see the zone cards below).</div>
      </div>
    </div>`;
  }

  function drawZoneMap() {
    const canvas = el("zone-map-canvas");
    if (!canvas || !cur) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, R = cur.g.R;
    const scale = (W / 2 - 6) / (R + 1);
    const P = (x, z) => [W / 2 + x * scale, H / 2 + z * scale];
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R * scale, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#" + ((cur.zone.sky || 0x335533) >>> 0).toString(16).padStart(6, "0");
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(0, 0, W, H);
    // trails
    ctx.strokeStyle = "rgba(253,230,138,0.55)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    (typeof trailSegments !== "undefined" ? trailSegments : []).forEach(s => {
      const [ax, ay] = P(s.ax, s.az), [bx, by] = P(s.bx, s.bz);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    });
    drawFog(ctx, P, scale);
    ctx.font = "16px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    (typeof zoneMarkers !== "undefined" ? zoneMarkers : []).forEach(m => {
      if (m.hidden) return; // hidden chests stay secret
      const [x, y] = P(m.x, m.z); ctx.globalAlpha = m.dim ? 0.4 : 1; ctx.fillText(m.icon, x, y); ctx.globalAlpha = 1;
    });
    cur.spots.filter(s => s.found).forEach(s => {
      const [x, y] = P(s.x, s.z);
      ctx.fillText(s.icon, x, y);
      ctx.font = "bold 10px sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "rgba(0,0,0,0.7)"; ctx.lineWidth = 3;
      ctx.strokeText(s.name, x, y + 14); ctx.fillText(s.name, x, y + 14);
      ctx.font = "16px sans-serif";
    });
    if (playerMesh) {
      const [px, py] = P(playerMesh.position.x, playerMesh.position.z);
      ctx.translate(px, py); ctx.rotate(-playerYaw);
      ctx.fillStyle = "#fde047"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(6, -6); ctx.lineTo(0, -2); ctx.lineTo(-6, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(250,204,21,0.8)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#fde047"; ctx.font = "bold 13px sans-serif"; ctx.fillText("N", W / 2, 10);
  }

  // ---------- GM ----------
  function gmRevealZone() {
    if (!cur) return showPathboundToast("🗺️ Reveal", "Not in an explorable zone.", "#94a3b8");
    const z = ensure(cur.char);
    for (let k = 0; k < cur.g.N * cur.g.N; k++) setBit(cur.bits, k);
    cur.count = cur.g.total;
    cur.spots.forEach(s => { s.found = true; if (!z.spots.includes(s.id)) z.spots.push(s.id); });
    z.exploreRew[cur.zone.id] = MILESTONES.length; // a fix-it tool, so no rewards
    cur.dirty = true;
    flush();
    updatePill();
    showPathboundToast("🗺️ Zone revealed", `${cur.zone.name}: map + places filled in (no rewards).`, "#94a3b8");
  }

  window.addEventListener("beforeunload", () => flush());
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  window.Explore = {
    SPOTS, spotsFor, ensure, statsFor, placeSpots, onZoneBuilt, beforeRebuild, tick, flush,
    promptFor, interact, warp, arriveAtCamp, drawFog, minimapMarkers, zoneMapHtml, drawZoneMap, gmRevealZone,
    current: () => cur,
    arriveAt: null
  };
})();
