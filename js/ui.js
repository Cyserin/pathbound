// Pathbound UI Panels: Talents, Sanctuary, Chores, Shop, & GM Tools

const previousModalOpened = window.onModalOpened;
window.onModalOpened = function(modalId) {
  if (previousModalOpened) previousModalOpened(modalId);
  if (modalId === "modal-talents") renderTalentTrees();
  if (modalId === "modal-pets") renderPetSanctuary();
  if (modalId === "modal-chores") renderChoreBoard();
  if (modalId === "modal-shop") renderShop();
  if (modalId === "modal-gm") renderGMPanel();
};

// Rolls daily chores over at midnight (local time).
function ensureDailyAndQuestState(acc) {
  if (!acc) return;
  const today = window.getTodayDateKey();
  if (acc.dailyChoreDate !== today) {
    acc.dailyChoreDate = today;
    acc.completedTodayChoreIds = [];
  }
}

// 1. DUAL TALENT TREES (1 FREE RESET PER TREE, THEN PET COINS)
function renderTalentTrees() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  const pet = getActivePet();
  const classDef = GAME_DATA.characterClasses[char.charClass] || GAME_DATA.characterClasses.Beastmaster;
  const roleTalents = GAME_DATA.petRoleTalents[pet.role] || GAME_DATA.petRoleTalents.Melee;

  const charPanel = document.getElementById("char-talent-panel");
  charPanel.innerHTML = `
    <h3>${classDef.name} Class Talents</h3>
    <p><small>${classDef.desc}</small></p>
    <p style="margin:8px 0;"><strong>Unspent Points:</strong> ${char.talentPoints}</p>
    ${classDef.talents.map(t => {
      const rank = char.talents[t.id] || 0;
      return `
        <div class="talent-row">
          <div>
            <strong>${t.name}</strong> (${rank}/${t.max})<br />
            <small>${t.desc}</small>
          </div>
          <button class="btn-small" ${char.talentPoints <= 0 || rank >= t.max ? "disabled" : ""} onclick="spendCharTalent('${t.id}', ${t.max})">+</button>
        </div>
      `;
    }).join("")}
    <button class="btn-small" onclick="resetCharTalents()">
      ${char.freeResets > 0 ? "🔄 Reset (1 Free Left)" : `🔄 Reset (${char.resetCost} Coins)`}
    </button>
  `;

  const petPanel = document.getElementById("pet-talent-panel");
  petPanel.innerHTML = `
    <h3>${pet.name} — ${pet.role} Talents</h3>
    <p><small>Role-specific bonuses for ${pet.name}</small></p>
    <p style="margin:8px 0;"><strong>Unspent Points:</strong> ${pet.talentPoints}</p>
    ${roleTalents.map(t => {
      const rank = pet.talents[t.id] || 0;
      return `
        <div class="talent-row">
          <div>
            <strong>${t.name}</strong> (${rank}/${t.max})<br />
            <small>${t.desc}</small>
          </div>
          <button class="btn-small" ${pet.talentPoints <= 0 || rank >= t.max ? "disabled" : ""} onclick="spendPetTalent('${t.id}', ${t.max})">+</button>
        </div>
      `;
    }).join("")}
    <button class="btn-small" onclick="resetPetTalents()">
      ${pet.freeResets > 0 ? "🔄 Reset (1 Free Left)" : `🔄 Reset (${pet.resetCost} Coins)`}
    </button>
  `;
}

window.spendCharTalent = function(id, maxRank) {
  const char = getActiveChar();
  const cur = char.talents[id] || 0;
  if (char.talentPoints <= 0 || cur >= maxRank) return;
  char.talents[id] = cur + 1;
  char.talentPoints -= 1;
  saveState();
  renderTalentTrees();
};

