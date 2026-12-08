// Pathbound 3D World Engine (Three.js + Stylized Hero & Pets + Richer Biomes + Collision + Signposts)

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

function makeLimbGeometry(radiusTop, radiusBottom, height, radialSegments = 10) {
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
  const legGeo = makeLimbGeometry(0.13, 0.11, 0.56, 10);
  const legMat = new THREE.MeshStandardMaterial({ color: limbHex, roughness: 0.68 });

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.22, 0.56, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, legMat);
  leftLegMesh.position.y = -0.28;
  leftLegMesh.castShadow = true;
  leftLegPivot.add(leftLegMesh);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.22, 0.56, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, legMat);
  rightLegMesh.position.y = -0.28;
  rightLegMesh.castShadow = true;
  rightLegPivot.add(rightLegMesh);
  group.add(rightLegPivot);

  const armGeo = makeLimbGeometry(0.11, 0.095, 0.52, 10);
  const armMat = new THREE.MeshStandardMaterial({ color: trimHex || limbHex, roughness: 0.62 });

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.52, 1.32, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, armMat);
  leftArmMesh.position.y = -0.24;
  leftArmMesh.castShadow = true;
  leftArmPivot.add(leftArmMesh);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.52, 1.32, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, armMat);
  rightArmMesh.position.y = -0.24;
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

  // Front face details (+Z)
  const eyeGeo = new THREE.SphereGeometry(0.062, 10, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.14, 1.79, 0.31);
  group.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.14, 1.79, 0.31);
  group.add(rightEye);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.41, 0.43, 0.14, 14),
    new THREE.MeshStandardMaterial({ color: trimColor, metalness: 0.5, roughness: 0.35 })
  );
  belt.scale.set(1.05, 1, 0.72);
  belt.position.set(0, 0.64, 0);
  belt.castShadow = true;
  group.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: trimColor, emissiveIntensity: 0.35 })
  );
  buckle.scale.set(1.2, 1, 0.5);
  buckle.position.set(0, 0.64, 0.28);
  group.add(buckle);

  // Back silhouette (-Z): sculpted pack + flowing cloak
  const pack = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.78 })
  );
  pack.scale.set(1.05, 1.15, 0.62);
  pack.position.set(0, 1.06, -0.32);
  pack.castShadow = true;
  group.add(pack);

  if (hasCape) {
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.46, 0.76, 12, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({
        color: capeColor,
        roughness: 0.78,
        side: THREE.DoubleSide
      })
    );
    cape.position.set(0, 0.96, -0.14);
    cape.rotation.x = 0.18;
    cape.castShadow = true;
    group.add(cape);
  }

  if (hasPauldrons) {
    const pauldronGeo = new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const pauldronMat = new THREE.MeshStandardMaterial({
      color: trimColor,
      metalness: 0.45,
      roughness: 0.38
    });
    const lPad = new THREE.Mesh(pauldronGeo, pauldronMat);
    lPad.position.set(-0.5, 1.36, 0);
    lPad.rotation.z = 0.25;
    lPad.castShadow = true;
    group.add(lPad);

    const rPad = new THREE.Mesh(pauldronGeo, pauldronMat);
    rPad.position.set(0.5, 1.36, 0);
    rPad.rotation.z = -0.25;
    rPad.castShadow = true;
    group.add(rPad);
  }
}

function createStyledExplorer(themeName) {
  const group = new THREE.Group();
  const isStar = themeName === "starlight";

  attachArticulatedLimbs(group, isStar ? 0x1e293b : 0x3f2e21, isStar ? 0x0284c7 : 0x2563eb);

  const bodyGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.84, 14);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isStar ? 0x0284c7 : 0x2563eb,
    roughness: 0.45,
    metalness: isStar ? 0.35 : 0.1
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(1.12, 1, 0.78);
  body.position.y = 0.98;
  body.castShadow = true;
  group.add(body);

  const headGeo = new THREE.SphereGeometry(0.34, 16, 14);
  const headMat = new THREE.MeshStandardMaterial({
    color: isStar ? 0xe0f2fe : 0xfde68a,
    roughness: 0.48
  });
  const head = new THREE.Mesh(headGeo, headMat);
  head.scale.set(1.02, 1.05, 0.98);
  head.position.y = 1.75;
  head.castShadow = true;
  group.add(head);

  if (isStar) {
    const visorGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.16, 16, 1, false, -0.75, 1.5);
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75
    });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 1.78, 0.02);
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

  const bodyGeo = new THREE.CylinderGeometry(0.38, 0.43, 0.85, 14);
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.55, metalness: 0.15 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(1.12, 1, 0.8);
  body.position.y = 0.99;
  body.castShadow = true;
  group.add(body);

  const peltGeo = new THREE.SphereGeometry(0.46, 14, 12);
  const peltMat = new THREE.MeshStandardMaterial({ color: cfg.pelt, roughness: 0.82 });
  const pelt = new THREE.Mesh(peltGeo, peltMat);
  pelt.scale.set(1.28, 0.52, 0.88);
  pelt.position.y = 1.38;
  pelt.castShadow = true;
  group.add(pelt);

  const headGeo = new THREE.SphereGeometry(0.35, 16, 14);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.48 });
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 1.84;
  head.castShadow = true;
  group.add(head);

  const earGeo = new THREE.ConeGeometry(0.14, 0.38, 8);
  const earMat = new THREE.MeshStandardMaterial({
    color: cfg.trim,
    emissive: cfg.trim,
    emissiveIntensity: 0.18
  });

  const leftEar = new THREE.Mesh(earGeo, earMat);
  leftEar.position.set(-0.21, 2.32, 0);
  leftEar.rotation.z = 0.2;
  group.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, earMat);
  rightEar.position.set(0.21, 2.32, 0);
  rightEar.rotation.z = -0.2;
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
  pMesh
