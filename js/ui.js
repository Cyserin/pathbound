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
        <h3>${p.name}</h3>
        <p><small>Lvl ${p.level} • ${p.role}</small></p>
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

  movedPet.uid = `${targetId}_pet_${Date.now()}`;
  targetAcc.pets.push(movedPet);
  saveState();
  if (typeof createPetBillboard === "function") createPetBillboard(getActivePet());
  renderPetSanctuary();
  alert(`Sent ${movedPet.name} to ${targetAcc.displayName}!`);
};

// 3. CHORE BOARD (SEPARATE FROM MOVEMENT; GRANTS ALLOWANCE & 2X LOOT)
function renderChoreBoard() {
  const acc = getActiveAccount();
  const list = document.getElementById("chore-list");
  list.innerHTML = appState.chores.map(c => {
    const alreadyPending = appState.pendingApprovals.some(p => p.accountId === acc.id && p.choreId === c.id);
    return `
      <div class="row-item">
        <div>
          <strong>${c.title}</strong><br />
          <small>+$${c.usd.toFixed(2)} Allowance • +${c.coins} Coins • +${c.xp} XP • 2x Loot Boost</small>
        </div>
        <button class="btn-action" ${alreadyPending ? "disabled" : ""} onclick="submitChore('${c.id}')">
          ${alreadyPending ? "Pending Approval" : "Mark Done"}
        </button>
      </div>
    `;
  }).join("");
}

window.submitChore = function(choreId) {
  const acc = getActiveAccount();
  const chore = appState.chores.find(c => c.id === choreId);
  if (!chore) return;

  appState.pendingApprovals.push({
    id: `req_${Date.now()}`,
    accountId: acc.id,
    charName: getActiveChar().name,
    choreId: chore.id,
    title: chore.title,
    usd: chore.usd,
    coins: chore.coins,
    xp: chore.xp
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

// 5. GM PANEL, PET FORGE, BEAST-KIN APPEARANCE, & PRINTABLE ALLOWANCE STATEMENT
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
  if (!appState.pendingApprovals.length) {
    queueEl.innerHTML = "<p><small>No pending chores to approve right now.</small></p>";
  } else {
    queueEl.innerHTML = appState.pendingApprovals.map(item => `
      <div class="row-item" style="margin-bottom:8px;">
        <div>
          <strong>${item.charName}</strong>: ${item.title}<br />
          <small>+$${item.usd.toFixed(2)} • +${item.coins} Coins • +${item.xp} XP</small>
        </div>
        <button class="btn-action" onclick="approveChore('${item.id}')">Approve</button>
      </div>
    `).join("");
  }

  ensureGMPeltPicker();
}

window.approveChore = function(reqId) {
  const idx = appState.pendingApprovals.findIndex(r => r.id === reqId);
  if (idx === -1) return;
  const [req] = appState.pendingApprovals.splice(idx, 1);
  const targetAcc = appState.accounts[req.accountId];
  if (!targetAcc) return;
  const targetChar = targetAcc.characters[targetAcc.activeSlotIndex];
  const targetPet = targetAcc.pets.find(p => p.uid === targetChar.activePetUid) || targetAcc.pets[0];

  targetAcc.allowanceUsd += req.usd;
  targetAcc.coins += req.coins;
  targetAcc.lootBoostUntil = Date.now() + 2 * 60 * 60 * 1000;
  targetChar.xp += req.xp;
  if (targetPet) targetPet.xp += req.xp;

  targetAcc.approvedHistory.push({
    date: new Date().toLocaleDateString(),
    title: req.title,
    usd: req.usd
  });

  if (typeof window.onPathboundChoreCompleted === "function" && appState && typeof appState.activeAccountId === "string") {
    const prevActiveId = appState.activeAccountId;
    appState.activeAccountId = req.accountId;
    try {
      window.onPathboundChoreCompleted(req.title, req.coins || 30, req.usd || 1.0);
    } finally {
      appState.activeAccountId = prevActiveId;
    }
  }

  saveState();
  renderGMPanel();
};

document.getElementById("gm-pet-forge-form").addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("forge-pet-name").value.trim();
  const role = document.getElementById("forge-pet-role").value;
  const art = document.getElementById("forge-pet-art").value.trim() || "🐉";
  const recipientId = document.getElementById("forge-recipient").value;

  const targetAcc = appState.accounts[recipientId];
  targetAcc.pets.push({
    uid: `${recipientId}_pet_${Date.now()}`,
    name,
    species: name,
    role,
    art,
    originTheme: "citadel",
    level: 1,
    xp: 0,
    talentPoints: 1,
    talents: {},
    freeResets: 1,
    resetCost: 100
  });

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
  const char = getActiveChar();
  const pet = getActivePet();
  char.level += 1;
  char.talentPoints += 1;
  pet.level += 1;
  pet.talentPoints += 1;
  saveState();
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
    const items = acc.approvedHistory.length
      ? acc.approvedHistory.map(h => `<li>${h.date}: ${h.title} ($${h.usd.toFixed(2)})</li>`).join("")
      : "<li>No approved chores logged yet.</li>";
    return `
      <h3>${acc.displayName} — Total Allowance Due: $${acc.allowanceUsd.toFixed(2)}</h3>
      <ul>${items}</ul>
    `;
  }).join("<hr />");

  area.innerHTML = `
    <h2>Pathbound — Monthly Allowance Statement</h2>
    <p>Generated: ${new Date().toLocaleDateString()}</p>
    <hr />
    ${rowsHtml}
  `;
  window.print();
});
