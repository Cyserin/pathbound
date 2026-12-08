// Pathbound UI Panels: Talents, Sanctuary, Chores, Shop, & GM Tools

const previousModalOpened = window.onModalOpened;
window.onModalOpened = function(modalId) {
  if (previousModalOpened) previousModalOpened(modalId);
  if (modalId === "modal-talents") renderTalentTrees();
  if (modalId === "modal-pets") renderPetSanctuary();
  if (modalId === "modal-chores") renderChoreBoard();
  if (modalId === "modal-shop") renderShop();
  if (modalId === "modal-gm") { renderGMPanel(); renderGMLogins(); }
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

  renderPetTalentPanel(acc, pet);
}

// Phase 5: shared ROLE talent trees. Every pet of a role uses the same tree;
// each pet's Attunement decides how strongly it uses it.
let talentRoleView = null;
function attuneBarHtml(pet) {
  const a = typeof pet.attune === "number" ? pet.attune : 100;
  return `<div class="attune-bar" title="Attunement ${a}%"><div style="width:${a}%"></div></div>`;
}

function renderPetTalentPanel(acc, pet) {
  const petPanel = document.getElementById("pet-talent-panel");
  if (!pet || !window.PetMastery) {
    petPanel.innerHTML = "<h3>Pet Talents</h3><p><small>Hatch your egg to unlock pet talents!</small></p>";
    return;
  }
  PetMastery.ensureAccount(acc);
  const ownedRoles = PetMastery.ROLES.filter(r => acc.pets.some(p => p.role === r));
  if (!talentRoleView || !ownedRoles.includes(talentRoleView)) talentRoleView = pet.role;
  const role = talentRoleView;
  const tree = PetMastery.TREES[role];
  const ranks = acc.roleTalents[role] || {};
  const mastery = PetMastery.masteryLevel(acc, role);
  const free = PetMastery.pointsFree(acc, role);
  const rs = acc.roleResets[role];
  const trait = PetMastery.traitFor(pet.species, pet.role);
  const rolePets = acc.pets.filter(p => p.role === role);

  const tabs = ownedRoles.map(r => `<button class="btn-small role-tab ${r === role ? "active" : ""}" onclick="viewRoleTalents('${r}')">${PetMastery.ROLE_ICONS[r]} ${r}${PetMastery.pointsFree(acc, r) ? ` <span class="pip">${PetMastery.pointsFree(acc, r)}</span>` : ""}</button>`).join("");

  const tiers = [1, 2, 3].map(tier => {
    const open = PetMastery.tierUnlocked(acc, role, tier);
    const rows = tree.filter(t => t.tier === tier).map(t => {
      const r = ranks[t.id] || 0;
      const can = PetMastery.canSpend(acc, role, t.id);
      return `
        <div class="talent-row ${open ? "" : "locked"}">
          <div>
            <strong>${t.icon} ${t.name}</strong> (${r}/${t.max})${t.special ? ` <span class="special-tag" title="Works when a pet is ${PetMastery.SPECIAL_ATTUNE}%+ attuned">★ Special</span>` : ""}<br />
            <small>${t.desc}</small>
          </div>
          <button class="btn-small" ${can ? "" : "disabled"} onclick="spendRoleTalent('${role}', '${t.id}')">+</button>
        </div>`;
    }).join("");
    return `<div class="talent-tier"><div class="tier-label">${open ? `Tier ${tier}` : `🔒 Tier ${tier} — needs ${role} Mastery ${PetMastery.TIER_LEVELS[tier - 1]}`}</div>${rows}</div>`;
  }).join("");

  petPanel.innerHTML = `
    <h3>🐾 Pet Talents — shared by role</h3>
    <div class="role-tabs">${tabs}</div>
    <div class="pet-talent-head">
      <div>
        <strong>${escapeHtml(pet.name)}</strong> <small>(${pet.role}, Lvl ${pet.level})</small><br />
        <span class="trait-chip" title="${escapeHtml(trait.desc)}">${trait.icon} ${escapeHtml(trait.name)}</span>
        <small>${escapeHtml(trait.desc)}</small>
      </div>
      <div class="attune-wrap">
        <small>🔗 Attunement ${pet.attune}%</small>
        ${attuneBarHtml(pet)}
        <small class="muted">${pet.role === role ? `Talents work at ${pet.attune}% power. Win battles to raise it!` : `Your active pet is a ${pet.role}, so this tree isn't in use right now.`}</small>
      </div>
    </div>
    <p style="margin:8px 0;"><strong>${PetMastery.ROLE_ICONS[role]} ${role} Mastery:</strong> ${mastery} • <strong>Points:</strong> ${free}
      <br /><small class="muted">Mastery = your highest ${role} pet's level. Every ${role} pet you own (${rolePets.length}) shares these talents.</small></p>
    ${tiers}
    <button class="btn-small" onclick="resetRoleTalents('${role}')">
      ${rs.free > 0 ? `🔄 Reset ${role} (1 Free Left)` : `🔄 Reset ${role} (${rs.cost} Coins)`}
    </button>
  `;
}

window.viewRoleTalents = function(role) {
  talentRoleView = role;
  renderPetTalentPanel(getActiveAccount(), getActivePet());
};

window.spendRoleTalent = function(role, id) {
  const acc = getActiveAccount();
  if (!PetMastery.spend(acc, role, id)) return;
  saveState();
  renderTalentTrees();
};

window.resetRoleTalents = function(role) {
  const acc = getActiveAccount();
  const res = PetMastery.reset(acc, role);
  if (!res.ok) { if (res.reason !== "Nothing to reset.") alert(res.reason); return; }
  saveState();
  renderTalentTrees();
};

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

// 2. PET SANCTUARY & SIBLING TRADE
function renderPetSanctuary() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  const list = document.getElementById("pet-sanctuary-list");
  const siblingId = acc.id === "daughter" ? "son" : (acc.id === "son" ? "daughter" : null);

  if (!acc.pets.length) {
    list.innerHTML = "<p>No pets yet — find the egg in the Hatchery Nest!</p>";
    return;
  }
  list.innerHTML = acc.pets.map(p => {
    const isActive = p.uid === char.activePetUid;
    const portrait = window.Creatures && !(p.art.includes("/") || p.art.endsWith(".png")) ? Creatures.portraitHtml(p.species, p.art, p.name) : null;
    const artHtml = portrait ? `<div class="sanctuary-portrait">${portrait}</div>` : (p.art.includes("/") || p.art.endsWith(".png"))
      ? `<img src="${p.art}" alt="${p.name}" style="width:48px;height:48px;object-fit:contain;" />`
      : `<span style="font-size:2rem;">${p.art}</span>`;

    return `
      <div class="item-card">
        ${artHtml}
        <h3>${escapeHtml(p.name)}${window.Ascension && Ascension.rankOf(p) ? ` <span class="asc-mark">${Ascension.stars(p)}</span>` : ""}</h3>
        <p><small>Lvl ${p.level} • ${p.role} • ${"★".repeat(p.stars)}</small></p>
        <p><small>❤️ ${p.maxHp} HP • ⚔️ ${p.atk} ATK</small></p>
        ${window.PetMastery ? (() => {
          const t = PetMastery.traitFor(p.species, p.role);
          const cu = PetMastery.catchUpMult(acc, p);
          return `<p><span class="trait-chip" title="${escapeHtml(t.desc)}">${t.icon} ${escapeHtml(t.name)}</span>${cu > 1 ? ` <span class="trait-chip catchup-chip" title="Behind your best pet — earns bonus XP">🚀 ${cu.toFixed(2).replace(/0$/, "")}× XP</span>` : ""}</p>
            <div class="attune-line"><small>🔗 ${p.attune}%</small>${attuneBarHtml(p)}</div>`;
        })() : ""}
        ${window.Ascension ? Ascension.cardHtml(acc, p) : ""}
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

  Realm.sendEvent(targetId, { type: "petGift", pet: movedPet, from: getActiveChar().name });
  saveState();
  if (typeof createPetBillboard === "function") createPetBillboard(getActivePet());
  renderPetSanctuary();
  showPathboundToast("🎁 Pet sent!", `${movedPet.name} is on the way to ${targetAcc ? targetAcc.displayName : "your sibling"}.`, "#f472b6");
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
        <div style="display:flex;gap:6px;">
          <button class="btn-action" onclick="approveChore('${item.id}')">Approve</button>
          <button class="btn-small" onclick="denyChore('${item.id}')" title="Remove without paying">✕</button>
        </div>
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
  if (acc.isPlaytest) { showPathboundToast("🧪 Playtest", "Chores are switched off in Playtest — they'd land in your approval queue.", "#94a3b8"); return; }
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

  const req = {
    id: makeUid("req"),
    accountId: acc.id,
    charName: (activeChar && activeChar.name) || acc.displayName,
    choreId: chore.id,
    title: chore.title,
    usd: chore.usd,
    coins: chore.coins,
    xp: chore.xp,
    isCustomQuest: false,
    day: window.getTodayDateKey(),
    ts: Date.now()
  };
  appState.pendingApprovals.push(req);
  Realm.addPending(req);
  showPathboundToast("📨 Sent to Dad for approval", chore.title, "#facc15");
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

  const req = {
    id: makeUid("req_q"),
    accountId: acc.id,
    charName: (activeChar && activeChar.name) || acc.displayName,
    choreId: quest.id,
    customQuestId: quest.id,
    title: quest.title,
    usd: quest.usd,
    coins: quest.coins,
    xp: quest.xp,
    isCustomQuest: true,
    ts: Date.now()
  };
  appState.pendingApprovals.push(req);
  Realm.addPending(req);
  saveState();
  renderChoreBoard();
};

