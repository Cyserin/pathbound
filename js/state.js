// Pathbound — State, Save Layer, Accounts & Profile Login
//
// ALL reading/writing of save data goes through PathboundSave. Right now it uses
// this browser's localStorage. When the game is ready for the kids' own devices,
// only PathboundSave changes (to a cloud backend) so progress follows them
// between laptop and tablet. Nothing else in the game touches storage directly.

const STORAGE_KEY = "pathbound_realm_v1";
const GM_DEVICE_KEY = "pathbound_gm_device";
const SAVE_VERSION = 2;

const PathboundSave = {
  backend: "local",
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.warn("Pathbound: could not read save, starting fresh.", err);
      return null;
    }
  },
  save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("Pathbound: could not write save.", err);
    }
  }
};

// ---------- HIDDEN GM DEVICE ----------
// Visit index.html?gm once on Dad's computer; that browser remembers it and shows
// the GM profile. Kids' devices never see it. index.html?nogm turns it back off.
(function () {
  const params = new URLSearchParams(window.location.search);
  try {
    if (params.has("gm")) localStorage.setItem(GM_DEVICE_KEY, "1");
    if (params.has("nogm")) localStorage.removeItem(GM_DEVICE_KEY);
  } catch (_) { /* storage blocked — no GM */ }
})();

function isGMDevice() {
  try { return localStorage.getItem(GM_DEVICE_KEY) === "1"; } catch (_) { return false; }
}

// ---------- FACTORIES (the one place each object shape is defined) ----------
function makeUid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

function petStatsForLevel(role, level) {
  const base = GAME_DATA.roleStats[role] || GAME_DATA.roleStats.Melee;
  return {
    maxHp: base.hp + (level - 1) * 12,
    atk: base.atk + (level - 1) * 3
  };
}

function createPet(template, ownerId, level = 1) {
  const role = GAME_DATA.roleStats[template.role] ? template.role : "Melee";
  const stats = petStatsForLevel(role, level);
  return {
    uid: makeUid(`${ownerId}_pet`),
    name: template.name || template.species,
    species: template.species || template.name,
    role,
    art: template.art || "🐾",
    originTheme: template.originTheme || "fablewood",
    level,
    xp: 0,
    talentPoints: level,
    talents: {},
    freeResets: 1,
    resetCost: 100,
    bond: 20,
    stars: 1,
    rankTitle: "Hatchling",
    maxHp: stats.maxHp,
    atk: stats.atk
  };
}

function createCharacter(slotIndex, name, theme, charClass, activePetUid) {
  return {
    slotId: slotIndex + 1,
    name,
    theme,
    charClass,
    level: 1,
    xp: 0,
    talentPoints: 1,
    talents: {},
    freeResets: 1,
    resetCost: 100,
    activePetUid,
    equippedSets: {},
    peltStyle: "wolf"
  };
}

function createAccount(id, displayName, theme, charClass, isGM = false) {
  const starter = GAME_DATA.themes[theme].starterPets[0];
  const pet = createPet({ ...starter, originTheme: theme }, id);
  return {
    id,
    displayName,
    isGM,
    coins: isGM ? 5000 : 150,
    allowanceUsd: 0,
    bonusAllowanceUsd: 0,
    lootBoostUntil: 0,
    unlockedSlots: isGM ? 3 : 1,
    activeSlotIndex: 0,
    pets: [pet],
    characters: [createCharacter(0, displayName, theme, charClass, pet.uid)]
  };
}

// Fills in any missing fields so older saves (and Gemini-era saves) keep working.
const ACCOUNT_DEFAULTS = () => ({
  coins: 0,
  allowanceUsd: 0,
  bonusAllowanceUsd: 0,
  lootBoostUntil: 0,
  unlockedSlots: 1,
  activeSlotIndex: 0,
  captureOrbs: 3,
  petTreats: 2,
  starShards: 0,
  choreStreak: 0,
  lastChoreDay: null,
  totalChoresDone: 0,
  dryLootStreak: 0,
  lootLog: [],
  seenCreatures: [],
  customQuests: [],
  dailyChoreDate: null,
  completedTodayChoreIds: [],
  approvedHistory: [],
  payouts: [],
  notifications: []
});

