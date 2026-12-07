// Pathbound Turn-Based Combat & Wild Capture

let activeBattle = null;

const WILD_POOL = {
  fablewood: [
    { species: "Bramble Sprite", role: "Ranged", art: "🧚" },
    { species: "Grove Badger", role: "Tank", art: "🦡" },
    { species: " Dewdrop Toad", role: "Healer", art: "🐸" }
  ],
  starlight: [
    { species: "Void Crawler", role: "Melee", art: "🪲" },
    { species: "Pulse Drone", role: "Ranged", art: "🛰️" },
    { species: "Shield Slime", role: "Tank", art: "🫧" }
  ],
  citadel: [
    { species: "Runic Construct", role: "Tank", art: "🗿" },
    { species: "Shadow Stalker", role: "Melee", art: "🐈‍⬛" }
  ]
};

function getPetCombatStats(pet, char, acc) {
  const charTalents = char.talents || {};
  const petTalents = pet.talents || {};

  let hp = 60 + pet.level * 12;
  let atk = 12 + pet.level * 4;
  let healPower = 14 + pet.level * 3;
  let critChance = 0.10;
  let damageReduction = 0;

  if (char.charClass === "Beastmaster") {
    hp *= 1.15;
    atk *= 1.15;
  }

  const bondRank = charTalents.bm_bond || 0;
  if (bondRank > 0) {
    const mult = 1 + bondRank * 0.10;
    hp *= mult;
    atk *= mult;
  }

  const armorRank = petTalents.tk_armor || 0;
  if (armorRank > 0) {
    hp *= 1 + armorRank * 0.20;
    damageReduction += armorRank * 0.06;
  }

  const clawRank = petTalents.ml_claw || 0;
  if (clawRank > 0) atk *= 1 + clawRank * 0.18;

  const blastRank = petTalents.rg_blast || 0;
  if (blastRank > 0) atk *= 1 + blastRank * 0.18;

  const mendRank = petTalents.hl_mend || 0;
  if (mendRank > 0) healPower *= 1 + mendRank * 0.20;

  if (petTalents.ml_crit) critChance += 0.25;
  if (petTalents.tk_taunt) damageReduction += 0.20;

  const setCount = (char.equippedSets && char.equippedSets.titan_set) || 0;
  if (setCount >= 2 || (charTalents.tk_set && setCount >= 1)) {
    hp *= 1.20;
  }

  return {
    maxHp: Math.round(hp),
    atk: Math.round(atk),
    healPower: Math.round(healPower),
    critChance: Math.min(0.85, critChance),
    damageReduction: Math.min(0.65, damageReduction),
    hasRegen: Boolean(petTalents.hl_regen)
  };
}

function startWildBattle(zoneLabel = "Wild Zone") {
  if (!currentUserId) return;
  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();

  const poolTheme = appState.crossoverActive && Math.random() < 0.45
    ? (char.theme === "starlight" ? "fablewood" : "starlight")
    : char.theme;

  const candidates = WILD_POOL[poolTheme] || WILD_POOL.fablewood;
  const template = candidates[Math.floor(Math.random() * candidates.length)];
  const enemyLevel = Math.max(1, pet.level + Math.floor(Math.random() * 2) - (pet.level > 1 ? 1 : 0));
  const enemyMaxHp = 45 + enemyLevel * 10;

  const stats = getPetCombatStats(pet, char, acc);

  activeBattle = {
    zoneLabel,
    turn: 1,
    shieldTurns: 0,
    playerHp: stats.maxHp,
    playerStats: stats,
    enemy: {
      name: template.species.trim(),
      role: template.role,
      art: template.art,
      originTheme: poolTheme,
      level: enemyLevel,
      hp: enemyMaxHp,
      maxHp: enemyMaxHp,
      atk: 8 + enemyLevel * 3
    }
  };

  document.getElementById("modal-battle").classList.remove("hidden");
  setBattleLog(`Encountered Lvl ${activeBattle.enemy.level} ${activeBattle.enemy.name} in ${zoneLabel}!`);
  renderBattleUI();
}

function setBattleLog(msg) {
  document.getElementById("battle-log").textContent = msg;
}