// 4. GEAR SET SHOP (PET COINS ONLY)
function renderShop() {
  const acc = getActiveAccount();
  const char = getActiveChar();
  const list = document.getElementById("shop-items-list");
  const owned = getOwnedLooks(acc, char.charClass);
  const price = Math.round(GAME_DATA.wardrobePrice * (char.charClass === "Merchant" ? 0.9 : 1) * (1 - 0.1 * ((char.talents && char.talents.mc_haggle) || 0)));

  const wardrobe = Object.entries(GAME_DATA.looks).map(([id, l]) => {
    const has = owned.includes(id);
    return `
      <div class="item-card">
        <span style="font-size:2rem;">👕</span>
        <h3>${l.label} Outfit</h3>
        <p><small>Cosmetic — wear it with 🎨 Change My Look</small></p>
        <button class="btn-action" style="margin-top:8px;" ${has ? "disabled" : ""} onclick="buyOutfit('${id}', ${price})">
          ${has ? "✓ Owned" : `Buy (${price} Coins)`}
        </button>
      </div>`;
  }).join("");

  const mounts = window.Travel ? Travel.shopHtml(acc, char) : "";
  list.innerHTML = `${mounts}<h3 style="grid-column:1/-1;margin-top:8px;">👕 Wardrobe</h3>${wardrobe}<h3 style="grid-column:1/-1;margin-top:8px;">⚔️ Gear Sets</h3>` + GAME_DATA.gearSets.map(set => {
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

window.buyOutfit = function(lookId, cost) {
  const acc = getActiveAccount();
  if (acc.coins < cost) {
    showPathboundToast("Not enough Pet Coins", `This outfit costs ${cost} coins.`, "#f87171");
    return;
  }
  acc.coins -= cost;
  acc.ownedLooks.push(lookId);
  saveState();
  renderShop();
  showPathboundToast("👕 New outfit!", `${GAME_DATA.looks[lookId].label} added. Wear it from 👤 Slots → 🎨 Change My Look.`, "#f472b6");
};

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

    const targets = recipient === "both" ? ["daughter", "son"] : [recipient];

    targets.forEach(targetId => {
      Realm.sendEvent(targetId, { type: "questAssigned", quest: {
        id: makeUid(`cq_${targetId}`),
        title,
        usd,
        coins,
        xp,
        status: "active",
        sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      } });
    });

    const whoLabel = recipient === "both" ? "Daughter & Son" : (recipient === "son" ? "Son" : "Daughter");
    window.pushRealmChat("Bonus Quest", `New Mission for ${whoLabel}: "${title}" (+$${usd.toFixed(2)} Bonus, +${coins} Coins)!`, true);

    saveState();
    form.reset();
    document.getElementById("cq-usd").value = "1.00";
    document.getElementById("cq-coins").value = "50";
    document.getElementById("cq-xp").value = "50";
    showPathboundToast("🚀 Bonus quest sent", `"${title}" → ${whoLabel}`, "#38bdf8");
  });
}