function normalizePet(pet, ownerId) {
  if (!pet.uid) pet.uid = makeUid(`${ownerId}_pet`);
  if (!GAME_DATA.roleStats[pet.role]) pet.role = "Melee";
  pet.name = pet.name || pet.species || "Companion";
  pet.species = pet.species || pet.name;
  pet.level = Math.max(1, Number(pet.level) || 1);
  pet.xp = Number(pet.xp) || 0;
  if (typeof pet.talentPoints !== "number") pet.talentPoints = pet.level;
  if (!pet.talents || typeof pet.talents !== "object") pet.talents = {};
  if (typeof pet.freeResets !== "number") pet.freeResets = 1;
  if (typeof pet.resetCost !== "number") pet.resetCost = 100;
  if (typeof pet.bond !== "number") pet.bond = 20;
  if (typeof pet.stars !== "number") pet.stars = 1;
  if (!pet.rankTitle) pet.rankTitle = "Hatchling";
  if (typeof pet.maxHp !== "number" || typeof pet.atk !== "number") {
    Object.assign(pet, petStatsForLevel(pet.role, pet.level));
  }
  delete pet.hp; delete pet.bonusHp; delete pet.bonusAtk;
  return pet;
}

function normalizeState(state) {
  state.saveVersion = SAVE_VERSION;
  if (!Array.isArray(state.chores)) state.chores = GAME_DATA.defaultChores.slice();
  if (!Array.isArray(state.pendingApprovals)) state.pendingApprovals = [];
  if (!Array.isArray(state.devChat)) state.devChat = [];
  if (typeof state.crossoverActive !== "boolean") state.crossoverActive = false;
  delete state.activeAccountId;

  Object.values(state.accounts || {}).forEach(acc => {
    const defaults = ACCOUNT_DEFAULTS();
    Object.keys(defaults).forEach(k => {
      if (acc[k] === undefined || acc[k] === null && defaults[k] !== null) acc[k] = defaults[k];
      if (Array.isArray(defaults[k]) && !Array.isArray(acc[k])) acc[k] = defaults[k];
    });
    if (!Array.isArray(acc.pets) || !acc.pets.length) {
      const theme = (acc.characters && acc.characters[0] && acc.characters[0].theme) || "fablewood";
      acc.pets = [createPet({ ...GAME_DATA.themes[theme].starterPets[0], originTheme: theme }, acc.id)];
    }
    acc.pets.forEach(p => normalizePet(p, acc.id));
    (acc.characters || []).forEach(c => {
      if (!c) return;
      c.level = Math.max(1, Number(c.level) || 1);
      c.xp = Number(c.xp) || 0;
      if (!c.talents) c.talents = {};
      if (!c.equippedSets) c.equippedSets = {};
      if (!acc.pets.some(p => p.uid === c.activePetUid)) c.activePetUid = acc.pets[0].uid;
    });
    if (!acc.characters[acc.activeSlotIndex]) acc.activeSlotIndex = 0;
  });
  return state;
}

function createFreshState() {
  return {
    saveVersion: SAVE_VERSION,
    crossoverActive: false,
    chores: GAME_DATA.defaultChores.slice(),
    pendingApprovals: [],
    devChat: [
      { sender: "Dad (GM)", isGM: true, text: "Welcome to Pathbound! Explore anytime — chores give bonus loot & allowance!" }
    ],
    accounts: {
      daughter: createAccount("daughter", "Daughter", "fablewood", "Beastmaster"),
      son: createAccount("son", "Son", "starlight", "Tinkerer"),
      parent: createAccount("parent", "Dad (GM)", "citadel", "Beastmaster", true)
    }
  };
}

let appState = normalizeState(PathboundSave.load() || createFreshState());
let currentUserId = null;

function saveState() {
  PathboundSave.save(appState);
  if (currentUserId) renderHUD();
}

function getActiveAccount() {
  return currentUserId ? appState.accounts[currentUserId] : null;
}

function getActiveChar() {
  const acc = getActiveAccount();
  return acc ? acc.characters[acc.activeSlotIndex] : null;
}

function getActivePet() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  if (!acc || !char) return null;
  return acc.pets.find(p => p.uid === char.activePetUid) || acc.pets[0];
}

function getAccountActivePet(acc) {
  const char = acc.characters[acc.activeSlotIndex];
  return acc.pets.find(p => p.uid === char.activePetUid) || acc.pets[0];
}

