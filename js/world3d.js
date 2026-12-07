// Pathbound 3D World Engine (Three.js + Classic WoW Mouse/Strafe & Zoom Controls)

let scene, camera, renderer;
let playerMesh, petSpriteMesh;
let terrainGroup, interactiveObjects = [];
let keysPressed = {};
let isDraggingLeft = false;
let isDraggingRight = false;
let previousMousePosition = { x: 0, y: 0 };
let playerYaw = 0;
let cameraOrbitYaw = 0;
let cameraPitch = 0.45;
let cameraDist = 8;
let targetCameraDist = 8;
let forwardVelocity = 0;
let strafeVelocity = 0;
let battleCooldownUntil = 0;

window.touchMoveVector = window.touchMoveVector || { x: 0, y: 0 };

function setRightDragCursor(active) {
  document.body.style.cursor = active ? "none" : "";
}

function clearMovementInputs() {
  keysPressed = {};
  window.touchMoveVector = { x: 0, y: 0 };
  forwardVelocity = 0;
  strafeVelocity = 0;
  isDraggingLeft = false;
  isDraggingRight = false;
  setRightDragCursor(false);
}

function init3DWorld() {
  const container = document.getElementById("world-container");
  const canvas = document.getElementById("game-canvas");
  if (!container || !canvas || typeof THREE === "undefined") return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);

  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
  dirLight.position.set(10, 20, 10);
  dirLight.castShadow = true;
  scene.add(dirLight);

  buildThemeWorld();
  setupEventListeners();
  animate();
}

function buildThemeWorld() {
  if (!scene) return;
  if (terrainGroup) scene.remove(terrainGroup);
  terrainGroup = new THREE.Group();
  interactiveObjects = [];

  const hasUser = Boolean(currentUserId && appState && appState.accounts && appState.accounts[currentUserId]);
  const char = hasUser ? getActiveChar() : { theme: "fablewood", peltStyle: "wolf" };
  const themeName = char && char.theme ? char.theme : "fablewood";
  const themeData = GAME_DATA.themes[themeName] || GAME_DATA.themes.fablewood;

  scene.background.setHex(themeData.skyColor);

  const groundGeo = new THREE.PlaneGeometry(80, 80);
  const groundMat = new THREE.MeshStandardMaterial({ color: themeData.groundColor, roughness: 0.8 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  terrainGroup.add(ground);

  if (playerMesh) {
    scene.remove(playerMesh);
    playerMesh = null;
  }

  if (themeName === "citadel") {
    playerMesh = createBeastKinAvatar(char ? char.peltStyle : "wolf");
  } else {
    const playerGeo = new THREE.BoxGeometry(0.8, 1.6, 0.8);
    const playerMat = new THREE.MeshStandardMaterial({
      color: themeName === "starlight" ? 0x38bdf8 : 0x3b82f6
    });
    playerMesh = new THREE.Mesh(playerGeo, playerMat);
    playerMesh.position.set(0, 0.8, 0);
    playerMesh.castShadow = true;
  }

  playerYaw = 0;
  cameraOrbitYaw = 0;
  forwardVelocity = 0;
  strafeVelocity = 0;
  playerMesh.rotation.y = playerYaw;
  scene.add(playerMesh);

  if (hasUser) {
    createPetBillboard(getActivePet());
  }

  if (themeName === "fablewood") {
    createTree(-6, 0, -6);
    createTree(6, 0, -8);
    createTallGrass(4, 0, 4, "Tall Meadow Grass (Wild Battle Zone)");
  } else if (themeName === "starlight") {
    createSciFiConsole(-5, 0, -5);
    createTallGrass(4, 0, 4, "Plasma Nebula Cloud (Wild Encounter)");
  } else {
    createCastlePillar(-6, 0, -6);
    createCastlePillar(6, 0, -6);
    createTallGrass(4, 0, 4, "Citadel Beast Trials");
  }

  scene.add(terrainGroup);
}

function createBeastKinAvatar(peltStyle = "wolf") {
  const group = new THREE.Group();

  const styles = {
    wolf: { body: 0x27272a, pelt: 0xb45309, trim: 0xeab308 },
    gryphon: { body: 0x1e293b, pelt: 0x38bdf8, trim: 0xf59e0b },
    bear: { body: 0x292524, pelt: 0x78350f, trim: 0xd97706 },
    shadow: { body: 0x09090b, pelt: 0x581c87, trim: 0xa855f7 }
  };
  const cfg = styles[peltStyle] || styles.wolf;

  const bodyGeo = new THREE.BoxGeometry(0.85, 1.25, 0.55);
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.6 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.9;
  body.castShadow = true;
  group.add(body);

  const peltGeo = new THREE.BoxGeometry(1.15, 0.42, 0.75);
  const peltMat = new THREE.MeshStandardMaterial({ color: cfg.pelt, roughness: 0.9 });
  const pelt = new THREE.Mesh(peltGeo, peltMat);
  pelt.position.y = 1.48;
  pelt.castShadow = true;
  group.add(pelt);

  const headGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1 });
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 1.92;
  head.castShadow = true;
  group.add(head);

  const earGeo = new THREE.ConeGeometry(0.16, 0.4, 6);
  const earMat = new THREE.MeshStandardMaterial({ color: cfg.trim });

  const leftEar = new THREE.Mesh(earGeo, earMat);
  leftEar.position.set(-0.22, 2.42, 0);
  leftEar.rotation.z = 0.18;
  group.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, earMat);
  rightEar.position.set(0.22, 2.42, 0);
  rightEar.rotation.z = -0.18;
  group.add(rightEar);

  group.position.set(0, 0, 0);
  return group;
}

