// Pathbound — Realm storage, cloud sync, accounts & profile login
//
// Storage layout (same in the cloud and in local-only mode):
//   accounts/<id>        each player's save. ONLY that player's device writes it.
//   pending/<reqId>      chores/quests waiting for Dad's approval
//   inbox/<id>/<evId>    things that happen TO a player (approvals, gifts, quests, payouts).
//                        The player's own device applies them, so two devices never
//                        overwrite each other's progress.
//   chat/<msgId>         realm chat
//   meta                 chore list + world toggles (Dad writes)

const CFG = window.PATHBOUND_CONFIG || {};
const SAVE_VERSION = 3;
const LOCAL_KEY = "pathbound_realm_v3";
const GM_DEVICE_KEY = "pathbound_gm_device";
const LAST_PROFILE_KEY = "pathbound_last_profile";
const DEVICE_ID = (() => {
  try {
    let id = localStorage.getItem("pathbound_device_id");
    if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem("pathbound_device_id", id); }
    return id;
  } catch (_) { return "nodevice"; }
})();

// ---------- BACKENDS ----------
const LocalBackend = {
  name: "local",
  _read() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch (_) { return {}; } },
  _write(tree) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(tree)); } catch (e) { console.warn(e); } },
  _walk(tree, path, create) {
    const parts = path.split("/").filter(Boolean);
    let node = tree;
    for (let i = 0; i < parts.length - 1; i++) {
      if (node[parts[i]] == null) { if (!create) return [null, null]; node[parts[i]] = {}; }
      node = node[parts[i]];
    }
    return [node, parts[parts.length - 1]];
  },
  async get(path) {
    if (!path) return this._read();
    const [node, key] = this._walk(this._read(), path, false);
    return node ? (node[key] ?? null) : null;
  },
  async set(path, value) {
    const tree = this._read();
    const [node, key] = this._walk(tree, path, true);
    if (value === null) delete node[key]; else node[key] = JSON.parse(JSON.stringify(value));
    this._write(tree);
  },
  async remove(path) { return this.set(path, null); }
};

const FirebaseBackend = {
  name: "cloud",
  base() { return `${CFG.firebaseUrl.replace(/\/$/, "")}/realms/${CFG.realmKey}`; },
  async get(path) {
    const res = await fetch(`${this.base()}/${path || ""}.json`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Cloud read failed (${res.status})`);
    return res.json();
  },
  async set(path, value) {
    const res = await fetch(`${this.base()}/${path}.json`, { method: "PUT", body: JSON.stringify(value) });
    if (!res.ok) throw new Error(`Cloud write failed (${res.status})`);
  },
  async remove(path) {
    const res = await fetch(`${this.base()}/${path}.json`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Cloud delete failed (${res.status})`);
  }
};