function escapeHtml(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ---------- PROFILE LOGIN ----------
function renderProfileScreen() {
  const gmCard = document.querySelector('.profile-card[data-profile="parent"]');
  if (gmCard) gmCard.classList.toggle("hidden", !isGMDevice());
}

document.querySelectorAll(".profile-card").forEach(btn => {
  btn.addEventListener("click", () => {
    const profile = btn.dataset.profile;
    if (profile === "parent" && !isGMDevice()) return;
    loginAs(profile);
  });
});

function loginAs(userId) {
  currentUserId = userId;
  const acc = getActiveAccount();
  document.getElementById("profile-screen").classList.add("hidden");
  document.getElementById("btn-gm-panel").classList.toggle("hidden", !acc.isGM);
  renderHUD();
  renderChat();
  if (typeof buildThemeWorld === "function") buildThemeWorld();
  if (typeof window.refreshPathboundLoops === "function") window.refreshPathboundLoops();
  if (typeof window.showPendingNotifications === "function") window.showPendingNotifications(acc);
}

document.getElementById("btn-switch-profile").addEventListener("click", () => {
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
  renderProfileScreen();
  document.getElementById("profile-screen").classList.remove("hidden");
});

renderProfileScreen();

// ---------- HUD ----------
function renderHUD() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  if (!acc || !char) return;

  document.body.className = `theme-${char.theme}`;
  document.getElementById("hud-char-name").textContent = char.name;
  document.getElementById("hud-char-meta").textContent =
    `Lvl ${char.level} • ${char.charClass} • ${GAME_DATA.themes[char.theme].name.split(" ")[0]}`;
  document.getElementById("hud-coins").textContent = acc.coins;
  const totalUsd = (acc.allowanceUsd || 0) + (acc.bonusAllowanceUsd || 0);
  document.getElementById("hud-allowance").textContent = totalUsd.toFixed(2);
  document.getElementById("hud-allowance-box").title =
    `Monthly $${acc.allowanceUsd.toFixed(2)} + Bonus $${acc.bonusAllowanceUsd.toFixed(2)}`;
  document.getElementById("hud-allowance-box").classList.toggle("hidden", acc.isGM);

  const boostActive = Date.now() < acc.lootBoostUntil;
  document.getElementById("hud-boost-badge").classList.toggle("hidden", !boostActive);
}

// ---------- REALM CHAT ----------
function renderChat() {
  const log = document.getElementById("dev-chat-messages");
  log.innerHTML = appState.devChat.map(m =>
    `<div class="${m.isGM ? "msg-gm" : ""}"><strong>${escapeHtml(m.sender)}:</strong> ${escapeHtml(m.text)}</div>`
  ).join("");
  log.scrollTop = log.scrollHeight;
}

window.pushRealmChat = function (sender, text, isGM = false) {
  appState.devChat.push({ sender, isGM, text });
  if (appState.devChat.length > 80) appState.devChat.splice(0, appState.devChat.length - 80);
  PathboundSave.save(appState);
  renderChat();
};

document.getElementById("dev-chat-form").addEventListener("submit", e => {
  e.preventDefault();
  const input = document.getElementById("chat-input-text");
  const text = input.value.trim();
  if (!text || !currentUserId) return;
  const acc = getActiveAccount();
  input.value = "";
  window.pushRealmChat(acc.isGM ? "Dad (DEV)" : getActiveChar().name, text, acc.isGM);
});

// ---------- MODAL HELPERS ----------
document.querySelectorAll(".nav-btn[data-modal]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.getElementById(btn.dataset.modal).classList.remove("hidden");
    if (window.onModalOpened) window.onModalOpened(btn.dataset.modal);
  });
});

document.querySelectorAll(".close-modal").forEach(btn => {
  btn.addEventListener("click", () => btn.closest(".modal").classList.add("hidden"));
});

// ---------- ROBLOX-STYLE VIRTUAL JOYSTICK ----------
const joyZone = document.getElementById("joystick-zone");
const joyBase = document.getElementById("joystick-base");
const joyStick = document.getElementById("joystick-stick");
window.touchMoveVector = { x: 0, y: 0 };

joyZone.addEventListener("touchstart", e => {
  const t = e.touches[0];
  const rect = joyZone.getBoundingClientRect();
  joyBase.style.left = `${t.clientX - rect.left - 55}px`;
  joyBase.style.top = `${t.clientY - rect.top - 55}px`;
  joyBase.classList.remove("hidden");
}, { passive: true });

joyZone.addEventListener("touchmove", e => {
  const t = e.touches[0];
  const baseRect = joyBase.getBoundingClientRect();
  const centerX = baseRect.left + 55;
  const centerY = baseRect.top + 55;
  const maxDist = 40;
  let dx = t.clientX - centerX;
  let dy = t.clientY - centerY;
  const dist = Math.hypot(dx, dy);
  if (dist > maxDist) {
    dx = (dx / dist) * maxDist;
    dy = (dy / dist) * maxDist;
  }
  joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
  window.touchMoveVector = { x: dx / maxDist, y: dy / maxDist };
}, { passive: true });

joyZone.addEventListener("touchend", () => {
  joyBase.classList.add("hidden");
  joyStick.style.transform = "translate(0px, 0px)";
  window.touchMoveVector = { x: 0, y: 0 };
});