function createTree(x, y, z) {
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.set(x, y + 1, z);

  const leavesGeo = new THREE.SphereGeometry(1.2, 8, 8);
  const leavesMat = new THREE.MeshStandardMaterial({ color: 0x2e8b57 });
  const leaves = new THREE.Mesh(leavesGeo, leavesMat);
  leaves.position.set(x, y + 2.4, z);

  terrainGroup.add(trunk);
  terrainGroup.add(leaves);
}

function createSciFiConsole(x, y, z) {
  const consoleGeo = new THREE.BoxGeometry(1.5, 1, 1);
  const consoleMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7 });
  const consoleMesh = new THREE.Mesh(consoleGeo, consoleMat);
  consoleMesh.position.set(x, y + 0.5, z);
  terrainGroup.add(consoleMesh);
}

function createCastlePillar(x, y, z) {
  const pGeo = new THREE.BoxGeometry(1.2, 3, 1.2);
  const pMat = new THREE.MeshStandardMaterial({ color: 0x52525b });
  const pMesh = new THREE.Mesh(pGeo, pMat);
  pMesh.position.set(x, y + 1.5, z);
  terrainGroup.add(pMesh);
}

function createTallGrass(x, y, z, label) {
  const grassGeo = new THREE.BoxGeometry(3, 0.2, 3);
  const grassMat = new THREE.MeshBasicMaterial({ color: 0x84cc16, wireframe: true });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.position.set(x, y + 0.1, z);
  grass.userData = { type: "tallgrass", label };
  terrainGroup.add(grass);
  interactiveObjects.push(grass);
}

function createPetBillboard(pet) {
  if (petSpriteMesh) {
    scene.remove(petSpriteMesh);
    petSpriteMesh = null;
  }
  if (!pet) return;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.font = "80px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pet.art || "🦊", 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture });
  petSpriteMesh = new THREE.Sprite(spriteMat);
  petSpriteMesh.scale.set(1.5, 1.5, 1);
  scene.add(petSpriteMesh);
}

