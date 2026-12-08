// Pathbound Heroes — rigged, animated characters (KayKit Adventurers, CC0).
// Girl/boy: any outfit can wear any face (heads are re-bound to the shared rig),
// hair can be recolored, and extra low-poly hairstyles hang off the head bone.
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

  // ---------- BODY / FACE ----------
  const isHooded = look => /Hooded/.test(look || "");
  const nativeFaceOf = look => (String(look || "").startsWith("Rogue") ? "Rogue" : look);

  function bodyOf(app) {
    if (app.body && GAME_DATA.bodies[app.body]) return app.body;
    return nativeFaceOf(app.look) === "Rogue" ? "girl" : "boy"; // old saves: keep the face they had
  }

  function faceOf(app) {
    const body = bodyOf(app);
    const faces = GAME_DATA.faces;
    if (faces[app.face] && faces[app.face].body === body) return app.face;
    const native = nativeFaceOf(app.look);
    if (faces[native] && faces[native].body === body) return native;
    return GAME_DATA.bodies[body].defaultFace;
  }

  // Which head to show: the outfit's own, or another outfit's head re-bound to this skeleton.
  function facePlan(app) {
    const faceId = faceOf(app);
    const faceDef = GAME_DATA.faces[faceId];
    const swap = !isHooded(app.look) && faceDef.source !== nativeFaceOf(app.look);
    return { faceId, faceDef, swap };
  }

  const linear = hex => new THREE.Color(hex).convertSRGBToLinear();

  // Hair sits in the same texture column on every KayKit head (u 128–256px, top quarter),
  // so a per-vertex mask lets us recolor it while keeping the painted shading.
  function ensureHairMask(geometry) {
    if (geometry.attributes.hairMask) return;
    const uv = geometry.attributes.uv;
    const mask = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      mask[i] = u >= 0.125 && u < 0.25 && v < 0.25 ? 1 : 0;
    }
    geometry.setAttribute("hairMask", new THREE.BufferAttribute(mask, 1));
  }

  function patchHairMaterial(mat, lum) {
    if (mat.userData.hairUniforms) return mat.userData.hairUniforms;
    const u = { hairColor: { value: new THREE.Color() }, hairOn: { value: 0 }, hairLum: { value: lum } };
    mat.userData.hairUniforms = u;
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float hairMask;\nvarying float vHairMask;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHairMask = hairMask;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 hairColor;\nuniform float hairOn;\nuniform float hairLum;\nvarying float vHairMask;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          if (hairOn > 0.5 && vHairMask > 0.5) {
            float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            diffuseColor.rgb = hairColor * clamp(l / hairLum, 0.6, 1.25);
          }`);
    };
    mat.customProgramCacheKey = () => "pathbound-hair";
    mat.needsUpdate = true;
    return u;
  }

  function findBone(root, name) {
    let bone = null;
    root.traverse(o => { if (!bone && o.isBone && o.name === name) bone = o; });
    return bone;
  }

  // Clone a head SkinnedMesh from another outfit and bind it to this model's bones.
  // All KayKit Adventurers share the same rig, so bones match by name.
  function makeSwappedHead(model, faceGltf, faceDef) {
    let src = null;
    faceGltf.scene.traverse(o => { if (o.isSkinnedMesh && o.name === faceDef.mesh) src = o; });
    if (!src) return null;
    const bones = src.skeleton.bones.map(b => findBone(model, b.name));
    if (bones.some(b => !b)) return null;
    const skeleton = new THREE.Skeleton(bones, src.skeleton.boneInverses.map(m => m.clone()));
    const mesh = new THREE.SkinnedMesh(src.geometry, src.material.clone());
    mesh.name = `Face_${faceDef.mesh}`;
    mesh.position.copy(src.position);
    mesh.quaternion.copy(src.quaternion);
    mesh.scale.copy(src.scale);
    mesh.bind(skeleton, src.bindMatrix.clone());
    mesh.userData.hairLum = faceDef.hairLum;
    return mesh;
  }

  // ---------- EXTRA HAIR (low-poly, built in head-bone space) ----------
  // Head-bone space, before the hero scale: head ≈ 1 wide, crown at y≈0.94,
  // back of the hair at z≈-0.49, face toward +z.
  function taperTube(points, radii, radial = 6, flatten = 1) {
    const curve = new THREE.CatmullRomCurve3(points);
    const steps = (points.length - 1) * 3;
    const X = new THREE.Vector3(1, 0, 0), side = new THREE.Vector3(), depth = new THREE.Vector3();
    const pos = [], idx = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      side.copy(X).addScaledVector(tan, -X.dot(tan)).normalize();
      depth.crossVectors(tan, side).normalize();
      const f = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f));
      const r = THREE.MathUtils.lerp(radii[k], radii[k + 1], f - k);
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const n = side.clone().multiplyScalar(Math.cos(a) * r)
          .addScaledVector(depth, Math.sin(a) * r * flatten);
        pos.push(p.x + n.x, p.y + n.y, p.z + n.z);
      }
    }
    for (let i = 0; i < steps; i++) for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + (j + 1) % radial, c = a + radial, d = b + radial;
      idx.push(a, c, b, b, c, d);
    }
    // caps
    const start = curve.getPointAt(0), end = curve.getPointAt(1);
    const s0 = pos.length / 3; pos.push(start.x, start.y, start.z);
    const s1 = pos.length / 3; pos.push(end.x, end.y, end.z);
    const last = steps * radial;
    for (let j = 0; j < radial; j++) {
      idx.push(s0, j, (j + 1) % radial);
      idx.push(s1, last + (j + 1) % radial, last + j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // Darker toward the tips, like the painted gradient on the KayKit heads.
  function shadeByHeight(geometry, top = 1.0, bottom = -0.5) {
    const pos = geometry.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const t = THREE.MathUtils.clamp((v.y - bottom) / (top - bottom), 0, 1);
      const c = 0.68 + 0.32 * t;
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return geometry;
  }

  function hairBand(radius, tube) {
    return new THREE.TorusGeometry(radius, tube, 5, 8);
  }

  // Returns { group, swings: [{ pivot, amount }] }
  // low: a helmet/hat/hood is on, so tails start lower (under the brim).
  function buildHair(style, hairMat, ribbonMat, low = false) {
    const group = new THREE.Group();
    group.name = "ExtraHair";
    if (low && (style === "ponytail" || style === "braid")) group.position.set(0, -0.24, 0.02);
    const swings = [];
    const mesh = (geo, mat, ...xyz) => {
      const m = new THREE.Mesh(geo, mat);
      if (xyz.length) m.position.set(...xyz);
      m.castShadow = true;
      return m;
    };
    const tail = (anchor, pts, radii, amount, flatten = 1) => {
      const pivot = new THREE.Group();
      pivot.position.copy(anchor);
      const local = pts.map(p => p.clone().sub(anchor));
      const geo = shadeByHeight(taperTube(local, radii, 6, flatten), 0.2, -0.8);
      pivot.add(mesh(geo, hairMat));
      group.add(pivot);
      swings.push({ pivot, amount });
      return pivot;
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    if (style === "ponytail") {
      const anchor = V(0, 0.64, -0.5);
      const p = tail(anchor, [V(0, 0.66, -0.46), V(0, 0.62, -0.64), V(0, 0.4, -0.71), V(0, 0.1, -0.67), V(0, -0.22, -0.58)],
        [0.12, 0.15, 0.14, 0.1, 0.03], 1);
      p.add(mesh(hairBand(0.1, 0.04), ribbonMat, 0, 0.01, -0.07));
    } else if (style === "pigtails") {
      [-1, 1].forEach(s => {
        const anchor = V(s * 0.46, 0.4, -0.26);
        const p = tail(anchor, [V(s * 0.42, 0.42, -0.24), V(s * 0.6, 0.36, -0.28), V(s * 0.69, 0.16, -0.27), V(s * 0.68, -0.06, -0.24), V(s * 0.62, -0.24, -0.2)],
          [0.11, 0.13, 0.12, 0.09, 0.03], 0.85);
        const band = mesh(hairBand(0.09, 0.035), ribbonMat, s * 0.1, -0.03, -0.02);
        band.rotation.set(0, Math.PI / 2, s * 0.5);
        p.add(band);
      });
    } else if (style === "bun") {
      const bun = mesh(shadeByHeight(new THREE.IcosahedronGeometry(0.23, 1), 0.25, -0.25), hairMat, 0, 0.8, -0.45);
      bun.scale.set(1, 0.9, 0.95);
      group.add(bun);
      const band = mesh(hairBand(0.16, 0.04), ribbonMat, 0, 0.71, -0.38);
      band.rotation.x = Math.PI / 2 - 0.9;
      group.add(band);
    } else if (style === "braid") {
      const anchor = V(0, 0.56, -0.5);
      const pivot = new THREE.Group();
      pivot.position.copy(anchor);
      group.add(pivot);
      swings.push({ pivot, amount: 0.8 });
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const r = THREE.MathUtils.lerp(0.13, 0.08, t);
        const knot = mesh(shadeByHeight(new THREE.IcosahedronGeometry(r, 0), r, -r * 3), hairMat,
          (i % 2 ? 1 : -1) * 0.025, -t * 0.86, -0.03 - t * 0.1);
        knot.scale.set(1, 1.3, 0.85);
        knot.rotation.z = (i % 2 ? 1 : -1) * 0.35;
        pivot.add(knot);
      }
      const band = mesh(hairBand(0.06, 0.03), ribbonMat, 0, -0.95, -0.13);
      band.rotation.x = Math.PI / 2;
      pivot.add(band);
      const tuft = mesh(shadeByHeight(new THREE.ConeGeometry(0.08, 0.16, 6), 0.08, -0.4), hairMat, 0, -1.06, -0.13);
      tuft.rotation.x = Math.PI;
      pivot.add(tuft);
    } else if (style === "long") {
      // Three flat locks that start hidden inside the bob and fall down the back.
      const anchor = V(0, 0.3, -0.3);
      tail(anchor, [V(0, 0.32, -0.34), V(0, 0.02, -0.47), V(0, -0.3, -0.51), V(0, -0.58, -0.49)], [0.24, 0.24, 0.2, 0.07], 0.4, 0.4);
      [-1, 1].forEach(sd => tail(anchor, [V(sd * 0.3, 0.32, -0.28), V(sd * 0.37, 0.02, -0.41), V(sd * 0.37, -0.28, -0.44), V(sd * 0.32, -0.5, -0.41)],
        [0.17, 0.18, 0.14, 0.05], 0.4, 0.45));
    }
    return { group, swings };
  }

  // Phase 14: each cloned hero has its own skeleton, and three.js keeps a little
  // bone texture on the GPU for it until skeleton.dispose() is called.
  function disposeSkeletons(obj) {
    if (obj) obj.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
  }
  function disposeTree(obj) {
    obj.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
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
      this.hair = null;        // { group, swings }
      this.faceMesh = null;    // swapped head, if any
      this._applyToken = 0;
      this._swingTime = Math.random() * 10;
      this._lastPos = null;
      this._swingLag = 0;
      this.riding = false;     // Phase 13: sitting on a mount
      this.seatY = 0;
      this.loadPromise = this._load();
    }

    _faceSource(app) {
      const plan = facePlan(app);
      return plan.swap ? load(plan.faceDef.source) : Promise.resolve(null);
    }

    async _load() {
      const app = this.appearance;
      const [gltf, faceGltf] = await Promise.all([load(app.look), this._faceSource(app).catch(() => null)]);
      const model = THREE.SkeletonUtils.clone(gltf.scene);
      model.scale.setScalar(HERO_SCALE);
      model.position.y = this.riding ? this.seatY : 0;
      this.model = model;
      this.faceMesh = null;
      this.hair = null;
      this.group.add(model);

      this.mixer = new THREE.AnimationMixer(model);
      this.actions = {};
      this.current = null;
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
      this._apply(faceGltf);
      this.ready = true;
      this._fadeTo(this.riding ? "sit" : "idle", 0);
      return this;
    }

    // Phase 13: sit on a mount (seatY lifts the body onto its back) or stand up again.
    setRiding(on, seatY = 0) {
      this.riding = Boolean(on);
      this.seatY = on ? seatY : 0;
      if (this.model) this.model.position.y = this.seatY;
      if (!this.ready) return;
      if (this.oneShot) { this.oneShot = null; }
      this._fadeTo(on ? "sit" : (this._locoKey || "idle"), 0.18);
    }

    // Outfit visibility, tint, face, hair color and extra hair pieces.
    _apply(faceGltf) {
      const model = this.model;
      const app = this.appearance;
      const lookDef = GAME_DATA.looks[app.look] || GAME_DATA.looks.Knight;
      const gearDef = lookDef.gear[app.gear] || lookDef.gear.none;
      const tint = new THREE.Color(app.tint || "#ffffff");
      const plan = facePlan(app);

      // Face: swap in another outfit's head when needed.
      if (this.faceMesh && (!plan.swap || this.faceMesh.name !== `Face_${plan.faceDef.mesh}`)) {
        this.faceMesh.removeFromParent();
        this.faceMesh = null;
      }
      let nativeHead = null;
      model.traverse(o => { if (o.isSkinnedMesh && /_Head(_Hooded)?$/.test(o.name) && !o.name.startsWith("Face_")) nativeHead = o; });
      if (plan.swap && !this.faceMesh && faceGltf && nativeHead) {
        this.faceMesh = makeSwappedHead(model, faceGltf, plan.faceDef);
        if (this.faceMesh) nativeHead.parent.add(this.faceMesh);
      }

      const headgearOn = lookDef.headgear.length > 0 && app.headgear !== false;
      model.traverse(obj => {
        if (!obj.isMesh || obj.userData.extraHair) return;
        const name = obj.name;
        const isBody = BODY_PARTS.some(p => name.endsWith(`_${p}`));
        let visible;
        if (isBody) visible = true;
        else if (lookDef.headgear.includes(name)) visible = headgearOn;
        else if (lookDef.cape.includes(name)) visible = app.cape !== false;
        else visible = gearDef.meshes.includes(name);
        if (obj === nativeHead && this.faceMesh) visible = false;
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

      // Hair color on whichever head is showing.
      const head = this.faceMesh || nativeHead;
      const hairHex = app.hairColor || plan.faceDef.hair;
      if (head) {
        ensureHairMask(head.geometry);
        const lum = head.userData.hairLum || GAME_DATA.nativeHeads[head.name] || 0.2;
        const u = patchHairMaterial(head.material, lum);
        u.hairOn.value = app.hairColor ? 1 : 0;
        u.hairColor.value.copy(linear(hairHex));
      }

      // Extra hair pieces on the head bone.
      if (this.hair) { this.hair.group.removeFromParent(); disposeTree(this.hair.group); this.hair = null; }
      const style = GAME_DATA.hairStyles[app.hair] ? app.hair : "none";
      const hooded = isHooded(app.look);
      const covered = headgearOn || hooded;
      const headBone = findBone(model, "head");
      const styleDef = GAME_DATA.hairStyles[style];
      const showHair = style !== "none" && headBone && (!covered || styleDef.underHat) && !(hooded && styleDef.noHood);
      if (showHair) {
        const baseMat = (head && head.material) || {};
        const hairMat = new THREE.MeshStandardMaterial({
          color: linear(hairHex), vertexColors: true, flatShading: true,
          roughness: baseMat.roughness ?? 0.8, metalness: 0
        });
        const ribbonHex = app.tint && app.tint !== "#ffffff" ? app.tint : "#e11d48";
        const ribbonMat = new THREE.MeshStandardMaterial({ color: linear(ribbonHex), flatShading: true, roughness: 0.6 });
        this.hair = buildHair(style, hairMat, ribbonMat, covered);
        this.hair.group.traverse(o => { o.userData.extraHair = true; if (o.isMesh) o.frustumCulled = false; });
        headBone.add(this.hair.group);
      }

      this.armed = gearDef.meshes.length > 0;
      return this.armed;
    }

    setAppearance(appearance) {
      const lookChanged = appearance.look !== this.appearance.look;
      this.appearance = { ...appearance };
      if (!this.ready) return this.loadPromise.then(() => this.setAppearance(this.appearance));
      if (lookChanged) {
        this.group.remove(this.model);
        disposeSkeletons(this.model);
        if (this.mixer) this.mixer.stopAllAction();
        this.ready = false;
        this.loadPromise = this._load();
        return this.loadPromise;
      }
      const token = ++this._applyToken;
      return this._faceSource(this.appearance).catch(() => null).then(faceGltf => {
        if (token !== this._applyToken || !this.ready) return this;
        this._apply(faceGltf);
        if (this.current === this.actions.idle || this.current === this.actions.idleUnarmed) this._fadeTo("idle", 0.15);
        return this;
      });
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
      if (this.riding) { this._locoKey = "idle"; if (!this.oneShot) this._fadeTo("sit", 0.2); return; }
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

    update(dt) {
      if (this.mixer) this.mixer.update(dt);
      if (this.hair && this.hair.swings.length) this._swingHair(dt);
    }

    // Tails trail behind when moving and sway a little when standing.
    _swingHair(dt) {
      const p = this.group.getWorldPosition(new THREE.Vector3());
      let speed = 0;
      if (this._lastPos && dt > 0) speed = Math.min(1, p.distanceTo(this._lastPos) / dt / 6);
      this._lastPos = p;
      this._swingTime += dt;
      this._swingLag += (speed - this._swingLag) * Math.min(1, dt * 4);
      const idle = Math.sin(this._swingTime * 2.2) * 0.05;
      this.hair.swings.forEach(({ pivot, amount }) => {
        pivot.rotation.x = (this._swingLag * 0.45 + idle) * amount;
        pivot.rotation.z = Math.sin(this._swingTime * 1.7) * 0.03 * amount;
      });
    }

    dispose() {
      if (this.group.parent) this.group.parent.remove(this.group);
      if (this.mixer) this.mixer.stopAllAction();
      disposeSkeletons(this.model);
    }
  }

  return {
    create: appearance => new Hero(appearance),
    preload: looks => Promise.all(looks.map(load)),
    bodyOf, faceOf
  };
})();