window.resetCharTalents = function() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  let spent = 0;
  Object.values(char.talents).forEach(r => spent += r);
  if (spent === 0) return;

  if (char.freeResets > 0) {
    char.freeResets -= 1;
  } else {
    if (acc.coins < char.resetCost) {
      alert(`Need ${char.resetCost} Pet Coins to reset class talents.`);
      return;
    }
    acc.coins -= char.resetCost;
    char.resetCost = Math.min(500, char.resetCost + 100);
  }

  char.talentPoints += spent;
  char.talents = {};
  saveState();
  renderTalentTrees();
};

window.spendPetTalent = function(id, maxRank) {
  const pet = getActivePet();
  const cur = pet.talents[id] || 0;
  if (pet.talentPoints <= 0 || cur >= maxRank) return;
  pet.talents[id] = cur + 1;
  pet.talentPoints -= 1;
  saveState();
  renderTalentTrees();
};

window.resetPetTalents = function() {
  const acc = getActiveAccount();
  const pet = getActivePet();
  let spent = 0;
  Object.values(pet.talents).forEach(r => spent += r);
  if (spent === 0) return;

  if (pet.freeResets > 0) {
    pet.freeResets -= 1;
  } else {
    if (acc.coins < pet.resetCost) {
      alert(`Need ${pet.resetCost} Pet Coins to reset pet talents.`);
      return;
    }
    acc.coins -= pet.resetCost;
    pet.resetCost = Math.min(500, pet.resetCost + 100);
  }

  pet.talentPoints += spent;
  pet.talents = {};
  saveState();
  renderTalentTrees();
};

