// Pathbound Mythic Spire (Phase 7) — the endgame ladder.
// Each Path's Mythic (tier-5) zone has a Spire Gate. It opens once you beat that
// zone's Guardian. Every floor is one tough fight at a fixed level (floor 1 = Lvl 21,
// +1 per floor) so there's always a next goal, no matter how high your pet gets.
//   • Champions (most floors): a creature from your Path with Elite stats.
//   • Wardens (every 5th floor): an old Guardian returns with Guardian stats.
//   • 🗝️ Keys: 3 per day + 1 per approved chore (max +3). A key is used when a
//     fight ends (win or lose) — running away is free.
//   • Clearing a floor pays coins; every 5 floors pays a milestone (+ a title).
//
// Save data lives on the character: char.spire = {
//   floor: highest floor cleared, day: dayKey, used: keys used today,
//   bonus: chore keys earned today, title: current title id, titles: [ids] }

(function () {
  const el = id => document.getElementById(id);
  const B = () => window.Balance;
  const S = () => window.Balance.SPIRE;
  const dayKey = () => (window.Progression ? Progression.dayKey() : new Date().toISOString().slice(0, 10));

  const MILESTONES = [
    { floor: 5,  id: "climber",  icon: "🧗", title: "Spire Climber",      coins: 250,  shards: 2, orbs: 2, treats: 1 },
    { floor: 10, id: "breaker",  icon: "⚒️", title: "Spire Breaker",      coins: 500,  shards: 3, orbs: 3, treats: 2 },
    { floor: 15, id: "vanguard", icon: "🛡️", title: "Mythic Vanguard",    coins: 750,  shards: 4, orbs: 3, treats: 3 },
    { floor: 20, id: "champion", icon: "🏆", title: "Mythic Champion",    coins: 1000, shards: 5, orbs: 4, treats: 4 },
    { floor: 30, id: "legend",   icon: "🌟", title: "Legend of the Path", coins: 1500, shards: 6, orbs: 5, treats: 5 },
    { floor: 40, id: "ascended", icon: "🌠", title: "Ascended",           coins: 2000, shards: 8, orbs: 6, treats: 6 },
    { floor: 50, id: "eternal",  icon: "♾️", title: "Eternal",            coins: 3000, shards: 10, orbs: 8, treats: 8 }
  ];
  // Past the last title: every 5 floors still pays this.
  const ENDLESS_MILESTONE = { icon: "🎁", coins: 1000, shards: 5, orbs: 3, treats: 3 };

  function milestoneFor(floor) {
    if (floor % S().milestoneEvery !== 0) return null;
    return MILESTONES.find(m => m.floor === floor) || (floor > MILESTONES[MILESTONES.length - 1].floor ? { ...ENDLESS_MILESTONE, floor } : null);
  }
  function titleById(id) { return MILESTONES.find(m => m.id === id) || null; }
  function titleText(char) {
    const t = char && char.spire && titleById(char.spire.title);
    return t ? `${t.icon} ${t.title}` : "";
  }

  // ---------- STATE ----------
  function ensure(char) {
    if (!char) return null;
    const sp = char.spire && typeof char.spire === "object" ? char.spire : {};
    sp.floor = Math.max(0, Number(sp.floor) || 0);
    sp.used = Math.max(0, Number(sp.used) || 0);
    sp.bonus = Math.max(0, Number(sp.bonus) || 0);
    if (!Array.isArray(sp.titles)) sp.titles = Object.values(sp.titles || {});
    if (typeof sp.title !== "string") sp.title = "";
    if (sp.day !== dayKey()) { sp.day = dayKey(); sp.used = 0; sp.bonus = 0; }
    char.spire = sp;
    return sp;
  }
  function keysLeft(char) {
    const sp = ensure(char);
    return sp ? Math.max(0, S().dailyKeys + sp.bonus - sp.used) : 0;
  }
  function nextFloor(char) { return (ensure(char) || { floor: 0 }).floor + 1; }
  function zoneFor(char) {
    return char && window.Zones ? Zones.forPath(char.theme).find(z => z.spire) || null : null;
  }
  function unlocked(acc, char, zone = zoneFor(char)) {
    if (!zone) return false;
    return Boolean((acc && acc.isGM) || Zones.guardianBeaten(char, zone.id));
  }

  // An approved chore earns a bonus key (max +3 a day). Works for whichever
  // character is active on that account.
  function addChoreKey(acc) {
    const char = acc && acc.characters ? acc.characters[acc.activeSlotIndex] : null;
    if (!char || char.theme === "meadow") return false;
    const sp = ensure(char);
    if (sp.bonus >= S().choreKeysMax) return false;
    sp.bonus += 1;
    return true;
  }

  // ---------- FLOORS ----------
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // Same floor = same foe for everyone on that Path, so kids can compare notes.
  function foeFor(path, floor) {
    const zones = Zones.forPath(path);
    const warden = B().spireIsWarden(floor);
    const h = hash(`${path}:${floor}`);
    if (warden) {
      const guardians = zones.filter(z => z.guardian).map(z => ({ ...z.guardian, zone: z }));
      const g = guardians[(floor / S().wardenEvery - 1) % guardians.length];
      return { species: g.species, role: g.role, art: g.art, originTheme: path, warden: true, from: g.zone.name };
    }
    let pool = [];
    zones.filter(z => z.tier >= 3 && z.pool).forEach(z => z.pool.forEach(p => pool.push({ ...p, originTheme: path, from: z.name })));
    // From floor 10 up, creatures from the other kid Path climb the Spire too.
    if (floor >= 10) {
      ["fablewood", "starlight"].filter(p => p !== path).forEach(other => {
        Zones.forPath(other).filter(z => z.tier >= 4 && z.pool).forEach(z => z.pool.forEach(p => pool.push({ ...p, originTheme: other, from: z.name })));
      });
    }
    const seen = new Set();
    pool = pool.filter(p => (seen.has(p.species) ? false : seen.add(p.species)));
    const pick = pool[h % pool.length];
    return { ...pick, warden: false };
  }
  function floorInfo(char, floor) {
    const foe = foeFor(char.theme, floor);
    return { floor, level: B().spireLevel(floor), warden: foe.warden, foe, milestone: milestoneFor(floor) };
  }

  // ---------- BATTLE ----------
  let pending = null; // { floor, zoneId, charSlot }

  function challenge() {
    const acc = getActiveAccount(), char = getActiveChar(), pet = getActivePet();
    const zone = zoneFor(char);
    if (!acc || !char || !zone) return;
    if (!pet) { showPathboundToast("🗼 Mythic Spire", "You need a pet to climb the Spire!", "#f87171"); return; }
    if (!unlocked(acc, char, zone)) { showPathboundToast("🗼 Spire sealed", `Defeat ${zone.guardian.species} to open the Spire.`, "#f87171"); return; }
    if (keysLeft(char) <= 0) { showPathboundToast("🗝️ No Spire Keys left", "Keys refill tomorrow — or finish a chore for a bonus key!", "#f87171"); return; }
    if (typeof activeBattle !== "undefined" && activeBattle) return;
    const info = floorInfo(char, nextFloor(char));
    pending = { floor: info.floor, zoneId: zone.id, charSlot: acc.activeSlotIndex };
    el("modal-spire").classList.add("hidden");
    if (typeof clearMovementInputs === "function") clearMovementInputs();
    const { warden, from, ...template } = info.foe;
    window.startWildBattle(`🗼 Mythic Spire • Floor ${info.floor}`, template, info.level,
      { spire: { floor: info.floor, warden }, boss: warden, elite: !warden, baseLevel: info.level });
  }

  function isPending() { return Boolean(pending); }

  function onBattleEnded(outcome) {
    const p = pending;
    pending = null;
    if (!p) return;
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char || acc.activeSlotIndex !== p.charSlot) return;
    if (outcome === "fled") {
      showPathboundToast("🗼 Left the Spire", "No key used — come back when you're ready!", "#94a3b8");
      return;
    }
    const sp = ensure(char);
    sp.used += 1;
    const left = keysLeft(char);
    if (outcome !== "won") {
      showPathboundToast(`🗼 Floor ${p.floor} holds strong`, left ? `🗝️ ${left} key${left === 1 ? "" : "s"} left today. Level up, tune talents, and try again!` : "Out of keys for today — they refill tomorrow!", "#f87171");
      saveState(); renderHUD();
      return;
    }
    const info = floorInfo(char, p.floor);
    if (p.floor <= sp.floor) { saveState(); return; } // already cleared (shouldn't happen)
    sp.floor = p.floor;
    // Floor reward (on top of the normal battle reward).
    const coins = 40 + 10 * p.floor;
    acc.coins += coins;
    let extra = "";
    if (info.warden) { acc.starShards += 1; extra = " • ✨ +1 Star Shard"; Progression.rollLoot(acc, `Spire Warden ${info.foe.species}`, 1); }
    showPathboundToast(`🗼 Floor ${p.floor} cleared!`, `🪙 +${coins} Pet Coins${extra} • 🗝️ ${left} key${left === 1 ? "" : "s"} left`, "#c084fc");
    if (info.warden) window.pushRealmChat("Spire", `${char.name} defeated the Warden ${info.foe.species} on Spire Floor ${p.floor}!`);
    const m = info.milestone;
    if (m) {
      acc.coins += m.coins; acc.starShards += m.shards; acc.captureOrbs += m.orbs; acc.petTreats += m.treats;
      let titleMsg = "";
      if (m.id && !sp.titles.includes(m.id)) { sp.titles.push(m.id); sp.title = m.id; titleMsg = ` • New title: ${m.icon} ${m.title}!`; }
      setTimeout(() => showPathboundToast(`${m.icon} Spire Milestone — Floor ${p.floor}!`,
        `🪙 +${m.coins} • ✨ +${m.shards} Shards • 🔮 +${m.orbs} Orbs • 🍖 +${m.treats} Treats${titleMsg}`, "#facc15"), 900);
      window.pushRealmChat("Milestone", `${char.name} reached Mythic Spire Floor ${p.floor}${m.id ? ` and earned the title "${m.title}"` : ""}!`);
    }
    saveState(); renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  }

  // ---------- LEADERBOARD ----------
  function leaderboard() {
    const viewer = getActiveAccount();
    const rows = [];
    Object.values(appState.accounts || {}).forEach(a => {
      if (!a || !Array.isArray(a.characters)) return;
      if (a.isGM && !(viewer && viewer.isGM)) return; // Dad's profile stays hidden
      a.characters.forEach(c => {
        const f = c && c.spire ? Number(c.spire.floor) || 0 : 0;
        if (f > 0) rows.push({ name: c.name, floor: f, title: titleById(c.spire.title), theme: c.theme, gm: a.isGM });
      });
    });
    return rows.sort((x, y) => y.floor - x.floor).slice(0, 6);
  }

  // ---------- UI ----------
  function mapLine(acc, char, zone) {
    if (!unlocked(acc, char, zone)) return `<div class="mz-line">🗼 Mythic Spire — sealed until ${escapeHtml(zone.guardian.species)} falls</div>`;
    const sp = ensure(char);
    return `<div class="mz-line spire">🗼 Mythic Spire — best floor ${sp.floor} • 🗝️ ${keysLeft(char)} key${keysLeft(char) === 1 ? "" : "s"} today</div>`;
  }

  function render() {
    const body = el("spire-body");
    const acc = getActiveAccount(), char = getActiveChar(), pet = getActivePet();
    if (!body || !acc || !char) return;
    const zone = zoneFor(char);
    if (!zone) { body.innerHTML = `<p class="map-note">Choose a Path to find its Mythic Spire.</p>`; return; }
    const sp = ensure(char);
    if (!unlocked(acc, char, zone)) {
      body.innerHTML = `<div class="spire-sealed">🔒 The Spire Gate is sealed.<br>Defeat 👑 <b>${escapeHtml(zone.guardian.species)}</b> in ${zone.icon} ${escapeHtml(zone.name)} to open it.</div>`;
      return;
    }
    const keys = keysLeft(char);
    const info = floorInfo(char, nextFloor(char));
    const c = pet ? B().con(info.level, pet.level, info.warden ? "boss" : "elite") : null;
    const portrait = `<div class="spire-art">${window.renderArtHtml ? window.renderArtHtml(info.foe.art, info.foe.species, info.foe.species) : escapeHtml(info.foe.art || "❔")}</div>`;
    const keyIcons = Array.from({ length: S().dailyKeys + sp.bonus }, (_, i) => `<span class="${i < sp.used ? "used" : ""}">🗝️</span>`).join("");
    const nextMs = MILESTONES.find(m => m.floor > sp.floor);
    const ladder = [info.floor + 2, info.floor + 1, info.floor].map(f => {
      const fi = floorInfo(char, f);
      const tag = fi.warden ? "👑 Warden" : "⚔️ Champion";
      return `<div class="spire-floor ${f === info.floor ? "next" : ""}"><b>Floor ${f}</b> <span>${tag} • Lvl ${fi.level}</span>${fi.milestone ? ` <span class="spire-ms">${fi.milestone.icon} milestone</span>` : ""}</div>`;
    }).join("") + (sp.floor ? `<div class="spire-floor done"><b>Floor ${sp.floor}</b> <span>✅ cleared</span></div>` : "");
    const board = leaderboard();
    const boardHtml = board.length
      ? board.map((r, i) => `<li><span>${["🥇", "🥈", "🥉"][i] || "▫️"} ${escapeHtml(r.name)}${r.title ? ` <small>${r.title.icon} ${escapeHtml(r.title.title)}</small>` : ""}</span><b>Floor ${r.floor}</b></li>`).join("")
      : `<li><span>Nobody has cleared a floor yet — be the first!</span></li>`;
    const titles = sp.titles.map(id => titleById(id)).filter(Boolean);
    const titleSelect = titles.length > 1
      ? `<label class="spire-title-pick">Show title: <select onchange="Spire.setTitle(this.value)">${titles.map(t => `<option value="${t.id}" ${t.id === sp.title ? "selected" : ""}>${t.icon} ${t.title}</option>`).join("")}<option value="" ${sp.title ? "" : "selected"}>(none)</option></select></label>` : "";

    body.innerHTML = `
      <p class="map-note">Climb as high as you can! Each floor is one tough fight — Champions hit hard, and every 5th floor a 👑 Warden returns. Spire foes can't be captured. Keys refill every day, and each approved chore gives a bonus key.</p>
      <div class="spire-grid">
        <div class="spire-card spire-next">
          <div class="spire-label">Next: Floor ${info.floor} • ${info.warden ? "👑 Warden" : "⚔️ Champion"}</div>
          <div class="spire-foe">${portrait}
            <div><div class="spire-foe-name">${escapeHtml(info.foe.species)}</div>
            <div class="mz-line">Lvl ${info.level} • ${escapeHtml(info.foe.role)} • from ${escapeHtml(info.foe.from || "")}</div>
            ${c ? `<div class="mz-line">${B().conHtml(c)}</div>` : ""}</div>
          </div>
          ${info.milestone ? `<div class="mz-line spire">${info.milestone.icon} Milestone floor! ${info.milestone.title ? `Title: <b>${info.milestone.title}</b> • ` : ""}🪙 ${info.milestone.coins} • ✨ ${info.milestone.shards} • 🔮 ${info.milestone.orbs}</div>` : ""}
          <div class="spire-keys">${keyIcons}<small>${keys} left today${sp.bonus < S().choreKeysMax ? " • chores give more" : ""}</small></div>
          <button class="btn-action" ${keys && pet ? "" : "disabled"} onclick="Spire.challenge()">${keys ? `⚔️ Climb to Floor ${info.floor}` : "🗝️ Out of keys — back tomorrow"}</button>
        </div>
        <div class="spire-card">
          <div class="spire-label">🗼 The Climb</div>
          ${ladder}
          <div class="mz-line">Best: <b>Floor ${sp.floor}</b>${titleText(char) ? ` • ${titleText(char)}` : ""}${nextMs ? ` • Next title at Floor ${nextMs.floor}: ${nextMs.icon} ${nextMs.title}` : ""}</div>
          ${titleSelect}
        </div>
        <div class="spire-card">
          <div class="spire-label">🏆 Realm Heights</div>
          <ol class="spire-board">${boardHtml}</ol>
        </div>
      </div>`;
  }

  function open() {
    const m = el("modal-spire");
    if (!m) return;
    m.classList.remove("hidden");
    render();
  }

  function setTitle(id) {
    const char = getActiveChar();
    const sp = ensure(char);
    if (!sp || (id && !sp.titles.includes(id))) return;
    sp.title = id;
    saveState(); renderHUD();
  }

  // ---------- GM TOOLS ----------
  function gmRefillKeys() {
    const char = getActiveChar();
    const sp = ensure(char);
    if (!sp) return;
    sp.used = 0;
    saveState();
    showPathboundToast("🗝️ Spire keys refilled", `${keysLeft(char)} keys ready.`, "#c084fc");
    if (!el("modal-spire").classList.contains("hidden")) render();
  }
  function gmSkipFloors(n = 5) {
    const char = getActiveChar();
    const sp = ensure(char);
    if (!sp) return;
    sp.floor += n;
    saveState(); renderHUD();
    showPathboundToast("🗼 Spire skip", `Now at Floor ${sp.floor} (no rewards given).`, "#c084fc");
  }

  window.Spire = {
    MILESTONES, ensure, keysLeft, nextFloor, zoneFor, unlocked, addChoreKey, foeFor, floorInfo,
    challenge, isPending, onBattleEnded, leaderboard, mapLine, render, open, setTitle, titleText,
    gmRefillKeys, gmSkipFloors
  };
})();
