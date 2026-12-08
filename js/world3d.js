// Pathbound 3D World Engine (Three.js + Human-Proportioned Hero + Archetype 3D Pets + Collision + Signposts)

let scene, camera, renderer;
let playerMesh, petGroup, petRingMesh;
let playerLimbs = null;
let petLimbs = null;
let terrainGroup, propsGroup, interactiveObjects = [], animatedProps = [], obstacleColliders = [];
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
let worldClock = 0;
const PLAYER_RADIUS = 0.55;

window.touchMoveVector = window.touchMoveVector || { x: 0, y: 0 };

function makeLimbGeometry(radiusTop, radiusBottom, height, radialSegments = 12) {
  if (typeof THREE.CapsuleGeometry === "function") {
    const capRadius = Math.max(0.03, Math.min(radiusTop, radiusBottom) * 0.92);
    const cylHeight = Math.max(0.04, height - capRadius * 2);
    return new THREE.CapsuleGeometry(capRadius, cylHeight, 6, radialSegments);
  }
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments);
}

function setRightDragCursor(active) {
  document.body.style.cursor = active ? "none" : "";
}

function requestRightPointerLock() {
  const canvas = document.getElementById("game-canvas");
  if (!canvas || typeof canvas.requestPointerLock !== "function") return;
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === "function") {
      res.catch(() => {});
    }
  } catch (_) {}
}

function releasePointerLock() {
  const canvas = document.getElementById("game-canvas");
  if (document.pointerLockElement && (!canvas || document.pointerLockElement === canvas)) {
    try {
      const res = document.exitPointerLock();
      if (res && typeof res.catch === "function") {
        res.catch(() => {});
      }
    } catch (_) {}
  }
}

function clearMovementInputs() {
  keysPressed = {};
  window.touchMoveVector = { x: 0, y: 0 };
  forwardVelocity = 0;
  strafeVelocity = 0;
  isDraggingLeft = false;
  isDraggingRight = false;
  setRightDragCursor(false);
  releasePointerLock();
  updateWorldPrompt("");
}

function updateWorldPrompt(text) {
  let promptEl = document.getElementById("world-prompt");
  if (!promptEl && text) {
    const container = document.getElementById("world-container");
    if (!container) return;
    promptEl = document.createElement("div");
    promptEl.id = "world-prompt";
    promptEl.style.cssText = [
      "position:absolute",
      "left:50%",
      "bottom:132px",
      "transform:translateX(-50%)",
      "padding:6px 14px",
      "border-radius:999px",
      "background:rgba(15,23,42,0.88)",
      "border:1px solid rgba(250,204,21,0.65)",
      "color:#f8fafc",
      "font-size:13px",
      "font-weight:600",
      "letter-spacing:0.2px",
      "pointer-events:none",
      "z-index:18",
      "white-space:nowrap",
      "box-shadow:0 4px 14px rgba(0,0,0,0.4)"
    ].join(";");
    container.appendChild(promptEl);
  }
  if (!promptEl) return;
  if (!text) {
    promptEl.style.display = "none";
  } else {
    promptEl.textContent = text;
    promptEl.style.display = "block";
  }
}

function addCollider(x, z, radius) {
  obstacleColliders.push({ x, z, radius });
}

function resolveObstacleCollisions() {
  if (!playerMesh) return;
  for (let pass = 0; pass < 2; pass++) {
    for (const obs of obstacleColliders) {
      const dx = playerMesh.position.x - obs.x;
      const dz = playerMesh.position.z - obs.z;
      const distSq = dx * dx + dz * dz;
      const minDist = PLAYER_RADIUS + obs.radius;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        playerMesh.position.x += nx * overlap;
        playerMesh.position.z += nz * overlap;
      }
    }
  }
  playerMesh.position.x = Math.max(-38, Math.min(38, playerMesh.position.x));
  playerMesh.position.z = Math.max(-38, Math.min(38, playerMesh.position.z));
}

function createSignBoardSprite(title, bgHex = "#1e293b", borderHex = "#facc15", textHex = "#f8fafc") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = bgHex;
  ctx.fillRect(4, 4, 248, 64);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 64);

  ctx.fillStyle = textHex;
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.62, 1);
  return sprite;
}

function createWorldSignpost(x, y, z, title, accentHex = 0xeab308, bgCss = "#1e293b", borderCss = "#facc15") {
  const group = new THREE.Group();

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.11, 1.45, 8),
    new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 })
  );
  post.position.y = 0.725;
  post.castShadow = true;
  group.add(post);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.35 })
  );
  cap.position.y = 1.48;
  group.add(cap);

  const labelSprite = createSignBoardSprite(title, bgCss, borderCss);
  labelSprite.position.set(0, 1.92, 0);
  group.add(labelSprite);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.25);
}

function isImageArt(art) {
  if (typeof art !== "string") return false;
  const trimmed = art.trim();
  return (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("assets/") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../") ||
    /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(trimmed)
  );
}

window.renderArtHtml = function(art, label = "Art") {
  const value = art || "🦊";
  if (isImageArt(value)) {
    return `<img src="${value}" alt="${label}" />`;
  }
  return `<span>${value}</span>`;
};

