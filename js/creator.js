// Pathbound Character Creator — name, class, and appearance with a live 3D preview.

const Creator = (() => {
  let mode = "new";
  let draft = null;
  let preview = null; // { renderer, scene, camera, hero, raf }

  const el = id => document.getElementById(id);

  function open(opts = {}) {
    mode = opts.mode || "new";
    const char = getActiveChar();
    if (mode === "edit" && char) {
      draft = { name: char.name, charClass: char.charClass, appearance: { ...char.appearance } };
    } else {
      draft = { name: "", charClass: "Beastmaster", appearance: defaultAppearance("Beastmaster", "girl") };
    }
    el("creator-screen").classList.remove("hidden");
    el("creator-title").textContent = mode === "edit" ? "Change Your Look" : "Create Your Adventurer";
    el("creator-name-row").classList.toggle("hidden", mode === "edit");
    el("creator-class-row").classList.toggle("hidden", mode === "edit");
    el("creator-confirm").textContent = mode === "edit" ? "Save Look" : "Begin Adventure ➜";
    // Phase 12: on a brand-new account the button signs out (wrong account? go back to sign-in).
    el("creator-cancel").classList.remove("hidden");
    el("creator-cancel").textContent = mode === "edit" ? "Cancel" : "🚪 Sign Out";
    el("creator-name").value = draft.name;
    renderOptions();
    startPreview();
  }

  function close() {
    el("creator-screen").classList.add("hidden");
    stopPreview();
  }

  // ---------- OPTION PANELS ----------
  function renderOptions() {
    renderHeroOptions();
    const classes = GAME_DATA.characterClasses;
    el("creator-classes").innerHTML = Object.values(classes).map(c => `
      <button class="class-card ${draft.charClass === c.name ? "selected" : ""}" data-class="${c.name}">
        <span class="class-icon">${c.icon}</span>
        <strong>${c.name}</strong>
        <small>${c.desc}</small>
        <ul>${c.perks.map(p => `<li>${p}</li>`).join("")}</ul>
      </button>`).join("");
    el("creator-classes").querySelectorAll(".class-card").forEach(btn => btn.addEventListener("click", () => {
      const changed = draft.charClass !== btn.dataset.class;
      draft.charClass = btn.dataset.class;
      if (changed && mode === "new") {
        draft.appearance.look = classes[draft.charClass].looks[0];
        draft.appearance.gear = "none";
      }
      renderOptions();
      updatePreview(true);
    }));

    const look = GAME_DATA.looks[draft.appearance.look];
    const owned = getOwnedLooks(getActiveAccount(), draft.charClass);
    if (!owned.includes(draft.appearance.look)) draft.appearance.look = owned[0];
    el("creator-looks").innerHTML = owned.map(id =>
      `<button class="chip ${draft.appearance.look === id ? "selected" : ""}" data-look="${id}">${GAME_DATA.looks[id].label}</button>`).join("") +
      `<small class="creator-note">${mode === "new" ? "Your class outfit. More outfits can be bought in the Shop's Wardrobe!" : "Buy more outfits in the 🏪 Shop → Wardrobe."}</small>`;
    el("creator-looks").querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
      draft.appearance.look = b.dataset.look;
      if (!GAME_DATA.looks[draft.appearance.look].gear[draft.appearance.gear]) draft.appearance.gear = "none";
      renderOptions();
      updatePreview();
    }));

    el("creator-gear").innerHTML = Object.entries(look.gear).map(([id, g]) =>
      `<button class="chip ${draft.appearance.gear === id ? "selected" : ""}" data-gear="${id}">${g.label}</button>`).join("");
    el("creator-gear").querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
      draft.appearance.gear = b.dataset.gear;
      renderOptions();
      updatePreview();
    }));

    const hasHat = look.headgear.length > 0;
    el("creator-toggles").innerHTML = `
      ${hasHat ? `<button class="chip ${draft.appearance.headgear ? "selected" : ""}" data-toggle="headgear">🎩 Headgear</button>` : ""}
      <button class="chip ${draft.appearance.cape ? "selected" : ""}" data-toggle="cape">🧣 Cape</button>`;
    el("creator-toggles").querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
      draft.appearance[b.dataset.toggle] = !draft.appearance[b.dataset.toggle];
      renderOptions();
      updatePreview();
    }));

    el("creator-tints").innerHTML = GAME_DATA.outfitTints.map(t =>
      `<button class="swatch ${draft.appearance.tint === t ? "selected" : ""}" data-tint="${t}" style="background:${t}" title="${t === "#ffffff" ? "Original colors" : t}"></button>`).join("");
    el("creator-tints").querySelectorAll(".swatch").forEach(b => b.addEventListener("click", () => {
      draft.appearance.tint = b.dataset.tint;
      renderOptions();
      updatePreview();
    }));
  }

  // Girl/boy, face (boys have a few), hairstyle and hair color.
  function renderHeroOptions() {
    const app = draft.appearance;
    const body = HeroModels.bodyOf(app);
    const faceId = HeroModels.faceOf(app);
    const faces = Object.entries(GAME_DATA.faces).filter(([, f]) => f.body === body);

    el("creator-body").innerHTML = Object.entries(GAME_DATA.bodies).map(([id, b]) =>
      `<button class="chip ${body === id ? "selected" : ""}" data-body="${id}">${b.icon} ${b.label}</button>`).join("") +
      (faces.length > 1 ? `<span class="chip-divider"></span>` + faces.map(([id, f]) =>
        `<button class="chip ${faceId === id ? "selected" : ""}" data-face="${id}">${f.label}</button>`).join("") : "");
    el("creator-body").querySelectorAll("[data-body]").forEach(b => b.addEventListener("click", () => {
      if (b.dataset.body === body) return;
      app.body = b.dataset.body;
      delete app.face;
      app.hair = GAME_DATA.bodies[app.body].defaultHair;
      renderOptions();
      updatePreview(true);
    }));
    el("creator-body").querySelectorAll("[data-face]").forEach(b => b.addEventListener("click", () => {
      app.body = body;
      app.face = b.dataset.face;
      renderOptions();
      updatePreview();
    }));

    const hair = GAME_DATA.hairStyles[app.hair] ? app.hair : "none";
    el("creator-hair").innerHTML = Object.entries(GAME_DATA.hairStyles).map(([id, h]) => {
      const label = id === "none" ? (faceId === "Rogue" ? "Bob" : "Short") : h.label;
      return `<button class="chip ${hair === id ? "selected" : ""}" data-hair="${id}">${h.icon} ${label}</button>`;
    }).join("");
    el("creator-hair").querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
      app.body = body;
      app.hair = b.dataset.hair;
      renderOptions();
      updatePreview();
    }));

    const natural = GAME_DATA.faces[faceId].hair;
    el("creator-haircolors").innerHTML =
      `<button class="swatch swatch-natural ${!app.hairColor ? "selected" : ""}" data-hc="" style="background:${natural}" title="Natural"></button>` +
      GAME_DATA.hairColors.map(c =>
        `<button class="swatch ${app.hairColor === c ? "selected" : ""}" data-hc="${c}" style="background:${c}" title="${c}"></button>`).join("");
    el("creator-haircolors").querySelectorAll(".swatch").forEach(b => b.addEventListener("click", () => {
      if (b.dataset.hc) app.hairColor = b.dataset.hc; else delete app.hairColor;
      renderOptions();
      updatePreview();
    }));
  }

  // ---------- 3D PREVIEW ----------
  function startPreview() {
    const canvas = el("creator-canvas");
    if (!preview) {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.setPixelRatio(window.Gfx ? Gfx.pixelRatio() : Math.min(window.devicePixelRatio || 1, 2));
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.0));
      const key = new THREE.DirectionalLight(0xfff4e0, 1.1);
      key.position.set(3, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x93c5fd, 0.5);
      rim.position.set(-4, 3, -3);
      scene.add(rim);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.12, 32), new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.8 }));
      disc.position.y = -0.06;
      scene.add(disc);
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
      camera.position.set(0, 1.25, 5.6);
      camera.lookAt(0, 0.92, 0);
      preview = { renderer, scene, camera, hero: null, raf: 0, clock: new THREE.Clock(), spin: 0 };

      let dragging = false, lastX = 0;
      canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener("pointermove", e => { if (dragging) { preview.spin += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
      canvas.addEventListener("pointerup", () => { dragging = false; });
    }
    if (!preview.hero) {
      preview.hero = HeroModels.create(draft.appearance);
      preview.scene.add(preview.hero.group);
    } else {
      preview.hero.setAppearance(draft.appearance);
    }
    resizePreview();
    cancelAnimationFrame(preview.raf);
    const loop = () => {
      preview.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, preview.clock.getDelta());
      preview.spin += dt * 0.35;
      preview.hero.group.rotation.y = preview.spin;
      preview.hero.update(dt);
      preview.renderer.render(preview.scene, preview.camera);
    };
    loop();
  }

  function resizePreview() {
    if (!preview) return;
    const canvas = el("creator-canvas");
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 420;
    preview.renderer.setSize(w, h, false);
    preview.camera.aspect = w / h;
    preview.camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resizePreview);

  function updatePreview(cheer = false) {
    if (!preview || !preview.hero) return;
    preview.hero.setAppearance(draft.appearance).then(() => { if (cheer) preview.hero.play("cheer"); });
  }

  function stopPreview() {
    if (preview) cancelAnimationFrame(preview.raf);
  }

  // ---------- CONFIRM ----------
  function confirm() {
    const acc = getActiveAccount();
    if (!acc) return;
    if (mode === "edit") {
      const char = getActiveChar();
      char.appearance = { ...draft.appearance };
      saveState();
      close();
      if (typeof buildThemeWorld === "function") buildThemeWorld();
      return;
    }
    const name = el("creator-name").value.trim().slice(0, 18);
    if (!name) {
      el("creator-name").focus();
      el("creator-name").classList.add("shake");
      setTimeout(() => el("creator-name").classList.remove("shake"), 500);
      return;
    }
    const char = createCharacter(0, name, "meadow", draft.charClass, null, { ...draft.appearance });
    acc.characters = [char];
    acc.activeSlotIndex = 0;
    acc.onboarding = { stage: "tutorial", step: 0 };
    Realm.saveMyAccount(true);
    window.pushRealmChat("System", `${name} the ${draft.charClass} has arrived in Hatchling Meadow!`);
    close();
    enterWorld();
  }

  document.addEventListener("DOMContentLoaded", () => {
    el("creator-confirm").addEventListener("click", confirm);
    el("creator-cancel").addEventListener("click", () => {
      if (mode === "new" && window.signOut) window.signOut(); else close();
    });
    el("creator-name").addEventListener("input", e => { draft.name = e.target.value; });
  });

  return { open, close };
})();