const Realm = {
  backend: CFG.firebaseUrl ? FirebaseBackend : LocalBackend,
  online: true,
  _saveTimer: null,
  _pollTimer: null,
  _lastChatKey: "",

  isCloud() { return this.backend === FirebaseBackend; },

  async safe(fn, fallback = null) {
    try {
      const out = await fn();
      if (!this.online) { this.online = true; renderSyncBadge(); }
      return out;
    } catch (err) {
      console.warn("Pathbound sync:", err);
      if (this.online) { this.online = false; renderSyncBadge(); }
      return fallback;
    }
  },

  // Save the logged-in player's account (debounced).
  saveMyAccount(immediate = false) {
    const acc = getActiveAccount();
    if (!acc) return;
    clearTimeout(this._saveTimer);
    const write = () => {
      acc.updatedAt = Date.now();
      acc.updatedBy = DEVICE_ID;
      this.safe(() => this.backend.set(`accounts/${acc.id}`, acc));
    };
    if (immediate) write(); else this._saveTimer = setTimeout(write, 700);
  },

  addPending(req) {
    recentlySent.set(req.id, req);
    return this.safe(() => this.backend.set(`pending/${req.id}`, req));
  },
  removePending(id) {
    recentlySent.delete(id);
    recentlyRemoved.set(id, Date.now());
    return this.safe(() => this.backend.remove(`pending/${id}`));
  },
  sendEvent(accountId, ev) {
    const id = makeUid("ev");
    return this.safe(() => this.backend.set(`inbox/${accountId}/${id}`, { ...ev, id, ts: Date.now() }));
  },
  pushChat(msg) {
    const id = `${Date.now().toString(36)}_${Math.floor(Math.random() * 1e5).toString(36)}`;
    return this.safe(() => this.backend.set(`chat/${id}`, { ...msg, ts: Date.now() }));
  },
  saveMeta() { return this.safe(() => this.backend.set("meta", appState.meta)); },

  async loadAll() {
    // Phase 12: read only what the game needs (not logins/ or other players' inboxes).
    const parts = ["accounts", "meta", "pending", "chat"];
    const got = await this.safe(() => Promise.all(parts.map(p => this.backend.get(p))), null) || [];
    const tree = {};
    parts.forEach((p, i) => { if (got[i] != null) tree[p] = got[i]; });
    appState.accounts = tree.accounts || {};
    appState.meta = tree.meta || { chores: GAME_DATA.defaultChores.slice(), crossoverActive: false };
    if (!Array.isArray(appState.meta.chores)) appState.meta.chores = GAME_DATA.defaultChores.slice();
    applyPendingMap(tree.pending);
    applyChatMap(tree.chat);
    Object.values(appState.accounts).forEach(normalizeAccount);
  },

  async poll() {
    const acc = getActiveAccount();
    const [pending, chat, meta] = await Promise.all([
      this.safe(() => this.backend.get("pending")),
      this.safe(() => this.backend.get("chat")),
      this.safe(() => this.backend.get("meta"))
    ]);
    applyPendingMap(pending);
    if (applyChatMap(chat)) renderChat();
    if (meta && Array.isArray(meta.chores)) appState.meta = meta;

    if (acc) {
      // Another device (e.g. her laptop) saved newer progress → use it.
      const remote = await this.safe(() => this.backend.get(`accounts/${acc.id}`));
      if (remote && remote.id && remote.updatedBy !== DEVICE_ID && (remote.updatedAt || 0) > (acc.updatedAt || 0)) {
        appState.accounts[acc.id] = normalizeAccount(remote);
        if (typeof buildThemeWorld === "function") buildThemeWorld();
        showPathboundToast("☁️ Progress synced", "Loaded your latest progress from another device.", "#38bdf8");
      }
      await this.applyInbox();
      if (acc.isGM) {
        const all = await this.safe(() => this.backend.get("accounts"));
        if (all) Object.entries(all).forEach(([id, a]) => { if (id !== acc.id) appState.accounts[id] = normalizeAccount(a); });
        if (!document.getElementById("modal-gm").classList.contains("hidden")) renderGMPanel();
      }
    }
    renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    if (window.Onboarding) Onboarding.refresh();
  },

  async applyInbox() {
    const acc = getActiveAccount();
    if (!acc) return;
    const box = await this.safe(() => this.backend.get(`inbox/${acc.id}`));
    if (!box) return;
    const events = Object.values(box).sort((a, b) => a.ts - b.ts);
    for (const ev of events) {
      if (acc.appliedEvents.includes(ev.id)) continue;
      applyEvent(acc, ev);
      acc.appliedEvents.push(ev.id);
      if (acc.appliedEvents.length > 200) acc.appliedEvents.splice(0, 100);
    }
    this.saveMyAccount(true);
    for (const ev of events) await this.safe(() => this.backend.remove(`inbox/${acc.id}/${ev.id}`));
  },

  startPolling() {
    clearInterval(this._pollTimer);
    this._pollTimer = setInterval(() => { if (!document.hidden) this.poll(); }, CFG.pollMs || 6000);
  }
};

document.addEventListener("visibilitychange", () => { if (!document.hidden && currentUserId) Realm.poll(); });

// Requests this device sent in the last 30s are kept even if the cloud copy
// hasn't caught up yet, so a chore can't be submitted twice.
const recentlySent = new Map();
const recentlyRemoved = new Map();
function applyPendingMap(map) {
  if (map === undefined) return;
  const now = Date.now();
  recentlyRemoved.forEach((t, id) => { if (now - t > 30000) recentlyRemoved.delete(id); });
  const remote = (map ? Object.values(map) : []).filter(r => !recentlyRemoved.has(r.id));
  recentlySent.forEach((req, id) => {
    if (now - req.ts > 30000) recentlySent.delete(id);
    else if (!remote.some(r => r.id === id)) remote.push(req);
  });
  appState.pendingApprovals = remote.sort((a, b) => (a.ts || 0) - (b.ts || 0));
}

function applyChatMap(map) {
  if (!map) return false;
  const keys = Object.keys(map).sort();
  const lastKey = keys[keys.length - 1] || "";
  if (lastKey === Realm._lastChatKey) return false;
  Realm._lastChatKey = lastKey;
  appState.devChat = keys.slice(-60).map(k => map[k]);
  return true;
}

