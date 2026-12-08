// Pathbound Creatures — animated 3D models for pets, wild creatures and Guardians.
// Every species maps to one shared .glb (assets/creatures) plus a recolor, so one
// model can become several creatures. Models load lazily (only what a zone needs),
// and a procedural placeholder shows until the model arrives.
// Also renders small portrait pictures of each species for menus and battles.
(function () {
  const BASE = "assets/creatures/";

  // ---------- MODELS ----------
  // clips: optional overrides when a model's clip names don't match the defaults.
  const MODELS = {
    animal_fox: {}, animal_wolf: {}, animal_husky: {}, animal_shibainu: {},
    blob_bee: { fly: true }, blob_crab: {}, blob_horned: {},
    critter_frog: {}, critter_rat: {}, critter_snake: {}, critter_spider: {}, critter_wasp: { fly: true },
    critter_rabbit: { clips: { idle: "Sitting.000", walk: "Running", hit: "Guarding", death: "Dying.000" } },
    cute_bat: { fly: true }, cute_chicken: {}, cute_cthulhu: { fly: true }, cute_demon: {}, cute_ghost: {},
    cute_mushroom: {}, cute_panda: {}, cute_penguin: {}, cute_skull: {}, cute_tree: {},
    cute_yellowdragon: { fly: true }, cute_yeti: {},
    dino_stegosaurus: {}, dino_triceratops: {}, dino_velociraptor: {}, dino_trex: {},
    mech_panda: {}, mech_bee: {}, mech_frog: {},
    sea_manta: { fly: true }, sea_whale: { fly: true },
    space_extrasmall: { fly: true }, space_flying: { fly: true }, space_large: {}
  };

  // ---------- SPECIES ----------
  // h = size in world units. tint multiplies textured models; recolor swaps named
  // materials; glow adds emissive light; float lifts flyers/swimmers off the ground.
  const S = (model, h, o = {}) => Object.assign({ model, h }, o);
  const SPECIES = {
    // Hatchling Meadow
    "Hatchling": S("cute_chicken", 0.62, { desat: 0.55, tint: 0xffe37a, glow: [0xfacc15, 0.18] }),
    "Puffball Bunny": S("critter_rabbit", 0.72, { recolor: { Fur: 0xf6e7ef } }),
    "Pebble Turtle": S("dino_stegosaurus", 0.62, { recolor: { LightBrown: 0xa3b18a, Brown: 0x6b7f4a, DarkBrown: 0x57534e } }),
    "Dandelion Mouse": S("critter_rat", 0.5, { recolor: { Grey: 0xd8c690, Pink: 0xfbcfe8 } }),
    // Fablewood
    "Ember Fox": S("animal_fox", 0.85, { glow: [0x7c2d12, 0.15] }),
    "Acorn Dragon": S("cute_yellowdragon", 0.82, { desat: 0.5, tint: 0xc8d48a, float: 0.25 }),
    "Moss Axolotl": S("critter_frog", 0.55, { recolor: { Green: 0xf9a8d4, Yellow: 0xbbf7d0 } }),
    "Bramble Sprite": S("cute_tree", 0.72, { desat: 0.3, tint: 0xd4f5b4 }),
    "Grove Badger": S("cute_panda", 0.78, { desat: 0.4, tint: 0xcdbba8 }),
    "Dewdrop Toad": S("critter_frog", 0.55, { recolor: { Green: 0x38bdf8, Yellow: 0xe0f2fe } }),
    "Lantern Owl": S("cute_penguin", 0.72, { desat: 0.6, tint: 0xf0b866, glow: [0xfacc15, 0.12] }),
    "Honeycomb Bear": S("cute_panda", 0.9, { desat: 0.5, tint: 0xffc861 }),
    "Glowcap Snail": S("cute_mushroom", 0.68, { desat: 0.6, tint: 0xc4f1ff, glow: [0x22d3ee, 0.22] }),
    "Spore Moth": S("blob_bee", 0.66, { recolor: { Main: 0xc4b5fd, Main_2: 0x7c3aed, Wings: 0xf5d0fe }, float: 0.35 }),
    "Queen Glowcap": S("cute_mushroom", 1.0, { desat: 0.6, tint: 0xf5b8ff, glow: [0xa855f7, 0.3] }),
    "Pine Marten": S("animal_shibainu", 0.7, { recolor: { Main: 0x6b4226, Main_Light: 0xf5deb3 } }),
    "Frost Hare": S("critter_rabbit", 0.72, { recolor: { Fur: 0xe3f2ff }, glow: [0x7dd3fc, 0.12] }),
    "Howl Wolf": S("animal_wolf", 0.95),
    "Old Mossback": S("cute_yeti", 1.0, { desat: 0.6, tint: 0xa3d68f }),
    "Cinder Newt": S("critter_frog", 0.55, { recolor: { Green: 0xf97316, Yellow: 0xfde047 }, glow: [0x9a3412, 0.3] }),
    "Magma Tortoise": S("dino_triceratops", 0.8, { recolor: { LightBrown: 0x57534e, Brown: 0x292524, Purple: 0xf97316 }, glow: [0x7c2d12, 0.25] }),
    "Ash Hawk": S("cute_bat", 0.72, { desat: 0.9, tint: 0xd6d3d1, float: 0.45 }),
    "Emberwing Drake": S("cute_yellowdragon", 1.0, { desat: 0.5, tint: 0xff8a6a, glow: [0x7f1d1d, 0.25], float: 0.3 }),
    // Starlight
    "Rover Bot": S("mech_panda", 0.95),
    "Nebula Blob": S("space_extrasmall", 0.8, { desat: 0.9, tint: 0xe0c2ff, glow: [0x6d28d9, 0.25], float: 0.15 }),
    "Astro Gecko": S("dino_velociraptor", 0.7, { recolor: { LightBrown: 0x5eead4, Brown: 0x0f766e } }),
    "Shield Slime": S("blob_horned", 0.72, { recolor: { Main: 0x38bdf8, Main_Dark: 0x0369a1, Horns: 0xe0f2fe } }),
    "Pulse Drone": S("critter_wasp", 0.68, { recolor: { Orange: 0x64748b, Yellow: 0x67e8f9, Black: 0x1e293b }, glow: [0x0891b2, 0.25], float: 0.55 }),
    "Void Crawler": S("critter_spider", 0.55, { recolor: { Material: 0x4c1d95 }, glow: [0x6d28d9, 0.2] }),
    "Comet Lynx": S("animal_shibainu", 0.8, { recolor: { Main: 0x7c3aed, Main_Light: 0xe9d5ff }, glow: [0x4c1d95, 0.15] }),
    "Chrono Jelly": S("cute_cthulhu", 0.74, { desat: 0.8, tint: 0xf8c4ff, glow: [0xc026d3, 0.25], float: 0.5 }),
    "Prism Beetle": S("blob_crab", 0.68, { recolor: { Main: 0x67e8f9, Main_Dark: 0x0891b2 }, glow: [0x0e7490, 0.2] }),
    "Moon Moth": S("blob_bee", 0.66, { recolor: { Main: 0xe0e7ff, Main_2: 0x818cf8, Wings: 0xffffff }, float: 0.35 }),
    "Shard Sprite": S("cute_ghost", 0.68, { desat: 0.5, tint: 0xa5f3fc, glow: [0x0891b2, 0.35], float: 0.35 }),
    "Prism Colossus": S("space_large", 1.1, { desat: 0.9, tint: 0xc7d2fe, glow: [0x6366f1, 0.25] }),
    "Star Ray": S("sea_manta", 0.6, { recolor: { Top: 0x6366f1, Bottom: 0xf0abfc }, glow: [0x4338ca, 0.2], float: 0.75 }),
    "Orbit Otter": S("cute_penguin", 0.72, { tint: 0xd2ab86 }),
    "Leviathan Prime": S("sea_whale", 1.0, { recolor: { Top: 0x1e3a8a, Bottom: 0x93c5fd }, glow: [0x1d4ed8, 0.25], float: 0.8 }),
    "Gear Mite": S("critter_spider", 0.45, { recolor: { Material: 0xb45309 } }),
    "Sentinel Unit": S("mech_bee", 1.0),
    "Plasma Wisp": S("space_flying", 0.8, { desat: 0.9, tint: 0xfde68a, glow: [0xeab308, 0.4], float: 0.35 }),
    "Overseer Mech": S("mech_frog", 1.0, { glow: [0x0e7490, 0.2] }),
    // Citadel
    "Valorguard Gryphon": S("cute_yellowdragon", 0.95, { tint: 0xffe49a, float: 0.3 }),
    "Runeforge Wolf": S("animal_wolf", 0.95, { recolor: { Main: 0x475569, Main_Light: 0x93c5fd }, glow: [0x1d4ed8, 0.15] }),
    "Runic Construct": S("space_large", 1.0, { desat: 1, tint: 0xb8b2ac }),
    "Shadow Stalker": S("animal_husky", 0.85, { tint: 0x6d5aa8, glow: [0x2e1065, 0.2] }),
    "Astral Phoenix": S("cute_bat", 0.8, { desat: 0.6, tint: 0xffb661, glow: [0xf97316, 0.35], float: 0.5 }),
    "Drowned Knight": S("cute_skull", 1.0, { desat: 0.6, tint: 0xa7ecd6, glow: [0x115e59, 0.2] }),
    "Moat Serpent": S("critter_snake", 0.8),
    "Stone Gargoyle": S("cute_demon", 0.85, { desat: 1, tint: 0xbdbdbd }),
    "Bog Wisp": S("cute_ghost", 0.68, { desat: 0.5, tint: 0xbbf7d0, glow: [0x16a34a, 0.35], float: 0.35 }),
    "Frost Titan": S("cute_yeti", 1.0, { glow: [0x0ea5e9, 0.15] }),
    "Frost Wyrmling": S("cute_yellowdragon", 0.8, { desat: 0.7, tint: 0xb3dcff, float: 0.3 }),
    "Snow Yeti": S("cute_yeti", 0.9, { desat: 0.6, tint: 0xf2f9ff }),
    "Ice Wisp": S("cute_ghost", 0.68, { desat: 0.5, tint: 0xe0f2fe, glow: [0x38bdf8, 0.35], float: 0.35 }),
    "Ashen Wyrm": S("dino_trex", 1.0, { recolor: { Green: 0x3f3f46, LightGreen: 0x71717a, LightYellow: 0xfdba74 }, glow: [0x7f1d1d, 0.2] }),
    "Magma Golem": S("space_large", 1.0, { desat: 0.85, tint: 0xffa47e, glow: [0x9a3412, 0.35] }),
    "Ash Drake": S("dino_velociraptor", 0.8, { recolor: { LightBrown: 0x991b1b, Brown: 0x450a0a } }),
    "Cinder Imp": S("cute_demon", 0.7, { glow: [0x9a3412, 0.2] }),
    // Phase 7: Mythic zones
    "Sunpetal Fox": S("animal_fox", 0.9, { desat: 0.4, tint: 0xffd27a, glow: [0xb45309, 0.2] }),
    "Gilded Owl": S("cute_penguin", 0.75, { desat: 0.7, tint: 0xffd966, glow: [0xca8a04, 0.2] }),
    "Bloomheart Bear": S("cute_panda", 0.95, { desat: 0.5, tint: 0xffb3d1 }),
    "Dawnwing Moth": S("blob_bee", 0.7, { recolor: { Main: 0xfbcfe8, Main_2: 0x16a34a, Wings: 0xfef9c3 }, float: 0.35 }),
    "Eldertree Ancient": S("cute_tree", 1.15, { desat: 0.4, tint: 0xffe08a, glow: [0xca8a04, 0.3] }),
    "Quasar Lynx": S("animal_shibainu", 0.85, { recolor: { Main: 0x1e1b4b, Main_Light: 0x67e8f9 }, glow: [0x0891b2, 0.2] }),
    "Gravity Slime": S("blob_horned", 0.8, { recolor: { Main: 0x2e1065, Main_Dark: 0x0f0524, Horns: 0xc084fc }, glow: [0x7c3aed, 0.25] }),
    "Nova Moth": S("blob_bee", 0.7, { recolor: { Main: 0xfff7ed, Main_2: 0xfb923c, Wings: 0xfde68a }, glow: [0xf97316, 0.25], float: 0.4 }),
    "Void Sovereign": S("cute_cthulhu", 1.15, { desat: 0.9, tint: 0x8b5cf6, glow: [0x4c1d95, 0.4], float: 0.5 }),
    "Radiant Seraph": S("cute_bat", 0.85, { desat: 0.9, tint: 0xfffbeb, glow: [0xfacc15, 0.4], float: 0.5 }),
    "Templar Golem": S("mech_panda", 1.0, { desat: 0.8, tint: 0xe5c07b, glow: [0x854d0e, 0.2] }),
    "Oathsworn Hound": S("animal_husky", 0.9, { desat: 0.6, tint: 0xfff1c1, glow: [0xca8a04, 0.15] }),
    "Ageless King": S("space_large", 1.2, { desat: 0.85, tint: 0xffd56b, glow: [0xb45309, 0.35] })
  };

  // Unknown or custom species still get a sensible model from their name.
  const GUESS = [
    [/fox/, "Ember Fox"], [/wolf|hound|dog/, "Howl Wolf"], [/bunny|rabbit|hare/, "Puffball Bunny"],
    [/mouse|rat/, "Dandelion Mouse"], [/frog|toad|newt|axolotl/, "Dewdrop Toad"], [/dragon|drake|wyrm|wyvern/, "Acorn Dragon"],
    [/bear|yeti/, "Honeycomb Bear"], [/owl|bird|chick/, "Lantern Owl"], [/bot|mech|robot|unit/, "Rover Bot"],
    [/slime|blob|jelly/, "Shield Slime"], [/wisp|spirit|ghost|sprite/, "Shard Sprite"], [/spider|crawler|mite|beetle/, "Void Crawler"],
    [/snake|serpent/, "Moat Serpent"], [/moth|bee|wasp/, "Spore Moth"], [/turtle|tortoise/, "Pebble Turtle"]
  ];
  function specFor(subject) {
    const name = typeof subject === "string" ? subject : (subject && (subject.species || subject.name)) || "";
    if (SPECIES[name]) return Object.assign({ species: name }, SPECIES[name]);
    const low = name.toLowerCase();
    const g = GUESS.find(([re]) => re.test(low));
    return g ? Object.assign({ species: g[1] }, SPECIES[g[1]]) : null;
  }

  // ---------- LOADING ----------
  const loader = new THREE.GLTFLoader();
  const modelCache = {}; // key -> Promise<{ scene, clips, fit }>
  function loadModel(key) {
    if (!modelCache[key]) {
      modelCache[key] = new Promise((resolve, reject) => loader.load(BASE + key + ".glb", resolve, undefined, reject))
        .then(gltf => {
          gltf.animations.forEach(a => { a.name = a.name.replace(/^.*\|/, ""); });
          const scene = gltf.scene;
          scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(scene);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          // Size measure: height, but long/flat bodies (rays, whales) use their length.
          const measure = Math.max(size.y, 0.55 * Math.max(size.x, size.z)) || 1;
          return { scene, clips: gltf.animations, fit: { measure, minY: box.min.y, cx: center.x, cz: center.z, height: size.y } };
        });
      modelCache[key].catch(err => console.warn("Pathbound: creature model failed", key, err));
    }
    return modelCache[key];
  }

  // ---------- MATERIALS (one recolored set per species, shared by every copy) ----------
  const KEEP = /eye|pupil|teeth|tooth|tongue|nose|white/i;
  const matCache = {};
  // Grayscale copy of a texture, so a tint can fully recolor it (green alien -> stone golem).
  const grayCache = {};
  function grayTexture(tex, amount) {
    const key = tex.uuid + "|" + amount;
    if (grayCache[key]) return grayCache[key];
    const img = tex.image;
    if (!img || !img.width) return tex;
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const l = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
      // Brighten a touch so the tint color reads true.
      const v = Math.min(255, l * 1.15 + 20);
      px[i] += (v - px[i]) * amount; px[i + 1] += (v - px[i + 1]) * amount; px[i + 2] += (v - px[i + 2]) * amount;
    }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.flipY = tex.flipY; t.encoding = tex.encoding; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
    t.magFilter = tex.magFilter; t.minFilter = tex.minFilter;
    grayCache[key] = t;
    return t;
  }
  function materialFor(spec, mat) {
    const key = spec.species + "|" + mat.uuid;
    if (matCache[key]) return matCache[key];
    const m = mat.clone();
    const base = String(mat.name || "").replace(/\.\d+$/, "");
    if (spec.recolor && spec.recolor[base] != null) m.color.setHex(spec.recolor[base]);
    else if (spec.tint != null && !KEEP.test(base)) {
      if (m.map && spec.desat) m.map = grayTexture(m.map, spec.desat);
      if (m.map) m.color.setHex(spec.tint);
      else m.color.multiply(new THREE.Color(spec.tint));
    }
    if (spec.glow && m.emissive && !KEEP.test(base)) {
      m.emissive.setHex(spec.glow[0]);
      m.emissiveIntensity = spec.glow[1];
    }
    if (m.metalness > 0.5) m.metalness = 0.3;
    matCache[key] = m;
    return m;
  }

  // ---------- CLIPS ----------
  const CLIP_PATTERNS = {
    idle: [/^idle$/i, /_idle$/i, /^flying_idle$/i, /^flying$/i, /^swimming_normal$/i, /^swim/i],
    walk: [/^walk$/i, /_walk$/i, /^gallop$/i, /^run$/i, /_run$/i, /^running$/i, /^fast_flying$/i, /^flying$/i, /^swim/i],
    attack: [/^bite_front$/i, /^attack$/i, /_attack$/i, /^headbutt$/i, /^attack_headbutt$/i, /^punch$/i, /^kick$/i, /^bite_inplace$/i],
    hit: [/^hitrecieve(_1)?$/i, /^hitreact$/i, /^idle_hitreact_left$/i, /^hit/i],
    death: [/^death$/i, /_death$/i, /^dead$/i, /^dying/i],
    happy: [/^dance$/i, /^yes$/i, /^hello$/i, /^jump$/i, /_jump$/i]
  };
  function pickClip(clips, state, overrides) {
    if (overrides && overrides[state]) {
      const c = clips.find(x => x.name === overrides[state]);
      if (c) return c;
    }
    for (const re of CLIP_PATTERNS[state]) {
      const c = clips.find(x => re.test(x.name));
      if (c) return c;
    }
    return null;
  }

  // ---------- INSTANCES ----------
  const instances = [];

  function isAttached(obj) {
    let o = obj;
    while (o) { if (o.isScene) return true; o = o.parent; }
    return false;
  }

  // create(subject, opts) -> THREE.Group, with root.creatureHandle = handle
  //   (kept off userData, which world code replaces wholesale)
  //   subject: pet / template object or a species name
  //   opts.fallback(subject) -> Object3D shown while loading or if no model fits
  //   opts.autoPrune (default true): forget the instance once it leaves the scene
  function create(subject, opts = {}) {
    const spec = specFor(subject);
    const root = new THREE.Group();
    const fx = new THREE.Group();   // procedural motion (lunges, hops, floating)
    const fit = new THREE.Group();  // normalizes the model to the species size
    root.add(fx); fx.add(fit);

    const handle = {
      root, fx, fit, spec, ready: false, mixer: null, actions: {}, current: null, model: null,
      moving: 0, state: "idle", dead: false, t: Math.random() * 10, autoPrune: opts.autoPrune !== false,
      detachedFor: 0, effects: [], placeholder: null, flashMats: null, onReady: opts.onReady || null,
      baseY: spec ? (spec.float || 0) : 0
    };
    root.creatureHandle = handle;

    if (opts.fallback) {
      handle.placeholder = opts.fallback(subject);
      if (handle.placeholder) fx.add(handle.placeholder);
    }

    if (spec && MODELS[spec.model] && !opts.manual) {
      loadModel(spec.model).then(data => attachModel(handle, data, opts)).catch(() => {});
    }
    instances.push(handle);
    return root;
  }

  function attachModel(handle, data, opts) {
    if (handle.disposed) return;
    const spec = handle.spec;
    const model = THREE.SkeletonUtils.clone(data.scene);
    model.traverse(o => {
      if (o.isMesh) {
        o.material = Array.isArray(o.material) ? o.material.map(m => materialFor(spec, m)) : materialFor(spec, o.material);
        o.castShadow = opts.shadows !== false;
        o.receiveShadow = false;
        o.frustumCulled = false; // skinned bounds don't follow animation; creatures are few
      }
    });
    const k = spec.h / data.fit.measure;
    model.position.set(-data.fit.cx, -data.fit.minY, -data.fit.cz);
    handle.fit.scale.setScalar(k);
    handle.fit.add(model);
    handle.model = model;
    handle.topY = data.fit.height * k + handle.baseY;

    if (handle.placeholder) { handle.fx.remove(handle.placeholder); handle.placeholder = null; }

    const mixer = new THREE.AnimationMixer(model);
    handle.mixer = mixer;
    const over = (MODELS[spec.model] || {}).clips;
    ["idle", "walk", "attack", "hit", "death", "happy"].forEach(st => {
      const clip = pickClip(data.clips, st, over);
      if (clip) handle.actions[st] = mixer.clipAction(clip);
    });
    // Same clip for idle and walk (flyers): walk just speeds it up.
    handle.sameIdleWalk = handle.actions.idle && handle.actions.walk && handle.actions.idle.getClip() === handle.actions.walk.getClip();
    mixer.addEventListener("finished", e => {
      if (handle.dead) return;
      if (e.action === handle.oneShot) { handle.oneShot = null; fadeTo(handle, handle.moving > 0.05 ? "walk" : "idle", 0.2); }
    });
    handle.ready = true;
    const start = handle.dead ? "death" : "idle";
    const a = handle.actions[start] || handle.actions.idle || handle.actions.walk;
    if (a) {
      if (start === "death") { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.time = Math.random() * a.getClip().duration;
      a.play(); handle.current = a;
    }
    if (handle.onReady) handle.onReady(handle);
  }

  function fadeTo(h, state, dur = 0.25) {
    const next = h.actions[state] || (state === "walk" ? h.actions.idle : null);
    if (!next || next === h.current) return;
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.play();
    if (h.current) h.current.crossFadeTo(next, dur, false);
    h.current = next;
  }

  // ---------- PUBLIC CONTROLS ----------
  function setMoving(root, speed) {
    const h = root && root.creatureHandle; if (!h || h.dead) return;
    h.moving = Math.max(0, Math.min(1.5, speed || 0));
    if (!h.ready || h.oneShot) return;
    const want = h.moving > 0.05 && h.actions.walk && !h.sameIdleWalk ? "walk" : "idle";
    fadeTo(h, want, 0.2);
    if (h.current) h.current.timeScale = want === "walk" ? 0.7 + h.moving * 0.6 : (h.sameIdleWalk ? 1 + h.moving * 0.8 : 1);
  }

  // play a one-shot: "attack" | "hit" | "happy" | "death"
  function play(root, state) {
    const h = root && root.creatureHandle; if (!h) return;
    if (state === "death") return die(root);
    if (h.dead) return;
    const a = h.ready && h.actions[state];
    // Procedural touches always run, so models without that clip still react.
    if (state === "attack") addEffect(h, "lunge", 0.45);
    if (state === "hit") { addEffect(h, "shake", 0.35); flash(h, 0xff5555); }
    if (state === "happy") addEffect(h, "hop", 0.5);
    if (!a) return;
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    a.timeScale = 1;
    a.play();
    if (h.current && h.current !== a) h.current.crossFadeTo(a, 0.08, false);
    h.current = a;
    h.oneShot = a;
  }

  function die(root) {
    const h = root && root.creatureHandle; if (!h || h.dead) return;
    h.dead = true;
    const a = h.ready && h.actions.death;
    if (a) {
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play();
      if (h.current && h.current !== a) h.current.crossFadeTo(a, 0.1, false);
      h.current = a;
    } else addEffect(h, "topple", 0.6);
  }

  function revive(root) {
    const h = root && root.creatureHandle; if (!h) return;
    h.dead = false; h.oneShot = null;
    h.fx.rotation.set(0, 0, 0); h.fx.scale.setScalar(1);
    if (h.mixer) { h.mixer.stopAllAction(); h.current = null; fadeTo(h, "idle", 0); }
  }

  function addEffect(h, type, dur) { h.effects.push({ type, t: 0, dur }); }

  function flash(h, color) {
    if (!h.model) return;
    if (h.flashUntil != null) unflash(h);
    h.model.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      o.userData.baseMats = o.userData.baseMats || o.material;
      const fl = mats.map(m => { const c = m.clone(); if (c.emissive) { c.emissive.setHex(color); c.emissiveIntensity = 0.8; } return c; });
      o.material = Array.isArray(o.material) ? fl : fl[0];
    });
    h.flashUntil = h.t + 0.14;
  }
  function unflash(h) {
    h.model.traverse(o => {
      if (o.isMesh && o.userData.baseMats) {
        const cur = Array.isArray(o.material) ? o.material : [o.material];
        cur.forEach(m => m.dispose());
        o.material = o.userData.baseMats; delete o.userData.baseMats;
      }
    });
    h.flashUntil = null;
  }

  function stepHandle(h, dt) {
    h.t += dt;
    if (h.mixer) h.mixer.update(dt);
    if (h.flashUntil != null && h.t >= h.flashUntil) unflash(h);

    // Procedural motion layered on top of the clips.
    let y = h.baseY, z = 0, x = 0, rz = 0, sc = 1;
    if (h.baseY > 0) y += Math.sin(h.t * 2.2) * 0.06;
    const noWalkClip = !h.actions.walk || h.sameIdleWalk;
    if (h.moving > 0.05 && noWalkClip && !h.baseY && !h.dead) y += Math.abs(Math.sin(h.t * 10)) * 0.08 * Math.min(1, h.moving);
    if (!h.ready && h.moving > 0.05) y += Math.abs(Math.sin(h.t * 9)) * 0.08;
    for (let i = h.effects.length - 1; i >= 0; i--) {
      const e = h.effects[i];
      e.t += dt;
      const p = Math.min(1, e.t / e.dur);
      if (e.type === "lunge") z += Math.sin(p * Math.PI) * 0.35;
      else if (e.type === "shake") x += Math.sin(p * 40) * 0.05 * (1 - p);
      else if (e.type === "hop") y += Math.sin(p * Math.PI) * 0.3;
      else if (e.type === "topple") { rz = p * 1.4; sc = 1 - p * 0.35; }
      else if (e.type === "shrink") { sc = Math.max(0.01, 1 - p); y += p * 0.4; }
      if (p >= 1 && e.type !== "topple" && e.type !== "shrink") h.effects.splice(i, 1);
    }
    h.fx.position.set(x, y, z);
    h.fx.rotation.z = rz;
    h.fx.scale.setScalar(sc);
  }

  function update(dt) {
    for (let i = instances.length - 1; i >= 0; i--) {
      const h = instances[i];
      if (h.autoPrune) {
        if (!isAttached(h.root)) {
          h.detachedFor += dt;
          if (h.detachedFor > 3) { dispose(h.root); continue; }
          continue;
        }
        h.detachedFor = 0;
      }
      if (h.root.visible) stepHandle(h, dt);
    }
  }

  // Phase 14: where the top of the head is (world space) + the Head bone, so a
  // Guardian's crown can sit on its head instead of floating over a long body.
  // Uses the vertices weighted to the Head bone (and its children) in the current pose.
  function headTop(root) {
    const h = root && root.creatureHandle;
    if (!h || !h.model) return null;
    let head = null;
    h.model.traverse(o => { if (!head && o.isBone && /^head$/i.test(o.name)) head = o; });
    if (!head) h.model.traverse(o => { if (!head && o.isBone && /head/i.test(o.name)) head = o; });
    if (!head) return null;
    root.updateWorldMatrix(true, true); // parents too — the arena may have just moved onto the terrain
    const headBones = new Set(); head.traverse(o => { if (o.isBone) headBones.add(o); });
    const v = new THREE.Vector3(), best = new THREE.Vector3(), sum = new THREE.Vector3();
    let maxY = -Infinity, n = 0;
    h.model.traverse(m => {
      if (!m.isSkinnedMesh || !m.skeleton) return;
      const pos = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      if (!pos || !si || !sw) return;
      const bones = m.skeleton.bones;
      const comp = (a, i, k) => (k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i));
      for (let i = 0; i < pos.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (headBones.has(bones[comp(si, i, k)])) w += comp(sw, i, k);
        if (w < 0.5) continue;
        v.fromBufferAttribute(pos, i);
        (m.applyBoneTransform || m.boneTransform).call(m, i, v);
        v.applyMatrix4(m.matrixWorld);
        sum.add(v); n++;
        if (v.y > maxY) { maxY = v.y; best.copy(v); }
      }
    });
    if (!n) return null;
    sum.multiplyScalar(1 / n);
    return { bone: head, point: new THREE.Vector3(sum.x, maxY, sum.z) };
  }

  function dispose(root) {
    const h = root && root.creatureHandle; if (!h) return;
    h.disposed = true;
    if (h.mixer) h.mixer.stopAllAction();
    // Phase 14: free the per-creature bone texture (it leaked ~80 GPU textures per zone).
    root.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
    const i = instances.indexOf(h);
    if (i >= 0) instances.splice(i, 1);
    if (root.parent) root.parent.remove(root);
  }

  // Start downloading the models a zone will need (no waiting).
  function preload(list) {
    (list || []).forEach(s => { const sp = specFor(s); if (sp) loadModel(sp.model); });
  }

  // ---------- PORTRAITS ----------
  const portraits = {};   // species -> dataURL
  const portraitJobs = {}; // species -> Promise
  let pRenderer = null, pScene = null, pCam = null, pQueue = Promise.resolve();
  const PORTRAIT_PX = 128;

  function portraitSetup() {
    if (pRenderer) return;
    pRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    pRenderer.setPixelRatio(1);
    pRenderer.setSize(PORTRAIT_PX, PORTRAIT_PX);
    pRenderer.outputEncoding = THREE.sRGBEncoding;
    pRenderer.setClearColor(0x000000, 0);
    pScene = new THREE.Scene();
    pScene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(2, 3, 4); pScene.add(key);
    pCam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  }

  function portrait(species) {
    if (portraits[species]) return Promise.resolve(portraits[species]);
    if (portraitJobs[species]) return portraitJobs[species];
    const spec = specFor(species);
    if (!spec) return Promise.resolve(null);
    portraitJobs[species] = pQueue = pQueue.then(() => loadModel(spec.model)).then(data => {
      portraitSetup();
      const holder = create(species, { autoPrune: false, shadows: false, manual: true });
      const h = holder.creatureHandle;
      attachModel(h, data, { shadows: false });
      // Pose: a moment into the idle clip; turned a little toward the viewer.
      if (h.mixer) h.mixer.update(0.4);
      h.fx.position.y = 0;
      holder.rotation.y = 0.45;
      pScene.add(holder);
      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      const r = Math.max(s.x, s.y, s.z * 0.55) * 0.6;
      const dist = r / Math.tan(THREE.MathUtils.degToRad(15));
      pCam.position.set(c.x, c.y + r * 0.25, c.z + dist);
      pCam.lookAt(c);
      pRenderer.render(pScene, pCam);
      const url = pRenderer.domElement.toDataURL("image/png");
      pScene.remove(holder);
      dispose(holder);
      portraits[species] = url;
      document.querySelectorAll(`[data-portrait="${CSS.escape(species)}"]`).forEach(el => {
        el.innerHTML = `<img src="${url}" alt="${species}" class="creature-portrait" draggable="false" />`;
        el.removeAttribute("data-portrait");
      });
      return url;
    }).catch(err => { console.warn("Pathbound: portrait failed", species, err); return null; });
    return portraitJobs[species];
  }

  // HTML for a creature picture: the portrait when ready, the emoji until then.
  function portraitHtml(species, art, label) {
    const safe = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    if (!specFor(species)) return null;
    if (portraits[species]) return `<span class="creature-art"><img src="${portraits[species]}" alt="${safe(label || species)}" class="creature-portrait" draggable="false" /></span>`;
    portrait(species);
    return `<span class="creature-art" data-portrait="${safe(species)}"><span>${safe(art || "🐾")}</span></span>`;
  }

  window.Creatures = {
    MODELS, SPECIES, specFor, create, setMoving, play, die, revive, update, dispose, preload,
    portrait, portraitHtml, loadModel,
    shrink: root => { const h = root && root.creatureHandle; if (h) { h.dead = true; addEffect(h, "shrink", 0.6); } },
    topY: root => { const h = root && root.creatureHandle; return h && h.topY != null ? h.topY : 1; },
    headTop
  };
})();
