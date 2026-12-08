// Pathbound Turn-Based + Autonomous AI Pet Combat Engine

let activeBattle = null;
let autoAiEnabled = true;
let aiTurnTimer = null;

const CAPTURE_HP_THRESHOLD = 0.5;

function clearAiTimer() {
  if (aiTurnTimer) {
    clearTimeout(aiTurnTimer);
    aiTurnTimer = null;
  }
}

function ensureCaptureInventory(acc) {
  if (!Array.isArray(acc.seenCreatures)) {
    acc.seenCreatures = [];
  }
  if (typeof acc.captureOrbs !== "number") {
    acc.captureOrbs = 3;
  }
}

function isUnseenCreature(acc, creatureName) {
  ensureCaptureInventory(acc);
  const seen = acc.seenCreatures.includes(creatureName);
  const owned = Array.isArray(acc.pets) && acc.pets.some(p => p.name === creatureName);
  return !seen && !owned;
}

function safeArtHtml(art, label) {
  if (typeof window.renderArtHtml === "function") {
    return window.renderArtHtml(art, label);
  }
  const value = art || "🐾";
  if (typeof value === "string" && (value.startsWith("http") || value.startsWith("assets/") || value.includes("/"))) {
    return `<img src="${value}" alt="${label || "Creature"}" />`;
  }
  return `<span>${value}</span>`;
}

function safeGrantXp(amount) {
  if (typeof window.grantXp === "function") {
    window.grantXp(amount);
    return;
  }
  const char = typeof window.getActiveChar === "function" ? window.getActiveChar() : null;
  if (char) {
    char.xp = (char.xp || 0) + amount;
    while (char.xp >= 100) {
      char.xp -= 100;
      char.level = (char.level || 1) + 1;
      char.talentPoints = (char.talentPoints || 0) + 1;
    }
  }
}

function getPetRole(pet) {
  const roleText = String((pet && pet.role) || (pet && pet.archetype) || "").toLowerCase();
  if (roleText.includes("heal") || roleText.includes("support") || roleText.includes("medic")) {
    return "healer";
  }
  if (roleText.includes("tank") || roleText.includes("guard") || roleText.includes("warden")) {
    return "tank";
  }
  return "dps";
}

function chooseAutonomousPetAbility(battle, acc, pet) {
  const hpRatio = battle.playerHp / Math.max(1, battle.playerMaxHp);
  const enemyHpRatio = battle.enemyHp / Math.max(1, battle.enemyMaxHp);
  const role = getPetRole(pet);

  if (role === "healer" && hpRatio < 0.6 && acc.coins >= 15) {
    return "heal";
  }
  if (role === "tank" && battle.playerShield <= 0 && enemyHpRatio > 0.3 && acc.coins >= 10) {
    return "shield";
  }
  if (hpRatio < 0.3 && acc.coins >= 15) {
    return "heal";
  }
  if (enemyHpRatio > 0.22 && acc.coins >= 15) {
    return "heavy";
  }
  return "attack";
}

function triggerCombatAnimation(targetEl, animClass, popupText, popupType) {
  if (!targetEl) return;
  targetEl.classList.remove("anim-lunge-player", "anim-lunge-enemy", "anim-hit", "anim-heal", "anim-shield");
  void targetEl.offsetWidth;
  targetEl.classList.add(animClass);

  setTimeout(() => {
    targetEl.classList.remove(animClass);
  }, 480);

  if (popupText) {
    const floatEl = document.createElement("span");
    floatEl.className = `combat-float-text ${popupType || "damage"}`;
    floatEl.textContent = popupText;
    targetEl.appendChild(floatEl);
    setTimeout(() => {
      floatEl.remove();
    }, 880);
  }
}

function bindRunButtonIfPresent() {
  const modal = document.getElementById("modal-battle");
  if (!modal) return;
  const candidates = modal.querySelectorAll("button");
  candidates.forEach(btn => {
    const txt = (btn.textContent || "").trim().toLowerCase();
    if ((txt === "run" || txt === "🏃 run" || txt === "flee") && !btn.dataset.boundRun) {
      btn.dataset.boundRun = "1";
      btn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        window.fleeBattle();
      });
    }
  });
}