function renderBattleUI() {
  if (!activeBattle) return;
  const acc = getActiveAccount();
  const pet = getActivePet();
  const { enemy, playerHp, playerStats } = activeBattle;

  document.getElementById("battle-title").textContent = `⚔️ ${activeBattle.zoneLabel}`;
  document.getElementById("enemy-name").textContent = enemy.name;
  document.getElementById("enemy-meta").textContent = `Lvl ${enemy.level} • ${enemy.role}`;
  document.getElementById("enemy-hp-text").textContent = `HP: ${Math.max(0, enemy.hp)} / ${enemy.maxHp}`;
  document.getElementById("enemy-hp-bar").style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;

  const enemyArtEl = document.getElementById("enemy-art");
  if (enemy.art.includes("/") || enemy.art.endsWith(".png")) {
    enemyArtEl.innerHTML = `<img src="${enemy.art}" alt="${enemy.name}" />`;
  } else {
    enemyArtEl.textContent = enemy.art;
  }

  document.getElementById("player-pet-name").textContent = pet.name;
  document.getElementById("player-pet-meta").textContent = `Lvl ${pet.level} • ${pet.role}`;
  document.getElementById("player-hp-text").textContent = `HP: ${Math.max(0, playerHp)} / ${playerStats.maxHp}`;
  document.getElementById("player-hp-bar").style.width = `${Math.max(0, (playerHp / playerStats.maxHp) * 100)}%`;

  const pArtEl = document.getElementById("player-pet-art");
  if (pet.art.includes("/") || pet.art.endsWith(".png")) {
    pArtEl.innerHTML = `<img src="${pet.art}" alt="${pet.name}" />`;
  } else {
    pArtEl.textContent = pet.art;
  }

  const skillBtn = document.getElementById("btn-battle-skill");
  const skillLabels = {
    Tank: "🛡️ Shield Wall",
    Healer: "💚 Mend Ally",
    Melee: "⚡ Savage Strike",
    Ranged: "🌟 Barrage Shot"
  };
  skillBtn.textContent = skillLabels[pet.role] || "✨ Role Skill";
  skillBtn.disabled = acc.coins < 5;
}

function awardXpAndCoins(baseCoins, baseXp) {
  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();

  let coinMult = 1;
  if (char.charClass === "Merchant") coinMult += 0.25;
  coinMult += (char.talents.mc_greed || 0) * 0.15;
  const merchantSetCount = (char.equippedSets && char.equippedSets.merchant_set) || 0;
  if (merchantSetCount >= 2 || (char.talents.tk_set && merchantSetCount >= 1)) {
    coinMult += 0.20;
  }
  if (Date.now() < acc.lootBoostUntil) coinMult *= 2;

  const coinsEarned = Math.max(5, Math.round(baseCoins * coinMult));
  const xpEarned = Math.max(10, Math.round(baseXp * (Date.now() < acc.lootBoostUntil ? 1.5 : 1)));

  acc.coins += coinsEarned;
  pet.xp += xpEarned;
  char.xp += xpEarned;

  let petLeveled = false;
  while (pet.xp >= pet.level * 100) {
    pet.xp -= pet.level * 100;
    pet.level += 1;
    pet.talentPoints += 1;
    petLeveled = true;
  }

  let charLeveled = false;
  while (char.xp >= char.level * 120) {
    char.xp -= char.level * 120;
    char.level += 1;
    char.talentPoints += 1;
    charLeveled = true;
  }

  saveState();
  return {
    coinsEarned,
    xpEarned,
    levelText: `${petLeveled ? ` ${pet.name} hit Lvl ${pet.level}!` : ""}${charLeveled ? ` ${char.name} hit Lvl ${char.level}!` : ""}`
  };
}

function enemyTurn() {
  if (!activeBattle || activeBattle.enemy.hp <= 0) return;

  const { enemy, playerStats } = activeBattle;
  let incoming = enemy.atk;
  if (activeBattle.shieldTurns > 0) {
    incoming = Math.max(1, Math.round(incoming * 0.45));
    activeBattle.shieldTurns -= 1;
  }
  incoming = Math.max(1, Math.round(incoming * (1 - playerStats.damageReduction)));

  activeBattle.playerHp -= incoming;
  let log = `${enemy.name} hits for ${incoming} damage!`;

  if (playerStats.hasRegen && activeBattle.playerHp > 0) {
    const regenAmt = Math.max(2, Math.round(playerStats.maxHp * 0.10));
    activeBattle.playerHp = Math.min(playerStats.maxHp, activeBattle.playerHp + regenAmt);
    log += ` ${getActivePet().name} regenerates ${regenAmt} HP.`;
  }

  if (activeBattle.playerHp <= 0) {
    activeBattle.playerHp = Math.max(1, Math.round(playerStats.maxHp * 0.25));
    setBattleLog(`${log} ${getActivePet().name} got knocked back but recovered!`);
    renderBattleUI();
    setTimeout(() => {
      document.getElementById("modal-battle").classList.add("hidden");
      activeBattle = null;
    }, 1100);
    return;
  }

  setBattleLog(log);
  renderBattleUI();
}

