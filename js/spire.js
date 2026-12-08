// Pathbound Mythic Spire (Phase 7) — the endgame ladder.
// Each Path's Mythic (tier-5) zone has a Spire Gate. It opens once you beat that
// zone's Guardian. Every floor is one tough fight at a fixed level (floor 1 = Lvl 21,
// +1 per floor) so there's always a next goal, no matter how high your pet gets.
//   • Champions (most floors): a creature from your Path with Elite stats.
//   • Wardens (every 5th floor): an old Guardian returns with Guardian stats.
//   • 🗝️ Keys: 3 per day + 1 per approved chore (max +3). A key is used when a
//     fight ends (win or lose) — running away is free.
//   • Clearing a floor pays coins; every 5 floors pays a milestone (+ a title).
// Phase 8 adds:
//   • ⚜️ Spire Sigils for every Spire win (Champion 2, Warden 5, Echo 1, milestones more)
//     — spent in the Sigil Shop (spireshop.js) and on Pet Ascension (ascension.js).
//   • 🔁 Echo Trials: replay your best cleared floor for Sigils when the next floor is
//     too tough (uses a key, no floor coins).
//   • 📅 Weekly Spire events (one modifier per week, Mon–Sun) + weekly win goals and a
//     "This Week" leaderboard.
//
// Save data lives on the character: char.spire = {
//   floor: highest floor cleared, day: dayKey, used: keys used today,
//   bonus: chore keys earned today, bought: Sigil-shop keys bought today,
//   title: current title id, titles: [ids],
//   week: { id: weekKey, wins: Spire wins this week, claimed: [goal indexes] } }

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

  // Sigils per milestone (Phase 8); past the last title every 5 floors still pays ENDLESS.
  const MILESTONE_SIGILS = { 5: 10, 10: 15, 15: 20, 20: 25, 30: 30, 40: 40, 50: 50 };
  const ENDLESS_SIGILS = 20;

  // ---------- WEEKLY EVENTS (Phase 8) ----------
  const WEEKLY = [
    { id: "surge",  icon: "⚜️", name: "Sigil Surge",       desc: "+1 extra Sigil on every Spire win." },
    { id: "keys",   icon: "🗝️", name: "Keymaster's Week",  desc: "+1 Spire Key every day." },
    { id: "wrath",  icon: "👑", name: "Warden's Wrath",    desc: "Wardens get angry at 60% HP instead of 50% — but pay double Sigils." },
    { id: "golden", icon: "🪙", name: "Golden Climb",      desc: "Floor coin bonuses are doubled." },
    { id: "tide",   icon: "✦",  name: "Ascendant Tide",    desc: "In the Spire, Ascended pets get +5% HP & ATK per rank. Rebirth Rush is ×4." }
  ];
  const WEEKLY_GOALS = [
    { wins: 5,  sigils: 5,  coins: 150 },
    { wins: 12, sigils: 10, coins: 300, shards: 1 },
    { wins: 20, sigils: 15, coins: 500, shards: 2, orbs: 2 }
  ];
  let gmWeekShift = 0; // GM preview only (this device, not saved)

  // Weeks start on Monday (local time). weekKey = that Monday's dayKey.
  function mondayOf(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  function weekKey(date = new Date()) {
    const m = mondayOf(date);
    return window.Progression ? Progression.dayKey(m) : m.toISOString().slice(0, 10);
  }
  function weekIndex(date = new Date()) {
    const m = mondayOf(date);
    return Math.floor(Date.UTC(m.getFullYear(), m.getMonth(), m.getDate()) / 86400000 / 7);
  }
  function weekly(date = new Date()) {
    const n = WEEKLY.length;
    return WEEKLY[(((weekIndex(date) + gmWeekShift) % n) + n) % n];
  }
  function daysLeftInWeek(date = new Date()) {
    return 7 - ((date.getDay() + 6) % 7);
  }

  function milestoneFor(floor) {
    if (floor % S().milestoneEvery !== 0) return null;
    return MILESTONES.find(m => m.floor === floor) || (floor > MILESTONES[MILESTONES.length - 1].floor ? { ...ENDLESS_MILESTONE, floor } : null);
  }
  function titleById(id) {
    return MILESTONES.find(m => m.id === id) || (window.SpireShop ? SpireShop.TITLES.find(t => t.id === id) : null)
      || (window.SideQuests ? SideQuests.TITLES.find(t => t.id === id) : null) || null;
  }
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
    sp.bought = Math.max(0, Number(sp.bought) || 0);
    if (sp.day !== dayKey()) { sp.day = dayKey(); sp.used = 0; sp.bonus = 0; sp.bought = 0; }
    const wk = weekKey();
    if (!sp.week || typeof sp.week !== "object" || sp.week.id !== wk) sp.week = { id: wk, wins: 0, claimed: [] };
    sp.week.wins = Math.max(0, Number(sp.week.wins) || 0);
    if (!Array.isArray(sp.week.claimed)) sp.week.claimed = Object.values(sp.week.claimed || {});
    char.spire = sp;
    return sp;
  }
  function keysToday(sp) {
    return S().dailyKeys + (weekly().id === "keys" ? 1 : 0) + sp.bonus + sp.bought;
  }
  function keysLeft(char) {
    const sp = ensure(char);
    return sp ? Math.max(0, keysToday(sp) - sp.used) : 0;
  }
  function nextFloor(char) { return (ensure(char) || { floor: 0 }).floor + 1; }
  function zoneFor(char) {
    return char && window.Zones ? Zones.forPath(char.theme).find(z => z.spire) || null : null;
  }
  function unlocked(acc, char, zone = zoneFor(char)) {
    if (!zone) return false;
    return Boolean(hasGMPowers(acc) || Zones.guardianBeaten(char, zone.id));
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
  let pending = null; // { floor, zoneId, charSlot, echo }

  // mode: "climb" (next floor) or "echo" (replay your best cleared floor for Sigils).
  function challenge(mode = "climb") {
    const acc = getActiveAccount(), char = getActiveChar(), pet = getActivePet();
    const zone = zoneFor(char);
    if (!acc || !char || !zone) return;
    if (!pet) { showPathboundToast("🗼 Mythic Spire", "You need a pet to climb the Spire!", "#f87171"); return; }
    if (!unlocked(acc, char, zone)) { showPathboundToast("🗼 Spire sealed", `Defeat ${zone.guardian.species} to open the Spire.`, "#f87171"); return; }
    if (keysLeft(char) <= 0) { showPathboundToast("🗝️ No Spire Keys left", "Keys refill tomorrow — or finish a chore for a bonus key!", "#f87171"); return; }
    if (typeof activeBattle !== "undefined" && activeBattle) return;
    const echo = mode === "echo";
    if (echo && ensure(char).floor < 1) return;
    const info = floorInfo(char, echo ? ensure(char).floor : nextFloor(char));
    pending = { floor: info.floor, zoneId: zone.id, charSlot: acc.activeSlotIndex, echo };
    el("modal-spire").classList.add("hidden");
    if (typeof clearMovementInputs === "function") clearMovementInputs();
    const { warden, from, ...template } = info.foe;
    window.startWildBattle(`🗼 Mythic Spire • ${echo ? "Echo of " : ""}Floor ${info.floor}`, template, info.level,
      { spire: { floor: info.floor, warden, echo }, boss: warden, elite: !warden, baseLevel: info.level });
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
    const ev = weekly();
    const keyMsg = `🗝️ ${left} key${left === 1 ? "" : "s"} left`;
    // ⚜️ Sigils: Champion 2, Warden 5 (×2 in Warden's Wrath), Echo 1; Sigil Surge +1.
    const sig = S().sigils;
    let sigils = p.echo ? sig.echo : info.warden ? sig.warden * (ev.id === "wrath" ? 2 : 1) : sig.champion;
    if (ev.id === "surge") sigils += 1;
    SpireShop.addSigils(acc, sigils);
    if (p.echo) {
      showPathboundToast(`🔁 Echo of Floor ${p.floor} won!`, `⚜️ +${sigils} Sigil${sigils === 1 ? "" : "s"} • ${keyMsg}`, "#c084fc");
    } else {
      if (p.floor <= sp.floor) { countWeeklyWin(acc, char, sp); saveState(); return; } // already cleared (shouldn't happen)
      sp.floor = p.floor;
      // Floor reward (on top of the normal battle reward).
      const coins = floorCoins(p.floor);
      acc.coins += coins;
      let extra = "";
      if (info.warden) { acc.starShards += 1; extra = " • ✨ +1 Star Shard"; Progression.rollLoot(acc, `Spire Warden ${info.foe.species}`, 1); }
      showPathboundToast(`🗼 Floor ${p.floor} cleared!`, `🪙 +${coins} Pet Coins • ⚜️ +${sigils} Sigils${extra} • ${keyMsg}`, "#c084fc");
      if (info.warden) window.pushRealmChat("Spire", `${char.name} defeated the Warden ${info.foe.species} on Spire Floor ${p.floor}!`);
      const m = info.milestone;
      if (m) {
        const mSig = MILESTONE_SIGILS[p.floor] || ENDLESS_SIGILS;
        acc.coins += m.coins; acc.starShards += m.shards; acc.captureOrbs += m.orbs; acc.petTreats += m.treats;
        SpireShop.addSigils(acc, mSig);
        let titleMsg = "";
        if (m.id && !sp.titles.includes(m.id)) { sp.titles.push(m.id); sp.title = m.id; titleMsg = ` • New title: ${m.icon} ${m.title}!`; }
        setTimeout(() => showPathboundToast(`${m.icon} Spire Milestone — Floor ${p.floor}!`,
          `🪙 +${m.coins} • ⚜️ +${mSig} Sigils • ✨ +${m.shards} Shards • 🔮 +${m.orbs} Orbs • 🍖 +${m.treats} Treats${titleMsg}`, "#facc15"), 900);
        window.pushRealmChat("Milestone", `${char.name} reached Mythic Spire Floor ${p.floor}${m.id ? ` and earned the title "${m.title}"` : ""}!`);
      }
    }
    countWeeklyWin(acc, char, sp);
    saveState(); renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
  }

  function floorCoins(floor) {
    return (40 + 10 * floor) * (weekly().id === "golden" ? 2 : 1);
  }

  // Each Spire win (climb or Echo) counts toward this week's goals; goals pay once.
  function countWeeklyWin(acc, char, sp) {
    sp.week.wins += 1;
    WEEKLY_GOALS.forEach((g, i) => {
      if (sp.week.wins < g.wins || sp.week.claimed.includes(i)) return;
      sp.week.claimed.push(i);
      acc.coins += g.coins || 0; acc.starShards += g.shards || 0; acc.captureOrbs += g.orbs || 0;
      SpireShop.addSigils(acc, g.sigils || 0);
      const parts = [`🪙 +${g.coins}`, `⚜️ +${g.sigils}`, g.shards ? `✨ +${g.shards}` : "", g.orbs ? `🔮 +${g.orbs}` : ""].filter(Boolean).join(" • ");
      setTimeout(() => showPathboundToast(`📅 Weekly Goal ${i + 1} complete!`, `${g.wins} Spire wins this week: ${parts}`, "#38bdf8"), 1800);
      if (i === WEEKLY_GOALS.length - 1) window.pushRealmChat("Spire", `${char.name} finished every Spire goal this week!`);
    });
  }

  // ---------- LEADERBOARD ----------
  // weekly = true → ranks Spire wins this week instead of best floor.
  function leaderboard(weeklyBoard = false) {
    const viewer = getActiveAccount();
    const rows = [];
    Object.values(appState.accounts || {}).forEach(a => {
      if (!a || !Array.isArray(a.characters)) return;
      if ((a.isGM || a.isPlaytest) && !(viewer && (viewer.isGM || viewer.isPlaytest))) return; // Dad's profiles stay hidden
      a.characters.forEach(c => {
        const f = c && c.spire ? Number(c.spire.floor) || 0 : 0;
        const w = c && c.spire && c.spire.week && c.spire.week.id === weekKey() ? Number(c.spire.week.wins) || 0 : 0;
        const score = weeklyBoard ? w : f;
        if (score > 0) rows.push({ name: c.name, floor: f, wins: w, score, title: titleById(c.spire.title), theme: c.theme, gm: a.isGM || Boolean(a.isPlaytest) });
      });
    });
    return rows.sort((x, y) => y.score - x.score).slice(0, 6);
  }

  // ---------- UI ----------
  function mapLine(acc, char, zone) {
    if (!unlocked(acc, char, zone)) return `<div class="mz-line">🗼 Mythic Spire — sealed until ${escapeHtml(zone.guardian.species)} falls</div>`;
    const sp = ensure(char);
    const ev = weekly();
    return `<div class="mz-line spire">🗼 Mythic Spire — best floor ${sp.floor} • 🗝️ ${keysLeft(char)} key${keysLeft(char) === 1 ? "" : "s"} today • ${ev.icon} ${ev.name}</div>`;
  }

  let tab = "climb"; // "climb" | "shop" | "week"
  function setTab(t) { tab = t; render(); }

  function boardHtml(rows, weeklyBoard) {
    return rows.length
      ? rows.map((r, i) => `<li><span>${["🥇", "🥈", "🥉"][i] || "▫️"} ${escapeHtml(r.name)}${r.title ? ` <small>${r.title.icon} ${escapeHtml(r.title.title)}</small>` : ""}</span><b>${weeklyBoard ? `${r.wins} win${r.wins === 1 ? "" : "s"}` : `Floor ${r.floor}`}</b></li>`).join("")
      : `<li><span>${weeklyBoard ? "No Spire wins yet this week — be the first!" : "Nobody has cleared a floor yet — be the first!"}</span></li>`;
  }

  function weekHtml(acc, char, sp) {
    const ev = weekly();
    const d = daysLeftInWeek();
    const goals = WEEKLY_GOALS.map((g, i) => {
      const done = sp.week.claimed.includes(i);
      const pct = Math.min(100, Math.round(sp.week.wins / g.wins * 100));
      const prize = [`🪙 ${g.coins}`, `⚜️ ${g.sigils}`, g.shards ? `✨ ${g.shards}` : "", g.orbs ? `🔮 ${g.orbs}` : ""].filter(Boolean).join(" • ");
      return `<div class="week-goal ${done ? "done" : ""}"><div><b>${done ? "✅" : "🎯"} ${g.wins} Spire wins</b> <small>${prize}</small></div>
        <div class="week-bar"><div style="width:${pct}%"></div></div><small>${Math.min(sp.week.wins, g.wins)} / ${g.wins}</small></div>`;
    }).join("");
    return `
      <div class="spire-grid">
        <div class="spire-card spire-next">
          <div class="spire-label">📅 This Week: ${ev.icon} ${ev.name}</div>
          <div class="week-event">${escapeHtml(ev.desc)}</div>
          <small class="muted">A new event starts every Monday • ${d} day${d === 1 ? "" : "s"} left</small>
          <div class="spire-label" style="margin-top:6px;">🎯 Weekly Goals</div>
          <small class="muted">Every Spire win counts — climbing a new floor or an 🔁 Echo Trial.</small>
          ${goals}
        </div>
        <div class="spire-card">
          <div class="spire-label">🗓️ Coming up</div>
          ${[1, 2, 3].map(n => { const dt = new Date(); dt.setDate(dt.getDate() + 7 * n); const e = weekly(dt); return `<div class="spire-floor"><b>${e.icon} ${e.name}</b><span>in ${n} week${n === 1 ? "" : "s"}</span></div>`; }).join("")}
        </div>
        <div class="spire-card">
          <div class="spire-label">🏃 This Week's Climbers</div>
          <ol class="spire-board">${boardHtml(leaderboard(true), true)}</ol>
        </div>
      </div>`;
  }

  function climbHtml(acc, char, sp, pet) {
    const keys = keysLeft(char);
    const info = floorInfo(char, nextFloor(char));
    const c = pet ? B().con(info.level, pet.level, info.warden ? "boss" : "elite") : null;
    const portrait = `<div class="spire-art">${window.renderArtHtml ? window.renderArtHtml(info.foe.art, info.foe.species, info.foe.species) : escapeHtml(info.foe.art || "❔")}</div>`;
    const keyIcons = Array.from({ length: keysToday(sp) }, (_, i) => `<span class="${i < sp.used ? "used" : ""}">🗝️</span>`).join("");
    const nextMs = MILESTONES.find(m => m.floor > sp.floor);
    const ladder = [info.floor + 2, info.floor + 1, info.floor].map(f => {
      const fi = floorInfo(char, f);
      const tag = fi.warden ? "👑 Warden" : "⚔️ Champion";
      return `<div class="spire-floor ${f === info.floor ? "next" : ""}"><b>Floor ${f}</b> <span>${tag} • Lvl ${fi.level}</span>${fi.milestone ? ` <span class="spire-ms">${fi.milestone.icon} milestone</span>` : ""}</div>`;
    }).join("") + (sp.floor ? `<div class="spire-floor done"><b>Floor ${sp.floor}</b> <span>✅ cleared</span></div>` : "");
    const titles = sp.titles.map(id => titleById(id)).filter(Boolean);
    const titleSelect = titles.length
      ? `<label class="spire-title-pick">Show title: <select onchange="Spire.setTitle(this.value)">${titles.map(t => `<option value="${t.id}" ${t.id === sp.title ? "selected" : ""}>${t.icon} ${t.title}</option>`).join("")}<option value="" ${sp.title ? "" : "selected"}>(none)</option></select></label>` : "";
    const sig = S().sigils, ev = weekly();
    const climbSig = (info.warden ? sig.warden * (ev.id === "wrath" ? 2 : 1) : sig.champion) + (ev.id === "surge" ? 1 : 0);
    const echoSig = sig.echo + (ev.id === "surge" ? 1 : 0);
    const echo = sp.floor >= 1 ? floorInfo(char, sp.floor) : null;
    const echoBtn = echo
      ? `<button class="btn-small echo-btn" ${keys && pet ? "" : "disabled"} onclick="Spire.challenge('echo')" title="Fight the ${escapeHtml(echo.foe.species)} on Floor ${echo.floor} again — no floor coins, but it pays Sigils and counts for weekly goals">🔁 Echo Trial: Floor ${echo.floor} (Lvl ${echo.level}) • ⚜️ +${echoSig}</button>`
      : "";
    return `
      <p class="map-note">Climb as high as you can! Each floor is one tough fight — Champions hit hard, and every 5th floor a 👑 Warden returns. Spire foes can't be captured. Keys refill every day, and each approved chore gives a bonus key. Stuck? An 🔁 Echo Trial replays your best floor for Sigils.</p>
      <div class="spire-grid">
        <div class="spire-card spire-next">
          <div class="spire-label">Next: Floor ${info.floor} • ${info.warden ? "👑 Warden" : "⚔️ Champion"}</div>
          <div class="spire-foe">${portrait}
            <div><div class="spire-foe-name">${escapeHtml(info.foe.species)}</div>
            <div class="mz-line">Lvl ${info.level} • ${escapeHtml(info.foe.role)} • from ${escapeHtml(info.foe.from || "")}</div>
            ${c ? `<div class="mz-line">${B().conHtml(c)}</div>` : ""}</div>
          </div>
          <div class="mz-line spire">Win: 🪙 ${floorCoins(info.floor)} • ⚜️ ${climbSig} Sigils${info.warden ? " • ✨ 1 Shard" : ""}</div>
          ${info.milestone ? `<div class="mz-line spire">${info.milestone.icon} Milestone floor! ${info.milestone.title ? `Title: <b>${info.milestone.title}</b> • ` : ""}🪙 ${info.milestone.coins} • ⚜️ ${MILESTONE_SIGILS[info.floor] || ENDLESS_SIGILS} • ✨ ${info.milestone.shards} • 🔮 ${info.milestone.orbs}</div>` : ""}
          <div class="spire-keys">${keyIcons}<small>${keys} left today${sp.bonus < S().choreKeysMax ? " • chores give more" : ""}</small></div>
          <button class="btn-action" ${keys && pet ? "" : "disabled"} onclick="Spire.challenge()">${keys ? `⚔️ Climb to Floor ${info.floor}` : "🗝️ Out of keys — back tomorrow"}</button>
          ${echoBtn}
        </div>
        <div class="spire-card">
          <div class="spire-label">🗼 The Climb</div>
          ${ladder}
          <div class="mz-line">Best: <b>Floor ${sp.floor}</b>${titleText(char) ? ` • ${titleText(char)}` : ""}${nextMs ? ` • Next title at Floor ${nextMs.floor}: ${nextMs.icon} ${nextMs.title}` : ""}</div>
          ${titleSelect}
        </div>
        <div class="spire-card">
          <div class="spire-label">🏆 Realm Heights</div>
          <ol class="spire-board">${boardHtml(leaderboard(), false)}</ol>
        </div>
      </div>`;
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
    if (window.SpireShop) SpireShop.ensureAccount(acc);
    const ev = weekly();
    const tabs = [["climb", "🗼 Climb"], ["shop", `⚜️ Sigil Shop (${acc.sigils || 0})`], ["week", `📅 This Week: ${ev.icon} ${ev.name}`]]
      .map(([id, label]) => `<button class="btn-small role-tab ${tab === id ? "active" : ""}" onclick="Spire.setTab('${id}')">${label}</button>`).join("");
    const content = tab === "shop" && window.SpireShop ? SpireShop.renderHtml() : tab === "week" ? weekHtml(acc, char, sp) : climbHtml(acc, char, sp, pet);
    body.innerHTML = `<div class="role-tabs spire-tabs">${tabs}</div>${content}`;
  }

  function open(startTab = "climb") {
    const m = el("modal-spire");
    if (!m) return;
    tab = startTab;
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
  // GM preview: show next week's event on this device (not saved).
  function gmShiftWeek() {
    gmWeekShift += 1;
    const ev = weekly();
    showPathboundToast("📅 Spire week preview", `${ev.icon} ${ev.name} — ${ev.desc}`, "#38bdf8");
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
    challenge, isPending, onBattleEnded, leaderboard, mapLine, render, open, setTitle, setTab, titleText, titleById,
    WEEKLY, WEEKLY_GOALS, MILESTONE_SIGILS, weekly, weekKey, keysToday, floorCoins,
    gmRefillKeys, gmSkipFloors, gmShiftWeek
  };
})();