function createGroundTexture(themeName) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  if (themeName === "starlight") {
    ctx.fillStyle = "#162038";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.24)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(168, 85, 247, 0.14)";
    ctx.beginPath();
    ctx.arc(128, 128, 64, 0, Math.PI * 2);
    ctx.fill();
  } else if (themeName === "citadel") {
    ctx.fillStyle = "#313642";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(234, 179, 8, 0.18)";
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        ctx.strokeRect(x + 2, y + 2, 60, 60);
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.09)";
        ctx.fillRect(x + 4, y + 4, 56, 56);
      }
    }
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
      ctx.fillRect((i * 37) % 256, (i * 73) % 256, 3, 3);
    }
  } else {
    ctx.fillStyle = "#3b7a3e";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {
      const gx = (i * 53) % 256;
      const gy = (i * 97) % 256;
      ctx.fillStyle = i % 3 === 0 ? "rgba(134, 239, 172, 0.22)" : "rgba(20, 83, 45, 0.25)";
      ctx.fillRect(gx, gy, 2, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

function init3DWorld() {
  const container = document.getElementById("world-container");
  const canvas = document.getElementById("game-canvas");
  if (!container || !canvas || typeof THREE === "undefined") return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.FogExp2(0x87ceeb, 0.014);

  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.88);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.08);
  dirLight.position.set(14, 24, 12);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
  rimLight.position.set(-12, 10, -14);
  scene.add(rimLight);

  buildThemeWorld();
  setupEventListeners();
  animate();
}

function buildThemeWorld() {
  if (!scene) return;
  if (terrainGroup) scene.remove(terrainGroup);
  terrainGroup = new THREE.Group();
  propsGroup = new THREE.Group();
  interactiveObjects = [];
  animatedProps = [];
  obstacleColliders = [];

  const hasUser = Boolean(currentUserId && appState && appState.accounts && appState.accounts[currentUserId]);
  const char = hasUser ? getActiveChar() : { theme: "fablewood", peltStyle: "wolf" };
  const themeName = char && char.theme ? char.theme : "fablewood";
  const themeData = GAME_DATA.themes[themeName] || GAME_DATA.themes.fablewood;

  scene.background.setHex(themeData.skyColor);
  if (scene.fog) {
    scene.fog.color.setHex(themeData.skyColor);
    scene.fog.density = themeName === "starlight" ? 0.012 : 0.014;
  }

  const groundTex = createGroundTexture(themeName);
  const groundGeo = new THREE.PlaneGeometry(80, 80);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.85,
    metalness: themeName === "starlight" ? 0.25 : 0.08
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  terrainGroup.add(ground);

  createCourtyardPathsAndDais(themeName);
  createArenaBoundaryMarkers(themeName);
  createAmbientParticles(themeName);

  if (playerMesh) {
    scene.remove(playerMesh);
    playerMesh = null;
  }
  playerLimbs = null;

  if (themeName === "citadel") {
    playerMesh = createBeastKinAvatar(char ? char.peltStyle : "wolf");
  } else {
    playerMesh = createStyledExplorer(themeName);
  }

  playerYaw = 0;
  cameraOrbitYaw = 0;
  forwardVelocity = 0;
  strafeVelocity = 0;
  playerMesh.position.set(0, 0, 0);
  playerMesh.rotation.y = playerYaw;
  scene.add(playerMesh);

  if (hasUser) {
    createPetBillboard(getActivePet());
  }

  if (themeName === "fablewood") {
    createTree(-6, 0, -6);
    createTree(6, 0, -8);
    createTree(-11, 0, 5);
    createTree(11, 0, 6);
    createTree(-13, 0, -9);
    createTree(13, 0, -9);
    createTree(-14, 0, 1);
    createTree(14, 0, -1);

    createBush(-3.5, 0, -4.5);
    createBush(7.5, 0, -3.5);
    createBush(-7.5, 0, 8.5);
    createBush(9.5, 0, 8.5);
    createBush(-5.2, 0, 6.2);
    createBush(6.2, 0, -5.2);

    createFlowerPatch(-3.2, 0, 2.8, 0xf43f5e);
    createFlowerPatch(4.8, 0, -2.4, 0xfacc15);
    createFlowerPatch(-6.8, 0, 7.2, 0x38bdf8);

    createMushroomCluster(-4.8, 0, 2.2, 0xef4444);
    createMushroomCluster(5.8, 0, 1.5, 0x38bdf8);
    createMushroomCluster(-8.5, 0, 5.5, 0xf59e0b);

    createRock(-2.5, 0, 5.5);
    createRock(8.5, 0, -1.5);
    createRock(-9, 0, -2);

    createWorldSignpost(2.2, 0, 2.2, "BEAST TRIAL", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(-6.2, 0, -2.5, "GROVE FOES", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(-5.8, 0, 2.5, "GOLD VEIN", 0xeab308, "#422006", "#facc15");
    createWorldSignpost(7.8, 0, 2.0, "ORB SHRINE", 0x38bdf8, "#082f49", "#38bdf8");

    createResourceNode(-7.5, 0, 2.5, "gold", "Sunlit Gold Vein");
    createResourceNode(9.5, 0, 2.0, "orb", "Ancient Capture Shrine");
    createResourceNode(-4.5, 0, 9.5, "gold", "Meadow Coin Cache");

    createTallGrass(4, 0, 4, "Tall Meadow Grass (Wild Battle Zone)", "fablewood");
    createTallGrass(-8, 0, -4, "Deep Grove Grass (Wild Battle Zone)", "fablewood");
  } else if (themeName === "starlight") {
    createSciFiConsole(-5, 0, -5);
    createSciFiConsole(5.5, 0, 5.5);
    createSciFiPylon(6.5, 0, -6);
    createSciFiPylon(-7.5, 0, 3);
    createSciFiPylon(8.5, 0, 7.5);
    createSciFiPylon(-9.5, 0, -8.5);
    createSciFiPylon(10.5, 0, -2.5);
    createSciFiPylon(-10.5, 0, 8.5);

    createRock(-3, 0, 6);
    createRock(2, 0, -8);
    createRock(9.5, 0, 2.5);

    createWorldSignpost(2.2, 0, 2.2, "NEBULA FOES", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(-6.2, 0, 7.0, "RIFT FOES", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(-5.3, 0, -2.5, "ALLOY NODE", 0xeab308, "#422006", "#facc15");
    createWorldSignpost(6.8, 0, -1.5, "STASIS ORB", 0x38bdf8, "#082f49", "#38bdf8");

    createResourceNode(-7.0, 0, -2.5, "gold", "Starlight Alloy Node");
    createResourceNode(8.5, 0, -1.5, "orb", "Stasis Beacon");
    createResourceNode(-3.5, 0, 9.5, "gold", "Nebula Core Cache");

    createTallGrass(4, 0, 4, "Plasma Nebula Cloud (Wild Encounter)", "starlight");
    createTallGrass(-8, 0, 7, "Astral Rift Patch (Wild Encounter)", "starlight");
  } else {
    createCastlePillar(-6, 0, -6);
    createCastlePillar(6, 0, -6);
    createCastlePillar(-11, 0, 4);
    createCastlePillar(11, 0, 4);
    createCastlePillar(-11, 0, -10);
    createCastlePillar(11, 0, -10);

    createCitadelBanner(-6, 0, -6.75, 0xb91c1c, 0xfacc15);
    createCitadelBanner(6, 0, -6.75, 0xb91c1c, 0xfacc15);
    createCitadelBanner(-11, 0, 3.25, 0x1d4ed8, 0xfacc15);
    createCitadelBanner(11, 0, 3.25, 0x1d4ed8, 0xfacc15);

    createCitadelBrazier(-6, 0, -3.5);
    createCitadelBrazier(6, 0, -3.5);
    createCitadelBrazier(-9.5, 0, 1.5);
    createCitadelBrazier(9.5, 0, 1.5);

    createFloatingRunestone(0, 0, -11.5, 0xeab308);
    createFloatingRunestone(-8.5, 0, -8.5, 0x38bdf8);
    createFloatingRunestone(8.5, 0, -8.5, 0xa855f7);

    createTrainingDummy(-4.5, 0, -1.5);
    createTrainingDummy(4.5, 0, -1.5);

    createRock(-3, 0, 6.5);
    createRock(8.5, 0, -2.5);
    createRock(-8.5, 0, 8.5);

    createWorldSignpost(3.5, 0, 5.5, "BEAST TRIAL", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(-5.5, 0, -2.5, "BASTION FOES", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(5.5, 0, -7.5, "SANCTUM FOES", 0xef4444, "#450a0a", "#f87171");
    createWorldSignpost(-5.8, 0, 4.5, "GOLD VEIN", 0xeab308, "#422006", "#facc15");
    createWorldSignpost(7.8, 0, 6.5, "ORB SHRINE", 0x38bdf8, "#082f49", "#38bdf8");

    createResourceNode(-7.5, 0, 4.5, "gold", "Citadel Gold Vein");
    createResourceNode(9.5, 0, 6.5, "orb", "Valor Capture Shrine");
    createResourceNode(-4.5, 0, 10.5, "gold", "Armory Coin Chest");
    createResourceNode(0, 0, 9.5, "orb", "Runic Capture Crystal");

    createTallGrass(5.5, 0, 5.5, "Citadel Beast Trials", "citadel");
    createTallGrass(-7.5, 0, -2.5, "Outer Bastion Beast Grounds", "citadel");
    createTallGrass(7.5, 0, -7.5, "Sanctum Stalker Pit", "citadel");
  }

  terrainGroup.add(propsGroup);
  scene.add(terrainGroup);
}

function createAmbientParticles(themeName) {
  const colorHex = themeName === "starlight" ? 0x38bdf8 : (themeName === "citadel" ? 0xfacc15 : 0xfef08a);
  const moteGeo = new THREE.SphereGeometry(0.05, 6, 6);
  const moteMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 });

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 4 + (i % 4) * 3.2;
    const mx = Math.cos(angle) * radius;
    const mz = Math.sin(angle) * radius;
    const baseY = 1.1 + (i % 3) * 0.55;
    const mote = new THREE.Mesh(moteGeo, moteMat);
    mote.position.set(mx, baseY, mz);
    propsGroup.add(mote);
    animatedProps.push({ type: "float", mesh: mote, baseY, phase: i * 0.9 });
  }
}

function createFlowerPatch(x, y, z, petalHex = 0xf43f5e) {
  const group = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
  const petalMat = new THREE.MeshStandardMaterial({ color: petalHex, roughness: 0.6 });

  for (let i = 0; i < 5; i++) {
    const ox = Math.cos(i * 1.3) * 0.35;
    const oz = Math.sin(i * 1.7) * 0.35;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.25, 6), stemMat);
    stem.position.set(ox, 0.125, oz);
    group.add(stem);

    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), petalMat);
    flower.position.set(ox, 0.26, oz);
    group.add(flower);
  }
  group.position.set(x, y, z);
  propsGroup.add(group);
}