// 2. PET SANCTUARY & SIBLING TRADE
function renderPetSanctuary() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  const list = document.getElementById("pet-sanctuary-list");
  const siblingId = acc.id === "daughter" ? "son" : (acc.id === "son" ? "daughter" : null);

  list.innerHTML = acc.pets.map(p => {
    const isActive = p.uid === char.activePetUid;
    const artHtml = (p.art.includes("/") || p.art.endsWith(".png"))
      ? `<img src="${p.art}" alt="${p.name}" style="width:48px;height:48px;object-fit:contain;" />`
      : `<span style="font-size:2rem;">${p.art}</span>`;

    return `
      <div class="item-card">
        ${artHtml}
        <h3>${escapeHtml(p.name)}</h3>
        <p><small>Lvl ${p.level} • ${p.role} • ${"★".repeat(p.stars)}</small></p>
        <p><small>❤️ ${p.maxHp} HP • ⚔️ ${p.atk} ATK</small></p>
        <div style="margin-top:8px; display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
          <button class="btn-small" onclick="equipPet('${p.uid}')">${isActive ? "✓ Active" : "Equip"}</button>
          ${siblingId ? `<button class="btn-small" onclick="tradePetToSibling('${p.uid}', '${siblingId}')">⇄ Trade</button>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

window.equipPet = function(uid) {
  const char = getActiveChar();
  char.activePetUid = uid;
  saveState();
  if (typeof createPetBillboard === "function") createPetBillboard(getActivePet());
  renderPetSanctuary();
};

window.tradePetToSibling = function(uid, targetId) {
  const acc = getActiveAccount();
  const targetAcc = appState.accounts[targetId];
  if (acc.pets.length <= 1) {
    alert("Keep at least one pet on your roster!");
    return;
  }
  const idx = acc.pets.findIndex(p => p.uid === uid);
  if (idx === -1) return;
  const [movedPet] = acc.pets.splice(idx, 1);

  if (acc.characters[acc.activeSlotIndex].activePetUid === uid) {
    acc.characters[acc.activeSlotIndex].activePetUid = acc.pets[0].uid;
  }

  movedPet.uid = makeUid(`${targetId}_pet`);
  targetAcc.pets.push(movedPet);
  Progression.notify(targetAcc, `🎁 New pet from ${getActiveChar().name}!`, `${movedPet.name} joined your Pet Sanctuary.`, "#f472b6");
  saveState();
  if (typeof createPetBillboard === "function") createPetBillboard(getActivePet());
  renderPetSanctuary();
  alert(`Sent ${movedPet.name} to ${targetAcc.displayName}!`);
};

// 3. DAILY CHORE BOARD & CUSTOM GM MISSIONS
function buildPendingApprovalsHtml() {
  const pending = Array.isArray(appState.pendingApprovals) ? appState.pendingApprovals : [];
  if (!pending.length) {
    return "<p><small>No pending chores or bonus quests to approve right now.</small></p>";
  }
  return pending.map(item => {
    const isBonus = Boolean(item.isCustomQuest);
    const tag = isBonus ? "🌟 Bonus Quest" : "📅 Daily Chore";
    const payLabel = isBonus
      ? `+$${Number(item.usd || 0).toFixed(2)} Bonus`
      : `+$${Number(item.usd || 0).toFixed(2)} Monthly`;
    return `
      <div class="row-item" style="margin-bottom:8px;">
        <div>
          <strong>${escapeHtml(item.charName)}</strong> (${tag}): ${escapeHtml(item.title)}<br />
          <small>${payLabel} • +${item.coins || 0} Coins • +${item.xp || 0} XP</small>
        </div>
        <button class="btn-action" onclick="approveChore('${item.id}')">Approve</button>
      </div>
    `;
  }).join("");
}

function renderChoreBoard() {
  const acc = getActiveAccount();
  const list = document.getElementById("chore-list");
  if (!list || !acc) return;

  ensureDailyAndQuestState(acc);

  const choresHtml = (appState.chores || []).map(c => {
    const doneToday = acc.completedTodayChoreIds.includes(c.id);
    const alreadyPending = appState.pendingApprovals.some(
      p => p.accountId === acc.id && p.choreId === c.id && !p.isCustomQuest
    );

    let btnLabel = "Mark Done";
    let disabled = false;
    if (doneToday) {
      btnLabel = "✓ Done Today";
      disabled = true;
    } else if (alreadyPending) {
      btnLabel = "Pending Approval";
      disabled = true;
    }

    return `
      <div class="row-item">
        <div>
          <strong>${escapeHtml(c.title)}</strong> <small style="opacity:0.8;">(Daily)</small><br />
          <small>+$${Number(c.usd || 0).toFixed(2)} Monthly • +${c.coins || 0} Coins • +${c.xp || 0} XP</small>
        </div>
        <button class="btn-action" ${disabled ? "disabled" : ""} onclick="submitChore('${c.id}')">
          ${btnLabel}
        </button>
      </div>
    `;
  }).join("");

  const activeQuests = acc.customQuests.filter(q => q.status === "active" || q.status === "pending");
  const questsHtml = activeQuests.length ? `
    <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border-color, #334155);">
      <h3 style="margin-bottom:8px;">🌟 Bonus Quests / Missions (Bonus Allowance)</h3>
      ${activeQuests.map(q => {
        const isPending = q.status === "pending";
        return `
          <div class="row-item" style="margin-bottom:8px;">
            <div>
              <strong>${escapeHtml(q.title)}</strong><br />
              <small>Bonus: +$${Number(q.usd || 0).toFixed(2)} Bonus Allowance • +${q.coins || 0} Coins • +${q.xp || 0} XP</small>
            </div>
            <button class="btn-action" ${isPending ? "disabled" : ""} onclick="submitCustomQuest('${q.id}')">
              ${isPending ? "Pending Approval" : "Complete Quest"}
            </button>
          </div>
        `;
      }).join("")}
    </div>
  ` : "";

  const gmQueueSection = acc.isGM ? `
    <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border-color, #334155);">
      <h3 style="margin-bottom:8px;">🛡️ Pending Kid Approvals</h3>
      <div id="chore-board-gm-queue">${buildPendingApprovalsHtml()}</div>
    </div>
  ` : "";

  list.innerHTML = `<p style="margin-bottom:8px;"><small>📅 Daily chores reset each day (${acc.dailyChoreDate}) • Monthly: $${acc.allowanceUsd.toFixed(2)} • Bonus: $${acc.bonusAllowanceUsd.toFixed(2)}</small></p>` + choresHtml + questsHtml + gmQueueSection;
}

window.submitChore = function(choreId) {
  const acc = getActiveAccount();
  if (!acc) return;
  ensureDailyAndQuestState(acc);

  if (acc.completedTodayChoreIds.includes(choreId)) {
    alert("You already completed that chore today! Check back tomorrow.");
    renderChoreBoard();
    return;
  }

  const chore = appState.chores.find(c => c.id === choreId);
  if (!chore) return;

  const dup = appState.pendingApprovals.some(
    p => p.accountId === acc.id && p.choreId === chore.id && !p.isCustomQuest
  );
  if (dup) return;

  const activeChar = getActiveChar();

  appState.pendingApprovals.push({
    id: makeUid("req"),
    accountId: acc.id,
    charName: (activeChar && activeChar.name) || acc.displayName,
    choreId: chore.id,
    title: chore.title,
    usd: chore.usd,
    coins: chore.coins,
    xp: chore.xp,
    isCustomQuest: false
  });
  saveState();
  renderChoreBoard();
};

window.submitCustomQuest = function(questId) {
  const acc = getActiveAccount();
  if (!acc) return;
  ensureDailyAndQuestState(acc);

  const quest = acc.customQuests.find(q => q.id === questId);
  if (!quest || quest.status !== "active") return;

  quest.status = "pending";
  const activeChar = getActiveChar();

  appState.pendingApprovals.push({
    id: makeUid("req_q"),
    accountId: acc.id,
    charName: (activeChar && activeChar.name) || acc.displayName,
    choreId: quest.id,
    customQuestId: quest.id,
    title: quest.title,
    usd: quest.usd,
    coins: quest.coins,
    xp: quest.xp,
    isCustomQuest: true
  });

  saveState();
  renderChoreBoard();
};

// 4. GEAR SET SHOP (PET COINS ONLY)
function renderShop() {
  const char = getActiveChar();
  const list = document.getElementById("shop-items-list");

  list.innerHTML = GAME_DATA.gearSets.map(set => {
    const ownedPieces = (char.equippedSets && char.equippedSets[set.id]) || 0;
    return `
      <div class="item-card">
        <h3>${set.name}</h3>
        <p><small>Focus: ${set.role} • Pieces: ${ownedPieces}/3</small></p>
        <p><small>2pc: ${set.bonus2}<br />3pc: ${set.bonus3}</small></p>
        <button class="btn-action" style="margin-top:8px;" ${ownedPieces >= 3 ? "disabled" : ""} onclick="buySetPiece('${set.id}', ${set.cost})">
          ${ownedPieces >= 3 ? "Set Complete" : `Buy Piece (${set.cost} Coins)`}
        </button>
      </div>
    `;
  }).join("");
}

window.buySetPiece = function(setId, cost) {
  const acc = getActiveAccount();
  const char = getActiveChar();
  if (!char.equippedSets) char.equippedSets = {};
  const curPieces = char.equippedSets[setId] || 0;
  if (curPieces >= 3) return;
  if (acc.coins < cost) {
    alert("Not enough Pet Coins!");
    return;
  }
  acc.coins -= cost;
  char.equippedSets[setId] = curPieces + 1;
  saveState();
  renderShop();
};

// 5. GM PANEL, CUSTOM BONUS QUEST DISPATCHER, PET FORGE, & ALLOWANCE STATEMENT
function ensureGMCustomQuestBox() {
  const acc = getActiveAccount();
  if (!acc || !acc.isGM) return;

  const gmModal = document.getElementById("modal-gm");
  const leftPanel = gmModal ? gmModal.querySelectorAll(".panel-box")[0] : null;
  if (!leftPanel) return;

  if (document.getElementById("gm-custom-quest-box")) return;

  const box = document.createElement("div");
  box.id = "gm-custom-quest-box";
  box.style.marginTop = "16px";
  box.style.paddingTop = "12px";
  box.style.borderTop = "1px solid var(--border-color, #334155)";
  box.innerHTML = `
    <h3>🌟 Send Bonus Quest / Mission</h3>
    <p><small>Sends a bonus mission (like "Help your mom clean her car") that pays into Bonus Allowance.</small></p>
    <form id="gm-custom-quest-form" class="stack-form" style="margin-top:8px; display:flex; flex-direction:column; gap:8px;">
      <input type="text" id="cq-title" placeholder='e.g., "Help your mom clean her car"' required />
      <select id="cq-recipient">
        <option value="both">Both Kids (Daughter & Son)</option>
        <option value="daughter">Daughter Only</option>
        <option value="son">Son Only</option>
      </select>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <label style="flex:1; font-size:12px;">
          Bonus $
          <input type="number" id="cq-usd" step="0.25" min="0" value="1.00" style="width:100%;" />
        </label>
        <label style="flex:1; font-size:12px;">
          Pet Coins
          <input type="number" id="cq-coins" step="5" min="0" value="50" style="width:100%;" />
        </label>
        <label style="flex:1; font-size:12px;">
          XP Reward
          <input type="number" id="cq-xp" step="5" min="0" value="50" style="width:100%;" />
        </label>
      </div>
      <button type="submit" class="btn-action">🚀 Send Bonus Quest to Screen</button>
    </form>
  `;
  leftPanel.appendChild(box);

  const form = document.getElementById("gm-custom-quest-form");
  form.addEventListener("submit", e => {
    e.preventDefault();
    const title = (document.getElementById("cq-title").value || "").trim();
    const recipient = document.getElementById("cq-recipient").value;
    const usd = Math.max(0, Number(document.getElementById("cq-usd").value || 0));
    const coins = Math.max(0, Math.round(Number(document.getElementById("cq-coins").value || 0)));
    const xp = Math.max(0, Math.round(Number(document.getElementById("cq-xp").value || 0)));

    if (!title) return;

    const targets = recipient === "both"
      ? ["daughter", "son"].filter(id => appState.accounts && appState.accounts[id])
      : [recipient].filter(id => appState.accounts && appState.accounts[id]);

    targets.forEach(targetId => {
      const targetAcc = appState.accounts[targetId];
      ensureDailyAndQuestState(targetAcc);
      targetAcc.customQuests.unshift({
        id: makeUid(`cq_${targetId}`),
        title,
        usd,
        coins,
        xp,
        status: "active",
        sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      });
    });

    targets.forEach(targetId => Progression.notify(appState.accounts[targetId],
      "🌟 New Bonus Quest!", `${title} (+$${usd.toFixed(2)} Bonus, +${coins} Coins)`, "#38bdf8"));
    const whoLabel = recipient === "both" ? "Daughter & Son" : appState.accounts[recipient].displayName;
    window.pushRealmChat("Bonus Quest", `New Mission for ${whoLabel}: "${title}" (+$${usd.toFixed(2)} Bonus, +${coins} Coins)!`, true);

    saveState();
    form.reset();
    document.getElementById("cq-usd").value = "1.00";
    document.getElementById("cq-coins").value = "50";
    document.getElementById("cq-xp").value = "50";
    alert(`Sent bonus quest "${title}" to ${recipient === "both" ? "Daughter & Son" : appState.accounts[recipient].displayName}!`);
    renderChoreBoard();
  });
}

function ensureGMPeltPicker() {
  const char = getActiveChar();
  if (!char || !getActiveAccount().isGM) return;

  const gmModal = document.getElementById("modal-gm");
  const rightPanel = gmModal ? gmModal.querySelectorAll(".panel-box")[1] : null;
  if (!rightPanel) return;

  const existing = document.getElementById("gm-pelt-picker-box");
  if (existing) existing.remove();

  const box = document.createElement("div");
  box.id = "gm-pelt-picker-box";
  box.style.marginTop = "14px";
  box.innerHTML = `
    <hr style="margin-bottom:10px; border-color:var(--border-color);" />
    <h3>🐾 Citadel Beast-Kin Appearance</h3>
    <div class="stack-form" style="margin-top:8px;">
      <select id="gm-pelt-select" onchange="updatePeltStyle(this.value)">
        <option value="wolf" ${char.peltStyle === "wolf" ? "selected" : ""}>🐺 Wolf-Pelt Warden</option>
        <option value="gryphon" ${char.peltStyle === "gryphon" ? "selected" : ""}>🦅 Gryphon Wing-Mantle</option>
        <option value="bear" ${char.peltStyle === "bear" ? "selected" : ""}>🐻 Iron Bear Claws</option>
        <option value="shadow" ${char.peltStyle === "shadow" ? "selected" : ""}>🐈‍⬛ Shadow Stalker Hood</option>
      </select>
    </div>
  `;
  rightPanel.appendChild(box);
}

window.updatePeltStyle = function(style) {
  const char = getActiveChar();
  if (!char) return;
  char.peltStyle = style;
  saveState();
  if (typeof buildThemeWorld === "function") buildThemeWorld();
};

function renderGMPanel() {
  const queueEl = document.getElementById("gm-approval-queue");
  if (queueEl) {
    queueEl.innerHTML = buildPendingApprovalsHtml();
  }

  ensureGMCustomQuestBox();
  ensureGMPeltPicker();
}

window.approveChore = function(reqId) {
  const idx = appState.pendingApprovals.findIndex(r => r.id === reqId);
  if (idx === -1) return;
  const [req] = appState.pendingApprovals.splice(idx, 1);
  const targetAcc = appState.accounts[req.accountId];
  if (!targetAcc) return;

  ensureDailyAndQuestState(targetAcc);
  const isBonus = Boolean(req.isCustomQuest);

  if (isBonus) {
    const q = targetAcc.customQuests.find(item => item.id === req.customQuestId);
    if (q) q.status = "completed";
  } else if (!targetAcc.completedTodayChoreIds.includes(req.choreId)) {
    targetAcc.completedTodayChoreIds.push(req.choreId);
  }

  Progression.completeChore(targetAcc, {
    title: req.title,
    usd: Number(req.usd) || 0,
    coins: Number(req.coins) || 0,
    xp: Number(req.xp) || 0,
    isBonusQuest: isBonus
  });

  if (targetAcc.id !== currentUserId) {
    showPathboundToast(`✅ Approved for ${targetAcc.displayName}`, req.title, "#4ade80");
  }
  renderGMPanel();
  renderChoreBoard();
};

document.getElementById("gm-pet-forge-form").addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("forge-pet-name").value.trim();
  const role = document.getElementById("forge-pet-role").value;
  const art = document.getElementById("forge-pet-art").value.trim() || "🐉";
  const recipientId = document.getElementById("forge-recipient").value;

  const targetAcc = appState.accounts[recipientId];
  targetAcc.pets.push(createPet({ name, species: name, role, art, originTheme: "citadel" }, recipientId));
  if (recipientId !== currentUserId) {
    Progression.notify(targetAcc, "🐉 A gift from Dad!", `${name} (${role}) joined your Pet Sanctuary.`, "#f472b6");
  }
  saveState();
  e.target.reset();
  document.getElementById("forge-pet-art").value = "🐉";
  alert(`Forged and sent ${name} (${role}) to ${targetAcc.displayName}!`);
});

