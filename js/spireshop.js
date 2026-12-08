// Pathbound Sigil Shop (Phase 8) — spend ⚜️ Spire Sigils from the Mythic Spire.
// Sigils are account-wide (like Pet Coins). Cosmetics are owned by the account and
// worn per hero: char.cosmetics = { petAura, heroAura }. Shop titles join that hero's
// Spire titles. Some top items also need a best Spire floor.
//
// Save: acc.sigils (number), acc.cosmetics = { owned: [ids] },
//       char.cosmetics = { petAura: id|"", heroAura: id|"" }, char.spire.bought (keys bought today)

(function () {
  const PET_AURAS = [
    { id: "aura_ember",   kind: "petAura", icon: "🔥", name: "Ember Aura",   color: 0xfb923c, glow: 0xfde047, price: 80 },
    { id: "aura_verdant", kind: "petAura", icon: "🌿", name: "Verdant Aura", color: 0x4ade80, glow: 0xbbf7d0, price: 80 },
    { id: "aura_frost",   kind: "petAura", icon: "❄️", name: "Frost Aura",   color: 0x38bdf8, glow: 0xe0f2fe, price: 80 },
    { id: "aura_void",    kind: "petAura", icon: "🌌", name: "Void Aura",    color: 0x8b5cf6, glow: 0xf0abfc, price: 120, floor: 10 },
    { id: "aura_royal",   kind: "petAura", icon: "👑", name: "Royal Aura",   color: 0xfacc15, glow: 0xffffff, price: 200, floor: 25 }
  ];
  const HERO_AURAS = [
    { id: "halo_sun",  kind: "heroAura", icon: "☀️", name: "Sunfire Halo",   color: 0xfacc15, glow: 0xfef9c3, price: 100 },
    { id: "halo_moon", kind: "heroAura", icon: "🌙", name: "Moonlight Halo", color: 0xc7d2fe, glow: 0xffffff, price: 100 },
    { id: "halo_rune", kind: "heroAura", icon: "🔮", name: "Runic Halo",     color: 0xc084fc, glow: 0xf5d0fe, price: 150, floor: 15 },
    { id: "halo_star", kind: "heroAura", icon: "🌠", name: "Starfall Halo",  color: 0x67e8f9, glow: 0xffffff, price: 250, floor: 30 }
  ];
  const TITLES = [
    { id: "t_keybearer", kind: "title", icon: "🗝️", title: "Keybearer",   price: 40 },
    { id: "t_seeker",    kind: "title", icon: "⚜️", title: "Sigil Seeker", price: 60 },
    { id: "t_chaser",    kind: "title", icon: "💫", title: "Star Chaser",  price: 90 },
    { id: "t_walker",    kind: "title", icon: "🌀", title: "Spirewalker",  price: 150, floor: 20 }
  ];
  const KEYS_PER_DAY = 2;
  const SUPPLIES = [
    { id: "s_key",    kind: "supply", icon: "🗝️", name: "Spire Key (today)", desc: `+1 key today (max ${KEYS_PER_DAY} a day)`, price: 6 },
    { id: "s_shard",  kind: "supply", icon: "✨", name: "Star Shard", desc: "For evolving and Ascending", price: 10 },
    { id: "s_treats", kind: "supply", icon: "🍖", name: "3 Pet Treats", desc: "Bond + Attunement", price: 5 },
    { id: "s_orbs",   kind: "supply", icon: "🔮", name: "3 Capture Orbs", desc: "Catch more pets", price: 5 }
  ];
  const ALL = [...PET_AURAS, ...HERO_AURAS, ...TITLES, ...SUPPLIES];
  const byId = id => ALL.find(i => i.id === id) || null;

  // ---------- STATE ----------
  function ensureAccount(acc) {
    if (!acc) return;
    acc.sigils = Math.max(0, Math.round(Number(acc.sigils) || 0));
    if (!acc.cosmetics || typeof acc.cosmetics !== "object") acc.cosmetics = {};
    if (!Array.isArray(acc.cosmetics.owned)) acc.cosmetics.owned = Object.values(acc.cosmetics.owned || {});
    (acc.characters || []).forEach(c => {
      if (!c) return;
      if (!c.cosmetics || typeof c.cosmetics !== "object") c.cosmetics = {};
      ["petAura", "heroAura"].forEach(k => { if (typeof c.cosmetics[k] !== "string") c.cosmetics[k] = ""; });
    });
  }
  const owns = (acc, id) => Boolean(acc && (hasGMPowers(acc) || acc.cosmetics.owned.includes(id)));

  // The aura definition this hero is wearing (or null).
  function auraFor(char, kind) {
    const id = char && char.cosmetics ? char.cosmetics[kind] : "";
    const item = id ? byId(id) : null;
    return item && item.kind === kind ? item : null;
  }

  function addSigils(acc, n) {
    if (!acc || !n) return 0;
    ensureAccount(acc);
    acc.sigils += n;
    return n;
  }

  // ---------- BUY / EQUIP ----------
  function lockReason(acc, char, item) {
    const best = char && char.spire ? Number(char.spire.floor) || 0 : 0;
    if (item.floor && best < item.floor && !hasGMPowers(acc)) return `Reach Spire Floor ${item.floor}`;
    return "";
  }

  function buy(id) {
    const acc = getActiveAccount(), char = getActiveChar(), item = byId(id);
    if (!acc || !char || !item) return;
    ensureAccount(acc);
    const lock = lockReason(acc, char, item);
    if (lock) { showPathboundToast("🔒 Not yet", `${lock} to unlock ${item.name || item.title}.`, "#f87171"); return; }
    const sp = window.Spire ? Spire.ensure(char) : null;
    if (item.kind === "title" && sp && sp.titles.includes(item.id)) return;
    if ((item.kind === "petAura" || item.kind === "heroAura") && owns(acc, item.id)) return equip(item.id);
    if (item.id === "s_key" && sp && sp.bought >= KEYS_PER_DAY) { showPathboundToast("🗝️ Key limit", `You can buy ${KEYS_PER_DAY} keys a day.`, "#f87171"); return; }
    if (acc.sigils < item.price) { showPathboundToast("⚜️ Not enough Sigils", `${item.name || item.title} costs ${item.price} ⚜️ (you have ${acc.sigils}). Climb the Spire to earn more!`, "#f87171"); return; }
    acc.sigils -= item.price;
    let msg = "";
    switch (item.kind) {
      case "petAura": case "heroAura":
        acc.cosmetics.owned.push(item.id);
        char.cosmetics[item.kind] = item.id;
        msg = `${item.icon} ${item.name} — now wearing it!`;
        break;
      case "title":
        sp.titles.push(item.id); sp.title = item.id;
        msg = `New title: ${item.icon} ${item.title}`;
        break;
      default:
        if (item.id === "s_key") { sp.bought += 1; msg = `🗝️ +1 Spire Key (${Spire.keysLeft(char)} left today)`; }
        if (item.id === "s_shard") { acc.starShards += 1; msg = "✨ +1 Star Shard"; }
        if (item.id === "s_treats") { acc.petTreats += 3; msg = "🍖 +3 Pet Treats"; }
        if (item.id === "s_orbs") { acc.captureOrbs += 3; msg = "🔮 +3 Capture Orbs"; }
    }
    showPathboundToast("⚜️ Sigil Shop", `${msg} • ⚜️ ${acc.sigils} left`, "#c084fc");
    saveState(); renderHUD();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    if (window.refreshCosmetics) window.refreshCosmetics();
    if (window.Spire) Spire.render();
  }

  // Equip an owned aura (or take it off if it's already on).
  function equip(id) {
    const acc = getActiveAccount(), char = getActiveChar(), item = byId(id);
    if (!acc || !char || !item || !owns(acc, id)) return;
    ensureAccount(acc);
    char.cosmetics[item.kind] = char.cosmetics[item.kind] === id ? "" : id;
    saveState();
    if (window.refreshCosmetics) window.refreshCosmetics();
    if (window.Spire) Spire.render();
  }

  // ---------- UI ----------
  function hex(n) { return `#${n.toString(16).padStart(6, "0")}`; }
  function card(acc, char, item) {
    const lock = lockReason(acc, char, item);
    const sp = window.Spire ? Spire.ensure(char) : { titles: [], bought: 0 };
    let state = "", btn = "";
    if (item.kind === "petAura" || item.kind === "heroAura") {
      const has = owns(acc, item.id), on = char.cosmetics[item.kind] === item.id;
      state = on ? "on" : has ? "owned" : "";
      btn = has ? `<button class="btn-small" onclick="SpireShop.equip('${item.id}')">${on ? "✓ Wearing (take off)" : "Wear"}</button>`
        : `<button class="btn-small" ${lock || acc.sigils < item.price ? "disabled" : ""} onclick="SpireShop.buy('${item.id}')">${lock ? `🔒 ${lock}` : `⚜️ ${item.price}`}</button>`;
    } else if (item.kind === "title") {
      const has = sp.titles.includes(item.id);
      state = has ? "owned" : "";
      btn = has ? `<button class="btn-small" disabled>✓ Owned — pick it on the Climb tab</button>`
        : `<button class="btn-small" ${lock || acc.sigils < item.price ? "disabled" : ""} onclick="SpireShop.buy('${item.id}')">${lock ? `🔒 ${lock}` : `⚜️ ${item.price}`}</button>`;
    } else {
      const capped = item.id === "s_key" && sp.bought >= KEYS_PER_DAY;
      btn = `<button class="btn-small" ${capped || acc.sigils < item.price ? "disabled" : ""} onclick="SpireShop.buy('${item.id}')">${capped ? "Back tomorrow" : `⚜️ ${item.price}`}</button>`;
    }
    const swatch = item.color != null ? `<span class="shop-swatch" style="background:${hex(item.color)};box-shadow:0 0 10px ${hex(item.glow || item.color)}"></span>` : "";
    return `<div class="shop-item ${state}">
      <div class="shop-item-head"><span class="shop-icon">${item.icon}</span>${swatch}<b>${escapeHtml(item.name || item.title)}</b></div>
      ${item.desc ? `<small>${escapeHtml(item.desc)}</small>` : ""}
      ${btn}
    </div>`;
  }

  function renderHtml() {
    const acc = getActiveAccount(), char = getActiveChar();
    if (!acc || !char) return "";
    ensureAccount(acc);
    const section = (label, note, items) => `<div class="spire-label">${label}</div>${note ? `<p class="map-note">${note}</p>` : ""}<div class="shop-grid">${items.map(i => card(acc, char, i)).join("")}</div>`;
    return `
      <div class="sigil-bank">⚜️ <b>${acc.sigils}</b> Spire Sigils <small>Win Spire floors (Wardens pay more), Echo Trials and weekly goals to earn more.</small></div>
      ${section("🐾 Pet Auras", "A glowing ring that follows your pet everywhere.", PET_AURAS)}
      ${section("🧍 Hero Halos", "A halo of light under your hero's feet.", HERO_AURAS)}
      ${section("🏷️ Titles", "Shows next to your name. Pick which one on the Climb tab.", TITLES)}
      ${section("🎒 Supplies", "", SUPPLIES)}`;
  }

  // GM: +50 Sigils.
  function gmSigils(n = 50) {
    const acc = getActiveAccount();
    if (!acc) return;
    addSigils(acc, n);
    saveState();
    if (window.refreshPathboundLoops) window.refreshPathboundLoops();
    showPathboundToast("⚜️ Sigils", `+${n} (now ${acc.sigils}).`, "#c084fc");
  }

  window.SpireShop = {
    PET_AURAS, HERO_AURAS, TITLES, SUPPLIES, ALL, KEYS_PER_DAY,
    byId, ensureAccount, owns, auraFor, addSigils, buy, equip, renderHtml, gmSigils
  };
})();
