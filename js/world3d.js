// Pathbound 3D World Engine (Three.js + Human-Proportioned Hero + Archetype 3D Pets + Collision + Signposts)

// Treat hex colors as sRGB so the procedural props look right next to the glTF models.
if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

let scene, camera, renderer;
let playerMesh, petGroup, petRingMesh;
let heroAuraMesh = null;     // Phase 8: Sigil Shop hero halo (follows the player)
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

// ---------- ZONES & TERRAIN ----------
let currentZone = null;      // zone object from Zones.ZONES (or Zones.MEADOW)
let terrainRadius = 30;      // walkable radius; hills rise beyond it
let terrainBump = 1;         // interior hill strength
let zoneMarkers = [];        // minimap markers { kind, x, z, icon, ... }
let zonePortals = [];        // portal groups (for lock refresh)
let zoneGuardian = null;     // { group, mesh, zone }
let zoneSpireGate = null;    // Phase 7: Mythic Spire gate group (tier-5 zones)
let hemiLightRef = null, sunLightRef = null;
let particleSystem = null;   // { points, mode, speeds }
let minimapFrame = 0;

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Ground height. The middle of every zone stays nearly flat; gentle hills roll
// further out, and steep hills ring the edge so the world feels closed in naturally.
let flatPads = [];          // spots kept level (plazas, ponds, arenas, portals)
function addFlatPad(x, z, r) { flatPads.push({ x, z, r, h: baseHeightAt(x, z) }); }
function heightAt(x, z) {
  let h = baseHeightAt(x, z);
  for (let i = 0; i < flatPads.length; i++) {
    const p = flatPads[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + 3) { const t = smoothstep(p.r, p.r + 3, d); h = p.h + (h - p.h) * t; }
  }
  return h;
}
function baseHeightAt(x, z) {
  const r = Math.hypot(x, z);
  const edge = smoothstep(terrainRadius - 3, terrainRadius + 16, r);
  let h = edge * edge * 12;
  const inner = smoothstep(11, 21, r);
  h += (Math.sin(x * 0.13 + 1.3) * Math.cos(z * 0.11 - 0.7) + Math.sin(x * 0.051 + z * 0.067) * 0.8) * 0.42 * inner * terrainBump;
  // Phase 10: big zones get broad rolling hills and dips out past the middle.
  if (terrainRadius > 50) {
    const far = smoothstep(20, 34, r) * (1 - smoothstep(terrainRadius - 8, terrainRadius - 2, r));
    h += (Math.sin(x * 0.041 + 0.6) * Math.cos(z * 0.037 + 1.9) * 1.6 + Math.sin((x - z) * 0.023) * 0.9) * far * terrainBump;
  }
  return h;
}
window.pathboundHeightAt = heightAt;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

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
  let fontPx = 24;
  ctx.font = `bold ${fontPx}px sans-serif`;
  while (fontPx > 11 && ctx.measureText(title).width > 232) { fontPx -= 1; ctx.font = `bold ${fontPx}px sans-serif`; }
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

window.renderArtHtml = function(art, label = "Art", species = null) {
  const value = art || "🦊";
  // Creatures with a 3D model show a rendered portrait instead of the emoji.
  if (species && !isImageArt(value) && window.Creatures) {
    const html = Creatures.portraitHtml(species, value, label);
    if (html) return html;
  }
  if (isImageArt(value)) {
    return `<img src="${value}" alt="${label}" />`;
  }
  return `<span>${value}</span>`;
};

const LEGACY_GROUND = {
  starlight: { style: "grid", base: "#162038", a: "rgba(56,189,248,0.24)", b: "rgba(168,85,247,0.14)" },
  citadel: { style: "tiles", base: "#313642", a: "rgba(234,179,8,0.18)", b: "rgba(0,0,0,0.09)" },
  fablewood: { style: "grass", base: "#3b7a3e", a: "rgba(134,239,172,0.22)", b: "rgba(20,83,45,0.25)" }
};

function createGroundTexture(spec) {
  if (typeof spec === "string") spec = LEGACY_GROUND[spec] || LEGACY_GROUND.fablewood;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const rnd = mulberry32(seedFrom(spec.style + spec.base));
  ctx.fillStyle = spec.base;
  ctx.fillRect(0, 0, 256, 256);

  if (spec.style === "grid" || spec.style === "plating") {
    const step = spec.style === "grid" ? 32 : 64;
    ctx.strokeStyle = spec.a;
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    if (spec.style === "grid") {
      ctx.fillStyle = spec.b;
      ctx.beginPath(); ctx.arc(128, 128, 64, 0, Math.PI * 2); ctx.fill();
    } else {
      for (let i = 0; i < 40; i++) { // rivets + scuffs
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(Math.floor(rnd() * 4) * 64 + 6, Math.floor(rnd() * 4) * 64 + 6, 3, 3);
        ctx.fillStyle = spec.b;
        ctx.fillRect(rnd() * 256, rnd() * 256, 10 + rnd() * 30, 2);
      }
    }
  } else if (spec.style === "tiles") {
    ctx.strokeStyle = spec.a;
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        ctx.strokeRect(x + 2, y + 2, 60, 60);
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? "rgba(255,255,255,0.03)" : spec.b;
        ctx.fillRect(x + 4, y + 4, 56, 56);
      }
    }
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
      ctx.fillRect((i * 37) % 256, (i * 73) % 256, 3, 3);
    }
  } else if (spec.style === "moon") {
    for (let i = 0; i < 26; i++) {
      const r = 4 + rnd() * 16, x = rnd() * 256, y = rnd() * 256;
      ctx.fillStyle = spec.b; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = spec.a; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x - 1, y - 1, r, Math.PI, Math.PI * 1.8); ctx.stroke();
    }
    for (let i = 0; i < 500; i++) { ctx.fillStyle = i % 2 ? spec.a : "rgba(0,0,0,0.12)"; ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
  } else if (spec.style === "snow") {
    for (let i = 0; i < 700; i++) { ctx.fillStyle = i % 3 ? spec.b : spec.a; ctx.fillRect(rnd() * 256, rnd() * 256, 3, 2); }
  } else if (spec.style === "ash") {
    for (let i = 0; i < 600; i++) { ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(rnd() * 256, rnd() * 256, 3, 3); }
    ctx.strokeStyle = spec.a; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) { // glowing cracks
      let x = rnd() * 256, y = rnd() * 256;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  } else if (spec.style === "reef") {
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 ? spec.a : spec.b;
      ctx.beginPath(); ctx.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 4, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 400; i++) { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
  } else { // grass
    for (let i = 0; i < 700; i++) {
      const gx = (i * 53) % 256;
      const gy = (i * 97) % 256;
      ctx.fillStyle = i % 3 === 0 ? spec.a : spec.b;
      ctx.fillRect(gx, gy, 2, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 30);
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

  // Phase 14: graphics quality comes from js/graphics.js (Auto / Pretty / Fast, per device).
  const fastStart = window.Gfx && Gfx.isFast();
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !fastStart, powerPreference: "high-performance" });
  renderer.setSize(width, height);
  renderer.setPixelRatio(window.Gfx ? Gfx.pixelRatio() : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = window.Gfx ? Gfx.shadows() : true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.88);
  scene.add(hemiLight);
  hemiLightRef = hemiLight;

  // The sun follows the player so shadows work anywhere in a big zone.
  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.08);
  dirLight.position.set(14, 24, 12);
  dirLight.castShadow = renderer.shadowMap.enabled;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  const sc = dirLight.shadow.camera;
  sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 80;
  dirLight.shadow.bias = -0.0008;
  scene.add(dirLight);
  scene.add(dirLight.target);
  sunLightRef = dirLight;

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
  rimLight.position.set(-12, 10, -14);
  scene.add(rimLight);

  buildThemeWorld();
  setupEventListeners();
  animate();
}

let placedSpots = [];        // Phase 10: 📍 places laid out in this zone (see js/explore.js)
let cullFrame = 0;
function buildThemeWorld() {
  if (!scene) return;
  if (window.Explore) Explore.beforeRebuild();
  if (window.SideQuests) SideQuests.reset();
  placedSpots = [];
  if (terrainGroup) { scene.remove(terrainGroup); disposeWorldGroup(terrainGroup); }
  if (particleSystem) { scene.remove(particleSystem.points); particleSystem.points.geometry.dispose(); particleSystem.points.material.dispose(); particleSystem = null; }
  terrainGroup = new THREE.Group();
  propsGroup = new THREE.Group();
  interactiveObjects = [];
  animatedProps = [];
  obstacleColliders = [];
  npcHeroes.forEach(h => h.dispose());
  npcHeroes = [];
  wildCreatures = [];
  zoneMarkers = [];
  zonePortals = [];
  zoneGuardian = null;
  zoneSpireGate = null;
  activeWildCreature = null;
  flatPads = [];
  trailSegments = [];
  pendingTrails = [];

  const hasUser = Boolean(currentUserId && getActiveChar());
  const char = hasUser ? getActiveChar() : { theme: "meadow", appearance: { look: "Knight" } };
  const themeName = GAME_DATA.themes[char.theme] ? char.theme : "fablewood";
  const themeData = GAME_DATA.themes[themeName];
  const visualTheme = themeName === "meadow" ? "fablewood" : themeName;
  const zone = (window.Zones && hasUser) ? Zones.current(char) : (window.Zones ? Zones.MEADOW : { id: "meadow", radius: 30, levels: [1, 2], tier: 0 });
  currentZone = zone;
  terrainRadius = zone.radius || 30;
  terrainBump = zone.tutorial ? 0.6 : (zone.hub ? 0.8 : 1.2);

  const sky = zone.sky != null ? zone.sky : themeData.skyColor;
  scene.background.setHex(sky);
  if (scene.fog) {
    scene.fog.color.setHex(sky);
    scene.fog.density = zone.fog || (themeName === "starlight" ? 0.012 : 0.014);
  }
  const L = zone.light || { hemi: 0xffffff, hemiI: 0.88, sun: 0xfffbeb, sunI: 1.08 };
  if (hemiLightRef) { hemiLightRef.color.setHex(L.hemi); hemiLightRef.intensity = L.hemiI; }
  if (sunLightRef) { sunLightRef.color.setHex(L.sun); sunLightRef.intensity = L.sunI; }

  if (zone.tutorial || zone.hub) {
    createCourtyardPathsAndDais(visualTheme);
    createArenaBoundaryMarkers(visualTheme);
  }
  createAmbientParticles(zone, visualTheme);

  if (playerMesh) scene.remove(playerMesh);
  const appearance = char.appearance || { look: "Knight", headgear: true, cape: true, gear: "none", tint: "#ffffff" };
  if (!playerHero) playerHero = HeroModels.create(appearance);
  else if (JSON.stringify(playerHero.appearance) !== JSON.stringify(appearance)) playerHero.setAppearance(appearance);
  playerMesh = playerHero.group;

  playerYaw = Math.PI;
  cameraYaw = Math.PI;
  moveSpeedCurrent = 0;
  playerVelY = 0;
  playerOnGround = true;
  playerMesh.position.set(0, 0, 4);
  playerMesh.rotation.y = playerYaw;
  scene.add(playerMesh);

  if (hasUser) {
    if (petGroup) { scene.remove(petGroup); petGroup = null; } // new zone: start fresh beside the player
    createPetBillboard(getActivePet());
  }
  refreshHeroAura();

  let spawn = null;
  if (zone.tutorial) {
    buildTutorialMeadow();
  } else if (zone.hub) {
    buildHubZone(themeName, zone);
    spawn = placeZoneFeatures(zone, true);
  } else {
    spawn = buildWildZone(zone);
  }

  // Terrain is built after the layout so plazas, ponds and arenas get level ground.
  createTerrain(zone, visualTheme);
  buildPendingTrails();

  // Sit everything on the terrain (layouts are written as if the ground were flat).
  propsGroup.children.forEach(child => { child.position.y += heightAt(child.position.x, child.position.z); });
  terrainGroup.children.forEach(child => {
    if (child.userData && child.userData.type === "tallgrass") child.position.y += heightAt(child.position.x, child.position.z);
  });

  if (spawn) {
    playerMesh.position.set(spawn.x, 0, spawn.z);
    playerYaw = spawn.yaw;
    cameraYaw = spawn.yaw;
    playerMesh.rotation.y = playerYaw;
  }
  playerMesh.position.y = heightAt(playerMesh.position.x, playerMesh.position.z);
  if (petGroup) {
    petGroup.position.set(playerMesh.position.x - Math.sin(playerYaw) * 1.4, 0, playerMesh.position.z - Math.cos(playerYaw) * 1.4);
  }
  window.zoneArrival = null;

  terrainGroup.add(propsGroup);
  scene.add(terrainGroup);
  if (window.Explore) Explore.onZoneBuilt(zone, placedSpots);
  if (window.Travel) Travel.onZoneBuilt(zone);
  bakeStaticScenery();
  if (window.Gfx) Gfx.onZoneBuilt();
  cullFrame = 0;
  cullDistantProps(true);
}

