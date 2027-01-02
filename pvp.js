// Online matches for the website, run by Firebase. This file finds the other player and carries turns back and forth; the battle itself is in game.js.
// Each match is one document in `matches`. What each player may read or change is decided by the rules in firebase-rules.txt.
{
  const RULES = '9fb99ca3ac63', SDK = 'https://www.gstatic.com/firebasejs/12.7.0/', T = globalThis.Tide, duel = globalThis.crabDuel, account = globalThis.crabAccount, { esc } = duel;
  const box = document.createElement('dialog'); box.id = 'duel'; document.body.append(box);
  const q = s => box.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms)), TITLE = document.title, PREF = 'crabbeard-pvp';
  const X = '<button type="button" class="shut" data-go="shut" aria-label="Close"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></button>';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', SIZE = 5; // no I, O, 0 or 1, which look alike
  const TIMES = Array.from({ length: 11 }, (_, k) => 30 + k * 15), CLOCK = 'crabbeard-pvp-turn'; // a private match lasts 30 seconds to 3 minutes a turn, or 0 for no limit
  const ISLES = [null, ...T.LEVELS]; // a random island, then the ones from the campaign
  let spot = 0, wild = T.randomMap(Math.random), limit = duel.turn, timed = true, cap = null, kit = null, me = null, view = '', active = null, invited = '', job = 0, drop = () => {};
  try { cap = localStorage.getItem(PREF); const [n, on] = (localStorage.getItem(CLOCK) || '').split(' '); if (TIMES.includes(+n)) { limit = +n; timed = on !== 'off'; } } catch {}

  const load = async () => {
    const on = await account.load(); me = account.user(); if (!me) return null;
    return kit ??= await import(`${SDK}firebase-firestore.js`).then(f => { const db = f.getFirestore(on.app); return { f, db, all: f.collection(db, 'matches'), at: id => f.doc(db, 'matches', id) }; });
  };
  // Players who haven't picked a pirate name get a made-up one, so nobody's real name or email is shown.
  const FIRST = ['Salty', 'Rusty', 'Barnacle', 'Stormy', 'Grumpy', 'Lucky', 'Sneaky', 'Jolly', 'Scurvy', 'Mossy', 'Thunder', 'Driftwood', 'Briny', 'Crooked', 'Golden', 'Soggy'], LAST = ['Parrot', 'Anchor', 'Kraken', 'Cutlass', 'Biscuit', 'Compass', 'Lobster', 'Lantern', 'Seagull', 'Cannon', 'Turtle', 'Doubloon', 'Walrus', 'Plank', 'Herring', 'Squid'];
  const alias = id => { let h = 7; for (const c of String(id)) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0; return `${FIRST[h % 16]} ${LAST[(h >>> 8) % 16]}`; };
  const named = (n, id) => [...String(n || '').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim()].slice(0, 20).join('') || alias(id), myName = () => named(account.name(), me.uid);
  const captain = k => Object.hasOwn(T.CAPTAINS, k) ? k : 'broadside';
  const sideOf = d => d.host === me.uid ? d.hostSide : 1 - d.hostSide;
  const rival = d => { const host = d.host === me.uid, id = host ? d.guest : d.host; return named(host ? d.guestName : d.hostName, id); };

  // ---- Screens ----
  const WHY = { soon: '<h2>PvP Mode</h2><p>Online matches open soon.</p>', wait: '<h2>PvP Mode</h2><p role="status">Opening…</p>' };
  const captains = () => `<h3>Captain</h3><div class="pick">${Object.entries(T.CAPTAINS).map(([k, n]) => `<button type="button" data-go="cap" data-v="${k}" aria-pressed="${cap === k}">${n.split(' ')[1]}</button>`).join('')}</div><p class="about">${duel.about(cap)}</p>`;
  const ground = () => ISLES[spot] ? T.expand(ISLES[spot].map) : wild, place = map => T.LEVELS.find(l => T.expand(l.map) === map)?.name || 'Random island';
  const turner = (...x) => duel.arrow(...x).replace('data-do', 'type="button" data-go');
  const scene = () => `<div id="preview">${turner('older', 'M19 6L6 22l13 16', 'Previous island')}${duel.mini(ground())}${turner('newer', 'M7 6l13 16L7 38', 'Next island')}</div><p class="where" role="status"><b>${place(ground())}</b>${spot ? '' : '<button type="button" class="link" data-go="shuffle">New layout</button>'}</p>`;
  const say = (t = '') => `<p class="say" role="status">${t}</p>`;
  const VIEWS = {
    soon: () => WHY.soon, wait: () => WHY.wait,
    fail: () => '<h2>PvP Mode</h2><p>This couldn’t load. Check your connection and try again.</p><button class="main" data-go="again">Try again</button>',
    sign: () => `<h2>PvP Mode</h2><p>${invited ? `You’ve been invited to match <b>${invited}</b>. ` : ''}Sign in or make a free account to play other people online.</p><button class="main" data-go="sign">Sign in or create an account</button>`,
    home: () => active ? `<h2>PvP Mode</h2><p>You’re in a match against <b>${esc(rival(active.d))}</b>. ${active.d.log.length % 2 === sideOf(active.d) ? 'It’s your turn.' : 'It’s their turn.'}</p>${say()}<button class="main" data-go="resume">Back to the match</button><button class="soft" data-go="quit">Give up</button>`
      : `<h2>PvP Mode</h2><p>Battle another player. Same island, same rules, one winner.</p><p>Other players see you as <b>${esc(myName())}</b>. <button type="button" class="link" data-go="name">Change name</button></p>${captains()}<h3>Public match</h3><p>Play anyone who’s looking right now. You get 45 seconds a turn.</p><button class="main" data-go="find">Find a match</button>
        <h3>Private match</h3><button class="soft" data-go="set">Create a private match</button><form><label>Have a join code?<input name="code" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE" value="${invited}"></label><button class="soft">Join</button></form>${say()}`,
    set: () => `<h2>Private match</h2><div id="scene">${scene()}</div><h3 id="limit">Time for each turn</h3><div class="pick"><button type="button" data-go="timed" data-v="1" aria-pressed="${timed}">Time limit</button><button type="button" data-go="timed" data-v="" aria-pressed="${!timed}">No limit</button></div>
        ${timed ? `<div class="wheel" tabindex="0" role="spinbutton" aria-labelledby="limit" aria-valuemin="30" aria-valuemax="180"><i></i>${TIMES.map(n => `<div>${duel.span(n)}</div>`).join('')}<i></i></div>` : ''}<p class="about">${timed ? 'When your time is up, your turn ends. Leaving doesn’t stop the clock.' : 'Take as long as you like. You can both leave and come back later.'}</p><button class="main" data-go="make">Get a join code</button><button class="soft" data-go="back">Back</button>${say()}`,
    find: () => `<h2>Finding a match</h2><div class="seek">${duel.sprite('H', 0, cap)}<i></i><i></i><i></i></div><p>You’re sailing as <b>${esc(myName())}</b> with ${T.CAPTAINS[cap]}.</p>${say('Looking for another player…')}<button class="soft" data-go="stop">Cancel</button>`,
    code: () => `<h2>Your join code</h2><p class="code" aria-label="${[...view.code].join(' ')}">${view.code}</p><p>Give this code to your friend. They open PvP Mode, type it in and press Join.</p><p><b>${place(view.map)}.</b> ${view.turn ? `Each turn lasts up to ${duel.span(view.turn)}.` : 'There’s no time limit.'}</p><button class="main" data-go="share">${navigator.share ? 'Share invite' : 'Copy invite link'}</button>${say('Waiting for your friend to join…')}<button class="soft" data-go="stop">Cancel this match</button>`,
  };
  function show(v, extra) {
    view = Object.assign(new String(v), extra); box.innerHTML = X + VIEWS[v](); const h = q('h2'); h.tabIndex = -1;
    if (!box.open) box.showModal(); box.scrollTop = 0; h.focus({ preventScroll: true }); if (q('.wheel')) spin(q('.wheel'));
  }
  // The time limit wheel. It scrolls by touch or mouse wheel, and also moves with the arrow keys or a tap on a time.
  function spin(e) {
    const ROW = 44, rows = [...e.querySelectorAll('div')], clamp = i => Math.max(0, Math.min(rows.length - 1, i)); let now = -1, sum = 0;
    const mark = () => {
      if (!e.isConnected) return; // a last scroll signal can arrive after this wheel is gone, when it reads as 0
      const i = clamp(Math.round(e.scrollTop / ROW)); if (i === now) return; rows[now]?.classList.remove('on'); rows[i].classList.add('on'); now = i; limit = TIMES[i];
      e.setAttribute('aria-valuenow', limit); e.setAttribute('aria-valuetext', rows[i].textContent); remember();
    };
    const to = (i, slow) => { e.scrollTo({ top: clamp(i) * ROW, behavior: slow && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' }); if (!slow) mark(); };
    e.addEventListener('scroll', mark, { passive: true });
    e.addEventListener('wheel', x => { x.preventDefault(); const d = x.deltaMode ? x.deltaY * 40 : x.deltaY; if (Math.abs(d) >= 50) { sum = 0; return to(now + Math.sign(d)); } sum += d; if (Math.abs(sum) >= 30) { to(now + Math.sign(sum)); sum = 0; } }, { passive: false });
    e.addEventListener('click', x => { const i = rows.indexOf(x.target); if (i >= 0) to(i, true); });
    e.addEventListener('keydown', x => { const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3, Home: -99, End: 99 }[x.key]; if (d) { x.preventDefault(); to(now + d); } });
    to(TIMES.indexOf(limit)); mark();
  }
  const remember = () => { try { localStorage.setItem(CLOCK, `${limit} ${timed ? 'on' : 'off'}`); } catch {} };
  const tell = t => { const e = q('.say'); if (e) e.textContent = t; };
  const busy = on => box.querySelectorAll('button:not(.shut)').forEach(b => b.disabled = on);

  async function open() {
    cap = captain(cap || duel.saved()); const mine = ++job; drop(); drop = () => {}; if (!account?.ready) return show('soon'); show('wait');
    try {
      const k = await load(); if (mine !== job) return; if (!k) return show('sign');
      await tidy(k); if (mine !== job) return;
      if (active?.d.state === 'code') return hosting(active.id, active.d);
      show('home'); if (invited && !active) q('[name=code]').focus({ preventScroll: true });
    } catch (e) { if (mine === job) show(e.code === 'permission-denied' ? 'soon' : 'fail'); }
  }
  // Looks for a match this player is already in, on any device, and clears away finished ones.
  async function tidy({ f, all }) {
    const lists = await Promise.all(['host', 'guest'].map(k => f.getDocs(f.query(all, f.where(k, '==', me.uid))))); active = null;
    for (const x of lists.flatMap(l => l.docs)) {
      const d = x.data(), old = d.at ? Date.now() - d.at.toMillis() : 0;
      if (d.state === 'on') active = { id: x.id, d };
      else if (d.state === 'code' && old < 6 * 864e5) active ??= { id: x.id, d }; // codes work for a week
      else if (d.state !== 'over' || old > 36e5) f.deleteDoc(x.ref).catch(() => {});
    }
  }

  // ---- Finding a player ----
  const fresh = (f, pub) => ({ v: RULES, pub, state: pub ? 'open' : 'code', host: me.uid, guest: null, hostName: myName(), guestName: '', hostCap: cap, guestCap: '', hostSide: Math.random() < .5 ? 0 : 1, turn: pub ? duel.turn : timed ? limit : 0,
    map: pub ? T.randomMap(Math.random) : ground(), tide: 'HHLLL', log: [], won: null, why: '', at: f.serverTimestamp(), seen: f.serverTimestamp() });
  // Takes the empty seat in a match. If this player was waiting in a match of their own, that one closes in the same step, so nobody ends up in two.
  const sit = ({ f, db, at }, id, own) => f.runTransaction(db, async t => {
    const x = await t.get(at(id)), d = x.exists() && x.data(), stop = why => { throw Object.assign(Error(why), { why }); };
    if (!d || d.guest || d.state !== 'open' && d.state !== 'code') stop('gone'); if (d.host === me.uid) stop('own'); if (d.v !== RULES) stop('old');
    if (own) { const y = await t.get(at(own)); if (!y.exists() || y.data().state !== 'open') stop('taken'); }
    t.update(at(id), { state: 'on', guest: me.uid, guestName: myName(), guestCap: cap, at: f.serverTimestamp() }); if (own) t.delete(at(own));
  });
  async function find() {
    const mine = ++job, k = kit, { f, all, at } = k; let own = null, ownAt = 0, timers = []; show('find');
    const end = () => timers.forEach(clearInterval), live = () => mine === job;
    const look = async () => {
      const got = (await f.getDocs(f.query(all, f.where('state', '==', 'open'), f.limit(20)))).docs.map(x => ({ id: x.id, ref: x.ref, d: x.data() })), when = x => x?.toMillis?.() ?? Date.now();
      for (const x of got) if (x.d.host !== me.uid && Date.now() - when(x.d.seen) > 9e5) f.deleteDoc(x.ref).catch(() => {}); // left behind by someone who closed the page
      // While waiting, only the newer of two waiting players moves, so they never swap past each other.
      const open = got.filter(x => x.d.host !== me.uid && x.d.v === RULES && (!own || when(x.d.at) < ownAt || when(x.d.at) === ownAt && x.id < own)).sort((a, b) => when(b.d.seen) - when(a.d.seen)).slice(0, 4);
      for (const x of open) { if (!live()) return false; try { await sit(k, x.id, own); if (!live()) { leaveEarly(x.id); return true; } end(); join(x.id); return true; } catch (e) { if (e.why === 'taken') return false; } }
      return false;
    };
    try {
      if (await look() || !live()) return;
      const ref = f.doc(all), data = fresh(f, true); await f.setDoc(ref, data); own = ref.id; ownAt = Date.now();
      if (!live()) return void f.deleteDoc(ref).catch(() => leaveEarly(own));
      const off = f.onSnapshot(ref, x => { const d = x.data({ serverTimestamps: 'estimate' }); if (!d || !live()) return; ownAt = d.at?.toMillis() ?? ownAt; if (d.state === 'on') { end(); off(); join(own); } }, () => {});
      const since = Date.now(); let asking = false;
      timers.push(setInterval(() => f.updateDoc(ref, { seen: f.serverTimestamp() }).catch(() => {}), 15000), setInterval(async () => { if (asking) return; asking = true; await look().catch(() => {}); asking = false; }, 9000 + Math.random() * 3000),
        setInterval(() => { if (Date.now() - since > 45000) tell('Nobody else is looking right now. Keep waiting, or create a private match and invite a friend.'); }, 5000));
      drop = () => { end(); off(); f.deleteDoc(ref).catch(() => leaveEarly(own)); };
    } catch (e) { end(); if (live()) { show(e.code === 'permission-denied' ? 'soon' : 'fail'); } }
  }
  // Someone sat down just as this player cancelled, so they're told right away.
  const leaveEarly = async id => { try { const { f, at } = kit, x = await f.getDoc(at(id)), d = x.data(); if (d?.state === 'on') await f.updateDoc(at(id), { state: 'over', won: 1 - sideOf(d), why: 'quit' }); } catch {} };
  async function make() {
    const mine = ++job, { f, at } = kit; busy(true); tell('Making your match…');
    for (let n = 0; n < 5; n++) {
      const code = Array.from(crypto.getRandomValues(new Uint32Array(SIZE)), x => LETTERS[x % LETTERS.length]).join('');
      try { const d = fresh(f, false); await f.setDoc(at(code), d); if (mine === job) hosting(code, d); wild = T.randomMap(Math.random); return; }
      catch (e) { if (e.code !== 'permission-denied') break; } // that code is in use, so try another
    }
    if (mine === job) { busy(false); tell('That didn’t work. Check your connection and try again.'); }
  }
  function hosting(code, { turn, map }) {
    const mine = ++job, { f, at } = kit; show('code', { code, turn, map });
    const off = f.onSnapshot(at(code), x => { if (mine === job && x.data()?.state === 'on') { off(); join(code); } }, () => {});
    drop = () => off();
  }
  const WHYNOT = { gone: 'There’s no open match with that code. Check it and try again.', own: 'That’s your own code. Give it to a friend.', old: 'You and your friend have different versions of the game. Both refresh the page, then make a new code.' };
  async function enter(text) {
    const code = text.toUpperCase().replace(/[^A-Z0-9]/g, ''), mine = ++job; if (code.length !== SIZE) return tell(`A join code has ${SIZE} letters and numbers.`);
    busy(true); tell('Joining…');
    try { await sit(kit, code); invited = ''; if (mine === job) join(code); else leaveEarly(code); }
    catch (e) { if (mine !== job) return; busy(false); tell(WHYNOT[e.why] || (e.code === 'permission-denied' ? WHYNOT.gone : 'That didn’t work. Check your connection and try again.')); }
  }

  // ---- Playing ----
  function join(id, back) {
    const mine = ++job, { f, at } = kit, ref = at(id); let begun = false, given = 0, side = 0; drop = () => {};
    const over = (won, why) => f.updateDoc(ref, { state: 'over', won, why });
    const off = f.onSnapshot(ref, x => {
      const d = x.data({ serverTimestamps: 'estimate' });
      if (!d) { if (begun) duel.ended(null, 'gone'); return; }
      if (!begun) {
        if (d.state !== 'on' || mine !== job) return;
        side = sideOf(d); begun = true; given = d.log.length; if (box.open) box.close();
        const host = d.host === me.uid, caps = [captain(d.hostCap), captain(d.guestCap)]; if (d.hostSide) caps.reverse();
        const ok = d.v === RULES && /^[gjhvK.~]{59}$/.test(d.map) && /^[HL]{3,9}$/.test(d.tide) && duel.begin({ id, map: d.map, tide: d.tide, captains: caps, side, foe: rival(d), pub: d.pub, turn: TIMES.includes(d.turn) ? d.turn : 0, name: TITLE, log: d.log,
          gone: back && (d.pub || d.log.length > 1) ? Math.max(0, Date.now() - d.at.toMillis()) / 1000 : 0,
          send: (line, end) => send(line, end), quit: () => over(1 - side, 'quit').catch(() => {}), claim: () => over(side, 'time').catch(() => {}), stop: () => over(null, 'void').catch(() => {}), leave: () => off() });
        if (!ok) { off(); over(null, 'void').catch(() => {}); active = null; show('home'); tell('The game was updated during that match, so it can’t go on. Nobody loses.'); }
        return;
      }
      for (; given < d.log.length; given++) if (given % 2 !== side) duel.receive(d.log[given]);
      if (d.state === 'over') duel.ended(d.won, d.why);
    }, () => {});
    // While offline, Firebase holds the turn and sends it once the connection is back.
    const send = (line, end) => f.updateDoc(ref, { log: f.arrayUnion(line), at: f.serverTimestamp(), ...(end ? { state: 'over', won: end.won, why: end.why } : {}) }).catch(() => {});
  }

  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-go]'), go = b?.dataset.go; if (!go) return;
    if (go === 'shut') return box.close();
    if (go === 'again') return open();
    if (go === 'sign') { account.next = open; box.close(); return account.open(); }
    if (go === 'name') { account.next = open; box.close(); return account.rename(); }
    if (go === 'cap') { cap = b.dataset.v; try { localStorage.setItem(PREF, cap); } catch {} const code = q('[name=code]').value, y = box.scrollTop; show('home'); q('[name=code]').value = code; box.scrollTop = y; return q('[data-go=cap][aria-pressed=true]').focus({ preventScroll: true }); }
    if (go === 'find') return find();
    if (go === 'set') return show('set');
    if (['older', 'newer', 'shuffle'].includes(go)) { if (go === 'shuffle') wild = T.randomMap(Math.random); else spot = (spot + (go === 'older' ? -1 : 1) + ISLES.length) % ISLES.length; q('#scene').innerHTML = scene(); return q(`[data-go=${go}]`).focus({ preventScroll: true }); }
    if (go === 'back') { show('home'); return q('[data-go=set]').focus(); }
    if (go === 'timed') { timed = !!b.dataset.v; remember(); const y = box.scrollTop; show('set'); box.scrollTop = y; return q('[data-go=timed][aria-pressed=true]').focus({ preventScroll: true }); }
    if (go === 'make') return make();
    if (go === 'stop') { if (String(view) === 'code') { const { f, at } = kit, id = view.code; drop(); drop = () => {}; await f.deleteDoc(at(id)).catch(() => leaveEarly(id)); } return open(); }
    if (go === 'resume') { busy(true); return join(active.id, true); }
    if (go === 'quit') { const { f, at } = kit; busy(true); await f.updateDoc(at(active.id), { state: 'over', won: 1 - sideOf(active.d), why: 'quit' }).catch(() => {}); return open(); }
    if (go === 'share') {
      const url = `${location.origin}${location.pathname}?join=${view.code}`, text = `Play me in Crabbeard! Join code: ${view.code}`;
      try { if (navigator.share) await navigator.share({ title: 'Crabbeard', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); tell('Invite link copied. Waiting for your friend to join…'); } } catch (x) { if (x.name !== 'AbortError') tell(`Copy this link: ${url}`); }
    }
  });
  box.addEventListener('submit', e => { e.preventDefault(); enter(q('[name=code]').value); });
  // Closing the box stops a search. A private match stays open until it's cancelled, so its code keeps working.
  box.addEventListener('close', () => { if (box.open) return; /* reopened already, and open() has stopped the search */ if (['find', 'code', 'wait'].includes(String(view)) && document.getElementById('game').hidden) { job++; drop(); drop = () => {}; } view = ''; });
  addEventListener('pagehide', () => { if (String(view) === 'find') drop(); });

  duel.open = open;
  // Removes this player's matches when they delete their account.
  if (account) account.wipe = async () => {
    const k = await load(); if (!k) return; const { f, all } = k;
    for (const key of ['host', 'guest']) for (const x of (await f.getDocs(f.query(all, f.where(key, '==', me.uid)))).docs) { const d = x.data(); if (d.state === 'on') await f.updateDoc(x.ref, { state: 'over', won: 1 - sideOf(d), why: 'quit' }); await f.deleteDoc(x.ref); }
  };
  const link = new URLSearchParams(location.search).get('join');
  if (link) { invited = link.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, SIZE); history.replaceState(null, '', location.pathname); if (document.getElementById('game').hidden) open(); }
}