function renderGMPanel() {
  const queueEl = document.getElementById("gm-approval-queue");
  if (queueEl) {
    queueEl.innerHTML = buildPendingApprovalsHtml();
  }

  ensureGMCustomQuestBox();
}

// Phase 12: 🔑 Player Logins — Dad sets each kid's username + password.
async function renderGMLogins() {
  const box = document.getElementById("gm-logins");
  if (!box || !window.Auth) return;
  const names = await Auth.usernamesById();
  box.innerHTML = KID_PROFILES.map(p => {
    const user = names[p.id];
    const acc = appState.accounts[p.id];
    const char = acc && acc.characters[acc.activeSlotIndex];
    return `<div class="gm-login-row" data-kid="${p.id}">
      <div class="gm-login-head">${p.icon} <b>${p.label}</b>${char ? ` <small>(${escapeHtml(char.name)} • Lvl ${char.level})</small>` : ""}
        — ${user ? `username <b class="gm-login-user">${escapeHtml(user)}</b>` : `<span class="gm-login-none">no login yet — they can make one with ✨ Create Account, or set it here</span>`}</div>
      <div class="gm-login-form">
        <input type="text" class="gm-login-name" maxlength="16" placeholder="Username" value="${escapeHtml(user || "")}" autocapitalize="none" autocomplete="off" />
        <input type="text" class="gm-login-pass" maxlength="40" placeholder="${user ? "New password" : "Password"}" autocomplete="off" />
        <button class="btn-small gm-login-save">💾 ${user ? "Update" : "Set"} Login</button>
        ${user ? `<button class="btn-small gm-login-kick" title="Every device they're signed in on has to sign in again">🚪 Sign Out All Devices</button>
        <button class="btn-small gm-login-remove" title="Frees this account so they can make a new login on the sign-in screen (progress is kept)">🗑️ Remove Login</button>` : ""}
      </div>
      <small class="gm-login-msg"></small>
    </div>`;
  }).join("");
  box.querySelectorAll(".gm-login-row").forEach(row => {
    const id = row.dataset.kid;
    const msg = row.querySelector(".gm-login-msg");
    row.querySelector(".gm-login-save").addEventListener("click", async () => {
      const name = row.querySelector(".gm-login-name").value;
      const pass = row.querySelector(".gm-login-pass").value;
      const res = await Auth.gmSetLogin(id, name, pass);
      if (!res.ok) { msg.textContent = `⚠️ ${res.msg}`; return; }
      showPathboundToast("🔑 Login saved", `${KID_PROFILES.find(p => p.id === id).label} signs in as "${res.user}".`, "#4ade80");
      renderGMLogins();
    });
    const kick = row.querySelector(".gm-login-kick");
    if (kick) kick.addEventListener("click", async () => {
      if (!confirm("Sign them out on every device? They'll need their username + password to get back in.")) return;
      const res = await Auth.gmSignOutEverywhere(id);
      msg.textContent = res.ok ? "✅ Signed out everywhere (takes effect next time the game opens)." : `⚠️ ${res.msg}`;
    });
    const remove = row.querySelector(".gm-login-remove");
    if (remove) remove.addEventListener("click", async () => {
      if (!confirm("Remove this login? Their progress stays. They (or you) can then make a new username + password — on the sign-in screen with ✨ Create Account, or here.")) return;
      await Auth.gmRemoveLogin(id);
      showPathboundToast("🗑️ Login removed", "That account can make a new login now.", "#facc15");
      renderGMLogins();
    });
  });
}