function createMushroomCluster(x, y, z, capHex = 0xef4444) {
  const group = new THREE.Group();
  const offsets = [
    [0, 0, 1.0],
    [0.35, 0.2, 0.72],
    [-0.3, -0.15, 0.62]
  ];
  offsets.forEach(([ox, oz, scale]) => {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.11 * scale, 0.42 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 })
    );
    stem.position.set(ox, 0.21 * scale, oz);
    stem.castShadow = true;
    group.add(stem);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.24 * scale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: capHex, roughness: 0.6 })
    );
    cap.position.set(ox, 0.36 * scale, oz);
    cap.castShadow = true;
    group.add(cap);
  });

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.45);
}

function attachArticulatedLimbs(group, limbHex, trimHex) {
  const legGeo = makeLimbGeometry(0.115, 0.088, 0.82, 12);
  const legMat = new THREE.MeshStandardMaterial({ color: limbHex, roughness: 0.68 });

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.82, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, legMat);
  leftLegMesh.position.y = -0.41;
  leftLegMesh.castShadow = true;
  leftLegPivot.add(leftLegMesh);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.82, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, legMat);
  rightLegMesh.position.y = -0.41;
  rightLegMesh.castShadow = true;
  rightLegPivot.add(rightLegMesh);
  group.add(rightLegPivot);

  const armGeo = makeLimbGeometry(0.092, 0.072, 0.72, 12);
  const armMat = new THREE.MeshStandardMaterial({ color: trimHex || limbHex, roughness: 0.62 });

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.46, 1.56, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, armMat);
  leftArmMesh.position.y = -0.34;
  leftArmMesh.castShadow = true;
  leftArmPivot.add(leftArmMesh);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.46, 1.56, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, armMat);
  rightArmMesh.position.y = -0.34;
  rightArmMesh.castShadow = true;
  rightArmPivot.add(rightArmMesh);
  group.add(rightArmPivot);

  playerLimbs = { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot };
}

function addHeroFrontAndBackDetails(group, options = {}) {
  const {
    packColor = 0x78350f,
    capeColor = 0x991b1b,
    trimColor = 0xfacc15,
    eyeColor = 0x0f172a,
    hasCape = true,
    hasPauldrons = false
  } = options;

  const eyeGeo = new THREE.SphereGeometry(0.045, 10, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.1, 1.98, 0.25);
  group.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.1, 1.98, 0.25);
  group.add(rightEye);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.31, 0.11, 16),
    new THREE.MeshStandardMaterial({ color: trimColor, metalness: 0.5, roughness: 0.35 })
  );
  belt.scale.set(1.12, 1, 0.68);
  belt.position.set(0, 0.86, 0);
  belt.castShadow = true;
  group.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.11, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: trimColor, emissiveIntensity: 0.35 })
  );
  buckle.position.set(0, 0.86, 0.22);
  group.add(buckle);

  const pack = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 12),
    new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.78 })
  );
  pack.scale.set(1.05, 1.25, 0.55);
  pack.position.set(0, 1.3, -0.25);
  pack.castShadow = true;
  group.add(pack);

  if (hasCape) {
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.38, 0.92, 14, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({
        color: capeColor,
        roughness: 0.78,
        side: THREE.DoubleSide
      })
    );
    cape.position.set(0, 1.18, -0.11);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    group.add(cape);
  }

  if (hasPauldrons) {
    const pauldronGeo = new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const pauldronMat = new THREE.MeshStandardMaterial({
      color: trimColor,
      metalness: 0.45,
      roughness: 0.38
    });
    const lPad = new THREE.Mesh(pauldronGeo, pauldronMat);
    lPad.position.set(-0.44, 1.6, 0);
    lPad.rotation.z = 0.22;
    lPad.castShadow = true;
    group.add(lPad);

    const rPad = new THREE.Mesh(pauldronGeo, pauldronMat);
    rPad.position.set(0.44, 1.6, 0);
    rPad.rotation.z = -0.22;
    rPad.castShadow = true;
    group.add(rPad);
  }
}

