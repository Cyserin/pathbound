// Pathbound Turn-Based Pet Combat
// Pet stats, talents and class bonuses drive the numbers. Abilities use cooldowns
// (not coins), and Auto AI is OFF by default so the kids play their own turns.

let activeBattle = null;
let autoAiEnabled = false;
let aiTurnTimer = null;

const CAPTURE_HP_THRESHOLD = 0.5;
const COOLDOWNS = { heavy: 3, heal: 3, guard: 2 };

function clearAiTimer() {
  if (aiTurnTimer) { clearTimeout(aiTurnTimer); aiTurnTimer = null; }
}

function safeArtHtml(art, label, species) {
  if (typeof window.renderArtHtml === "function") return window.renderArtHtml(art, label, species);
  return `<span>${escapeHtml(art || "🐾")}</span>`;
}

function rank(obj, id) { return (obj.talents && obj.talents[id]) || 0; }

// All combat numbers for the player's side come from here.
function computePlayerCombatStats(char, pet) {
  const bmClass = char.charClass === "Beastmaster" ? 1.15 : 1;
  const bond = 1 + 0.10 * rank(char, "bm_bond");
  const hpMult = bmClass * bond * (1 + 0.20 * rank(pet, "tk_armor"));
  const atkMult = bmClass * bond * (1 + 0.18 * (rank(pet, "ml_claw") + rank(pet, "rg_blast")));
  const maxHp = Math.round(pet.maxHp * hpMult);
  return {
    maxHp,
    atk: Math.round(pet.atk * atkMult + char.level),
    critChance: 0.05 + 0.25 * rank(pet, "ml_crit"),
    heavyMult: 1.75 * (1 + 0.15 * rank(char, "rn_focus")),
    healAmt: Math.round(maxHp * 0.3 * (1 + 0.20 * rank(pet, "hl_mend"))),
    regen: rank(pet, "hl_regen") ? Math.round(maxHp * 0.1) : 0,
    guardAmt: Math.round(maxHp * 0.3),
    guardReduce: rank(pet, "tk_taunt") ? 0.3 : 0,
    captureBonus: 0.15 * rank(char, "bm_tame") + (char.charClass === "Beastmaster" ? 0.1 : 0)
  };
}

function pickWildCreature(char) {
  let theme = char.theme;
  // Crossover Rift: 30% of encounters pull from the other kid world.
  if (appState.crossoverActive && Math.random() < 0.3) {
    const others = Object.keys(GAME_DATA.themes).filter(t => t !== theme && !GAME_DATA.themes[t].gmOnly);
    if (others.length) theme = others[Math.floor(Math.random() * others.length)];
  }
  const pool = (GAME_DATA.themes[theme] || GAME_DATA.themes.fablewood).wildPool;
  return { ...pool[Math.floor(Math.random() * pool.length)], originTheme: theme };
}

window.startWildBattle = function (zoneLabel, forcedTemplate, forcedLevel, opts = {}) {
  clearAiTimer();
  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();
  if (!acc || !char || !pet) return;

  const template = forcedTemplate ? { ...forcedTemplate } : pickWildCreature(char);
  const isNewSpecies = !acc.seenCreatures.includes(template.species) && !acc.pets.some(p => p.species === template.species);
  if (!acc.seenCreatures.includes(template.species)) acc.seenCreatures.push(template.species);

  const enemyLevel = forcedLevel || Math.max(1, pet.level + Math.floor(Math.random() * 3) - 1);
  const base = petStatsForLevel(template.role, enemyLevel);
  // Guardians (zone bosses): much tougher, can't be captured, and get angry at half HP.
  const boss = Boolean(opts.boss);
  const enemyMaxHp = Math.round(base.maxHp * (boss ? 2.4 : 0.8));
  const player = computePlayerCombatStats(char, pet);

  activeBattle = {
    zoneLabel,
    template,
    enemyName: template.species,
    enemyArt: template.art,
    enemyRole: template.role,
    enemyLevel,
    isNewSpecies,
    enemyMaxHp,
    enemyHp: enemyMaxHp,
    enemyAtk: Math.max(3, Math.round(base.atk * (boss ? 0.82 : 0.7))),
    boss,
    enraged: false,
    player,
    playerMaxHp: player.maxHp,
    playerHp: player.maxHp,
    playerShield: 0,
    guardTurns: 0,
    cds: { heavy: 0, heal: 0, guard: 0 },
    busy: false,
    over: false,
    log: boss
      ? `👑 The Guardian ${template.species} (Lvl ${enemyLevel}) rises to face you! Guardians can't be captured — use Heavy Strike, Heal and Guard wisely!`
      : `${isNewSpecies ? "✨ NEW SPECIES! " : ""}A wild Lvl ${enemyLevel} ${template.species} appeared in ${zoneLabel}! Weaken it below 50% HP to try a capture.`
  };

  saveState();
  document.getElementById("battle-title").textContent = boss ? zoneLabel : `⚔️ ${zoneLabel}`;
  document.getElementById("modal-battle").classList.toggle("boss-battle", boss);
  document.getElementById("modal-battle").classList.remove("hidden");
  renderBattleModal();
  if (window.BattleStage) BattleStage.open(pet, template, { boss });
  scheduleAutonomousTurn();
};