function checkEnemyDefeated(extraMsg = "") {
  if (!activeBattle || activeBattle.enemy.hp > 0) return false;

  const reward = awardXpAndCoins(25 + activeBattle.enemy.level * 10, 40 + activeBattle.enemy.level * 15);
  setBattleLog(`${extraMsg}Won! Earned +${reward.coinsEarned} Coins & +${reward.xpEarned} XP.${reward.levelText}`);
  renderBattleUI();

  setTimeout(() => {
    document.getElementById("modal-battle").classList.add("hidden");
    activeBattle = null;
  }, 1300);
  return true;
}

document.getElementById("btn-battle-attack").addEventListener("click", () => {
  if (!activeBattle) return;
  const { enemy, playerStats } = activeBattle;
  const isCrit = Math.random() < playerStats.critChance;
  const dmg = Math.round(playerStats.atk * (isCrit ? 1.6 : 1));
  enemy.hp -= dmg;

  const hitMsg = `${getActivePet().name} ${isCrit ? "CRITS" : "attacks"} ${enemy.name} for ${dmg} dmg! `;
  if (!checkEnemyDefeated(hitMsg)) {
    setBattleLog(hitMsg);
    renderBattleUI();
    setTimeout(enemyTurn, 550);
  }
});

document.getElementById("btn-battle-skill").addEventListener("click", () => {
  if (!activeBattle) return;
  const acc = getActiveAccount();
  if (acc.coins < 5) {
    alert("Need at least 5 Pet Coins for a Role Skill.");
    return;
  }
  acc.coins -= 5;
  saveState();

  const pet = getActivePet();
  const { enemy, playerStats } = activeBattle;
  let msg = "";

  if (pet.role === "Healer") {
    const healed = playerStats.healPower;
    activeBattle.playerHp = Math.min(playerStats.maxHp, activeBattle.playerHp + healed);
    msg = `${pet.name} casts Mend Ally and restores ${healed} HP! `;
  } else if (pet.role === "Tank") {
    activeBattle.shieldTurns = 2;
    const dmg = Math.round(playerStats.atk * 0.8);
    enemy.hp -= dmg;
    msg = `${pet.name} raises Shield Wall and bashes for ${dmg} dmg! `;
  } else {
    const mult = pet.role === "Melee" ? 1.55 : 1.4;
    const dmg = Math.round(playerStats.atk * mult);
    enemy.hp -= dmg;
    msg = `${pet.name} unleashes a special attack on ${enemy.name} for ${dmg} dmg! `;
  }

  if (!checkEnemyDefeated(msg)) {
    setBattleLog(msg);
    renderBattleUI();
    setTimeout(enemyTurn, 550);
  }
});

document.getElementById("btn-battle-capture").addEventListener("click", () => {
  if (!activeBattle) return;
  const acc = getActiveAccount();
  const char = getActiveChar();

  if (acc.coins < 40) {
    setBattleLog("Need 40 Pet Coins to throw a Capture Orb!");
    return;
  }
  acc.coins -= 40;

  const hpRatio = Math.max(0.1, activeBattle.enemy.hp / activeBattle.enemy.maxHp);
  let chance = 0.85 - hpRatio * 0.45;
  if (char.charClass === "Beastmaster") chance += 0.15;
  chance += (char.talents.bm_tame || 0) * 0.15;
  chance = Math.min(0.95, Math.max(0.15, chance));

  if (Math.random() < chance) {
    const newPet = {
      uid: `${acc.id}_pet_${Date.now()}`,
      name: activeBattle.enemy.name,
      species: activeBattle.enemy.name,
      role: activeBattle.enemy.role,
      art: activeBattle.enemy.art,
      originTheme: activeBattle.enemy.originTheme,
      level: activeBattle.enemy.level,
      xp: 0,
      talentPoints: 1,
      talents: {},
      freeResets: 1,
      resetCost: 100
    };
    acc.pets.push(newPet);
    saveState();
    setBattleLog(`🎉 Captured ${newPet.name}! Added to your Pet Sanctuary.`);
    setTimeout(() => {
      document.getElementById("modal-battle").classList.add("hidden");
      activeBattle = null;
    }, 1200);
  } else {
    saveState();
    setBattleLog(`${activeBattle.enemy.name} broke free!`);
    setTimeout(enemyTurn, 550);
  }
});

document.getElementById("btn-battle-run").addEventListener("click", () => {
  document.getElementById("modal-battle").classList.add("hidden");
  activeBattle = null;
});