// ---------- EVENTS (applied on the receiving player's own device) ----------
function applyEvent(acc, ev) {
  switch (ev.type) {
    case "choreApproved": {
      const r = ev.req;
      if (r.isCustomQuest) {
        const q = acc.customQuests.find(item => item.id === r.customQuestId);
        if (q && q.status === "completed") break; // already paid
        if (q) q.status = "completed";
      } else {
        // A daily chore pays at most once per day, even if it was sent twice.
        acc.paidChoreDays = acc.paidChoreDays || [];
        const key = `${r.day || window.getTodayDateKey()}:${r.choreId}`;
        if (acc.paidChoreDays.includes(key)) break;
        acc.paidChoreDays.push(key);
        if (acc.paidChoreDays.length > 120) acc.paidChoreDays.splice(0, 60);
        if (r.day === window.getTodayDateKey() && !acc.completedTodayChoreIds.includes(r.choreId)) {
          acc.completedTodayChoreIds.push(r.choreId);
        }
      }
      Progression.completeChore(acc, {
        title: r.title, usd: Number(r.usd) || 0, coins: Number(r.coins) || 0,
        xp: Number(r.xp) || 0, isBonusQuest: Boolean(r.isCustomQuest)
      });
      break;
    }
    case "questAssigned":
      acc.customQuests.unshift(ev.quest);
      Progression.notify(acc, "🌟 New Bonus Quest!", `${ev.quest.title} (+$${Number(ev.quest.usd).toFixed(2)} Bonus)`, "#38bdf8");
      break;
    case "petGift": {
      const pet = normalizePet({ ...ev.pet, uid: makeUid(`${acc.id}_pet`) }, acc.id);
      acc.pets.push(pet);
      Progression.notify(acc, `🎁 A gift from ${ev.from}!`, `${pet.name} joined your Pet Sanctuary.`, "#f472b6");
      break;
    }
    case "payout": {
      const m = Math.min(acc.allowanceUsd, Number(ev.monthly) || 0);
      const b = Math.min(acc.bonusAllowanceUsd, Number(ev.bonus) || 0);
      acc.allowanceUsd = +(acc.allowanceUsd - m).toFixed(2);
      acc.bonusAllowanceUsd = +(acc.bonusAllowanceUsd - b).toFixed(2);
      acc.payouts.push({ date: new Date().toLocaleDateString(), monthly: m, bonus: b });
      acc.approvedHistory = [];
      Progression.notify(acc, "💵 Allowance paid!", `Dad paid out $${(m + b).toFixed(2)}. New month starts now!`, "#4ade80");
      break;
    }
    case "resetChores":
      acc.completedTodayChoreIds = [];
      break;
    case "clearQuests":
      acc.customQuests = acc.customQuests.filter(q => q.status !== "completed");
      break;
    case "gmGrant":
      acc.coins += Number(ev.coins) || 0;
      if (ev.note) Progression.notify(acc, "🎁 Gift from Dad", ev.note, "#facc15");
      break;
    default:
      console.warn("Unknown event", ev);
  }
}

// ---------- HIDDEN GM DEVICE ----------
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(str)) { h ^= byte; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

(function () {
  const params = new URLSearchParams(window.location.search);
  try {
    if (params.has("gm")) {
      const phrase = params.get("gm") || "";
      if (!CFG.gmKeyHash || fnv1a(phrase) === CFG.gmKeyHash) localStorage.setItem(GM_DEVICE_KEY, "1");
    }
    if (params.has("nogm")) localStorage.removeItem(GM_DEVICE_KEY);
    if (params.has("gm") || params.has("nogm")) history.replaceState(null, "", window.location.pathname);
  } catch (_) { /* storage blocked */ }
})();

function isGMDevice() {
  try { return localStorage.getItem(GM_DEVICE_KEY) === "1"; } catch (_) { return false; }
}

// ---------- FACTORIES ----------
function makeUid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

function petStatsForLevel(role, level) {
  const base = GAME_DATA.roleStats[role] || GAME_DATA.roleStats.Melee;
  return { maxHp: base.hp + (level - 1) * 12, atk: base.atk + (level - 1) * 3 };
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
    originTheme: template.originTheme || "meadow",
    level, xp: 0, talentPoints: level, talents: {}, freeResets: 1, resetCost: 100,
    bond: 20, stars: 1, rankTitle: "Hatchling", attune: 20,
    maxHp: stats.maxHp, atk: stats.atk
  };
}

function defaultAppearance(charClass, body) {
  const look = ((GAME_DATA.characterClasses[charClass] || {}).looks || ["Knight"])[0];
  const app = { look, headgear: true, cape: true, gear: "none", tint: "#ffffff" };
  if (body && GAME_DATA.bodies[body]) {
    app.body = body;
    app.hair = GAME_DATA.bodies[body].defaultHair;
  }
  return app;
}

// Outfits a character may wear: their class outfits + anything bought in the Wardrobe.
function getOwnedLooks(acc, charClass) {
  if (hasGMPowers(acc)) return Object.keys(GAME_DATA.looks);
  const classLooks = (GAME_DATA.characterClasses[charClass] || {}).looks || [];
  return [...new Set([...classLooks, ...((acc && acc.ownedLooks) || [])])];
}