function chooseAutonomousMove(b) {
  const hpRatio = b.playerHp / b.playerMaxHp;
  const enemyRatio = b.enemyHp / b.enemyMaxHp;
  if (hpRatio < 0.45 && b.cds.heal === 0) return "heal";
  if (b.playerShield <= 0 && b.cds.guard === 0 && enemyRatio > 0.5) return "guard";
  if (b.cds.heavy === 0) return "heavy";
  return "attack";
}

function scheduleAutonomousTurn() {
  clearAiTimer();
  const b = activeBattle;
  if (!b || !autoAiEnabled || b.busy || b.over) return;
  aiTurnTimer = setTimeout(() => {
    if (activeBattle && autoAiEnabled && !activeBattle.busy && !activeBattle.over) {
      window.playerBattleAction(chooseAutonomousMove(activeBattle), true);
    }
  }, 800);
}

window.toggleAutoAi = function () {
  autoAiEnabled = !autoAiEnabled;
  renderBattleModal();
  if (autoAiEnabled) scheduleAutonomousTurn(); else clearAiTimer();
};

window.buyCaptureOrbInBattle = function () {
  const acc = getActiveAccount();
  if (!acc || !activeBattle) return;
  if (acc.coins < 25) {
    activeBattle.log = "Need 25 Pet Coins to buy a Capture Orb.";
  } else {
    acc.coins -= 25;
    acc.captureOrbs += 1;
    activeBattle.log = `Bought 1 Capture Orb! You now have ${acc.captureOrbs}.`;
    saveState();
  }
  renderBattleModal();
};

function cdLabel(b, key, text) {
  return b.cds[key] > 0 ? `${text} (${b.cds[key]})` : text;
}

function renderBattleModal() {
  const b = activeBattle;
  if (!b) return;
  const acc = getActiveAccount();
  const pet = getActivePet();
  const modal = document.getElementById("modal-battle");

  const pPct = Math.max(0, Math.min(100, (b.playerHp / b.playerMaxHp) * 100));
  const ePct = Math.max(0, Math.min(100, (b.enemyHp / b.enemyMaxHp) * 100));
  const shieldLabel = b.playerShield > 0 ? ` • 🛡️ ${b.playerShield}` : "";
  const speciesTag = b.isNewSpecies ? " • ✨ New Species" : "";

  modal.querySelector(".battle-player-box").innerHTML = `
    <div id="battle-player-sprite" class="battle-sprite">${safeArtHtml(pet.art, pet.name, pet.species)}</div>
    <div>
      <h3>${escapeHtml(pet.name)}</h3>
      <p>Lvl ${pet.level} • ${pet.role} • ⚔️ ${b.player.atk}${shieldLabel}</p>
      <div class="hp-bar-wrap"><div class="hp-bar player-hp" style="width:${pPct}%"></div></div>
      <small>HP: ${Math.max(0, b.playerHp)} / ${b.playerMaxHp} • 🔮 Orbs: ${acc.captureOrbs}</small>
    </div>`;

  modal.querySelector(".battle-enemy-box").innerHTML = `
    <div id="battle-enemy-sprite" class="battle-sprite">${safeArtHtml(b.enemyArt, b.enemyName, b.template.species)}</div>
    <div>
      <h3>${escapeHtml(b.enemyName)}</h3>
      <p>${b.boss ? `👑 Guardian Lvl ${b.enemyLevel}${b.enraged ? " • 😡 Enraged" : ""}` : `Wild Lvl ${b.enemyLevel}`} • ${b.enemyRole}${b.boss ? "" : speciesTag}</p>
      <div class="hp-bar-wrap"><div class="hp-bar enemy-hp" style="width:${ePct}%"></div></div>
      <small>HP: ${Math.max(0, b.enemyHp)} / ${b.enemyMaxHp}</small>
    </div>`;

  document.getElementById("battle-log").textContent = b.log;

  const off = b.busy || b.over || autoAiEnabled;
  const dis = cond => (off || cond) ? "disabled" : "";
  const canCapture = !b.boss && b.enemyHp / b.enemyMaxHp <= CAPTURE_HP_THRESHOLD;
  document.getElementById("battle-actions").innerHTML = `
    <button class="btn-action" ${dis(false)} onclick="playerBattleAction('attack')">⚔️ Attack</button>
    <button class="btn-action" ${dis(b.cds.heavy > 0)} onclick="playerBattleAction('heavy')">💥 ${cdLabel(b, "heavy", "Heavy Strike")}</button>
    <button class="btn-action" ${dis(b.cds.heal > 0)} onclick="playerBattleAction('heal')">💚 ${cdLabel(b, "heal", "Heal")}</button>
    <button class="btn-action" ${dis(b.cds.guard > 0)} onclick="playerBattleAction('guard')">🛡️ ${cdLabel(b, "guard", "Guard")}</button>
    ${b.boss ? `<button class="btn-action" disabled>👑 Can't capture Guardians</button>` : `<button class="btn-action" ${dis(!canCapture)} onclick="playerBattleAction('capture')">🔮 Capture (${acc.captureOrbs})</button>
    <button class="btn-small" ${b.over ? "disabled" : ""} onclick="buyCaptureOrbInBattle()">+Orb (25c)</button>`}
    <button class="btn-small" ${b.over ? "disabled" : ""} onclick="toggleAutoAi()">🤖 Auto: ${autoAiEnabled ? "ON" : "OFF"}</button>
  `;
}

