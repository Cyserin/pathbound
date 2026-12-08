// Pathbound Heroes — rigged, animated characters (KayKit Adventurers, CC0).
// Loads a .glb once, clones it per character, applies appearance, and blends
// animations (idle ↔ walk ↔ run, plus one-shots like gather, jump, cheer).

const HeroModels = (() => {
  const loader = new THREE.GLTFLoader();
  const cache = {};
  // All KayKit heroes share one skeleton with feet at y=0, so one fixed scale
  // keeps every outfit the same size and planted on the ground.
  const HERO_SCALE = 0.72;

  const CLIPS = {
    idle: "Idle", idleUnarmed: "Unarmed_Idle", walk: "Walking_A", run: "Running_A",
    back: "Walking_Backwards", jump: "Jump_Full_Short", gather: "1H_Melee_Attack_Chop",
    pickup: "PickUp", interact: "Interact", cheer: "Cheer", hit: "Hit_A",
    cast: "Spellcast_Shoot", use: "Use_Item", sit: "Sit_Floor_Idle"
  };
  const BODY_PARTS = ["ArmLeft", "ArmRight", "Body", "Head", "Head_Hooded", "LegLeft", "LegRight"];
  const TINTED_PARTS = ["Body", "Cape", "LegLeft", "LegRight", "Hat", "Helmet"];

  function load(look) {
    if (!cache[look]) {
      cache[look] = new Promise((resolve, reject) =>
        loader.load(`assets/characters/${look}.glb`, resolve, undefined, reject));
    }
    return cache[look];
  }

  function applyAppearance(root, appearance) {
    const lookDef = GAME_DATA.looks[appearance.look] || GAME_DATA.looks.Knight;
    const gearDef = lookDef.gear[appearance.gear] || lookDef.gear.none;
    const tint = new THREE.Color(appearance.tint || "#ffffff");

    root.traverse(obj => {
      if (!obj.isMesh) return;
      const name = obj.name;
      const isBody = BODY_PARTS.some(p => name.endsWith(`_${p}`));
      let visible;
      if (isBody) visible = true;
      else if (lookDef.headgear.includes(name)) visible = appearance.headgear !== false;
      else if (lookDef.cape.includes(name)) visible = appearance.cape !== false;
      else visible = gearDef.meshes.includes(name);
      obj.visible = visible;
      obj.castShadow = true;
      obj.frustumCulled = false;

      // Each hero gets its own material so tinting one doesn't tint everyone.
      if (!obj.userData.ownMaterial) {
        obj.material = obj.material.clone();
        obj.material.side = THREE.DoubleSide; // no see-through holes inside hoods/capes
        obj.userData.ownMaterial = true;
      }
      const tinted = TINTED_PARTS.some(p => name.endsWith(`_${p}`)) || lookDef.cape.includes(name) || lookDef.headgear.includes(name);
      obj.material.color.copy(tinted ? tint : new THREE.Color("#ffffff"));
    });
    return gearDef.meshes.length > 0;
  }

  class Hero {
    constructor(appearance) {
      this.group = new THREE.Group();   // position/rotate this
      this.appearance = { ...appearance };
      this.ready = false;
      this.mixer = null;
      this.actions = {};
      this.current = null;
      this.oneShot = null;
      this.armed = false;
      this.loadPromise = this._load();
    }

    async _load() {
      const gltf = await load(this.appearance.look);
      const model = THREE.SkeletonUtils.clone(gltf.scene);
      model.scale.setScalar(HERO_SCALE);
      model.position.y = 0;
      this.model = model;
      this.group.add(model);

      this.mixer = new THREE.AnimationMixer(model);
      Object.entries(CLIPS).forEach(([key, clipName]) => {
        const clip = gltf.animations.find(a => a.name === clipName);
        if (clip) this.actions[key] = this.mixer.clipAction(clip);
      });
      ["jump", "gather", "pickup", "interact", "cheer", "hit", "cast", "use"].forEach(k => {
        const a = this.actions[k];
        if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; }
      });
      this.mixer.addEventListener("finished", e => {
        if (this.oneShot && e.action === this.oneShot.action) {
          const done = this.oneShot.onDone;
          this.oneShot = null;
          this._fadeTo(this._locoKey || "idle", 0.25);
          if (done) done();
        }
      });
      this.armed = applyAppearance(model, this.appearance);
      this.ready = true;
      this._fadeTo("idle", 0);
      return this;
    }

    setAppearance(appearance) {
      const lookChanged = appearance.look !== this.appearance.look;
      this.appearance = { ...appearance };
      if (!this.ready) return this.loadPromise.then(() => this.setAppearance(this.appearance));
      if (lookChanged) {
        this.group.remove(this.model);
        this.ready = false;
        this.loadPromise = this._load();
        return this.loadPromise;
      }
      this.armed = applyAppearance(this.model, this.appearance);
      return Promise.resolve(this);
    }

    _fadeTo(key, duration = 0.2) {
      if (key === "idle" && !this.armed && this.actions.idleUnarmed) key = "idleUnarmed";
      const next = this.actions[key];
      if (!next || next === this.current) return;
      next.reset().setEffectiveWeight(1).fadeIn(duration).play();
      if (this.current) this.current.fadeOut(duration);
      this.current = next;
    }

    // speed01: 0 = standing, ~0.5 = walking, 1 = running
    setLocomotion(speed01, backwards = false) {
      if (!this.ready) return;
      let key = "idle";
      if (backwards && speed01 > 0.08) key = "back";
      else if (speed01 > 0.62) key = "run";
      else if (speed01 > 0.08) key = "walk";
      this._locoKey = key;
      if (this.oneShot) return;
      this._fadeTo(key, 0.22);
      if (this.current && (key === "walk" || key === "run")) {
        this.current.timeScale = key === "run" ? 0.75 + speed01 * 0.35 : 0.8 + speed01 * 0.8;
      }
    }

    play(key, onDone) {
      if (!this.ready || !this.actions[key]) { if (onDone) onDone(); return false; }
      const action = this.actions[key];
      this.oneShot = { action, onDone };
      action.reset().setEffectiveWeight(1).fadeIn(0.12).play();
      if (this.current && this.current !== action) this.current.fadeOut(0.12);
      this.current = action;
      return true;
    }

    get busy() { return Boolean(this.oneShot); }

    update(dt) { if (this.mixer) this.mixer.update(dt); }

    dispose() {
      if (this.group.parent) this.group.parent.remove(this.group);
      if (this.mixer) this.mixer.stopAllAction();
    }
  }

  return {
    create: appearance => new Hero(appearance),
    preload: looks => Promise.all(looks.map(load))
  };
})();