function createCharacter(slotIndex, name, theme, charClass, activePetUid, appearance) {
  return {
    slotId: slotIndex + 1, name, theme, charClass,
    level: 1, xp: 0, talentPoints: 1, talents: {}, freeResets: 1, resetCost: 100,
    activePetUid, equippedSets: {},
    appearance: appearance || defaultAppearance(charClass)
  };
}

// Phase 10: GM powers. Dad's GM profile always has them; the hidden 🧪 Playtest
// profile (GM device only) plays exactly like a kid until Dad flips "GM Powers" on.
function hasGMPowers(acc) {
  return Boolean(acc && (acc.isGM || (acc.isPlaytest && acc.gmPowers)));
}
window.hasGMPowers = hasGMPowers;

// 🧪 Playtest: a kid-style account (creator → tutorial → Path) for Dad, chores skipped.
function createPlaytestAccount() {
  return normalizeAccount({ id: "playtest", displayName: "Playtest", isGM: false, isPlaytest: true, gmPowers: false,
    coins: 100, pets: [], characters: [], onboarding: { stage: "create", step: 0 } });
}

// New kid: no character yet — they make one in the creator.
function createNewPlayerAccount(id, displayName) {
  return normalizeAccount({ id, displayName, isGM: false, coins: 100, pets: [], characters: [], onboarding: { stage: "create", step: 0 } });
}

function createGMAccount() {
  const starter = GAME_DATA.themes.citadel.starterPets[0];
  const pet = createPet({ ...starter, originTheme: "citadel" }, "parent");
  const acc = {
    id: "parent", displayName: "Dad (GM)", isGM: true, coins: 5000, unlockedSlots: 3,
    pets: [pet],
    characters: [createCharacter(0, "Dad", "citadel", "Beastmaster", pet.uid, { look: "Knight", headgear: true, cape: true, gear: "swordShield", tint: "#ffffff" })],
    onboarding: { stage: "done", step: 0 }
  };
  return normalizeAccount(acc);
}

const ACCOUNT_DEFAULTS = () => ({
  coins: 0, allowanceUsd: 0, bonusAllowanceUsd: 0, lootBoostUntil: 0,
  unlockedSlots: 1, activeSlotIndex: 0,
  captureOrbs: 3, petTreats: 2, starShards: 0,
  choreStreak: 0, lastChoreDay: null, totalChoresDone: 0, dryLootStreak: 0,
  lootLog: [], seenCreatures: [], customQuests: [], caughtSpecies: [],
  dailyChoreDate: null, completedTodayChoreIds: [], approvedHistory: [], payouts: [],
  notifications: [], appliedEvents: [], paidChoreDays: [], ownedLooks: [], pets: [], characters: [],
  onboarding: { stage: "create", step: 0 }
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
  if (window.Ascension) Ascension.ensurePet(pet);
  if (typeof pet.maxHp !== "number" || typeof pet.atk !== "number") Object.assign(pet, petStatsForLevel(pet.role, pet.level));
  return pet;
}

// Firebase drops empty arrays/objects, so every load re-fills defaults.
function normalizeAccount(acc) {
  const d = ACCOUNT_DEFAULTS();
  Object.keys(d).forEach(k => {
    if (acc[k] === undefined || (acc[k] === null && d[k] !== null)) acc[k] = d[k];
    if (Array.isArray(d[k]) && !Array.isArray(acc[k])) acc[k] = Object.values(acc[k] || {});
  });
  acc.pets.forEach(p => normalizePet(p, acc.id));
  acc.characters = acc.characters.filter(Boolean);
  acc.characters.forEach(c => {
    c.level = Math.max(1, Number(c.level) || 1);
    c.xp = Number(c.xp) || 0;
    if (!c.talents) c.talents = {};
    if (typeof c.freeResets !== "number") c.freeResets = 1;
    if (typeof c.resetCost !== "number") c.resetCost = 100;
    if (!c.equippedSets) c.equippedSets = {};
    // Zone progress (Firebase drops empty objects/arrays, so re-fill them).
    if (!c.zones || typeof c.zones !== "object") c.zones = {};
    if (!Array.isArray(c.zones.discovered)) c.zones.discovered = Object.values(c.zones.discovered || {});
    ["guardians", "guardianToday", "chests"].forEach(k => { if (!c.zones[k] || typeof c.zones[k] !== "object") c.zones[k] = {}; });
    // Phase 7: Mythic Spire progress (spire.js re-fills the rest).
    if (!c.spire || typeof c.spire !== "object") c.spire = { floor: 0 };
    if (!Array.isArray(c.spire.titles)) c.spire.titles = Object.values(c.spire.titles || {});
    if (!GAME_DATA.characterClasses[c.charClass]) c.charClass = "Beastmaster";
    if (!c.appearance) c.appearance = defaultAppearance(c.charClass);
    if (acc.pets.length && !acc.pets.some(p => p.uid === c.activePetUid)) c.activePetUid = acc.pets[0].uid;
  });
  acc.customQuests.forEach(q => { if (!q.status) q.status = "active"; });
  if (!acc.characters[acc.activeSlotIndex]) acc.activeSlotIndex = 0;
  // Phase 5: shared role talents, role mastery, attunement (+ one-time migration).
  if (window.PetMastery) PetMastery.ensureAccount(acc);
  // Phase 8: Spire Sigils + cosmetics (owned per account, worn per hero); pet Ascension.
  if (window.SpireShop) SpireShop.ensureAccount(acc);
  // Phase 9: Creature Journal (caught species + completed pages). Journey/Bounties fill per hero.
  if (!acc.journalPages || typeof acc.journalPages !== "object") acc.journalPages = {};
  acc.pets.forEach(p => { if (p.species && p.species !== "Hatchling" && !acc.caughtSpecies.includes(p.species)) acc.caughtSpecies.push(p.species); });
  return acc;
}

// ---------- APP STATE ----------
let appState = {
  saveVersion: SAVE_VERSION,
  accounts: {},
  meta: { chores: GAME_DATA.defaultChores.slice(), crossoverActive: false },
  pendingApprovals: [],
  devChat: []
};
// Old code reads appState.chores / appState.crossoverActive.
Object.defineProperty(appState, "chores", { get() { return appState.meta.chores; } });
Object.defineProperty(appState, "crossoverActive", {
  get() { return Boolean(appState.meta.crossoverActive); },
  set(v) { appState.meta.crossoverActive = v; }
});
let currentUserId = null;

function saveState() {
  Realm.saveMyAccount();
  if (currentUserId) renderHUD();
}

function getActiveAccount() { return currentUserId ? appState.accounts[currentUserId] : null; }
function getActiveChar() {
  const acc = getActiveAccount();
  return acc ? acc.characters[acc.activeSlotIndex] || null : null;
}
function getActivePet() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  if (!acc || !char || !acc.pets.length) return null;
  return acc.pets.find(p => p.uid === char.activePetUid) || acc.pets[0];
}
function getAccountActivePet(acc) {
  const char = acc.characters[acc.activeSlotIndex];
  if (!char || !acc.pets.length) return null;
  return acc.pets.find(p => p.uid === char.activePetUid) || acc.pets[0];
}