function triggerCombatAnimation(targetEl, animClass, popupText, popupType) {
  if (!targetEl) return;
  if (window.BattleStage) BattleStage.react(targetEl.id, animClass, popupText);
  targetEl.classList.remove("anim-lunge-player", "anim-lunge-enemy", "anim-hit", "anim-heal", "anim-shield");
  void targetEl.offsetWidth;
  targetEl.classList.add(animClass);
  setTimeout(() => targetEl.classList.remove(animClass), 480);
  if (popupText) {
    const floatEl = document.createElement("span");
    floatEl.className = `combat-float-text ${popupType || "damage"}`;
    floatEl.textContent = popupText;
    targetEl.appendChild(floatEl);
    setTimeout(() => floatEl.remove(), 880);
  }
}

const playerSprite = () => document.getElementById("battle-player-sprite");
const enemySprite = () => document.getElementById("battle-enemy-sprite");

window.playerBattleAction = function (type, isAi = false) {
  const b = activeBattle;
  if (!b || b.busy || b.over) return;
  if (!isAi && autoAiEnabled) return;
  clearAiTimer();

  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();
  const prefix = isAi ? "🤖 " : "";
  const p = b.player;

  if (type === "capture") {
    if (b.boss) { b.log = "Guardians can't be captured — defeat it instead!"; return renderBattleModal(); }
    const hpRatio = b.enemyHp / b.enemyMaxHp;
    if (hpRatio > CAPTURE_HP_THRESHOLD) {
      b.log = `${b.enemyName} is too strong to capture (${Math.ceil(hpRatio * 100)}% HP). Get it to 50% or less!`;
      return renderBattleModal();
    }
    if (acc.captureOrbs <= 0) {
      b.log = "You need a Capture Orb! Buy one (+Orb) or find them at Orb Shrines.";
      return renderBattleModal();
    }
    acc.captureOrbs -= 1;
    b.busy = true;
    triggerCombatAnimation(playerSprite(), "anim-lunge-player", "🔮", "shield");
    const chance = Math.min(0.95, 0.45 + (1 - hpRatio) * 0.45 + (b.isNewSpecies ? 0.12 : 0) + p.captureBonus);
    if (Math.random() < chance) {
      const captured = createPet(b.template, acc.id, b.enemyLevel);
      acc.pets.push(captured);
      b.over = true;
      const reward = Progression.battleVictory(acc, { name: b.enemyName, level: b.enemyLevel });
      b.log = `🎉 Captured ${b.enemyName}! It joined your Pet Sanctuary. +${reward.coins} coins, +${reward.xp} XP.`;
      renderBattleModal();
      return finishBattleAfterDelay("captured");
    }
    b.log = `The ${b.enemyName} broke free from the orb!`;
    setTimeout(() => { if (window.BattleStage) BattleStage.breakFree(); }, 900);
    saveState();
    renderBattleModal();
    return enemyTurn(pet);
  }

  b.busy = true;
  if (type === "heal") {
    if (b.cds.heal > 0) { b.busy = false; return; }
    const before = b.playerHp;
    b.playerHp = Math.min(b.playerMaxHp, b.playerHp + p.healAmt);
    b.cds.heal = COOLDOWNS.heal;
    b.log = `${prefix}${pet.name} healed for +${b.playerHp - before} HP!`;
    renderBattleModal();
    triggerCombatAnimation(playerSprite(), "anim-heal", `+${b.playerHp - before}`, "heal");
  } else if (type === "guard") {
    if (b.cds.guard > 0) { b.busy = false; return; }
    b.playerShield += p.guardAmt;
    b.guardTurns = 2;
    b.cds.guard = COOLDOWNS.guard;
    b.log = `${prefix}${pet.name} raised a barrier for ${p.guardAmt} Shield!`;
    renderBattleModal();
    triggerCombatAnimation(playerSprite(), "anim-shield", `+${p.guardAmt} 🛡️`, "shield");
  } else {
    const heavy = type === "heavy";
    if (heavy && b.cds.heavy > 0) { b.busy = false; return; }
    if (heavy) b.cds.heavy = COOLDOWNS.heavy;
    const crit = Math.random() < p.critChance;
    let dmg = Math.round(p.atk * (0.9 + Math.random() * 0.2) * (heavy ? p.heavyMult : 1) * (crit ? 1.5 : 1));
    b.enemyHp -= dmg;
    b.log = `${prefix}${pet.name} used ${heavy ? "Heavy Strike" : "Attack"} for ${dmg} damage${crit ? " — CRITICAL HIT!" : "!"}`;
    renderBattleModal();
    triggerCombatAnimation(playerSprite(), "anim-lunge-player", `-${dmg}${crit || heavy ? "!" : ""}`, crit || heavy ? "crit" : "damage");
    setTimeout(() => triggerCombatAnimation(enemySprite(), "anim-hit", null, null), 120);
  }

  if (b.enemyHp <= 0) {
    b.over = true;
    const reward = Progression.battleVictory(acc, { name: b.enemyName, level: b.enemyLevel });
    b.log += b.boss ? ` 👑 The Guardian is defeated! +${reward.coins} Pet Coins & +${reward.xp} XP!` : ` Victory! +${reward.coins} Pet Coins & +${reward.xp} XP!`;
    renderBattleModal();
    return finishBattleAfterDelay("won");
  }
  enemyTurn(pet);
};

