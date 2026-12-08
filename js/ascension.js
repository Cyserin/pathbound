// Pathbound Pet Ascension (Phase 8) — prestige for your strongest pets.
// A 5★ pet that reaches the Ascension level can Ascend:
//   • it goes back to Lvl 20 (keeps its stars, attunement, bond and your shared role talents),
//   • it gains a permanent Ascension rank: +10% HP and +10% ATK per rank (max 5),
//   • ✦ Rebirth Rush: ×3 XP until it's back to its old best level,
//   • a glowing ascension halo around it in the world.
// Cost: Spire Sigils + Star Shards. Each rank needs a higher level (30, 40, 50, 60, 70).
// Sim (Dec 8): each rank lets a pet clear the same Spire floor ~3–5 levels earlier.
//
// Save data on the pet: pet.ascension (0–5), pet.peakLevel (highest level reached).

(function () {
  const RESET_LEVEL = 20;
  const PER_RANK = 0.1;           // +10% HP & ATK per rank
  const RUSH = 3;                 // XP × while below the old best level
  const RANKS = [
    { rank: 1, name: "Risen",        level: 30, sigils: 20,  shards: 8,  color: 0x93c5fd },
    { rank: 2, name: "Radiant",      level: 40, sigils: 40,  shards: 12, color: 0x86efac },
    { rank: 3, name: "Exalted",      level: 50, sigils: 60,  shards: 16, color: 0xfde047 },
    { rank: 4, name: "Celestial",    level: 60, sigils: 80,  shards: 20, color: 0xf0abfc },
    { rank: 5, name: "Transcendent", level: 70, sigils: 100, shards: 25, color: 0xffffff }
  ];
  const MAX = RANKS.length;

  const rankOf = pet => Math.max(0, Math.min(MAX, Number(pet && pet.ascension) || 0));
  const info = pet => RANKS[rankOf(pet) - 1] || null;
  const next = pet => RANKS[rankOf(pet)] || null;
  const stars = pet => "✦".repeat(rankOf(pet));

  function ensurePet(pet) {
    if (!pet) return pet;
    pet.ascension = rankOf(pet);
    pet.peakLevel = Math.max(Number(pet.peakLevel) || 0, Number(pet.level) || 1);
    return pet;
  }

  // Effects added on top of talents + trait (read by PetMastery.effectsFor).
  function fx(pet, ctx = {}) {
    const r = rankOf(pet);
    if (!r) return null;
    let per = PER_RANK;
    if (ctx.spire && window.Spire && Spire.weekly().id === "tide") per += 0.05;
    return { hpPct: per * r, atkPct: per * r };
  }

  // Rebirth Rush: bonus XP while the pet is below its old best.
  function rushMult(pet) {
    if (!rankOf(pet) || !pet.peakLevel || pet.level >= pet.peakLevel) return 1;
    return window.Spire && Spire.weekly().id === "tide" ? RUSH + 1 : RUSH;
  }

  // { ok, reason, next } — why this pet can (or can't) ascend right now.
  function check(acc, pet) {
    if (!pet) return { ok: false, reason: "No pet selected." };
    const n = next(pet);
    if (!n) return { ok: false, reason: `${pet.name} is fully Ascended!`, next: null };
    if ((pet.stars || 1) < 5) return { ok: false, reason: `Needs 5★ Mythic rank first.`, next: n };
    if (pet.level < n.level) return { ok: false, reason: `Needs Lvl ${n.level} (now ${pet.level}).`, next: n };
    if ((acc.sigils || 0) < n.sigils) return { ok: false, reason: `Needs ${n.sigils} ⚜️ Sigils (you have ${acc.sigils || 0}).`, next: n };
    if ((acc.starShards || 0) < n.shards) return { ok: false, reason: `Needs ${n.shards} ✨ Star Shards (you have ${acc.starShards || 0}).`, next: n };
    return { ok: true, reason: "", next: n };
  }

  // Shown on the Sanctuary card.
  function cardHtml(acc, pet) {
    const r = rankOf(pet), cur = info(pet), n = next(pet);
    let html = "";
    if (r) {
      const rush = rushMult(pet) > 1 ? ` <span class="trait-chip rush-chip" title="Bonus XP until it's back to Lvl ${pet.peakLevel}">✦ Rebirth Rush ×${rushMult(pet)}</span>` : "";
      html += `<p><span class="trait-chip asc-chip" title="+${Math.round(r * PER_RANK * 100)}% HP & ATK forever">${stars(pet)} ${cur.name}</span>${rush}</p>`;
    }
    if (!n || (pet.stars || 1) < 5) return html;
    const c = check(acc, pet);
    html += `<button class="btn-small asc-btn" ${c.ok ? "" : "disabled"} title="${escapeHtml(c.reason || "Ascend!")}" onclick="Ascension.ascend('${pet.uid}')">✦ Ascend → ${n.name}</button>`;
    html += `<p><small class="muted">${c.ok ? `Lvl ${pet.level} → ${RESET_LEVEL}, +10% HP & ATK forever • ⚜️ ${n.sigils} ✨ ${n.shards}` : escapeHtml(c.reason)}</small></p>`;
    return html;
  }

  function ascend(uid) {
    const acc = getActiveAccount();
    if (!acc) return;
    const pet = acc.pets.find(p => p.uid === uid);
    const c = check(acc, pet);
    if (!c.ok) { showPathboundToast("✦ Not ready to Ascend", c.reason, "#f87171"); return; }
    const n = c.next;
    const ok = window.confirm(
      `Ascend ${pet.name} to ✦ ${n.name}?\n\n` +
      `• ${pet.name} goes back to Level ${RESET_LEVEL} (keeps its stars, bond and talents)\n` +
      `• +${Math.round((pet.ascension + 1) * PER_RANK * 100)}% HP & ATK forever\n` +
      `• ✦ Rebirth Rush: ×${RUSH} XP until it's back to Level ${pet.level}\n\n` +
      `Costs ⚜️ ${n.sigils} Sigils and ✨ ${n.shards} Star Shards.`);
    if (!ok) return;
    doAscend(acc, pet, n, true);
  }

  function doAscend(acc, pet, n, pay) {
    if (pay) { acc.sigils -= n.sigils; acc.starShards -= n.shards; }
    ensurePet(pet);
    const drop = Math.max(0, pet.level - RESET_LEVEL);
    pet.peakLevel = Math.max(pet.peakLevel, pet.level);
    pet.level = Math.min(pet.level, RESET_LEVEL);
    pet.xp = 0;
    // Remove the per-level gains for the levels given back (stars stay).
    pet.maxHp = Math.max(1, pet.maxHp - 12 * drop);
    pet.atk = Math.max(1, pet.atk - 3 * drop);
    pet.ascension = n.rank;
    const owner = acc.characters[acc.activeSlotIndex];
    showPathboundToast(`✦ ${pet.name} Ascended — ${n.name}!`, `+${Math.round(n.rank * PER_RANK * 100)}% HP & ATK forever. Rebirth Rush ×${RUSH} XP until Lvl ${pet.peakLevel}!`, "#f0abfc");
    window.pushRealmChat("Milestone", `${owner ? owner.name : acc.displayName}'s ${pet.name} Ascended to ✦ ${n.name}!`);
    saveState();
    if (typeof renderPetSanctuary === "function" && !document.getElementById("modal-pets").classList.contains("hidden")) renderPetSanctuary();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    const active = getActivePet();
    if (active && active.uid === pet.uid && typeof createPetBillboard === "function") {
      createPetBillboard(pet);
      if (typeof petGroup !== "undefined" && petGroup && window.Creatures) Creatures.play(petGroup, "happy");
    }
  }

  // GM: make the active pet ready for its next rank (5★, level, and the cost).
  function gmReady() {
    const acc = getActiveAccount(), pet = getActivePet();
    if (!acc || !pet) return;
    const n = next(pet);
    if (!n) { showPathboundToast("✦ Max Ascension", `${pet.name} is already Transcendent.`, "#f0abfc"); return; }
    while ((pet.stars || 1) < 5) { pet.stars = (pet.stars || 1) + 1; pet.maxHp = Math.round(pet.maxHp * 1.18); pet.atk = Math.round(pet.atk * 1.18); }
    pet.rankTitle = "Mythic";
    while (pet.level < n.level) Progression.levelUpPet(acc, pet);
    ensurePet(pet);
    acc.sigils = Math.max(acc.sigils || 0, n.sigils);
    acc.starShards = Math.max(acc.starShards || 0, n.shards);
    saveState();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    showPathboundToast("✦ Ascension ready", `${pet.name}: 5★, Lvl ${pet.level}, cost covered. Open 🐾 Pets to Ascend.`, "#f0abfc");
  }

  window.Ascension = {
    RANKS, MAX, RESET_LEVEL, PER_RANK, RUSH,
    rankOf, info, next, stars, ensurePet, fx, rushMult, check, cardHtml, ascend, doAscend, gmReady
  };
})();
