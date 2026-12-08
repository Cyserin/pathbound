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
// Phase 5: pet bonuses come from the SHARED role talents (× this pet's attunement)
// plus the pet's species trait — see js/petmastery.js.
// ctx = { spire } (Phase 8: some weekly Spire events only work inside the Spire).
function computePlayerCombatStats(char, pet, acc, ctx = {}) {
  const fx = window.PetMastery ? PetMastery.effectsFor(acc || getActiveAccount(), pet, ctx) : {};
  const v = k => fx[k] || 0;
  const bmClass = char.charClass === "Beastmaster" ? 1.15 : 1;
  const bond = 1 + 0.10 * rank(char, "bm_bond");
  const maxHp = Math.round(pet.maxHp * bmClass * bond * (1 + v("hpPct")));
  return {
    maxHp,
    atk: Math.round(pet.atk * bmClass * bond * (1 + v("atkPct")) + char.level),
    critChance: Math.min(0.6, 0.05 + v("critPct")),
    heavyMult: 1.75 * (1 + 0.15 * rank(char, "rn_focus")) * (1 + v("heavyPct")),
    healAmt: Math.round(maxHp * 0.3 * (1 + v("healPct"))),
    healCd: Math.max(1, COOLDOWNS.heal - Math.round(v("healCd"))),
    regen: Math.round(maxHp * v("regenPct")),
    guardAmt: Math.round(maxHp * 0.3 * (1 + v("guardPct"))),
    guardReduce: Math.min(0.6, v("guardReduce")),
    dmgTaken: Math.max(0.5, 1 + v("dmgTakenPct")),
    dodge: Math.min(0.35, v("dodge")),
    reflect: Math.min(0.5, v("reflectPct")),
    lifesteal: Math.min(0.5, v("lifesteal")),
    firstStrike: v("firstStrike"),
    execute: v("executePct"),
    doubleHit: Math.min(0.5, v("doubleHit")),
    lastStand: v("lastStand") > 0,
    captureBonus: 0.15 * rank(char, "bm_tame") + (char.charClass === "Beastmaster" ? 0.1 : 0) + v("captureBonus")
  };
}