window.startWildBattle = function(zoneLabel) {
  clearAiTimer();
  const acc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
  const char = typeof window.getActiveChar === "function" ? window.getActiveChar() : null;
  const pet = typeof window.getActivePet === "function" ? window.getActivePet() : null;
  if (!acc || !char || !pet) return;

  ensureCaptureInventory(acc);

  const themeCreatures = (window.GAME_DATA && window.GAME_DATA.wildCreatures && window.GAME_DATA.wildCreatures[char.theme]) ||
    (window.GAME_DATA && window.GAME_DATA.wildCreatures && window.GAME_DATA.wildCreatures.fablewood) ||
    [{ name: "Meadow Sprite", art: "🌿", role: "Striker", baseHp: 50, baseAtk: 8 }];

  const template = themeCreatures[Math.floor(Math.random() * themeCreatures.length)];
  const wasUnseen = isUnseenCreature(acc, template.name);
  if (!acc.seenCreatures.includes(template.name)) {
    acc.seenCreatures.push(template.name);
  }

  const enemyMaxHp = template.baseHp + char.level * 12;

  activeBattle = {
    zoneLabel,
    enemyName: template.name,
    enemyArt: template.art,
    enemyRole: template.role,
    isNewSpecies: wasUnseen,
    enemyMaxHp,
    enemyHp: enemyMaxHp,
    enemyAtk: template.baseAtk + char.level * 3,
    playerMaxHp: 75 + char.level * 15 + (pet.bonusHp || 0),
    playerHp: 75 + char.level * 15 + (pet.bonusHp || 0),
    playerShield: 0,
    busy: false,
    log: `${wasUnseen ? "✨ NEW SPECIES! " : ""}Encountered Lvl ${char.level} ${template.name} in ${zoneLabel}! (Weaken below 50% HP + Capture Orb to capture)`
  };

  if (typeof window.saveState === "function") window.saveState();

  const titleEl = document.getElementById("battle-title");
  if (titleEl) titleEl.textContent = `⚔️ ${zoneLabel}`;
  const modalEl = document.getElementById("modal-battle");
  if (modalEl) modalEl.classList.remove("hidden");

  bindRunButtonIfPresent();
  renderBattleModal();
  scheduleAutonomousTurn();
};

function scheduleAutonomousTurn() {
  clearAiTimer();
  if (!activeBattle || !autoAiEnabled || activeBattle.busy || activeBattle.enemyHp <= 0 || activeBattle.playerHp <= 0) {
    return;
  }

  aiTurnTimer = setTimeout(() => {
    if (!activeBattle || !autoAiEnabled || activeBattle.busy || activeBattle.enemyHp <= 0 || activeBattle.playerHp <= 0) {
      return;
    }
    const acc = window.getActiveAccount();
    const pet = window.getActivePet();
    const chosenMove = chooseAutonomousPetAbility(activeBattle, acc, pet);
    window.playerBattleAction(chosenMove, true);
  }, 750);
}

window.toggleAutoAi = function() {
  autoAiEnabled = !autoAiEnabled;
  renderBattleModal();
  if (autoAiEnabled) {
    scheduleAutonomousTurn();
  } else {
    clearAiTimer();
  }
};

window.buyCaptureOrbInBattle = function() {
  const acc = window.getActiveAccount();
  if (!acc || !activeBattle) return;
  ensureCaptureInventory(acc);
  if (acc.coins < 25) {
    activeBattle.log = "Need 25 Pet Coins to buy a Capture Orb.";
    renderBattleModal();
    return;
  }
  acc.coins -= 25;
  acc.captureOrbs += 1;
  activeBattle.log = `Bought 1 Capture Orb! You now have ${acc.captureOrbs}.`;
  if (typeof window.renderHUD === "function") window.renderHUD();
  if (typeof window.saveState === "function") window.saveState();
  renderBattleModal();
};