function createStyledExplorer(themeName) {
  const group = new THREE.Group();
  const isStar = themeName === "starlight";

  attachArticulatedLimbs(group, isStar ? 0x1e293b : 0x3f2e21, isStar ? 0x0284c7 : 0x2563eb);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.28, 0.82, 16),
    new THREE.MeshStandardMaterial({
      color: isStar ? 0x0284c7 : 0x2563eb,
      roughness: 0.45,
      metalness: isStar ? 0.35 : 0.1
    })
  );
  torso.scale.set(1.1, 1, 0.66);
  torso.position.y = 1.24;
  torso.castShadow = true;
  group.add(torso);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.11, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: isStar ? 0xe0f2fe : 0xfde68a, roughness: 0.5 })
  );
  neck.position.y = 1.7;
  group.add(neck);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 16, 14),
    new THREE.MeshStandardMaterial({
      color: isStar ? 0xe0f2fe : 0xfde68a,
      roughness: 0.48
    })
  );
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 1.98;
  head.castShadow = true;
  group.add(head);

  if (isStar) {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.11, 16, 1, false, -0.7, 1.4),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.75
      })
    );
    visor.position.set(0, 2.0, 0.02);
    group.add(visor);

    addHeroFrontAndBackDetails(group, {
      packColor: 0x1e293b,
      capeColor: 0x0369a1,
      trimColor: 0x38bdf8,
      eyeColor: 0x0f172a,
      hasCape: true,
      hasPauldrons: true
    });
  } else {
    addHeroFrontAndBackDetails(group, {
      packColor: 0x78350f,
      capeColor: 0x15803d,
      trimColor: 0xfacc15,
      eyeColor: 0x1e293b,
      hasCape: true,
      hasPauldrons: false
    });
  }

  return group;
}

function createBeastKinAvatar(peltStyle = "wolf") {
  const group = new THREE.Group();

  const styles = {
    wolf: { body: 0x27272a, pelt: 0xb45309, trim: 0xeab308, cape: 0x991b1b },
    gryphon: { body: 0x1e293b, pelt: 0x38bdf8, trim: 0xf59e0b, cape: 0x1d4ed8 },
    bear: { body: 0x292524, pelt: 0x78350f, trim: 0xd97706, cape: 0x7c2d12 },
    shadow: { body: 0x09090b, pelt: 0x581c87, trim: 0xa855f7, cape: 0x4c1d95 }
  };
  const cfg = styles[peltStyle] || styles.wolf;

  attachArticulatedLimbs(group, cfg.body, cfg.pelt);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.29, 0.84, 16),
    new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.55, metalness: 0.15 })
  );
  torso.scale.set(1.1, 1, 0.68);
  torso.position.y = 1.25;
  torso.castShadow = true;
  group.add(torso);

  const pelt = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 14, 12),
    new THREE.MeshStandardMaterial({ color: cfg.pelt, roughness: 0.82 })
  );
  pelt.scale.set(1.25, 0.42, 0.78);
  pelt.position.y = 1.62;
  pelt.castShadow = true;
  group.add(pelt);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.5 })
  );
  neck.position.y = 1.72;
  group.add(neck);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 16, 14),
    new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.48 })
  );
  head.scale.set(0.94, 1.06, 0.98);
  head.position.y = 2.0;
  head.castShadow = true;
  group.add(head);

  const earGeo = new THREE.ConeGeometry(0.085, 0.26, 8);
  const earMat = new THREE.MeshStandardMaterial({
    color: cfg.trim,
    emissive: cfg.trim,
    emissiveIntensity: 0.18
  });

  const leftEar = new THREE.Mesh(earGeo, earMat);
  leftEar.position.set(-0.16, 2.34, 0);
  leftEar.rotation.z = 0.24;
  group.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, earMat);
  rightEar.position.set(0.16, 2.34, 0);
  rightEar.rotation.z = -0.24;
  group.add(rightEar);

  addHeroFrontAndBackDetails(group, {
    packColor: cfg.pelt,
    capeColor: cfg.cape,
    trimColor: cfg.trim,
    eyeColor: 0x111827,
    hasCape: true,
    hasPauldrons: true
  });

  return group;
}

function createCourtyardPathsAndDais(themeName) {
  const accentColor = themeName === "starlight" ? 0x1e3a8a : (themeName === "citadel" ? 0x713f12 : 0x3f6212);
  const trimColor = themeName === "starlight" ? 0x38bdf8 : (themeName === "citadel" ? 0xeab308 : 0xa3e635);

  const daisGeo = new THREE.CylinderGeometry(3.2, 3.6, 0.14, 28);
  const daisMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.7, metalness: 0.2 });
  const dais = new THREE.Mesh(daisGeo, daisMat);
  dais.position.set(0, 0.07, 0);
  dais.receiveShadow = true;
  propsGroup.add(dais);

  const ringGeo = new THREE.RingGeometry(3.35, 3.55, 36);
  const ringMat = new THREE.MeshBasicMaterial({ color: trimColor, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.02, 0);
  propsGroup.add(ring);

  const pathMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const northPath = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 11), pathMat);
  northPath.position.set(0, 0.02, -6.5);
  northPath.receiveShadow = true;
  propsGroup.add(northPath);

  const eastPath = new THREE.Mesh(new THREE.BoxGeometry(9, 0.04, 2.2), pathMat);
  eastPath.position.set(5.5, 0.02, 4.5);
  eastPath.rotation.y = 0.2;
  eastPath.receiveShadow = true;
  propsGroup.add(eastPath);
}

function createArenaBoundaryMarkers(themeName) {
  const markerGeo = new THREE.CylinderGeometry(0.36, 0.44, 1.35, 10);
  const color = themeName === "starlight" ? 0x38bdf8 : (themeName === "citadel" ? 0xca8a04 : 0x4d7c0f);
  const markerMat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.2 });

  const coords = [
    [-16, -16], [-8, -16], [0, -16], [8, -16], [16, -16],
    [-16, -8], [16, -8],
    [-16, 0], [16, 0],
    [-16, 8], [16, 8],
    [-16, 16], [-8, 16], [0, 16], [8, 16], [16, 16]
  ];
  coords.forEach(([mx, mz]) => {
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.position.set(mx, 0.68, mz);
    m.castShadow = true;
    m.receiveShadow = true;
    propsGroup.add(m);
    addCollider(mx, mz, 0.45);
  });
}