function traitChip(species, role) {
  if (!window.PetMastery) return "";
  const t = PetMastery.traitFor(species, role);
  return `<span class="trait-chip" title="${escapeHtml(t.desc)}">${t.icon} ${escapeHtml(t.name)}</span>`;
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

  const enemyLevel = forcedLevel || (window.Balance ? Balance.wildLevel(null, pet.level) : Math.max(1, pet.level + Math.floor(Math.random() * 3) - 1));
  // Phase 9: what this fight was, for Journey steps, Bounties and the Creature Journal.
  window.lastBattleInfo = {
    species: template.species, level: enemyLevel, petLevel: pet.level,
    elite: !opts.boss && Boolean(opts.elite), boss: Boolean(opts.boss), spire: Boolean(opts.spire),
    zoneId: typeof currentZone !== "undefined" && currentZone ? currentZone.id : null
  };
  const base = petStatsForLevel(template.role, enemyLevel);
  // Guardians (zone bosses): much tougher, can't be captured, and get angry at half HP.
  const boss = Boolean(opts.boss);
  // Elite wilds (Phase 6): rare, above the zone's level, tougher, better rewards.
  const elite = !boss && Boolean(opts.elite);
  // Mythic Spire (Phase 7): Champions use Elite stats, Wardens use Guardian stats; neither can be captured.
  const spire = opts.spire || null;
  // Wild creatures and Guardians use their species trait too.
  const efx = window.PetMastery ? PetMastery.enemyEffects(template) : {};
  const ev = k => efx[k] || 0;
  const es = window.Balance
    ? Balance.enemyStats(base, enemyLevel, efx, { boss, elite })
    : { maxHp: Math.round(base.maxHp * (boss ? 2.4 : 0.8) * (1 + ev("hpPct"))), atk: Math.max(3, Math.round(base.atk * (boss ? 0.82 : 0.7) * (1 + ev("atkPct")))) };
  const enemyMaxHp = es.maxHp;
  const player = computePlayerCombatStats(char, pet, acc, { spire: Boolean(spire) });
  // Phase 8 weekly event "Warden's Wrath": Spire Wardens enrage earlier.
  const enrageAt = spire && spire.warden && window.Spire && Spire.weekly().id === "wrath" ? 0.6 : 0.5;
  const conInfo = window.Balance ? Balance.con(enemyLevel, pet.level, boss ? "boss" : elite ? "elite" : "wild") : null;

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
    enemyAtk: es.atk,
    elite,
    con: conInfo,
    rematch: Boolean(opts.rematch),
    spire,
    enemyFx: {
      dodge: Math.min(0.3, ev("dodge")),
      reflect: Math.min(0.3, ev("reflectPct")),
      regen: Math.round(enemyMaxHp * ev("regenPct")),
      dmgTaken: Math.max(0.6, 1 + ev("dmgTakenPct"))
    },
    firstHitDone: false,
    lastStandUsed: false,
    boss,
    enraged: false,
    enrageAt,
    player,
    playerMaxHp: player.maxHp,
    playerHp: player.maxHp,
    playerShield: 0,
    guardTurns: 0,
    cds: { heavy: 0, heal: 0, guard: 0 },
    busy: false,
    over: false,
    log: spire
      ? `🗼 ${spire.echo ? `Echo of Floor ${spire.floor}` : `Floor ${spire.floor}`}: ${spire.warden ? `the Warden ${template.species}` : `the Champion ${template.species}`} (Lvl ${enemyLevel}) blocks the way up!${spire.warden ? ` Wardens get ENRAGED at ${Math.round(enrageAt * 100)}% HP.` : ""} Spire foes can't be captured — win to climb!`
      : boss
      ? `👑 The Guardian ${template.species} (Lvl ${enemyLevel}) rises to face you!${opts.rematch && enemyLevel > (opts.baseLevel || enemyLevel) ? " It has grown stronger to match your pet!" : ""} Guardians can't be captured — use Heavy Strike, Heal and Guard wisely!`
      : `${isNewSpecies ? "✨ NEW SPECIES! " : ""}${elite ? "⭐ An ELITE " : "A wild "}Lvl ${enemyLevel} ${template.species} appeared in ${zoneLabel}!${elite ? " Elites hit hard but drop extra loot." : ""} Weaken it below 50% HP to try a capture.`
  };

  saveState();
  document.getElementById("battle-title").textContent = boss ? zoneLabel : `⚔️ ${zoneLabel}`;
  document.getElementById("modal-battle").classList.toggle("boss-battle", boss || Boolean(spire));
  document.getElementById("modal-battle").classList.remove("hidden");
  if (window.Gfx) Gfx.battleIn(spire ? "boss" : boss ? "boss" : elite ? "elite" : "wild"); // Phase 14
  renderBattleModal();
  if (window.BattleStage) BattleStage.open(pet, template, { boss });
  // Phase 11: first-time battle coach (how to battle / Guardians / Elites).
  if (window.Tips) Tips.onBattleStart(activeBattle);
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
      <h3>${escapeHtml(pet.name)}${window.Ascension && Ascension.rankOf(pet) ? ` <span class="asc-mark" title="Ascended: ${Ascension.info(pet).name}">${Ascension.stars(pet)}</span>` : ""}</h3>
      <p>Lvl ${pet.level} • ${pet.role} • ⚔️ ${b.player.atk}${shieldLabel}</p>
      <p class="battle-traits">${traitChip(pet.species, pet.role)}${typeof pet.attune === "number" ? `<span class="trait-chip attune-chip" title="How strongly ${escapeHtml(pet.name)} uses your ${pet.role} talents">🔗 ${pet.attune}%</span>` : ""}</p>
      <div class="hp-bar-wrap"><div class="hp-bar player-hp" style="width:${pPct}%"></div></div>
      <small>HP: ${Math.max(0, b.playerHp)} / ${b.playerMaxHp} • 🔮 Orbs: ${acc.captureOrbs}</small>
    </div>`;

  modal.querySelector(".battle-enemy-box").innerHTML = `
    <div id="battle-enemy-sprite" class="battle-sprite">${safeArtHtml(b.enemyArt, b.enemyName, b.template.species)}</div>
    <div>
      <h3>${escapeHtml(b.enemyName)}</h3>
      <p>${b.spire ? `🗼 ${b.spire.warden ? "Warden" : "Champion"} Lvl ${b.enemyLevel}${b.enraged ? " • 😡 Enraged" : ""}` : b.boss ? `👑 Guardian Lvl ${b.enemyLevel}${b.enraged ? " • 😡 Enraged" : ""}` : `${b.elite ? "⭐ Elite" : "Wild"} Lvl ${b.enemyLevel}`} • ${b.enemyRole}${b.boss ? "" : speciesTag}</p>
      <p class="battle-traits">${traitChip(b.template.species, b.template.role)}${b.con && window.Balance ? Balance.conHtml(b.con) : ""}</p>
      <div class="hp-bar-wrap"><div class="hp-bar enemy-hp" style="width:${ePct}%"></div></div>
      <small>HP: ${Math.max(0, b.enemyHp)} / ${b.enemyMaxHp}</small>
    </div>`;

  document.getElementById("battle-log").textContent = b.log;

  const off = b.busy || b.over || autoAiEnabled;
  const dis = cond => (off || cond) ? "disabled" : "";
  const canCapture = !b.boss && !b.spire && b.enemyHp / b.enemyMaxHp <= CAPTURE_HP_THRESHOLD;
  document.getElementById("battle-actions").innerHTML = `
    <button class="btn-action" ${dis(false)} data-act="attack" onclick="playerBattleAction('attack')">⚔️ Attack</button>
    <button class="btn-action" ${dis(b.cds.heavy > 0)} data-act="heavy" onclick="playerBattleAction('heavy')">💥 ${cdLabel(b, "heavy", "Heavy Strike")}</button>
    <button class="btn-action" ${dis(b.cds.heal > 0)} data-act="heal" onclick="playerBattleAction('heal')">💚 ${cdLabel(b, "heal", "Heal")}</button>
    <button class="btn-action" ${dis(b.cds.guard > 0)} data-act="guard" onclick="playerBattleAction('guard')">🛡️ ${cdLabel(b, "guard", "Guard")}</button>
    ${b.spire ? `<button class="btn-action" disabled>🗼 Spire foes can't be captured</button>` : b.boss ? `<button class="btn-action" disabled>👑 Can't capture Guardians</button>` : `<button class="btn-action" ${dis(!canCapture)} data-act="capture" onclick="playerBattleAction('capture')">🔮 Capture (${acc.captureOrbs})</button>
    <button class="btn-small" ${b.over ? "disabled" : ""} onclick="buyCaptureOrbInBattle()">+Orb (25c)</button>`}
    <button class="btn-small" ${b.over ? "disabled" : ""} onclick="toggleAutoAi()">🤖 Auto: ${autoAiEnabled ? "ON" : "OFF"}</button>
  `;
  if (window.Tips) Tips.decorate(b);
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
    if (b.boss || b.spire) { b.log = `${b.spire ? "Spire foes" : "Guardians"} can't be captured — defeat it instead!`; return renderBattleModal(); }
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
    const chance = Math.min(0.95, 0.45 + (1 - hpRatio) * 0.45 + (b.isNewSpecies ? 0.12 : 0) + p.captureBonus - (b.elite ? 0.15 : 0));
    if (Math.random() < chance) {
      const captured = createPet(b.template, acc.id, b.enemyLevel);
      acc.pets.push(captured);
      b.over = true;
      const reward = Progression.battleVictory(acc, { name: b.enemyName, level: b.enemyLevel, boss: false, elite: b.elite });
      b.log = `🎉 Captured ${b.enemyName}! It joined your Pet Sanctuary. +${reward.coins} coins, +${reward.xp} XP.${reward.note ? ` ${reward.note}` : ""}`;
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
    b.cds.heal = p.healCd || COOLDOWNS.heal;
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
    const ef = b.enemyFx || {};
    const moveName = heavy ? "Heavy Strike" : "Attack";
    if (ef.dodge && Math.random() < ef.dodge) {
      b.log = `${prefix}${pet.name} used ${moveName} — but ${b.enemyName} dodged it!`;
      renderBattleModal();
      triggerCombatAnimation(playerSprite(), "anim-lunge-player", "MISS", "damage");
    } else {
      const crit = Math.random() < p.critChance;
      let mult = (heavy ? p.heavyMult : 1) * (crit ? 1.5 : 1) * (ef.dmgTaken || 1);
      const notes = [];
      if (!b.firstHitDone && p.firstStrike) { mult *= 1 + p.firstStrike; notes.push("Opening hit"); }
      if (p.execute && b.enemyHp / b.enemyMaxHp < 0.3) { mult *= 1 + p.execute; notes.push("Finisher"); }
      b.firstHitDone = true;
      let dmg = Math.max(1, Math.round(p.atk * (0.9 + Math.random() * 0.2) * mult));
      let extra = 0;
      if (p.doubleHit && Math.random() < p.doubleHit) {
        extra = Math.max(1, Math.round(dmg * 0.6));
        notes.push(`hit twice +${extra}`);
      }
      b.enemyHp -= dmg + extra;
      b.log = `${prefix}${pet.name} used ${moveName} for ${dmg + extra} damage${crit ? " — CRITICAL HIT!" : "!"}${notes.length ? ` (${notes.join(", ")})` : ""}`;
      if (p.lifesteal) {
        const before = b.playerHp;
        b.playerHp = Math.min(b.playerMaxHp, b.playerHp + Math.round((dmg + extra) * p.lifesteal));
        if (b.playerHp > before) b.log += ` Drained +${b.playerHp - before} HP.`;
      }
      if (ef.reflect && b.enemyHp > 0) {
        const back = Math.round((dmg + extra) * ef.reflect);
        if (back > 0) {
          b.playerHp = Math.max(1, b.playerHp - back);
          b.log += ` ${b.enemyName}'s spikes bounce ${back} back!`;
        }
      }
      renderBattleModal();
      triggerCombatAnimation(playerSprite(), "anim-lunge-player", `-${dmg + extra}${crit || heavy || extra ? "!" : ""}`, crit || heavy || extra ? "crit" : "damage");
      setTimeout(() => triggerCombatAnimation(enemySprite(), "anim-hit", null, null), 120);
    }
  }

  if (b.enemyHp <= 0) return winBattle(b, acc);
  enemyTurn(pet);
};