function escapeHtml(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ---------- SIGN-IN SCREEN & LOGIN (Phase 12) ----------
// Kids sign in with a username + password (js/auth.js). The screen never lists players.
// Dad's GM device also gets two quick buttons: ⚔️ Dad (GM) and 🧪 Playtest.
const KID_PROFILES = [
  { id: "daughter", label: "Daughter", icon: "🦊" },
  { id: "son", label: "Son", icon: "🤖" }
];

function renderProfileScreen() {
  const gm = document.getElementById("login-gm");
  if (isGMDevice()) {
    const pt = appState.accounts.playtest;
    const ptChar = pt && pt.characters[pt.activeSlotIndex];
    gm.innerHTML = `<div class="login-gm-title">🛡️ Dad's device</div>
      <div class="login-gm-row">
        <button class="profile-card gm-card" data-profile="parent"><span class="p-icon">⚔️</span><h3>Dad (GM)</h3><small>Citadel of Valor • Sandbox</small></button>
        <button class="profile-card gm-card playtest-card" data-profile="playtest"><span class="p-icon">🧪</span><h3>Playtest</h3><small>${ptChar ? `${escapeHtml(ptChar.name)} • Lvl ${ptChar.level}` : "Play as a kid would"}</small></button>
      </div>`;
    gm.querySelectorAll(".profile-card").forEach(btn => btn.addEventListener("click", () => loginAs(btn.dataset.profile)));
    gm.classList.remove("hidden");
  } else {
    gm.innerHTML = "";
    gm.classList.add("hidden");
  }
  showLoginMode("signin");
  renderSyncBadge();
}

function showLoginError(msg) {
  const err = document.getElementById("login-error");
  err.textContent = msg;
  err.classList.remove("hidden");
}

document.getElementById("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  const screen = document.getElementById("profile-screen");
  if (screen.classList.contains("loading")) return;
  const user = document.getElementById("login-user").value;
  const pass = document.getElementById("login-pass").value;
  const remember = document.getElementById("login-remember").checked;
  const btn = document.getElementById("login-submit");
  btn.disabled = true;
  btn.textContent = "Signing in…";
  const res = await Auth.signIn(user, pass, remember);
  btn.disabled = false;
  btn.textContent = "⚔️ Sign In";
  if (!res.ok) {
    showLoginError(res.msg);
    document.getElementById("login-pass").value = "";
    return;
  }
  document.getElementById("login-pass").value = "";
  document.getElementById("login-error").classList.add("hidden");
  loginAs(res.id);
});