window.approveChore = function(reqId) {
  const idx = appState.pendingApprovals.findIndex(r => r.id === reqId);
  if (idx === -1) return;
  const [req] = appState.pendingApprovals.splice(idx, 1);
  // Clear out any duplicate copies of the same daily chore.
  if (!req.isCustomQuest) {
    appState.pendingApprovals
      .filter(r => !r.isCustomQuest && r.accountId === req.accountId && r.choreId === req.choreId && r.day === req.day)
      .forEach(dup => { Realm.removePending(dup.id); });
    appState.pendingApprovals = appState.pendingApprovals.filter(r =>
      r.isCustomQuest || !(r.accountId === req.accountId && r.choreId === req.choreId && r.day === req.day));
  }
  Realm.removePending(req.id);
  Realm.sendEvent(req.accountId, { type: "choreApproved", req });
  showPathboundToast(`✅ Approved for ${req.charName}`, `${req.title} — they'll get it next time the game checks in.`, "#4ade80");
  renderGMPanel();
  renderChoreBoard();
};

window.denyChore = function(reqId) {
  const idx = appState.pendingApprovals.findIndex(r => r.id === reqId);
  if (idx === -1) return;
  const [req] = appState.pendingApprovals.splice(idx, 1);
  Realm.removePending(req.id);
  renderGMPanel();
};