function winBattle(b, acc) {
  b.over = true;
  const reward = Progression.battleVictory(acc, { name: b.enemyName, level: b.enemyLevel, boss: b.boss, elite: b.elite });
  b.log += b.spire ? ` 🗼 ${b.spire.echo ? `Echo of Floor ${b.spire.floor} won` : `Floor ${b.spire.floor} cleared`}! +${reward.coins} Pet Coins & +${reward.xp} XP!` : b.boss ? ` 👑 The Guardian is defeated! +${reward.coins} Pet Coins & +${reward.xp} XP!` : ` Victory! +${reward.coins} Pet Coins & +${reward.xp} XP!`;
  if (reward.note) b.log += ` ${reward.note}`;
  renderBattleModal();
  finishBattleAfterDelay("won");
}

function enemyTurn(pet) {
  setTimeout(() => {
    const b = activeBattle;
    if (!b || b.over) return;
    const p = b.player;
    triggerCombatAnimation(enemySprite(), "anim-lunge-enemy", null, null);

    const dodged = p.dodge && Math.random() < p.dodge;
    let incoming = dodged ? 0 : Math.round(b.enemyAtk * (0.85 + Math.random() * 0.3) * (p.dmgTaken || 1));
    if (b.guardTurns > 0 && p.guardReduce) incoming = Math.round(incoming * (1 - p.guardReduce));
    let absorbed = 0;
    if (b.playerShield > 0) {
      absorbed = Math.min(b.playerShield, incoming);
      b.playerShield -= absorbed;
      incoming -= absorbed;
    }
    b.playerHp -= incoming;
    b.log += dodged ? ` ${b.enemyName} attacks — ${pet.name} dodged!` : ` ${b.enemyName} hits for ${incoming}${absorbed ? ` (${absorbed} blocked)` : ""}.`;

    if (p.lastStand && !b.lastStandUsed && b.playerHp <= 0) {
      b.lastStandUsed = true;
      b.playerHp = 1;
      b.log += ` 🏰 LAST STAND! ${pet.name} refuses to fall!`;
    }
    if (p.reflect && !dodged) {
      const back = Math.round((incoming + absorbed) * p.reflect);
      if (back > 0) {
        b.enemyHp -= back;
        b.log += ` Thorns bounce ${back} back!`;
      }
    }
    if (p.regen && b.playerHp > 0) {
      b.playerHp = Math.min(b.playerMaxHp, b.playerHp + p.regen);
      b.log += ` Regen +${p.regen} HP.`;
    }
    const ef = b.enemyFx || {};
    if (ef.regen && b.enemyHp > 0 && b.enemyHp < b.enemyMaxHp) {
      b.enemyHp = Math.min(b.enemyMaxHp, b.enemyHp + ef.regen);
      b.log += ` ${b.enemyName} regenerates +${ef.regen}.`;
    }

    Object.keys(b.cds).forEach(k => { if (b.cds[k] > 0) b.cds[k] -= 1; });
    if (b.guardTurns > 0) b.guardTurns -= 1;
    b.busy = false;

    if (incoming > 0) triggerCombatAnimation(playerSprite(), "anim-hit", `-${incoming}`, "damage");
    else if (dodged) triggerCombatAnimation(playerSprite(), "anim-shield", "DODGE", "shield");
    else if (absorbed > 0) triggerCombatAnimation(playerSprite(), "anim-shield", "BLOCKED", "shield");

    if (b.enemyHp <= 0 && b.playerHp > 0) return winBattle(b, getActiveAccount());

    if (b.boss && !b.enraged && b.enemyHp > 0 && b.enemyHp / b.enemyMaxHp <= (b.enrageAt || 0.5)) {
      b.enraged = true;
      b.enemyAtk = Math.round(b.enemyAtk * (window.Balance ? Balance.BOSS.enrage : 1.25));
      b.log += ` 😡 ${b.enemyName} is ENRAGED — its attacks get stronger!`;
    }

    if (b.playerHp <= 0) {
      b.over = true;
      // Even a loss teaches a little.
      if (window.PetMastery) { PetMastery.addAttune(pet, 4); saveState(); }
      b.log += b.spire
        ? ` ${pet.name} is worn out. The Spire floor holds — level up, tune talents, and climb again!`
        : b.boss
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
    if (window.Gfx) Gfx.battleOut(outcome);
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
  if (window.Gfx) Gfx.battleOut("fled");
  if (window.onWildBattleEnded) window.onWildBattleEnded("fled");
};

document.getElementById("btn-battle-run").addEventListener("click", e => {
  e.preventDefault();
  window.fleeBattle();
});
