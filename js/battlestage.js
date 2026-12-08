// Pathbound Battle Stage — a small 3D scene at the top of the battle window where
// your pet and the wild creature (or Guardian) face off with real animations.
// combat.js tells it what happened (attack, hit, heal, guard, capture, win/lose).
(function () {
  let renderer = null, scene = null, cam = null, clock = null;
  let isOpen = false, rafId = 0;
  let player = null, enemy = null, ground = null, rim = null;
  let effects = [];
  const tmp = new THREE.Vector3();

  const POS = { player: new THREE.Vector3(-1.3, 0, 0.35), enemy: new THREE.Vector3(1.3, 0, -0.35) };
  // Face each other, turned a little toward the camera so the kids see faces, not backs.
  const YAW = { player: Math.PI / 2 - 0.55, enemy: -Math.PI / 2 + 0.55 };

  function container() { return document.getElementById("battle-stage"); }

  function setup() {
    if (renderer) return true;
    const box = container();
    if (!box) return false;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) { console.warn("Pathbound: battle stage unavailable", e); return false; }
    renderer.setPixelRatio(window.Gfx ? Gfx.pixelRatio() : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    box.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 0.85);
    sun.position.set(-2, 4, 3);
    scene.add(sun);
    cam = new THREE.PerspectiveCamera(34, 2, 0.05, 60);
    clock = new THREE.Clock();

    ground = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.MeshStandardMaterial({ color: 0x3b7a3e, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    rim = new THREE.Mesh(new THREE.RingGeometry(3.25, 3.4, 48), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55 }));
    rim.rotation.x = -Math.PI / 2; rim.position.y = 0.01;
    scene.add(rim);
    return true;
  }

  function blobShadow() {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.012;
    return m;
  }

  function makeFighter(subject, side, scale) {
    const holder = new THREE.Group();
    const fallback = s => (typeof createSculptedPetMesh === "function")
      ? createSculptedPetMesh({ name: s.species || s.name, role: s.role, art: s.art })
      : new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
    let body;
    if (window.Creatures && Creatures.specFor(subject)) body = Creatures.create(subject, { fallback, autoPrune: false, shadows: false });
    else body = fallback(subject);
    body.scale.setScalar(scale);
    holder.add(body);
    const sh = blobShadow(); sh.scale.setScalar(scale); holder.add(sh);
    holder.position.copy(POS[side]);
    holder.rotation.y = YAW[side];
    scene.add(holder);
    return { holder, body, side, role: subject.role || "Melee", home: holder.position.clone() };
  }

  function clearFighters() {
    [player, enemy].forEach(f => {
      if (!f) return;
      scene.remove(f.holder);
      if (window.Creatures && f.body.creatureHandle) Creatures.dispose(f.body);
    });
    player = enemy = null;
    effects.forEach(e => e.obj && scene.remove(e.obj));
    effects = [];
  }

  function themeColors() {
    const zone = (typeof currentZone !== "undefined" && currentZone) || {};
    let sky = 0x1e293b;
    if (zone.sky != null) sky = zone.sky;
    else if (window.GAME_DATA && typeof getActiveChar === "function") {
      const th = GAME_DATA.themes[(getActiveChar() || {}).theme];
      if (th && th.skyColor != null) sky = th.skyColor;
    }
    const style = zone.ground && zone.ground.base;
    const groundHex = style ? new THREE.Color(style).getHex() : 0x3b7a3e;
    return { sky, groundHex };
  }

  function open(pet, template, opts = {}) {
    if (!setup()) { const box = container(); if (box) box.classList.add("unavailable"); return; }
    clearFighters();
    const col = themeColors();
    scene.background = new THREE.Color(col.sky).lerp(new THREE.Color(0x000000), 0.15);
    ground.material.color.setHex(col.groundHex);
    rim.material.color.setHex(opts.boss ? 0xef4444 : 0xfacc15);
    player = makeFighter(Object.assign({}, pet, { species: pet.species || pet.name }), "player", 1.35 * (1 + 0.07 * Math.max(0, (pet.stars || 1) - 1)));
    enemy = makeFighter(template, "enemy", opts.boss ? 1.9 : 1.35);
    isOpen = true;
    resize();
    clock.getDelta();
    cancelAnimationFrame(rafId);
    loop();
  }

  function resize() {
    const box = container();
    if (!renderer || !box) return;
    const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight);
    const cur = renderer.getSize(new THREE.Vector2());
    if (cur.x !== w || cur.y !== h) {
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
    }
    cam.aspect = w / h;
    // Narrow screens (tablets in portrait) pull the camera back so both fit.
    const back = cam.aspect < 1.6 ? 6.4 : 5.2;
    cam.position.set(0, 1.9, back);
    cam.lookAt(0, 0.75, 0);
    cam.updateProjectionMatrix();
  }

  function loop() {
    if (!isOpen) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, clock.getDelta());
    resize();
    stepEffects(dt);
    renderer.render(scene, cam);
  }

  // ---------- EFFECTS ----------
  function addEffect(e) { e.t = 0; effects.push(e); if (e.obj) scene.add(e.obj); }

  function stepEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.t += dt;
      const p = Math.min(1, e.t / e.dur);
      e.step(p, e);
      if (p >= 1) { if (e.obj) scene.remove(e.obj); if (e.done) e.done(); effects.splice(i, 1); }
    }
  }

  function chestPoint(f, out) {
    out.copy(f.holder.position);
    out.y += 0.6 * f.body.scale.x;
    return out;
  }

  function bolt(from, to, color, onHit) {
    const obj = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color }));
    const a = chestPoint(from, new THREE.Vector3()), b = chestPoint(to, new THREE.Vector3());
    addEffect({ obj, dur: 0.32, step: p => { obj.position.lerpVectors(a, b, p); obj.position.y += Math.sin(p * Math.PI) * 0.4; obj.scale.setScalar(1 + p * 0.5); }, done: onHit });
  }

  function dash(f, onHit) {
    // Melee: run most of the way to the target, then back.
    const target = f === player ? enemy : player;
    const home = f.home.clone();
    const to = home.clone().lerp(target.home, 0.42);
    let hit = false;
    addEffect({ dur: 0.5, step: p => {
      const k = p < 0.5 ? p / 0.5 : 1 - (p - 0.5) / 0.5;
      f.holder.position.lerpVectors(home, to, Math.sin(k * Math.PI / 2));
      if (p >= 0.5 && !hit) { hit = true; if (onHit) onHit(); }
    }, done: () => f.holder.position.copy(home) });
  }

  function sparkles(f, color, count = 14) {
    const geo = new THREE.BufferGeometry();
    const pts = new Float32Array(count * 3), seeds = [];
    for (let i = 0; i < count; i++) seeds.push([Math.random() * Math.PI * 2, 0.25 + Math.random() * 0.4, Math.random()]);
    geo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const obj = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.11, transparent: true, depthWrite: false }));
    const c = f.holder.position;
    addEffect({ obj, dur: 0.9, step: p => {
      seeds.forEach((s, i) => {
        pts[i * 3] = c.x + Math.cos(s[0] + p * 3) * s[1];
        pts[i * 3 + 1] = c.y + 0.1 + (p * 1.4 + s[2] * 0.3) * f.body.scale.x * 0.8;
        pts[i * 3 + 2] = c.z + Math.sin(s[0] + p * 3) * s[1];
      });
      geo.attributes.position.needsUpdate = true;
      obj.material.opacity = 1 - p;
    } });
  }

  function bubble(f) {
    const obj = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 16), new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.3, depthWrite: false }));
    addEffect({ obj, dur: 0.9, step: p => {
      chestPoint(f, obj.position);
      obj.scale.setScalar(f.body.scale.x * (0.6 + Math.min(1, p * 3) * 0.5));
      obj.material.opacity = 0.35 * (1 - Math.max(0, p - 0.6) / 0.4);
    } });
  }

  function throwOrb(onArrive) {
    const obj = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.7, roughness: 0.3 }));
    const a = chestPoint(player, new THREE.Vector3()), b = chestPoint(enemy, new THREE.Vector3());
    addEffect({ obj, dur: 0.45, step: p => { obj.position.lerpVectors(a, b, p); obj.position.y += Math.sin(p * Math.PI) * 0.9; obj.rotation.x += 0.3; }, done: onArrive });
  }

  // ---------- EVENTS FROM COMBAT ----------
  const ranged = f => /ranged|healer/i.test(f.role);
  const C = window.Creatures;

  function attack(attacker) {
    if (!attacker || !C) return;
    C.play(attacker.body, "attack");
    const target = attacker === player ? enemy : player;
    // combat.js reports the hit almost at once; hold it until the blow lands.
    attacker.attacking = true;
    const land = () => {
      attacker.attacking = false;
      if (attacker.queuedHit) { attacker.queuedHit = false; C.play(target.body, "hit"); }
    };
    if (ranged(attacker)) bolt(attacker, target, attacker === player ? 0xfde047 : 0xf87171, land);
    else dash(attacker, land);
  }

  // targetId: DOM id of the sprite box that combat.js animated.
  function react(targetId, animClass, popupText) {
    if (!isOpen || !player || !enemy || !C) return;
    const side = /enemy/.test(targetId || "") ? enemy : player;
    if (animClass === "anim-lunge-player" && popupText === "🔮") return throwOrb(() => C.shrink(enemy.body));
    if (animClass === "anim-lunge-player") return attack(player);
    if (animClass === "anim-lunge-enemy") return attack(enemy);
    if (animClass === "anim-hit") {
      const other = side === enemy ? player : enemy;
      if (other.attacking) { other.queuedHit = true; return; }
      return C.play(side.body, "hit");
    }
    if (animClass === "anim-heal") { C.play(player.body, "happy"); return sparkles(player, 0x4ade80); }
    if (animClass === "anim-shield") { C.play(player.body, "happy"); return bubble(player); }
  }

  // The capture orb didn't hold: pop the creature back out.
  function breakFree() {
    if (!isOpen || !enemy || !C) return;
    C.revive(enemy.body);
    C.play(enemy.body, "happy");
    sparkles(enemy, 0xc084fc, 10);
  }

  function end(outcome) {
    if (!isOpen || !C) return;
    if (outcome === "won") setTimeout(() => { if (enemy) C.die(enemy.body); if (player) C.play(player.body, "happy"); }, 350);
    else if (outcome === "lost") setTimeout(() => player && C.die(player.body), 350);
    else if (outcome === "captured" && player) { C.play(player.body, "happy"); sparkles(enemy, 0xf0abfc, 18); }
  }

  function close() {
    isOpen = false;
    cancelAnimationFrame(rafId);
    if (scene) clearFighters();
  }

  function setPixelRatio(r) { if (renderer) renderer.setPixelRatio(r); }
  window.BattleStage = { open, react, breakFree, end, close, setPixelRatio, isOpen: () => isOpen };
})();
