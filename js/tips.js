// Pathbound Tips & Battle Coach (Phase 11) — early-game polish.
//
// • 🎓 Battle Coach: the very first battle opens a short "How to battle" guide inside the
//   battle window (4 small pages). The ❓ button next to Run opens it again any time.
//   First Guardian and first ⭐ Elite fights get their own one-page tip.
// • 💡 Glowing hints in battle: 🔮 Capture glows when the creature is weak enough to catch,
//   💚 Heal glows when your pet is low and Heal is ready.
// • First loss: a friendly "your pet is OK" tip.
//
// Save: acc.tips = { tipId: 1 }  (account-wide, so each tip shows once per kid)

window.Tips = (() => {
  const el = id => document.getElementById(id);

  function ensure(acc) {
    if (!acc) return {};
    if (!acc.tips || typeof acc.tips !== "object" || Array.isArray(acc.tips)) acc.tips = {};
    return acc.tips;
  }
  const seen = id => { const acc = getActiveAccount(); return Boolean(acc && ensure(acc)[id]); };
  function mark(id) {
    const acc = getActiveAccount();
    if (!acc || ensure(acc)[id]) return;
    acc.tips[id] = 1;
    if (typeof Realm !== "undefined") Realm.saveMyAccount();
  }

  // ---------- COACH PAGES ----------
  const PAGES = {
    basics: [
      { icon: "⚔️", title: "How battles work", body: "You and the wild creature take turns. Pick a move, then it attacks back.<br><b>Green bar</b> = your pet's HP. <b>Red bar</b> = the creature's HP. Knock its HP to 0 to win!" },
      { icon: "🎮", title: "Your moves", body: "<b>⚔️ Attack</b> — always ready.<br><b>💥 Heavy Strike</b> — a big hit.<br><b>💚 Heal</b> — gets HP back.<br><b>🛡️ Guard</b> — a shield that blocks damage.<br>A number on a button means how many turns until it's ready again." },
      { icon: "🔮", title: "Catching creatures", body: "Get a wild creature <b>under half HP</b>, then tap <b>🔮 Capture</b>. The weaker it is, the easier it is to catch. <b>✨ New</b> species are extra easy!<br>Out of orbs? Tap <b>+Orb</b> to buy one." },
      { icon: "🟢", title: "Is it a fair fight?", body: "Before a battle, look at the label:<br>⚪ Easy • 🟢 Good match • 🟠 Tough • 🔴 Danger!<br>If it says 🔴, level up first. You can always tap <b>Run</b> to leave a fight — no penalty." }
    ],
    guardian: [
      { icon: "👑", title: "Guardian battle!", body: "Guardians are the big bosses of each zone. They have lots of HP and <b>can't be caught</b>.<br>At half HP they get <b>😡 ENRAGED</b> and hit harder — save <b>🛡️ Guard</b> and <b>💚 Heal</b> for then!" }
    ],
    elite: [
      { icon: "⭐", title: "An Elite creature!", body: "Elites stand on a gold ring. They're stronger than normal creatures, harder to catch, and drop <b>extra loot</b>.<br>Use Guard and Heal, and don't be shy about tapping Run if it gets scary." }
    ]
  };
  let coach = null; // { set, page }

  function host() {
    let c = el("battle-coach");
    if (!c) {
      c = document.createElement("div");
      c.id = "battle-coach";
      c.className = "battle-coach hidden";
      const arena = el("battle-arena");
      (arena || document.body).appendChild(c);
    }
    return c;
  }
  function show(set) {
    if (!PAGES[set]) return;
    coach = { set, page: 0 };
    render();
  }
  function render() {
    const c = host();
    if (!coach) { c.classList.add("hidden"); return; }
    const pages = PAGES[coach.set];
    const p = pages[coach.page];
    const last = coach.page >= pages.length - 1;
    const dots = pages.length > 1 ? `<div class="coach-dots">${pages.map((_, i) => `<span class="${i === coach.page ? "on" : ""}"></span>`).join("")}</div>` : "";
    c.innerHTML = `<div class="coach-card">
        <div class="coach-icon">${p.icon}</div>
        <h3>${p.title}</h3>
        <p>${p.body}</p>
        ${dots}
        <div class="coach-btns">
          ${coach.page > 0 ? `<button class="btn-small" onclick="Tips.prev()">◀ Back</button>` : ""}
          <button class="btn-action" onclick="Tips.${last ? "close" : "next"}()">${last ? "Got it! ✔" : "Next ▶"}</button>
        </div>
      </div>`;
    c.classList.remove("hidden");
  }
  function next() { if (coach) { coach.page += 1; render(); } }
  function prev() { if (coach && coach.page > 0) { coach.page -= 1; render(); } }
  function close() {
    if (coach) mark(coach.set === "basics" ? "battle" : coach.set);
    coach = null;
    render();
  }
  function isOpen() { return Boolean(coach); }

  // ---------- BATTLE HOOKS ----------
  // Called by combat.js right after a battle window opens.
  function onBattleStart(b) {
    coach = null; render();
    if (!b || b.spire) return;
    if (!seen("battle")) show("basics");
    else if (b.boss && !seen("guardian")) show("guardian");
    else if (b.elite && !seen("elite")) show("elite");
  }

  // Called at the end of combat.js renderBattleModal: glow the move that helps most right now.
  function decorate(b) {
    const box = el("battle-actions");
    if (!box || !b) return;
    const acc = getActiveAccount();
    const waiting = b.busy || b.over || (typeof autoAiEnabled !== "undefined" && autoAiEnabled);
    const canCapture = !b.boss && !b.spire && b.enemyHp > 0 && b.enemyHp / b.enemyMaxHp <= 0.5;
    const cap = box.querySelector('[data-act="capture"]');
    const heal = box.querySelector('[data-act="heal"]');
    const lowHp = b.playerHp > 0 && b.playerHp / b.playerMaxHp < 0.4 && b.cds.heal === 0;
    if (cap) cap.classList.toggle("tip-glow", !waiting && canCapture && acc && acc.captureOrbs > 0);
    if (heal) heal.classList.toggle("tip-glow", !waiting && lowHp);
    if (!waiting && canCapture && acc && acc.captureOrbs > 0 && !seen("capture")) {
      mark("capture");
      flash("💡 It's weak enough to catch! Tap 🔮 Capture (it glows).");
    } else if (!waiting && lowHp && !seen("heal")) {
      mark("heal");
      flash("💡 Your pet is getting low — tap 💚 Heal!");
    }
  }
  function flash(text) {
    const log = el("battle-log");
    if (!log) return;
    const tip = document.createElement("div");
    tip.className = "battle-tip";
    tip.textContent = text;
    log.appendChild(tip);
  }

  // Called from world3d's onWildBattleEnded.
  function onBattleEnd(outcome, info) {
    coach = null; render();
    if (outcome !== "lost" || (info && info.spire) || seen("loss")) return;
    mark("loss");
    const pet = getActivePet();
    setTimeout(() => showPathboundToast(`💡 ${pet ? pet.name : "Your pet"} is OK!`,
      "Pets rest up right after a battle. Try a 🟢 Good match, use 🛡️ Guard and 💚 Heal, or level up and come back!", "#38bdf8"), 900);
  }

  // GM / Playtest: see every tip again.
  function gmReset() {
    const acc = getActiveAccount();
    if (!acc || !hasGMPowers(acc)) return;
    acc.tips = {};
    Realm.saveMyAccount(true);
    showPathboundToast("💡 Tips reset", "The battle coach and first-time tips will show again.", "#94a3b8");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const run = el("btn-battle-run");
    if (run && !el("btn-battle-help")) {
      const help = document.createElement("button");
      help.id = "btn-battle-help";
      help.className = "btn-pill";
      help.title = "How to battle";
      help.textContent = "❓ Help";
      help.addEventListener("click", e => { e.preventDefault(); if (isOpen()) close(); else show("basics"); });
      run.parentNode.insertBefore(help, run);
    }
  });

  return { ensure, seen, mark, show, next, prev, close, isOpen, onBattleStart, decorate, onBattleEnd, gmReset, PAGES };
})();
