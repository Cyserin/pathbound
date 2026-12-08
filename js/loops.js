// Pathbound Progression Loops: Chore Streaks, Pet Bonding/Evolution, & Tiered Loot Tables

(function () {
  const LOOT_TABLE = [
    { id: "coins_small", name: "Pouch of Pet Coins", icon: "🪙", rarity: "Common", weight: 42, coins: 25 },
    { id: "treat", name: "Starberry Pet Treat", icon: "🍖", rarity: "Common", weight: 28, treats: 1 },
    { id: "orb", name: "Capture Orb", icon: "🔮", rarity: "Uncommon", weight: 16, orbs: 1 },
    { id: "shard", name: "Astral Star Shard", icon: "✨", rarity: "Rare", weight: 10, shards: 1 },
    { id: "jackpot", name: "Royal Treasure Cache", icon: "👑", rarity: "Epic", weight: 4, coins: 100, treats: 2, orbs: 1 }
  ];

  const EVOLUTION_TIERS = [
    { stars: 1, title: "Hatchling", minLevel: 1, shardCost: 0, statMult: 1.0 },
    { stars: 2, title: "Companion", minLevel: 3, shardCost: 2, statMult: 1.15 },
    { stars: 3, title: "Vanguard", minLevel: 6, shardCost: 5, statMult: 1.32 },
    { stars: 4, title: "Champion", minLevel: 10, shardCost: 10, statMult: 1.55 },
    { stars: 5, title: "Mythic", minLevel: 15, shardCost: 18, statMult: 1.85 }
  ];

  let lastBattleRewardAt = 0;
  let lastChoreRewardAt = 0;

  function ensureAccountLoopFields(acc) {
    if (!acc) return null;
    acc.coins = typeof acc.coins === "number" ? acc.coins : 0;
    acc.captureOrbs = typeof acc.captureOrbs === "number" ? acc.captureOrbs : 3;
    acc.petTreats = typeof acc.petTreats === "number" ? acc.petTreats : 2;
    acc.starShards = typeof acc.starShards === "number" ? acc.starShards : 0;
    acc.choreStreak = typeof acc.choreStreak === "number" ? acc.choreStreak : 0;
    acc.totalChoresDone = typeof acc.totalChoresDone === "number" ? acc.totalChoresDone : 0;
    acc.allowanceUsd = typeof acc.allowanceUsd === "number" ? acc.allowanceUsd : 0;
    acc.dryLootStreak = typeof acc.dryLootStreak === "number" ? acc.dryLootStreak : 0;
    acc.lootLog = Array.isArray(acc.lootLog) ? acc.lootLog : [];
    return acc;
  }

  function ensurePetLoopFields(pet) {
    if (!pet) return null;
    pet.level = typeof pet.level === "number" ? pet.level : 1;
    pet.xp = typeof pet.xp === "number" ? pet.xp : 0;
    pet.bond = typeof pet.bond === "number" ? pet.bond : 20;
    pet.stars = typeof pet.stars === "number" ? pet.stars : 1;
    pet.atk = typeof pet.atk === "number" ? pet.atk : 12;
    pet.hp = typeof pet.hp === "number" ? pet.hp : 60;
    pet.maxHp = typeof pet.maxHp === "number" ? pet.maxHp : 60;
    return pet;
  }

  function showPathboundToast(title, subtitle, accentColor = "#facc15") {
    let stack = document.getElementById("pb-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "pb-toast-stack";
      stack.style.cssText = [
        "position:fixed",
        "top:74px",
        "right:16px",
        "display:flex",
        "flex-direction:column",
        "gap:8px",
        "z-index:9999",
        "pointer-events:none",
        "max-width:300px"
      ].join(";");
      document.body.appendChild(stack);
    }

    const card = document.createElement("div");
    card.style.cssText = [
      "background:rgba(15,23,42,0.94)",
      `border:1px solid ${accentColor}`,
      "border-left:4px solid " + accentColor,
      "color:#f8fafc",
      "padding:10px 14px",
      "border-radius:10px",
      "box-shadow:0 10px 25px rgba(0,0,0,0.45)",
      "font-family:system-ui,-apple-system,sans-serif",
      "transition:opacity 0.35s ease, transform 0.35s ease",
      "opacity:0",
      "transform:translateX(16px)"
    ].join(";");

    card.innerHTML = `
      <div style="font-weight:700;font-size:13px;color:${accentColor};margin-bottom:2px;">${title}</div>
      <div style="font-size:12px;color:#e2e8f0;line-height:1.35;">${subtitle}</div>
    `;
    stack.appendChild(card);

    requestAnimationFrame(() => {
      card.style.opacity = "1";
      card.style.transform = "translateX(0)";
    });

    setTimeout(() => {
      card.style.opacity = "0";
      card.style.transform = "translateX(16px)";
      setTimeout(() => card.remove(), 380);
    }, 3600);
  }

  function syncUiAndSave() {
    if (typeof window.renderHUD === "function") window.renderHUD();
    if (typeof window.saveState === "function") window.saveState();
    renderLoopDrawer();
  }

  // --- 1. LOOT & REWARD ROLLER ---
  window.rollPathboundLoot = function (sourceLabel = "Adventure", bonusRolls = 1) {
    const rawAcc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
    const acc = ensureAccountLoopFields(rawAcc);
    if (!acc) return [];

    const drops = [];
    for (let r = 0; r < bonusRolls; r++) {
      let chosen = null;
      if (acc.dryLootStreak >= 4) {
        chosen = LOOT_TABLE.find(i => i.id === "shard");
        acc.dryLootStreak = 0;
      } else {
        const totalWeight = LOOT_TABLE.reduce((sum, item) => sum + item.weight, 0);
        let roll = Math.random() * totalWeight;
        for (const item of LOOT_TABLE) {
          roll -= item.weight;
          if (roll <= 0) {
            chosen = item;
            break;
          }
        }
        chosen = chosen || LOOT_TABLE[0];
        if (chosen.rarity === "Rare" || chosen.rarity === "Epic") {
          acc.dryLootStreak = 0;
        } else {
          acc.dryLootStreak += 1;
        }
      }

      if (chosen.coins) acc.coins += chosen.coins;
      if (chosen.treats) acc.petTreats += chosen.treats;
      if (chosen.orbs) acc.captureOrbs += chosen.orbs;
      if (chosen.shards) acc.starShards += chosen.shards;

      drops.push(chosen);
      acc.lootLog.unshift({
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        source: sourceLabel,
        item: `${chosen.icon} ${chosen.name} (${chosen.rarity})`
      });
      if (acc.lootLog.length > 20) acc.lootLog.pop();

      const borderHex = chosen.rarity === "Epic" ? "#f472b6" : (chosen.rarity === "Rare" ? "#38bdf8" : "#facc15");
      showPathboundToast(
        `${chosen.icon} ${chosen.rarity} Loot Drop!`,
        `Found <strong>${chosen.name}</strong> from ${sourceLabel}.`,
        borderHex
      );
    }

    if (drops.length && typeof window.pushRealmChat === "function") {
      const summary = drops.map(d => `${d.icon} ${d.name}`).join(", ");
      window.pushRealmChat("Loot", `${acc.displayName || "Hero"} earned ${summary} (${sourceLabel})!`);
    }

    syncUiAndSave();
    return drops;
  };

  // --- 2. PET BONDING, FEEDING & EVOLUTION ---
  window.grantActivePetXp = function (xpAmount = 25, reason = "Trial") {
    const rawAcc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
    if (!rawAcc) return;
    const pet = ensurePetLoopFields(typeof window.getActivePet === "function" ? window.getActivePet() : null);
    if (!pet) return;

    const bondBonus = pet.bond >= 80 ? 1.2 : 1.0;
    const gained = Math.round(xpAmount * bondBonus);
    pet.xp += gained;

    let leveledUp = false;
    while (pet.xp >= pet.level * 50) {
      pet.xp -= pet.level * 50;
      pet.level += 1;
      pet.maxHp += 12;
      pet.hp = pet.maxHp;
      pet.atk += 3;
      leveledUp = true;
    }

    if (leveledUp) {
      showPathboundToast(
        `🎉 ${pet.name} Reached Level ${pet.level}!`,
        `HP +12, ATK +3! (${reason})`,
        "#4ade80"
      );
      if (typeof window.pushRealmChat === "function") {
        window.pushRealmChat("System", `${pet.name} grew to Level ${pet.level}!`);
      }
    }

    syncUiAndSave();
  };

  window.feedActivePetTreat = function () {
    const rawAcc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
    const acc = ensureAccountLoopFields(rawAcc);
    const pet = rawAcc ? ensurePetLoopFields(typeof window.getActivePet === "function" ? window.getActivePet() : null) : null;
    if (!acc || !pet) return;

    if (acc.petTreats <= 0) {
      showPathboundToast("No Pet Treats Left", "Gather nodes, win trials, or finish chores to earn treats!", "#f87171");
      return;
    }

    acc.petTreats -= 1;
    pet.bond = Math.min(100, pet.bond + 15);
    pet.hp = pet.maxHp;
    window.grantActivePetXp(20, "Starberry Treat");

    showPathboundToast(
      `🍖 Fed ${pet.name}!`,
      `Bond is now ${pet.bond}/100 (+20% XP bonus at 80+ Bond).`,
      "#fb923c"
    );
    syncUiAndSave();
  };

  window.evolveActivePet = function () {
    const rawAcc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
    const acc = ensureAccountLoopFields(rawAcc);
    const pet = rawAcc ? ensurePetLoopFields(typeof window.getActivePet === "function" ? window.getActivePet() : null) : null;
    if (!acc || !pet) return;

    const nextTier = EVOLUTION_TIERS.find(t => t.stars === pet.stars + 1);
    if (!nextTier) {
      showPathboundToast("Max Star Rank!", `${pet.name} is already a 5-Star Mythic companion!`, "#f472b6");
      return;
    }

    if (pet.level < nextTier.minLevel) {
      showPathboundToast(
        "Level Too Low",
        `${pet.name} needs Level ${nextTier.minLevel} to evolve to ${nextTier.stars}★ ${nextTier.title}.`,
        "#f87171"
      );
      return;
    }

    if (acc.starShards < nextTier.shardCost) {
      showPathboundToast(
        "Need More Star Shards",
        `Requires ${nextTier.shardCost} ✨ Star Shards (you have ${acc.starShards}).`,
        "#38bdf8"
      );
      return;
    }

    acc.starShards -= nextTier.shardCost;
    pet.stars = nextTier.stars;
    pet.rankTitle = nextTier.title;
    pet.maxHp = Math.round(pet.maxHp * 1.18);
    pet.hp = pet.maxHp;
    pet.atk = Math.round(pet.atk * 1.18);

    showPathboundToast(
      `🌟 ${pet.name} Evolved to ${pet.stars}★ ${nextTier.title}!`,
      `Massive stat boost unlocked!`,
      "#f472b6"
    );
    if (typeof window.pushRealmChat === "function") {
      window.pushRealmChat("Milestone", `${acc.displayName || "Hero"}'s ${pet.name} evolved into a ${pet.stars}★ ${nextTier.title}!`);
    }
    syncUiAndSave();
  };

  // --- 3. CHORE STREAKS & MILESTONE CHESTS ---
  window.completeChoreWithStreak = function (choreName = "Daily Chore", baseCoins = 30, allowanceDelta = 1.0) {
    const now = Date.now();
    if (now - lastChoreRewardAt < 1200) return;
    lastChoreRewardAt = now;

    const acc = ensureAccountLoopFields(typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null);
    if (!acc) return;

    acc.choreStreak += 1;
    acc.totalChoresDone += 1;

    const streakMult = acc.choreStreak >= 5 ? 2.0 : (acc.choreStreak >= 3 ? 1.5 : (acc.choreStreak >= 2 ? 1.25 : 1.0));
    const earnedCoins = Math.round(baseCoins * streakMult);
    acc.coins += earnedCoins;
    acc.allowanceUsd = Number((acc.allowanceUsd + allowanceDelta).toFixed(2));
    acc.petTreats += 1;

    showPathboundToast(
      `✅ Chore Complete: ${choreName}`,
      `+${earnedCoins} Coins (${streakMult}x Streak!), +1 🍖 Treat, +$${allowanceDelta.toFixed(2)} Allowance!`,
      "#4ade80"
    );

    window.grantActivePetXp(30, `Chore: ${choreName}`);

    if (acc.totalChoresDone % 3 === 0) {
      showPathboundToast(
        "🎁 3-Chore Milestone Chest Unlocked!",
        "Rolling 2 bonus loot rewards!",
        "#f472b6"
      );
      window.rollPathboundLoot("3-Chore Milestone Chest", 2);
    }

    if (typeof window.pushRealmChat === "function") {
      window.pushRealmChat(
        "Chores",
        `${acc.displayName || "Hero"} finished "${choreName}" (${acc.choreStreak}x streak) for +${earnedCoins} Coins!`
      );
    }

    syncUiAndSave();
  };

  // --- 4. BATTLE VICTORY & CHORE HOOK ENTRYPOINTS ---
  window.onPathboundBattleVictory = function (enemyLabel = "Wild Beast Trial", rolls = 1, petXp = 25) {
    const now = Date.now();
    if (now - lastBattleRewardAt < 1200) return;
    lastBattleRewardAt = now;

    const acc = ensureAccountLoopFields(typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null);
    if (!acc) return;

    const pet = ensurePetLoopFields(typeof window.getActivePet === "function" ? window.getActivePet() : null);
    if (pet) {
      pet.bond = Math.min(100, pet.bond + 4);
    }

    window.rollPathboundLoot(enemyLabel, rolls);
    window.grantActivePetXp(petXp, enemyLabel);
  };

  window.onPathboundChoreCompleted = function (choreName = "Daily Chore", baseCoins = 30, allowanceDelta = 1.0) {
    window.completeChoreWithStreak(choreName, baseCoins, allowanceDelta);
  };

  function installAutomaticLoopHooks() {
    const battleFnNames = [
      "onWildBattleVictory",
      "handleBattleVictory",
      "winWildBattle",
      "endWildBattleVictory",
      "resolveWildBattleWin"
    ];
    battleFnNames.forEach(fnName => {
      if (typeof window[fnName] === "function" && !window[fnName]._pbHooked) {
        const orig = window[fnName];
        const wrapped = function (...args) {
          const res = orig.apply(this, args);
          const label = (args && args[0] && typeof args[0] === "string") ? args[0] : "Wild Beast Trial";
          window.onPathboundBattleVictory(label, 1, 25);
          return res;
        };
        wrapped._pbHooked = true;
        window[fnName] = wrapped;
      }
    });

    const choreFnNames = [
      "completeChore",
      "finishChore",
      "approveChore",
      "claimChoreReward",
      "markChoreComplete"
    ];
    choreFnNames.forEach(fnName => {
      if (typeof window[fnName] === "function" && !window[fnName]._pbHooked) {
        const orig = window[fnName];
        const wrapped = function (...args) {
          const res = orig.apply(this, args);
          const firstArg = args && args[0];
          const title = typeof firstArg === "string"
            ? firstArg
            : (firstArg && (firstArg.title || firstArg.name)) || "Daily Chore";
          const coins = (firstArg && typeof firstArg.coins === "number") ? firstArg.coins : 30;
          const allowance = (firstArg && typeof firstArg.allowance === "number") ? firstArg.allowance : 1.0;
          window.onPathboundChoreCompleted(title, coins, allowance);
          return res;
        };
        wrapped._pbHooked = true;
        window[fnName] = wrapped;
      }
    });
  }

  // --- 5. FLOATING COMPANION & LOOT QUICK-PANEL ---
  function renderLoopDrawer() {
    const panel = document.getElementById("pb-companion-panel");
    if (!panel) return;

    const rawAcc = typeof window.getActiveAccount === "function" ? window.getActiveAccount() : null;
    if (!rawAcc) {
      panel.style.display = "none";
      return;
    }

    const acc = ensureAccountLoopFields(rawAcc);
    const pet = ensurePetLoopFields(typeof window.getActivePet === "function" ? window.getActivePet() : null);
    if (!acc || !pet) {
      panel.style.display = "none";
      return;
    }

    panel.style.display = "block";
    const starsStr = "★".repeat(pet.stars) + "☆".repeat(Math.max(0, 5 - pet.stars));
    const nextTier = EVOLUTION_TIERS.find(t => t.stars === pet.stars + 1);
    const evoText = nextTier
      ? `Evolve (${nextTier.shardCost}✨ / Lvl ${nextTier.minLevel})`
      : "Max Rank";

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#facc15;font-size:13px;">${pet.name} • Lvl ${pet.level}</strong>
        <span style="color:#f472b6;font-size:12px;letter-spacing:1px;">${starsStr}</span>
      </div>
      <div style="font-size:11px;color:#cbd5e1;margin-bottom:8px;">
        Bond: <strong>${pet.bond}/100</strong> • 🍖 ${acc.petTreats} • ✨ ${acc.starShards} • 🔥 ${acc.choreStreak}x Chore Streak
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button onclick="feedActivePetTreat()" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid #fb923c;background:#431407;color:#fed7aa;font-size:11px;font-weight:700;cursor:pointer;">
          🍖 Feed Treat
        </button>
        <button onclick="evolveActivePet()" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid #38bdf8;background:#082f49;color:#bae6fd;font-size:11px;font-weight:700;cursor:pointer;">
          🌟 ${evoText}
        </button>
      </div>
    `;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("world-container") || document.body;
    const panel = document.createElement("div");
    panel.id = "pb-companion-panel";
    panel.style.cssText = [
      "position:fixed",
      "left:14px",
      "bottom:14px",
      "width:270px",
      "background:rgba(15,23,42,0.9)",
      "border:1px solid rgba(148,163,184,0.35)",
      "border-radius:12px",
      "padding:10px 12px",
      "z-index:25",
      "box-shadow:0 8px 24px rgba(0,0,0,0.45)",
      "font-family:system-ui,-apple-system,sans-serif",
      "display:none"
    ].join(";");
    container.appendChild(panel);

    installAutomaticLoopHooks();
    setTimeout(() => {
      installAutomaticLoopHooks();
      renderLoopDrawer();
    }, 450);
  });

  window.refreshPathboundLoops = renderLoopDrawer;
})();