document.getElementById("btn-gm-coins").addEventListener("click", () => {
  getActiveAccount().coins += 500;
  saveState();
});

document.getElementById("btn-gm-level").addEventListener("click", () => {
  const acc = getActiveAccount();
  Progression.levelUpChar(acc, getActiveChar());
  Progression.levelUpPet(acc, getActivePet());
  saveState();
  if (window.refreshPathboundLoops) window.refreshPathboundLoops();
});

document.getElementById("btn-gm-reset-chores").addEventListener("click", () => {
  ["daughter", "son"].forEach(id => {
    const acc = appState.accounts[id];
    acc.completedTodayChoreIds = [];
  });
  appState.pendingApprovals = appState.pendingApprovals.filter(r => r.isCustomQuest);
  saveState();
  renderGMPanel();
  showPathboundToast("Daily chores reset", "Both kids can submit today's chores again.", "#facc15");
});

document.getElementById("btn-gm-clear-quests").addEventListener("click", () => {
  let removed = 0;
  ["daughter", "son"].forEach(id => {
    const acc = appState.accounts[id];
    const before = acc.customQuests.length;
    acc.customQuests = acc.customQuests.filter(q => q.status !== "completed");
    removed += before - acc.customQuests.length;
  });
  saveState();
  showPathboundToast("Bonus quests cleaned up", `Removed ${removed} finished quest(s).`, "#facc15");
});

