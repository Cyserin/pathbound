// Pathbound Progression — the ONE place XP, levels, loot, streaks, bonding and
// evolution happen. Every function takes the account it acts on, so the GM can
// approve a chore on his computer and the reward lands on the right kid.

(function () {
  const LOOT_TABLE = [
    { id: "coins_small", name: "Pouch of Pet Coins", icon: "🪙", rarity: "Common", weight: 42, coins: 25 },
    { id: "treat", name: "Starberry Pet Treat", icon: "🍖", rarity: "Common", weight: 28, treats: 1 },
    { id: "orb", name: "Capture Orb", icon: "🔮", rarity: "Uncommon", weight: 16, orbs: 1 },
    { id: "shard", name: "Astral Star Shard", icon: "✨", rarity: "Rare", weight: 10, shards: 1 },
    { id: "jackpot", name: "Royal Treasure Cache", icon: "👑", rarity: "Epic", weight: 4, coins: 100, treats: 2, orbs: 1 }
  ];

  const EVOLUTION_TIERS = [
    { stars: 1, title: "Hatchling", minLevel: 1, shardCost: 0 },
    { stars: 2, title: "Companion", minLevel: 3, shardCost: 2 },
    { stars: 3, title: "Vanguard", minLevel: 6, shardCost: 5 },
    { stars: 4, title: "Champion", minLevel: 10, shardCost: 10 },
    { stars: 5, title: "Mythic", minLevel: 15, shardCost: 18 }
  ];

  const PITY_THRESHOLD = 4;      // 4 dry rolls in a row → guaranteed Star Shard
  const LOOT_BOOST_MS = 2 * 60 * 60 * 1000; // 2x loot for 2h after an approved chore

  const charXpToNext = level => level * 100;
  const petXpToNext = level => level * 50;

  function dayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  window.getTodayDateKey = () => dayKey();

  function yesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return dayKey(d);
  }

  // ---------- TOASTS & NOTIFICATIONS ----------
  function showToast(title, subtitle, accentColor = "#facc15") {
    let stack = document.getElementById("pb-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "pb-toast-stack";
      stack.style.cssText = "position:fixed;top:74px;right:16px;display:flex;flex-direction:column;gap:8px;z-index:9999;pointer-events:none;max-width:300px";
      document.body.appendChild(stack);
    }
    const card = document.createElement("div");
    card.style.cssText = [
      "background:rgba(15,23,42,0.94)",
      `border:1px solid ${accentColor}`,
      `border-left:4px solid ${accentColor}`,
      "color:#f8fafc", "padding:10px 14px", "border-radius:10px",
      "box-shadow:0 10px 25px rgba(0,0,0,0.45)",
      "font-family:system-ui,-apple-system,sans-serif",
      "transition:opacity 0.45s ease, transform 0.45s ease",
      "opacity:0", "transform:translateX(16px)"
    ].join(";");
    const t = document.createElement("div");
    t.style.cssText = `font-weight:700;font-size:13px;color:${accentColor};margin-bottom:2px;`;
    t.textContent = title;
    const s = document.createElement("div");
    s.style.cssText = "font-size:12px;color:#e2e8f0;line-height:1.35;";
    s.textContent = subtitle;
    card.append(t, s);
    stack.appendChild(card);
    requestAnimationFrame(() => { card.style.opacity = "1"; card.style.transform = "translateX(0)"; });
    setTimeout(() => {
      card.style.opacity = "0";
      card.style.transform = "translateX(16px)";
      setTimeout(() => card.remove(), 450);
    }, 7000);
  }
  window.showPathboundToast = showToast;

  // Shows a toast now if this account is the one playing; otherwise saves it so
  // the kid sees it next time they log in ("Dad approved your chore!").
  function notify(acc, title, subtitle, color) {
    if (acc.id === currentUserId) {
      showToast(title, subtitle, color);
    } else {
      acc.notifications.push({ title, subtitle, color });
      if (acc.notifications.length > 15) acc.notifications.shift();
    }
  }

  window.showPendingNotifications = function (acc) {
    if (!acc || !acc.notifications.length) return;
    const list = acc.notifications.splice(0);
    list.forEach((n, i) => setTimeout(() => showToast(n.title, n.subtitle, n.color), 600 + i * 700));
    saveState();
  };

  function charOf(acc) { return acc.characters[acc.activeSlotIndex]; }

  function syncUiAndSave() {
    saveState();
    renderLoopDrawer();
  }

  // ---------- LEVELING ----------
  // Returns true when this level-up raised the account's Role Mastery (= a new talent point).
  function levelUpPet(acc, pet) {
    if (window.PetMastery) PetMastery.ensureAccount(acc);
    pet.level += 1;
    pet.maxHp += 12;
    pet.atk += 3;
    if (pet.level > (pet.peakLevel || 0)) pet.peakLevel = pet.level;
    if (!window.PetMastery) return false;
    PetMastery.addAttune(pet, 5);
    if (pet.level > (acc.roleMastery[pet.role] || 0)) {
      acc.roleMastery[pet.role] = pet.level;
      return true;
    }
    return false;
  }

  function levelUpChar(acc, char) {
    char.level += 1;
    char.talentPoints += 1;
  }

  // Adds XP to one pet. Returns { gained, leveled, masteryUp }.
  function addPetXp(acc, pet, amount) {
    const owner = charOf(acc);
    const bondBonus = pet.bond >= 80 ? 1.2 : 1.0;
    const packBonus = owner && owner.talents && owner.talents.bm_pack ? 1.25 : 1.0;
    // Catch-up (behind your best pet) and Rebirth Rush (Ascended, below its old best) don't stack.
    const catchUp = Math.max(window.PetMastery ? PetMastery.catchUpMult(acc, pet) : 1, window.Ascension ? Ascension.rushMult(pet) : 1);
    const gained = Math.round(amount * bondBonus * packBonus * catchUp);
    pet.xp += gained;
    let leveled = 0, masteryUp = false;
    while (pet.xp >= petXpToNext(pet.level)) {
      pet.xp -= petXpToNext(pet.level);
      if (levelUpPet(acc, pet)) masteryUp = true;
      leveled += 1;
    }
    return { gained, leveled, masteryUp, catchUp };
  }

  // The active pet gets the full amount; resting Sanctuary pets share 20% of it
  // (with their own catch-up bonus) so the whole team keeps up.
  function grantPetXp(acc, pet, amount, reason = "Adventure", opts = {}) {
    if (!pet || amount <= 0) return;
    const res = addPetXp(acc, pet, amount);
    if (res.leveled) {
      const mastery = res.masteryUp ? ` +1 ${pet.role} Talent Point!` : "";
      notify(acc, `🎉 ${pet.name} reached Level ${pet.level}!`, `HP +12, ATK +3.${mastery} (${reason})`, "#4ade80");
      window.pushRealmChat("System", `${pet.name} grew to Level ${pet.level}!`);
    }
    if (opts.noShare || !window.PetMastery) return;
    const active = getAccountActivePet(acc);
    if (!active || active.uid !== pet.uid) return;
    const grown = [];
    acc.pets.forEach(p => {
      if (p.uid === pet.uid) return;
      const r = addPetXp(acc, p, amount * PetMastery.SANCTUARY_SHARE);
      if (r.leveled) grown.push(`${p.name} → Lvl ${p.level}${r.masteryUp ? ` (+1 ${p.role} point)` : ""}`);
    });
    if (grown.length) notify(acc, "🏡 Sanctuary training paid off!", grown.join(" • "), "#a3e635");
  }

  function grantCharXp(acc, char, amount, reason = "Adventure") {
    if (!char || amount <= 0) return;
    char.xp += Math.round(amount);
    let leveled = false;
    while (char.xp >= charXpToNext(char.level)) {
      char.xp -= charXpToNext(char.level);
      levelUpChar(acc, char);
      leveled = true;
    }
    if (leveled) {
      notify(acc, `⭐ ${char.name} reached Level ${char.level}!`, `+1 Class Talent Point (${reason})`, "#facc15");
      window.pushRealmChat("System", `${char.name} reached Level ${char.level}!`);
    }
  }

  // ---------- LOOT ----------
  function rollLoot(acc, sourceLabel = "Adventure", rolls = 1) {
    if (Date.now() < acc.lootBoostUntil) rolls *= 2;
    const totalWeight = LOOT_TABLE.reduce((sum, item) => sum + item.weight, 0);
    const drops = [];

    for (let r = 0; r < rolls; r++) {
      let chosen;
      if (acc.dryLootStreak >= PITY_THRESHOLD) {
        chosen = LOOT_TABLE.find(i => i.id === "shard");
        acc.dryLootStreak = 0;
      } else {
        let roll = Math.random() * totalWeight;
        chosen = LOOT_TABLE.find(item => (roll -= item.weight) <= 0) || LOOT_TABLE[0];
        acc.dryLootStreak = (chosen.rarity === "Rare" || chosen.rarity === "Epic") ? 0 : acc.dryLootStreak + 1;
      }

      acc.coins += chosen.coins || 0;
      acc.petTreats += chosen.treats || 0;
      acc.captureOrbs += chosen.orbs || 0;
      acc.starShards += chosen.shards || 0;

      drops.push(chosen);
      acc.lootLog.unshift({
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        source: sourceLabel,
        item: `${chosen.icon} ${chosen.name} (${chosen.rarity})`
      });
      if (acc.lootLog.length > 20) acc.lootLog.pop();

      const color = chosen.rarity === "Epic" ? "#f472b6" : (chosen.rarity === "Rare" ? "#38bdf8" : "#facc15");
      notify(acc, `${chosen.icon} ${chosen.rarity} Loot Drop!`, `Found ${chosen.name} from ${sourceLabel}.`, color);
    }

    if (drops.length) {
      const name = (charOf(acc) || {}).name || acc.displayName;
      window.pushRealmChat("Loot", `${name} earned ${drops.map(d => `${d.icon} ${d.name}`).join(", ")} (${sourceLabel})!`);
    }
    return drops;
  }

  // ---------- CHORES ----------
  // reward = { title, coins, usd, xp, isBonusQuest }
  function completeChore(acc, reward) {
    const char = charOf(acc) || { name: acc.displayName, talents: {} };
    const pet = getAccountActivePet(acc);
    const isBonus = Boolean(reward.isBonusQuest);

    if (isBonus) acc.bonusAllowanceUsd = +(acc.bonusAllowanceUsd + reward.usd).toFixed(2);
    else acc.allowanceUsd = +(acc.allowanceUsd + reward.usd).toFixed(2);
    acc.coins += reward.coins;
    acc.petTreats += 1;
    acc.lootBoostUntil = Date.now() + LOOT_BOOST_MS;
    acc.totalChoresDone += 1;

    // Streak = consecutive DAYS with at least one approved chore.
    const today = dayKey();
    if (acc.lastChoreDay !== today) {
      acc.choreStreak = acc.lastChoreDay === yesterdayKey() ? acc.choreStreak + 1 : 1;
      acc.lastChoreDay = today;
    }
    const streakMult = acc.choreStreak >= 5 ? 2.0 : acc.choreStreak >= 3 ? 1.5 : acc.choreStreak >= 2 ? 1.25 : 1.0;

    acc.approvedHistory.push({
      date: new Date().toLocaleDateString(),
      title: isBonus ? `[Bonus Quest] ${reward.title}` : `[Daily Chore] ${reward.title}`,
      usd: reward.usd,
      bucket: isBonus ? "bonus" : "monthly"
    });

    const usdText = reward.usd > 0 ? `+$${reward.usd.toFixed(2)} ${isBonus ? "Bonus" : "Monthly"}, ` : "";
    notify(acc, `✅ Approved: ${reward.title}`,
      `${usdText}+${reward.coins} Coins, +1 🍖 Treat • ${acc.choreStreak}-day streak (${streakMult}x XP) • 2x loot for 2 hours!`,
      isBonus ? "#38bdf8" : "#4ade80");

    if (charOf(acc)) grantCharXp(acc, char, reward.xp * streakMult, reward.title);
    grantPetXp(acc, pet, reward.xp * streakMult, reward.title);

    // Phase 7: each approved chore gives a bonus Mythic Spire key (max +3 a day).
    if (window.Spire && Spire.addChoreKey(acc)) {
      const c = charOf(acc), sz = c && Spire.zoneFor(c);
      if (sz && Spire.unlocked(acc, c, sz)) notify(acc, "🗝️ +1 Spire Key!", "Your chore earned a bonus key for the Mythic Spire.", "#c084fc");
    }

    if (acc.totalChoresDone % 3 === 0) {
      notify(acc, "🎁 3-Chore Milestone Chest!", "Rolling bonus loot rewards!", "#f472b6");
      rollLoot(acc, "3-Chore Milestone Chest", 2);
    }

    window.pushRealmChat(isBonus ? "Bonus Quest" : "Chores",
      `${char.name} completed "${reward.title}" (${acc.choreStreak}-day streak)!`);
    if (acc.onboarding && acc.onboarding.stage === "pathWait" && acc.totalChoresDone >= GAME_DATA.choresToUnlockPath) {
      notify(acc, "🔮 The Path Stone is glowing!", "You've done 3 chores — go to the Path Stone and choose your Path!", "#a78bfa");
    }
    syncUiAndSave();
  }

  // ---------- BATTLES ----------
  function battleVictory(acc, enemy) {
    const winner = getAccountActivePet(acc);
    if (window.PetMastery && winner) PetMastery.addAttune(winner, enemy.boss ? 20 : 10);
    const char = charOf(acc);
    const pet = getAccountActivePet(acc);
    const greedRanks = (char.talents.mc_greed || 0);
    const classMult = char.charClass === "Merchant" ? 1.25 : 1;
    // Phase 6: rewards follow the level gap. Way stronger than the enemy = less XP
    // (time for a harder zone); fighting up = bonus. Elites pay 1.5×.
    const B = window.Balance;
    const petGap = pet.level - enemy.level, charGap = char.level - enemy.level;
    const eliteMult = enemy.elite && B ? B.ELITE.reward : 1;
    const petMult = B ? B.rewardMult(petGap) : 1;
    const charMult = B ? B.rewardMult(charGap) : 1;
    const cMult = B ? B.coinMult(petGap) : 1;
    const baseXp = 30 + enemy.level * 10;
    const coins = Math.round((20 + enemy.level * 5) * classMult * (1 + 0.15 * greedRanks) * cMult * eliteMult);
    const xp = Math.max(1, Math.round(baseXp * petMult * eliteMult));
    const charXp = Math.max(1, Math.round(baseXp * charMult * eliteMult));

    acc.coins += coins;
    pet.bond = Math.min(100, pet.bond + 4);
    grantCharXp(acc, char, charXp, `Defeated ${enemy.name}`);
    grantPetXp(acc, pet, xp, `Defeated ${enemy.name}`);
    const jackpot = char.talents.mc_jackpot && Math.random() < 0.15;
    rollLoot(acc, enemy.name, (jackpot ? 2 : 1) + (enemy.elite ? 1 : 0));
    syncUiAndSave();
    if (window.Onboarding) Onboarding.refresh();
    let note = "";
    if (enemy.elite) note = "⭐ Elite bonus: 1.5× rewards + extra loot!";
    else if (petMult < 1) note = `⚪ ${pet.name} is too strong here (${Math.round(petMult * 100)}% XP) — try a harder zone!`;
    else if (petMult > 1) note = `💪 Fought up a level: +${Math.round((petMult - 1) * 100)}% XP!`;
    return { coins, xp, charXp, petMult, note };
  }

  // ---------- FEEDING & EVOLUTION ----------
  function feedActivePet() {
    const acc = getActiveAccount();
    const pet = getActivePet();
    if (!acc || !pet) return;
    if (acc.petTreats <= 0) {
      showToast("No Pet Treats Left", "Gather nodes, win battles, or finish chores to earn treats!", "#f87171");
      return;
    }
    acc.petTreats -= 1;
    pet.bond = Math.min(100, pet.bond + 15);
    if (window.PetMastery) PetMastery.addAttune(pet, 5);
    showToast(`🍖 Fed ${pet.name}!`, `Bond is now ${pet.bond}/100 (+20% XP at 80+ Bond). Attunement ${pet.attune}%.`, "#fb923c");
    grantPetXp(acc, pet, 20, "Starberry Treat", { noShare: true });
    syncUiAndSave();
    if (window.Journey) Journey.event("feed");
  }

  function evolveActivePet() {
    const acc = getActiveAccount();
    const pet = getActivePet();
    if (!acc || !pet) return;
    const next = EVOLUTION_TIERS.find(t => t.stars === pet.stars + 1);
    if (!next) {
      // Phase 11: at 5★ the button points to Ascension on the Sanctuary card.
      const asc = window.Ascension ? Ascension.next(pet) : null;
      if (asc) {
        const m = document.getElementById("modal-pets");
        if (m) { m.classList.remove("hidden"); if (window.onModalOpened) window.onModalOpened("modal-pets"); }
        return showToast("✦ Ascension", pet.level >= asc.level ? `${pet.name} is ready! Tap ✦ Ascend on its Sanctuary card.` : `${pet.name} can Ascend at Lvl ${asc.level} — the ✦ button is on its Sanctuary card.`, "#f0abfc");
      }
      return showToast("Max Star Rank!", `${pet.name} is already a 5★ Mythic!`, "#f472b6");
    }
    if (pet.level < next.minLevel) {
      return showToast("Level Too Low", `${pet.name} needs Level ${next.minLevel} to become ${next.stars}★ ${next.title}.`, "#f87171");
    }
    if (acc.starShards < next.shardCost) {
      return showToast("Need More Star Shards", `Requires ${next.shardCost} ✨ (you have ${acc.starShards}).`, "#38bdf8");
    }
    acc.starShards -= next.shardCost;
    pet.stars = next.stars;
    pet.rankTitle = next.title;
    pet.maxHp = Math.round(pet.maxHp * 1.18);
    pet.atk = Math.round(pet.atk * 1.18);
    showToast(`🌟 ${pet.name} evolved to ${pet.stars}★ ${next.title}!`, "Big stat boost unlocked!", "#f472b6");
    window.pushRealmChat("Milestone", `${getActiveChar().name}'s ${pet.name} evolved into a ${pet.stars}★ ${next.title}!`);
    syncUiAndSave();
    // The pet grows a size with each star — rebuild it and let it celebrate.
    if (typeof createPetBillboard === "function") {
      createPetBillboard(pet);
      if (typeof petGroup !== "undefined" && petGroup && window.Creatures) Creatures.play(petGroup, "happy");
    }
  }

  // ---------- PUBLIC API ----------
  window.Progression = {
    grantPetXp, grantCharXp, levelUpPet, levelUpChar,
    rollLoot, completeChore, battleVictory, notify,
    petXpToNext, charXpToNext, dayKey
  };

  // Hooks used by world3d.js (gathering nodes) — act on whoever is playing.
  window.rollPathboundLoot = (source = "Adventure", rolls = 1) => {
    const acc = getActiveAccount();
    if (!acc) return [];
    const drops = rollLoot(acc, source, rolls);
    syncUiAndSave();
    return drops;
  };
  window.grantActivePetXp = (amount = 25, reason = "Adventure") => {
    const acc = getActiveAccount();
    if (!acc) return;
    grantPetXp(acc, getActivePet(), amount, reason);
    syncUiAndSave();
  };
  window.feedActivePetTreat = feedActivePet;
  window.evolveActivePet = evolveActivePet;

  // ---------- FLOATING COMPANION PANEL ----------
  function renderLoopDrawer() {
    const panel = document.getElementById("pb-companion-panel");
    if (!panel) return;
    const acc = getActiveAccount();
    const pet = getActivePet();
    if (!acc || !pet) { panel.style.display = "none"; return; }

    panel.style.display = "block";
    const starsStr = "★".repeat(pet.stars) + "☆".repeat(Math.max(0, 5 - pet.stars));
    const next = EVOLUTION_TIERS.find(t => t.stars === pet.stars + 1);
    const ascNext = !next && window.Ascension ? Ascension.next(pet) : null;
    const evoText = next ? `Evolve (${next.shardCost}✨ / Lvl ${next.minLevel})` : ascNext ? `Ascend at Lvl ${ascNext.level} (🐾 Pets)` : "Max Rank";
    const xpPct = Math.min(100, (pet.xp / petXpToNext(pet.level)) * 100);

    const recent = acc.lootLog.slice(0, 2);
    const dropsHtml = recent.length
      ? recent.map(d => `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">• ${escapeHtml(d.item)} <span style="color:#94a3b8;">(${escapeHtml(d.source)})</span></div>`).join("")
      : `<div style="color:#94a3b8;">• No drops yet — gather nodes, win battles, or unlock chests!</div>`;

    const allowanceRow = (acc.isGM || acc.isPlaytest) ? "" : `
      <div style="font-size:11px;color:#93c5fd;margin-bottom:6px;">
        Monthly: <strong>$${acc.allowanceUsd.toFixed(2)}</strong> • Bonus: <strong>$${acc.bonusAllowanceUsd.toFixed(2)}</strong>
      </div>`;

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <strong style="color:#facc15;font-size:13px;">${escapeHtml(pet.name)}${window.Ascension && Ascension.rankOf(pet) ? ` <span style="color:#f0abfc;" title="Ascended: ${Ascension.info(pet).name}">${Ascension.stars(pet)}</span>` : ""} • Lvl ${pet.level}</strong>
        <span style="color:#f472b6;font-size:12px;letter-spacing:1px;">${starsStr}</span>
      </div>
      <div style="height:5px;background:#1e293b;border-radius:4px;overflow:hidden;margin-bottom:6px;">
        <div style="height:100%;width:${xpPct}%;background:#4ade80;"></div>
      </div>
      <div style="font-size:11px;color:#cbd5e1;margin-bottom:6px;">
        Bond <strong>${pet.bond}/100</strong> • 🍖 ${acc.petTreats} • 🔮 ${acc.captureOrbs} • ✨ ${acc.starShards}${acc.sigils ? ` • ⚜️ ${acc.sigils}` : ""} • 🔥 ${acc.choreStreak}-day
      </div>
      ${allowanceRow}
      <div style="font-size:11px;color:#e2e8f0;background:rgba(30,41,59,0.75);border-radius:8px;padding:6px 8px;margin-bottom:8px;line-height:1.35;">
        <div style="font-weight:700;color:#fde047;margin-bottom:2px;">🎒 Recent Drops</div>
        ${dropsHtml}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button onclick="feedActivePetTreat()" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid #fb923c;background:#431407;color:#fed7aa;font-size:11px;font-weight:700;cursor:pointer;">🍖 Feed Treat</button>
        <button onclick="evolveActivePet()" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid #38bdf8;background:#082f49;color:#bae6fd;font-size:11px;font-weight:700;cursor:pointer;">🌟 ${evoText}</button>
      </div>
    `;
  }
  window.refreshPathboundLoops = renderLoopDrawer;

  window.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("world-container") || document.body;
    const panel = document.createElement("div");
    panel.id = "pb-companion-panel";
    panel.style.cssText = "position:fixed;left:14px;top:70px;width:285px;background:rgba(15,23,42,0.9);border:1px solid rgba(148,163,184,0.35);border-radius:12px;padding:10px 12px;z-index:25;box-shadow:0 8px 24px rgba(0,0,0,0.45);font-family:system-ui,-apple-system,sans-serif;display:none";
    container.appendChild(panel);
  });
})();
