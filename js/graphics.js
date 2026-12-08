// Pathbound — Phase 14: graphics quality + frame-rate watch.
// window.Gfx decides how hard the 3D world works:
//   • "pretty" — full resolution (up to 2× on sharp screens), soft shadows, full view distance
//   • "fast"   — 1× resolution, no shadows, shorter view distance, fewer floating particles
//   • "auto"   — starts Pretty and watches the frame rate; if the game runs slow for a
//                few seconds it switches this device to Fast (once) and says so.
// The choice is per device (localStorage), so Dad's PC can stay Pretty while a tablet runs Fast.
// Loads right before world3d.js; world3d / battlestage / creator ask it for pixel ratio etc.
(function () {
  const KEY = "pathbound_gfx";            // "auto" | "pretty" | "fast"
  const AUTO_KEY = "pathbound_gfx_auto";  // what Auto settled on for this device
  const FPS_KEY = "pathbound_fps";        // "1" = show the FPS pill
  const LOW_FPS = 32;                     // Auto steps down below this…
  const WINDOW_S = 4;                     // …averaged over 4-second windows…
  const SLOW_WINDOWS = 2;                 // …two in a row (8 s of slow play)
  const WARMUP_S = 5;                     // ignore the first seconds after a zone loads

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  function mode() {
    const m = ls.get(KEY);
    return m === "pretty" || m === "fast" ? m : "auto";
  }
  function level() {
    const m = mode();
    if (m !== "auto") return m;
    return ls.get(AUTO_KEY) === "fast" ? "fast" : "pretty";
  }
  const isFast = () => level() === "fast";
  function pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    return isFast() ? 1 : Math.min(dpr, 2);
  }
  // How far scenery and creatures stay drawn (×1.5/fog in world3d).
  const cullFactor = () => (isFast() ? 0.72 : 1);
  const particleFactor = () => (isFast() ? 0.4 : 1);
  const shadows = () => !isFast();

  // ---------- apply to the live world ----------
  function apply() {
    if (typeof renderer === "undefined" || !renderer) return;
    renderer.setPixelRatio(pixelRatio());
    const wantShadows = shadows();
    if (renderer.shadowMap.enabled !== wantShadows) {
      renderer.shadowMap.enabled = wantShadows;
      // Shadow on/off changes the shaders, so every material must rebuild once.
      if (typeof scene !== "undefined" && scene) scene.traverse(o => {
        const m = o.material; if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach(x => { x.needsUpdate = true; });
      });
    }
    if (typeof sunLightRef !== "undefined" && sunLightRef) sunLightRef.castShadow = wantShadows;
    if (typeof particleSystem !== "undefined" && particleSystem && particleSystem.points) {
      particleSystem.points.geometry.setDrawRange(0, Math.round(particleSystem.count * particleFactor()));
    }
    if (window.BattleStage && BattleStage.setPixelRatio) BattleStage.setPixelRatio(pixelRatio());
    if (typeof cullDistantProps === "function") cullDistantProps(true);
    resetWatch();
    renderPill();
  }

  function setMode(m) {
    if (!["auto", "pretty", "fast"].includes(m)) return;
    ls.set(KEY, m);
    if (m === "auto") ls.del(AUTO_KEY); // give Auto a fresh look on this device
    apply();
  }

  // ---------- frame-rate watch ----------
  let last = 0, frames = 0, acc = 0, slow = 0, warm = WARMUP_S, fps = 0, autoSwitched = false;
  function resetWatch() { frames = 0; acc = 0; slow = 0; warm = WARMUP_S; last = 0; }
  function onZoneBuilt() { warm = WARMUP_S; frames = 0; acc = 0; }

  // Called once per animation frame by world3d. `paused` = battle/modal/hidden page.
  function frame(paused) {
    const now = performance.now();
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    if (!dt || dt > 0.5) return; // tab was asleep
    frames++; acc += dt;
    if (acc >= 1) { fps = Math.round(frames / acc); }
    if (paused) { if (acc >= 1) { frames = 0; acc = 0; } return; }
    if (warm > 0) { warm -= dt; if (acc >= 1) { frames = 0; acc = 0; } return; }
    if (acc < WINDOW_S) { if (pillOn() && acc >= 1 && frames % 30 === 0) renderPill(); return; }
    const avg = frames / acc;
    fps = Math.round(avg);
    frames = 0; acc = 0;
    renderPill();
    if (mode() !== "auto" || isFast() || autoSwitched) return;
    slow = avg < LOW_FPS ? slow + 1 : 0;
    if (slow >= SLOW_WINDOWS) {
      autoSwitched = true;
      ls.set(AUTO_KEY, "fast");
      apply();
      if (typeof showPathboundToast === "function") {
        showPathboundToast("🎨 Switched to Fast graphics", "So the game runs smoother on this device. Change it any time: 👤 Account → Graphics.", "#38bdf8");
      }
    }
  }

  // ---------- FPS pill (optional, per device) ----------
  const pillOn = () => ls.get(FPS_KEY) === "1";
  function renderPill() {
    let el = document.getElementById("gfx-fps");
    if (!pillOn()) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "gfx-fps";
      document.body.appendChild(el);
    }
    const calls = (typeof renderer !== "undefined" && renderer && renderer.info) ? renderer.info.render.calls : 0;
    el.textContent = `${fps || "…"} fps • ${calls} draws • ${isFast() ? "Fast" : "Pretty"}`;
    el.classList.toggle("slow", fps > 0 && fps < LOW_FPS);
  }
  function setPill(on) { if (on) ls.set(FPS_KEY, "1"); else ls.del(FPS_KEY); renderPill(); }

  // ---------- 👤 Account → Graphics section ----------
  function accountHtml() {
    const m = mode();
    const btn = (id, label, tip) => `<button class="btn-small gfx-btn${m === id ? " active" : ""}" data-gfx="${id}" title="${tip}">${label}</button>`;
    const now = m === "auto" ? `Auto is using <b>${isFast() ? "Fast" : "Pretty"}</b> on this device.` : "";
    return `<hr /><h3>🎨 Graphics <small>(this device)</small></h3>
      <div class="gfx-row">
        ${btn("auto", "🤖 Auto", "Starts Pretty, switches to Fast if the game runs slow")}
        ${btn("pretty", "✨ Pretty", "Sharp picture and shadows")}
        ${btn("fast", "⚡ Fast", "Smoother on tablets: no shadows, shorter view")}
      </div>
      <p class="gfx-note"><small>${now} Tablets usually play best on Auto or Fast.</small></p>
      <label class="gfx-fps-toggle"><input type="checkbox" id="gfx-fps-check" ${pillOn() ? "checked" : ""}/> 📈 Show frame rate</label>`;
  }
  function bindAccount(root) {
    if (!root) return;
    root.querySelectorAll("[data-gfx]").forEach(b => b.addEventListener("click", () => {
      setMode(b.dataset.gfx);
      if (typeof renderAccountModal === "function") renderAccountModal();
    }));
    const c = root.querySelector("#gfx-fps-check");
    if (c) c.addEventListener("change", () => setPill(c.checked));
  }

  // ---------- battle transitions (Phase 14) ----------
  // A quick swirl + flash over the screen as a battle opens, and a soft fade as it
  // closes. Purely visual (pointer-events: none) — the battle logic never waits on it.
  function overlay(cls, ms) {
    const el = document.createElement("div");
    el.className = "battle-swirl " + cls;
    el.innerHTML = '<div class="bs-rays"></div><div class="bs-flash"></div>';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
    return el;
  }
  function battleIn(kind) {
    document.querySelectorAll(".battle-swirl").forEach(e => e.remove());
    overlay("bs-in bs-" + (kind || "wild") + (isFast() ? " bs-lite" : ""), 700);
    const box = document.querySelector("#modal-battle .modal-content");
    if (box) { box.classList.remove("battle-pop"); void box.offsetWidth; box.classList.add("battle-pop"); }
  }
  function battleOut(outcome) {
    const kind = outcome === "won" || outcome === "captured" ? "win" : outcome === "lost" ? "lose" : "flee";
    overlay("bs-out bs-" + kind, 600);
  }

  window.Gfx = {
    battleIn, battleOut,
    mode, level, isFast, pixelRatio, cullFactor, particleFactor, shadows,
    apply, setMode, frame, onZoneBuilt, accountHtml, bindAccount, setPill,
    fps: () => fps
  };
})();