function enemyTurn(pet) {
  setTimeout(() => {
    const b = activeBattle;
    if (!b || b.over) return;
    const p = b.player;
    triggerCombatAnimation(enemySprite(), "anim-lunge-enemy", null, null);

    let incoming = Math.round(b.enemyAtk * (0.85 + Math.random() * 0.3));
    if (b.guardTurns > 0 && p.guardReduce) incoming = Math.round(incoming * (1 - p.guardReduce));
    let absorbed = 0;
    if (b.playerShield > 0) {
      absorbed = Math.min(b.playerShield, incoming);
      b.playerShield -= absorbed;
      incoming -= absorbed;
    }
    b.playerHp -= incoming;
    b.log += ` ${b.enemyName} hits for ${incoming}${absorbed ? ` (${absorbed} blocked)` : ""}.`;

    if (p.regen && b.playerHp > 0) {
      b.playerHp = Math.min(b.playerMaxHp, b.playerHp + p.regen);
      b.log += ` Renewing Aura +${p.regen} HP.`;
    }

    Object.keys(b.cds).forEach(k => { if (b.cds[k] > 0) b.cds[k] -= 1; });
    if (b.guardTurns > 0) b.guardTurns -= 1;
    b.busy = false;

    if (incoming > 0) triggerCombatAnimation(playerSprite(), "anim-hit", `-${incoming}`, "damage");
    else if (absorbed > 0) triggerCombatAnimation(playerSprite(), "anim-shield", "BLOCKED", "shield");

    if (b.boss && !b.enraged && b.enemyHp > 0 && b.enemyHp / b.enemyMaxHp <= 0.5) {
      b.enraged = true;
      b.enemyAtk = Math.round(b.enemyAtk * 1.25);
      b.log += ` 😡 ${b.enemyName} is ENRAGED — its attacks get stronger!`;
    }

    if (b.playerHp <= 0) {
      b.over = true;
      b.log += b.boss
        ? ` ${pet.name} is worn out. Level up, train talents, and challenge the Guardian again!`
        : ` ${pet.name} is worn out and retreats to rest. Try again soon!`;
      renderBattleModal();
      return finishBattleAfterDelay("lost");
    }
    renderBattleModal();
    scheduleAutonomousTurn();
  }, 560);
}

function finishBattleAfterDelay(outcome) {
  clearAiTimer();
  if (window.BattleStage) BattleStage.end(outcome);
  setTimeout(() => {
    if (window.BattleStage) BattleStage.close();
    document.getElementById("modal-battle").classList.add("hidden");
    activeBattle = null;
    if (window.onWildBattleEnded) window.onWildBattleEnded(outcome);
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  }, 1800);
}

window.fleeBattle = function () {
  clearAiTimer();
  if (window.BattleStage) BattleStage.close();
  activeBattle = null;
  document.getElementById("modal-battle").classList.add("hidden");
  if (window.onWildBattleEnded) window.onWildBattleEnded("fled");
};

document.getElementById("btn-battle-run").addEventListener("click", e => {
  e.preventDefault();
  window.fleeBattle();
});
