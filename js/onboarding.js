// Pathbound Onboarding — Hatchling Meadow tutorial, egg hatching, and choosing a Path.
//
// Stages:  create → tutorial (steps below) → pathWait (needs approved chores) → done

window.Onboarding = (() => {
  const STEPS = [
    { id: "walk", title: "Walk over to Elder Wren", hint: "Use W A S D (or the joystick on a tablet). Hold Shift to walk slowly." },
    { id: "talk", title: "Talk to Elder Wren", hint: "Stand close and press F (or tap the ! button)." },
    { id: "camera", title: "Look around", hint: "Drag on the screen to spin the camera. Scroll or 🔍 to zoom." },
    { id: "gather", title: "Gather a Sun Crystal", hint: "Find the glowing yellow crystal, stand next to it, and press F." },
    { id: "chores", title: "Open your Chore Board", hint: "Tap 📜 Chores at the top. Real chores earn allowance, coins and loot!" },
    { id: "egg", title: "Pick up the egg from the Hatchery Nest", hint: "Follow the HATCHERY sign. Press F at the nest." },
    { id: "hatch", title: "Bring the egg to Elder Wren", hint: "Something is wiggling inside..." },
    { id: "battle", title: "Win a practice battle", hint: "Walk up to a critter in the Practice Meadow and press F." }
  ];
  const el = id => document.getElementById(id);
  let dialogQueue = null;

  const acc = () => getActiveAccount();
  const ob = () => (acc() ? acc().onboarding : null);
  const stepId = () => { const o = ob(); return o && o.stage === "tutorial" ? (STEPS[o.step] || {}).id : null; };
  const choresDone = () => (acc() ? acc().totalChoresDone : 0);
  // Phase 10: the 🧪 Playtest profile skips the chore gate (Dad doesn't do chores).
  const pathReady = () => Boolean(acc() && acc().isPlaytest) || choresDone() >= GAME_DATA.choresToUnlockPath;

  function advance(fromId) {
    const o = ob();
    if (!o || o.stage !== "tutorial" || stepId() !== fromId) return;
    o.step += 1;
    if (o.step >= STEPS.length) {
      o.stage = "pathWait";
      const a = acc();
      a.coins += 50; a.captureOrbs += 2; a.petTreats += 2;
      showPathboundToast("🎓 Tutorial complete!", a.isPlaytest ? "+50 Pet Coins, +2 Capture Orbs, +2 Treats. 🧪 Playtest: chores skipped — go touch the Path Stone!" : "+50 Pet Coins, +2 Capture Orbs, +2 Treats. Now finish 3 chores to unlock your Path!", "#4ade80");
      window.pushRealmChat("System", `${getActiveChar().name} finished the Hatchling Meadow tutorial!`);
    } else {
      showPathboundToast("✔ Step complete", STEPS[o.step].title, "#4ade80");
    }
    Realm.saveMyAccount(true);
    refresh();
  }

  // ---------- QUEST TRACKER ----------
  function refresh() {
    const tracker = el("quest-tracker");
    const o = ob();
    if (!tracker) return;
    if (o && o.stage === "done" && window.Journey && Journey.ensure(acc(), getActiveChar())) {
      Journey.renderTracker(); // Phase 9: the Journey takes over the tracker after the Path
      Journey.updateBadge();
    } else if (!o || o.stage === "done" || o.stage === "create" || acc().isGM) {
      tracker.classList.add("hidden");
      tracker.classList.remove("journey", "min");
      if (window.Journey) Journey.updateBadge();
    } else if (o.stage === "tutorial") {
      const s = STEPS[o.step];
      tracker.classList.remove("hidden", "journey", "min");
      tracker.innerHTML = `
        <div class="qt-label">Tutorial ${o.step + 1}/${STEPS.length}</div>
        <div class="qt-title">${s.title}</div>
        <div class="qt-hint">${s.hint}</div>`;
    } else if (o.stage === "pathWait") {
      tracker.classList.remove("hidden", "journey", "min");
      const done = Math.min(choresDone(), GAME_DATA.choresToUnlockPath);
      tracker.innerHTML = pathReady()
        ? `<div class="qt-label">Your Path awaits</div>
           <div class="qt-title">🔮 Go to the Path Stone!</div>
           <div class="qt-hint">It's glowing at the north end of the meadow.${acc().isPlaytest ? " (🧪 Playtest: chores skipped)" : ""}</div>`
        : `<div class="qt-label">Unlock your Path</div>
           <div class="qt-title">Chores approved: ${done}/${GAME_DATA.choresToUnlockPath}</div>
           <div class="qt-bar"><div style="width:${(done / GAME_DATA.choresToUnlockPath) * 100}%"></div></div>
           <div class="qt-hint">Do real chores, mark them in 📜 Chores, and get Dad's approval. Explore and catch critters meanwhile!</div>`;
    }
    // Egg in the nest only until it's picked up.
    const refs = window.tutorialRefs;
    if (refs && refs.nest) {
      const showEgg = o && o.stage === "tutorial" && o.step <= STEPS.findIndex(s => s.id === "egg");
      refs.nest.userData.egg.visible = Boolean(showEgg);
    }
  }

  // Polled checks (walking up to Elder, turning the camera).
  setInterval(() => {
    const id = stepId();
    if (!id || typeof playerMesh === "undefined" || !playerMesh) return;
    if (document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)")) return;
    if (id === "walk" && Math.hypot(playerMesh.position.x - 0, playerMesh.position.z + 5) < 3.4) advance("walk");
    if (id === "camera" && (window.cameraTurnTotal || 0) > 2.2) advance("camera");
  }, 300);

  function onStepEnter() {
    if (stepId() === "camera") window.cameraTurnTotal = 0;
  }

  // ---------- DIALOG ----------
  function say(speaker, lines, onDone) {
    dialogQueue = { speaker, lines: lines.slice(), onDone };
    el("dialog-box").classList.remove("hidden");
    nextLine();
  }
  function nextLine() {
    if (!dialogQueue) return;
    if (!dialogQueue.lines.length) {
      const done = dialogQueue.onDone;
      dialogQueue = null;
      el("dialog-box").classList.add("hidden");
      if (done) done();
      return;
    }
    el("dialog-speaker").textContent = dialogQueue.speaker;
    el("dialog-text").textContent = dialogQueue.lines.shift();
  }

  // ---------- WORLD HOOKS ----------
  function promptFor(obj) {
    const d = obj.userData;
    const o = ob();
    if (d.type === "npc") return `[F] Talk to ${d.label}`;
    if (d.type === "nest") return stepId() === "egg" ? "[F] Pick up the glowing egg" : "Hatchery Nest";
    if (d.type === "pathstone") {
      if (!o || o.stage === "done") return "Path Stone — your journey has begun";
      if (o.stage === "pathWait" && pathReady()) return "[F] Touch the Path Stone";
      return `[F] Path Stone (${Math.min(choresDone(), 3)}/3 chores)`;
    }
    return `[F] ${d.label || "Interact"}`;
  }

  function interact(obj) {
    const d = obj.userData;
    const name = (getActiveChar() || {}).name || "adventurer";
    const id = stepId();
    const o = ob();
    if (d.type === "npc" && d.id === "elder") {
      if (typeof playerHero !== "undefined" && playerHero) playerHero.play("interact");
      if (id === "walk" || id === "talk") {
        return say("Elder Wren", [
          `Welcome to Hatchling Meadow, ${name}! I'm Elder Wren.`,
          "Every great explorer in this land travels with a creature companion.",
          "Before I trust you with an egg, show me you can find your way around."
        ], () => { if (stepId() === "walk") advance("walk"); advance("talk"); onStepEnter(); });
      }
      if (id === "camera") return say("Elder Wren", ["Go on — take a look around! Drag the screen to turn your view."]);
      if (id === "gather") return say("Elder Wren", ["See that glowing yellow crystal to the east? Walk up to it and gather it."]);
      if (id === "chores") return say("Elder Wren", ["Explorers here grow stronger by helping at home.", "Open your 📜 Chore Board at the top of the screen and take a look."]);
      if (id === "egg") return say("Elder Wren", ["The Hatchery Nest is just to the west. Go fetch the egg — gently!"]);
      if (id === "hatch") return say("Elder Wren", ["Oh! It's wiggling! Hold it up — it's about to hatch!"], hatchEgg);
      if (id === "battle") return say("Elder Wren", ["Your little one is ready to practice. The critters in the Practice Meadow are friendly sparring partners."]);
      if (o && o.stage === "pathWait") {
        return pathReady()
          ? say("Elder Wren", ["The Path Stone is glowing! Go touch it and choose where your journey leads."])
          : say("Elder Wren", [
              "To leave the meadow you must choose a Path.",
              `The Path Stone opens once you've finished ${GAME_DATA.choresToUnlockPath} chores and your Dad has approved them.`,
              `You've done ${choresDone()} so far. Keep exploring and training until then!`
            ]);
      }
      return say("Elder Wren", ["Safe travels, explorer. Visit anytime!"]);
    }
    if (d.type === "nest" && id === "egg") {
      d.egg.visible = false;
      if (typeof playerHero !== "undefined" && playerHero) playerHero.play("pickup");
      showPathboundToast("🥚 You picked up the egg!", "It feels warm... bring it to Elder Wren.", "#facc15");
      advance("egg");
      return;
    }
    if (d.type === "pathstone") {
      if (o && o.stage === "pathWait" && pathReady()) return openPathSelect();
      if (o && o.stage === "done") return showPathboundToast("Path Stone", "Your Path is chosen. More paths may open someday...", "#a78bfa");
      return say("Path Stone", [`The stone hums softly. (${Math.min(choresDone(), 3)}/${GAME_DATA.choresToUnlockPath} chores approved)`]);
    }
  }

  function onGather() { advance("gather"); }
  function onBattle(outcome) { if (outcome === "won" || outcome === "captured") advance("battle"); }

  // ---------- EGG HATCH ----------
  function hatchEgg() {
    const overlay = el("hatch-overlay");
    overlay.classList.remove("hidden");
    overlay.dataset.phase = "wobble";
    if (window.Creatures && Creatures.portrait) Creatures.portrait("Hatchling"); // warm up the picture
    el("hatch-name-row").classList.add("hidden");
    el("hatch-title").textContent = "Your egg is hatching...";
    setTimeout(() => { overlay.dataset.phase = "crack"; }, 1600);
    setTimeout(() => {
      overlay.dataset.phase = "hatched";
      el("hatch-title").textContent = "🐣 A Hatchling is born!";
      // Phase 11: show the real Hatchling (3D portrait) instead of the 🐣 emoji.
      const baby = document.querySelector("#hatch-overlay .hatch-baby");
      const pic = window.Creatures && Creatures.portraitHtml ? Creatures.portraitHtml("Hatchling", "🐣", "Hatchling") : null;
      if (baby && pic) baby.innerHTML = pic;
      el("hatch-name-row").classList.remove("hidden");
      el("hatch-name").value = "";
      el("hatch-name").focus();
    }, 2800);
  }

  function confirmHatch() {
    const a = acc();
    const char = getActiveChar();
    const petName = el("hatch-name").value.trim().slice(0, 16) || "Sprout";
    const pet = createPet({ species: "Hatchling", name: petName, role: "Melee", art: "🐣", originTheme: "meadow" }, a.id);
    a.pets = [pet];
    char.activePetUid = pet.uid;
    el("hatch-overlay").classList.add("hidden");
    if (typeof createPetBillboard === "function") createPetBillboard(pet);
    if (typeof playerHero !== "undefined" && playerHero) playerHero.play("cheer");
    window.pushRealmChat("Milestone", `${char.name}'s egg hatched into ${petName}!`);
    advance("hatch");
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  }

  // ---------- PATH SELECT ----------
  let chosenPath = null;

  function openPathSelect() {
    chosenPath = null;
    const modal = el("path-modal");
    modal.classList.remove("hidden");
    renderPathStep();
  }

  function renderPathStep() {
    const body = el("path-modal-body");
    const pet = getActivePet();
    if (!chosenPath) {
      el("path-modal-title").textContent = "🔮 Choose Your Path";
      body.innerHTML = `<p class="path-sub">Your world — and your Hatchling — will change to match the Path you choose.</p>
        <div class="path-grid">${Object.entries(GAME_DATA.paths).map(([id, p]) => {
          const t = GAME_DATA.themes[id];
          return `<button class="path-card path-${id}" data-path="${id}">
            <span class="path-icon">${p.icon}</span>
            <h3>${t.name.split(" (")[0]}</h3>
            <p>${p.blurb}</p>
            <div class="path-pets">${t.starterPets.map(s => s.art).join(" ")}</div>
          </button>`;
        }).join("")}</div>`;
      body.querySelectorAll(".path-card").forEach(b => b.addEventListener("click", () => { chosenPath = b.dataset.path; renderPathStep(); }));
    } else {
      const t = GAME_DATA.themes[chosenPath];
      el("path-modal-title").textContent = `${GAME_DATA.paths[chosenPath].icon} ${t.name.split(" (")[0]}`;
      body.innerHTML = `<p class="path-sub">What will ${escapeHtml(pet ? pet.name : "your Hatchling")} grow into?</p>
        <div class="path-grid three">${t.starterPets.map((s, i) => `
          <button class="path-card form-card" data-form="${i}">
            <span class="path-icon form-portrait">${(window.Creatures && Creatures.portraitHtml(s.species, s.art, s.species)) || s.art}</span>
            <h3>${s.species}</h3>
            <p>${roleBlurb(s.role)}</p>
          </button>`).join("")}</div>
        <button class="btn-small" id="path-back">← Back to Paths</button>`;
      body.querySelectorAll(".form-card").forEach(b => b.addEventListener("click", () => choosePath(chosenPath, t.starterPets[Number(b.dataset.form)])));
      el("path-back").addEventListener("click", () => { chosenPath = null; renderPathStep(); });
    }
  }

  function roleBlurb(role) {
    return {
      Tank: "🛡️ Tank — tough and hard to knock out",
      Healer: "💚 Healer — keeps itself going with big heals",
      Melee: "⚔️ Melee — fierce up-close attacker",
      Ranged: "🏹 Ranged — hits hard from afar"
    }[role] || role;
  }

  function choosePath(pathId, form) {
    const a = acc();
    const char = getActiveChar();
    const pet = getActivePet();
    if (pet) {
      const keepName = pet.name && pet.name !== pet.species;
      pet.species = form.species;
      if (!keepName) pet.name = form.species;
      pet.role = form.role;
      pet.art = form.art;
      pet.originTheme = pathId;
      const base = petStatsForLevel(form.role, pet.level);
      const starMult = Math.pow(1.18, pet.stars - 1);
      pet.maxHp = Math.round(base.maxHp * starMult);
      pet.atk = Math.round(base.atk * starMult);
      pet.talents = {};
      pet.talentPoints = pet.level;
    }
    char.theme = pathId;
    a.onboarding.stage = "done";
    Realm.saveMyAccount(true);
    el("path-modal").classList.add("hidden");

    const flash = el("path-flash");
    flash.classList.remove("hidden");
    flash.className = `path-flash path-${pathId}`;
    setTimeout(() => {
      if (typeof buildThemeWorld === "function") buildThemeWorld();
      renderHUD();
      if (window.refreshPathboundLoops) window.refreshPathboundLoops();
      if (window.Zones) Zones.showBanner(Zones.current(getActiveChar()));
    }, 500);
    setTimeout(() => flash.classList.add("hidden"), 1600);

    const themeName = GAME_DATA.themes[pathId].name.split(" (")[0];
    showPathboundToast(`✨ Welcome to ${themeName}!`, `${pet ? pet.name : "Your Hatchling"} became a ${form.species}!`, "#a78bfa");
    if (window.Journey) {
      Journey.ensure(a, char);
      const g = Journey.guideFor(pathId);
      setTimeout(() => showPathboundToast(`🧭 Your Journey begins!`, `Find ${g.name} in town — the ❗ near the Waystone.`, "#4ade80"), 2200);
    }
    window.pushRealmChat("Milestone", `${char.name} chose the ${themeName} Path! Their Hatchling became a ${form.species}!`);
    refresh();
  }

  // ---------- HOOKS ----------
  document.addEventListener("DOMContentLoaded", () => {
    el("dialog-next").addEventListener("click", nextLine);
    el("hatch-confirm").addEventListener("click", confirmHatch);
    el("hatch-name").addEventListener("keydown", e => { if (e.key === "Enter") confirmHatch(); });
    el("path-close").addEventListener("click", () => el("path-modal").classList.add("hidden"));
    window.addEventListener("keydown", e => {
      if (!el("dialog-box").classList.contains("hidden") && (e.key === "Enter" || e.key === " " || e.key.toLowerCase() === "f")) {
        e.preventDefault(); e.stopPropagation(); nextLine();
      }
    }, true);
  });

  const prevOpened = window.onModalOpened;
  window.onModalOpened = function (modalId) {
    if (prevOpened) prevOpened(modalId);
    if (modalId === "modal-chores") advance("chores");
  };

  return { refresh, promptFor, interact, onGather, onBattle, say, STEPS };
})();
