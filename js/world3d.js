// Pathbound 3D World Engine (Three.js + Human-Proportioned Hero + Archetype 3D Pets + Collision + Signposts)

// Treat hex colors as sRGB so the procedural props look right next to the glTF models.
if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

let scene, camera, renderer;
let playerMesh, petGroup, petRingMesh;
let playerHero = null;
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
  tex.encoding = THREE.sRGBEncoding;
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
  tex.encoding = THREE.sRGBEncoding;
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
  renderer.outputEncoding = THREE.sRGBEncoding;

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
  npcHeroes.forEach(h => h.dispose());
  npcHeroes = [];
  wildCreatures = [];

  const hasUser = Boolean(currentUserId && getActiveChar());
  const char = hasUser ? getActiveChar() : { theme: "meadow", appearance: { look: "Knight" } };
  const themeName = GAME_DATA.themes[char.theme] ? char.theme : "fablewood";
  const themeData = GAME_DATA.themes[themeName];
  const visualTheme = themeName === "meadow" ? "fablewood" : themeName;

  scene.background.setHex(themeData.skyColor);
  if (scene.fog) {
    scene.fog.color.setHex(themeData.skyColor);
    scene.fog.density = themeName === "starlight" ? 0.012 : 0.014;
  }

  const groundTex = createGroundTexture(visualTheme);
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

  createCourtyardPathsAndDais(visualTheme);
  createArenaBoundaryMarkers(visualTheme);
  createAmbientParticles(visualTheme);

  if (playerMesh) scene.remove(playerMesh);
  const appearance = char.appearance || { look: "Knight", headgear: true, cape: true, gear: "none", tint: "#ffffff" };
  if (!playerHero) playerHero = HeroModels.create(appearance);
  else if (JSON.stringify(playerHero.appearance) !== JSON.stringify(appearance)) playerHero.setAppearance(appearance);
  playerMesh = playerHero.group;

  playerYaw = Math.PI;
  cameraYaw = Math.PI;
  moveSpeedCurrent = 0;
  playerMesh.position.set(0, 0, 4);
  playerMesh.rotation.y = playerYaw;
  scene.add(playerMesh);

  if (hasUser) {
    createPetBillboard(getActivePet());
  }

  if (themeName === "meadow") {
    buildTutorialMeadow();
  } else if (themeName === "fablewood") {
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

    spawnWildGroup(4, 4, "fablewood", 3, 3.5);
    spawnWildGroup(-8, -4, "fablewood", 3, 3.5);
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

    spawnWildGroup(4, 4, "starlight", 3, 3.5);
    spawnWildGroup(-8, 7, "starlight", 3, 3.5);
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

    spawnWildGroup(5.5, 5.5, "citadel", 3, 3.5);
    spawnWildGroup(-7.5, -2.5, "citadel", 3, 3.5);
    spawnWildGroup(7.5, -7.5, "citadel", 3, 3.5);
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
  // Beasts get colors from their species so every critter looks different.
  const BEAST_COLORS = [
    [["bunny", "rabbit", "puff"], 0xf5f5f4, 0xf9a8d4],
    [["turtle", "tortoise", "pebble"], 0x65a30d, 0x78716c],
    [["mouse", "dandelion"], 0xa8a29e, 0xfde68a],
    [["bear", "honey"], 0x92400e, 0xfbbf24],
    [["badger", "grove"], 0x57534e, 0xf5f5f4],
    [["toad", "frog", "dew"], 0x22c55e, 0x14532d],
    [["axolotl", "moss"], 0xf9a8d4, 0x86efac],
    [["owl", "lantern"], 0xa16207, 0xfde047],
    [["fox"], 0xea580c, 0xfff7ed],
    [["lynx", "comet", "panther", "stalker"], 0x7c3aed, 0xe9d5ff],
    [["wolf", "rune"], 0x64748b, 0x93c5fd],
    [["gryphon", "phoenix", "valor"], 0xca8a04, 0xfef3c7],
    [["slime", "blob", "jelly", "nebula", "bubble"], 0x38bdf8, 0xe0f2fe],
    [["crawler", "beetle", "gecko"], 0x0d9488, 0x99f6e4],
    [["hatchling"], 0xfde68a, 0xfef9c3]
  ];
  const match = BEAST_COLORS.find(([keys]) => keys.some(k => raw.includes(k)));
  let primary = 0xd97706, accent = 0xfef3c7;
  if (match) { primary = match[1]; accent = match[2]; }
  else {
    const palette = [0xd97706, 0x0ea5e9, 0x16a34a, 0xdb2777, 0x7c3aed, 0x65a30d];
    let h = 0;
    for (const ch of raw) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    primary = palette[h % palette.length];
  }
  const secondary = new THREE.Color(primary).multiplyScalar(0.55).getHex();
  return { archetype: "beast", primary, secondary, accent, eye: 0x111827 };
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
    const k = e.key.toLowerCase();
    keysPressed[k] = true;
    if (k === " ") { e.preventDefault(); requestJump(); }
  });
  window.addEventListener("keyup", e => { keysPressed[e.key.toLowerCase()] = false; });
  window.addEventListener("blur", clearMovementInputs);

  document.addEventListener("pointerlockchange", () => {
    const canvas = document.getElementById("game-canvas");
    if (!(canvas && document.pointerLockElement === canvas) && isDraggingRight) {
      isDraggingRight = false;
      setRightDragCursor(false);
    }
  });
  document.addEventListener("contextmenu", e => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault();
  }, { capture: true });

  const turnCamera = (dx, dy) => {
    cameraYaw -= dx * 0.008;
    window.cameraTurnTotal = (window.cameraTurnTotal || 0) + Math.abs(dx * 0.008);
    cameraPitch = Math.max(0.12, Math.min(1.25, cameraPitch + dy * 0.006));
  };

  const camZone = document.getElementById("camera-touch-zone");
  if (camZone) {
    camZone.addEventListener("touchstart", e => {
      if (!e.touches || !e.touches.length) return;
      isDraggingLeft = true;
      previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    camZone.addEventListener("touchmove", e => {
      if (!isDraggingLeft || !e.touches || !e.touches.length) return;
      turnCamera(e.touches[0].clientX - previousMousePosition.x, e.touches[0].clientY - previousMousePosition.y);
      previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    const endCam = () => { isDraggingLeft = false; };
    camZone.addEventListener("touchend", endCam);
    camZone.addEventListener("touchcancel", endCam);
  }

  window.addEventListener("mousedown", e => {
    if (e.button !== 0 && e.button !== 2) return;
    if (e.target.closest(".modal:not(.hidden)") || e.target.closest(".overlay-screen:not(.hidden)") ||
        e.target.closest("input, textarea, select, button, #dev-chat-box, #pb-companion-panel, #quest-tracker")) return;
    if (e.button === 0) isDraggingLeft = true;
    if (e.button === 2) { isDraggingRight = true; setRightDragCursor(true); requestRightPointerLock(); }
    previousMousePosition = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener("mousemove", e => {
    if (!isDraggingLeft && !isDraggingRight) return;
    const canvas = document.getElementById("game-canvas");
    const isLocked = Boolean(canvas && document.pointerLockElement === canvas);
    const dx = isLocked ? (e.movementX || 0) : (e.clientX - previousMousePosition.x);
    const dy = isLocked ? (e.movementY || 0) : (e.clientY - previousMousePosition.y);
    turnCamera(dx, dy);
    if (!isLocked) previousMousePosition = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener("mouseup", e => {
    if (e.button === 0) isDraggingLeft = false;
    if (e.button === 2) { isDraggingRight = false; setRightDragCursor(false); releasePointerLock(); }
  });
  window.addEventListener("wheel", e => {
    if (e.target.closest(".modal:not(.hidden)") || e.target.closest(".overlay-screen:not(.hidden)") ||
        e.target.closest("input, textarea, select, #dev-chat-box")) return;
    e.preventDefault();
    targetCameraDist = Math.max(3.5, Math.min(18, targetCameraDist + e.deltaY * 0.008));
  }, { passive: false });

  const zoomBtn = document.getElementById("btn-touch-zoom");
  if (zoomBtn) zoomBtn.addEventListener("click", () => {
    const steps = [4.5, 7.5, 11, 15];
    targetCameraDist = steps.find(d => d > targetCameraDist + 0.5) ?? steps[0];
  });
  const jumpBtn = document.getElementById("btn-touch-jump");
  if (jumpBtn) jumpBtn.addEventListener("click", requestJump);
  const interactBtn = document.getElementById("btn-touch-interact");
  if (interactBtn) interactBtn.addEventListener("click", () => { window.triggeredInteract = true; });
}

// ---------- PLAYER MOVEMENT (camera-relative, time-based) ----------
let cameraYaw = 0;
let playerVelY = 0;
let playerOnGround = true;
let moveSpeedCurrent = 0;
let actionLockUntil = 0;
const gameClock = new THREE.Clock();
const WORLD_RADIUS = 36;

function requestJump() {
  if (!playerOnGround || !playerMesh || document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)")) return;
  if (Date.now() < actionLockUntil) return;
  playerVelY = 6.2;
  playerOnGround = false;
  if (playerHero) playerHero.play("jump");
}

function getPlayerSpeedMultiplier() {
  const char = getActiveChar();
  if (!char) return 1;
  let m = 1;
  if (char.charClass === "Ranger") m *= 1.15;
  m *= 1 + 0.08 * ((char.talents && char.talents.rn_stride) || 0);
  return m;
}

function facePlayerToward(target) {
  if (!playerMesh) return;
  playerYaw = Math.atan2(target.x - playerMesh.position.x, target.z - playerMesh.position.z);
  playerMesh.rotation.y = playerYaw;
}

function updatePlayer(dt) {
  if (!playerMesh || !camera) return;
  worldClock += dt * 1.2;
  updateAnimatedProps();
  updateWildCreatures(dt);

  const blocked = Boolean(document.querySelector(".modal:not(.hidden), .overlay-screen:not(.hidden)"));
  const locked = Date.now() < actionLockUntil;

  let ix = 0, iz = 0, analog = 1;
  if (!blocked && !locked) {
    iz = (keysPressed["w"] || keysPressed["arrowup"] ? 1 : 0) - (keysPressed["s"] || keysPressed["arrowdown"] ? 1 : 0);
    ix = (keysPressed["d"] || keysPressed["arrowright"] ? 1 : 0) - (keysPressed["a"] || keysPressed["arrowleft"] ? 1 : 0);
    const t = window.touchMoveVector || { x: 0, y: 0 };
    if (Math.abs(t.x) > 0.05 || Math.abs(t.y) > 0.05) {
      ix = t.x; iz = -t.y;
      analog = Math.min(1, Math.hypot(t.x, t.y));
    }
  }
  const inputMag = Math.min(1, Math.hypot(ix, iz));
  const walking = keysPressed["shift"] || (analog < 0.55);
  const runSpeed = 5.4 * getPlayerSpeedMultiplier();
  const targetSpeed = inputMag > 0 ? (walking ? 2.2 : runSpeed) * (analog < 1 ? Math.max(0.45, analog) : 1) : 0;
  moveSpeedCurrent += (targetSpeed - moveSpeedCurrent) * Math.min(1, dt * 10);
  if (moveSpeedCurrent < 0.02) moveSpeedCurrent = 0;

  if (inputMag > 0) {
    // Direction relative to where the camera looks.
    const fx = Math.sin(cameraYaw), fz = Math.cos(cameraYaw);
    const rx = -Math.cos(cameraYaw), rz = Math.sin(cameraYaw);
    const dx = (fx * iz + rx * ix) / inputMag;
    const dz = (fz * iz + rz * ix) / inputMag;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - playerYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    playerYaw += diff * Math.min(1, dt * 12);
  }
  if (moveSpeedCurrent > 0) {
    playerMesh.position.x += Math.sin(playerYaw) * moveSpeedCurrent * dt;
    playerMesh.position.z += Math.cos(playerYaw) * moveSpeedCurrent * dt;
    resolveObstacleCollisions();
    const r = Math.hypot(playerMesh.position.x, playerMesh.position.z);
    if (r > WORLD_RADIUS) {
      playerMesh.position.x *= WORLD_RADIUS / r;
      playerMesh.position.z *= WORLD_RADIUS / r;
    }
  }
  playerMesh.rotation.y = playerYaw;

  // Jump & gravity
  if (!playerOnGround) {
    playerVelY -= 18 * dt;
    playerMesh.position.y += playerVelY * dt;
    if (playerMesh.position.y <= 0) { playerMesh.position.y = 0; playerVelY = 0; playerOnGround = true; }
  }

  if (playerHero) playerHero.setLocomotion(moveSpeedCurrent / 5.4);

  // Pet follows
  const fwdX = Math.sin(playerYaw), fwdZ = Math.cos(playerYaw);
  const leftX = -Math.cos(playerYaw), leftZ = Math.sin(playerYaw);
  const desiredPetX = playerMesh.position.x - fwdX * 1.45 + leftX * 0.75;
  const desiredPetZ = playerMesh.position.z - fwdZ * 1.45 + leftZ * 0.75;
  const follow = Math.min(1, dt * 4.5);
  if (petGroup) {
    const prevX = petGroup.position.x, prevZ = petGroup.position.z;
    petGroup.position.x += (desiredPetX - prevX) * follow;
    petGroup.position.z += (desiredPetZ - prevZ) * follow;
    const step = Math.hypot(petGroup.position.x - prevX, petGroup.position.z - prevZ);
    petGroup.position.y = step > 0.004 ? Math.abs(Math.sin(worldClock * 9)) * 0.08 : 0;
    updatePetLimbAnimation(Math.min(1.3, step / (dt * 4)));
    if (step > 0.004) petGroup.rotation.y = Math.atan2(petGroup.position.x - prevX, petGroup.position.z - prevZ);
  }
  if (petRingMesh && petGroup) {
    petRingMesh.position.x = petGroup.position.x;
    petRingMesh.position.z = petGroup.position.z;
  }

  // Camera
  cameraDist += (targetCameraDist - cameraDist) * Math.min(1, dt * 8);
  const horiz = Math.cos(cameraPitch) * cameraDist;
  const vert = Math.sin(cameraPitch) * cameraDist;
  const lookY = playerMesh.position.y * 0.5 + 1.3;
  camera.position.set(
    playerMesh.position.x - Math.sin(cameraYaw) * horiz,
    lookY + vert,
    playerMesh.position.z - Math.cos(cameraYaw) * horiz
  );
  camera.lookAt(playerMesh.position.x, lookY, playerMesh.position.z);

  if (!blocked) checkInteractions();
  else updateWorldPrompt("");
}

function updateAnimatedProps() {
  const now = Date.now();
  animatedProps.forEach(item => {
    if (item.type === "float" && item.mesh) {
      item.mesh.position.y = item.baseY + Math.sin(worldClock * 1.8 + item.phase) * 0.16;
      item.mesh.rotation.y += 0.02;
    } else if (item.type === "flame" && item.mesh) {
      item.mesh.scale.set(1, 0.88 + Math.sin(worldClock * 7.5 + item.phase) * 0.18, 1);
    } else if (item.type === "sway" && Array.isArray(item.blades)) {
      const wind = Math.sin(worldClock * 2.2 + item.phase) * 0.08;
      item.blades.forEach((b, idx) => { b.rotation.z = wind + Math.sin(idx) * 0.12; });
    } else if (item.type === "egg" && item.mesh) {
      item.mesh.rotation.z = Math.sin(worldClock * 3) * 0.08;
    }
  });
  interactiveObjects.forEach(obj => {
    const data = obj.userData || {};
    if (data.type === "resource" && data.nodeMesh && !data.nodeMesh.visible && now >= (data.nextAvailableAt || 0)) {
      data.nodeMesh.visible = true;
    }
  });
}

function updatePetLimbAnimation(speedRatio) {
  if (!petLimbs) return;
  const clamped = Math.max(0, Math.min(1.4, speedRatio));
  const stride = clamped > 0.04 ? Math.sin(worldClock * 9) * 0.55 * clamped : 0;
  petLimbs.fl.rotation.x += (stride - petLimbs.fl.rotation.x) * 0.25;
  petLimbs.fr.rotation.x += (-stride - petLimbs.fr.rotation.x) * 0.25;
  petLimbs.bl.rotation.x += (-stride - petLimbs.bl.rotation.x) * 0.25;
  petLimbs.br.rotation.x += (stride - petLimbs.br.rotation.x) * 0.25;
}

// ---------- ROAMING WILD CREATURES ----------
let wildCreatures = [];

function spawnWildGroup(cx, cz, themeName, count, radius = 4, levelRange = null) {
  const pool = (GAME_DATA.themes[themeName] || GAME_DATA.themes.fablewood).wildPool;
  for (let i = 0; i < count; i++) {
    const template = { ...pool[Math.floor(Math.random() * pool.length)], originTheme: themeName };
    spawnWildCreature(template, cx, cz, radius, levelRange);
  }
}

function spawnWildCreature(template, cx, cz, radius, levelRange) {
  const saved = petLimbs;
  const mesh = createSculptedPetMesh({ name: template.species, role: template.role, art: template.art });
  const limbs = petLimbs;
  petLimbs = saved;
  mesh.scale.multiplyScalar(0.9);
  const a = Math.random() * Math.PI * 2, r = Math.random() * radius;
  mesh.position.set(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
  propsGroup.add(mesh);
  const creature = {
    mesh, limbs, template, home: { x: cx, z: cz }, radius, levelRange,
    target: null, waitUntil: Date.now() + Math.random() * 3000, alive: true, phase: Math.random() * 10
  };
  mesh.userData = { type: "wild", creature, label: template.species };
  interactiveObjects.push(mesh);
  wildCreatures.push(creature);
  return creature;
}

function updateWildCreatures(dt) {
  const now = Date.now();
  wildCreatures.forEach(c => {
    if (!c.alive) return;
    const m = c.mesh;
    let moving = false;
    if (!c.target && now > c.waitUntil) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * c.radius;
      c.target = { x: c.home.x + Math.cos(a) * r, z: c.home.z + Math.sin(a) * r };
    }
    if (c.target) {
      const dx = c.target.x - m.position.x, dz = c.target.z - m.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.1) { c.target = null; c.waitUntil = now + 1500 + Math.random() * 3500; }
      else {
        const sp = 1.1 * dt;
        m.position.x += (dx / d) * Math.min(sp, d);
        m.position.z += (dz / d) * Math.min(sp, d);
        m.rotation.y = Math.atan2(dx, dz);
        moving = true;
      }
    }
    m.position.y = moving ? Math.abs(Math.sin(worldClock * 8 + c.phase)) * 0.06 : 0;
    if (c.limbs) {
      const stride = moving ? Math.sin(worldClock * 8 + c.phase) * 0.5 : 0;
      c.limbs.fl.rotation.x = stride; c.limbs.br.rotation.x = stride;
      c.limbs.fr.rotation.x = -stride; c.limbs.bl.rotation.x = -stride;
    }
  });
}

function wildLevelFor(creature) {
  const pet = getActivePet();
  if (creature.levelRange) {
    const [lo, hi] = creature.levelRange;
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }
  return Math.max(1, (pet ? pet.level : 1) + Math.floor(Math.random() * 3) - 1);
}

let activeWildCreature = null;
window.onWildBattleEnded = function (outcome) {
  battleCooldownUntil = Date.now() + 2500;
  const c = activeWildCreature;
  activeWildCreature = null;
  if (c && (outcome === "won" || outcome === "captured")) {
    c.alive = false;
    c.mesh.visible = false;
    const idx = interactiveObjects.indexOf(c.mesh);
    if (idx >= 0) interactiveObjects.splice(idx, 1);
    setTimeout(() => {
      if (!propsGroup || !propsGroup.children.includes(c.mesh)) return;
      const a = Math.random() * Math.PI * 2;
      c.mesh.position.set(c.home.x + Math.cos(a) * c.radius, 0, c.home.z + Math.sin(a) * c.radius);
      c.alive = true;
      c.mesh.visible = true;
      interactiveObjects.push(c.mesh);
    }, 25000);
  }
  if (playerHero && outcome !== "fled") playerHero.play(outcome === "lost" ? "hit" : "cheer");
  if (window.Onboarding) Onboarding.onBattle(outcome);
};

window.setBattleCooldown = function (ms = 4000) {
  battleCooldownUntil = Date.now() + ms;
};

// ---------- GATHERING ----------
function gatherResourceNode(obj) {
  const now = Date.now();
  const data = obj.userData || {};
  if (data.nextAvailableAt && now < data.nextAvailableAt) return;
  if (playerHero && playerHero.busy) return;
  const acc = getActiveAccount();
  const char = getActiveChar();
  if (!acc || !char) return;

  facePlayerToward(obj.position);
  actionLockUntil = now + 1100;
  moveSpeedCurrent = 0;
  if (playerHero) playerHero.play(data.kind === "orb" ? "pickup" : "gather");

  setTimeout(() => {
    const t = char.talents || {};
    const quick = 1 - 0.25 * (t.ar_quick || 0);
    data.nextAvailableAt = Date.now() + 15000 * Math.max(0.4, quick);
    if (data.nodeMesh) data.nodeMesh.visible = false;

    const times = (t.ar_luck && Math.random() < 0.15) ? 2 : 1;
    for (let i = 0; i < times; i++) {
      if (data.kind === "orb") {
        acc.captureOrbs += 1;
        showPathboundToast("🔮 +1 Capture Orb", `Gathered from ${data.label}.`, "#38bdf8");
      } else {
        let coins = 20;
        if (char.charClass === "Artisan") coins *= 1.5;
        coins = Math.round(coins * (1 + 0.2 * (t.ar_gather || 0)));
        acc.coins += coins;
        showPathboundToast(`🪙 +${coins} Pet Coins`, `Gathered from ${data.label}.`, "#facc15");
      }
    }
    if (times > 1) showPathboundToast("🍀 Lucky Strike!", "You gathered twice!", "#4ade80");

    const bonusChance = (char.charClass === "Ranger" ? 0.25 : 0) + 0.1 * (t.rn_eye || 0);
    if (Math.random() < 0.35 + bonusChance) window.rollPathboundLoot(data.label || "Resource Node", 1);
    if (getActivePet()) window.grantActivePetXp(10, "Gathering");
    saveState();
    if (window.Onboarding) Onboarding.onGather(data);
  }, 650);
}

// ---------- INTERACTIONS ----------
function checkInteractions() {
  if (!playerMesh) return;
  const interactBtn = document.getElementById("btn-touch-interact");
  const now = Date.now();
  const pressed = keysPressed["f"] || keysPressed["e"] || window.triggeredInteract;

  let best = null, bestDist = Infinity;
  for (const obj of interactiveObjects) {
    const data = obj.userData || {};
    const range = data.type === "npc" ? 2.8 : data.type === "wild" ? 2.4 : 2.6;
    const dist = Math.hypot(playerMesh.position.x - obj.position.x, playerMesh.position.z - obj.position.z);
    if (dist < range && dist < bestDist) {
      if (data.type === "resource" && data.nextAvailableAt && now < data.nextAvailableAt) continue;
      best = obj; bestDist = dist;
    }
  }

  let prompt = "";
  if (best) {
    const data = best.userData;
    const key = "[F]";
    if (data.type === "resource") prompt = `${key} Gather ${data.label}`;
    else if (data.type === "wild") {
      if (!getActivePet()) prompt = "You need a pet to battle — find your egg first!";
      else if (now < battleCooldownUntil) prompt = `${data.label} (catching your breath...)`;
      else prompt = `${key} Battle wild ${data.label}`;
    } else if (window.Onboarding) prompt = Onboarding.promptFor(best) || "";
    else prompt = `${key} ${data.label || "Interact"}`;
  }
  updateWorldPrompt(prompt);
  if (interactBtn) interactBtn.classList.toggle("hidden", !best);

  if (pressed && best) {
    keysPressed["f"] = false; keysPressed["e"] = false;
    window.triggeredInteract = false;
    const data = best.userData;
    if (data.type === "resource") gatherResourceNode(best);
    else if (data.type === "wild") {
      if (getActivePet() && now >= battleCooldownUntil && typeof window.startWildBattle === "function") {
        clearMovementInputs();
        activeWildCreature = data.creature;
        facePlayerToward(best.position);
        const zone = GAME_DATA.themes[(getActiveChar() || {}).theme] || {};
        window.startWildBattle(zone.name ? zone.name.split(" (")[0] : "the Wilds", data.creature.template, wildLevelFor(data.creature));
      }
    } else if (window.Onboarding) Onboarding.interact(best);
  } else if (pressed) {
    keysPressed["f"] = false; keysPressed["e"] = false;
    window.triggeredInteract = false;
  }
}

// ---------- NPCS & TUTORIAL PROPS ----------
let npcHeroes = [];

function createNpc(x, z, appearance, label, id, faceYaw = 0) {
  const hero = HeroModels.create(appearance);
  hero.group.position.set(x, 0, z);
  hero.group.rotation.y = faceYaw;
  hero.group.userData = { type: "npc", id, label };
  propsGroup.add(hero.group);
  interactiveObjects.push(hero.group);
  addCollider(x, z, 0.5);
  npcHeroes.push(hero);

  const tag = createSignBoardSprite(label, "#1e293b", "#facc15", "#fde047");
  if (tag) { tag.position.set(0, 2.45, 0); tag.scale.multiplyScalar(0.7); hero.group.add(tag); }
  return hero;
}

function createHatcheryNest(x, z) {
  const group = new THREE.Group();
  const twig = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.2, 8, 18), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.95 }));
  twig.rotation.x = Math.PI / 2; twig.position.y = 0.2;
  group.add(twig);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.18, 14), new THREE.MeshStandardMaterial({ color: 0xd6b26e, roughness: 1 }));
  straw.position.y = 0.12;
  group.add(straw);

  const egg = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), new THREE.MeshStandardMaterial({ color: 0xfff7e0, roughness: 0.5, emissive: 0xfacc15, emissiveIntensity: 0.12 }));
  shell.scale.set(1, 1.3, 1);
  egg.add(shell);
  [[0.2, 0.15, 0.22], [-0.18, 0.05, 0.25], [0.05, -0.12, 0.31], [-0.1, 0.28, 0.15]].forEach(([sx, sy, sz]) => {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
    spot.position.set(sx, sy, sz);
    egg.add(spot);
  });
  egg.position.y = 0.6;
  group.add(egg);

  const glow = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 28), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.02;
  group.add(glow);

  group.position.set(x, 0, z);
  group.userData = { type: "nest", label: "Hatchery Nest", egg };
  propsGroup.add(group);
  interactiveObjects.push(group);
  addCollider(x, z, 0.7);
  animatedProps.push({ type: "egg", mesh: egg });
  return group;
}

