// Pathbound Travel (Phase 13) — getting around the bigger zones.
//  • 🏃 Sprint: hold Shift (or tap 🏃 on a tablet) to run faster. Uses Stamina,
//    which refills on its own a moment after you stop sprinting.
//  • 🐎 Mounts: from hero Lvl 5 every hero gets their Path's mount for free
//    (Fablewood 🐺 Trail Wolf, Starlight 🌌 Star Manta, Citadel 🦖 War Raptor).
//    More mounts in the 🏪 Shop. Press R (or tap 🐎) to ride / hop off.
//    Riding is much faster than running and needs no Stamina.
//  • 🔥 Camp travel: camps you've found in OTHER zones of your Path appear on the
//    World Map with "🔥 Go" — travel straight to that zone's campfire.
// Save: acc.mounts = [bought ids] (account-wide), char.mount = chosen id,
//       char.mountIntro = true once the "mount ready" toast has shown.
(function () {
  const UNLOCK_LEVEL = 5;
  const SPRINT = { mult: 1.45, drain: 13, regen: 24, delay: 0.7, restart: 25 }; // stamina is 0–100
  const RIDE_MULT = 1.7;

  // shift (Phase 14) = slide the mount back so the hero sits further forward (Stego: in front of the plates).
  // h = model size (height, or length for long bodies), seat = fallback hip height
  // (the real seat is measured from the model's back once it loads), len = body length (pet trails behind).
  const MOUNTS = {
    wolf:   { name: "Trail Wolf",    icon: "🐺", path: "fablewood", cost: 800,  model: "animal_wolf",       h: 1.9,  seat: 1.05, len: 1.9,
              blurb: "A loyal forest wolf. Fablewood heroes get one free at Lvl 5." },
    manta:  { name: "Star Manta",    icon: "🌌", path: "starlight", cost: 800,  model: "sea_manta",         h: 2.0,  seat: 0.75, len: 1.6, float: 0.4, noPic: true,
              desat: 0.5, tint: 0xc4b5fd, glow: [0x6d28d9, 0.25],
              blurb: "Glides through starlight just above the ground. Starlight heroes get one free at Lvl 5." },
    raptor: { name: "War Raptor",    icon: "🦖", path: "citadel",   cost: 800,  model: "dino_velociraptor", h: 2.1,  seat: 1.0,  len: 2.2,
              recolor: { LightBrown: 0x94a3b8, Brown: 0x475569 },
              blurb: "A swift armored raptor. Citadel heroes get one free at Lvl 5." },
    husky:  { name: "Snow Husky",    icon: "🐕", cost: 600,  model: "animal_husky",     h: 1.85, seat: 1.0,  len: 1.8, blurb: "Fluffy, fast and always happy to see you." },
    fox:    { name: "Blaze Fox",     icon: "🦊", cost: 600,  model: "animal_fox",       h: 1.8,  seat: 0.95, len: 1.8, glow: [0x7c2d12, 0.15], blurb: "A big orange fox with a fiery tail." },
    shiba:  { name: "Sunny Shiba",   icon: "🐶", cost: 900,  model: "animal_shibainu",  h: 1.75, seat: 0.95, len: 1.7, blurb: "A happy, bouncy pup who loves long runs." },
    trike:  { name: "Triceratops",   icon: "🦕", cost: 1200, model: "dino_triceratops", h: 2.7,  seat: 1.0,  len: 2.4,
              recolor: { LightBrown: 0xfde68a, Brown: 0xb45309, Purple: 0x0ea5e9 }, blurb: "Three horns, zero worries." },
    stego:  { name: "Plated Stego",  icon: "🦕", cost: 1200, model: "dino_stegosaurus", h: 2.4,  seat: 1.0,  len: 2.4, shift: 0.8, seatX: 0.24,
              recolor: { Purple: 0x84cc16, LightBrown: 0xfacc15, Brown: 0xea580c }, blurb: "A gentle giant with a spiky back. Hold on tight!" }
  };
  const PATH_MOUNT = { fablewood: "wolf", starlight: "manta", citadel: "raptor" };
  const speciesOf = id => `Mount: ${MOUNTS[id].name}`;

  // Register each mount as a creature "species" so the shared model loader can build it.
  if (window.Creatures) {
    Object.entries(MOUNTS).forEach(([id, m]) => {
      const spec = { model: m.model, h: m.h };
      ["recolor", "glow", "desat", "tint", "float"].forEach(k => { if (m[k] != null) spec[k] = m[k]; });
      Creatures.SPECIES[speciesOf(id)] = spec;
    });
  }

  const el = id => document.getElementById(id);
  const toast = (t, b, c) => { if (typeof showPathboundToast === "function") showPathboundToast(t, b, c); };

  // ---------- OWNERSHIP ----------
  function ensure(acc) {
    if (acc && !Array.isArray(acc.mounts)) acc.mounts = Object.values(acc.mounts || {});
    return acc ? acc.mounts : [];
  }
  function gm(acc) { return typeof hasGMPowers === "function" && hasGMPowers(acc); }
  function owns(acc, char, id) {
    if (!MOUNTS[id]) return false;
    if (gm(acc)) return true;
    if (char && MOUNTS[id].path && MOUNTS[id].path === char.theme) return true;
    return ensure(acc).includes(id);
  }
  function levelOk(acc, char) { return gm(acc) || Boolean(char && (char.level || 1) >= UNLOCK_LEVEL); }
  function chosen(acc, char) {
    if (!char) return null;
    if (char.mount && owns(acc, char, char.mount)) return char.mount;
    const free = PATH_MOUNT[char.theme];
    if (free) return free;
    return Object.keys(MOUNTS).find(id => owns(acc, char, id)) || null;
  }
  function zoneOk() { return typeof currentZone !== "undefined" && currentZone && !currentZone.tutorial; }
  function canRide(acc, char) { return Boolean(acc && char && zoneOk() && levelOk(acc, char) && chosen(acc, char)); }

  // ---------- STATE (this device only) ----------
  let riding = null;        // { id, root }
  let stamina = 100, sinceSprint = 99, winded = false, sprintTap = false, sprintingNow = false;
  let introChecked = 0;

  function isRiding() { return Boolean(riding); }

  // ---------- MOUNT / DISMOUNT ----------
  function mount(quiet, force) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (riding || typeof playerMesh === "undefined" || !playerMesh || !playerHero) return false;
    if (!acc || !char) return false;
    if (!zoneOk()) { if (!quiet) toast("🐎 Not here", "Mounts can't come into the Hatchling Meadow. Finish the tutorial first!", "#f87171"); return false; }
    if (!levelOk(acc, char)) { if (!quiet) toast("🐎 Mounts unlock at Lvl " + UNLOCK_LEVEL, `Reach hero Lvl ${UNLOCK_LEVEL} to get your first mount.`, "#f87171"); return false; }
    const id = chosen(acc, char);
    if (!id) return false;
    if (!force && document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)")) return false;
    const m = MOUNTS[id];
    const ride = { id, root: null, pop: 0 };
    const root = Creatures.create(speciesOf(id), {
      autoPrune: false, fallback: () => fallbackMesh(m),
      onReady: h => { if (riding === ride) seatOn(ride, h); }
    });
    ride.root = root;
    root.userData = { mountId: id };
    root.scale.setScalar(0.25);
    root.position.z = -(m.shift || 0);
    playerMesh.add(root);
    riding = ride;
    playerHero.setRiding(true, m.seat);
    if (root.creatureHandle && root.creatureHandle.ready) seatOn(ride, root.creatureHandle);
    sprintTap = false;
    updateButtons();
    return true;
  }

  // Measure the top of the mount's back (straight down through its middle) and sit there.
  const ray = new THREE.Raycaster();
  function seatOn(ride, handle) {
    const root = ride.root;
    if (!root || !handle || !handle.model) return;
    const saved = root.scale.x;
    root.scale.setScalar(1);
    root.updateMatrixWorld(true);
    let best = null;
    const md = MOUNTS[ride.id] || {};
    const sh = md.shift || 0;
    // seatX: measure beside the spine (the Stego's plates run straight down the middle)
    const xs = md.seatX ? [-md.seatX, md.seatX] : [0];
    xs.forEach(dx => [-0.15, 0, 0.15].forEach(dz => {
      const from = root.localToWorld(new THREE.Vector3(dx, 8, dz + sh));
      ray.set(from, new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(handle.model, true)[0];
      if (hit) { const y = root.worldToLocal(hit.point.clone()).y; if (best == null || y > best) best = y; }
    }));
    root.scale.setScalar(saved);
    root.updateMatrixWorld(true);
    if (best != null && best > 0.3 && best < 3.5) {
      ride.seat = best - 0.06;
      if (typeof playerHero !== "undefined" && playerHero && playerHero.riding) playerHero.setRiding(true, ride.seat);
    }
  }

  function dismount() {
    if (!riding) return false;
    const { root } = riding;
    if (root.parent) root.parent.remove(root);
    Creatures.dispose(root);
    riding = null;
    if (typeof playerHero !== "undefined" && playerHero) playerHero.setRiding(false);
    updateButtons();
    return true;
  }

  function toggle() {
    if (riding) return dismount();
    return mount(false);
  }

  // Shown for a moment while the model loads (or if it can't load).
  function fallbackMesh(m) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.8 }));
    body.scale.set(0.9, 0.7, 1.5);
    body.position.y = m.seat * 0.7;
    g.add(body);
    return g;
  }

  // ---------- SPEED (called every frame by world3d's updatePlayer) ----------
  // Returns the multiplier on top of run speed. moving = the player is pushing a direction at run speed.
  function speedMult(dt, moving) {
    if (riding) {
      sprintingNow = false;
      regen(dt);
      return RIDE_MULT;
    }
    const want = Boolean((typeof keysPressed !== "undefined" && keysPressed["shift"]) || sprintTap);
    if (winded && stamina >= SPRINT.restart) winded = false;
    sprintingNow = want && moving && !winded && stamina > 0;
    if (sprintingNow) {
      stamina = Math.max(0, stamina - SPRINT.drain * dt);
      sinceSprint = 0;
      if (stamina <= 0) {
        winded = true;
        sprintTap = false;
        updateButtons();
      }
      return SPRINT.mult;
    }
    regen(dt);
    return 1;
  }
  function regen(dt) {
    sinceSprint += dt;
    if (sinceSprint >= SPRINT.delay) stamina = Math.min(100, stamina + SPRINT.regen * dt);
  }

  // ---------- PER-FRAME (visuals) ----------
  let barShown = false;
  function tick(dt, moveSpeed) {
    if (riding) {
      const r = riding;
      if (r.pop < 1) { r.pop = Math.min(1, r.pop + dt * 5); const k = 0.25 + 0.75 * (1 - Math.pow(1 - r.pop, 3)); r.root.scale.setScalar(k); }
      Creatures.setMoving(r.root, Math.min(1.5, (moveSpeed || 0) / 5.4));
    }
    // Stamina bar
    const bar = el("stamina-bar");
    if (bar) {
      const show = !riding && (stamina < 99.5 || sprintingNow);
      if (show !== barShown) { bar.classList.toggle("hidden", !show); barShown = show; }
      if (show) {
        const fill = bar.firstElementChild;
        if (fill) fill.style.width = `${stamina.toFixed(1)}%`;
        bar.classList.toggle("winded", winded);
      }
    }
    // Once in a while: show/hide the 🐎 button and announce a new mount.
    introChecked += dt;
    if (introChecked > 1) { introChecked = 0; checkIntro(); updateButtons(); }
  }

  function checkIntro() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || char.mountIntro || !zoneOk() || !levelOk(acc, char)) return;
    const id = chosen(acc, char);
    if (!id) return;
    char.mountIntro = true;
    if (typeof saveState === "function") saveState();
    const m = MOUNTS[id];
    toast(`${m.icon} Your ${m.name} is ready!`, "Press R (or tap 🐎) to ride — mounts are super fast. More mounts in the 🏪 Shop!", "#facc15");
  }

  // ---------- BUTTONS ----------
  function updateButtons() {
    const acc = typeof getActiveAccount === "function" ? getActiveAccount() : null;
    const char = typeof getActiveChar === "function" ? getActiveChar() : null;
    const rideBtn = el("btn-touch-mount");
    if (rideBtn) {
      const show = Boolean(riding) || canRide(acc, char);
      rideBtn.classList.toggle("hidden", !show);
      rideBtn.classList.toggle("on", Boolean(riding));
      rideBtn.textContent = riding ? "⬇️" : "🐎";
      rideBtn.title = riding ? "Hop off (R)" : "Ride your mount (R)";
    }
    const sprintBtn = el("btn-touch-sprint");
    if (sprintBtn) {
      sprintBtn.classList.toggle("hidden", Boolean(riding));
      sprintBtn.classList.toggle("on", sprintTap);
    }
  }

  function setupInput() {
    window.addEventListener("keydown", e => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.repeat) return;
      if (e.key.toLowerCase() === "r" && !(e.ctrlKey || e.metaKey || e.altKey)) {
        if (document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)")) return;
        if (typeof playerMesh === "undefined" || !playerMesh) return;
        toggle();
      }
    });
    const rideBtn = el("btn-touch-mount");
    if (rideBtn) rideBtn.addEventListener("click", () => toggle());
    const sprintBtn = el("btn-touch-sprint");
    if (sprintBtn) sprintBtn.addEventListener("click", () => {
      if (winded) { toast("😮‍💨 Out of breath", "Wait a moment for your Stamina to come back.", "#fb923c"); return; }
      sprintTap = !sprintTap;
      updateButtons();
    });
    // Battles (wild, Guardian and Spire) always start on foot.
    const startBattle = window.startWildBattle;
    if (typeof startBattle === "function") {
      window.startWildBattle = function () { dismount(); return startBattle.apply(this, arguments); };
    }
  }

  // Called by world3d whenever a zone finishes building (also on hero switch / sign-in).
  function onZoneBuilt() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (riding && (!canRide(acc, char) || chosen(acc, char) !== riding.id)) dismount();
    stamina = 100; winded = false; sprintTap = false;
    updateButtons();
  }

  // ---------- SHOP ----------
  function shopHtml(acc, char) {
    ensure(acc);
    const lvl = levelOk(acc, char);
    const pick = chosen(acc, char);
    const cards = Object.entries(MOUNTS).map(([id, m]) => {
      const has = owns(acc, char, id);
      const free = m.path && m.path === char.theme;
      const pic = (!m.noPic && window.Creatures && Creatures.portraitHtml(speciesOf(id), m.icon, m.name)) || `<span style="font-size:2rem;">${m.icon}</span>`;
      let btn;
      if (!has) btn = `<button class="btn-action" onclick="Travel.buy('${id}')">Buy (${m.cost} Coins)</button>`;
      else if (id === pick) btn = `<button class="btn-action" disabled>✓ Your mount</button>`;
      else btn = `<button class="btn-action" onclick="Travel.pick('${id}')">🐎 Ride this one</button>`;
      return `<div class="item-card mount-card ${id === pick && has ? "picked" : ""}">
        <div class="mount-pic">${pic}</div>
        <h3>${m.icon} ${m.name}</h3>
        <p><small>${m.blurb}${free ? " <b>Free for you!</b>" : ""}</small></p>
        ${btn}
      </div>`;
    }).join("");
    const note = lvl ? `<p class="mount-note">🐎 Press <b>R</b> or tap 🐎 to ride. Mounts are ${Math.round((RIDE_MULT - 1) * 100)}% faster than running. You hop off for battles.</p>`
      : `<p class="mount-note">🔒 Riding unlocks at hero <b>Lvl ${UNLOCK_LEVEL}</b> — your Path's mount is free then! You can buy mounts now and ride them later.</p>`;
    return `<h3 style="grid-column:1/-1;">🐎 Mounts</h3><div style="grid-column:1/-1;">${note}</div>${cards}`;
  }

  function buy(id) {
    const acc = getActiveAccount(), char = getActiveChar();
    const m = MOUNTS[id];
    if (!acc || !char || !m || owns(acc, char, id)) return;
    if ((acc.coins || 0) < m.cost) { toast("Not enough Pet Coins", `The ${m.name} costs ${m.cost} coins.`, "#f87171"); return; }
    acc.coins -= m.cost;
    ensure(acc).push(id);
    char.mount = id;
    if (riding) { dismount(); mount(true, true); }
    saveState();
    if (typeof renderHUD === "function") renderHUD();
    if (typeof renderShop === "function") renderShop();
    toast(`${m.icon} New mount: ${m.name}!`, levelOk(acc, char) ? "Press R (or tap 🐎) to ride it." : `You can ride it from hero Lvl ${UNLOCK_LEVEL}.`, "#facc15");
  }

  function pick(id) {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || !owns(acc, char, id)) return;
    char.mount = id;
    if (riding) { dismount(); mount(true, true); }
    saveState();
    if (typeof renderShop === "function") renderShop();
    toast(`${MOUNTS[id].icon} ${MOUNTS[id].name}`, "This is your mount now.", "#facc15");
  }

  // ---------- CAMP TRAVEL (other zones) ----------
  // Found camps of a zone (works for any zone of the Path, not just the one you're in).
  function campsFor(char, zone) {
    if (!window.Explore || !char || !char.zones) return [];
    const found = (char.zones.spots || []);
    return Explore.spotsFor(zone).filter(s => s.kind === "camp" && found.includes(s.id));
  }
  function mapCampsHtml(char, zone) {
    return campsFor(char, zone).map(s =>
      `<button class="btn-small camp-go" onclick="Travel.toCamp('${zone.id}','${s.id}')">🔥 ${escapeHtml(s.name)}</button>`).join("");
  }
  function toCamp(zoneId, spotId) {
    const char = getActiveChar();
    if (!char || !window.Zones) return;
    if (char.zones && char.zones.current === zoneId) { Explore.warp(spotId); return; }
    Explore.arriveAt = spotId;
    if (!Zones.travel(zoneId, {})) Explore.arriveAt = null;
  }

  // ---------- GM ----------
  function gmStamina() { stamina = 100; winded = false; }

  window.Travel = {
    MOUNTS, PATH_MOUNT, UNLOCK_LEVEL, SPRINT, RIDE_MULT,
    speedMult, tick, mount, dismount, toggle, isRiding, onZoneBuilt, updateButtons,
    owns, chosen, canRide, shopHtml, buy, pick,
    campsFor, mapCampsHtml, toCamp, gmStamina,
    get stamina() { return stamina; }, get sprinting() { return sprintingNow; },
    petBack: () => (riding ? 1.45 + MOUNTS[riding.id].len * 0.55 : 1.45)
  };

  setupInput();
})();