function setupEventListeners() {
  window.addEventListener("keydown", e => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    keysPressed[e.key.toLowerCase()] = true;
  });

  window.addEventListener("keyup", e => {
    keysPressed[e.key.toLowerCase()] = false;
  });

  window.addEventListener("blur", clearMovementInputs);

  document.addEventListener("contextmenu", e => {
    if (e.target.closest(".modal:not(.hidden)") || e.target.closest("input, textarea, select")) return;
    e.preventDefault();
  });

  const camZone = document.getElementById("camera-touch-zone");
  if (camZone) {
    camZone.addEventListener("touchstart", e => {
      if (!e.touches || !e.touches.length) return;
      isDraggingLeft = true;
      previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });

    camZone.addEventListener("touchmove", e => {
      if (!isDraggingLeft || !e.touches || !e.touches.length) return;
      const dx = e.touches[0].clientX - previousMousePosition.x;
      const dy = e.touches[0].clientY - previousMousePosition.y;
      cameraOrbitYaw -= dx * 0.008;
      cameraPitch = Math.max(0.15, Math.min(1.25, cameraPitch + dy * 0.006));
      previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });

    camZone.addEventListener("touchend", () => {
      isDraggingLeft = false;
      window.touchMoveVector = { x: 0, y: 0 };
    });

    camZone.addEventListener("touchcancel", () => {
      isDraggingLeft = false;
      window.touchMoveVector = { x: 0, y: 0 };
    });
  }

  window.addEventListener("mousedown", e => {
    if (e.button !== 0 && e.button !== 2) return;
    if (e.target.closest(".modal:not(.hidden)") || e.target.closest("input, textarea, select, button")) return;
    if (e.button === 0) isDraggingLeft = true;
    if (e.button === 2) {
      isDraggingRight = true;
      setRightDragCursor(true);
    }
    previousMousePosition = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener("mousemove", e => {
    if (!isDraggingLeft && !isDraggingRight) return;
    const dx = e.clientX - previousMousePosition.x;
    const dy = e.clientY - previousMousePosition.y;

    if (isDraggingLeft) {
      cameraOrbitYaw -= dx * 0.007;
      cameraPitch = Math.max(0.15, Math.min(1.25, cameraPitch + dy * 0.006));
    }

    if (isDraggingRight) {
      playerYaw -= dx * 0.007;
      cameraOrbitYaw = 0;
      cameraPitch = Math.max(0.15, Math.min(1.25, cameraPitch + dy * 0.006));
    }

    previousMousePosition = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener("mouseup", e => {
    if (e.button === 0) isDraggingLeft = false;
    if (e.button === 2) {
      isDraggingRight = false;
      setRightDragCursor(false);
    }
  });

  window.addEventListener("wheel", e => {
    if (e.target.closest(".modal:not(.hidden)") || e.target.closest("input, textarea, select")) return;
    e.preventDefault();
    targetCameraDist = Math.max(4, Math.min(20, targetCameraDist + e.deltaY * 0.008));
  }, { passive: false });

  const zoomBtn = document.getElementById("btn-touch-zoom");
  if (zoomBtn) {
    zoomBtn.addEventListener("click", () => {
      const zoomSteps = [5, 9, 14, 19];
      const nextStep = zoomSteps.find(d => d > targetCameraDist + 0.5) ?? zoomSteps[0];
      targetCameraDist = nextStep;
    });
  }

  const jumpBtn = document.getElementById("btn-touch-jump");
  if (jumpBtn) {
    jumpBtn.addEventListener("click", () => checkInteractions(true));
  }

  const interactBtn = document.getElementById("btn-touch-interact");
  if (interactBtn) {
    interactBtn.addEventListener("click", () => {
      window.triggeredInteract = true;
      checkInteractions(true);
    });
  }
}

function triggerEncounter(label) {
  if (typeof window.startWildBattle !== "function") {
    console.warn("startWildBattle is not loaded yet.");
    return;
  }
  battleCooldownUntil = Date.now() + 2500;
  clearMovementInputs();
  window.startWildBattle(label);
}

function updatePlayer() {
  if (!playerMesh || !camera) return;

  const modalOpen = Boolean(document.querySelector(".modal:not(.hidden)"));
  if (modalOpen) {
    forwardVelocity = 0;
    strafeVelocity = 0;
    return;
  }

  const maxSpeed = 0.095;
  const turnSpeed = 0.045;

  const forwardInput =
    (keysPressed["w"] || keysPressed["arrowup"] ? 1 : 0) -
    (keysPressed["s"] || keysPressed["arrowdown"] ? 1 : 0) -
    (window.touchMoveVector ? window.touchMoveVector.y : 0);

  const turnInput =
    (keysPressed["a"] || keysPressed["arrowleft"] ? 1 : 0) -
    (keysPressed["d"] || keysPressed["arrowright"] ? 1 : 0);

  const strafeInput =
    (keysPressed["q"] ? 1 : 0) -
    (keysPressed["e"] ? 1 : 0) -
    (window.touchMoveVector ? window.touchMoveVector.x : 0);

  if (turnInput !== 0) {
    playerYaw += turnInput * turnSpeed;
  }

  const targetForwardVel = Math.max(-maxSpeed, Math.min(maxSpeed, forwardInput * maxSpeed));
  const targetStrafeVel = Math.max(-maxSpeed, Math.min(maxSpeed, strafeInput * maxSpeed));

  forwardVelocity += (targetForwardVel - forwardVelocity) * 0.25;
  strafeVelocity += (targetStrafeVel - strafeVelocity) * 0.25;

  if (Math.abs(forwardVelocity) < 0.001 && targetForwardVel === 0) forwardVelocity = 0;
  if (Math.abs(strafeVelocity) < 0.001 && targetStrafeVel === 0) strafeVelocity = 0;

  playerMesh.rotation.y = playerYaw;

  const fwdX = Math.sin(playerYaw);
  const fwdZ = Math.cos(playerYaw);
  const leftX = -Math.cos(playerYaw);
  const leftZ = Math.sin(playerYaw);

  if (forwardVelocity !== 0 || strafeVelocity !== 0) {
    playerMesh.position.x += fwdX * forwardVelocity + leftX * strafeVelocity;
    playerMesh.position.z += fwdZ * forwardVelocity + leftZ * strafeVelocity;

    playerMesh.position.x = Math.max(-38, Math.min(38, playerMesh.position.x));
    playerMesh.position.z = Math.max(-38, Math.min(38, playerMesh.position.z));
  }

  if (petSpriteMesh) {
    const backX = -fwdX * 1.4;
    const backZ = -fwdZ * 1.4;
    petSpriteMesh.position.set(
      playerMesh.position.x + backX,
      playerMesh.position.y + 0.6,
      playerMesh.position.z + backZ
    );
  }

  cameraDist += (targetCameraDist - cameraDist) * 0.18;
  const totalYaw = playerYaw + cameraOrbitYaw;
  const horizDist = Math.cos(cameraPitch) * cameraDist;
  const vertDist = Math.sin(cameraPitch) * cameraDist;

  const camX = playerMesh.position.x - Math.sin(totalYaw) * horizDist;
  const camZ = playerMesh.position.z - Math.cos(totalYaw) * horizDist;
  camera.position.set(camX, playerMesh.position.y + 0.8 + vertDist, camZ);
  camera.lookAt(playerMesh.position.x, playerMesh.position.y + 0.8, playerMesh.position.z);

  checkInteractions(false);
}

function checkInteractions(manualTrigger = false) {
  if (!playerMesh) return;
  const modalOpen = Boolean(document.querySelector(".modal:not(.hidden)"));
  if (modalOpen) return;

  let nearInteractable = false;
  const interactBtn = document.getElementById("btn-touch-interact");
  const now = Date.now();

  for (const obj of interactiveObjects) {
    const dist = playerMesh.position.distanceTo(obj.position);
    if (dist < 2.3) {
      nearInteractable = true;
      if (interactBtn) interactBtn.classList.remove("hidden");

      const steppedIntoWildZone = dist < 1.85 && now > battleCooldownUntil;
      const pressedInteract = keysPressed["f"] || window.triggeredInteract || manualTrigger;

      if (steppedIntoWildZone || pressedInteract) {
        window.triggeredInteract = false;
        triggerEncounter(obj.userData.label);
        break;
      }
    }
  }

  if (!nearInteractable && interactBtn) {
    interactBtn.classList.add("hidden");
  }
}

function animate() {
  requestAnimationFrame(animate);
  updatePlayer();
  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

window.addEventListener("resize", () => {
  const container = document.getElementById("world-container");
  if (!container || !renderer || !camera) return;
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
});

window.addEventListener("DOMContentLoaded", () => {
  init3DWorld();
});

window.onModalOpened = function(modalId) {
  clearMovementInputs();
  if (modalId === "modal-chars") {
    renderCharacterSlots();
  }
};

function renderCharacterSlots() {
  const acc = getActiveAccount();
  const list = document.getElementById("character-slots-list");
  if (!acc || !list) return;
  list.innerHTML = "";

  for (let i = 0; i < 3; i++) {
    const isUnlocked = i < acc.unlockedSlots;
    const char = acc.characters[i];
    const card = document.createElement("div");
    card.className = "profile-card";

    if (isUnlocked && char) {
      card.innerHTML = `
        <h3>Slot ${i + 1}: ${char.name}</h3>
        <p>Lvl ${char.level} • ${char.charClass}</p>
        <p><small>${GAME_DATA.themes[char.theme].name}</small></p>
        <button class="btn-action" style="margin-top:8px;" onclick="switchCharacterSlot(${i})">Play Slot</button>
      `;
    } else {
      card.innerHTML = `
        <h3>Slot ${i + 1} (Locked)</h3>
        <p>Cost: 300 Pet Coins</p>
        <button class="btn-action" style="margin-top:8px;" onclick="unlockSlot(${i})">Unlock Slot</button>
      `;
    }
    list.appendChild(card);
  }
}

window.switchCharacterSlot = function(index) {
  const acc = getActiveAccount();
  if (!acc.characters[index]) {
    acc.characters[index] = {
      slotId: index + 1,
      name: acc.displayName + " (Alt)",
      theme: acc.isGM ? "citadel" : (acc.characters[0].theme === "fablewood" ? "starlight" : "fablewood"),
      charClass: "Merchant",
      level: 1,
      xp: 0,
      talentPoints: 1,
      talents: {},
      freeResets: 1,
      resetCost: 100,
      activePetUid: acc.pets[0].uid,
      equippedSets: {},
      peltStyle: "wolf"
    };
  }
  acc.activeSlotIndex = index;
  saveState();
  buildThemeWorld();
  renderHUD();
  document.getElementById("modal-chars").classList.add("hidden");
};

window.unlockSlot = function(index) {
  const acc = getActiveAccount();
  if (acc.coins >= 300) {
    acc.coins -= 300;
    acc.unlockedSlots = Math.max(acc.unlockedSlots, index + 1);
    saveState();
    renderCharacterSlots();
    renderHUD();
  } else {
    alert("Not enough Pet Coins! Complete more chores or idle expeditions.");
  }
};