document.getElementById("gm-pet-forge-form").addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("forge-pet-name").value.trim();
  const role = document.getElementById("forge-pet-role").value;
  const art = document.getElementById("forge-pet-art").value.trim() || "🐉";
  const recipientId = document.getElementById("forge-recipient").value;

  const pet = createPet({ name, species: name, role, art, originTheme: "citadel" }, recipientId);
  if (recipientId === currentUserId) getActiveAccount().pets.push(pet);
  else Realm.sendEvent(recipientId, { type: "petGift", pet, from: "Dad" });
  saveState();
  e.target.reset();
  document.getElementById("forge-pet-art").value = "🐉";
  showPathboundToast("🔨 Pet forged!", `${name} (${role}) sent.`, "#f472b6");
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
  ["daughter", "son"].forEach(id => Realm.sendEvent(id, { type: "resetChores" }));
  appState.pendingApprovals.filter(r => !r.isCustomQuest).forEach(r => Realm.removePending(r.id));
  appState.pendingApprovals = appState.pendingApprovals.filter(r => r.isCustomQuest);
  renderGMPanel();
  showPathboundToast("Daily chores reset", "Both kids can submit today's chores again.", "#facc15");
});

document.getElementById("btn-gm-clear-quests").addEventListener("click", () => {
  ["daughter", "son"].forEach(id => Realm.sendEvent(id, { type: "clearQuests" }));
  showPathboundToast("Bonus quests cleaned up", "Finished quests will clear next time each kid plays.", "#facc15");
});

document.getElementById("btn-gm-reset-kid").addEventListener("click", async () => {
  const id = document.getElementById("gm-reset-kid-select").value;
  const label = id === "son" ? "Son" : "Daughter";
  if (!confirm(`Erase ALL of ${label}'s progress and start them over at character creation?`)) return;
  const fresh = createNewPlayerAccount(id, label);
  fresh.updatedAt = Date.now() + 60000;
  fresh.updatedBy = "gm-reset";
  await Realm.safe(() => Realm.backend.set(`accounts/${id}`, fresh));
  await Realm.safe(() => Realm.backend.remove(`inbox/${id}`));
  appState.pendingApprovals.filter(r => r.accountId === id).forEach(r => Realm.removePending(r.id));
  appState.pendingApprovals = appState.pendingApprovals.filter(r => r.accountId !== id);
  appState.accounts[id] = fresh;
  showPathboundToast("Profile reset", `${label} will start fresh at character creation.`, "#facc15");
  renderGMPanel();
});

document.getElementById("btn-mark-paid").addEventListener("click", () => {
  const kids = ["daughter", "son"].map(id => appState.accounts[id]).filter(Boolean);
  if (!kids.length) return;
  const lines = kids.map(a => `${a.displayName}: $${(a.allowanceUsd + a.bonusAllowanceUsd).toFixed(2)}`).join("\n");
  if (!confirm(`Mark these as paid and start a new month?\n\n${lines}\n\nPrint the statement first if you want a copy.`)) return;
  kids.forEach(a => Realm.sendEvent(a.id, { type: "payout", monthly: a.allowanceUsd, bonus: a.bonusAllowanceUsd }));
  showPathboundToast("New month started", "Balances reset the next time each kid plays. Payout history is kept.", "#4ade80");
});

document.getElementById("btn-gm-spire-keys").addEventListener("click", () => { if (window.Spire) Spire.gmRefillKeys(); });
document.getElementById("btn-gm-spire-skip").addEventListener("click", () => {
  if (!window.Spire) return;
  Spire.gmSkipFloors(5);
  if (window.refreshSpireGate) window.refreshSpireGate();
});