function renderBattleModal() {
  if (!activeBattle) return;
  const acc = window.getActiveAccount();
  const pet = window.getActivePet();
  ensureCaptureInventory(acc);

  const modal = document.getElementById("modal-battle");
  if (!modal) return;

  const playerBox = modal.querySelector(".battle-player-box");
  const enemyBox = modal.querySelector(".battle-enemy-box");

  const pPct = Math.max(0, Math.min(100, (activeBattle.playerHp / activeBattle.playerMaxHp) * 100));
  const ePct = Math.max(0, Math.min(100, (activeBattle.enemyHp / activeBattle.enemyMaxHp) * 100));
  const shieldLabel = activeBattle.playerShield > 0 ? ` • 🛡️ ${activeBattle.playerShield}` : "";
  const speciesTag = activeBattle.isNewSpecies ? " • ✨ New Species" : " • Known Species";

  if (playerBox) {
    playerBox.innerHTML = `
      <div id="battle-player-sprite" class="battle-sprite">${safeArtHtml(pet.art, pet.name)}</div>
      <div>
        <h3>${pet.name}</h3>
        <p>Lvl ${pet.level} • ${pet.role || "Companion"}${shieldLabel}</p>
        <div class="hp-bar-wrap"><div class="hp-bar player-hp" style="width:${pPct}%"></div></div>
        <small>HP: ${Math.max(0, activeBattle.playerHp)} / ${activeBattle.playerMaxHp} • 🔮 Orbs: ${acc.captureOrbs}</small>
      </div>
    `;
  }

  if (enemyBox) {
    enemyBox.innerHTML = `
      <div id="battle-enemy-sprite" class="battle-sprite">${safeArtHtml(activeBattle.enemyArt, activeBattle.enemyName)}</div>
      <div>
        <h3>${activeBattle.enemyName}</h3>
        <p>Wild • ${activeBattle.enemyRole}${speciesTag}</p>
        <div class="hp-bar-wrap"><div class="hp-bar enemy-hp" style="width:${ePct}%"></div></div>
        <small>HP: ${Math.max(0, activeBattle.enemyHp)} / ${activeBattle.enemyMaxHp}</small>
      </div>
    `;
  }

  const logEl = document.getElementById("battle-log");
  if (logEl) logEl.textContent = activeBattle.log;

  const actionsEl = document.getElementById("battle-actions");
  if (actionsEl) {
    const disabledAttr = activeBattle.busy ? "disabled" : "";
    actionsEl.innerHTML = `
      <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('attack', false)">⚔️ Attack</button>
      <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('heavy', false)">💥 Heavy Strike (15 Coins)</button>
      <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('heal', false)">💚 Pet Heal (15 Coins)</button>
      <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('shield', false)">🛡️ Guard (10 Coins)</button>
      <button class="btn-small" ${disabledAttr} onclick="playerBattleAction('capture', false)">🔮 Capture (${acc.captureOrbs})</button>
      <button class="btn-small" ${disabledAttr} onclick="buyCaptureOrbInBattle()">+Orb (25c)</button>
      <button class="btn-small" onclick="fleeBattle()">🏃 Run</button>
      <button class="btn-small" onclick="toggleAutoAi()">🤖 Auto AI: ${autoAiEnabled ? "ON" : "OFF"}</button>
    `;
  }

  bindRunButtonIfPresent();
}