// Phase 14: free the old zone's GPU memory when you leave it. Before this, every
// zone change kept the last zone's meshes, materials and sign textures alive, so a
// tablet slowly filled up the more you travelled. Creature models are skipped (their
// meshes and materials are shared caches in creatures.js), and so are cached materials.
function disposeWorldGroup(root) {
  const cached = new Set(Object.values(_matCache));
  const mats = new Set(), geos = new Set(), texs = new Set();
  (function walk(o) {
    if (o.creatureHandle) { if (window.Creatures) Creatures.dispose(o); return; }
    if (o.geometry) geos.add(o.geometry);
    const m = o.material;
    if (m) (Array.isArray(m) ? m : [m]).forEach(x => {
      if (cached.has(x)) return;
      mats.add(x);
      ["map", "emissiveMap", "alphaMap"].forEach(k => { if (x[k] && x[k].isTexture) texs.add(x[k]); });
    });
    for (let i = o.children.length - 1; i >= 0; i--) walk(o.children[i]);
  })(root);
  geos.forEach(g => g.dispose());
  mats.forEach(m => m.dispose());
  texs.forEach(t => t.dispose());
}

// Phase 14: big zones have hundreds of little scenery meshes (every tree is 3 meshes,
// every rock pile 4…), and each one is its own draw call — twice with shadows on.
// After a zone is built, plain scenery (no animation, nothing you can touch) is merged
// into one mesh per material per 18×18 area. Culling then hides whole areas at once.
const BAKE_CELL = 18;
function bakeMatKey(m) {
  const hex = c => (c && c.getHex ? c.getHex() : "-");
  return [m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity, m.roughness, m.metalness, m.opacity,
    m.transparent ? 1 : 0, m.side, m.flatShading ? 1 : 0, m.vertexColors ? 1 : 0, m.depthWrite ? 1 : 0,
    m.alphaTest, m.map ? m.map.uuid : "", m.wireframe ? 1 : 0].join("|");
}
function bakeStaticScenery() {
  if (!propsGroup) return;
  // Anything the game animates (or keeps a handle on) stays a live object.
  const liveObj = new Set(), liveMat = new Set();
  const note = v => {
    if (!v) return;
    if (Array.isArray(v)) { v.forEach(note); return; }
    if (v.isObject3D) liveObj.add(v);
    else if (v.isMaterial) liveMat.add(v);
  };
  animatedProps.forEach(it => Object.values(it).forEach(note));
  propsGroup.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(propsGroup.matrixWorld).invert();
  const buckets = new Map();
  const baked = [];
  const kids = propsGroup.children.slice();
  for (const o of kids) {
    const d = o.userData || {};
    if (!(d.cull || d.bake) || d.type || o.creatureHandle || !o.visible) continue;
    let ok = true; const meshes = [];
    o.traverse(n => {
      if (!ok) return;
      if (n.creatureHandle || liveObj.has(n) || !n.visible) { ok = false; return; }
      if (n.isMesh) {
        const g = n.geometry;
        if (n.isSkinnedMesh || n.isInstancedMesh || Array.isArray(n.material) || liveMat.has(n.material) ||
            !g || !g.attributes.position || !g.attributes.normal || g.morphAttributes.position) ok = false;
        else meshes.push(n);
      } else if (n.isSprite || n.isPoints || n.isLine || n.isLight) ok = false;
    });
    if (!ok || !meshes.length) continue;
    const cx = Math.floor(o.position.x / BAKE_CELL), cz = Math.floor(o.position.z / BAKE_CELL);
    for (const m of meshes) {
      const key = `${cx},${cz}|${bakeMatKey(m.material)}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) { b = { cx, cz, mat: m.material, cast: m.castShadow, recv: m.receiveShadow, parts: [], verts: 0 }; buckets.set(key, b); }
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      b.parts.push(g);
      b.verts += g.attributes.position.count;
    }
    baked.push(o);
  }
  buckets.forEach(b => {
    const pos = new Float32Array(b.verts * 3), nor = new Float32Array(b.verts * 3);
    const useUv = Boolean(b.mat.map);
    const uv = useUv ? new Float32Array(b.verts * 2) : null;
    let off = 0;
    b.parts.forEach(g => {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array.subarray(0, n * 3), off * 3);
      nor.set(g.attributes.normal.array.subarray(0, n * 3), off * 3);
      if (useUv && g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, n * 2), off * 2);
      off += n;
      g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if (useUv) geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    mesh.userData = { cull: true, baked: true, cx: (b.cx + 0.5) * BAKE_CELL, cz: (b.cz + 0.5) * BAKE_CELL };
    propsGroup.add(mesh);
  });
  baked.forEach(o => {
    propsGroup.remove(o);
    o.traverse(n => { if (n.geometry) n.geometry.dispose(); });
  });
  bakeStats = { objects: baked.length, meshes: buckets.size };
}
let bakeStats = { objects: 0, meshes: 0 };

// Phase 10: big zones have a lot of scenery. Anything past the fog is hidden so
// tablets only draw (and animate) what you can actually see.
function cullDistantProps(force) {
  if (!propsGroup || !playerMesh || !currentZone) return;
  if (!force && (++cullFrame % 15 !== 0)) return;
  const fog = (scene && scene.fog && scene.fog.density) || 0.014;
  const maxD = Math.max(36, Math.min(130, 1.5 / fog) * (window.Gfx ? Gfx.cullFactor() : 1));
  const cellPad = BAKE_CELL * 0.71;
  const creatureD = window.Gfx && Gfx.isFast() ? 42 : 64; // a baked area shows while any part of it is in range
  const px = playerMesh.position.x, pz = playerMesh.position.z;
  const kids = propsGroup.children;
  for (let i = 0; i < kids.length; i++) {
    const o = kids[i], d = o.userData;
    if (!d) continue;
    if (d.baked) o.visible = Math.hypot(d.cx - px, d.cz - pz) < maxD + cellPad;
    else if (d.cull) o.visible = Math.hypot(o.position.x - px, o.position.z - pz) < maxD;
    else if (d.type === "wild" && d.creature && d.creature.alive) {
      // Phase 14: wild creatures are skinned models (the priciest thing to draw), so
      // far-off ones hide sooner than scenery, and only nearby ones cast shadows.
      const dist = Math.hypot(o.position.x - px, o.position.z - pz);
      o.visible = dist < Math.min(maxD, creatureD);
      if (o.visible) {
        const model = o.creatureHandle ? o.creatureHandle.model : null; // re-collect once the real model loads
        if (!d._casters || d._castModel !== model) { d._castModel = model; d._castOn = undefined; d._casters = []; o.traverse(n => { if (n.isMesh && n.castShadow) d._casters.push(n); }); }
        const cast = dist < 30;
        if (d._castOn !== cast) { d._castOn = cast; d._casters.forEach(n => { n.castShadow = cast; }); }
      }
    }
  }
}

// Hand-placed town layout for each Path's hub (the original Path areas).
function buildHubZone(themeName, zone) {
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
    createWorldSignpost(9.6, 0, -6.2, "SANCTUM FOES", 0xef4444, "#450a0a", "#f87171");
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
  // Phase 9: every hub town has a guide (Journey quests) and a Bounty Board.
  if (window.Journey) Journey.buildHub(themeName);
  // Phase 11: townsfolk side quests (+ their lost items).
  if (window.SideQuests) SideQuests.buildHub(themeName);

}

// =====================================================================
// ZONE BUILDING — terrain, particles, trails, portals, waystones, chests,
// guardians and biome scatter. Layouts are seeded by zone id, so a zone looks
// the same every visit (and on every device).
// =====================================================================
const _matCache = {};
function cachedMat(key, make) { return _matCache[key] || (_matCache[key] = make()); }
function stdMat(hex, opts = {}) {
  const key = `std_${hex}_${JSON.stringify(opts)}`;
  return cachedMat(key, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8, ...opts }));
}

function createTerrain(zone, visualTheme) {
  const size = (terrainRadius + 26) * 2;
  const seg = Math.max(110, Math.min(150, Math.round(size / 1.4)));
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const hill = new THREE.Color(zone.hill != null ? zone.hill : 0x2d5a2a);
  const white = new THREE.Color(1, 1, 1);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    const t = smoothstep(terrainRadius - 2, terrainRadius + 10, Math.hypot(x, z));
    tmp.copy(white).lerp(hill, t * 0.85);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const tex = createGroundTexture(zone.ground || visualTheme);
  tex.repeat.set(size / 3.4, size / 3.4);
  const style = zone.ground && zone.ground.style;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, vertexColors: true, roughness: style === "snow" ? 0.95 : 0.85,
    metalness: (style === "grid" || style === "plating" || visualTheme === "starlight") ? 0.25 : 0.06
  });
  const ground = new THREE.Mesh(geo, mat);
  ground.receiveShadow = true;
  terrainGroup.add(ground);
}

// Particles follow the player, so there's always weather nearby without
// filling the whole zone. Modes: float (motes), rise (spores/bubbles), snow, ember.
function createAmbientParticles(zone, visualTheme) {
  const p = zone.particles || { mode: "float", color: visualTheme === "starlight" ? 0x38bdf8 : (visualTheme === "citadel" ? 0xfacc15 : 0xfef08a) };
  const count = p.mode === "snow" ? 260 : (p.mode === "float" ? 70 : 130);
  const arr = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 36;
    arr[i * 3 + 1] = Math.random() * 9;
    arr[i * 3 + 2] = (Math.random() - 0.5) * 36;
    speeds[i] = 0.4 + Math.random() * 0.8;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({
    color: p.color, size: p.mode === "snow" ? 0.13 : (p.mode === "ember" ? 0.12 : 0.11),
    transparent: true, opacity: p.mode === "snow" ? 0.9 : 0.8, depthWrite: false,
    blending: p.mode === "snow" ? THREE.NormalBlending : THREE.AdditiveBlending
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  particleSystem = { points, mode: p.mode, speeds, count };
  if (window.Gfx) geo.setDrawRange(0, Math.round(count * Gfx.particleFactor()));
}

function updateParticles(dt) {
  const ps = particleSystem;
  if (!ps || !playerMesh) return;
  ps.points.position.set(playerMesh.position.x, playerMesh.position.y, playerMesh.position.z);
  const a = ps.points.geometry.attributes.position.array;
  for (let i = 0; i < ps.count; i++) {
    const k = i * 3, sp = ps.speeds[i];
    if (ps.mode === "snow") { a[k + 1] -= sp * 1.6 * dt; a[k] += Math.sin(worldClock + i) * 0.4 * dt; }
    else if (ps.mode === "rise") { a[k + 1] += sp * 0.7 * dt; a[k] += Math.sin(worldClock * 0.8 + i) * 0.25 * dt; }
    else if (ps.mode === "ember") { a[k + 1] += sp * 1.8 * dt; a[k + 2] += Math.cos(worldClock * 2 + i) * 0.5 * dt; }
    else { a[k + 1] += Math.sin(worldClock * 1.5 + i) * 0.15 * dt; a[k] += Math.cos(worldClock * 0.7 + i) * 0.12 * dt; }
    if (a[k + 1] > 9) a[k + 1] = 0;
    if (a[k + 1] < 0) a[k + 1] = 9;
  }
  ps.points.geometry.attributes.position.needsUpdate = true;
}

// A dirt/stone trail ribbon that hugs the terrain between waypoints.
let trailSegments = [];
let pendingTrails = [];
function createTrail(points, width = 2.2, colorHex = 0x8b6f47) {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    trailSegments.push({ ax, az, bx, bz });
  }
  pendingTrails.push([points, width, colorHex]);
}
function buildPendingTrails() {
  pendingTrails.forEach(args => buildTrailMesh(...args));
  pendingTrails = [];
}
function buildTrailMesh(points, width, colorHex) {
  const verts = [], idx = [];
  const samples = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.ceil(len / 0.9));
    for (let k = (i ? 1 : 0); k <= n; k++) samples.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  for (let i = 0; i < samples.length; i++) {
    const [x, z] = samples[i];
    const [nx, nz] = samples[Math.min(samples.length - 1, i + 1)];
    const [px, pz] = samples[Math.max(0, i - 1)];
    let dx = nx - px, dz = nz - pz;
    const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const w = width * (0.85 + 0.15 * Math.sin(i * 1.7));
    const lx = -dz * w / 2, lz = dx * w / 2;
    verts.push(x + lx, heightAt(x + lx, z + lz) + 0.04, z + lz, x - lx, heightAt(x - lx, z - lz) + 0.04, z - lz);
    if (i < samples.length - 1) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, stdMat(colorHex, { roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.receiveShadow = true;
  terrainGroup.add(mesh);
}
function distToTrails(x, z) {
  let best = Infinity;
  for (const s of trailSegments) {
    const vx = s.bx - s.ax, vz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz || 1)));
    best = Math.min(best, Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t)));
  }
  return best;
}

function trailColorFor(zone) {
  const st = zone.ground && zone.ground.style;
  return { grass: 0x8b6f47, snow: 0xb8c4d0, ash: 0x2a1f1b, moon: 0x8d91a8, reef: 0x1e4d5c, plating: 0x3a3d45, grid: 0x334155, tiles: 0x52525b }[st] || 0x8b6f47;
}

function portalPos(link, zone) {
  const rad = link.deg * Math.PI / 180;
  const d = zone.radius - 2.5;
  return { x: Math.sin(rad) * d, z: -Math.cos(rad) * d };
}

// ---------- PORTAL ----------
function createPortal(x, z, link, zone) {
  const target = Zones.ZONES[link.to];
  const group = new THREE.Group();
  const stoneHex = { snow: 0x94a3b8, ash: 0x3f3f46, plating: 0x475569, grid: 0x334155 }[(zone.ground || {}).style] || 0x78716c;
  const stone = stdMat(stoneHex, { roughness: 0.85 });
  [-1.35, 1.35].forEach(px => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.4, 0.6), stone);
    pillar.position.set(px, 1.7, 0); pillar.castShadow = true; group.add(pillar);
  });
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 0.7), stone);
  top.position.y = 3.55; top.castShadow = true; group.add(top);
  const swirlMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const swirl = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), swirlMat);
  swirl.position.y = 1.75; swirl.scale.set(1, 1.35, 1);
  group.add(swirl);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xede9fe, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 32), ringMat);
  ring.position.set(0, 1.75, 0.01); ring.scale.set(1, 1.35, 1);
  group.add(ring);
  const sign = createSignBoardSprite(target ? `➜ ${target.name}` : "➜ ???", "#2e1065", "#a78bfa");
  sign.position.set(0, 4.35, 0); sign.scale.set(3.4, 0.96, 1);
  group.add(sign);

  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(-x, -z); // face the zone center
  group.userData = { type: "portal", to: link.to, label: target ? target.name : "Portal", swirl, swirlMat, ringMat, sign };
  propsGroup.add(group);
  interactiveObjects.push(group);
  const sx = Math.cos(group.rotation.y) * 1.35, sz = -Math.sin(group.rotation.y) * 1.35;
  addCollider(x + sx, z + sz, 0.45);
  addCollider(x - sx, z - sz, 0.45);
  animatedProps.push({ type: "portal", mesh: swirl, ring });
  zonePortals.push(group);
  zoneMarkers.push({ kind: "portal", x, z, icon: "🌀", to: link.to });
  refreshPortalState(group);
  return group;
}

function refreshPortalState(group) {
  const d = group.userData;
  const acc = getActiveAccount(), char = getActiveChar();
  const info = (acc && char) ? Zones.unlockInfo(acc, char, d.to) : { ok: true };
  d.locked = !info.ok;
  d.lockReason = info.reason || "";
  d.swirlMat.color.setHex(d.locked ? 0x64748b : 0xa78bfa);
  d.ringMat.color.setHex(d.locked ? 0xf87171 : 0xede9fe);
  const target = Zones.ZONES[d.to];
  const title = `${d.locked ? "🔒" : "➜"} ${target.name}`;
  const fresh = createSignBoardSprite(title, d.locked ? "#3f1d1d" : "#2e1065", d.locked ? "#f87171" : "#a78bfa");
  d.sign.material.map.dispose();
  d.sign.material.map = fresh.material.map;
  d.sign.material.needsUpdate = true;
  const marker = zoneMarkers.find(m => m.kind === "portal" && m.to === d.to);
  if (marker) marker.dim = d.locked;
}
function refreshPortalStates() { zonePortals.forEach(refreshPortalState); }
window.refreshZonePortals = refreshPortalStates;

// ---------- WAYSTONE ----------
function createWaystone(x, z) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.35, 8), stdMat(0x57534e));
  base.position.y = 0.17; base.receiveShadow = true; group.add(base);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6), stdMat(0x78716c));
  pillar.position.y = 1.4; pillar.castShadow = true; group.add(pillar);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0),
    new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.8, roughness: 0.2 }));
  gem.position.y = 2.85; group.add(gem);
  const runes = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.4, 6), new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  runes.rotation.x = -Math.PI / 2; runes.position.y = 0.05; group.add(runes);
  group.position.set(x, 0, z);
  group.userData = { type: "waystone", label: "Waystone" };
  propsGroup.add(group);
  interactiveObjects.push(group);
  addCollider(x, z, 0.75);
  animatedProps.push({ type: "float", mesh: gem, baseY: 2.85, phase: 1 });
  zoneMarkers.push({ kind: "waystone", x, z, icon: "✨" });
  return group;
}

// ---------- TREASURE CHEST ----------
function createChest(x, z, chest, zone, faceYaw = 0) {
  const group = new THREE.Group();
  const wood = stdMat(chest.hidden ? 0x4c1d95 : 0x7c4a1e, { roughness: 0.75 });
  const trim = stdMat(0xfacc15, { metalness: 0.7, roughness: 0.3 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.72), wood);
  base.position.y = 0.3; base.castShadow = true; group.add(base);
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.1, 0.76), trim);
  band.position.y = 0.52; group.add(band);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.6, -0.36);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 12, 1, false, 0, Math.PI), wood);
  lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2;
  lid.position.set(0, 0, 0.36); lid.castShadow = true;
  lidPivot.add(lid);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.08), trim);
  lock.position.set(0, -0.02, 0.73); lidPivot.add(lock);
  group.add(lidPivot);
  const sparkle = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: chest.hidden ? 0xf0abfc : 0xfde047 }));
  sparkle.position.y = 1.35; group.add(sparkle);

  group.position.set(x, 0, z);
  group.rotation.y = faceYaw;
  const ready = Zones.chestReady(getActiveChar(), chest.id);
  group.userData = { type: "chest", chest, zone, label: chest.label, lidPivot, sparkle, ready };
  setChestOpenVisual(group, !ready);
  propsGroup.add(group);
  interactiveObjects.push(group);
  addCollider(x, z, 0.65);
  animatedProps.push({ type: "float", mesh: sparkle, baseY: 1.35, phase: x });
  zoneMarkers.push({ kind: "chest", x, z, icon: "🧰", hidden: !!chest.hidden, chestId: chest.id, dim: !ready });
  return group;
}
function setChestOpenVisual(group, open) {
  const d = group.userData;
  d.lidPivot.rotation.x = open ? -1.9 : 0;
  d.sparkle.visible = !open;
}

// ---------- GUARDIAN BOSS ----------
// ---------- MYTHIC SPIRE GATE (Phase 7) ----------
// A tall glowing tower with a swirl doorway. Sealed (grey, dim) until the zone's
// Guardian is beaten; then it glows and opens the Spire menu.
function createSpireGate(x, z, zone) {
  const group = new THREE.Group();
  const accent = zone.path === "starlight" ? 0xc084fc : zone.path === "citadel" ? 0xfacc15 : 0xfde047;
  const stone = stdMat(zone.path === "starlight" ? 0x312e81 : 0x57534e, { roughness: 0.8 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.4, 8), stone);
  base.position.y = 0.2; base.receiveShadow = true; group.add(base);
  // Tapering tower in stacked tiers.
  [[1.5, 1.8, 2.4, 1.6], [1.15, 1.45, 2.0, 3.8], [0.8, 1.1, 1.8, 5.7], [0.45, 0.75, 1.4, 7.3]].forEach(([rt, rb, h, y]) => {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 8), stone);
    tier.position.y = y; tier.castShadow = true; group.add(tier);
  });
  const glowMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.9, roughness: 0.3 });
  const rings = [];
  [2.85, 4.85, 6.65].forEach((y, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55 - i * 0.35, 0.07, 6, 28), glowMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = y; group.add(ring); rings.push(ring);
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), glowMat);
  gem.position.y = 8.7; group.add(gem);
  // Doorway swirl facing the zone center.
  const swirlMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28), swirlMat);
  swirl.scale.set(1, 1.5, 1); swirl.position.set(0, 1.45, 2.02); group.add(swirl);
  // Stone door frame around the swirl.
  [-0.95, 0.95].forEach(px => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.4), stone);
    post.position.set(px, 1.3, 1.95); post.castShadow = true; group.add(post);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 0.45), stone);
  lintel.position.set(0, 2.7, 1.95); group.add(lintel);
  const sign = createSignBoardSprite("🗼 Mythic Spire", "#2e1065", "#c084fc", "#f5f3ff");
  sign.position.set(0, 10.0, 0); sign.scale.set(3.6, 1.0, 1);
  group.add(sign);
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(-x, -z);
  group.userData = { type: "spire", zone, label: "Mythic Spire", glowMat, swirlMat, sign };
  propsGroup.add(group);
  interactiveObjects.push(group);
  addCollider(x, z, 1.9);
  animatedProps.push({ type: "spire", gem, baseY: 8.7, rings, swirl });
  zoneMarkers.push({ kind: "spire", x, z, icon: "🗼" });
  zoneSpireGate = group;
  refreshSpireGateState();
  return group;
}
function refreshSpireGateState() {
  if (!zoneSpireGate || !window.Spire) return;
  const d = zoneSpireGate.userData;
  const open = Spire.unlocked(getActiveAccount(), getActiveChar(), d.zone);
  const accent = d.zone.path === "starlight" ? 0xc084fc : d.zone.path === "citadel" ? 0xfacc15 : 0xfde047;
  d.glowMat.color.setHex(open ? accent : 0x64748b);
  d.glowMat.emissive.setHex(open ? accent : 0x1e293b);
  d.swirlMat.color.setHex(open ? accent : 0x475569);
  d.swirlMat.opacity = open ? 0.8 : 0.4;
  const fresh = createSignBoardSprite(open ? `🗼 Mythic Spire • Floor ${Spire.nextFloor(getActiveChar())}` : "🔒 Mythic Spire", open ? "#2e1065" : "#3f1d1d", open ? "#c084fc" : "#f87171", "#f5f3ff");
  d.sign.material.map.dispose();
  d.sign.material.map = fresh.material.map;
  d.sign.material.needsUpdate = true;
  const m = zoneMarkers.find(mk => mk.kind === "spire");
  if (m) m.dim = !open;
}
window.refreshSpireGate = refreshSpireGateState;

function createGuardianArena(x, z, zone) {
  const g = zone.guardian;
  const arenaGroup = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.95, 40), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; arenaGroup.add(ring);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6 + (i % 2) * 0.6, 0.5), stdMat(0x57534e));
    st.position.set(Math.cos(a) * 4.6, 0.8, Math.sin(a) * 4.6); st.rotation.y = a; st.castShadow = true;
    arenaGroup.add(st);
    addCollider(x + Math.cos(a) * 4.6, z + Math.sin(a) * 4.6, 0.4);
  }
  arenaGroup.position.set(x, 0, z);
  propsGroup.add(arenaGroup);
  let crown = null, tag = null;

  const mesh = createCreatureMesh({ species: g.species, role: g.role, art: g.art }, {
    // Sit the crown on top of the real model once it has loaded.
    onReady: h => {
      h.fx.add(crown); crown.position.set(0, Creatures.topY(mesh) - h.baseY + 0.02, 0);
      // wait until the idle animation has posed the skeleton, then seat the crown
      setTimeout(() => { if (mesh.parent) seatCrownOnHead(mesh, crown); }, 700);
      if (tag) tag.position.y = Math.max(2.6, Creatures.topY(mesh) * mesh.scale.y + 0.9);
    }
  });
  mesh.scale.setScalar(2.3);
  crown = new THREE.Group();
  const gold = stdMat(0xfacc15, { metalness: 0.8, roughness: 0.25, emissive: 0x854d0e, emissiveIntensity: 0.3 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.08, 12, 1, true), gold);
  crown.add(band);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 6), gold);
    spike.position.set(Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17); crown.add(spike);
  }
  if (!crown.parent) { crown.position.set(0, 1.0, 0.3); mesh.add(crown); }
  const holder = new THREE.Group();
  holder.add(mesh);
  const beatenBefore = window.Zones && Zones.guardianBeaten(getActiveChar(), zone.id);
  tag = createSignBoardSprite(`👑 ${g.species} • Lv ${g.level}${beatenBefore ? "+" : ""}`, "#450a0a", "#f87171", "#fecaca");
  tag.position.set(0, mesh.creatureHandle && mesh.creatureHandle.ready ? Math.max(2.6, Creatures.topY(mesh) * mesh.scale.y + 0.9) : 3.9, 0); tag.scale.set(3.4, 0.96, 1);
  holder.add(tag);
  holder.position.set(x, 0, z);
  const slumber = createSignBoardSprite("💤 Returns tomorrow", "#1e293b", "#94a3b8", "#cbd5e1");
  slumber.position.set(x, 2.2, z); slumber.scale.set(2.8, 0.8, 1);
  propsGroup.add(slumber);
  propsGroup.add(holder);
  holder.userData = { type: "guardian", zone, label: g.species, ringMat };
  addCollider(x, z, 1.2);
  zoneGuardian = { group: holder, mesh, zone, slumber, ringMat };
  animatedProps.push({ type: "guardian", mesh, ringMat, nextRoar: 0 });
  zoneMarkers.push({ kind: "guardian", x, z, icon: "👑" });
  refreshGuardianState();
}
function refreshGuardianState() {
  if (!zoneGuardian) return;
  const char = getActiveChar();
  const asleep = Zones.guardianDoneToday(char, zoneGuardian.zone.id);
  zoneGuardian.group.visible = !asleep;
  zoneGuardian.slumber.visible = asleep;
  const i = interactiveObjects.indexOf(zoneGuardian.group);
  if (asleep && i >= 0) interactiveObjects.splice(i, 1);
  if (!asleep && i < 0) interactiveObjects.push(zoneGuardian.group);
  const m = zoneMarkers.find(mk => mk.kind === "guardian");
  if (m) m.dim = asleep;
}

// ---------- ZONE LAYOUT ----------
// Places the shared zone features. Hubs keep their hand-built center and only
// get portals, chests, a waystone and outer scenery.
function placeZoneFeatures(zone, isHub) {
  trailSegments = [];
  const R = zone.radius;
  const rnd = mulberry32(seedFrom(zone.id));
  const reserved = [];
  const reserve = (x, z, r) => reserved.push({ x, z, r });
  const free = (x, z, r) => reserved.every(p => Math.hypot(x - p.x, z - p.z) > p.r + r) && distToTrails(x, z) > 1.6 + r;
  const ang = (deg, d) => { const a = deg * Math.PI / 180; return { x: Math.sin(a) * d, z: -Math.cos(a) * d }; };
  const portalDegs = zone.links.map(l => l.deg);
  const nearPortal = deg => portalDegs.some(p => Math.abs(((deg - p + 540) % 360) - 180) < 28);

  const center = isHub ? { x: -3, z: -9.5 } : { x: 0, z: 0 };
  if (isHub) reserve(0, 0, 17.5);
  else { reserve(0, 0, 4.5); addFlatPad(0, 0, 4); }

  // Portals + trails toward them.
  zone.links.forEach(link => {
    const p = portalPos(link, zone);
    createPortal(p.x, p.z, link, zone);
    reserve(p.x, p.z, 3.2);
    addFlatPad(p.x, p.z, 2.5);
    const start = isHub ? ang(link.deg, 13) : ang(link.deg, 2.5);
    const mid = ang(link.deg + (rnd() - 0.5) * 22, (R + (isHub ? 13 : 2)) / 2);
    const end = ang(link.deg, R - 4.2);
    createTrail([[start.x, start.z], [mid.x, mid.z], [end.x, end.z]], 2.3, trailColorFor(zone));
  });

  createWaystone(center.x, center.z);
  if (!isHub) {
    createWorldSignpost(-2.6, 0, 2.4, zone.name.toUpperCase(), 0xa78bfa, "#2e1065", "#a78bfa");
    // small stone plaza around the waystone
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.12, 24), stdMat(trailColorFor(zone), { roughness: 0.9 }));
    plaza.position.set(0, 0.05, 0); plaza.receiveShadow = true; propsGroup.add(plaza);
  }

  // Guardian arena (guards the way forward).
  let arena = null;
  if (zone.guardian) {
    const fwd = zone.links.find(l => l.deg === 0) ? 0 : 0;
    const side = rnd() < 0.5 ? -1 : 1;
    const deg = zone.links.length > 1 ? fwd + side * (34 + rnd() * 10) : 0;
    arena = ang(deg, R * 0.6);
    createTrail([[0, 0], [arena.x * 0.5 + side * 2, arena.z * 0.5], [arena.x * 0.86, arena.z * 0.86]], 1.8, trailColorFor(zone));
    createGuardianArena(arena.x, arena.z, zone);
    reserve(arena.x, arena.z, 6);
    addFlatPad(arena.x, arena.z, 5);
  }

  // Phase 7: Mythic Spire gate, off to the side of the Guardian.
  if (zone.spire) {
    const side = arena && arena.x > 0 ? -1 : 1;
    const p = ang(side * 78, R * 0.55);
    createTrail([[0, 0], [p.x * 0.5, p.z * 0.5 + 1.5], [p.x * 0.82, p.z * 0.82]], 1.8, trailColorFor(zone));
    createSpireGate(p.x, p.z, zone);
    reserve(p.x, p.z, 5);
    addFlatPad(p.x, p.z, 4);
  }

  // Chests: one along the way, one hidden near the edge.
  (zone.chests || []).forEach((chest, i) => {
    for (let tries = 0; tries < 60; tries++) {
      const deg = rnd() * 360;
      if (nearPortal(deg)) continue;
      const d = chest.hidden ? R - 3.5 - rnd() * 2 : (isHub ? 19 + rnd() * 5 : R * (0.35 + rnd() * 0.2));
      const p = ang(deg, d);
      if (!free(p.x, p.z, 2)) continue;
      createChest(p.x, p.z, chest, zone, Math.atan2(-p.x, -p.z));
      addFlatPad(p.x, p.z, 1);
      reserve(p.x, p.z, chest.hidden ? 3.5 : 2.2);
      break;
    }
  });

  // Gathering nodes (wild zones; hubs already have theirs).
  // Phase 10: bigger zones get a few extra nodes so gathering isn't a long walk.
  const nodeList = (zone.nodes || []).slice();
  if (!isHub && zone.radius > 55) nodeList.push(...nodeList.slice(0, Math.ceil(nodeList.length / 2)));
  if (!isHub) nodeList.forEach(([kind, label], i, list) => {
    for (let tries = 0; tries < 50; tries++) {
      const deg = (i / list.length) * 360 + rnd() * 50;
      const p = ang(deg, R * (0.28 + rnd() * 0.45));
      if (!free(p.x, p.z, 1.6)) continue;
      createResourceNode(p.x, 0, p.z, kind, label);
      reserve(p.x, p.z, 1.8);
      addFlatPad(p.x, p.z, 1.1);
      break;
    }
  });

  // Landmarks: ponds, lava pools, craters.
  const landmarks = (zone.landmarks || []).slice();
  const landmarkSpots = []; // Phase 14: scatter keeps a wider berth from pond / lava rims
  if (!isHub && zone.radius > 55 && landmarks.length) landmarks.push(landmarks[0]);
  landmarks.forEach(lm => {
    for (let tries = 0; tries < 60; tries++) {
      const r = 2.6 + rnd() * 2.2;
      const p = ang(rnd() * 360, (isHub ? 21 : R * 0.3) + rnd() * R * 0.4);
      if (Math.hypot(p.x, p.z) > R - r - 2 || !free(p.x, p.z, r + 0.5)) continue;
      createLandmark(lm, p.x, p.z, r, zone);
      reserve(p.x, p.z, r + 0.6);
      landmarkSpots.push({ x: p.x, z: p.z, r: r + 1.5 });
      addFlatPad(p.x, p.z, r + 0.4);
      break;
    }
  });

  // Phase 10: hidden 📍 places (camps, ruins, shrines, lairs…) out toward the edges.
  // Phase 14: places try to stay well clear of the Guardian arena and the Spire gate.
  const farFrom = [];
  if (arena) farFrom.push({ x: arena.x, z: arena.z, r: 19 });
  if (window.Explore) placedSpots = Explore.placeSpots(zone, { rnd, free, reserve, ang, nearPortal, farFrom });

  // Wild creature groups.
  if (!isHub) {
    const groups = Math.max(5, Math.round(5 * (zone.scatterScale || 1) * 0.8));
    for (let i = 0; i < groups; i++) {
      for (let tries = 0; tries < 50; tries++) {
        const deg = (i / groups) * 360 + rnd() * 60;
        const p = ang(deg, R * (0.26 + rnd() * 0.56));
        if (!reserved.every(q => Math.hypot(p.x - q.x, p.z - q.z) > q.r + 2.5)) continue;
        spawnWildGroup(p.x, p.z, zone.path, 3, 3.6, zone.levels);
        reserve(p.x, p.z, 3);
        break;
      }
    }
  } else {
    // a couple of extra groups out in the hub's wider fields
    [70, 250].forEach(deg => { const p = ang(deg + rnd() * 30, 24); spawnWildGroup(p.x, p.z, zone.path, 2, 3.2, zone.levels); reserve(p.x, p.z, 3); });
    // Phase 10: the hub's new outer fields
    if (R > 40) [150, 330].forEach(deg => { const p = ang(deg + rnd() * 30, 34); if (free(p.x, p.z, 3)) { spawnWildGroup(p.x, p.z, zone.path, 2, 3.2, zone.levels); reserve(p.x, p.z, 3); } });
  }

  scatterProps(zone, rnd, (x, z, r) => free(x, z, r) && landmarkSpots.every(q => Math.hypot(x - q.x, z - q.z) > q.r + r), reserve, isHub);

  // Arrival point.
  const arrival = window.zoneArrival || {};
  if (arrival.from) {
    const back = zone.links.find(l => l.to === arrival.from);
    if (back) {
      const p = ang(back.deg, R - 11);
      return { x: p.x, z: p.z, yaw: Math.atan2(-p.x, -p.z) };
    }
  }
  if (isHub) return null;
  return { x: 2.8, z: 1.8, yaw: Math.PI };
}

function buildWildZone(zone) {
  return placeZoneFeatures(zone, false);
}

const SCATTER_RADIUS = {
  tree: 1.0, pine: 0.9, bush: 0.8, flower: 0.4, rock: 1.0, mushroom: 0.6, giantMushroom: 1.4, deadTree: 0.8, log: 1.2,
  lavaRock: 1.1, crystal: 0.9, iceSpike: 0.9, coral: 0.8, jellyPlant: 0.7, scrap: 1.2, pylon: 0.7, console: 1.0,
  pillar: 1.0, brazier: 0.7, ruin: 1.3
};
function scatterProps(zone, rnd, free, reserve, isHub) {
  const R = zone.radius;
  const crystals = zone.crystal || [0x67e8f9, 0xa78bfa];
  (zone.scatter || []).forEach(([type, baseCount]) => {
    const count = Math.round(baseCount * (zone.scatterScale || 1));
    let placed = 0;
    for (let tries = 0; tries < count * 10 && placed < count; tries++) {
      const a = rnd() * Math.PI * 2;
      // most props inside the playable area, ~30% out on the hills to frame the zone
      const outer = rnd() < 0.3;
      const minR = isHub ? 18.5 : 5.5;
      const d = outer ? R + 1 + rnd() * 9 : minR + Math.sqrt(rnd()) * (R - 1.5 - minR);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const pr = SCATTER_RADIUS[type] || 1;
      if (!outer && !free(x, z, pr)) continue;
      const s = 0.8 + rnd() * 0.5;
      createScatterProp(type, x, z, s, rnd, zone, crystals);
      if (!outer) reserve(x, z, pr * 0.6);
      placed++;
    }
  });
}

function createScatterProp(type, x, z, s, rnd, zone, crystals) {
  const before = propsGroup.children.length;
  switch (type) {
    case "tree": createTree(x, 0, z); break;
    case "pine": createPineTree(x, z, s, zone.snowy); break;
    case "bush": createBush(x, 0, z); break;
    case "flower": createFlowerPatch(x, 0, z, [0xf43f5e, 0xfacc15, 0x38bdf8, 0xa78bfa][Math.floor(rnd() * 4)]); break;
    case "rock": createRock(x, 0, z, zone.snowy ? 0x94a3b8 : (zone.ground && zone.ground.style === "ash" ? 0x3f3f46 : undefined)); break;
    case "mushroom": createMushroomCluster(x, 0, z, [0xef4444, 0x38bdf8, 0xf59e0b, 0xa78bfa][Math.floor(rnd() * 4)]); break;
    case "giantMushroom": createGiantMushroom(x, z, s, [0xa78bfa, 0x38bdf8, 0xf472b6, 0x34d399][Math.floor(rnd() * 4)]); break;
    case "deadTree": createDeadTree(x, z, s, rnd); break;
    case "log": createLog(x, z, rnd); break;
    case "lavaRock": createLavaRock(x, z, s); break;
    case "crystal": createCrystalCluster(x, z, s, crystals[Math.floor(rnd() * crystals.length)], rnd); break;
    case "iceSpike": createCrystalCluster(x, z, s * 1.2, 0xbae6fd, rnd, true); break;
    case "coral": createCoral(x, z, s, [0xf472b6, 0xfb923c, 0x2dd4bf, 0xa78bfa][Math.floor(rnd() * 4)], rnd); break;
    case "jellyPlant": createJellyPlant(x, z, s, [0x5eead4, 0xf0abfc, 0x93c5fd][Math.floor(rnd() * 3)]); break;
    case "scrap": createScrapPile(x, z, rnd); break;
    case "pylon": createSciFiPylon(x, 0, z, zone.pylonCore); break;
    case "console": createSciFiConsole(x, 0, z); break;
    case "pillar": createCastlePillar(x, 0, z); break;
    case "brazier": createCitadelBrazier(x, 0, z); break;
    case "ruin": createRuin(x, z, rnd); break;
  }
  // a little random turn so repeated props don't look stamped
  for (let i = before; i < propsGroup.children.length; i++) {
    const o = propsGroup.children[i];
    o.rotation.y += rnd() * Math.PI * 2;
    if (!o.userData || !o.userData.type) { o.userData = o.userData || {}; o.userData.cull = true; } // scenery only
  }
}

// ---------- BIOME PROPS ----------
function createPineTree(x, z, s = 1, snowy = false) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.4, 8), stdMat(0x5b3a1e, { roughness: 0.9 }));
  trunk.position.y = 0.7; trunk.castShadow = true; g.add(trunk);
  const leaf = stdMat(snowy ? 0x2f5d4a : 0x1f5a3a, { roughness: 0.85 });
  const snow = stdMat(0xf8fafc, { roughness: 0.9 });
  [[1.35, 1.6, 1.2], [1.05, 1.4, 2.1], [0.7, 1.2, 2.9]].forEach(([r, h, y]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), leaf);
    cone.position.y = y; cone.castShadow = true; g.add(cone);
    if (snowy) { const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.4, 9), snow); cap.position.y = y + h * 0.32; g.add(cap); }
  });
  g.scale.setScalar(s * 1.15);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.45 * s);
}

function createGiantMushroom(x, z, s, capHex) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 10), stdMat(0xf5f0e1, { roughness: 0.8 }));
  stem.position.y = 1.2; stem.castShadow = true; g.add(stem);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: capHex, emissive: capHex, emissiveIntensity: 0.35, roughness: 0.55 }));
  cap.position.y = 2.3; cap.scale.set(1, 0.6, 1); cap.castShadow = true; g.add(cap);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05, dot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), dotMat);
    dot.position.set(Math.cos(a) * 0.85, 2.85 - (i % 2) * 0.12, Math.sin(a) * 0.85); g.add(dot);
  }
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.45 * s);
}

function createDeadTree(x, z, s, rnd) {
  const g = new THREE.Group();
  const bark = stdMat(0x3f2d22, { roughness: 0.95 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 2.6, 7), bark);
  trunk.position.y = 1.3; trunk.castShadow = true; g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.1, 5), bark);
    br.position.set(0, 1.6 + i * 0.35, 0); br.rotation.z = (i % 2 ? 1 : -1) * (0.7 + rnd() * 0.4); br.rotation.y = i * 2.1;
    br.translateY(0.5); g.add(br);
  }
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.35 * s);
}

function createLog(x, z, rnd) {
  const g = new THREE.Group();
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.4, 10), stdMat(0x6b4423, { roughness: 0.9 }));
  log.rotation.z = Math.PI / 2; log.position.y = 0.3; log.castShadow = true; g.add(log);
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), stdMat(0x4d7c0f));
  moss.scale.set(1.6, 0.4, 1); moss.position.set(0.3, 0.6, 0); g.add(moss);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.9);
}

function createLavaRock(x, z, s) {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), stdMat(0x27201d, { roughness: 0.95 }));
  rock.scale.set(1.3, 0.85, 1.1); rock.position.y = 0.45; rock.castShadow = true; g.add(rock);
  const glow = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0),
    cachedMat("lavaglow", () => new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.1 })));
  glow.position.set(0.35, 0.75, 0.2); g.add(glow);
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.85 * s);
}

function createCrystalCluster(x, z, s, hex, rnd, ice = false) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: ice ? 0.15 : 0.45, roughness: 0.15, metalness: 0.2, transparent: true, opacity: ice ? 0.85 : 0.92 });
  for (let i = 0; i < 4; i++) {
    const h = (ice ? 2.2 : 1.4) * (0.5 + rnd() * 0.7);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.22 + rnd() * 0.14, h, 6), mat);
    c.position.set((rnd() - 0.5) * 0.7, h / 2, (rnd() - 0.5) * 0.7);
    c.rotation.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5);
    c.castShadow = true; g.add(c);
  }
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.55 * s);
}

function createCoral(x, z, s, hex, rnd) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const h = 0.8 + rnd() * 1.2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, h, 6), mat);
    b.position.set((rnd() - 0.5) * 0.6, h / 2, (rnd() - 0.5) * 0.6);
    b.rotation.set((rnd() - 0.5) * 0.8, 0, (rnd() - 0.5) * 0.8);
    g.add(b);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), mat);
    tip.position.copy(b.position); tip.position.y = h; g.add(tip);
  }
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.45 * s);
}

function createJellyPlant(x, z, s, hex) {
  const g = new THREE.Group();
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.8, 6), stdMat(0x0f766e));
  stalk.position.y = 0.9; g.add(stalk);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10),
    new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.7, transparent: true, opacity: 0.8 }));
  bulb.position.y = 2.0; bulb.scale.set(1, 0.8, 1); g.add(bulb);
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.3);
  animatedProps.push({ type: "bob", mesh: bulb, baseY: 2.0, phase: x + z });
}

function createScrapPile(x, z, rnd) {
  const g = new THREE.Group();
  const mats = [stdMat(0x475569, { metalness: 0.6, roughness: 0.4 }), stdMat(0x7f1d1d, { metalness: 0.4 }), stdMat(0x1f2937, { metalness: 0.7 })];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.4 + rnd() * 0.9, 0.3 + rnd() * 0.7, 0.4 + rnd() * 0.8), mats[i % 3]);
    b.position.set((rnd() - 0.5) * 1.2, 0.3 + rnd() * 0.3 * i * 0.4, (rnd() - 0.5) * 1.2);
    b.rotation.set(rnd() * 0.5, rnd() * 3, rnd() * 0.5); b.castShadow = true; g.add(b);
  }
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  light.position.y = 1.0; g.add(light);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.9);
}

function createRuin(x, z, rnd) {
  const g = new THREE.Group();
  const stone = stdMat(0x6b7280, { roughness: 0.9 });
  const h = 1.2 + rnd() * 2.2;
  const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, h, 0.9), stone);
  col.position.y = h / 2; col.rotation.z = (rnd() - 0.5) * 0.15; col.castShadow = true; g.add(col);
  const chunk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.8), stone);
  chunk.position.set(1.1, 0.25, 0.3); chunk.rotation.y = 0.6; chunk.castShadow = true; g.add(chunk);
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), stdMat(0x3f6212));
  moss.scale.set(1.4, 0.4, 1.2); moss.position.set(0, h, 0); g.add(moss);
  g.position.set(x, 0, z);
  propsGroup.add(g);
  addCollider(x, z, 0.7);
}

function createLandmark(lm, x, z, r, zone) {
  if (lm.type === "crater") {
    const crater = new THREE.Mesh(new THREE.RingGeometry(r * 0.75, r, 28), new THREE.MeshStandardMaterial({ color: 0x4b4f66, side: THREE.DoubleSide, roughness: 1 }));
    crater.rotation.x = -Math.PI / 2; crater.position.set(x, 0.05, z);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 0.75, 28), new THREE.MeshStandardMaterial({ color: 0x3b3f55, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(x, 0.03, z);
    propsGroup.add(crater); propsGroup.add(floor);
    return;
  }
  const isLava = lm.type === "lava";
  const hex = lm.color || (isLava ? 0xf97316 : 0x38bdf8);
  const mat = isLava
    ? new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9, roughness: 0.4 })
    : new THREE.MeshStandardMaterial({ color: hex, emissive: lm.glow ? hex : 0x000000, emissiveIntensity: lm.glow ? 0.35 : 0, roughness: lm.ice ? 0.1 : 0.15, metalness: 0.3, transparent: !lm.ice, opacity: lm.ice ? 1 : 0.82 });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat);
  pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.07, z);
  propsGroup.add(pool);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 6, 32), stdMat(isLava ? 0x1c1917 : 0x78716c));
  rim.rotation.x = Math.PI / 2; rim.position.set(x, 0.08, z);
  propsGroup.add(rim);
  if (isLava) animatedProps.push({ type: "glow", mat, phase: x });
  // you can walk on ice, but not into water or lava
  if (!lm.ice) addCollider(x, z, r - 0.3);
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
  group.userData.bake = true; // Phase 14: plain scenery → merged after the zone is built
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
  group.userData.bake = true; // Phase 14: plain scenery → merged after the zone is built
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

function createRock(x, y, z, colorHex = 0x64748b) {
  const rockGeo = new THREE.DodecahedronGeometry(0.8, 1);
  const rockMat = stdMat(colorHex, { roughness: 0.9 });
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.position.set(x, y + 0.36, z);
  rock.scale.set(1.3, 0.72, 1.1);
  rock.castShadow = true;
  rock.receiveShadow = true;
  rock.userData.bake = true; // Phase 14: plain scenery → merged after the zone is built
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
  tree.userData.bake = true; // Phase 14: plain scenery → merged after the zone is built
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
  bush.userData.bake = true; // Phase 14: plain scenery → merged after the zone is built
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

function createSciFiPylon(x, y, z, coreHex) {
  const group = new THREE.Group();
  const colGeo = new THREE.CylinderGeometry(0.32, 0.42, 3.2, 10);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
  const col = new THREE.Mesh(colGeo, colMat);
  col.position.y = 1.6;
  col.castShadow = true;
  group.add(col);

  const coreGeo = new THREE.OctahedronGeometry(0.45, 1);
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreHex || 0xa855f7,
    emissive: coreHex || 0x7e22ce,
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

// Animated creature model (assets/creatures) with the sculpted mesh as a stand-in
// while it loads — or for good, if no model fits the species.
function createCreatureMesh(subject, opts = {}) {
  const saved = petLimbs;
  let limbs = null;
  const fallback = s => {
    const m = createSculptedPetMesh({ name: s.species || s.name, role: s.role, art: s.art });
    limbs = petLimbs;
    return m;
  };
  let mesh;
  if (window.Creatures && Creatures.specFor(subject)) {
    mesh = Creatures.create(subject, { fallback, onReady: opts.onReady, autoPrune: opts.autoPrune });
  } else {
    mesh = fallback(subject);
  }
  mesh.userData.fallbackLimbs = limbs;
  petLimbs = saved;
  return mesh;
}

function createPetBillboard(pet) {
  // A swapped or evolved pet appears where the old one stood, not back at spawn.
  const prevPos = petGroup && playerMesh ? petGroup.position.clone() : null;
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
    petGroup = createCreatureMesh(pet);
    petLimbs = petGroup.userData.fallbackLimbs;
    // Evolved pets grow a little with each star.
    petGroup.scale.setScalar(1 + 0.07 * Math.max(0, (pet.stars || 1) - 1));
    petGroup.position.set(0.6, 0, -1.3);
    if (prevPos) petGroup.position.copy(prevPos);
    scene.add(petGroup);
  }

  petRingMesh = buildPetAura(pet);
  petRingMesh.position.set(0.6, 0.02, -1.3);
  if (petGroup) petRingMesh.position.set(petGroup.position.x, 0.02, petGroup.position.z);
  scene.add(petRingMesh);
}

// ---------- AURAS (Phase 8) ----------
// Pet ring: plain gold, or the Sigil Shop aura the hero wears. Ascended pets also
// get one orbiting gem per rank and a thin outer halo in their rank color.
function flatRing(inner, outer, color, opacity, y = 0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 32),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}
function buildPetAura(pet) {
  const group = new THREE.Group();
  const aura = window.SpireShop ? SpireShop.auraFor(getActiveChar(), "petAura") : null;
  const rank = window.Ascension ? Ascension.rankOf(pet) : 0;
  group.add(flatRing(0.34, 0.48, aura ? aura.color : 0xfacc15, aura ? 0.75 : 0.42));
  const pulse = [];
  if (aura) {
    const glow = flatRing(0.5, 0.78, aura.glow, 0.28, 0.01);
    group.add(glow); pulse.push(glow);
  }
  const gems = [];
  if (rank) {
    const r = Ascension.info(pet);
    group.add(flatRing(0.86, 0.92, r.color, 0.6, 0.015));
    const gemMat = new THREE.MeshBasicMaterial({ color: r.color });
    for (let i = 0; i < rank; i++) {
      const a = (i / rank) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), gemMat);
      gem.position.set(Math.cos(a) * 0.89, 0.25, Math.sin(a) * 0.89);
      gem.userData.phase = a;
      group.add(gem); gems.push(gem);
    }
  }
  group.userData = { pulse, gems, spin: aura || rank ? 0.9 : 0 };
  return group;
}

// Hero halo from the Sigil Shop: a glowing double ring + a few drifting sparkles.
function buildHeroAura(char) {
  const aura = window.SpireShop ? SpireShop.auraFor(char, "heroAura") : null;
  if (!aura) return null;
  const group = new THREE.Group();
  group.add(flatRing(0.62, 0.74, aura.color, 0.7, 0.02));
  const glow = flatRing(0.76, 1.08, aura.glow, 0.22, 0.01);
  group.add(glow);
  const sparkMat = new THREE.MeshBasicMaterial({ color: aura.glow, transparent: true, opacity: 0.85 });
  const sparks = [];
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), sparkMat);
    const a = (i / 5) * Math.PI * 2;
    sp.position.set(Math.cos(a) * 0.7, 0.2 + (i % 3) * 0.35, Math.sin(a) * 0.7);
    sp.userData.phase = a;
    group.add(sp); sparks.push(sp);
  }
  group.userData = { pulse: [glow], gems: sparks, spin: 0.7, rise: true, aura: aura.id };
  return group;
}
function refreshHeroAura() {
  if (heroAuraMesh) { scene.remove(heroAuraMesh); heroAuraMesh = null; }
  if (!scene || !playerMesh) return;
  heroAuraMesh = buildHeroAura(getActiveChar());
  if (heroAuraMesh) {
    heroAuraMesh.position.copy(playerMesh.position);
    scene.add(heroAuraMesh);
  }
}
function animateAura(group, dt, x, z) {
  if (!group) return;
  group.position.x = x;
  group.position.z = z;
  group.position.y = heightAt(x, z) + 0.03;
  const d = group.userData || {};
  if (d.spin) group.rotation.y += dt * d.spin;
  (d.pulse || []).forEach(m => { m.material.opacity = 0.18 + 0.14 * (1 + Math.sin(worldClock * 2.4)) / 2; });
  (d.gems || []).forEach(g => {
    if (d.rise) { g.position.y += dt * 0.35; if (g.position.y > 1.6) g.position.y = 0.15; }
    else g.position.y = 0.25 + Math.sin(worldClock * 2 + g.userData.phase) * 0.08;
    g.rotation.y += dt * 2;
  });
}
// Called after buying / wearing an aura or Ascending.
window.refreshCosmetics = function () {
  if (!scene) return;
  if (typeof createPetBillboard === "function") createPetBillboard(getActivePet());
  refreshHeroAura();
};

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
  if (playerHero && !(window.Travel && Travel.isRiding())) playerHero.play("jump");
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
  updateParticles(dt);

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
  const walking = analog < 0.55;
  // Phase 13: sprint (Shift / 🏃, uses Stamina) and mounts (R / 🐎).
  const riding = Boolean(window.Travel && Travel.isRiding());
  const travelMult = window.Travel ? Travel.speedMult(dt, inputMag > 0 && !walking) : 1;
  const runSpeed = 5.4 * getPlayerSpeedMultiplier() * travelMult;
  const targetSpeed = inputMag > 0 ? (walking ? 2.2 * (riding ? Travel.RIDE_MULT : 1) : runSpeed) * (analog < 1 ? Math.max(0.45, analog) : 1) : 0;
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
    const maxR = terrainRadius - 0.8;
    const r = Math.hypot(playerMesh.position.x, playerMesh.position.z);
    if (r > maxR) {
      playerMesh.position.x *= maxR / r;
      playerMesh.position.z *= maxR / r;
    }
  }
  playerMesh.rotation.y = playerYaw;

  // Jump & gravity (ground follows the terrain)
  const groundY = heightAt(playerMesh.position.x, playerMesh.position.z);
  if (!playerOnGround) {
    playerVelY -= 18 * dt;
    playerMesh.position.y += playerVelY * dt;
    if (playerMesh.position.y <= groundY) { playerMesh.position.y = groundY; playerVelY = 0; playerOnGround = true; }
  } else {
    playerMesh.position.y = groundY;
  }

  if (playerHero) playerHero.setLocomotion(moveSpeedCurrent / 5.4);
  if (window.Travel) Travel.tick(dt, moveSpeedCurrent);

  // Pet follows
  const fwdX = Math.sin(playerYaw), fwdZ = Math.cos(playerYaw);
  const leftX = -Math.cos(playerYaw), leftZ = Math.sin(playerYaw);
  const petBack = window.Travel ? Travel.petBack() : 1.45;
  const desiredPetX = playerMesh.position.x - fwdX * petBack + leftX * 0.75;
  const desiredPetZ = playerMesh.position.z - fwdZ * petBack + leftZ * 0.75;
  const follow = Math.min(1, dt * (riding ? 6 : 4.5));
  if (petGroup) {
    const prevX = petGroup.position.x, prevZ = petGroup.position.z;
    petGroup.position.x += (desiredPetX - prevX) * follow;
    petGroup.position.z += (desiredPetZ - prevZ) * follow;
    const step = Math.hypot(petGroup.position.x - prevX, petGroup.position.z - prevZ);
    const modelPet = Boolean(petGroup.creatureHandle);
    petGroup.position.y = heightAt(petGroup.position.x, petGroup.position.z) + (!modelPet && step > 0.004 ? Math.abs(Math.sin(worldClock * 9)) * 0.08 : 0);
    updatePetLimbAnimation(Math.min(1.3, step / (dt * 4)));
    if (step > 0.004) petGroup.rotation.y = Math.atan2(petGroup.position.x - prevX, petGroup.position.z - prevZ);
  }
  if (petRingMesh && petGroup) animateAura(petRingMesh, dt, petGroup.position.x, petGroup.position.z);
  if (heroAuraMesh) animateAura(heroAuraMesh, dt, playerMesh.position.x, playerMesh.position.z);

  // Camera
  cameraDist += (targetCameraDist - cameraDist) * Math.min(1, dt * 8);
  const horiz = Math.cos(cameraPitch) * cameraDist;
  const vert = Math.sin(cameraPitch) * cameraDist;
  const lookY = groundY + (playerMesh.position.y - groundY) * 0.5 + 1.3;
  const camX = playerMesh.position.x - Math.sin(cameraYaw) * horiz;
  const camZ = playerMesh.position.z - Math.cos(cameraYaw) * horiz;
  camera.position.set(camX, Math.max(lookY + vert, heightAt(camX, camZ) + 0.7), camZ);
  camera.lookAt(playerMesh.position.x, lookY, playerMesh.position.z);

  if (sunLightRef) {
    sunLightRef.position.set(playerMesh.position.x + 14, groundY + 24, playerMesh.position.z + 12);
    sunLightRef.target.position.set(playerMesh.position.x, groundY, playerMesh.position.z);
  }
  if (++minimapFrame % 5 === 0) updateMinimap();
  if (minimapFrame % 6 === 0 && window.Explore) Explore.tick(playerMesh.position.x, playerMesh.position.z);
  cullDistantProps();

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
    } else if (item.type === "spire") {
      item.gem.position.y = item.baseY + Math.sin(worldClock * 1.5) * 0.25;
      item.gem.rotation.y += 0.025;
      item.rings.forEach((r, i) => { r.rotation.z += (i % 2 ? -0.02 : 0.02); });
      item.swirl.rotation.z += 0.04;
    } else if (item.type === "portal") {
      item.mesh.rotation.z += 0.03;
      item.ring.rotation.z -= 0.015;
    } else if (item.type === "bob" && item.mesh) {
      item.mesh.position.y = item.baseY + Math.sin(worldClock * 1.4 + item.phase) * 0.12;
    } else if (item.type === "glow" && item.mat) {
      item.mat.emissiveIntensity = 0.75 + Math.sin(worldClock * 2 + item.phase) * 0.25;
    } else if (item.type === "guardian" && item.mesh) {
      item.mesh.position.y = Math.abs(Math.sin(worldClock * 1.6)) * 0.12;
      item.ringMat.opacity = 0.35 + Math.sin(worldClock * 3) * 0.2;
      if (playerMesh && item.mesh.parent) {
        const g = item.mesh.parent.position;
        const want = Math.atan2(playerMesh.position.x - g.x, playerMesh.position.z - g.z);
        let diff = want - item.mesh.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const dist = Math.hypot(playerMesh.position.x - g.x, playerMesh.position.z - g.z);
        if (dist < 14) item.mesh.rotation.y += diff * 0.04;
        // Guardians roar at challengers who come close.
        if (dist < 9 && item.mesh.creatureHandle && worldClock > item.nextRoar && item.mesh.parent.visible) {
          Creatures.play(item.mesh, Math.random() < 0.6 ? "attack" : "happy");
          item.nextRoar = worldClock + 5 + Math.random() * 4;
        }
      }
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
  if (petGroup && petGroup.creatureHandle) Creatures.setMoving(petGroup, speedRatio);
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
  const inZone = currentZone && currentZone.pool && themeName !== "meadow";
  const pool = inZone ? currentZone.pool : (GAME_DATA.themes[themeName] || GAME_DATA.themes.fablewood).wildPool;
  if (!levelRange && inZone) levelRange = currentZone.levels;
  for (let i = 0; i < count; i++) {
    let template = { ...pool[Math.floor(Math.random() * pool.length)], originTheme: themeName };
    // Phase 9: species missing from your Creature Journal turn up a bit more often.
    if (inZone && window.Journey) template = Journey.biasTemplate(pool, template);
    // Crossover Rift: some creatures wander in from the other kid Path's matching zone.
    if (inZone && appState.crossoverActive && Math.random() < 0.3 && window.Zones) {
      const other = themeName === "fablewood" ? "starlight" : (themeName === "starlight" ? "fablewood" : null);
      const twin = other && Zones.forPath(other).find(z => z.tier === currentZone.tier);
      if (twin) template = { ...twin.pool[Math.floor(Math.random() * twin.pool.length)], originTheme: other };
    }
    spawnWildCreature(template, cx, cz, radius, levelRange);
  }
}

function spawnWildCreature(template, cx, cz, radius, levelRange) {
  const mesh = createCreatureMesh(template);
  const limbs = mesh.userData.fallbackLimbs;
  // higher-tier zones have chunkier creatures, so danger reads at a glance
  mesh.scale.multiplyScalar(0.9 + 0.08 * Math.max(0, ((currentZone && currentZone.tier) || 1) - 1));
  // Phase 6: Elite wilds — only out in the wild zones (never hubs or the tutorial).
  const B = window.Balance;
  const elite = Boolean(B && levelRange && currentZone && !currentZone.hub && !currentZone.tutorial &&
    (currentZone.tier || 1) >= 2 && Math.random() < B.ELITE.chance);
  if (elite) decorateEliteMesh(mesh);
  const a = Math.random() * Math.PI * 2, r = Math.random() * radius;
  mesh.position.set(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
  propsGroup.add(mesh);
  const endless = Boolean(currentZone && currentZone.endless);
  const creature = {
    mesh, limbs, template, home: { x: cx, z: cz }, radius, levelRange, elite, endless,
    target: null, waitUntil: Date.now() + Math.random() * 3000, alive: true, phase: Math.random() * 10
  };
  mesh.userData = { type: "wild", creature, label: `${elite ? "⭐ Elite " : ""}${template.species}` };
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
    const model = Boolean(m.creatureHandle);
    if (model) Creatures.setMoving(m, moving ? 0.8 : 0);
    m.position.y = heightAt(m.position.x, m.position.z) + (!model && moving ? Math.abs(Math.sin(worldClock * 8 + c.phase)) * 0.06 : 0);
    if (c.limbs) {
      const stride = moving ? Math.sin(worldClock * 8 + c.phase) * 0.5 : 0;
      c.limbs.fl.rotation.x = stride; c.limbs.br.rotation.x = stride;
      c.limbs.fr.rotation.x = -stride; c.limbs.bl.rotation.x = -stride;
    }
  });
}

// Phase 14: move a Guardian's crown from "over the middle of the model" onto its
// head (a T-rex or whale is long, so the old spot floated in mid-air). The crown is
// parented to the Head bone so it nods along with the animation.
function seatCrownOnHead(mesh, crown) {
  let top = null;
  try { top = window.Creatures && Creatures.headTop ? Creatures.headTop(mesh) : null; } catch (e) { console.warn("Pathbound: crown seat", e); }
  if (!top) return;
  mesh.updateWorldMatrix(true, true);
  const wq = new THREE.Quaternion(), ws = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3();
  crown.parent.getWorldQuaternion(wq); crown.parent.getWorldScale(ws);
  top.bone.getWorldQuaternion(bq); top.bone.getWorldScale(bs);
  const oldParent = crown.parent;
  const want = top.point.clone(); want.y -= 0.03 * ws.y; // tuck the band a touch into the head
  top.bone.add(crown);
  crown.position.copy(top.bone.worldToLocal(want.clone()));
  crown.quaternion.copy(bq.clone().invert().multiply(wq));
  crown.scale.set(ws.x / bs.x, ws.y / bs.y, ws.z / bs.z);
  crown.updateWorldMatrix(true, false);
  const got = crown.getWorldPosition(new THREE.Vector3());
  if (got.distanceTo(want) > 0.25 || !isFinite(got.x)) {
    // odd skeleton: just put it on the head spot without following the bone
    oldParent.add(crown);
    crown.quaternion.identity(); crown.scale.set(1, 1, 1);
    crown.position.copy(oldParent.worldToLocal(want.clone()));
  }
}

// Elite look: bigger, a gold ground ring and a ⭐ tag.
function decorateEliteMesh(mesh) {
  mesh.scale.multiplyScalar(1.3);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 28),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
  ring.userData.eliteRing = true;
  mesh.add(ring);
  const tag = createSignBoardSprite("⭐ Elite", "#422006", "#facc15", "#fef08a");
  tag.position.set(0, 1.55, 0); tag.scale.set(1.15, 0.33, 1);
  mesh.add(tag);
  // Phase 14: sit the tag just over the real model (tall ones used to swallow it).
  const h = mesh.creatureHandle;
  const fit = () => { tag.position.y = Math.max(0.9, Creatures.topY(mesh) + 0.35); };
  if (h && h.ready) fit();
  else if (h) { const prev = h.onReady; h.onReady = hh => { if (prev) prev(hh); fit(); }; }
}

// Phase 6: the wild's level is fixed per pet — zone-bounded (pet level ±1, clamped
// to the zone range). Rolled once and re-rolled only if you switch pets, so the
// prompt, the label and the battle all agree.
function wildLevelFor(creature) {
  const pet = getActivePet();
  const petLevel = pet ? pet.level : 1;
  const key = pet ? `${pet.uid}:${petLevel}` : "none";
  if (creature.levelKey === key && creature.level) return creature.level;
  const B = window.Balance;
  let lvl;
  if (creature.elite && B) lvl = B.eliteLevel(creature.levelRange, petLevel, creature.endless);
  else if (B) lvl = B.wildLevel(creature.levelRange, petLevel, creature.endless);
  else if (creature.levelRange) { const [lo, hi] = creature.levelRange; lvl = lo + Math.floor(Math.random() * (hi - lo + 1)); }
  else lvl = Math.max(1, petLevel + Math.floor(Math.random() * 3) - 1);
  creature.level = lvl;
  creature.levelKey = key;
  return lvl;
}

function guardianLevelFor(zone) {
  const g = zone.guardian, pet = getActivePet(), char = getActiveChar();
  const beaten = Boolean(char && window.Zones && Zones.guardianBeaten(char, zone.id));
  return window.Balance ? Balance.guardianLevel(g, beaten, pet ? pet.level : 1) : g.level;
}

function conLabel(level, kind) {
  const pet = getActivePet();
  if (!window.Balance || !pet) return "";
  const c = Balance.con(level, pet.level, kind);
  return ` • ${c.icon} ${c.label}`;
}

let activeWildCreature = null;
let activeGuardianZone = null;

function zoneLabelForBattle() {
  if (currentZone && !currentZone.tutorial && currentZone.name) return currentZone.name;
  const zone = GAME_DATA.themes[(getActiveChar() || {}).theme] || {};
  return zone.name ? zone.name.split(" (")[0] : "the Wilds";
}

function openChestObject(obj) {
  const d = obj.userData;
  if (!d.ready || (playerHero && playerHero.busy)) return;
  const acc = getActiveAccount(), char = getActiveChar();
  if (!acc || !char) return;
  facePlayerToward(obj.position);
  actionLockUntil = Date.now() + 1000;
  moveSpeedCurrent = 0;
  if (playerHero) playerHero.play("pickup");
  d.ready = false;
  setTimeout(() => {
    setChestOpenVisual(obj, true);
    Zones.openChest(acc, char, d.zone, d.chest);
    const m = zoneMarkers.find(mk => mk.chestId === d.chest.id);
    if (m) { m.dim = true; m.found = true; }
    if (getActivePet()) window.grantActivePetXp(15 * (d.zone.tier || 1), "Treasure");
  }, 550);
}

window.onWildBattleEnded = function (outcome) {
  battleCooldownUntil = Date.now() + 2500;
  if (window.Tips) Tips.onBattleEnd(outcome, window.lastBattleInfo);
  if (window.Spire && Spire.isPending()) {
    Spire.onBattleEnded(outcome);
    refreshSpireGateState();
    if (playerHero && outcome !== "fled") playerHero.play(outcome === "lost" ? "hit" : "cheer");
    return;
  }
  const c = activeWildCreature;
  activeWildCreature = null;
  const guardianZone = activeGuardianZone;
  activeGuardianZone = null;
  if (guardianZone && outcome === "won") {
    const acc = getActiveAccount(), char = getActiveChar();
    if (acc && char) Zones.onGuardianDefeated(acc, char, guardianZone);
    refreshGuardianState();
    refreshPortalStates();
    refreshSpireGateState();
  }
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
      c.level = 0; c.levelKey = null;
      c.mesh.visible = true;
      interactiveObjects.push(c.mesh);
    }, 25000);
  }
  if (playerHero && outcome !== "fled") playerHero.play(outcome === "lost" ? "hit" : "cheer");
  if (window.Onboarding) Onboarding.onBattle(outcome);
  // Phase 9: Journey steps, Bounties and the Creature Journal.
  if (window.Journey) Journey.onBattle(outcome, window.lastBattleInfo);
  window.lastBattleInfo = null;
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
        let coins = 20 * (1 + 0.5 * Math.max(0, ((currentZone && currentZone.tier) || 1) - 1));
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
    if (window.Journey) Journey.event("gather", { zoneId: currentZone ? currentZone.id : null });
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
    const range = data.type === "npc" ? 2.8 : data.type === "wild" ? 2.4 : data.type === "portal" ? 3.2 : data.type === "guardian" ? 4.2 : data.type === "spire" ? 3.6 : (data.type === "camp" || data.type === "shrine") ? 3.4 : data.type === "lostitem" ? 2.4 : 2.6;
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
      else {
        const lvl = wildLevelFor(data.creature);
        prompt = `${key} Battle ${data.creature.elite ? "" : "wild "}${data.label} (Lvl ${lvl}${conLabel(lvl, data.creature.elite ? "elite" : "wild")})`;
        // Phase 9: species missing from the Creature Journal.
        if (window.Journey && !Journey.isCaught(getActiveAccount(), data.creature.template.species)) prompt += " • ✨ New";
      }
    } else if (data.type === "portal") {
      const t = Zones.ZONES[data.to];
      prompt = data.locked ? `🔒 ${t.name} — ${data.lockReason}` : `${key} Travel to ${t.icon} ${t.name} (${Zones.rangeText(t)})`;
    } else if (data.type === "waystone") {
      prompt = `${key} Waystone — open World Map`;
    } else if (data.type === "spire") {
      const acc = getActiveAccount(), char = getActiveChar();
      if (!window.Spire || !Spire.unlocked(acc, char, data.zone)) prompt = `🔒 Mythic Spire — defeat ${data.zone.guardian.species} to open it`;
      else {
        const k = Spire.keysLeft(char);
        prompt = `${key} Mythic Spire — Floor ${Spire.nextFloor(char)} • 🗝️ ${k} key${k === 1 ? "" : "s"}`;
      }
    } else if (data.type === "chest") {
      prompt = data.ready ? `${key} Open ${data.label}` : `${data.label} (opened — refills tomorrow)`;
    } else if (data.type === "bounty" && window.Journey) {
      prompt = Journey.boardPrompt();
    } else if (data.type === "npc" && data.id === "guide" && window.Journey) {
      prompt = Journey.npcPrompt(data);
    } else if (data.type === "npc" && data.role && window.SideQuests) {
      prompt = SideQuests.prompt(data);
    } else if (data.type === "lostitem") {
      prompt = `${key} Pick up the ${data.icon} ${data.label}`;
    } else if (data.type === "guardian") {
      const g = data.zone.guardian;
      const pet = getActivePet();
      if (!pet) prompt = "You need a pet to battle!";
      else if (now < battleCooldownUntil) prompt = `${g.species} (catching your breath...)`;
      else {
        const lvl = guardianLevelFor(data.zone);
        prompt = `${key} Challenge Guardian ${g.species} (Lvl ${lvl}${conLabel(lvl, "boss")})${lvl > g.level ? " • grows with your pet" : ""}`;
      }
    } else if ((data.type === "camp" || data.type === "shrine") && window.Explore) {
      prompt = Explore.promptFor(data);
    } else if (window.Onboarding) prompt = Onboarding.promptFor(best) || "";
    else prompt = `${key} ${data.label || "Interact"}`;
  }
  updateWorldPrompt(prompt);
  if (interactBtn) interactBtn.classList.toggle("hidden", !best);

  if (pressed && best) {
    keysPressed["f"] = false; keysPressed["e"] = false;
    window.triggeredInteract = false;
    const data = best.userData;
    // Phase 13: hop off the mount for anything hands-on (travel, maps and camps keep you riding).
    if (window.Travel && Travel.isRiding() && !["portal", "waystone", "camp", "shrine", "bounty"].includes(data.type)) Travel.dismount();
    if (data.type === "resource") gatherResourceNode(best);
    else if (data.type === "wild") {
      if (getActivePet() && now >= battleCooldownUntil && typeof window.startWildBattle === "function") {
        clearMovementInputs();
        activeWildCreature = data.creature;
        facePlayerToward(best.position);
        window.startWildBattle(zoneLabelForBattle(), data.creature.template, wildLevelFor(data.creature), { elite: data.creature.elite });
      }
    } else if (data.type === "portal") {
      if (!data.locked) { clearMovementInputs(); Zones.travel(data.to, { viaPortal: true }); }
      else showPathboundToast(`🔒 ${Zones.ZONES[data.to].name}`, data.lockReason, "#f87171");
    } else if (data.type === "waystone") {
      clearMovementInputs();
      const acc = getActiveAccount(), char = getActiveChar();
      if (acc && char && currentZone && !currentZone.tutorial) Zones.discover(acc, char, currentZone.id);
      document.getElementById("modal-map").classList.remove("hidden");
      if (window.onModalOpened) window.onModalOpened("modal-map");
    } else if (data.type === "chest") {
      openChestObject(best);
    } else if (data.type === "bounty" && window.Journey) {
      clearMovementInputs();
      Journey.open("bounties");
    } else if (data.type === "npc" && data.id === "guide" && window.Journey) {
      clearMovementInputs();
      facePlayerToward(best.position);
      Journey.talk();
    } else if (data.type === "npc" && data.role && window.SideQuests) {
      clearMovementInputs();
      facePlayerToward(best.position);
      SideQuests.talk(data.role);
    } else if (data.type === "lostitem" && window.SideQuests) {
      clearMovementInputs();
      SideQuests.pickUp(data);
    } else if (data.type === "spire") {
      clearMovementInputs();
      if (window.Spire) {
        const acc = getActiveAccount(), char = getActiveChar();
        if (Spire.unlocked(acc, char, data.zone)) { facePlayerToward(best.position); Spire.open(); }
        else showPathboundToast("🔒 Spire Gate sealed", `Defeat 👑 ${data.zone.guardian.species} to open the Mythic Spire.`, "#f87171");
      }
    } else if (data.type === "guardian") {
      if (getActivePet() && now >= battleCooldownUntil && typeof window.startWildBattle === "function") {
        clearMovementInputs();
        activeWildCreature = null;
        activeGuardianZone = data.zone.id;
        facePlayerToward(best.position);
        const g = data.zone.guardian;
        const lvl = guardianLevelFor(data.zone);
        const rematch = Boolean(Zones.guardianBeaten(getActiveChar(), data.zone.id));
        window.startWildBattle(`👑 ${data.zone.name} Guardian`, { species: g.species, role: g.role, art: g.art, originTheme: data.zone.path }, lvl, { boss: true, zoneId: data.zone.id, rematch, baseLevel: g.level });
      }
    } else if ((data.type === "camp" || data.type === "shrine") && window.Explore) {
      clearMovementInputs();
      Explore.interact(data);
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

// Phase 9: wooden Bounty Board with pinned notes (opens Journal → Bounties).
function createBountyBoard(x, z, faceYaw = 0) {
  const group = new THREE.Group();
  const wood = stdMat(0x7c4a24, { roughness: 0.95 });
  [-0.85, 0.85].forEach(px => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), wood);
    post.position.set(px, 1.1, 0); post.castShadow = true; group.add(post);
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 0.1), stdMat(0xa0703c, { roughness: 0.9 }));
  board.position.set(0, 1.45, 0.02); board.castShadow = true; group.add(board);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.1, 0.5), stdMat(0x5b3417, { roughness: 0.95 }));
  roof.position.set(0, 2.2, 0.06); roof.rotation.x = -0.18; group.add(roof);
  [[-0.55, 1.6, 0xfef3c7, 0.08], [0.05, 1.55, 0xfde68a, -0.1], [0.58, 1.62, 0xe0f2fe, 0.12], [-0.3, 1.2, 0xfce7f3, -0.05], [0.4, 1.18, 0xfef9c3, 0.06]].forEach(([nx, ny, hex, rot]) => {
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.34), new THREE.MeshStandardMaterial({ color: hex, roughness: 1, side: THREE.DoubleSide }));
    note.position.set(nx, ny, 0.08); note.rotation.z = rot; group.add(note);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), stdMat(0xef4444));
    pin.position.set(nx, ny + 0.13, 0.1); group.add(pin);
  });
  const tag = createSignBoardSprite("BOUNTY BOARD", "#422006", "#facc15", "#fde047");
  if (tag) { tag.position.set(0, 2.75, 0); tag.scale.multiplyScalar(0.7); group.add(tag); }
  group.position.set(x, 0, z);
  group.rotation.y = faceYaw;
  group.userData = { type: "bounty", label: "Bounty Board" };
  propsGroup.add(group);
  interactiveObjects.push(group);
  addCollider(x, z, 1.0);
  return group;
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

  createNpc(0, -5, { look: "Mage", headgear: true, cape: true, gear: "staff", tint: "#a3a3a3" }, "Elder Wren", "elder", 0);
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

function updateMinimap() {
  if (!window.Zones || !playerMesh || !currentZone || document.body.classList.contains("no-hud")) return;
  const markers = zoneMarkers.filter(m => !m.hidden || m.found ||
    Math.hypot(m.x - playerMesh.position.x, m.z - playerMesh.position.z) < 12);
  interactiveObjects.forEach(o => {
    const d = o.userData || {};
    if (d.type === "resource") markers.push({ kind: "node", x: o.position.x, z: o.position.z, orb: d.kind === "orb", ready: !(d.nextAvailableAt && Date.now() < d.nextAvailableAt) });
    else if (d.type === "nest") markers.push({ kind: "poi", x: o.position.x, z: o.position.z, icon: "🥚" });
    else if (d.type === "pathstone") markers.push({ kind: "poi", x: o.position.x, z: o.position.z, icon: "🔮" });
    else if (d.type === "npc" && d.role && window.SideQuests) {
      const mi = SideQuests.minimapIcon(d);
      if (mi) markers.push({ kind: "poi", x: o.position.x, z: o.position.z, icon: mi.icon, pin: mi.pin });
    }
    else if (d.type === "npc") markers.push({ kind: "poi", x: o.position.x, z: o.position.z, icon: d.id === "guide" && window.Journey && !((Journey.current(getActiveAccount(), getActiveChar()) || {}).kind === "talk") ? "🧭" : "❗" });
    else if (d.type === "bounty") markers.push({ kind: "poi", x: o.position.x, z: o.position.z, icon: "📋" });
  });
  wildCreatures.forEach(c => { if (c.alive) markers.push({ kind: "wild", x: c.mesh.position.x, z: c.mesh.position.z }); });
  if (window.Explore) markers.push(...Explore.minimapMarkers(playerMesh.position.x, playerMesh.position.z));
  if (window.SideQuests) markers.push(...SideQuests.minimapMarkers());
  Zones.drawMinimap({ zone: currentZone, x: playerMesh.position.x, z: playerMesh.position.z, yaw: playerYaw, markers });
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, gameClock.getDelta());
  updatePlayer(dt);
  if (playerHero) playerHero.update(dt);
  npcHeroes.forEach(h => h.update(dt));
  if (window.SideQuests) SideQuests.tick(dt);
  if (window.Creatures) Creatures.update(dt);
  // While the battle window is up the world sits behind it, so draw it less often
  // (easier on tablets running two 3D views).
  const battleUp = window.BattleStage && BattleStage.isOpen();
  if (renderer && scene && camera && (!battleUp || (++worldFrame % 4 === 0))) renderer.render(scene, camera);
  if (window.Gfx) Gfx.frame(battleUp || document.hidden || document.body.classList.contains("no-hud"));
}
let worldFrame = 0;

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