document.getElementById("btn-gm-sigils").addEventListener("click", () => { if (window.SpireShop) SpireShop.gmSigils(50); });
document.getElementById("btn-gm-ascend-ready").addEventListener("click", () => { if (window.Ascension) Ascension.gmReady(); });
document.getElementById("btn-gm-spire-week").addEventListener("click", () => { if (window.Spire) Spire.gmShiftWeek(); });
// Phase 9: Journey / Bounty test tools (act on Dad's own hero).
document.getElementById("btn-gm-journey-skip").addEventListener("click", () => { if (window.Journey) Journey.gmSkip(); });
document.getElementById("btn-gm-journey-reset").addEventListener("click", () => { if (window.Journey) Journey.gmReset(); });
document.getElementById("btn-gm-bounties").addEventListener("click", () => { if (window.Journey) Journey.gmFinishBounties(); });
document.getElementById("btn-gm-bounties-new").addEventListener("click", () => { if (window.Journey) Journey.gmNewBounties(); });
// Phase 11: side quests + first-time tips.
document.getElementById("btn-gm-side-finish").addEventListener("click", () => { if (window.SideQuests) SideQuests.gmFinish(); });
document.getElementById("btn-gm-side-reset").addEventListener("click", () => { if (window.SideQuests) SideQuests.gmReset(); });
document.getElementById("btn-gm-tips-reset").addEventListener("click", () => { if (window.Tips) Tips.gmReset(); });

document.getElementById("btn-gm-rift").addEventListener("click", () => {
  appState.crossoverActive = !appState.crossoverActive;
  Realm.saveMeta();
  showPathboundToast("Crossover Rift", appState.crossoverActive ? "ACTIVE — creatures from other paths can appear." : "OFF", "#a78bfa");
});