document.getElementById("btn-mark-paid").addEventListener("click", () => {
  const lines = ["daughter", "son"].map(id => {
    const a = appState.accounts[id];
    return `${a.displayName}: $${(a.allowanceUsd + a.bonusAllowanceUsd).toFixed(2)}`;
  }).join("\n");
  if (!confirm(`Mark these as paid and start a new month?\n\n${lines}\n\nPrint the statement first if you want a copy.`)) return;
  ["daughter", "son"].forEach(id => {
    const a = appState.accounts[id];
    a.payouts.push({
      date: new Date().toLocaleDateString(),
      monthly: a.allowanceUsd,
      bonus: a.bonusAllowanceUsd,
      items: a.approvedHistory.length
    });
    Progression.notify(a, "💵 Allowance paid!",
      `Dad paid out $${(a.allowanceUsd + a.bonusAllowanceUsd).toFixed(2)}. New month starts now!`, "#4ade80");
    a.allowanceUsd = 0;
    a.bonusAllowanceUsd = 0;
    a.approvedHistory = [];
  });
  saveState();
  showPathboundToast("New month started", "Balances reset to $0.00. Past payouts are saved.", "#4ade80");
});

document.getElementById("btn-gm-rift").addEventListener("click", () => {
  appState.crossoverActive = !appState.crossoverActive;
  saveState();
  alert(`Crossover Rift is now ${appState.crossoverActive ? "ACTIVE" : "OFF"}.`);
});