document.getElementById("login-show").addEventListener("click", () => {
  const p = document.getElementById("login-pass");
  p.type = p.type === "password" ? "text" : "password";
});

// ---------- ✨ CREATE ACCOUNT (Phase 12b) ----------
// A kid picks their own username + password. It attaches to a kid account that has no
// login yet: if both are open they pick "Which adventurer are you?", if one is open it's
// used automatically, if none are open the form says to ask Dad.
let createSlots = [];
let createPick = null;

function showLoginMode(mode) {
  document.getElementById("login-form").classList.toggle("hidden", mode !== "signin");
  document.getElementById("create-form").classList.toggle("hidden", mode !== "create");
  document.querySelector("#profile-screen .subtitle").classList.toggle("hidden", mode !== "signin");
  ["login-error", "create-error"].forEach(id => document.getElementById(id).classList.add("hidden"));
  if (mode === "create") openCreateForm();
}

function showCreateError(msg) {
  const err = document.getElementById("create-error");
  err.textContent = msg;
  err.classList.remove("hidden");
}

async function openCreateForm() {
  const who = document.getElementById("create-who");
  const submit = document.getElementById("create-submit");
  ["create-user", "create-pass", "create-pass2"].forEach(id => { document.getElementById(id).value = ""; });
  who.classList.add("hidden");
  submit.disabled = true;
  createPick = null;
  createSlots = await Auth.openSlots(KID_PROFILES.map(p => p.id));
  if (!createSlots.length) {
    showCreateError("Every adventurer already has an account. Forgot yours? Ask Dad to reset it.");
    return;
  }
  submit.disabled = false;
  if (createSlots.length === 1) { createPick = createSlots[0]; return; }
  who.innerHTML = `<label>Which adventurer are you?</label><div class="create-who-row">${
    KID_PROFILES.filter(p => createSlots.includes(p.id)).map(p =>
      `<button type="button" class="create-who-card" data-kid="${p.id}"><span>${p.icon}</span>${escapeHtml(p.label)}</button>`).join("")}</div>`;
  who.classList.remove("hidden");
  who.querySelectorAll(".create-who-card").forEach(btn => btn.addEventListener("click", () => {
    createPick = btn.dataset.kid;
    who.querySelectorAll(".create-who-card").forEach(b => b.classList.toggle("selected", b === btn));
  }));
}

document.getElementById("login-to-create").addEventListener("click", () => showLoginMode("create"));
document.getElementById("create-to-login").addEventListener("click", () => showLoginMode("signin"));
document.getElementById("create-show").addEventListener("click", () => {
  ["create-pass", "create-pass2"].forEach(id => {
    const p = document.getElementById(id);
    p.type = p.type === "password" ? "text" : "password";
  });
});

document.getElementById("create-form").addEventListener("submit", async e => {
  e.preventDefault();
  const user = document.getElementById("create-user").value;
  const p1 = document.getElementById("create-pass").value;
  const p2 = document.getElementById("create-pass2").value;
  if (!createPick) return showCreateError("Tap which adventurer you are first.");
  if (!Auth.validUser(Auth.cleanUser(user))) return showCreateError("Username: 3–16 letters, numbers or _ (no spaces).");
  if (p1.length < 4) return showCreateError("Password needs at least 4 letters or numbers.");
  if (p1 !== p2) return showCreateError("The two passwords don't match — try again.");
  const btn = document.getElementById("create-submit");
  btn.disabled = true;
  btn.textContent = "Creating…";
  const res = await Auth.createAccount(createPick, user, p1, document.getElementById("create-remember").checked);
  btn.disabled = false;
  btn.textContent = "🐾 Start My Adventure";
  if (!res.ok) return showCreateError(res.msg);
  ["create-pass", "create-pass2"].forEach(id => { document.getElementById(id).value = ""; });
  showPathboundToast("✨ Account created!", `Welcome, ${res.user}! Remember your username and password.`, "#4ade80");
  showLoginMode("signin");
  loginAs(res.id);
});

function renderSyncBadge() {
  let el = document.getElementById("sync-badge");
  if (!el) {
    el = document.createElement("div");
    el.id = "sync-badge";
    document.body.appendChild(el);
  }
  const cloud = Realm.isCloud();
  el.className = `sync-badge ${cloud ? (Realm.online ? "ok" : "bad") : "local"}`;
  el.textContent = cloud ? (Realm.online ? "☁️ Cloud save" : "⚠️ Offline — will retry") : "💾 This device only";
}