window.playerBattleAction = function(type, isAi = false) {
  if (!activeBattle || activeBattle.busy) return;
  clearAiTimer();

  const acc = window.getActiveAccount();
  const char = window.getActiveChar();
  const pet = window.getActivePet();
  const prefix = isAi ? "🤖 AI " : "";

  ensureCaptureInventory(acc);

  if (type === "capture") {
    const hpRatio = activeBattle.enemyHp / Math.max(1, activeBattle.enemyMaxHp);
    if (hpRatio > CAPTURE_HP_THRESHOLD) {
      activeBattle.log = `${activeBattle.enemyName} is too strong (${Math.ceil(hpRatio * 100)}% HP)! Weaken to 50% HP or less before capturing.`;
      renderBattleModal();
      if (autoAiEnabled) scheduleAutonomousTurn();
      return;
    }

    if (acc.captureOrbs <= 0) {
      activeBattle.log = "You need a Capture Orb to capture! Click +Orb (25c) or earn more from chores.";
      renderBattleModal();
      if (autoAiEnabled) scheduleAutonomousTurn();
      return;
    }

    acc.captureOrbs -= 1;
    activeBattle.busy = true;
    renderBattleModal();
    triggerCombatAnimation(document.getElementById("battle-player-sprite"), "anim-lunge-player", "🔮", "shield");

    const hpFactor = 1 - hpRatio;
    const newSpeciesBonus = activeBattle.isNewSpecies ? 0.12 : 0;
    const chance = Math.min(0.95, 0.45 + hpFactor * 0.45 + newSpeciesBonus);

    if (Math.random() < chance) {
      const capturedPet = {
        uid: "pet_" + Date.now() + "_" + Math.floor(Math.random() * 999),
        name: activeBattle.enemyName,
        art: activeBattle.enemyArt,
        role: activeBattle.enemyRole,
        level: char.level,
        xp: 0,
        bonusAtk: 2 + char.level,
        bonusHp: 10 + char.level * 5,
        sourceTheme: char.theme
      };
      acc.pets.push(capturedPet);
      activeBattle.isNewSpecies = false;
      activeBattle.log = `🎉 Captured ${activeBattle.enemyName}! Added to your Pet Sanctuary.`;
      if (typeof window.saveState === "function") window.saveState();
      if (typeof window.renderHUD === "function") window.renderHUD();
      finishBattleAfterDelay(true);
      return;
    } else {
      activeBattle.log = `Used 1 Capture Orb, but ${activeBattle.enemyName} broke free!`;
      if (typeof window.saveState === "function") window.saveState();
      renderBattleModal();
    }
  } else if (type === "heal") {
    if (acc.coins < 15) {
      if (isAi) return window.playerBattleAction("attack", true);
      activeBattle.log = "Not enough Pet Coins for Pet Heal (needs 15).";
      renderBattleModal();
      return;
    }
    acc.coins -= 15;
    const healAmt = 24 + char.level * 6;
    const prevHp = activeBattle.playerHp;
    activeBattle.playerHp = Math.min(activeBattle.playerMaxHp, activeBattle.playerHp + healAmt);
    const actualHeal = Math.max(0, activeBattle.playerHp - prevHp);
    activeBattle.busy = true;
    activeBattle.log = `${prefix}${pet.name} healed for +${actualHeal} HP!`;
    renderBattleModal();
    triggerCombatAnimation(document.getElementById("battle-player-sprite"), "anim-heal", `+${actualHeal}`, "heal");
  } else if (type === "shield") {
    if (acc.coins < 10) {
      if (isAi) return window.playerBattleAction("attack", true);
      activeBattle.log = "Not enough Pet Coins for Guard (needs 10).";
      renderBattleModal();
      return;
    }
    acc.coins -= 10;
    const shieldAmt = 18 + char.level * 4;
    activeBattle.playerShield += shieldAmt;
    activeBattle.busy = true;
    activeBattle.log = `${prefix}${pet.name} raised a barrier for ${shieldAmt} Shield!`;
    renderBattleModal();
    triggerCombatAnimation(document.getElementById("battle-player-sprite"), "anim-shield", `+${shieldAmt} 🛡️`, "shield");
  } else {
    const heavy = type === "heavy";
    if (heavy && acc.coins < 15) {
      if (isAi) return window.playerBattleAction("attack", true);
      activeBattle.log = "Not enough Pet Coins for Heavy Strike (needs 15).";
      renderBattleModal();
      return;
    }
    if (heavy) acc.coins -= 15;

    const baseDmg = 12 + char.level * 4 + (pet.bonusAtk || 0);
    const dmg = heavy ? Math.round(baseDmg * 1.75) : baseDmg;
    activeBattle.enemyHp -= dmg;
    activeBattle.busy = true;
    activeBattle.log = `${prefix}${pet.name} used ${heavy ? "Heavy Strike" : "Attack"} for ${dmg} damage!`;
    renderBattleModal();
    triggerCombatAnimation(
      document.getElementById("battle-player-sprite"),
      "anim-lunge-player",
      heavy ? `-${dmg}!` : `-${dmg}`,
      heavy ? "crit" : "damage"
    );
    setTimeout(() => {
      triggerCombatAnimation(document.getElementById("battle-enemy-sprite"), "anim-hit", null, null);
    }, 120);
  }

  if (typeof window.renderHUD === "function") window.renderHUD();
  if (typeof window.saveState === "function") window.saveState();

  if (activeBattle.enemyHp <= 0) {
    const coinReward = 25 + char.level * 5;
    const xpReward = 35 + char.level * 10;
    acc.coins += coinReward;
    safeGrantXp(xpReward);
    activeBattle.log += ` Victory! Earned +${coinReward} Pet Coins & +${xpReward} XP!`;
    if (typeof window.onPathboundBattleVictory === "function") {
      window.onPathboundBattleVictory(activeBattle.enemyName || "Wild Beast Trial", 1, 25);
    }
    renderBattleModal();
    finishBattleAfterDelay(true);
    return;
  }

  setTimeout(() => {
    if (!activeBattle || activeBattle.enemyHp <= 0) return;

    triggerCombatAnimation(document.getElementById("battle-enemy-sprite"), "anim-lunge-enemy", null, null);

    let incoming = activeBattle.enemyAtk;
    let absorbed = 0;
    if (activeBattle.playerShield > 0) {
      absorbed = Math.min(activeBattle.playerShield, incoming);
      activeBattle.playerShield -= absorbed;
      incoming -= absorbed;
    }

    activeBattle.playerHp -= incoming;
    activeBattle.busy = false;

    const shieldNote = absorbed > 0 ? ` (${absorbed} absorbed by shield)` : "";
    activeBattle.log += ` ${activeBattle.enemyName} hits for ${incoming} damage${shieldNote}.`;
    renderBattleModal();

    if (incoming > 0) {
      triggerCombatAnimation(document.getElementById("battle-player-sprite"), "anim-hit", `-${incoming}`, "damage");
    } else if (absorbed > 0) {
      triggerCombatAnimation(document.getElementById("battle-player-sprite"), "anim-shield", "BLOCKED", "shield");
    }

    if (typeof window.renderHUD === "function") window.renderHUD();
    if (typeof window.saveState === "function") window.saveState();

    if (activeBattle.playerHp <= 0) {
      activeBattle.log += ` ${pet.name} was knocked out—retreating to safety!`;
      renderBattleModal();
      finishBattleAfterDelay(false);
      return;
    }

    scheduleAutonomousTurn();
  }, 520);
};

function finishBattleAfterDelay(won) {
  clearAiTimer();
  if (typeof window.setBattleCooldown === "function") {
    window.setBattleCooldown(4000);
  }
  setTimeout(() => {
    const modalEl = document.getElementById("modal-battle");
    if (modalEl) modalEl.classList.add("hidden");
    activeBattle = null;
    if (typeof window.buildThemeWorld === "function") {
      window.buildThemeWorld();
    }
  }, won ? 1300 : 1200);
}

window.fleeBattle = function() {
  clearAiTimer();
  activeBattle = null;
  if (typeof window.setBattleCooldown === "function") {
    window.setBattleCooldown(4000);
  }
  const modalEl = document.getElementById("modal-battle");
  if (modalEl) modalEl.classList.add("hidden");
};
