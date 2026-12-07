// Pathbound Turn-Based + Autonomous AI Pet Combat Engine

let activeBattle = null;
let autoAiEnabled = true;
let aiTurnTimer = null;

function clearAiTimer() {
  if (aiTurnTimer) {
    clearTimeout(aiTurnTimer);
    aiTurnTimer = null;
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

  // 1. Healer pet prioritizes healing when below 60% HP
  if (role === "healer" && hpRatio < 0.6 && acc.coins >= 15) {
    return "heal";
  }

  // 2. Tank pet raises a shield when unshielded and enemy still has meaningful HP
  if (role === "tank" && battle.playerShield <= 0 && enemyHpRatio > 0.3 && acc.coins >= 10) {
    return "shield";
  }

  // 3. Any pet can emergency-heal if critically low (< 30% HP) and coins allow
  if (hpRatio < 0.3 && acc.coins >= 15) {
    return "heal";
  }

  // 4. Heavy strike if enemy isn't almost dead and coins allow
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

window.startWildBattle = function(zoneLabel) {
  clearAiTimer();
  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();
  if (!acc || !char || !pet) return;

  const themeCreatures = GAME_DATA.wildCreatures[char.theme] || GAME_DATA.wildCreatures.fablewood;
  const template = themeCreatures[Math.floor(Math.random() * themeCreatures.length)];
  const enemyMaxHp = template.baseHp + char.level * 12;

  activeBattle = {
    zoneLabel,
    enemyName: template.name,
    enemyArt: template.art,
    enemyRole: template.role,
    enemyMaxHp,
    enemyHp: enemyMaxHp,
    enemyAtk: template.baseAtk + char.level * 3,
    playerMaxHp: 75 + char.level * 15 + (pet.bonusHp || 0),
    playerHp: 75 + char.level * 15 + (pet.bonusHp || 0),
    playerShield: 0,
    busy: false,
    log: `Encountered Lvl ${char.level} ${template.name} in ${zoneLabel}!`
  };

  document.getElementById("battle-title").textContent = `⚔️ ${zoneLabel}`;
  document.getElementById("modal-battle").classList.remove("hidden");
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
    const acc = getActiveAccount();
    const pet = getActivePet();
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

function renderBattleModal() {
  if (!activeBattle) return;
  const pet = getActivePet();
  const modal = document.getElementById("modal-battle");
  const playerBox = modal.querySelector(".battle-player-box");
  const enemyBox = modal.querySelector(".battle-enemy-box");

  const pPct = Math.max(0, Math.min(100, (activeBattle.playerHp / activeBattle.playerMaxHp) * 100));
  const ePct = Math.max(0, Math.min(100, (activeBattle.enemyHp / activeBattle.enemyMaxHp) * 100));
  const shieldLabel = activeBattle.playerShield > 0 ? ` • 🛡️ ${activeBattle.playerShield}` : "";

  playerBox.innerHTML = `
    <div id="battle-player-sprite" class="battle-sprite">${renderArtHtml(pet.art, pet.name)}</div>
    <div>
      <h3>${pet.name}</h3>
      <p>Lvl ${pet.level} • ${pet.role || "Companion"}${shieldLabel}</p>
      <div class="hp-bar-wrap"><div class="hp-bar player-hp" style="width:${pPct}%"></div></div>
      <small>HP: ${Math.max(0, activeBattle.playerHp)} / ${activeBattle.playerMaxHp}</small>
    </div>
  `;

  enemyBox.innerHTML = `
    <div id="battle-enemy-sprite" class="battle-sprite">${renderArtHtml(activeBattle.enemyArt, activeBattle.enemyName)}</div>
    <div>
      <h3>${activeBattle.enemyName}</h3>
      <p>Wild • ${activeBattle.enemyRole}</p>
      <div class="hp-bar-wrap"><div class="hp-bar enemy-hp" style="width:${ePct}%"></div></div>
      <small>HP: ${Math.max(0, activeBattle.enemyHp)} / ${activeBattle.enemyMaxHp}</small>
    </div>
  `;

  document.getElementById("battle-log").textContent = activeBattle.log;

  const actionsEl = document.getElementById("battle-actions");
  const disabledAttr = activeBattle.busy ? "disabled" : "";
  actionsEl.innerHTML = `
    <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('attack', false)">⚔️ Attack</button>
    <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('heavy', false)">💥 Heavy Strike (15 Coins)</button>
    <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('heal', false)">💚 Pet Heal (15 Coins)</button>
    <button class="btn-action" ${disabledAttr} onclick="playerBattleAction('shield', false)">🛡️ Guard (10 Coins)</button>
    <button class="btn-small" ${disabledAttr} onclick="playerBattleAction('capture', false)">🔮 Capture</button>
    <button class="btn-small" onclick="toggleAutoAi()">🤖 Auto AI: ${autoAiEnabled ? "ON" : "OFF"}</button>
  `;
}

window.playerBattleAction = function(type, isAi = false) {
  if (!activeBattle || activeBattle.busy) return;
  clearAiTimer();

  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();
  const prefix = isAi ? "🤖 AI " : "";

  const playerSprite = document.getElementById("battle-player-sprite");
  const enemySprite = document.getElementById("battle-enemy-sprite");

  if (type === "capture") {
    activeBattle.busy = true;
    renderBattleModal();
    triggerCombatAnimation(document.getElementById("battle-player-sprite"), "anim-lunge-player", "🔮", "shield");

    const hpFactor = 1 - activeBattle.enemyHp / activeBattle.enemyMaxHp;
    const chance = Math.min(0.9, 0.35 + hpFactor * 0.5);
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
      activeBattle.log = `🎉 Captured ${activeBattle.enemyName}! Added to your Pet Sanctuary.`;
      saveState();
      renderHUD();
      finishBattleAfterDelay(true);
      return;
    } else {
      activeBattle.log = `${activeBattle.enemyName} broke free!`;
      renderBattleModal();
    }
  } else if (type === "heal") {
    if (acc.coins < 15) {
      if (isAi) {
        return window.playerBattleAction("attack", true);
      }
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
      if (isAi) {
        return window.playerBattleAction("attack", true);
      }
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
      if (isAi) {
        return window.playerBattleAction("attack", true);
      }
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

  renderHUD();
  saveState();

  if (activeBattle.enemyHp <= 0) {
    const coinReward = 25 + char.level * 5;
    const xpReward = 35 + char.level * 10;
    acc.coins += coinReward;
    grantXp(xpReward);
    activeBattle.log += ` Victory! Earned +${coinReward} Pet Coins & +${xpReward} XP!`;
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

    renderHUD();
    saveState();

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
  setTimeout(() => {
    document.getElementById("modal-battle").classList.add("hidden");
    activeBattle = null;
    if (typeof buildThemeWorld === "function") {
      buildThemeWorld();
    }
  }, won ? 1300 : 1200);
}

window.fleeBattle = function() {
  clearAiTimer();
  activeBattle = null;
  document.getElementById("modal-battle").classList.add("hidden");
};