function createPathStone(x, z) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
  base.position.y = 0.15;
  group.add(base);
  const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x7c3aed, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.3 }));
  stone.scale.set(0.8, 1.5, 0.8);
  stone.position.y = 1.6;
  group.add(stone);
  group.position.set(x, 0, z);
  group.userData = { type: "pathstone", label: "Path Stone" };
  propsGroup.add(group);
  interactiveObjects.push(group);
  addCollider(x, z, 1.2);
  animatedProps.push({ type: "float", mesh: stone, baseY: 1.6, phase: 0 });
  return group;
}

function buildTutorialMeadow() {
  [[-12, -10], [12, -10], [-15, 0], [15, 1], [-13, 10], [13, 11], [-6, -16], [6, -16], [0, 17], [-18, -6], [18, -5], [-9, 15], [9, 16]]
    .forEach(([x, z]) => createTree(x, 0, z));
  [[-4, -2.5], [5, 1], [-9, -3], [9.5, -8], [3, 10], [-3, 12]].forEach(([x, z]) => createBush(x, 0, z));
  createFlowerPatch(-2.8, 0, 2.2, 0xf43f5e);
  createFlowerPatch(3.4, 0, -1.8, 0xfacc15);
  createFlowerPatch(-5.5, 0, 6.5, 0x38bdf8);
  createFlowerPatch(6.5, 0, 8.5, 0xa78bfa);
  createMushroomCluster(-3.8, 0, -8.5, 0xef4444);
  createMushroomCluster(4.6, 0, -9.5, 0x38bdf8);
  createRock(-10, 0, 5);
  createRock(10.5, 0, -2);

  createNpc(0, -5, { look: "Mage", headgear: true, cape: true, gear: "staff", tint: "#ffffff" }, "Elder Wren", "elder", 0);
  const nest = createHatcheryNest(-6, -8);
  const stone = createPathStone(0, -13);

  createResourceNode(6, 0, -4, "gold", "Sun Crystal");
  createResourceNode(9, 0, 5, "gold", "Meadow Gem");
  createResourceNode(-9, 0, 1.5, "orb", "Glimmer Shrine");

  createWorldSignpost(-4.2, 0, -7.2, "HATCHERY", 0xfacc15, "#422006", "#facc15");
  createWorldSignpost(2.4, 0, -12.2, "PATH STONE", 0xa78bfa, "#2e1065", "#a78bfa");
  createWorldSignpost(-4.5, 0, 6.8, "PRACTICE MEADOW", 0x4ade80, "#052e16", "#4ade80");
  createWorldSignpost(4.5, 0, -2.8, "SUN CRYSTAL", 0xeab308, "#422006", "#facc15");

  spawnWildGroup(-8, 10, "meadow", 3, 3.2, [1, 2]);
  window.tutorialRefs = { nest, stone };
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, gameClock.getDelta());
  updatePlayer(dt);
  if (playerHero) playerHero.update(dt);
  npcHeroes.forEach(h => h.update(dt));
  if (renderer && scene && camera) renderer.render(scene, camera);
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

  const lookBtn = document.createElement("button");
  lookBtn.className = "btn-action";
  lookBtn.style.cssText = "grid-column:1/-1;margin-bottom:6px;";
  lookBtn.textContent = "🎨 Change My Look";
  lookBtn.onclick = () => { document.getElementById("modal-chars").classList.add("hidden"); Creator.open({ mode: "edit" }); };
  list.appendChild(lookBtn);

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
    if (!acc.isGM && acc.onboarding.stage !== "done") { alert("Choose your Path first to unlock extra character slots!"); return; }
    const altTheme = acc.isGM ? "citadel" : (acc.characters[0].theme === "fablewood" ? "starlight" : "fablewood");
    acc.characters[index] = createCharacter(index, acc.displayName + " (Alt)", altTheme, "Merchant", acc.pets[0].uid);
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