function createCitadelBanner(x, y, z, clothHex, trimHex) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.7, roughness: 0.3 })
  );
  pole.position.y = 2.6;
  group.add(pole);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 1.45, 0.08),
    new THREE.MeshStandardMaterial({ color: clothHex, roughness: 0.8 })
  );
  flag.position.set(0, 1.85, 0);
  flag.castShadow = true;
  group.add(flag);

  const hem = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.14, 0.1),
    new THREE.MeshStandardMaterial({ color: trimHex, metalness: 0.5, roughness: 0.4 })
  );
  hem.position.set(0, 1.12, 0);
  group.add(hem);

  group.position.set(x, y, z);
  propsGroup.add(group);
}

function createFloatingRunestone(x, y, z, colorHex) {
  const group = new THREE.Group();
  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.85, 0.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.8 })
  );
  ped.position.y = 0.25;
  ped.castShadow = true;
  group.add(ped);

  const stone = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 1),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.4
    })
  );
  stone.position.y = 1.65;
  stone.castShadow = true;
  group.add(stone);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.78);
  animatedProps.push({ type: "float", mesh: stone, baseY: 1.65, phase: x + z });
}

function createTrainingDummy(x, y, z) {
  const group = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 1.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  post.position.y = 0.75;
  post.castShadow = true;
  group.add(post);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.95, 12),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 })
  );
  torso.position.y = 1.35;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.75 })
  );
  head.position.y = 2.05;
  head.castShadow = true;
  group.add(head);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.48);
}

function createResourceNode(x, y, z, kind, label) {
  const group = new THREE.Group();
  const isOrb = kind === "orb";

  const nodeGeo = isOrb ? new THREE.OctahedronGeometry(0.48, 1) : new THREE.DodecahedronGeometry(0.52, 0);
  const colorHex = isOrb ? 0x38bdf8 : 0xfacc15;
  const nodeMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.5,
    roughness: 0.25,
    metalness: 0.5
  });
  const nodeMesh = new THREE.Mesh(nodeGeo, nodeMat);
  nodeMesh.position.y = 0.65;
  nodeMesh.castShadow = true;
  group.add(nodeMesh);

  const baseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.68, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
  );
  baseMesh.position.y = 0.1;
  group.add(baseMesh);

  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.92, 24),
    new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.02;
  group.add(ringMesh);

  group.position.set(x, y, z);
  group.userData = {
    type: "resource",
    kind,
    label,
    nodeMesh,
    nextAvailableAt: 0
  };

  propsGroup.add(group);
  addCollider(x, z, 0.58);
  interactiveObjects.push(group);
  animatedProps.push({ type: "float", mesh: nodeMesh, baseY: 0.65, phase: x * 1.7 + z });
}

function createRock(x, y, z) {
  const rockGeo = new THREE.DodecahedronGeometry(0.8, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.position.set(x, y + 0.36, z);
  rock.scale.set(1.3, 0.72, 1.1);
  rock.castShadow = true;
  rock.receiveShadow = true;
  propsGroup.add(rock);
  addCollider(x, z, 0.82);
}

function createTree(x, y, z) {
  const tree = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.4, 2.1, 12);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.05;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const lowerLeavesGeo = new THREE.SphereGeometry(1.32, 14, 12);
  const lowerLeavesMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  const lowerLeaves = new THREE.Mesh(lowerLeavesGeo, lowerLeavesMat);
  lowerLeaves.scale.set(1.1, 0.88, 1.1);
  lowerLeaves.position.y = 2.35;
  lowerLeaves.castShadow = true;
  tree.add(lowerLeaves);

  const upperLeavesGeo = new THREE.SphereGeometry(0.95, 14, 12);
  const upperLeavesMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 });
  const upperLeaves = new THREE.Mesh(upperLeavesGeo, upperLeavesMat);
  upperLeaves.scale.set(1.05, 0.9, 1.05);
  upperLeaves.position.y = 3.22;
  upperLeaves.castShadow = true;
  tree.add(upperLeaves);

  tree.position.set(x, y, z);
  propsGroup.add(tree);
  addCollider(x, z, 0.55);
}

function createBush(x, y, z) {
  const bushGeo = new THREE.SphereGeometry(0.62, 12, 10);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
  const bush = new THREE.Mesh(bushGeo, bushMat);
  bush.position.set(x, y + 0.42, z);
  bush.scale.set(1.22, 0.78, 1.12);
  bush.castShadow = true;
  propsGroup.add(bush);
  addCollider(x, z, 0.62);
}

function createSciFiConsole(x, y, z) {
  const group = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(1.6, 0.95, 1.05);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.48;
  base.castShadow = true;
  group.add(base);

  const screenGeo = new THREE.BoxGeometry(1.2, 0.35, 0.12);
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85
  });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.set(0, 1.05, 0.25);
  screen.rotation.x = -0.35;
  group.add(screen);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.85);
}

function createSciFiPylon(x, y, z) {
  const group = new THREE.Group();
  const colGeo = new THREE.CylinderGeometry(0.32, 0.42, 3.2, 10);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
  const col = new THREE.Mesh(colGeo, colMat);
  col.position.y = 1.6;
  col.castShadow = true;
  group.add(col);

  const coreGeo = new THREE.OctahedronGeometry(0.45, 1);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x7e22ce,
    emissiveIntensity: 0.8
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 3.65;
  group.add(core);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.52);
  animatedProps.push({ type: "float", mesh: core, baseY: 3.65, phase: x - z });
}

function createCastlePillar(x, y, z) {
  const group = new THREE.Group();
  const pGeo = new THREE.BoxGeometry(1.25, 3.2, 1.25);
  const pMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.75, metalness: 0.2 });
  const pMesh = new THREE.Mesh(pGeo, pMat);
  pMesh.position.y = 1.6;
  pMesh.castShadow = true;
  pMesh.receiveShadow = true;
  group.add(pMesh);

  const capGeo = new THREE.BoxGeometry(1.5, 0.35, 1.5);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.7 });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 3.35;
  cap.castShadow = true;
  group.add(cap);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.88);
}

function createCitadelBrazier(x, y, z) {
  const group = new THREE.Group();
  const bowlGeo = new THREE.CylinderGeometry(0.55, 0.32, 0.85, 10);
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, metalness: 0.6, roughness: 0.4 });
  const bowl = new THREE.Mesh(bowlGeo, bowlMat);
  bowl.position.y = 0.42;
  bowl.castShadow = true;
  group.add(bowl);

  const flameGeo = new THREE.ConeGeometry(0.38, 0.78, 9);
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xea580c,
    emissiveIntensity: 0.95
  });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.y = 1.15;
  group.add(flame);

  group.position.set(x, y, z);
  propsGroup.add(group);
  addCollider(x, z, 0.56);
  animatedProps.push({ type: "flame", mesh: flame, baseY: 1.15, phase: x * 2 + z });
}