document.getElementById("btn-print-statement").addEventListener("click", () => {
  const area = document.getElementById("print-statement-area");
  const rowsHtml = ["daughter", "son"].map(id => {
    const acc = appState.accounts[id];
    ensureDailyAndQuestState(acc);
    const monthlyAmt = Number(acc.allowanceUsd || 0);
    const bonusAmt = Number(acc.bonusAllowanceUsd || 0);
    const totalAmt = monthlyAmt + bonusAmt;

    const items = acc.approvedHistory.length
      ? acc.approvedHistory.map(h => `<li>${escapeHtml(h.date)}: ${escapeHtml(h.title)} ($${Number(h.usd || 0).toFixed(2)})</li>`).join("")
      : "<li>No approved chores or bonus quests logged yet.</li>";

    return `
      <h3>${acc.displayName}</h3>
      <p>
        <strong>Monthly Allowance:</strong> $${monthlyAmt.toFixed(2)}<br />
        <strong>Bonus Allowance:</strong> $${bonusAmt.toFixed(2)}<br />
        <strong>Total Payout:</strong> $${totalAmt.toFixed(2)}
      </p>
      <ul>${items}</ul>
    `;
  }).join("<hr />");

  area.innerHTML = `
    <h2>Pathbound — Allowance & Bonus Statement</h2>
    <p>Generated: ${new Date().toLocaleDateString()}</p>
    <hr />
    ${rowsHtml}
  `;
  window.print();
});
