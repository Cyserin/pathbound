const STORAGE_KEY = "pathbound_realm_v1";

function createDefaultAccount(id, displayName, defaultTheme, defaultClass, starterPet, isGM = false) {
  return {
    id,
    displayName,
    isGM,
    // Account-wide wallet & collection (NEVER resets when creating new character slots)
    allowanceUsd: 0,
    coins: isGM ? 5000 : 150,
    lootBoostUntil: 0,
    lastIdleTimestamp: Date.now(),
    unlockedSlots: isGM ? 3 : 1,
    activeSlotIndex: 0,
    approvedHistory: [],
    pets: [
      {
        uid: id + "_pet_1",
        name: starterPet.species,
        species: starterPet.species,
        role: starterPet.role,
        art: starterPet.art,
        originTheme: defaultTheme,
        level: 1,
        xp: 0,
        talentPoints: 1,
        talents: {},
        freeResets: 1,
        resetCost: 100
      }
    ],
    characters: [
      {
        slotId: 1,
        name: displayName,
        theme: defaultTheme,
        charClass: defaultClass,
        level: 1,
        xp: 0,
        talentPoints: 1,
        talents: {},
        freeResets: 1,
        resetCost: 100,
        activePetUid: id + "_pet_1",
        equippedSets: {},
        peltStyle: "wolf"
      }
    ]
  };
}

let appState = loadState();
let currentUserId = null;

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);
  return {
    crossoverActive: false,
    chores: GAME_DATA.defaultChores,
    pendingApprovals: [],
    devChat: [
      { sender: "Dad (GM)", isGM: true, text: "Welcome to Pathbound! Walk around freely anytime—chores give bonus loot & allowance!" }
    ],
    accounts: {
      daughter: createDefaultAccount("daughter", "Daughter", "fablewood", "Beastmaster", GAME_DATA.themes.fablewood.starterPets[0], false),
      son: createDefaultAccount("son", "Son", "starlight", "Tinkerer", GAME_DATA.themes.starlight.starterPets[0], false),
      parent: createDefaultAccount("parent", "Dad (GM)", "citadel", "Beastmaster", GAME_DATA.themes.citadel.starterPets[0], true)
    }
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  if (currentUserId) renderHUD();
}

function getActiveAccount() {
  return appState.accounts[currentUserId];
}

function getActiveChar() {
  const acc = getActiveAccount();
  return acc.characters[acc.activeSlotIndex];
}

function getActivePet() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  return acc.pets.find(p => p.uid === char.activePetUid) || acc.pets[0];
}

// PROFILE LOGIN & GM PIN CHECK
document.querySelectorAll(".profile-card").forEach(btn => {
  btn.addEventListener("click", () => {
    const profile = btn.dataset.profile;
    if (profile === "parent") {
      document.getElementById("pin-prompt").classList.remove("hidden");
    } else {
      loginAs(profile);
    }
  });
});

document.getElementById("btn-verify-pin").addEventListener("click", () => {
  const pin = document.getElementById("gm-pin-input").value;
  if (pin === GAME_DATA.gmPin) {
    loginAs("parent");
  } else {
    alert("Incorrect GM PIN");
  }
});

function loginAs(userId) {
  currentUserId = userId;
  document.getElementById("profile-screen").classList.add("hidden");
  document.getElementById("pin-prompt").classList.add("hidden");
  document.getElementById("btn-gm-panel").classList.toggle("hidden", !getActiveAccount().isGM);
  renderHUD();
  renderChat();
  if (typeof buildThemeWorld === "function") buildThemeWorld();
}

document.getElementById("btn-switch-profile").addEventListener("click", () => {
  document.getElementById("profile-screen").classList.remove("hidden");
});

// RENDER HUD & THEME
function renderHUD() {
  const acc = getActiveAccount();
  const char = getActiveChar();

  document.body.className = `theme-${char.theme}`;
  document.getElementById("hud-char-name").textContent = char.name;
  document.getElementById("hud-char-meta").textContent = `Lvl ${char.level} • ${char.charClass} • ${GAME_DATA.themes[char.theme].name.split(" ")[0]}`;
  document.getElementById("hud-coins").textContent = acc.coins;
  document.getElementById("hud-allowance").textContent = acc.allowanceUsd.toFixed(2);
  document.getElementById("hud-allowance-box").classList.toggle("hidden", acc.isGM);

  const boostActive = Date.now() < acc.lootBoostUntil;
  document.getElementById("hud-boost-badge").classList.toggle("hidden", !boostActive);
}

// DEV & REALM CHAT
function renderChat() {
  const log = document.getElementById("dev-chat-messages");
  log.innerHTML = appState.devChat.map(m =>
    `<div class="${m.isGM ? "msg-gm" : ""}"><strong>${m.sender}:</strong> ${m.text}</div>`
  ).join("");
  log.scrollTop = log.scrollHeight;
}

document.getElementById("dev-chat-form").addEventListener("submit", e => {
  e.preventDefault();
  const input = document.getElementById("chat-input-text");
  const text = input.value.trim();
  if (!text || !currentUserId) return;
  const acc = getActiveAccount();
  appState.devChat.push({
    sender: acc.isGM ? "Dad (DEV)" : getActiveChar().name,
    isGM: acc.isGM,
    text
  });
  input.value = "";
  saveState();
  renderChat();
});

// MODAL HELPERS
document.querySelectorAll(".nav-btn[data-modal]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.getElementById(btn.dataset.modal).classList.remove("hidden");
    if (window.onModalOpened) window.onModalOpened(btn.dataset.modal);
  });
});

document.querySelectorAll(".close-modal").forEach(btn => {
  btn.addEventListener("click", () => btn.closest(".modal").classList.add("hidden"));
});

// ROBLOX-STYLE VIRTUAL JOYSTICK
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