async function loginAs(userId) {
  if ((userId === "parent" || userId === "playtest") && !isGMDevice()) return;
  // Kids' accounts open only after a real sign-in (or this device's remembered one).
  const isKid = KID_PROFILES.some(p => p.id === userId);
  if (isKid && !(window.Auth && Auth.current && Auth.current.id === userId)) return;
  if (!isKid && window.Auth) Auth.current = null;
  const screen = document.getElementById("profile-screen");
  screen.classList.add("loading");

  // Always pull the freshest copy so a laptop/tablet switch picks up progress.
  const remote = await Realm.safe(() => Realm.backend.get(`accounts/${userId}`));
  let acc = remote && remote.id ? normalizeAccount(remote) : appState.accounts[userId];
  if (!acc) acc = userId === "parent" ? createGMAccount() : userId === "playtest" ? createPlaytestAccount() : createNewPlayerAccount(userId, KID_PROFILES.find(p => p.id === userId).label);
  if (userId === "playtest") acc.isPlaytest = true;
  appState.accounts[userId] = acc;

  currentUserId = userId;
  screen.classList.remove("loading");
  screen.classList.add("hidden");
  document.getElementById("btn-gm-panel").classList.toggle("hidden", !acc.isGM);
  document.getElementById("btn-playtest-panel").classList.toggle("hidden", !acc.isPlaytest);
  document.body.classList.toggle("playtest", Boolean(acc.isPlaytest));
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));

  Realm.saveMyAccount(true);
  await Realm.applyInbox();
  Realm.startPolling();

  renderChat();
  if (acc.onboarding.stage === "create") {
    document.body.classList.add("no-hud");
    Creator.open({ mode: "new" });
    return;
  }
  enterWorld();
}

function enterWorld() {
  document.body.classList.remove("no-hud");
  renderHUD();
  if (typeof buildThemeWorld === "function") buildThemeWorld();
  if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  if (window.Onboarding) Onboarding.refresh();
  if (window.showPendingNotifications) window.showPendingNotifications(getActiveAccount());
  const accNow = getActiveAccount();
  if (accNow && accNow.petTalentsMigratedNotice && window.showPathboundToast) {
    accNow.petTalentsMigratedNotice = false;
    setTimeout(() => window.showPathboundToast("🌳 New: Shared Pet Talents!",
      "Talents now belong to each role (Tank, Healer, Melee, Ranged) — every pet of that role shares them. Check the Talents window!", "#a78bfa"), 2500);
    Realm.saveMyAccount(true);
  }
  if (window.Zones) Zones.showBanner(Zones.current(getActiveChar()));
}

// ---------- 👤 ACCOUNT WINDOW (Phase 12) ----------
function signOut() {
  Realm.saveMyAccount(true);
  clearInterval(Realm._pollTimer);
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
  if (typeof Creator !== "undefined" && Creator.close) Creator.close();
  currentUserId = null;
  if (window.Auth) Auth.signOut();
  document.body.classList.add("no-hud");
  document.body.classList.remove("playtest");
  renderProfileScreen();
  document.getElementById("login-user").value = "";
  document.getElementById("login-pass").value = "";
  document.getElementById("profile-screen").classList.remove("hidden");
}
window.signOut = signOut;

function renderAccountModal() {
  const acc = getActiveAccount();
  const body = document.getElementById("account-body");
  if (!acc) return;
  const char = getActiveChar();
  const who = acc.isGM ? "⚔️ Dad (GM)" : acc.isPlaytest ? "🧪 Playtest" : `👤 <b>${escapeHtml((Auth.current && Auth.current.user) || acc.displayName)}</b>`;
  const kid = !acc.isGM && !acc.isPlaytest;
  body.innerHTML = `
    <p class="account-who">Signed in as ${who}${char ? `<br><small>Hero: ${escapeHtml(char.name)} • Lvl ${char.level} ${escapeHtml(char.charClass)}</small>` : ""}</p>
    <button id="btn-account-signout" class="btn-action">🚪 Sign Out</button>
    ${kid ? `<hr />
    <h3>🔑 Change Password</h3>
    <form id="account-pw-form" class="stack-form">
      <input id="account-pw-old" type="password" placeholder="Old password" autocomplete="current-password" />
      <input id="account-pw-new" type="password" placeholder="New password (4+ letters or numbers)" autocomplete="new-password" />
      <input id="account-pw-new2" type="password" placeholder="New password again" autocomplete="new-password" />
      <p id="account-pw-msg" class="login-error hidden"></p>
      <button type="submit" class="btn-small">Save New Password</button>
    </form>` : `<p><small>${acc.isGM ? "Kids' usernames + passwords live in 🛡️ GM Forge → 🔑 Player Logins." : "Back to Dad with the ⬅️ button in the 🧪 Playtest panel."}</small></p>`}}
    ${window.Gfx ? Gfx.accountHtml() : ""}`;
  if (window.Gfx) Gfx.bindAccount(body);
  document.getElementById("btn-account-signout").addEventListener("click", () => {
    if (kid && !confirm("Sign out? You'll need your username and password to come back.")) return;
    signOut();
  });
  const form = document.getElementById("account-pw-form");
  if (form) form.addEventListener("submit", async e => {
    e.preventDefault();
    const msg = document.getElementById("account-pw-msg");
    const oldPw = document.getElementById("account-pw-old").value;
    const n1 = document.getElementById("account-pw-new").value;
    const n2 = document.getElementById("account-pw-new2").value;
    const say = (t, ok) => { msg.textContent = t; msg.classList.remove("hidden"); msg.classList.toggle("ok", Boolean(ok)); };
    if (n1 !== n2) return say("The two new passwords don't match.");
    const res = await Auth.changePassword(oldPw, n1);
    if (!res.ok) return say(res.msg);
    form.reset();
    say("✅ Password changed!", true);
  });
}

