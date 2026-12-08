// Pathbound — Phase 12: regular game sign-in (username + password).
//
// Each kid signs in like an online game: no list of players on the login screen.
// Dad sets each kid's username + password in the GM Forge (🔑 Player Logins).
//
// Storage:
//   logins/<username>  { id, salt, hash, ver, setAt }   (username is lower-case)
//     id   = the account it opens ("daughter" / "son")
//     hash = SHA-256 of salt + username + password (run 500 times). The password itself is never saved.
//     ver  = bumped by "Sign out all devices" — remembered devices with an old ver must sign in again.
// This device remembers who signed in (if "Keep me signed in" was ticked):
//   localStorage.pathbound_session = { id, user, ver }
//
// Note: this keeps the kids in their own accounts; it is not bank-grade security
// (the realm key is still in config.js — see the handoff's "Security" note).

(function () {
  const SESSION_KEY = "pathbound_session";
  const TRIES_KEY = "pathbound_login_tries";

  // ---------- small pure-JS SHA-256 (works on http:// too, no crypto.subtle needed) ----------
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  function sha256(bytes) {
    const len = bytes.length;
    const total = ((len + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes); m[len] = 0x80;
    const bits = len * 8;
    const dv = new DataView(m.buffer);
    dv.setUint32(total - 4, bits >>> 0);
    dv.setUint32(total - 8, Math.floor(bits / 0x100000000));
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H, x => x.toString(16).padStart(8, "0")).join("");
  }
  const enc = s => new TextEncoder().encode(s);
  function hashPassword(user, password, salt) {
    let h = sha256(enc(`${salt}:${user}:${password}`));
    for (let i = 0; i < 500; i++) h = sha256(enc(`${h}:${salt}`));
    return h;
  }

  const cleanUser = name => String(name || "").trim().toLowerCase();
  const validUser = name => /^[a-z0-9_]{3,16}$/.test(name);
  const randomSalt = () => {
    const a = new Uint8Array(12);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; });
    return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
  };

  // ---------- this device's remembered sign-in ----------
  function getSession() {
    try { const s = JSON.parse(localStorage.getItem(SESSION_KEY)); return s && s.id && s.user ? s : null; } catch (_) { return null; }
  }
  function setSession(s) { try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (_) {} }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (_) {} }

  // ---------- wrong-password cooldown (5 tries → 30 s wait, per device) ----------
  function tries() { try { return JSON.parse(localStorage.getItem(TRIES_KEY)) || { n: 0, until: 0 }; } catch (_) { return { n: 0, until: 0 }; } }
  function setTries(t) { try { localStorage.setItem(TRIES_KEY, JSON.stringify(t)); } catch (_) {} }
  function waitSeconds() { return Math.max(0, Math.ceil((tries().until - Date.now()) / 1000)); }

  // ---------- cloud records ----------
  async function getRecord(user) {
    // Returns {rec} on success (rec may be null), or {offline: true} if the cloud can't be reached.
    try { return { rec: await Realm.backend.get(`logins/${user}`) }; } catch (_) { return { offline: true }; }
  }
  async function allRecords() {
    return (await Realm.safe(() => Realm.backend.get("logins"))) || {};
  }

  const Auth = {
    sha256: s => sha256(enc(s)),
    hashPassword, cleanUser, validUser,
    getSession, clearSession,
    waitSeconds,

    // Try to sign in. Returns { ok, id } or { ok:false, msg }.
    async signIn(userRaw, password, remember) {
      const user = cleanUser(userRaw);
      const wait = waitSeconds();
      if (wait) return { ok: false, msg: `Too many tries — wait ${wait} s and try again.` };
      if (!user || !password) return { ok: false, msg: "Type your username and password." };
      if (!validUser(user)) return { ok: false, msg: "That username or password isn't right." };
      const { rec, offline } = await getRecord(user);
      if (offline) return { ok: false, msg: "Can't reach the realm right now — check the Wi-Fi and try again." };
      if (!rec || !rec.id || hashPassword(user, password, rec.salt) !== rec.hash) {
        const t = tries(); t.n += 1;
        if (t.n >= 5) { t.n = 0; t.until = Date.now() + 30000; }
        setTries(t);
        return { ok: false, msg: "That username or password isn't right." };
      }
      setTries({ n: 0, until: 0 });
      if (remember) setSession({ id: rec.id, user, ver: rec.ver || 1 });
      else clearSession();
      Auth.current = { id: rec.id, user };
      return { ok: true, id: rec.id };
    },

    // On boot: is this device's remembered sign-in still good?
    // Returns the account id to open, or null. Offline → trust the device.
    async resume() {
      const s = getSession();
      if (!s) return null;
      const { rec, offline } = await getRecord(s.user);
      if (offline) { Auth.current = { id: s.id, user: s.user }; return s.id; }
      if (!rec || rec.id !== s.id || (rec.ver || 1) !== (s.ver || 1)) { clearSession(); return null; }
      Auth.current = { id: s.id, user: s.user };
      return s.id;
    },

    signOut() { clearSession(); Auth.current = null; },

    // Phase 12b: kid accounts that don't have a login yet (["daughter", "son"] → those still open).
    async openSlots(ids) {
      const taken = await Auth.usernamesById();
      return ids.filter(id => !taken[id]);
    },

    // A kid makes their own login on the sign-in screen. Only works for an account with no login yet.
    async createAccount(id, userRaw, password, remember) {
      const user = cleanUser(userRaw);
      if (!validUser(user)) return { ok: false, msg: "Username: 3–16 letters, numbers or _ (no spaces)." };
      if (String(password || "").length < 4) return { ok: false, msg: "Password needs at least 4 letters or numbers." };
      let all;
      try { all = (await Realm.backend.get("logins")) || {}; } catch (_) { return { ok: false, msg: "Can't reach the realm right now — check the Wi-Fi and try again." }; }
      if (Object.values(all).some(r => r && r.id === id)) return { ok: false, msg: "That adventurer already has an account. Sign in instead!" };
      if (all[user]) return { ok: false, msg: `"${user}" is taken — try another name.` };
      const salt = randomSalt();
      const rec = { id, salt, hash: hashPassword(user, password, salt), ver: 1, setAt: Date.now(), madeBy: "player" };
      try { await Realm.backend.set(`logins/${user}`, rec); } catch (_) { return { ok: false, msg: "Can't reach the realm right now — try again." }; }
      setTries({ n: 0, until: 0 });
      if (remember) setSession({ id, user, ver: 1 }); else clearSession();
      Auth.current = { id, user };
      return { ok: true, id, user };
    },

    // A kid changes their own password (needs the old one).
    async changePassword(oldPw, newPw) {
      const cur = Auth.current;
      if (!cur) return { ok: false, msg: "Sign in first." };
      if (String(newPw || "").length < 4) return { ok: false, msg: "New password needs at least 4 letters or numbers." };
      const { rec, offline } = await getRecord(cur.user);
      if (offline) return { ok: false, msg: "Can't reach the realm right now." };
      if (!rec || hashPassword(cur.user, oldPw, rec.salt) !== rec.hash) return { ok: false, msg: "Your old password isn't right." };
      const salt = randomSalt();
      const next = { ...rec, salt, hash: hashPassword(cur.user, newPw, salt), setAt: Date.now() };
      await Realm.safe(() => Realm.backend.set(`logins/${cur.user}`, next));
      return { ok: true };
    },

    // ---------- Dad (GM) tools ----------
    allRecords,
    // { daughter: "lily", son: null }
    async usernamesById() {
      const all = await allRecords();
      const out = {};
      Object.entries(all).forEach(([user, rec]) => { if (rec && rec.id) out[rec.id] = user; });
      return out;
    },
    // Set (or change) a kid's username + password. Removes their old username.
    async gmSetLogin(id, userRaw, password) {
      const user = cleanUser(userRaw);
      if (!validUser(user)) return { ok: false, msg: "Username: 3–16 letters, numbers or _ (no spaces)." };
      if (String(password || "").length < 4) return { ok: false, msg: "Password needs at least 4 letters or numbers." };
      const all = await allRecords();
      if (all[user] && all[user].id !== id) return { ok: false, msg: `"${user}" is already used by someone else.` };
      const old = Object.entries(all).find(([u, r]) => r && r.id === id && u !== user);
      const salt = randomSalt();
      const prevVer = (all[user] && all[user].ver) || (old && old[1].ver) || 1;
      await Realm.safe(() => Realm.backend.set(`logins/${user}`, { id, salt, hash: hashPassword(user, password, salt), ver: prevVer, setAt: Date.now() }));
      if (old) await Realm.safe(() => Realm.backend.remove(`logins/${old[0]}`));
      return { ok: true, user };
    },
    // Every remembered device for this kid has to sign in again.
    async gmSignOutEverywhere(id) {
      const all = await allRecords();
      const hit = Object.entries(all).find(([, r]) => r && r.id === id);
      if (!hit) return { ok: false, msg: "No login set yet." };
      const [user, rec] = hit;
      await Realm.safe(() => Realm.backend.set(`logins/${user}`, { ...rec, ver: (rec.ver || 1) + 1 }));
      return { ok: true };
    },
    async gmRemoveLogin(id) {
      const all = await allRecords();
      const hit = Object.entries(all).find(([, r]) => r && r.id === id);
      if (hit) await Realm.safe(() => Realm.backend.remove(`logins/${hit[0]}`));
      return { ok: true };
    },

    current: null
  };

  window.Auth = Auth;
})();