function createTallGrass(x, y, z, label, themeName = "fablewood") {
  const zoneGroup = new THREE.Group();

  const grassGeo = new THREE.BoxGeometry(3.5, 0.22, 3.5);
  const grassMat = new THREE.MeshBasicMaterial({ color: 0x84cc16, wireframe: true });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.position.y = 0.11;
  zoneGroup.add(grass);

  const dangerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.15, 2.35, 32),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.025;
  zoneGroup.add(dangerRing);

  const bladeColor = themeName === "starlight" ? 0x38bdf8 : (themeName === "citadel" ? 0xa3e635 : 0x4ade80);
  const bladeGeo = new THREE.ConeGeometry(0.13, 0.92, 6);
  const bladeMat = new THREE.MeshStandardMaterial({ color: bladeColor, roughness: 0.7 });

  const blades = [];
  for (let gx = -1.4; gx <= 1.4; gx += 0.46) {
    for (let gz = -1.4; gz <= 1.4; gz += 0.46) {
      const jitterX = Math.sin(gx * 19 + gz * 7) * 0.12;
      const jitterZ = Math.cos(gx * 11 + gz * 23) * 0.12;
      const heightScale = 0.72 + (Math.abs(Math.sin(gx * 31 + gz * 13)) * 0.65);
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(gx + jitterX, 0.45 * heightScale, gz + jitterZ);
      blade.scale.set(1, heightScale, 1);
      blade.rotation.z = Math.sin(gx * 7 + gz * 5) * 0.18;
      blade.rotation.x = Math.cos(gx * 5 + gz * 9) * 0.18;
      blade.castShadow = true;
      zoneGroup.add(blade);
      blades.push(blade);
    }
  }

  zoneGroup.position.set(x, y, z);
  zoneGroup.userData = { type: "tallgrass", label };
  terrainGroup.add(zoneGroup);
  interactiveObjects.push(zoneGroup);
  animatedProps.push({ type: "sway", blades, phase: x + z });
}

function getPetArchetypeConfig(pet) {
  const raw = `${String((pet && pet.name) || "")} ${String((pet && pet.role) || "")} ${String((pet && pet.art) || "")}`.toLowerCase();

  if (raw.includes("bot") || raw.includes("mech") || raw.includes("golem") || raw.includes("iron") || raw.includes("unit") || raw.includes("🤖")) {
    return {
      archetype: "construct",
      primary: 0x475569,
      secondary: 0x1e293b,
      accent: 0x38bdf8,
      eye: 0x22d3ee
    };
  }
  if (raw.includes("drake") || raw.includes("wyvern") || raw.includes("dragon") || raw.includes("flame") || raw.includes("ember") || raw.includes("🐉") || raw.includes("🔥")) {
    return {
      archetype: "drake",
      primary: 0xb91c1c,
      secondary: 0x7f1d1d,
      accent: 0xfacc15,
      eye: 0xfef08a
    };
  }
  if (raw.includes("wisp") || raw.includes("spirit") || raw.includes("star") || raw.includes("void") || raw.includes("astral") || raw.includes("✨") || raw.includes("🔮")) {
    return {
      archetype: "wisp",
      primary: 0x6d28d9,
      secondary: 0x38bdf8,
      accent: 0xf472b6,
      eye: 0xffffff
    };
  }
  return {
    archetype: "beast",
    primary: 0xd97706,
    secondary: 0x78350f,
    accent: 0xfef3c7,
    eye: 0x111827
  };
}

function attachFourLeggedLimbs(group, legHex) {
  const legGeo = makeLimbGeometry(0.065, 0.055, 0.26, 8);
  const legMat = new THREE.MeshStandardMaterial({ color: legHex, roughness: 0.7 });

  const makePaw = (px, pz) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, 0.26, pz);
    const mesh = new THREE.Mesh(legGeo, legMat);
    mesh.position.y = -0.13;
    mesh.castShadow = true;
    pivot.add(mesh);
    group.add(pivot);
    return pivot;
  };

  petLimbs = {
    fl: makePaw(-0.18, 0.22),
    fr: makePaw(0.18, 0.22),
    bl: makePaw(-0.18, -0.22),
    br: makePaw(0.18, -0.22)
  };
}

function createSculptedPetMesh(pet) {
  petLimbs = null;
  const group = new THREE.Group();
  const cfg = getPetArchetypeConfig(pet);

  if (cfg.archetype === "wisp") {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 14),
      new THREE.MeshStandardMaterial({
        color: cfg.primary,
        emissive: cfg.secondary,
        emissiveIntensity: 0.65,
        roughness: 0.25
      })
    );
    core.scale.set(1.05, 1.15, 1.05);
    core.position.set(0, 0.68, 0);
    core.castShadow = true;
    group.add(core);

    const shardGeo = new THREE.ConeGeometry(0.08, 0.24, 8);
    const shardMat = new THREE.MeshStandardMaterial({
      color: cfg.accent,
      emissive: cfg.accent,
      emissiveIntensity: 0.5
    });
    const s1 = new THREE.Mesh(shardGeo, shardMat);
    s1.position.set(-0.24, 1.0, 0);
    s1.rotation.z = 0.35;
    group.add(s1);

    const s2 = new THREE.Mesh(shardGeo, shardMat);
    s2.position.set(0.24, 1.0, 0);
    s2.rotation.z = -0.35;
    group.add(s2);

    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.44, 10),
      new THREE.MeshStandardMaterial({ color: cfg.secondary, emissive: cfg.secondary, emissiveIntensity: 0.4 })
    );
    tail.position.set(0, 0.5, -0.34);
    tail.rotation.x = -1.1;
    group.add(tail);

    return group;
  }

  attachFourLeggedLimbs(group, cfg.secondary);

  const bodyGeo = new THREE.SphereGeometry(0.32, 16, 14);
  const body = new THREE.Mesh(
    bodyGeo,
    new THREE.MeshStandardMaterial({
      color: cfg.primary,
      roughness: cfg.archetype === "construct" ? 0.35 : 0.62,
      metalness: cfg.archetype === "construct" ? 0.55 : 0.1
    })
  );
  body.scale.set(0.95, 0.78, 1.25);
  body.position.set(0, 0.42, 0);
  body.castShadow = true;
  group.add(body);

  const headGeo = new THREE.SphereGeometry(0.25, 16, 14);
  const head = new THREE.Mesh(
    headGeo,
    new THREE.MeshStandardMaterial({ color: cfg.primary, roughness: 0.52 })
  );
  head.scale.set(1.05, 0.95, 1.1);
  head.position.set(0, 0.68, 0.34);
  head.castShadow = true;
  group.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.048, 10, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eye });
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.11, 0.71, 0.55);
  group.add(lEye);

  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.11, 0.71, 0.55);
  group.add(rEye);

  if (cfg.archetype === "construct") {
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: cfg.accent, emissive: cfg.accent, emissiveIntensity: 0.6 })
    );
    antenna.position.set(0, 0.98, 0.32);
    group.add(antenna);
  } else {
    const earGeo = cfg.archetype === "drake"
      ? new THREE.ConeGeometry(0.085, 0.3, 8)
      : new THREE.ConeGeometry(0.1, 0.24, 8);
    const earMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.6 });

    const lEar = new THREE.Mesh(earGeo, earMat);
    lEar.position.set(-0.15, 0.94, 0.32);
    lEar.rotation.z = 0.2;
    lEar.castShadow = true;
    group.add(lEar);

    const rEar = new THREE.Mesh(earGeo, earMat);
    rEar.position.set(0.15, 0.94, 0.32);
    rEar.rotation.z = -0.2;
    rEar.castShadow = true;
    group.add(rEar);

    if (cfg.archetype === "drake") {
      const wingGeo = new THREE.ConeGeometry(0.18, 0.45, 6);
      const wingMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.5 });
      const lWing = new THREE.Mesh(wingGeo, wingMat);
      lWing.position.set(-0.38, 0.56, -0.04);
      lWing.rotation.z = 1.15;
      group.add(lWing);

      const rWing = new THREE.Mesh(wingGeo, wingMat);
      rWing.position.set(0.38, 0.56, -0.04);
      rWing.rotation.z = -1.15;
      group.add(rWing);
    }

    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.44, 10),
      new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.62 })
    );
    tail.position.set(0, 0.54, -0.46);
    tail.rotation.x = -0.95;
    tail.castShadow = true;
    group.add(tail);
  }

  return group;
}

