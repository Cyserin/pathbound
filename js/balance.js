// Pathbound Balance (Phase 6) — one place for every difficulty number.
// • Wild levels are set by the ZONE: each wild rolls near your pet's level (±1)
//   but never outside the zone's range. Too strong for a zone? Its wilds stay at
//   the zone's max and teach you less, so it's time to move on.
// • Enemy stats grow a little faster than a raw level so talents/char level
//   don't turn every fight into a one-hit win.
// • Elite wilds (⭐) are rare, tougher, above the zone's max, and pay more.
// • Guardian rematches grow with your pet (up to +6 levels) so they stay a fight.
// • Difficulty labels tell kids at a glance whether a fight is a good match.
// Numbers were tuned with a battle simulator (Dec 8): on-level wilds take ~5 turns
// and leave ~70% HP; Guardians at their level are ~85% wins, 2 levels under ~20%.

(function () {
  const WILD = { hp: 1.1, atk: 0.95, hpGrow: 0.03, atkGrow: 0.025 };
  const BOSS = { hp: 2.0, atk: 0.9, grow: 0.025, enrage: 1.2 };
  const ELITE = { chance: 0.1, hp: 1.5, atk: 1.1, levelsOver: [1, 2], reward: 1.5, minTier: 1 };
  const GUARDIAN_REMATCH_MAX = 6;
  // Phase 8: past Lvl GROW.softCap, enemy stat growth slows to GROW.after of its
  // normal rate. Pets stop gaining multipliers (5★, full talents) around Lvl 15–30,
  // so without this the endless Mythic zones turned unwinnable past ~Lvl 45
  // (sim: on-level wilds 74% at Lvl 50, 40% at Lvl 60). Ascension adds the rest.
  const GROW = { softCap: 30, after: 0 };
  // Phase 9: first-steps cushion. Brand-new pets (1★, no talents yet) lost ~1 in 5
  // fights against a wild one level up. Plain wilds at Lvl 1–4 are a bit softer
  // (HP & ATK ×0.8 at Lvl 1 → ×0.95 at Lvl 4, normal from Lvl 5). Never elites/Guardians.
  const EARLY = { 1: 0.8, 2: 0.85, 3: 0.9, 4: 0.95 };
  // Phase 7: Mythic Spire — an endless ladder in each Path's Mythic (tier-5) zone.
  // Floor N is Lvl BASE_LEVEL + N. Every WARDEN_EVERY-th floor is a Warden (an old
  // Guardian with Guardian stats); other floors are Champions (Elite stats).
  // Phase 8: ⚜️ Sigils per Spire win (milestone + weekly Sigils live in spire.js).
  // Sim (Dec 8, softCap 30): a Spire floor is ~80% wins when pet level ≈ 20 + floor
  // (floors 10–40), ~50% about 8–10 levels earlier. A kid gaining 2–3 pet levels a day
  // with 4 keys earns ~75–150 Sigils a week → an aura every week or so.
  const SPIRE = { baseLevel: 20, wardenEvery: 5, wardenBonusLevel: 1, dailyKeys: 3, choreKeysMax: 3, milestoneEvery: 5,
    sigils: { champion: 2, warden: 5, echo: 1 } };

  // ---------- LEVELS ----------
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Zone-bounded: pet level ±1, clamped into the zone's [lo, hi].
  // endless (Mythic zones): no ceiling — wilds keep up with your pet forever.
  function wildLevel(range, petLevel, endless = false) {
    const lo = range ? range[0] : 1;
    let hi = range ? range[1] : Math.max(1, petLevel + 1);
    if (endless) hi = Math.max(hi, (petLevel || 1) + 1);
    const roll = (petLevel || 1) + Math.floor(Math.random() * 3) - 1;
    return clamp(roll, lo, hi);
  }
  function eliteLevel(range, petLevel = 0, endless = false) {
    let hi = range ? range[1] : 1;
    if (endless) hi = Math.max(hi, petLevel || 0);
    const [a, b] = ELITE.levelsOver;
    return hi + a + Math.floor(Math.random() * (b - a + 1));
  }
  // First win is at the Guardian's own level; rematches follow your pet up (max +6).
  // Mythic Guardians (g.endless) have no cap.
  function guardianLevel(g, beatenBefore, petLevel) {
    if (!g) return 1;
    if (!beatenBefore) return g.level;
    return clamp(petLevel || 1, g.level, g.endless ? Infinity : g.level + GUARDIAN_REMATCH_MAX);
  }
  function spireIsWarden(floor) { return floor > 0 && floor % SPIRE.wardenEvery === 0; }
  function spireLevel(floor) { return SPIRE.baseLevel + floor + (spireIsWarden(floor) ? SPIRE.wardenBonusLevel : 0); }

  // ---------- ENEMY STATS ----------
  // base = petStatsForLevel(role, level); fx = species trait effects.
  function enemyStats(base, level, fx, opts = {}) {
    const v = k => (fx && fx[k]) || 0;
    const raw = Math.max(0, level - 1), cap = GROW.softCap - 1;
    const L = raw <= cap ? raw : cap + (raw - cap) * GROW.after;
    let hpMult, atkMult;
    if (opts.boss) { hpMult = BOSS.hp * (1 + BOSS.grow * L); atkMult = BOSS.atk * (1 + BOSS.grow * L); }
    else { hpMult = WILD.hp * (1 + WILD.hpGrow * L); atkMult = WILD.atk * (1 + WILD.atkGrow * L); }
    if (opts.elite) { hpMult *= ELITE.hp; atkMult *= ELITE.atk; }
    else if (!opts.boss && EARLY[level]) { hpMult *= EARLY[level]; atkMult *= EARLY[level]; }
    return {
      maxHp: Math.round(base.maxHp * hpMult * (1 + v("hpPct"))),
      atk: Math.max(3, Math.round(base.atk * atkMult * (1 + v("atkPct"))))
    };
  }

  // ---------- REWARDS ----------
  // gap = your level − enemy level. 3+ levels over: −20% per level (min 20%).
  // Fighting UP: +10% per level (max +40%).
  function rewardMult(gap) {
    if (gap >= 3) return Math.max(0.2, 1 - 0.2 * (gap - 2));
    if (gap <= -1) return 1 + Math.min(0.4, -gap * 0.1);
    return 1;
  }
  // Coins never drop below half, so old zones still feel worth a visit.
  function coinMult(gap) { return Math.max(0.5, rewardMult(gap)); }

  // ---------- DIFFICULTY LABEL ----------
  // kind: "wild" | "elite" | "boss". Elites/Guardians count as tougher than their level.
  function con(enemyLevel, petLevel, kind = "wild") {
    const d = enemyLevel - (petLevel || 1) + (kind === "elite" ? 2 : kind === "boss" ? 1 : 0);
    if (d >= 3) return { id: "danger", icon: "🔴", label: "Danger!", color: "#f87171", tip: "Very tough — level up first or bring your best pet" };
    if (d >= 1) return { id: "tough", icon: "🟠", label: "Tough", color: "#fb923c", tip: "A real challenge — use Guard and Heal" };
    if (d >= -2) return { id: "good", icon: "🟢", label: "Good match", color: "#4ade80", tip: "A fair fight with full rewards" };
    return { id: "easy", icon: "⚪", label: "Easy", color: "#cbd5e1", tip: "Too easy to teach much — try a harder zone for more XP" };
  }
  function conHtml(c) {
    return `<span class="con-chip con-${c.id}" title="${c.tip}">${c.icon} ${c.label}</span>`;
  }

  window.Balance = {
    WILD, BOSS, ELITE, GUARDIAN_REMATCH_MAX, SPIRE, GROW, EARLY,
    wildLevel, eliteLevel, guardianLevel, spireIsWarden, spireLevel, enemyStats, rewardMult, coinMult, con, conHtml
  };
})();