document.getElementById("btn-switch-profile").addEventListener("click", () => {
  renderAccountModal();
  document.getElementById("modal-account").classList.remove("hidden");
});

// ---------- HUD ----------
function renderHUD() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  if (!acc || !char) return;
  document.body.classList.remove("theme-fablewood", "theme-starlight", "theme-citadel", "theme-meadow");
  document.body.classList.add(`theme-${char.theme}`);
  document.getElementById("hud-char-name").textContent = char.name;
  const zone = window.Zones ? Zones.current(char) : null;
  document.getElementById("hud-char-meta").textContent =
    `Lvl ${char.level} • ${char.charClass}${window.Spire && Spire.titleText(char) ? ` • ${Spire.titleText(char)}` : ""} • ${zone ? `${zone.icon} ${zone.name}` : GAME_DATA.themes[char.theme].name.split(" (")[0]}`;
  document.getElementById("hud-coins").textContent = acc.coins;
  const totalUsd = (acc.allowanceUsd || 0) + (acc.bonusAllowanceUsd || 0);
  document.getElementById("hud-allowance").textContent = totalUsd.toFixed(2);
  document.getElementById("hud-allowance-box").title =
    `Monthly $${acc.allowanceUsd.toFixed(2)} + Bonus $${acc.bonusAllowanceUsd.toFixed(2)}`;
  document.getElementById("hud-allowance-box").classList.toggle("hidden", acc.isGM || Boolean(acc.isPlaytest));
  const ptBtn = document.getElementById("btn-playtest-panel");
  if (ptBtn && acc.isPlaytest) ptBtn.textContent = acc.gmPowers ? "🧪 Playtest • 🛡️ ON" : "🧪 Playtest";
  document.getElementById("hud-boost-badge").classList.toggle("hidden", !(Date.now() < acc.lootBoostUntil));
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
  const msg = { sender, isGM, text, ts: Date.now() };
  appState.devChat.push(msg);
  if (appState.devChat.length > 60) appState.devChat.shift();
  renderChat();
  const acc = typeof getActiveAccount === "function" ? getActiveAccount() : null;
  if (acc && acc.isPlaytest) return; // 🧪 Playtest messages stay on Dad's screen
  Realm.pushChat(msg);
};

document.getElementById("dev-chat-form").addEventListener("submit", e => {
  e.preventDefault();
  const input = document.getElementById("chat-input-text");
  const text = input.value.trim();
  if (!text || !currentUserId) return;
  const acc = getActiveAccount();
  input.value = "";
  window.pushRealmChat(acc.isGM ? "Dad (GM)" : getActiveChar().name, text, acc.isGM);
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

// ---------- VIRTUAL JOYSTICK ----------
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
  const maxDist = 40;
  let dx = t.clientX - (baseRect.left + 55);
  let dy = t.clientY - (baseRect.top + 55);
  const dist = Math.hypot(dx, dy);
  if (dist > maxDist) { dx = (dx / dist) * maxDist; dy = (dy / dist) * maxDist; }
  joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
  window.touchMoveVector = { x: dx / maxDist, y: dy / maxDist };
}, { passive: true });

const endJoy = () => {
  joyBase.classList.add("hidden");
  joyStick.style.transform = "translate(0px, 0px)";
  window.touchMoveVector = { x: 0, y: 0 };
};
joyZone.addEventListener("touchend", endJoy);
joyZone.addEventListener("touchcancel", endJoy);

// ---------- BOOT ----------
window.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("profile-screen").classList.add("loading");
  await Realm.loadAll();
  // Phase 12: the old "last profile" auto-login is gone — devices now remember a real sign-in.
  try { localStorage.removeItem(LAST_PROFILE_KEY); } catch (_) {}
  renderProfileScreen();
  const resumeId = window.Auth ? await Auth.resume() : null;
  document.getElementById("profile-screen").classList.remove("loading");
  if (resumeId) loginAs(resumeId);
});