function createPetBillboard(pet) {
  if (petGroup) {
    scene.remove(petGroup);
    petGroup = null;
  }
  if (petRingMesh) {
    scene.remove(petRingMesh);
    petRingMesh = null;
  }
  if (!pet) return;

  const artValue = pet.art || "🦊";

  if (isImageArt(artValue)) {
    const loader = new THREE.TextureLoader();
    loader.load(artValue, tex => {
      if (!scene) return;
      petLimbs = null;
      const holder = new THREE.Group();
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(1.55, 1.55, 1);
      sprite.position.set(0, 0.78, 0);
      holder.add(sprite);
      holder.position.set(0.6, 0, -1.3);
      petGroup = holder;
      scene.add(petGroup);
    });
  } else {
    petGroup = createSculptedPetMesh(pet);
    petGroup.position.set(0.6, 0, -1.3);
    scene.add(petGroup);
  }

  const ringGeo = new THREE.RingGeometry(0.34, 0.48, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.42
  });
  petRingMesh = new THREE.Mesh(ringGeo, ringMat);
  petRingMesh.rotation.x = -Math.PI / 2;
  petRingMesh.position.set(0.6, 0.02, -1.3);
  scene.add(petRingMesh);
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

  document.addEventListener("pointerlockchange", () => {
    const canvas = document.getElementById("game-canvas");
    const locked = Boolean(canvas && document.pointerLockElement === canvas);
    if (!locked && isDraggingRight) {
      isDraggingRight = false;
      setRightDragCursor(false);
    }
  });

  document.addEventListener("contextmenu", e => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault();
  }, { capture: true });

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
      requestRightPointerLock();
    }
    previousMousePosition = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener("mousemove", e => {
    if (!isDraggingLeft && !isDraggingRight) return;

    const canvas = document.getElementById("game-canvas");
    const isLocked = Boolean(canvas && document.pointerLockElement === canvas);

    const dx = isLocked ? (e.movementX || 0) : (e.clientX - previousMousePosition.x);
    const dy = isLocked ? (e.movementY || 0) : (e.clientY - previousMousePosition.y);

    if (isDraggingLeft) {
      cameraOrbitYaw -= dx * 0.007;
      cameraPitch = Math.max(0.15, Math.min(1.25, cameraPitch + dy * 0.006));
    }

    if (isDraggingRight) {
      playerYaw -= dx * 0.007;
      cameraOrbitYaw = 0;
      cameraPitch = Math.max(0.15, Math.min(1.25, cameraPitch + dy * 0.006));
    }

    if (!isLocked) {
      previousMousePosition = { x: e.clientX, y: e.clientY };
    }
  });

  window.addEventListener("mouseup", e => {
    if (e.button === 0) isDraggingLeft = false;
    if (e.button === 2) {
      isDraggingRight = false;
      setRightDragCursor(false);
      releasePointerLock();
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

window.setBattleCooldown = function(ms = 4000) {
  battleCooldownUntil = Date.now() + ms;
};

function triggerEncounter(label) {
  if (typeof window.startWildBattle !== "function") {
    console.warn("startWildBattle is not loaded yet.");
    return;
  }
  battleCooldownUntil = Date.now() + 4000;
  clearMovementInputs();
  window.startWildBattle(label);
}

function gatherResourceNode(obj) {
  const now = Date.now();
  const data = obj.userData || {};
  if (data.nextAvailableAt && now < data.nextAvailableAt) return;

  data.nextAvailableAt = now + 15000;
  if (data.nodeMesh) {
    data.nodeMesh.visible = false;
  }

  const acc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
  if (acc) {
    if (data.kind === "orb") {
      acc.captureOrbs = (typeof acc.captureOrbs === "number" ? acc.captureOrbs : 3) + 1;
      if (typeof window.pushRealmChat === "function") {
        window.pushRealmChat("System", `Gathered ${data.label || "Capture Shrine"} (+1 Capture Orb)!`);
      }
    } else {
      const bonusCoins = 20;
      acc.coins = (acc.coins || 0) + bonusCoins;
      if (typeof window.pushRealmChat === "function") {
        window.pushRealmChat("System", `Gathered ${data.label || "Gold Vein"} (+${bonusCoins} Pet Coins)!`);
      }
    }
    if (typeof window.renderHUD === "function") window.renderHUD();
    if (typeof window.saveState === "function") window.saveState();
    if (typeof window.rollPathboundLoot === "function") {
      window.rollPathboundLoot(data.label || "Resource Node", 1);
    }
    if (typeof window.grantActivePetXp === "function") {
      window.grantActivePetXp(12, "Resource Gathering");
    }
  }
  }
}

function updateAnimatedProps() {
  const now = Date.now();
  animatedProps.forEach(item => {
    if (item.type === "float" && item.mesh) {
      item.mesh.position.y = item.baseY + Math.sin(worldClock * 1.8 + item.phase) * 0.16;
      item.mesh.rotation.y += 0.025;
    } else if (item.type === "flame" && item.mesh) {
      const flicker = 0.88 + Math.sin(worldClock * 7.5 + item.phase) * 0.18;
      item.mesh.scale.set(1, flicker, 1);
    } else if (item.type === "sway" && Array.isArray(item.blades)) {
      const wind = Math.sin(worldClock * 2.2 + item.phase) * 0.08;
      item.blades.forEach((b, idx) => {
        b.rotation.z = wind + Math.sin(idx) * 0.12;
      });
    }
  });

  interactiveObjects.forEach(obj => {
    const data = obj.userData || {};
    if (data.type === "resource" && data.nodeMesh && !data.nodeMesh.visible && now >= (data.nextAvailableAt || 0)) {
      data.nodeMesh.visible = true;
    }
  });
}

function updateLimbAnimation(speedRatio) {
  if (!playerLimbs) return;
  const clamped = Math.max(0, Math.min(1.4, speedRatio));
  const swingAngle = clamped > 0.04 ? Math.sin(worldClock * 4.4) * 0.62 * clamped : 0;

  playerLimbs.leftLegPivot.rotation.x += (swingAngle - playerLimbs.leftLegPivot.rotation.x) * 0.25;
  playerLimbs.rightLegPivot.rotation.x += (-swingAngle - playerLimbs.rightLegPivot.rotation.x) * 0.25;
  playerLimbs.leftArmPivot.rotation.x += (-swingAngle * 0.72 - playerLimbs.leftArmPivot.rotation.x) * 0.25;
  playerLimbs.rightArmPivot.rotation.x += (swingAngle * 0.72 - playerLimbs.rightArmPivot.rotation.x) * 0.25;
}

function updatePetLimbAnimation(speedRatio) {
  if (!petLimbs) return;
  const clamped = Math.max(0, Math.min(1.4, speedRatio));
  const stride = clamped > 0.04 ? Math.sin(worldClock * 5.2) * 0.55 * clamped : 0;

  petLimbs.fl.rotation.x += (stride - petLimbs.fl.rotation.x) * 0.25;
  petLimbs.fr.rotation.x += (-stride - petLimbs.fr.rotation.x) * 0.25;
  petLimbs.bl.rotation.x += (-stride - petLimbs.bl.rotation.x) * 0.25;
  petLimbs.br.rotation.x += (stride - petLimbs.br.rotation.x) * 0.25;
}

function updatePlayer() {
  if (!playerMesh || !camera) return;

  worldClock += 0.04;
  updateAnimatedProps();

  const modalOpen = Boolean(document.querySelector(".modal:not(.hidden)"));
  if (modalOpen) {
    forwardVelocity = 0;
    strafeVelocity = 0;
    updateLimbAnimation(0);
    updatePetLimbAnimation(0);
    updateWorldPrompt("");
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

  playerMesh.position.y = 0;
  playerMesh.rotation.y = playerYaw;

  const moveMag = Math.hypot(forwardVelocity, strafeVelocity);
  const speedRatio = moveMag / maxSpeed;
  updateLimbAnimation(speedRatio);

  const fwdX = Math.sin(playerYaw);
  const fwdZ = Math.cos(playerYaw);
  const leftX = -Math.cos(playerYaw);
  const leftZ = Math.sin(playerYaw);

  if (forwardVelocity !== 0 || strafeVelocity !== 0) {
    playerMesh.position.x += fwdX * forwardVelocity + leftX * strafeVelocity;
    playerMesh.position.z += fwdZ * forwardVelocity + leftZ * strafeVelocity;
    resolveObstacleCollisions();
  }

  const desiredPetX = playerMesh.position.x - fwdX * 1.45 + leftX * 0.65;
  const desiredPetZ = playerMesh.position.z - fwdZ * 1.45 + leftZ * 0.65;

  if (petGroup) {
    const prevX = petGroup.position.x;
    const prevZ = petGroup.position.z;
    petGroup.position.x += (desiredPetX - petGroup.position.x) * 0.09;
    petGroup.position.z += (desiredPetZ - petGroup.position.z) * 0.09;
    petGroup.position.y = 0;

    const petStepDist = Math.hypot(petGroup.position.x - prevX, petGroup.position.z - prevZ);
    updatePetLimbAnimation(Math.min(1.3, petStepDist / 0.065));

    const moveDx = petGroup.position.x - prevX;
    const moveDz = petGroup.position.z - prevZ;
    if (moveDx * moveDx + moveDz * moveDz > 0.00004) {
      const targetPetYaw = Math.atan2(moveDx, moveDz);
      petGroup.rotation.y = targetPetYaw;
    }
  }

  if (petRingMesh) {
    petRingMesh.position.x += (desiredPetX - petRingMesh.position.x) * 0.09;
    petRingMesh.position.z += (desiredPetZ - petRingMesh.position.z) * 0.09;
    petRingMesh.position.y = 0.02;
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
  if (modalOpen) {
    updateWorldPrompt("");
    return;
  }

  let nearInteractable = false;
  let activePromptText = "";
  const interactBtn = document.getElementById("btn-touch-interact");
  const now = Date.now();
  const pressedInteract = keysPressed["f"] || window.triggeredInteract || manualTrigger;

  for (const obj of interactiveObjects) {
    const dist = playerMesh.position.distanceTo(obj.position);
    const data = obj.userData || {};

    if (data.type === "resource") {
      const available = !data.nextAvailableAt || now >= data.nextAvailableAt;
      if (dist < 2.6 && available) {
        nearInteractable = true;
        activePromptText = `[F] Gather ${data.label || "Resource"}`;
        if (interactBtn) interactBtn.classList.remove("hidden");
        if (pressedInteract) {
          window.triggeredInteract = false;
          keysPressed["f"] = false;
          gatherResourceNode(obj);
          break;
        }
      }
    } else if (dist < 2.4) {
      nearInteractable = true;
      const onCooldown = now < battleCooldownUntil;
      activePromptText = onCooldown
        ? `${data.label || "Beast Trial"} (Safe cooldown...)`
        : `[F] or Step In: ${data.label || "Beast Trial"}`;
      if (interactBtn) interactBtn.classList.remove("hidden");

      const steppedIntoWildZone = dist < 1.85 && !onCooldown;
      if (steppedIntoWildZone || (pressedInteract && !onCooldown)) {
        window.triggeredInteract = false;
        triggerEncounter(data.label);
        break;
      }
    }
  }

  updateWorldPrompt(activePromptText);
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