document.getElementById("btn-print-statement").addEventListener("click", () => {
  const area = document.getElementById("print-statement-area");
  const rowsHtml = ["daughter", "son"].filter(id => appState.accounts[id]).map(id => {
    const acc = appState.accounts[id];
    const monthlyAmt = Number(acc.allowanceUsd || 0);
    const bonusAmt = Number(acc.bonusAllowanceUsd || 0);
    const totalAmt = monthlyAmt + bonusAmt;

    const items = acc.approvedHistory.length
      ? acc.approvedHistory.map(h => `<li>${escapeHtml(h.date)}: ${escapeHtml(h.title)} ($${Number(h.usd || 0).toFixed(2)})</li>`).join("")
      : "<li>No approved chores or bonus quests logged yet.</li>";

    return `
      <h3>${escapeHtml(acc.displayName)}${acc.characters[0] ? ` (${escapeHtml(acc.characters[0].name)})` : ""}</h3>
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

// =====================================================================
// 6. PHASE 10 — 🧪 PLAYTEST ("Play as a Kid")
// Dad's GM Forge switches to a hidden kid-style profile. It plays exactly like the
// kids' game (no GM bypasses) until he flips GM Powers on to fix something.
// =====================================================================
window.Playtest = (function () {
  function switchTo(userId) {
    Realm.saveMyAccount(true);
    clearInterval(Realm._pollTimer);
    document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
    if (typeof Creator !== "undefined" && Creator.close) Creator.close();
    loginAs(userId);
  }

  async function restart() {
    if (!confirm("Erase the 🧪 Playtest hero and start a brand-new run at character creation?")) return;
    const fresh = createPlaytestAccount();
    fresh.updatedAt = Date.now() + 60000;
    fresh.updatedBy = "gm-reset";
    await Realm.safe(() => Realm.backend.set("accounts/playtest", fresh));
    appState.accounts.playtest = fresh;
    showPathboundToast("🧪 Playtest reset", "Starting a fresh run…", "#a78bfa");
    switchTo("playtest");
  }

  function setPowers(on) {
    const acc = getActiveAccount();
    if (!acc || !acc.isPlaytest) return;
    acc.gmPowers = Boolean(on);
    saveState();
    renderHUD();
    if (window.refreshZonePortals) window.refreshZonePortals();
    if (window.refreshSpireGate) window.refreshSpireGate();
    render();
    showPathboundToast(on ? "🛡️ GM Powers ON" : "🧪 GM Powers OFF",
      on ? "Zones, warps, outfits & cosmetics unlocked. Tools below are live." : "Back to playing exactly like the kids.", on ? "#facc15" : "#a78bfa");
  }

  function tool(fn) {
    const acc = getActiveAccount();
    if (!hasGMPowers(acc)) return showPathboundToast("🧪 Playtest", "Turn GM Powers on first.", "#94a3b8");
    fn(acc);
    saveState();
    renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    render();
  }

  const TOOLS = {
    coins: () => tool(acc => { acc.coins += 500; showPathboundToast("🪙 +500 Pet Coins", "Playtest top-up", "#facc15"); }),
    level: () => tool(acc => { Progression.levelUpChar(acc, getActiveChar()); if (getActivePet()) Progression.levelUpPet(acc, getActivePet()); }),
    supplies: () => tool(acc => { acc.captureOrbs += 5; acc.petTreats += 5; acc.starShards += 3; showPathboundToast("🎒 Supplies", "🔮 +5 Orbs • 🍖 +5 Treats • ✨ +3 Shards", "#38bdf8"); }),
    skip: () => tool(() => { if (window.Journey) Journey.gmSkip(); }),
    bounties: () => tool(() => { if (window.Journey) Journey.gmFinishBounties(); }),
    keys: () => tool(() => { if (window.Spire) Spire.gmRefillKeys(); }),
    reveal: () => tool(() => { if (window.Explore) Explore.gmRevealZone(); }),
    side: () => tool(() => { if (window.SideQuests) SideQuests.gmFinish(); }),
    sideReset: () => tool(() => { if (window.SideQuests) SideQuests.gmReset(); }),
    tips: () => tool(() => { if (window.Tips) Tips.gmReset(); }),
    path: () => tool(acc => {
      // Skip the tutorial straight to the Path Stone (handy for re-testing Paths).
      if (acc.onboarding.stage === "tutorial") { acc.onboarding.stage = "pathWait"; if (window.Onboarding) Onboarding.refresh(); showPathboundToast("🧪 Tutorial skipped", "Go touch the Path Stone.", "#a78bfa"); }
      else showPathboundToast("🧪 Playtest", "Only works during the tutorial.", "#94a3b8");
    })
  };

  function render() {
    const body = document.getElementById("playtest-body");
    const acc = getActiveAccount();
    if (!body || !acc || !acc.isPlaytest) return;
    const char = getActiveChar();
    const on = Boolean(acc.gmPowers);
    const where = !char ? "Character creation" : acc.onboarding.stage !== "done" ? "Hatchling Meadow tutorial" :
      `${escapeHtml(char.name)} • Lvl ${char.level} • ${window.Zones ? Zones.current(char).name : ""}`;
    const btn = (id, label) => `<button class="btn-small" ${on ? "" : "disabled"} onclick="Playtest.tools.${id}()">${label}</button>`;
    body.innerHTML = `
      <p class="pt-note">You're playing the hidden 🧪 <b>Playtest</b> profile — same game the kids get, chores skipped. Nothing here shows up for them (chat and leaderboards stay hidden).</p>
      <div class="pt-where">📍 ${where}</div>
      <div class="pt-switch ${on ? "on" : ""}" onclick="Playtest.setPowers(${!on})" role="switch" aria-checked="${on}">
        <div class="pt-knob"></div>
        <div class="pt-label"><b>🛡️ GM Powers: ${on ? "ON" : "OFF"}</b><br><small>${on
          ? "Zones & Spire unlocked, warp anywhere, all outfits & cosmetics. Turn off to play fair again."
          : "Playing exactly like the kids. Turn on to fix or skip something."}</small></div>
      </div>
      <h3>🛠️ Fix-it Tools ${on ? "" : "<small>(turn GM Powers on)</small>"}</h3>
      <div class="pt-tools">
        ${btn("coins", "🪙 +500 Coins")}${btn("level", "⬆️ +1 Hero & Pet Level")}${btn("supplies", "🎒 Orbs, Treats & Shards")}
        ${btn("skip", "🧭 Skip Journey Step")}${btn("bounties", "📋 Finish Bounties")}${btn("keys", "🗝️ Refill Spire Keys")}
        ${btn("reveal", "🗺️ Reveal This Zone's Map")}${btn("path", "🐣 Skip Tutorial → Path Stone")}
        ${btn("side", "📜 Finish Side Quest Steps")}${btn("sideReset", "📜 Reset Side Quests")}${btn("tips", "💡 Show Tips Again")}
      </div>
      <hr />
      <div class="pt-tools">
        <button class="btn-action" onclick="Playtest.switchTo('parent')">⬅️ Back to Dad (GM)</button>
        <button class="btn-small" onclick="Playtest.restart()">🔄 Restart Playtest</button>
      </div>`;
  }

  document.getElementById("btn-gm-playtest").addEventListener("click", () => switchTo("playtest"));
  document.getElementById("btn-gm-playtest-reset").addEventListener("click", restart);
  const prevOpened = window.onModalOpened;
  window.onModalOpened = function (modalId) {
    if (prevOpened) prevOpened(modalId);
    if (modalId === "modal-playtest") render();
  };

  return { switchTo, restart, setPowers, render, tools: TOOLS };
})();
