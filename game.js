// Tidehold screens, input, sound and saving. Rules live in engine.js, pictures in art.js.
{
const T = globalThis.Tide, A = globalThis.Art, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---- Saved progress (this browser, plus the player's own account when the page can reach it) ----
// A voyage is one run through the islands: a captain, the perks picked so far, and how many islands it has won.
const KEY = 'tidehold-v1';
let store = { stars: [0, 0, 0, 0, 0, 0], save: null, sound: true, voyage: null, mode: 'medium', best: 0, hard: 0, easy: 0, rough: 'medium', isle: 'open' };
try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const cleanStars = l => T.LEVELS.map((_, i) => Math.min(3, Math.max(0, Math.floor(+l?.[i]) || 0)));
const cleanVoyage = v => v && T.CAPTAINS[v.captain] ? { captain: v.captain, perks: [...new Set(Array.isArray(v.perks) ? v.perks : [])].filter(p => T.PERKS[p]).slice(0, 5), done: Math.min(6, Math.max(0, Math.floor(+v.done) || 0)), n: Math.max(1, Math.floor(+v.n) || 1), offer: Array.isArray(v.offer) && v.offer.length === 3 && v.offer.every(p => T.PERKS[p]) ? v.offer : null } : null;
if (!Object.hasOwn(T.MODES, store.mode)) store.mode = 'medium';
const cleanBest = n => Math.min(999, Math.max(0, Math.floor(+n) || 0)); // most waves outlasted in Outlast the Flood
// `best` is the record on Medium, the only difficulty there used to be. Easy and Hard have their own.
const bestKey = mode => mode === 'easy' || mode === 'hard' ? mode : 'best', bestOf = mode => store[bestKey(mode)];
const bests = () => Object.keys(T.ROUGH).filter(bestOf).map(k => `${T.ROUGH[k][0]} ${bestOf(k)}`).join(', ');
// Accounts keep the Easy and Hard records after the six islands' stars, so the database rules don't have to change.
const shared = () => store.easy || store.hard ? [...store.stars, store.easy, store.hard] : store.stars;
store.stars = cleanStars(store.stars); store.voyage = cleanVoyage(store.voyage); for (const k of ['best', 'easy', 'hard']) store[k] = cleanBest(store[k]); if (!Object.hasOwn(T.ROUGH, store.rough)) store.rough = 'medium'; if (!Object.hasOwn(T.ISLES, store.isle)) store.isle = 'open'; if (store.save?.v !== 2) store.save = null;
// Battles begun on an older version pick up what has changed since: unit stats, jungle, healing, Cannons.
// Every battle passes through here as it opens, whether it was saved, or handed back after the page updated mid-game.
function modern(s) {
  if (s.level >= 0) { const old = s.map; s.map = [...T.expand(T.LEVELS[s.level].map)].map((c, i) => old[i] === 'x' ? 'x' : c).join(''); } // ports that were destroyed stay destroyed
  if (s.flood) { s.mode ??= 'medium'; s.isle ??= 'open'; }
  s.cracked ??= {}; if (s.flood) s.gales ??= s.lastGale ? [] : T.omens(Math.random, bestOf(s.mode)).filter(r => r > s.round); // a run from before storms were rationed
  if (s.flood) { s.storms ??= s.lastGale ? 1 : 0; if (s.gale) { s.gale.kinds ??= [s.gale.kind]; s.gale.n ??= 1; } } // storms from before they grew stronger
  s.stats = s.flood ? [T.statsWith(s.perks[0], s.captain[0]), T.deadStats(s.wave)] : s.perks.map((p, k) => T.statsWith(p, s.captain[k]));
  s.units.forEach(u => { if (!u.moved) u.was ??= u.at; if (s.flood && u.t === 'N') u.cd = 0; });
  s.fallen ??= ['', '']; s.since ??= {}; for (const i in s.own) s.since[i] ??= s.round;
  if (!s.allowed.includes('N')) s.allowed += 'N';
  s.fuse ??= {}; s.armor ??= [false, false]; const old = [0, 1].map(k => Object.keys(s.built).some(i => s.built[i] === 'F' && s.own[i] === k)); s.spent ??= old;
  for (const i in s.built) if (s.built[i] === 'F') s.fuse[i] ??= T.BATTERY.rounds;
  return s;
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
const rank = v => v ? v.n * 1000 + v.done * 10 + v.perks.length : -1;
const merge = d => { const more = cleanStars(d?.stars), v = cleanVoyage(d?.voyage); store.stars = store.stars.map((n, i) => Math.max(n, more[i])); store.best = Math.max(store.best, cleanBest(d?.best)); store.easy = Math.max(store.easy, cleanBest(d?.stars?.[6])); store.hard = Math.max(store.hard, cleanBest(d?.stars?.[7])); if (rank(v) > rank(store.voyage)) store.voyage = v; };
let cloud = null, line = Promise.resolve();
const push = () => line = line.then(async () => {
  const c = cloud; if (!c) return;
  const snap = await c.get(); if (c !== cloud || snap.metadata?.fromCache) return;
  const theirs = snap.exists ? snap.data() : null; merge(theirs); keep();
  const mine = { stars: shared(), voyage: store.voyage, best: store.best };
  if (JSON.stringify([theirs?.stars, rank(theirs?.voyage), theirs?.best ?? 0]) !== JSON.stringify([mine.stars, rank(mine.voyage), mine.best]) && (mine.voyage || mine.best || mine.stars.some(n => n))) await c.set(mine);
  if (!$('home').hidden) home();
}).catch(() => {});
// The website's accounts (account.js) plug in here. Progress made before signing in is added to the first account used in this browser.
// If someone else signs in later, each player's progress is set aside under their own name, so it never mixes.
globalThis.crabProgress = {
  stars: () => store.stars.reduce((a, b) => a + b, 0), best: bests,
  link(id, c) {
    if (store.owner && store.owner !== id) {
      let back = {}; try { localStorage.setItem(KEY + ':' + store.owner, JSON.stringify({ stars: store.stars, voyage: store.voyage, best: store.best, easy: store.easy, hard: store.hard, save: store.save })); back = JSON.parse(localStorage.getItem(KEY + ':' + id) || '{}'); } catch {}
      store.stars = cleanStars(back.stars); store.voyage = cleanVoyage(back.voyage); for (const k of ['best', 'easy', 'hard']) store[k] = cleanBest(back[k]); store.save = back.save?.v === 2 ? back.save : null;
      if (!$('home').hidden) home();
    }
    store.owner = id; keep(); cloud = c; return push();
  },
  unlink() { cloud = null; return line; },
  forget() { cloud = null; delete store.owner; keep(); },
};
(async () => {
  try {
    if (!window.claude?.use) return;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    cloud = db.doc(`data/users/${id}/progress`); push();
  } catch {}
})();

// ---- Sound: short tones and noise, made on the fly ----
let audio = null;
function tone(f, t = 0, d = .12, type = 'triangle', v = .12) {
  if (!store.sound || !audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), s = audio.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, s); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + d);
  o.connect(g).connect(audio.destination); o.start(s); o.stop(s + d);
}
function noise(sec, cut, vol, shape) {
  if (!store.sound || !audio) return;
  const n = audio.sampleRate * sec, b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * shape(i / n);
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol; s.connect(f).connect(g).connect(audio.destination); s.start();
}
const SFX = {
  step: () => tone(330, 0, .06), hit: () => { tone(150, 0, .16, 'square', .09); tone(90, .03, .2, 'sawtooth', .07); }, die: () => { tone(220, 0, .14); tone(140, .1, .25); },
  take: () => { tone(523); tone(784, .1, .2); }, buy: () => { tone(660, 0, .08); tone(880, .07, .14); }, chest: () => { tone(988, 0, .12, 'sine'); tone(1319, .09, .25, 'sine'); },
  tide: () => noise(1.2, 900, .16, x => Math.sin(Math.PI * x)), boom: () => noise(.6, 260, .5, x => (1 - x) ** 3), thunder: () => noise(1.8, 170, .55, x => (1 - x) ** 2 * (.6 + .4 * Math.sin(x * 34))), splash: () => noise(.5, 1600, .14, x => (1 - x) ** 2), cast: () => { tone(440, 0, .08, 'square', .05); tone(660, .06, .16, 'square', .05); },
  crack: () => { noise(.16, 5200, .34, x => (1 - x) ** 4); noise(1.5, 210, .6, x => (1 - x) ** 2.4); }, rumble: () => noise(2.8, 120, .5, x => Math.sin(Math.PI * x) ** 2 * (.6 + .4 * Math.sin(x * 21))),
  roar: () => noise(2.3, 620, .42, x => x < .7 ? (x / .7) ** 1.6 : ((1 - x) / .3) ** 2), sun: () => [523, 659, 784].forEach((f, i) => tone(f, i * .16, .6, 'sine', .07)),
  build: () => { tone(260, 0, .05, 'square', .08); tone(260, .12, .05, 'square', .08); tone(520, .24, .15); },
  wave: () => { tone(98, 0, .7, 'sawtooth', .06); tone(104, .1, .8, 'sawtooth', .05); tone(147, .35, .6, 'triangle', .08); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .13, .35)), lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * .2, .4)),
};
addEventListener('pointerdown', () => { const first = !audio; try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume().catch(() => {}); } catch {} if (first) mood(); });

// Wind under a gathering storm: one looping hiss whose pitch wanders. Level 0 fades it away.
let gust = null, rumbling = 0;
function wind(level, fade = .8) {
  if (!store.sound || !audio || document.hidden) level = 0;
  const now = audio?.currentTime;
  if (!level) { if (gust) { const g = gust; gust = null; g.vol.gain.setTargetAtTime(0, now, Math.min(fade, .25)); setTimeout(() => { g.src.stop(); g.lfo.stop(); g.vol.disconnect(); }, 1500); } return; }
  if (!gust) {
    const b = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(), band = audio.createBiquadFilter(), lfo = audio.createOscillator(), depth = audio.createGain(), vol = audio.createGain();
    src.buffer = b; src.loop = true; band.type = 'bandpass'; band.frequency.value = 430; band.Q.value = 1.6; lfo.frequency.value = .17; depth.gain.value = 190; vol.gain.value = 0;
    lfo.connect(depth).connect(band.frequency); src.connect(band).connect(vol).connect(audio.destination); src.start(); lfo.start(); gust = { src, lfo, vol };
  }
  gust.vol.gain.setTargetAtTime(level * .2, now, fade);
}
// Wind while a storm gathers or rain falls, with a far-off rumble and one soft glow in the clouds every so often.
function mood() {
  const on = s?.flood && s.won === null && !$('game').hidden, g = on && s.gale;
  wind(g ? g.n > 2 ? 1 : .65 : on && T.isWet(s) ? .5 : 0);
  if (!g) { clearTimeout(rumbling); rumbling = 0; }
  else if (!rumbling) { const far = () => { if (!document.hidden) { SFX.rumble(); if (!calm) $('heavens').querySelector('.glow').animate([{ opacity: 0 }, { opacity: .8, offset: .3 }, { opacity: 0 }], 1100); } rumbling = setTimeout(far, 5000 + Math.random() * 4000); }; rumbling = setTimeout(far, 2600); }
}
document.addEventListener('visibilitychange', () => mood());

// ---- Drawing helpers ----
const R = 30, PX = T.XY.map(([r, c]) => [26 + c * 52 + (r & 1 ? 26 : 0), 30 + r * 45]);
const hex = (x, y, k = 1) => `M${x} ${y - R * k}l${26 * k} ${15 * k}v${30 * k}l${-26 * k} ${15 * k}l${-26 * k} ${-15 * k}v${-30 * k}z`;
const LAND = 'gjhvxKq', LIFT = 5;
function mini(map, sea = '#f2cf8b', lake = 'none') {
  const cells = f => T.XY.map((_, i) => f(map[i]) ? hex(PX[i][0], PX[i][1], .97) : '').join('');
  const mark = (i, c) => `<circle cx="${PX[i][0]}" cy="${PX[i][1]}" r="17" fill="${c}"/>`, k = map.indexOf('K');
  return `<svg viewBox="0 0 364 420" aria-hidden="true"><path d="${cells(c => c === '.')}" fill="${sea}"/><path d="${cells(c => c === '~')}" fill="${lake}"/><path d="${cells(c => LAND.includes(c))}" fill="#7cc255"/><path d="${cells(c => c === 'h')}" fill="#a39c8a"/><path d="${cells(c => c === 'j')}" fill="#2c7a3f"/><path d="${cells(c => c === 'q')}" fill="#c99a55"/>${[...map].map((c, i) => c === 'v' ? mark(i, '#fff') : '').join('')}${k === 29 ? '' : mark(k, '#1f2247')}${mark(58 - k, '#e8402c')}</svg>`;
}
$('art').innerHTML = A.poster;

// ---- Title screen and voyage ----
let s = null, run = 0, busy = false, past = [], sel = null, buying = null, aim = null, peek = null, cursor = 29, casting = false, shot = null, tile = null, hiring = false, why = '';
const open = i => i === 0 || store.stars[i] > 0 || store.stars[i - 1] > 0 || (store.voyage?.done ?? 0) >= i;
const owed = () => store.voyage ? Math.min(5, store.voyage.done) - store.voyage.perks.length : 0;
function home() {
  leaveDuel(); run++; busy = false; $('game').hidden = true; $('home').hidden = false; mood();
  const v = store.voyage, first = store.stars.findIndex(n => !n), next = Math.min(5, v ? v.done : first < 0 ? 0 : first);
  $('play').textContent = store.save ? `Continue ${store.save.name}` : v?.done === 6 ? 'Start a new voyage' : v ? `Sail to ${T.LEVELS[next].name}` : 'Choose your captain';
  $('play').onclick = () => store.save ? battle(store.save) : v?.done === 6 ? chooseCaptain() : start(next);
  $('flood').innerHTML = `Outlast the Flood<small>${bests() ? `Best waves: ${bests()}` : 'Hold your fort against the undead'}</small>`;
  $('crew').hidden = !v;
  if (v) $('crew').innerHTML = `${A.sprite('H', 0, v.captain)}<span><b>${T.CAPTAINS[v.captain]}</b>${owed() ? 'A perk is waiting for you' : v.perks.length ? v.perks.map(p => T.PERKS[p][0]).join(', ') : 'No perks yet. Win an island to pick one.'}</span><span>Crew</span>`;
  $('modes').innerHTML = Object.entries(T.MODES).map(([k, [n]]) => `<button data-m="${k}" aria-pressed="${store.mode === k}">${n}</button>`).join('');
  $('modeNote').textContent = T.MODES[store.mode][1] + (store.save?.level >= 0 && (store.save.mode || 'medium') !== store.mode ? ` Your battle on ${store.save.name} stays as it was.` : '');
  $('isles').innerHTML = T.LEVELS.map((l, i) => { const ok = open(i); return `<button data-l="${i}" ${ok ? '' : 'disabled'}>${mini(T.expand(l.map))}<span>${l.name}</span>${ok ? `<span class="stars" role="img" aria-label="${store.stars[i]} of 3 stars">${A.stars(store.stars[i])}</span>` : '<span>Locked</span>'}</button>`; }).join('');
}
$('isles').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) start(+b.dataset.l); };
$('modes').onclick = e => { const b = e.target.closest('button'); if (b) { store.mode = b.dataset.m; keep(); home(); $('modes').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } };
$('rules').onclick = () => rules();
$('skirmish').onclick = () => skirmish();
$('flood').onclick = () => floodStart();
// Online matches need the website's accounts, so pvp.js only exists there.
$('pvp').onclick = () => wire.open ? wire.open() : ask(`${SHUT}<h2 tabindex="-1" autofocus>PvP Mode</h2><p>Battle a friend with a join code, or anyone who’s looking for a match.</p><p>Online matches run on the Crabbeard website, where players have accounts.</p><div class="stack"><a class="main" href="https://crabbeard.com" target="_blank" rel="noopener">Open crabbeard.com</a></div>`, { no() {} });
$('crew').onclick = () => crewList();
const start = i => !store.voyage ? chooseCaptain(() => briefing(i)) : owed() > 0 ? choosePerk(() => start(i)) : briefing(i);
const levelGame = i => { const l = T.LEVELS[i], v = store.voyage; const g = T.newGame({ ...l, ...T.rivalAt(i, store.mode), level: i, captain: [v.captain, l.rival[1]], names: [T.CAPTAINS[v.captain], l.rival[0]], perks: [[...v.perks], l.foe] }); g.mode = store.mode; return g; };

// ---- Dialogs ----
const box = $('box');
function ask(html, acts) {
  box.innerHTML = html; if (!box.open) box.showModal(); box.scrollTop = 0;
  box.onclick = e => { const b = e.target.closest('[data-do]'); if (b && acts[b.dataset.do]?.(b) !== 'stay') box.close(); };
}
const captainCards = act => Object.entries(T.CAPTAINS).map(([k, n]) => `<button class="pic" data-do="${act}" data-v="${k}">${A.sprite('H', 0, k)}<span><b>${n}</b>${trait(k)}<strong>${T.SPECIALS[k].name}.</strong> ${T.SPECIALS[k].text}</span></button>`).join('');
function chooseCaptain(then) {
  ask(`<h2>Choose your captain</h2><p>Your captain fights on every island of this voyage. After each win you pick a perk for the crew.</p><div class="choice">${captainCards('cap')}</div>`, { cap(b) {
    const first = store.stars.findIndex(n => !n), old = store.voyage;
    store.voyage = { captain: b.dataset.v, perks: [], done: old ? 0 : first < 0 ? 0 : first, n: (old?.n ?? 0) + 1, offer: null }; store.save = null; keep(); push(); home();
    if (then) { owed() > 0 ? choosePerk(then) : then(); return 'stay'; }
  } });
}
function choosePerk(then) {
  const v = store.voyage;
  if (!v.offer) { const l = Object.keys(T.PERKS).filter(p => !v.perks.includes(p)).sort(() => Math.random() - .5); v.offer = l.slice(0, 3); keep(); }
  ask(`<h2>Pick a perk</h2><p>${owed() > 1 ? `You have ${owed()} to choose. ` : ''}It lasts for the rest of this voyage.</p><div class="choice">${v.offer.map(p => `<button data-do="perk" data-v="${p}"><b>${T.PERKS[p][0]}</b>${T.PERKS[p][1]}</button>`).join('')}</div>`,
    { perk(b) { v.perks.push(b.dataset.v); v.offer = null; keep(); push(); SFX.chest(); home(); if (owed() > 0) choosePerk(then); else if (then) then(); else return; return 'stay'; } });
}
const NEWS = [null, 'New here: Parrots, and buildings. Tap a port you own to build on it.', 'New here: giant Crabs for hire.'];
function briefing(i) {
  const l = T.LEVELS[i];
  ask(`<h2>${l.name}</h2><div class="unitrow">${A.sprite('H', 1, l.rival[1])}<div><b>${l.rival[0]}</b> holds this island. Special: ${T.SPECIALS[l.rival[1]].name}.${l.foe.length ? ` Crew perks: ${l.foe.map(p => T.PERKS[p][0].toLowerCase()).join(', ')}.` : ''}</div></div><p>${l.tip}</p><p><b>${T.MODES[store.mode][0]}.</b> ${T.MODES[store.mode][1]}</p>${NEWS[i] ? `<p><b>${NEWS[i]}</b></p>` : ''}${store.save ? `<p>This replaces your battle on ${store.save.name}.</p>` : ''}
    <div class="stack"><button class="main" data-do="go">Attack</button><button class="soft" data-do="no">Not yet</button></div>`, { go: () => battle(levelGame(i)), no() {} });
}
function crewList() {
  const v = store.voyage;
  ask(`<h2>Your crew</h2><div class="unitrow">${A.sprite('H', 0, v.captain)}<div><b>${T.CAPTAINS[v.captain]}</b><br>${trait(v.captain)}${T.SPECIALS[v.captain].name}: ${T.SPECIALS[v.captain].text}</div></div>
    <h3>Perks</h3>${v.perks.length ? v.perks.map(p => `<p><b>${T.PERKS[p][0]}.</b> ${T.PERKS[p][1]}</p>`).join('') : '<p>None yet. Win an island to pick your first.</p>'}
    <div class="stack">${owed() ? '<button class="main" data-do="pick">Pick a perk</button>' : ''}<button class="${owed() ? 'soft' : 'main'}" data-do="no">Close</button><button class="soft" data-do="fresh">Start a new voyage</button></div>`,
  { no() {}, pick() { choosePerk(); return 'stay'; }, fresh() { ask('<h2>New voyage?</h2><p>You pick a new captain and start again from First Sands with no perks. Your stars stay.</p><div class="stack"><button class="main" data-do="yes">New voyage</button><button class="soft" data-do="no">Keep this one</button></div>', { yes() { chooseCaptain(); return 'stay'; }, no() {} }); return 'stay'; } });
}
function rules() {
  ask(`<h2>How to play</h2><button class="soft" id="watch">▶ Watch the video (1:38)</button><p>Win by storming the enemy fort, or by filling your hold with ${T.GOAL} treasure chests. Each round, whoever holds more ports digs up one chest, or two if they hold every port still standing.</p>
    <h3>The tide</h3><p>Shoals are open water at high tide and dry sand at low tide. The chart at the top shows the next eight rounds. Anyone still on the sand when the sea returns drowns, except Crabs.</p>
    <h3>The storm</h3><p>A storm hits in round ${T.STORM} to force a finish. From then on, whoever holds more ports digs up 2 chests a round. If ports are tied, the bigger crew gets them. Nobody heals in the storm.</p>
    <h3>PvP Mode</h3><p>Two players, the same rules for both. Find a match with anyone who’s looking, or make a private one and give your friend the code. Who goes first is random, and whoever goes second starts with up to ${T.SECOND} more gold. In public matches you get ${TURN} seconds a turn. In a private match you pick the island and the limit, from 30 seconds to 3 minutes, or play with no limit so you can leave and come back.</p>
    <h3>Difficulty</h3><p>Pick Easy, Medium or Hard on the title screen, any time. It applies to the next island you start. Stars and perks carry over between them.</p>
    <h3>Your turn</h3><p>Each crew member can move, then attack or use their special. Stepping next to an enemy ends the move. Ports are outlined in white until someone claims them, then red for you or blue for your rival. Your fort earns 3 gold a round and each port earns 2. New crew join at your fort and act next round. Hold a port for ${T.SETTLE} rounds in a row and you can hire around it too, until you lose it. A flag marks those ports.</p>
    <h3>Ground</h3><p>Rocks and forts block 2 damage. Ports block 1. Musketeers shoot over troops, up to 2 tiles away, or 3 from rocks. A Musketeer can move 1 tile and shoot, or move 2 and not shoot: gray dots mark the tiles it can’t shoot from this turn. Crew on sand take 1 extra. A blue shield on a tile shows how much less damage anyone there takes from each hit, and an orange triangle shows how much more.</p>
    <h3>Jungle</h3><p>Crew in the jungle are hidden: the other side can’t see them or aim at them, even after they attack from a distance. They stay hidden until they move out or a rival steps next to them. Walking into someone hidden ends your move on the spot. Parrots can’t land in jungle, and nobody can be hired there.</p>
    <h3>Healing</h3><p>Crew who start and end your turn in the same port, or in your fort, heal 4 when your next turn begins, even if they attacked. A unit that a rival has hit since its last turn doesn’t heal. The red heart marks these places. Anywhere else, crew heal 2 if they neither move nor act. Nobody heals past full health.</p>
    <h3>Crew</h3>${Object.entries(T.UNITS).map(([t, u]) => `<div class="unitrow">${A.sprite(t, 0, 'broadside')}<div><b>${u.name}${t === 'H' ? '' : `, ${u.cost} gold`}.</b> Health ${u.hp}, attack ${u.atk}, moves ${u.mv}. ${u.note}${t === 'H' ? '' : ` <b>${T.SPECIALS[t].name}:</b> ${T.SPECIALS[t].text}`}</div></div>`).join('')}
    <h3>Captains</h3>${Object.entries(T.CAPTAINS).map(([k, n]) => `<p><b>${n}, ${T.SPECIALS[k].name}.</b> ${trait(k)}${T.SPECIALS[k].text}</p>`).join('')}
    <h3>Buildings</h3><p>From the second island on, tap a port you own to build there. If someone is standing on it, tap them and press <b>Port</b>. If rivals take the port, the building burns and they loot 3 gold.</p>${Object.values(T.BUILDS).map(b => `<p><b>${b.name}, ${b.cost} gold.</b> ${b.text}</p>`).join('')}
    <p><b>Armor Up, ${T.ARMOR.cost} gold.</b> Tap your fort, or press <b>Fort</b> when someone is standing in it, to arm it with cannons for the rest of the battle. They do ${T.ARMOR.hit} damage to every enemy they can see within ${T.ARMOR.reach} tiles each round. Like a Battery, they can’t see anyone hidden in the jungle.</p>
    <h3>Cannons and ports</h3><p>A direct hit from a Cannon knocks out a port, whether it’s empty or a rival is standing there. A blast beside it does nothing to it. Nobody owns a knocked-out port, and anything built on it is gone. Move someone in to repair and claim it. Anyone already standing there takes it back at the end of their turn.</p><p>A direct hit <b>destroys</b> a port that nobody owns, whether it was knocked out or never claimed. It’s gone for the rest of the battle.</p>
    <h3>Outlast the Flood</h3><p>Hold your fort in the middle of a sinking island for as many waves as you can. There are no chests or tides. Pick Easy, Medium or Hard, each with its own best score, and one of ${Object.keys(T.ISLES).length} islands. A new wave wades ashore every ${T.FLOOD.every} rounds, and every fifth one brings a Dread Captain and makes all the dead stronger. Crew they kill rise again on their side, and a fallen captain comes back as a Dread Captain. Cannons and anyone who falls inside the fort don’t rise. Your Cannons don’t need to reload here, so they can fire every round. Every ${T.FLOOD.gap} rounds the sea takes more shore, marked the round before, until only the fort and the tiles around it are left. Each of the undead you beat pays 1 gold, a Bosun 3 and a Dread Captain 8.</p><p><b>Bonuses:</b> beat a Bosun or a Dread Captain and you get one of these at random. Whoever beat it gets ${T.BOON.B.health} more health, ${T.BOON.B.might} more attack or a whole new turn, or it explodes for ${T.BOON.B.blast} damage to the undead next to it. A Dread Captain gives ${T.BOON.D.health} health, ${T.BOON.D.might} attack, or a blast of ${T.BOON.D.blast} that reaches 2 tiles. Health and attack last for the rest of the run. Storms don’t earn bonuses.</p><p><b>Deep lakes</b> block everyone, the undead too. <b>Quicksand</b> stops the undead where they step in and holds them for their next turn, but your crew can cross it freely.</p><p><b>Storms</b> are down to luck. About half of all runs get one, some get two or three, and a few get none. Dark clouds show what’s coming, and it hits after the undead have moved.</p><p>Each storm in a run is stronger than the last. From the third on it’s a <b>hurricane</b>, which brings two of these at once.</p><p><b>Lightning</b> does ${T.force(1).bolt} damage, or ${T.force(2).bolt} in later storms, to anyone on the yellow tiles, the undead too, and knocks out any port there. It destroys one that was already knocked out.</p><p><b>A rogue wave</b> does ${T.force(1).wave} damage, or ${T.force(2).wave} later, to your crew on tiles beside the sea, except Crabs, and throws extra undead ashore.</p><p><b>Rain</b> soaks the gunpowder. Musketeers, Cannons, Batteries and fort cannons can’t fire for a round, or two in later storms.</p>${Object.entries(T.UNDEAD).map(([t, u]) => `<div class="unitrow">${A.sprite(t, 1)}<div><b>${u.name}.</b> Health ${u.hp}, attack ${u.atk}, moves ${u.mv}. ${u.note}</div></div>`).join('')}
    <div class="stack"><button class="main" data-do="ok">Got it</button></div>`, { ok() {} });
}
let skir = { skill: 1, tide: 'HHLLL', maps: [], n: 0, cap: 'broadside' }; // maps: every one seen since the page opened, and n is the one showing
function skirmish() {
  while (skir.maps.length <= skir.n) skir.maps.push(T.randomMap(Math.random));
  const map = skir.maps[skir.n];
  // Flipping redraws the box, so put the focus back on the arrow that was pressed.
  const flip = (key, by) => () => { skir.n += by; skirmish(); (box.querySelector(`[data-do=${key}]:enabled`) || box.querySelector('[data-do=newer]')).focus({ preventScroll: true }); return 'stay'; };
  const pick = (key, list) => `<div class="pick">${list.map(([v, n]) => `<button data-do="${key}" data-v="${v}" aria-pressed="${String(skir[key]) === String(v)}">${n}</button>`).join('')}</div>`;
  const set = key => b => { skir[key] = key === 'skill' ? +b.dataset.v : b.dataset.v; skirmish(); return 'stay'; };
  ask(`<button class="shut" data-do="no" aria-label="Close"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></button><h2 tabindex="-1" autofocus>Skirmish</h2><div id="preview">${arrow('older', 'M19 6L6 22l13 16', 'Previous map', !skir.n)}${mini(map)}${arrow('newer', 'M7 6l13 16L7 38', skir.n + 1 < skir.maps.length ? 'Next map' : 'New map')}</div><h3>Captain</h3>${pick('cap', Object.entries(T.CAPTAINS).map(([k, n]) => [k, n.split(' ')[1]]))}<h3>Opponent</h3>${pick('skill', [[1, 'Easy'], [2, 'Medium'], [3, 'Hard']])}<p>${['Attacks once a turn, keeps a small crew and earns less gold. No Cannons.', 'Attacks with everyone and hires anything it can afford.', 'Plans ahead and earns 1 more gold a round.'][skir.skill - 1]}</p><h3>Tide</h3>${pick('tide', [['HHLL', 'Quick'], ['HHLLL', 'Steady'], ['HHHLLLL', 'Slow']])}
    <div class="stack"><button class="main" data-do="go">Start battle</button></div>`,
  { skill: set('skill'), tide: set('tide'), cap: set('cap'), older: flip('older', -1), newer: flip('newer', 1), no() {},
    go() { const rest = Object.keys(T.CAPTAINS).filter(k => k !== skir.cap), foe = rest[Math.floor(Math.random() * rest.length)]; battle(T.newGame({ name: 'Skirmish', map, tide: skir.tide, units: 'SARCN', build: true, skill: skir.skill, bonus: skir.skill === 3 ? 1 : 0, gold: 8, par: 14, captain: [skir.cap, foe], names: [T.CAPTAINS[skir.cap], T.CAPTAINS[foe]] })); skir.n = skir.maps.length; } }); // next time, a fresh map, with this one behind the left arrow
}
let floodCap = null, floodMaps = {}; // the island shown is the one you'll play on
const SHUT = '<button class="shut" data-do="no" aria-label="Close"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></button>';
const arrow = (key, d, label, off) => `<button class="turn" data-do="${key}" aria-label="${label}" ${off ? 'disabled' : ''}><svg width="26" height="44" viewBox="0 0 26 44" aria-hidden="true"><path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
function floodStart() {
  floodCap ??= store.voyage?.captain || 'broadside';
  const isles = Object.keys(T.ISLES), at = isles.indexOf(store.isle), isle = T.ISLES[store.isle], map = floodMaps[store.isle] ??= T.isleMap(store.isle), best = bestOf(store.rough);
  const again = pick => { const y = box.scrollTop; keep(); floodStart(); box.scrollTop = y; box.querySelector(pick)?.focus({ preventScroll: true }); return 'stay'; };
  const turn = by => () => { store.isle = isles[(at + by + isles.length) % isles.length]; return again(`[data-do=${by < 0 ? 'older' : 'newer'}]`); };
  const pick = (key, list, on) => `<div class="pick">${list.map(([k, n]) => `<button data-do="${key}" data-v="${k}" aria-pressed="${on === k}">${n}</button>`).join('')}</div>`;
  ask(`${SHUT}<h2 tabindex="-1" autofocus>Outlast the Flood</h2><p>The drowned are walking out of the sea. Hold your fort for as many waves as you can while the island sinks around you.</p>
    <div id="preview">${arrow('older', 'M19 6L6 22l13 16', 'Previous island')}${mini(map, '#4bb9b5', '#0a4a63')}${arrow('newer', 'M7 6l13 16L7 38', 'Next island')}</div><p class="isle"><b>${isle.name}.</b> ${isle.text}</p>
    <h3>Difficulty</h3>${pick('rough', Object.entries(T.ROUGH).map(([k, [n]]) => [k, n]), store.rough)}<p>${T.ROUGH[store.rough][1]}${best ? ` <b>Your best: ${many(best, 'wave')}.</b>` : ''}</p>
    <h3>Captain</h3>${pick('cap', Object.entries(T.CAPTAINS).map(([k, n]) => [k, n.split(' ')[1]]), floodCap)}<p>${trait(floodCap)}<b>${powerName(floodCap, true)}:</b> ${power(floodCap, true)}</p>${store.save ? `<p>This replaces your battle on ${store.save.name}.</p>` : ''}
    <div class="stack"><button class="main" data-do="go">Defend the fort</button></div>
    <h3>What to expect</h3><div class="horde">${['Z', 'B', 'D', 'Q', 'Z'].map(t => A.sprite(t, 1)).join('')}</div>
    <ul><li>A new wave comes every 2 rounds, from every side. If any of them gets into your fort, it’s over.</li><li>Crew they kill rise again on their side, and your captain would come back as a Dread Captain.</li><li>Cannons can fire every round here.</li><li>Every 3 rounds the sea takes more of the shore. Get off the marked tiles in time.</li><li>A storm may blow in, or even a few, each worse than the last. Dark clouds give you one round’s warning.</li><li>Each one you beat pays gold. Beat a Bosun or a Dread Captain for a random bonus too: more health, more attack, another turn or an explosion.</li></ul>`,
  { older: turn(-1), newer: turn(1), rough(b) { store.rough = b.dataset.v; return again('[data-do=rough][aria-pressed=true]'); }, cap(b) { floodCap = b.dataset.v; return again('[data-do=cap][aria-pressed=true]'); },
    go() { keep(); floodMaps = {}; battle(T.newFlood(floodCap, Math.random, best, { mode: store.rough, isle: store.isle, map })); }, no() {} });
}
// What a special does. Captain Selka's works differently when there is no tide to turn.
const power = (k, flood = s?.flood) => flood && k === 'tide' ? 'Holds the water back, so the next stretch of shore sinks a round later.' : T.SPECIALS[k].text;
// Cannons don't reload in Outlast the Flood.
const GUN = 'Shoots up to 3 tiles away, or 4 from rocks.';
const noteOf = (t, flood = s?.flood) => flood && t === 'N' ? 'Fires anywhere on the map, every round. Can’t hit back when attacked.' : flood && t === 'H' ? 'If the undead kill your captain, a Dread Captain rises.' : T.UNITS[t].note;
// What sets a captain apart besides the special.
const trait = k => k === 'longshot' ? `${GUN} Less health, and a move slower. ` : '';
const powerName = (k, flood = s?.flood) => flood && k === 'tide' ? 'Hold the sea' : T.SPECIALS[k]?.name;
$('back').onclick = () => duel ? duelPause() : ask(`<h2>Paused</h2><p>${s.name}${s.mode ? ` on ${(s.flood ? T.ROUGH : T.MODES)[s.mode][0]}` : ''}${s.flood ? `, ${T.ISLES[s.isle].name}` : ''}, round ${s.round}. Your battle is saved after every move.</p><div class="stack"><button class="main" data-do="go">Keep playing</button><button class="soft" data-do="how">How to play</button><button class="soft" data-do="snd">Sound: ${store.sound ? 'on' : 'off'}</button><button class="soft" data-do="again">${s.flood ? 'Start over' : 'Start this map over'}</button><button class="soft" data-do="quit">Back to the islands</button></div>`,
  { go() {}, how() { rules(); return 'stay'; }, snd(b) { store.sound = !store.sound; keep(); mood(); b.textContent = `Sound: ${store.sound ? 'on' : 'off'}`; return 'stay'; }, again: () => restart(), quit: () => home() });
const restart = () => battle(s.flood ? T.newFlood(s.captain[0], Math.random, bestOf(s.mode), { mode: s.mode, isle: s.isle }) : s.level >= 0 && store.voyage ? levelGame(s.level) : T.newGame({ name: s.name, map: s.map, tide: s.tide, units: s.allowed, build: s.build, skill: s.skill, bonus: s.startBonus, gold: s.startGold, par: s.par, captain: s.captain, names: s.names, perks: s.perks }));

// ---- Two players, each on their own screen ----
// Each player's own fort is at the bottom. `flip` means this player moves second, so their screen shows the shared battle turned around (T.mirror).
// Every turn travels as one line of text: the actions in order, and a fingerprint of the battle afterwards. The other game checks each action and plays it out.
const TURN = 45; // seconds a turn lasts in a public match. Private matches pick their own, and 0 means no limit. The clock starts once the other player's turn has finished playing out,
const WATCH = 25; // which can add up to this many seconds.
const GONE = 40; // A player who sends nothing for this long after their time is up loses. The rules in Firebase allow it after 35.
const watching = acts => Math.min(WATCH, 1.5 + acts);
let duel = null, beats = 0;
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const real = () => duel.flip ? T.mirror(s) : s, facing = ev => duel.flip ? ev.map(T.turned) : ev;
function play(a) {
  if (!duel) return T.act(s, a);
  const r = real(), b = duel.flip ? T.turned(a) : a, ev = T.act(r, b); r.acts = [...(r.acts || []), b]; s = duel.flip ? T.mirror(r) : r; return facing(ev);
}
function endRound() { const r = real(), ev = T.endTurn(r); s = duel.flip ? T.mirror(r) : r; return facing(ev); }
// Sends the turn just played. It is kept here until it has arrived, in case the page closes first.
function hand() {
  const d = duel, r = real(), line = JSON.stringify({ n: d.n, a: s.acts || [], h: T.print(r) }), over = r.won === null ? null : { won: r.won, why: s.how };
  d.sent = Date.now(); d.due = d.sent + (d.turn + watching(s.acts?.length || 0)) * 1000;
  store.duel = { id: d.id, n: d.n, line, over }; keep(); d.n++; s.acts = []; d.send(line, over);
}
async function passTurn() {
  const id = run, d = duel; clear(); past = []; busy = true;
  const ev = endRound(); hand(); render(); await show(ev, id); if (run !== id) return;
  busy = false; if (s.won !== null) return finish();
  render(); pump();
}
// Plays out the other player's turn once it has arrived and the screen is free.
async function pump() {
  const d = duel; if (!d || busy || s.won !== null) return;
  if (s.side !== 1 || !d.todo.length) return settle();
  const id = run; busy = true; clear(); past = []; render(); toast(`${d.foe}’s turn`, 800); await wait(calm ? 100 : 600); if (run !== id) return;
  try {
    const turn = JSON.parse(d.todo.shift()); if (!Array.isArray(turn.a) || turn.a.length > 80) throw Error('bad turn');
    for (const b of turn.a) {
      if (!T.legal(real(), b)) throw Error('bad move');
      const ev = play(d.flip ? T.turned(b) : b); await show(ev, id); if (run !== id) return; veil(); if (s.won !== null) break; await wait(140); if (run !== id) return;
    }
    if (s.won === null) { const ev = endRound(); await show(ev, id); if (run !== id) return; }
    s.acts = []; if (T.print(real()) !== turn.h) throw Error('out of step');
  } catch { busy = false; d.stop(); s.won = 2; s.how = 'void'; return finish(); }
  d.n++; busy = false; if (s.won !== null) return finish();
  d.due = Math.min(Date.now() + d.turn * 1000, d.got + (d.turn + WATCH) * 1000); saveGame(); render(); if (d.end) return settle();
  SFX.take(); toast('Your turn', 1000); if (document.hidden) document.title = `Your turn! ${d.name}`;
}
// The match ended some other way: someone left, or ran out of time.
function settle() {
  const d = duel; if (!d?.end || busy || s.won !== null || d.todo.length) return;
  clear(); // a win on the board shows up by playing the turns, so it's never just taken on trust
  s.won = d.end.won === null || d.end.why === 'keep' || d.end.why === 'loot' ? 2 : d.end.won === d.side ? 0 : 1; s.how = d.end.why; finish();
}
const clockText = d => { const n = Math.min(d.turn, Math.max(0, Math.ceil((d.due - Date.now()) / 1000))); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const waiting = () => `${navigator.onLine ? `Waiting for ${esc(duel.foe)} to take their turn.` : 'You’re offline. Your turn is saved, and goes out when you’re back online.'}${duel.turn ? '' : ' You can leave and come back later.'}`;
const span = n => [n >= 60 && `${Math.floor(n / 60)} min`, n % 60 && `${n % 60} sec`].filter(Boolean).join(' ');
function tick() {
  const d = duel, el = $('clock'); if (!d) return;
  const on = s.won === null, mine = s.side === 0, left = d.due - Date.now();
  el.hidden = !on; el.textContent = `${mine ? 'Your turn' : 'Their turn'}${d.turn ? ` ${clockText(d)}` : ''}`; el.classList.toggle('late', on && mine && !!d.turn && left < 10500);
  if (!on || !d.turn || busy) return;
  if (mine && left <= 0) { if (box.open) box.close(); toast('Time’s up', 1000); return passTurn(); }
  // In a private match nobody loses on time before both have had a turn, since the host may still be sending the code.
  if (!mine && !d.todo.length && (d.pub || d.n > 1) && Date.now() - d.sent > (d.turn + GONE) * 1000 && Date.now() - (d.asked || 0) > 8000) { d.asked = Date.now(); d.claim(); }
}
function leaveDuel() { if (!duel) return; duel.leave(); duel = null; clearInterval(beats); $('clock').hidden = true; if (box.open) box.close(); }
function duelPause() {
  const d = duel; if (s.won !== null) return;
  ask(`<h2>${d.pub ? 'PvP match' : 'Private match'}</h2><p>You’re playing ${esc(d.foe)}, round ${s.round}. ${d.turn ? 'The clock keeps running.' : 'There’s no time limit.'}</p><div class="stack"><button class="main" data-do="go">Keep playing</button><button class="soft" data-do="how">How to play</button><button class="soft" data-do="snd">Sound: ${store.sound ? 'on' : 'off'}</button>${d.turn ? '' : '<button class="soft" data-do="quit">Leave for now</button>'}<button class="soft" data-do="give">Give up</button></div>`,
    { go() {}, how() { rules(); return 'stay'; }, snd(b) { store.sound = !store.sound; keep(); b.textContent = `Sound: ${store.sound ? 'on' : 'off'}`; return 'stay'; }, quit: () => home(),
      give() { ask(`<h2>Give up?</h2><p>${esc(d.foe)} wins this match.</p><div class="stack"><button class="main" data-do="no">Keep playing</button><button class="soft" data-do="yes">Give up</button></div>`, { no() {}, yes() { if (duel === d) { d.quit(); store.duel = null; keep(); home(); } } }); return 'stay'; } });
}
function duelOver() {
  const d = duel, won = s.won === 0, foe = esc(d.foe); if (!store.duel?.line) { store.duel = null; keep(); } render(); // a winning turn is kept, in case it hasn't arrived yet
  tick(); (won ? SFX.win : SFX.lose)();
  const how = { keep: won ? `You stormed ${foe}’s fort` : `${foe} took your fort`, loot: won ? `You filled your hold with ${T.GOAL} chests` : `${foe} dug up ${T.GOAL} chests`, quit: won ? `${foe} left the match` : 'You left the match', time: won ? `${foe} ran out of time` : 'You ran out of time' }[s.how];
  ask(`<h2>${s.won === 2 ? 'Match stopped' : won ? 'Victory' : 'Defeat'}</h2><p>${how ? `${how} in round ${s.round}.` : s.how === 'gone' ? 'This match was closed, so nobody wins.' : 'The two games stopped matching, so this one can’t go on. Nobody wins. Refresh the page before you play again.'}</p>${losses(0)}${losses(1)}<div class="stack"><button class="main" data-do="again">Play someone again</button><button class="soft" data-do="quit">Back to the islands</button></div>`,
    { again() { home(); wire.open?.(); }, quit: () => home() });
}
// What pvp.js uses. It finds the other player and carries turns back and forth; everything on the battle screen is here.
const wire = globalThis.crabDuel = {
  open: null, turn: TURN, span, esc, mini, arrow, sprite: A.sprite, about: k => `${trait(k)}<b>${T.SPECIALS[k].name}:</b> ${T.SPECIALS[k].text}`, saved: () => store.voyage?.captain || 'broadside',
  // m: id, map, tide, captains, side (0 moves first), foe, pub, turn (seconds a turn lasts, or 0), name, gone (seconds since the last turn arrived), log, and send, quit, claim, stop, leave.
  begin(m) {
    const mine = store.duel?.id === m.id && store.duel.n === m.log.length ? store.duel : null, r = T.newDuel(m);
    try { for (const l of m.log) T.replay(r, l); } catch { return false; }
    // A turn that was finished but never arrived goes out again. A half-played one carries on from where it was.
    if (mine?.line) { try { T.replay(r, mine.line); } catch { return false; } } else for (const a of mine?.acts || []) { if (!T.legal(r, a)) break; T.act(r, a); r.acts = [...(r.acts || []), a]; }
    leaveDuel(); duel = { ...m, n: m.log.length + (mine?.line ? 1 : 0), todo: [], end: null, flip: m.side === 1, got: Date.now(), sent: Date.now() - m.gone * 1000,
      due: !mine?.line && mine?.due ? Math.min(Date.now() + m.turn * 1000, Math.max(Date.now() + 5000, mine.due)) : Date.now() + Math.min(m.turn, Math.max(r.side === m.side ? 15 : 0, m.turn - m.gone)) * 1000 };
    if (box.open) box.close(); battle(duel.flip ? T.mirror(r) : r, true); beats = setInterval(tick, 500); tick();
    if (mine?.line) duel.send(mine.line, mine.over);
    if (s.won !== null) { finish(); return true; }
    saveGame(); if (document.hidden) document.title = `Match started! ${m.name}`;
    toast(!m.log.length && !mine ? `${s.side ? `${m.foe} goes first` : 'You go first'}${m.turn ? `, ${span(m.turn)} a turn` : ''}` : s.side ? `${m.foe}’s turn` : 'Your turn', 1700); return true;
  },
  receive(line) { if (duel) { duel.got = Date.now(); duel.todo.push(line); pump(); } },
  ended(won, why) { if (duel) { duel.end = { won, why }; settle(); } },
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && duel) document.title = duel.name; });
for (const e of ['online', 'offline']) addEventListener(e, () => { if (duel) render(); });

// ---- Board ----
const board = $('board'), els = new Map();
function buildBoard() {
  const m = s.map, any = T.XY.map((_, i) => i), P = i => PX[i];
  const land = any.filter(i => LAND.includes(m[i])), shoal = any.filter(i => m[i] === '.'), deep = any.filter(i => m[i] === '~');
  const ripple = i => { const [x, y] = P(i); return `M${x - 15} ${y - 7}q7-5 14 0t14 0M${x - 11} ${y + 6}q6-4 12 0t11 0`; };
  // On the islands of Outlast the Flood, deep water means lakes, sunk into the grass.
  const lakes = s.flood ? deep.map(i => { const [x, y] = P(i); return `<path d="${hex(x, y - LIFT, 1.03)}" fill="#a9783f"/><path d="${hex(x, y - LIFT + 3, .95)}" fill="#0f5f78"/><path d="${hex(x, y - LIFT + 5, .74)}" fill="#0a4a63"/>` + (i % 2 ? `<path d="M${x - 15} ${y - 6}q7-5 14 0t14 0M${x - 9} ${y + 7}q5-4 10 0t9 0" stroke="#4aa3b5" stroke-width="2.400" fill="none" stroke-linecap="round"/>` : A.fin(x, y)); }).join('') : '';
  if (s.flood) deep.length = 0;
  board.innerHTML = `${deep.filter((_, k) => k % 3 === 1).map(i => A.fin(...P(i))).join('')}<path d="${deep.filter((_, k) => k % 3 !== 1).map(i => { const [x, y] = P(i); return `M${x - 10} ${y}q5-5 10 0t10 0`; }).join('')}" class="chop" stroke="#2c8a96" stroke-width="2.500" fill="none" stroke-linecap="round"/>
    <path d="${[...land, ...shoal].map(i => hex(...P(i), 1.22)).join('')}" fill="#1f929b"/>
    <path d="${shoal.map(i => hex(...P(i), 1.01)).join('')}" fill="#f2cf8b"/><path d="${shoal.map(ripple).join('')}" stroke="#cf9f57" stroke-width="2.400" fill="none" stroke-linecap="round"/>
    <g class="wet"><path d="${shoal.map(i => hex(...P(i), 1.01)).join('')}" fill="#4bb9b5"/><path d="${shoal.map(ripple).join('')}" stroke="#aeeae0" stroke-width="2.400" fill="none" stroke-linecap="round"/></g>
    <path d="${shoal.map(i => hex(...P(i), .97)).join('')}" fill="none" stroke="#28150c" stroke-opacity=".17" stroke-width="1.500"/>
    <path d="${land.map(i => { const [x, y] = P(i); return `M${x - 26} ${y + 10}l26 15 26-15v9l-26 15-26-15z`; }).join('')}" fill="#94602f"/>
    ${land.map(i => { const [x, y0] = P(i), y = y0 - LIFT; return `<path d="${hex(x, y, 1.005)}" fill="${m[i] === 'h' ? '#8aa85c' : m[i] === 'j' ? '#3f9447' : m[i] === 'q' ? '#c99a55' : i % 3 ? '#84c95a' : '#79bf50'}"/>` + (m[i] === 'h' ? A.skullRock(x, y) : m[i] === 'j' ? A.jungle(x, y) : m[i] === 'q' ? A.bog(x, y) : m[i] === 'g' && i % 4 === 1 ? A.palm(x + 14, y - 4, .72) : ''); }).join('')}
    ${lakes}
    <path d="${land.map(i => hex(P(i)[0], P(i)[1] - LIFT, .97)).join('')}" fill="none" stroke="#28150c" stroke-opacity=".15" stroke-width="1.500"/>
    ${land.filter(i => 'vx'.includes(m[i])).map(i => { const d = hex(PX[i][0], PX[i][1] - LIFT, .93); return `<g data-edge="${i}" class="none"><path d="${d}"/><path class="edge" d="${d}"/></g>`; }).join('')}
    <g id="marks"></g>
    ${land.map(i => { const [x, y] = P(i); return 'vx'.includes(m[i]) ? `<g data-own="${i}" class="none"></g>` : m[i] === 'K' ? `<g class="${i === s.keep[0] ? 'me' : 'foe'}" transform="translate(${x} ${y - 10})">${A.fort}<g data-fort="${i === s.keep[0] ? 0 : 1}"></g></g>` : ''; }).join('')}
    <g id="army"></g><g id="over"></g><g id="fx" pointer-events="none"></g>
    ${any.map(i => `<path class="hit" data-i="${i}" d="${hex(...P(i))}"/>`).join('')}`;
  els.clear();
}
const spotOf = i => { const [x, y] = PX[i]; return `translate(${x}px,${y + (LAND.includes(s.map[i]) ? 0 : 3)}px)`; };
function unitEl(u) {
  let g = els.get(u.id);
  if (!g) {
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', `unit ${u.side ? 'foe' : 'me'}${u.t in T.UNDEAD ? ' dead' : ''}`); g.style.transform = spotOf(u.at);
    g.innerHTML = `<ellipse class="ring" cy="14" rx="19" ry="8.500" fill="none" stroke="#fff" stroke-width="3"/><ellipse cy="14" rx="14" ry="5" fill="#28150c" opacity=".3"/><g class="body"><g${u.side ? ' transform="scale(-1 1)"' : ''}>${A.unit(u.t, s.captain[u.side])}</g></g><g transform="translate(15 14)"><rect x="-9.500" y="-8" width="19" height="16" rx="8" fill="#28150c" stroke="var(--l)" stroke-width="1.500"/><text y="4.800" font-size="13.500" fill="#fff"></text></g><path class="spark" d="M-15 7l4 6-4 6-4-6z" fill="#ffc93c" stroke="#28150c" stroke-width="1.500"/>`;
    if (T.gunner(s, u)) g.dataset.gun = 1; if (u.plus) g.classList.add('boosted'); $('army').append(g); els.set(u.id, g);
  }
  return g;
}
const showHp = (id, hp) => { const g = els.get(id); if (g) { g.dataset.hp = hp; g.querySelector('text').textContent = hp; } };
// Rivals out of sight vanish from the map. Your own hidden units turn see-through.
function veil() { for (const u of s.units) { const g = els.get(u.id), h = T.hidden(s, u); if (g) { g.classList.toggle('cloak', h && u.side === 1); g.classList.toggle('lurk', h && u.side === 0); } } }
function syncUnits() {
  const live = new Set(s.units.map(u => u.id));
  for (const [id, g] of els) if (!live.has(id)) { g.remove(); els.delete(id); }
  for (const u of [...s.units].sort((a, b) => a.at - b.at)) {
    const g = unitEl(u); g.style.transform = spotOf(u.at); showHp(u.id, u.hp);
    g.classList.toggle('ready', !busy && s.side === 0 && u.side === 0 && canAct(u)); g.classList.toggle('primed', u.side ? !u.cd && !s.flood : !busy && s.side === 0 && T.aims(my(), u).length > 0); if (g !== $('army').lastChild) $('army').append(g);
  }
  veil();
}
// A flag flies over ports whose owner can hire there.
const hires = i => s.own[i] !== undefined && !(s.flood && s.own[i]) && (s.built[i] === 'T' || !T.settles(s, i));
const flag = (x, y) => `<g transform="translate(${x} ${y - 20})"><path d="M0 6V-22" stroke="#28150c" stroke-width="3" stroke-linecap="round"/><path d="M0-22H19L14-15.500 19-9H0Z" fill="var(--c)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></g>`;
// Shore guns: a Battery, or a fort that has armored up.
const gunsOn = i => s.built[i] === 'F' || s.map[i] === 'K' && s.armor[i === s.keep[0] ? 0 : 1];
const hireNote = i => s.own[i] === undefined ? '' : s.flood && s.own[i] ? 'The undead hold it. Move someone in to take it back.' : hires(i) ? `${s.own[i] ? 'Rivals' : 'You'} can hire here.` : `${s.own[i] ? 'Rivals' : 'You'} can hire here in ${many(T.settles(s, i), 'round')}.`;
function syncPorts() {
  for (const g of board.querySelectorAll('[data-fort]')) { const on = s.armor[g.dataset.fort]; if (!!g.firstChild !== on) g.innerHTML = on ? A.guns : ''; }
  // The outline is white until someone claims the port, then takes their color.
  for (const g of board.querySelectorAll('[data-edge]')) g.setAttribute('class', s.map[g.dataset.edge] === 'x' ? 'ruin' : ['me', 'foe'][s.own[g.dataset.edge]] || 'none');
  for (const g of board.querySelectorAll('[data-own]')) {
    const i = g.dataset.own, gone = s.map[i] === 'x', out = s.cracked[i], b = gone ? 'x' : out ? '!' : (s.built[i] || '') + (hires(+i) ? '+' : ''); g.setAttribute('class', ['me', 'foe'][s.own[i]] || 'none');
    if (g.dataset.b !== b) { g.dataset.b = b; g.innerHTML = gone ? A.rubble(...PX[i]) : out ? A.wrecked(...PX[i]) : A.port(PX[i][0], PX[i][1], s.built[i] || '') + (hires(+i) ? flag(...PX[i]) : ''); }
  }
}
const my = () => T.view(s, 0);
const foesNear = (u, i) => my().units.filter(v => v.side !== u.side && T.sees(my(), u, v, i) && T.DIST[i][v.at] <= T.range(s, u, i));
const canWalk = u => !u.moved && !u.held && Object.keys(T.reach(my(), u)).length > 1;
const canAct = u => !u.done && (canWalk(u) || foesNear(u, u.at).length > 0 || (T.special(s, u) !== 'tide' && T.aims(my(), u).length > 0));
// What the ground does to a unit: a blue shield means hits do less, an orange triangle means they do more.
const guard = (u, i = u.at) => T.cover(s, u, i);
const shape = c => c > 0 ? '<path d="M0-11 10-8V1Q10 8 0 12-10 8-10 1V-8Z" fill="#2f7fd6" stroke="#fff" stroke-width="2"/>' : '<path d="M0-12 12.500 10H-12.500Z" fill="#ff8a1f" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>';
const symbol = c => `${shape(c)}<text y="${c > 0 ? 4.5 : 8}" font-size="${c > 0 ? 12 : 11}" fill="${c > 0 ? '#fff' : '#28150c'}">${c > 0 ? '−' : '+'}${Math.abs(c)}</text>`;
const says = c => `${Math.abs(c)} ${c > 0 ? 'less' : 'more'} damage`;
const chip = c => c ? `<svg class="chip" viewBox="-14 -14 28 28" role="img" aria-label="${says(c)} per hit on this tile">${symbol(c)}</svg>` : '';
// Healing for a side that rests on a tile, shown as a heart. Only ports and that side's own fort beat resting in the open.
const rests = (i, side) => T.stormy(s) ? 0 : s.map[i] === 'v' || i === s.keep[side] ? 4 + (s.perks[side].includes('rum') ? 2 : 0) : 0;
const heart = n => `<path d="M0 12C-9 5-13 1-12.500-4.500-12-11-4-12 0-6 4-12 12-11 12.500-4.500 13 1 9 5 0 12Z" fill="#e23b3b" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><text y="4" font-size="12" fill="#fff">+${n}</text>`;
const stuck = u => u.mire >= s.round;
const atRisk = u => s.flood ? s.round >= s.sinkAt && !!s.sink[0]?.includes(u.at) && !T.wades(u.t) : T.floodsAfter(s) && s.map[u.at] === '.' && u.t !== 'C';

// Everything the chosen unit could attack this turn: from where it stands if it can, else from the best tile it can walk to.
function targets(u) {
  if (u.done) return {};
  const out = {}, tiles = u.moved ? [u.at] : Object.keys(T.reach(my(), u)).map(Number);
  for (const i of tiles) for (const v of foesNear(u, i)) {
    const f = T.forecast(my(), u, v, i), score = -f.back * 2 + T.cover(s, u, i) - (T.floodsAfter(s) && s.map[i] === '.' && u.t !== 'C' ? 20 : 0) + (i === u.at ? 99 : 0) - T.DIST[u.at][i] * .1;
    if (!out[v.id] || score > out[v.id].score) out[v.id] = { v: v.id, from: i, score, ...f };
  }
  return out;
}

// What a storm leaves behind for a few rounds: scorched ground, burning ports, driftwood and puddles. Each fades as the rounds pass.
let soaked = false;
const PUFF = '<g fill="#3c3a40" opacity=".6"><circle class="puff" r="5"/><circle class="puff" cx="5" cy="-9" r="6.500"/><circle class="puff" cx="1" cy="-20" r="5"/></g>';
const SCAR = {
  burn: n => `<ellipse cy="6" rx="20" ry="10" fill="#2b1c12" opacity=".6"/><ellipse cy="6" rx="11" ry="5" fill="#120b07" opacity=".7"/><path d="M-20 1l-5-3M19 0l6-4M-12 15l-4 4M13 15l5 4M0-5l1-6" stroke="#2b1c12" stroke-width="3" stroke-linecap="round" opacity=".6"/>${n > 1 ? `<g transform="translate(-9 -2)scale(.8)">${PUFF}</g>` : ''}`,
  fire: n => `<g transform="translate(-9 -24)">${n > 1 ? FLAME : PUFF}</g><g transform="translate(11 -20)scale(.75)">${n > 2 ? FLAME : PUFF}</g>`,
  drift: () => '<g stroke="#28150c" stroke-width="1.500"><path d="M-21 9L2-1l3 5-23 11z" fill="#8a5a32"/><path d="M-3 13L20 5l2 5-22 8z" fill="#6f4526"/></g><path d="M-12 2q3-7 8-6M14 2q-1-6 4-8" stroke="#2f7d4f" stroke-width="3" fill="none" stroke-linecap="round"/>',
  pool: () => '<ellipse cx="-3" cy="8" rx="18" ry="8" fill="#4aa9bd" stroke="#2b7f95" stroke-width="1.500"/><ellipse cx="12" cy="1" rx="8" ry="3.500" fill="#4aa9bd"/><path d="M-13 6q6-4 13-2" stroke="#dff6ff" stroke-width="2" fill="none" stroke-linecap="round"/>',
};
const FLAME = '<g class="lick"><path d="M0 8C-9 8-11 0-6-7-5-3-3-3-2-5-3-11 0-16 4-19 3-12 10-8 9 0 8 6 5 8 0 8z" fill="#ff7a1f" stroke="#a3260f" stroke-width="1.500"/><path d="M0 7C-4 7-5 3-2-1 0-4 2-6 3-9 4-4 6-2 5 2 4 6 2 7 0 7z" fill="#ffd94a"/></g>';
function scar(m) {
  const n = s.scars.until - s.round + 1, [x, y] = PX[m.at];
  if (m.k === 'fire' && (T.at(s, m.at) || !s.cracked[m.at] && s.map[m.at] !== 'x')) return ''; // put out once someone moves in
  return `<g class="scar" transform="translate(${x} ${y - LIFT})" opacity="${n > 2 ? 1 : n > 1 ? .8 : .5}">${SCAR[m.k](n)}</g>`;
}
// Flames belong on top of the port, so they go in with the warnings above it.
const scars = (fire = false) => !s.scars || s.round > s.scars.until ? '' : s.scars.marks.filter(m => LAND.includes(s.map[m.at]) || s.map[m.at] === 'x').filter(m => (m.k === 'fire') === fire).map(scar).join('');
const sunrise = () => { const c = $('sea').classList; c.remove('sun'); void $('sea').offsetWidth; c.add('sun'); SFX.sun(); setTimeout(() => c.remove('sun'), 3200); };
function render() {
  if (!s) return;
  const storm = T.stormy(s), low = T.isLow(s), mine = !busy && s.side === 0 && s.won === null;
  board.classList.toggle('low', low); syncPorts(); syncUnits();
  $('title').textContent = s.name; $('round').textContent = s.flood ? `Round ${s.round}` : `Round ${s.round}${storm ? ', storm' : s.round >= T.STORM - 3 ? `, storm in ${T.STORM - s.round}` : ''}`; $('sea').classList.toggle('storm', storm); $('sea').classList.toggle('pour', T.isWet(s)); $('sea').classList.toggle('brew', !!s.gale); $('sea').classList.toggle('big', s.gale?.n > 2); mood();
  if (soaked && !T.isWet(s) && !s.gale) sunrise(); soaked = T.isWet(s);
  $('gold').innerHTML = `${A.coin()}${s.gold[0]}<small>+${T.income(s, 0)}</small>`; $('gold').setAttribute('aria-label', `${s.gold[0]} gold, ${T.income(s, 0)} more each round`);
  $('race').classList.toggle('tally', !!s.flood);
  const lead = T.ahead(s); if (s.flood) tally(); else {
  $('mine').textContent = `You, ${many(T.ports(s, 0), 'port')}`; const held = `, ${many(T.ports(s, 1), 'port')}`; if (duel) $('theirs').innerHTML = `<i>${esc(duel.foe)}</i>${held}`; else $('theirs').textContent = s.names[1] + held;
  document.querySelectorAll('.loot').forEach((p, k) => { p.innerHTML = Array.from({ length: T.GOAL }, (_, i) => `<i class="${i < s.loot[k] ? 'on' : i >= s.loot[k] && i < s.loot[k] + T.digs(s) && lead === k ? 'soon' : ''}"></i>`).join('') + `<b>${s.loot[k]}/${T.GOAL}</b>`; p.setAttribute('role', 'img'); p.setAttribute('aria-label', `${s.loot[k]} of ${T.GOAL} chests`); });
  tideChart(low);
  }

  // Tile marks sit under the units, rings and warnings above them.
  const at = i => [PX[i][0], PX[i][1] - (LAND.includes(s.map[i]) ? LIFT : 0)];
  const dot = (i, c = '#fff') => { const [x, y] = at(i); return `<circle cx="${x}" cy="${y + 2}" r="6.500" fill="${c}" stroke="#28150c" stroke-width="2.500"/>`; };
  const ring = (i, c, on) => { const [x, y] = PX[i]; return `<circle cx="${x}" cy="${y}" r="25" fill="none" stroke="#fff" stroke-width="${on ? 9 : 6}"/><circle cx="${x}" cy="${y}" r="25" fill="none" stroke="${c}" stroke-width="${on ? 6 : 3}"/>`; };
  let under = scars(), over = '';
  if (T.floodsAfter(s)) under += `<path class="warn" d="${[...s.map].map((c, i) => c === '.' ? hex(...PX[i], .82) : '').join('')}" fill="none" stroke="#0d6a77" stroke-width="3.500" stroke-dasharray="7 5"/>`;
  // Shore the sea is about to take: outlined a round ahead, filled in on its last round.
  for (let i = 0; i < T.N; i++) if (T.sinksSoon(s, i)) under += `<path class="${s.round >= s.sinkAt ? 'warn' : ''}" d="${hex(...at(i), .86)}" fill="${s.round >= s.sinkAt ? '#0d6a77a6' : 'none'}" stroke="${s.round >= s.sinkAt ? '#fff' : '#0b4f5c'}" stroke-width="4" stroke-dasharray="7 5"/>`;
  // Where a coming storm will hit, and what it will do to whoever is there.
  if (s.gale) for (let i = 0; i < T.N; i++) {
    const bolt = s.gale.tiles.includes(i);
    if (bolt || s.gale.kinds.includes('wave') && T.bySea(s, i)) under += `<path class="gale" ${bolt ? `data-bolt="${i}"` : ''} d="${hex(...at(i), .88)}" fill="${bolt ? '#ffe14dd9' : '#1f929b8c'}" stroke="${bolt ? '#fff7b8' : '#e8fbff'}" stroke-width="4" stroke-dasharray="${bolt ? '' : '3 6'}" stroke-linecap="round"/>`;
    if (bolt) { const [x, y] = at(i); over += `<g class="gale" data-bolt="${i}" transform="translate(${x} ${y - (T.at(s, i) || s.map[i] === 'v' ? 27 : 2)})">${BOLT}</g>`; }
  }
  over += scars(true);
  const u = sel && T.byId(s, sel), foe = peek && T.byId(s, peek);
  if (u) {
    under += `<path d="${hex(...at(u.at), .92)}" fill="#ffffff66" stroke="${casting ? '#ffc93c' : '#fff'}" stroke-width="4"/>`;
    if (mine && casting) {
      const k = T.special(s, u);
      for (const i of T.aims(my(), u)) if (i !== u.at) { if (k === 'R') { under += `<path d="${hex(...at(i), .9)}" fill="#ffc93c70"/>`; over += dot(i, '#ffc93c'); } else over += ring(i, '#e09a10', shot === i); }
      // Everyone else a blast or broadside would catch, marked with what they'd lose.
      if (shot !== null) for (const h of T.preview(my(), u, shot).hurt) { const w = T.byId(s, h.id), [x, y] = PX[w.at]; if (w.at !== shot) over += `<g class="ground" transform="translate(${x - 11} ${y + 19})"><rect x="-15" y="-10" width="30" height="20" rx="10" fill="${w.side ? '#c5301f' : '#ff8a1f'}" stroke="#fff" stroke-width="2"/><text y="5" font-size="14" fill="${w.side ? '#fff' : '#28150c'}">−${h.n}</text></g>`; }
      // Ports the blast would knock out, or finish off.
      if (shot !== null) for (const q of T.preview(my(), u, shot).ports || []) { const [x, y] = PX[q.i], own = q.side === 0; over += `<g class="ground" transform="translate(${x} ${y - 33})"><rect x="-23" y="-10" width="46" height="20" rx="10" fill="${own ? '#ff8a1f' : q.gone ? '#28150c' : '#c5301f'}" stroke="#fff" stroke-width="2"/><text y="4.500" font-size="12.500" fill="${own ? '#28150c' : '#fff'}">${q.gone ? 'Gone' : 'Out'}</text></g>`; }
      if (shot !== null && k === 'S') { const to = T.BEYOND[u.at][shot], [ax, ay] = PX[u.at], [bx, by] = PX[shot], x = bx + (bx - ax) * .95, y = by + (by - ay) * .95, turn = Math.atan2(by - ay, bx - ax) * 180 / Math.PI; if (to !== undefined) over += `<g transform="translate(${x} ${y})rotate(${turn})"><path d="M-14-6H0v-8L15 0 0 14V6H-14z" fill="#ffc93c" stroke="#28150c" stroke-width="2.500"/></g>`; }
    } else if (mine) {
      if (T.special(s, u) === 'N') for (const i of T.aims(my(), u)) over += ring(i, '#e09a10');
      if (!u.moved && !u.done) for (const k in T.reach(my(), u)) if (+k !== u.at) { const far = u.t === 'A' && !T.range(s, u, +k); under += `<path d="${hex(...at(k), .9)}" fill="#ffffff59"/>`; over += far ? dot(+k, '#8f8375') : dot(+k); }
      for (const id in targets(u)) over += ring(T.byId(s, +id).at, '#c5301f', aim?.v === +id);
      if (aim && aim.from !== u.at) over += `<path d="${hex(...at(aim.from), .86)}" fill="none" stroke="#c5301f" stroke-width="4" stroke-dasharray="8 5"/>`;
    }
  } else if (foe) {
    const seen = new Set(); if (foe.t !== 'N') for (const k in T.reach(T.view(s, 1), foe, T.isLow(s, s.round + (duel?.flip ? 1 : 0)))) for (let j = 0; j < T.N; j++) if (T.DIST[k][j] <= T.range(s, foe, +k) && s.map[j] !== '~') seen.add(j);
    under += `<path d="${[...seen].map(i => hex(...at(i), .92)).join('')}" fill="#ff3524" fill-opacity=".5" stroke="#d3200f" stroke-width="3"/><path d="${hex(...at(foe.at), .92)}" fill="none" stroke="#fff" stroke-width="4"/>`;
  } else if (buying) for (const i of T.spots(s, 0, buying)) { const [x, y] = at(i), plus = `M${x - 8} ${y}h16M${x} ${y - 8}v16`; under += `<path d="${hex(x, y, .9)}" fill="#ffffff80" stroke="#fff" stroke-width="3"/>`; over += `<path d="${plus}" stroke="#28150c" stroke-width="8" stroke-linecap="round"/><path d="${plus}" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`; }
  else if (tile !== null && gunsOn(tile)) under += `<path d="${[...s.map].map((c, j) => c !== '~' && T.DIST[tile][j] <= 2 ? hex(...at(j), .92) : '').join('')}" fill="#ff3524" fill-opacity=".5" stroke="#d3200f" stroke-width="3"/><path d="${hex(...at(tile), .92)}" fill="none" stroke="#fff" stroke-width="4"/>`;
  else if (tile !== null) under += `<path d="${hex(...at(tile), .92)}" fill="#ffffff55" stroke="#fff" stroke-width="4"/>`;
  for (const v of my().units) {
    const [x, y] = PX[v.at], hit = mine && shot === null && T.galeHits(s, v);
    if (hit) over += `<g class="ground" transform="translate(${x - 11} ${y + 19})"><rect x="-15" y="-10" width="30" height="20" rx="10" fill="${v.side ? '#c5301f' : '#ff8a1f'}" stroke="#fff" stroke-width="2"/><text y="5" font-size="14" fill="${v.side ? '#fff' : '#28150c'}">−${Math.min(hit, v.hp)}</text></g>`;
    if (atRisk(v)) over += `<g class="warn"><circle cx="${x - 17}" cy="${y - 14}" r="9" fill="#fff"/><path d="M${x - 17} ${y - 21}q6 7 6 10a6 6 0 0 1-12 0q0-3 6-10z" fill="#0d6a77"/></g>`;
    else if (v.held || stuck(v)) over += `<g${rests(v.at, v.side) ? ' transform="translate(13 31)"' : ''}><circle cx="${x - 17}" cy="${y - 14}" r="9" fill="#fff"/><path d="M${x - 21} ${y - 14}h8v6h-8zM${x - 20} ${y - 14}v-2a3 3 0 0 1 6 0v2" fill="#c5301f" stroke="#c5301f" stroke-width="1.500" fill-rule="evenodd"/></g>`;
  }
  if (document.activeElement === board && board.matches(':focus-visible')) over += `<path d="${hex(...at(cursor), .98)}" fill="none" stroke="#28150c" stroke-width="5"/><path d="${hex(...at(cursor), .98)}" fill="none" stroke="#ffd35c" stroke-width="2.500"/>`;
  // Rocks, ports and forts always show what they do. Sand only warns while someone is standing on it.
  const badge = (i, dx, what) => { const [x, y] = at(i); over += `<g class="ground" transform="translate(${x + dx} ${y - 11}) scale(.78)">${what}</g>`; };
  for (let i = 0; i < T.N; i++) {
    const v = T.at(s, i), c = guard(v || { t: 'S' }, i), h = rests(i, v ? v.side : i === s.keep[1] ? 1 : 0);
    if (c > 0 || c && v) badge(i, 18, symbol(c)); if (v && !v.side && T.hidden(s, v)) badge(i, 18, A.leaf); if (h) badge(i, -18, heart(h));
  }
  $('marks').innerHTML = under; $('over').innerHTML = over;
  panel(mine, u, foe);
  $('undo').disabled = !mine || !past.length; $('end').disabled = $('hire').disabled = !mine; const spent = mine && !s.units.some(v => !v.side && canAct(v));
  $('next').disabled = !mine || spent; $('spent').hidden = !spent;
  $('hire').classList.toggle('glow', mine && [...s.allowed].some(t => !noHire(t)));
}
const BOLT = '<path d="M4-14L-9 2h7l-4 12L9-3H2z" fill="#ffe14d" stroke="#28150c" stroke-width="2.500" stroke-linejoin="round"/>';
const GALES = { bolt: ['Lightning', 'Lightning coming.'], wave: ['The rogue wave', 'Rogue wave coming.'], wet: ['Rain', 'Rain coming.'], all: ['The hurricane', 'Hurricane coming.'] };
const galeName = g => GALES[g.kinds.length > 1 ? 'all' : g.kinds[0]];
// Outlast the Flood has no tide or chests. The top shows the wave, and when the next one and the next flood come.
function tally() {
  const n = s.units.filter(u => u.side).length + s.owing.length, [a, b] = document.querySelectorAll('.loot'), next = T.FLOOD.every - (s.round - 1) % T.FLOOD.every, left = s.sink.length ? s.sinkAt - s.round : -1;
  $('mine').textContent = `Wave ${s.wave}`; $('theirs').textContent = `${n} undead`;
  a.removeAttribute('role'); b.removeAttribute('role'); a.removeAttribute('aria-label'); b.removeAttribute('aria-label');
  a.textContent = `${T.ROUGH[s.mode][0]}${bestOf(s.mode) ? `, best ${bestOf(s.mode)}` : ''}`; b.textContent = `${s.lost[1]} beaten`;
  // Eight rounds ahead: the water climbs when shore sinks, and a green bar marks each new wave.
  let y = 27 - 4 * (6 - s.sink.length), d = `M0 34V${y}`, bars = '';
  for (let k = 0, sunk = 0; k < 8; k++) { if (k && (s.round + k - 1) % T.FLOOD.every === 0) bars += `<rect x="${k * 20 - 2}" width="4" height="34" fill="#9dff8a"/>`; if (left >= 0 && k >= left && (k - left) % T.FLOOD.gap === 0 && sunk < s.sink.length) { sunk++; d += `H${k * 20 + 16}`; y -= 4; d += `L${k * 20 + 24} ${y}`; } }
  document.querySelector('#tide svg').innerHTML = `<rect width="160" height="34" fill="#7cc255"/><path d="${d}H160V34z" fill="#11808c"/>${bars}`;
  $('say').textContent = `Wave ${s.wave + 1} ${next === 1 ? 'next round' : `in ${next} rounds`}. ${s.gale ? galeName(s.gale)[1] : T.isWet(s) ? 'Guns can’t fire.' : left < 0 ? 'The sea has stopped rising.' : left === 0 ? 'Marked shore sinks now.' : `Shore sinks ${left === 1 ? 'next round' : `in ${left} rounds`}.`}`;
}
function tideChart(low) {
  const lv = Array.from({ length: 9 }, (_, k) => T.isLow(s, s.round + k) ? 27 : 7);
  let d = `M0 34V${lv[0]}`; for (let k = 0; k < 8; k++) d += `H${k * 20 + 15}C${k * 20 + 20} ${lv[k]} ${k * 20 + 20} ${lv[k + 1]} ${k * 20 + 25} ${lv[k + 1]}`;
  document.querySelector('#tide svg').innerHTML = `<rect y="16" width="160" height="18" fill="#e0ac62"/><path d="${d}V34z" fill="#11808c" fill-opacity=".94"/>`;
  let n = 1; while (n < 20 && T.isLow(s, s.round + n) === low) n++;
  const soon = n === 1 ? 'after this round' : `in ${n} rounds`;
  $('say').textContent = low ? `Low tide. The sea returns ${soon}.` : `High tide. The sand opens ${soon}.`;
}
function hint() {
  const mine = s.units.filter(u => !u.side), ready = mine.filter(canAct), wet = mine.filter(atRisk), first = s.level === 0;
  if (s.flood) {
    if (wet.length) return `The marked shore sinks after this round. Move ${wet.length === 1 ? 'the unit' : `${wet.length} units`} with a drop.`;
    const close = s.units.some(v => v.side && T.DIST[v.at][s.keep[0]] <= 2);
    if (s.round === 1) return ready.length ? 'Claim ports now for gold, then pull back. The undead come from every side.' : 'Press Hire to add crew, then end your turn.';
    if (!T.at(s, s.keep[0]) && close) return 'Your fort is empty and the undead are close. Put someone in it.';
    if (s.gale) {
      const n = mine.filter(u => T.galeHits(s, u)).length, ks = s.gale.kinds, k = ks[0];
      if (ks.length > 1) return `Hurricane! ${{ bolt: 'Lightning hits the yellow tiles', wave: 'A rogue wave batters the shore' }[k]}${ks[1] === 'wet' ? ', and guns can’t fire for 2 rounds' : ', and a rogue wave batters the shore'}.${n ? ' Move anyone with an orange number.' : ''}`;
      if (k === 'bolt') return `Lightning will hit the yellow tiles. ${n ? `Move the ${n === 1 ? 'unit with an orange number' : `${n} units with orange numbers`}.` : 'Lure the undead onto them.'}`;
      if (k === 'wave') return 'A rogue wave will bring undead and hurt crew beside the sea, except Crabs.';
      return `${T.force(s.gale.n).rain > 1 ? 'For the next 2 rounds' : 'Next round'}, no guns can fire: Musketeers, Cannons, Batteries or the fort.`;
    }
    if (T.isWet(s)) return 'The gunpowder is wet. Musketeers and cannons can’t fire this round.';
    if (T.canArmor(s, 0) && mine.length >= 4) return 'You can Armor Up. Tap your fort to arm it with cannons.';
    if (s.round === 2) return 'Crew the undead kill rise on their side, so pull back anyone badly hurt.';
    if (ready.length) return `${many(ready.length, 'unit')} ready to act. Each of the undead you beat pays gold.`;
    return [...s.allowed].some(t => T.canBuy(s, 0, t)) ? 'Hire crew if you like, then end your turn.' : 'End your turn when you’re ready.';
  }
  if (wet.length) return `The sea returns after this round. Move ${wet.length === 1 ? 'the unit' : `${wet.length} units`} marked with a drop off the sand.`;
  if (T.stormy(s)) {
    const n = my().unseen?.[0], tied = T.ports(s, 0) === T.ports(s, 1), lead = T.ahead(s);
    return `${lead === null ? 'Storm: ports and crew are tied, so nobody gets chests.' : `Storm: ${lead ? 'your rival gets' : 'you get'} 2 chests this round${tied ? ' for the bigger crew' : ''}.`}${n ? ` ${many(n, 'rival')} hiding.` : ''}`;
  }
  if (s.round === T.STORM - 1) return 'A storm hits next round: 2 chests a round, the bigger crew wins port ties, and nobody heals.';
  if (T.holdsAll(s, 0)) return 'You hold every port. Keep them all until the round ends and you dig up 2 chests instead of 1.';
  if (T.holdsAll(s, 1)) return 'Your rival holds every port and digs up 2 chests a round. Take one back to slow them down.';
  if (first && s.round === 1 && mine.every(u => !u.moved)) return 'Tap a unit with a white ring, then tap a dot to move there.';
  if (first && s.round === 1 && ready.length) return 'Good. Ports pay gold and win chests, so claim them first.';
  if (first && s.round === 1) return 'Press Hire to add crew if you have the gold, then end your turn.';
  if (first && s.round === 2) return 'Everyone has a special, like Shove. Its gold button appears when there is someone to use it on.';
  if (s.level === 1 && s.round === 2 && !Object.keys(s.built).length) return 'Tap a port you own to build on it. A Market pays for itself in three rounds.';
  if (T.canArmor(s, 0) && my().units.some(v => v.side && T.DIST[v.at][s.keep[0]] <= 3)) return 'Rivals are close to your fort. Tap the fort to Armor Up with cannons.';
  if (s.round > 1 && !s.loot[0] && !s.loot[1] || first && s.round === 4) return `Hold more ports than your rival to dig up a chest each round. ${T.GOAL} chests win.`;
  if (s.map.includes('j') && (first && s.round === 3 || s.level === 1 && s.round === 1)) return 'Dark trees are jungle. Anyone inside is hidden until they move out or a rival steps next to them.';
  if (first && s.round === 5) return 'Tap an enemy to see where it can strike next turn.';
  if (first && T.isLow(s) && !T.isLow(s, s.round - 1)) return 'The sand is dry. Cross now, but be off it before the sea returns.';
  if (!ready.length) return [...s.allowed].some(t => T.canBuy(s, 0, t)) ? 'Hire crew if you like, then end your turn.' : 'End your turn when you’re ready.';
  if (mine.length >= T.CAP) return `Your crew is full at ${T.CAP}.`;
  return `${many(ready.length, 'unit')} ready to act. ${my().unseen ? `${many(my().unseen[0], 'rival')} hiding in the jungle.` : 'A gold diamond means that unit can use its special now.'}`;
}
const LAKE = ['Deep lake', 'Nobody can cross it, not even the undead. Shove one in and it’s gone. Guns shoot over it and Parrots fly.'];
const GROUND = { q: ['Quicksand', 'The undead stop when they step in it and stay stuck for their whole next turn. They can still strike. Your crew know the way across.'], '~': ['Deep water', 'Nobody can cross it, but Musketeers shoot over it and Parrots fly.'], '.': ['Shoal', 'Dry at low tide, flooded at high tide. Units here take 1 extra damage.'], g: ['Open Ground', 'No cover and nowhere to hide.'], j: ['Jungle', 'Hides whoever is in it from the other side until they move out. Stepping right next to them reveals them. Parrots can’t land here.'], h: ['Skull rocks', 'Block 2 damage. Musketeers up here shoot 3 tiles.'], x: ['Destroyed port', 'Nothing left to claim. It’s out of the game for the rest of this battle: no gold, cover or healing.'], v: ['Port', 'Pays 2 gold a round. Blocks 1 damage. Crew who stay here a full round heal 4 unless they’re hit.'], K: ['Fort', 'Blocks 2 damage. Its own crew heal 4 each round they stay, unless they’re hit. Lose it and the battle is over.'] };
const BRIEF = { F: '2 rounds, once', M: '+2 gold a round', T: 'Hire here now' };
// What a direct hit from a Cannon does to the port it lands on.
function portsText(ports) {
  return ports.map(({ i, side, gone }) => {
    const b = s.built[i], what = `<strong>${side ? s.flood ? 'the undead’s' : 'the enemy' : s.cracked[i] ? 'the damaged' : 'the unclaimed'} port</strong>${b ? `<span class="extra"> and its ${T.BUILDS[b].name}</span>` : ''}`;
    return gone ? `Destroys ${what} for good.` : `Knocks out ${what}.<span class="extra"> ${T.at(s, i) ? 'The rival standing there takes it back after their turn.' : 'Nobody owns it until someone claims it again. A second hit before then destroys it for good.'}</span>`;
  }).join('');
}
// Everyone else a blast or Broadside catches, each with their own bars. Your own crew come first, so they're never missed.
function caught(p, i) {
  const near = p.hurt.map(h => [h, T.byId(s, h.id)]).filter(([, w]) => w.at !== i).sort((a, b) => a[1].side - b[1].side);
  return near.map(([h, w]) => outcome(w, h.n, w.at, false)).join('');
}
function specialText(u) {
  const k = T.special(s, u);
  if (shot === null) return `${power(k)} <strong>Tap a gold target.</strong>`;
  const p = T.preview(my(), u, shot), v = T.at(s, shot), name = v && T.st(s, v).name;
  if (k === 'tide' && s.flood) return s.sink.length ? `The next stretch of shore sinks <strong>${s.round >= s.sinkAt ? 'next round' : `in ${many(s.sinkAt - s.round + 1, 'round')}`}</strong> instead of ${s.round >= s.sinkAt ? 'this round' : s.sinkAt - s.round}.` : 'The sea has already stopped rising.';
  if (k === 'tide') return `Next round will be <strong>${T.isLow(s, s.round + 1) ? 'high' : 'low'} tide</strong> instead of ${T.isLow(s, s.round + 1) ? 'low' : 'high'}.`;
  if (k === 'rally') return `The ${name} gets a <strong>whole new turn</strong>.`;
  if (p.sea) return s.flood ? 'The current <strong>sweeps it away</strong>.' : 'It goes into the sea and <strong>drowns</strong>.';
  if (p.ports?.length) return portsText(p.ports);
  const rest = p.hurt.length - 1, dead = p.hurt[0].kills;
  if (k === 'S') return dead ? '' : p.stuck ? 'Its way is blocked, so it’s crushed instead.' : 'It’s pushed back a tile.';
  if (k === 'C') return dead ? '' : 'It can’t move next turn.';
  if (rest) return '';
  return k === 'A' || k === 'longshot' ? 'Ignores cover. The enemy can’t hit back.' : 'The enemy can’t hit back.';
}
// Bars for the unit panel. A full attack bar is the hardest hit any crew starts with.
const TOP = Math.max(...Object.values(T.UNITS).map(d => d.atk));
const bar = (label, n, max, color, text, say) => `<div class="bar" role="img" aria-label="${label} ${say}"><span>${label}</span><i><u style="width:${Math.min(100, n / max * 100)}%;background:${color}"></u></i><b>${text}</b></div>`;
const healthBar = (hp, max) => bar('Health', hp, max, hp / max > .6 ? '#7fd04e' : hp / max > .3 ? '#ffc93c' : '#ff5a43', `${hp}/${max}`, `${hp} of ${max}`);
// One side of an attack preview: health and attack as they will be afterwards, with the health about to be lost in red.
// The shield is left out for specials that ignore cover.
function outcome(un, loss, i, covered = true) {
  const d = T.st(s, un), hp = Math.max(0, un.hp - loss), name = un.t === 'H' ? s.names[un.side] : `<q>${un.side ? 'Enemy' : 'Your'} </q>${un.t === 'A' ? 'Musket<q class="long">eer</q>' : d.name}`;
  return `<div class="side ${un.side ? '' : 'ours'}">${A.sprite(un.t, un.side, s.captain[un.side])}<div><h4><span>${name}</span>${covered ? chip(guard(un, i)) : ''}<em>${hp ? loss ? `−${loss}` : 'Unhurt' : 'Beaten'}</em></h4>${healthBar(hp, d.hp).replace('</i>', `<s style="width:${(un.hp - hp) / d.hp * 100}%"></s></i>`)}${bar('Attack', hp ? d.atk : 0, TOP, '#ff9a4a', hp ? d.atk : 0, hp ? d.atk : 0)}</div></div>`;
}
// Why someone can't be hired right now, or nothing if they can.
function noHire(t) {
  const short = T.UNITS[t].cost - s.gold[0];
  if (s.units.filter(u => !u.side).length >= T.CAP) return `Your crew is full at ${T.CAP}.`;
  if (short > 0) return `You need ${short} more gold for a ${T.UNITS[t].name}. You earn ${T.income(s, 0)} each round.`;
  return T.spots(my(), 0, t).length ? '' : 'There’s no free tile to hire on. Move someone away first.';
}
// How many more crew you could hire right now: limited by gold, by room in the crew and by free tiles.
// "Up to" when the count only holds for the cheaper units.
function hiresLeft() {
  const all = [...s.allowed], cost = all.map(t => T.UNITS[t].cost), room = Math.min(T.CAP - s.units.filter(u => !u.side).length, Math.max(...all.map(t => T.spots(my(), 0, t).length)));
  const n = Math.max(0, Math.min(room, Math.floor(s.gold[0] / Math.min(...cost)))), sure = Math.min(room, Math.floor(s.gold[0] / Math.max(...cost)));
  return n ? `<p id="left"><span>${n > 1 && sure < n ? 'Up to ' : ''}</span>${many(n, 'hire')} <span>available</span></p>` : '';
}
// Beside the name of a hurt unit in a port or fort: whether it will heal, and by how much.
function mends(u) {
  if (u.side || T.stormy(s, s.round + 1) || !rests(u.at, 0) || u.hp >= T.st(s, u).hp) return '';
  const n = T.healing(s, u);
  return `<small class="mend ${n ? '' : 'later'}">${n ? `Heals ${n}<span> if not hit</span>` : 'Heals if it stays'}</small>`;
}
function panel(mine, u, foe) {
  const p = $('panel'), un = u || foe;
  if (!mine) { p.innerHTML = `<p id="hint">${s.won !== null || s.side !== 1 ? '' : duel ? waiting() : `${s.names[1]} ${s.flood ? 'are' : 'is'} moving.`}</p>`; return; }
  if (u && casting) {
    const k = T.special(s, u), text = specialText(u), act = shot === null ? { hurt: [] } : T.preview(my(), u, shot), h = act.hurt.find(x => T.byId(s, x.id).at === shot), v = h && T.byId(s, h.id);
    const rest = shot === null ? '' : caught(act, shot), n = act.hurt.length;
    p.innerHTML = `<div class="info wide ${v || rest ? 'blow' : ''} ${rest ? `blast ${n > 4 ? 'lots' : ''}` : ''}"><div><h3>${powerName(k)}</h3>${rest && text ? `<p>${text}</p>` : ''}${rest ? '<div class="hits">' : ''}${v ? outcome(v, h.n, v.at, k === 'N') : ''}${rest ? `${rest}</div>` : text && `<p>${text}</p>`}</div>${shot === null ? '<button class="soft" id="no">Back</button>' : `<button class="gild" id="cast">${k === 'tide' ? 'Do it' : k === 'rally' ? 'Rally' : T.SPECIALS[k].name}</button>`}</div>`;
    if ($('no')) $('no').onclick = () => { casting = false; render(); }; if ($('cast')) $('cast').onclick = cast; return;
  }
  if (u && aim) {
    const v = T.byId(s, aim.v);
    p.innerHTML = `<div class="info wide duel"><div><h3>After this attack</h3>${outcome(u, aim.back, aim.from)}${outcome(v, aim.deal, v.at)}<p>${aim.from === u.at ? '' : 'Your unit moves to the marked tile first. '}${aim.kills ? 'The enemy is defeated before it can hit back.' : aim.back ? 'The enemy hits back.' : 'The enemy can’t hit back.'}</p></div><button class="main" id="strike">Attack</button></div>`;
    $('strike').onclick = strike; return;
  }
  if (un) {
    const d = T.st(s, un), c = guard(un), k = T.special(s, un), name = un.t === 'H' ? s.names[un.side] : `${un.side ? 'Enemy ' : ''}${d.name}`;
    const usable = !un.side && T.aims(my(), un).length > 0, pow = powerName(k);
    // The full warning appears when a fight is possible: this unit has a target, or one of yours can hit this rival.
    const fight = un.side ? s.units.some(m => !m.side && targets(m)[un.id]) : Object.keys(targets(un)).length > 0;
    const wait = un.cd ? `${k === 'N' ? 'Reloads' : `${pow} recharges`} in ${many(un.cd, 'round')}.` : '';
    const lurks = !un.side && T.hidden(s, un), port = 'vK'.includes(s.map[un.at]), fort = s.map[un.at] === 'K', arm = fort && un.at === s.keep[0] && s.build && !s.armor[0];
    const zap = T.galeHits(s, un), damp = !un.side && T.isWet(s) && ('AN'.includes(un.t) || T.gunner(s, un));
    const more = zap ? `<span class="alert">${galeName(s.gale)[0]} hits here after the undead move, for ${zap} damage.</span>${un.side ? '' : s.gale.kinds.includes('wave') && un.t !== 'C' && T.bySea(s, un.at) ? s.gale.tiles.length ? ' Move inland, off the yellow tiles.' : ' Move away from the sea.' : ' Move off the yellow tile.'}` : damp ? un.t === 'H' ? 'The gunpowder is wet, so your captain can only strike the next tile this round.' : 'Its gunpowder is wet, so it can’t fire this round.' : !un.side && s.cracked[un.at] ? `This port was knocked out, so it isn’t yours. End this turn here to take it back.` : un.ran && !un.side ? 'Moved 2 tiles, so it can’t shoot this turn.' : lurks ? `<span class="alert hid">Hidden until it moves out or a rival steps next to it.</span> ${wait}` : c && fight ? `<span class="alert ${c > 0 ? 'safe' : ''}">Every hit the unit takes does ${says(c)} while it stays on that tile.</span> ${un.side ? '' : wait}` : un.side ? un.t === 'N' ? `It can hit anyone it sees, anywhere on the map. ${un.cd ? `Reloads in ${many(un.cd, 'round')}.` : 'It’s loaded.'}` : un.t in T.UNDEAD ? `${d.note} Red tiles are where it can strike.` : `Red tiles are where it can strike. ${wait || `${pow} is ready.`}` : wait || (un.done ? 'Has acted this round.' : usable && k === 'N' ? 'Loaded. Tap any gold target on the map to aim at it.' : k === 'N' && un.moved ? 'Can’t fire in a round when it has moved.' : `${T.gunner(s, un) ? `${GUN} ` : ''}${noteOf(un.t)}`);
    p.innerHTML = `<div class="info">${A.sprite(un.t, un.side, s.captain[un.side])}<div><h3>${name}${lurks ? `<svg class="chip" viewBox="-14 -14 28 28" aria-hidden="true">${A.leaf}</svg>` : chip(c)}${stuck(un) ? '<small>Stuck in quicksand</small>' : un.held ? '<small>Held, can’t move</small>' : mends(un)}${un.plus ? `<small style="display:inline-block;white-space:nowrap">${[un.plus.hp && `+${un.plus.hp} health`, un.plus.atk && `+${un.plus.atk} attack`].filter(Boolean).join(', ')}</small>` : ''}</h3>${healthBar(un.hp, d.hp)}${bar('Attack', d.atk, TOP, '#ff9a4a', d.atk, d.atk)}<p>${more}</p></div>${usable || port ? `<div class="acts">${usable ? `<button class="gild" id="spec">${pow}<small>Ready</small></button>` : ''}${port ? `<button class="soft" id="port">${fort ? 'Fort' : 'Port'}<small>${arm ? 'Armor Up' : s.build && s.own[un.at] === 0 && !s.built[un.at] ? 'Build' : 'Info'}</small></button>` : ''}</div>` : ''}</div>`;
    if (port) $('port').onclick = () => { const i = un.at; if ($('game').classList.contains('slim')) setSlim(false); clear(); tile = i; render(); };
    if ($('spec')) $('spec').onclick = () => { casting = true; aim = null; shot = k === 'tide' ? u.at : null; render(); }; return;
  }
  if (tile !== null) {
    const b = s.built[tile];
    if (s.map[tile] === 'K' && s.build) {
      const own = tile === s.keep[0] ? 0 : 1, cost = T.armorCost(s, 0), short = cost - s.gold[0], guns = `${T.ARMOR.hit} damage to every enemy ${own ? 'it' : 'they'} can see within ${T.ARMOR.reach} tiles, every round`;
      if (s.armor[own]) p.innerHTML = `<div><h3 style="font-size:20px">${own ? 'Enemy' : 'Your'} armored fort</h3><p>${own ? `Its cannons do ${T.ARMOR.hit} damage to each of your crew they can see on the red tiles, every round. Storm it to win.` : `Its cannons do ${guns}. The red tiles show their reach.`}</p></div>`;
      else if (own) p.innerHTML = `<div><h3 style="font-size:20px">Enemy fort</h3><p>Blocks 2 damage. Move onto it to win. Your rival can arm it with cannons.</p></div>`;
      else { p.innerHTML = `<div class="info wide"><div><h3>Your fort</h3><p>Armor Up adds cannons that do ${guns}. They last all battle.${short > 0 ? ` <strong>You need ${short} more gold.</strong>` : ''}</p></div><button class="gild" id="armor" ${short > 0 ? 'disabled' : ''}>Armor Up<small>${cost} gold</small></button></div>`; $('armor').onclick = () => perform([{ k: 'armor' }]); }
      return;
    }
    if (s.map[tile] === 'v' && s.own[tile] === 0 && s.build && !b) { p.innerHTML = `<p id="hint">Your port pays 2 gold a round. ${hireNote(tile)} What will you build?</p><div class="cards build">${Object.entries(T.BUILDS).filter(([k]) => k !== 'T' || !hires(tile)).map(([k, d]) => `<button data-b="${k}" ${T.canBuild(s, 0, tile, k) ? '' : 'disabled'}><b>${d.name} ${A.coin(13)}${T.buildCost(s, 0, k)}</b><small>${k === 'F' && s.spent[0] ? 'Already used' : BRIEF[k]}</small></button>`).join('')}</div>`; return; }
    const zapped = s.gale?.tiles.includes(tile) ? `<strong>Lightning strikes here after the undead move.</strong> ` : '';
    const [n, t] = b ? [`${s.own[tile] ? 'Enemy ' : 'Your '}${T.BUILDS[b].name.toLowerCase()}`, `${b === 'F' ? `Blocks 3 damage. Shoots one enemy on the red tiles for ${T.BATTERY.hit}. ${many(s.fuse[tile], 'round')} left.` : T.BUILDS[b].text}${s.own[tile] ? ' Take the port to burn it and loot 3 gold.' : ''}`] : s.cracked[tile] ? ['Damaged port', `${T.at(s, tile)?.side ? `Nobody owns it. The rival standing here takes it back after their next turn.` : 'Nobody owns it. Move someone in to repair and claim it.'} If a Cannon hits it again first, it’s destroyed for good.`] : (s.flood && s.map[tile] === '~' ? LAKE : s.flood && s.map[tile] === '.' ? ['Shallows', 'The undead wade through here. Of your crew, only Crabs can follow.'] : s.flood && T.sinksSoon(s, tile) ? [GROUND[s.map[tile]][0], `Sinks ${s.round >= s.sinkAt ? 'after this round' : 'next round'}. ${GROUND[s.map[tile]][1]}`] : GROUND[s.map[tile]]).map(x => T.stormy(s) ? x.replace(/ [^.]*heal 4[^.]*\./, '') : x);
    p.innerHTML = `<div><h3 style="font-size:20px">${n}</h3><p>${zapped}${t}${s.map[tile] === 'v' && b !== 'T' ? ` ${hireNote(tile)}` : ''}</p></div>`; return;
  }
  const ask = buying ? `Tap a marked tile to place your ${T.UNITS[buying].name}. They can act next round.` : why || (hiring ? 'Who do you want to hire?' : hint());
  p.innerHTML = `<p id="hint">${ask}</p><div id="shop" class="cards ${hiring ? 'open' : ''} ${buying || why ? 'picked' : ''} ${s.allowed.length > 4 ? 'five' : ''}">${[...s.allowed].map(t => `<div class="card"><button class="buy" data-t="${t}" aria-pressed="${buying === t}" aria-disabled="${!!noHire(t)}" aria-label="Hire a ${T.UNITS[t].name} for ${T.UNITS[t].cost} gold">${A.sprite(t, 0)}<span>${t === 'A' ? 'Musket' : T.UNITS[t].name}</span><b>${buying === t ? 'Cancel' : `<span>Hire </span>${A.coin(13)}${T.UNITS[t].cost}`}</b></button><button class="about" data-about="${t}" aria-label="${T.UNITS[t].name} stats"><i>i</i></button></div>`).join('')}${hiresLeft()}</div>`;
}
// The info button on a hire card. Numbers include your perks.
const WALK = { A: '1 tile and shoot, or 2 without shooting' }, SHOOTS = { A: '2 tiles, or 3 from rocks', N: 'Anywhere on the map' };
function about(t) {
  const d = T.st(s, { side: 0, t }), p = T.SPECIALS[t], row = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
  ask(`<div class="unitrow">${A.sprite(t, 0)}<div><h2>${d.name}</h2>${s.flood && t === 'N' ? noteOf(t) : d.note || T.UNITS[t].note}</div></div><dl class="stats">${row('Cost', `${T.UNITS[t].cost} gold`)}${row('Health', d.hp)}${row('Attack', d.atk)}${row('Moves', d.mv === T.UNITS[t].mv && WALK[t] || many(d.mv, 'tile'))}${row('Range', SHOOTS[t] || 'Next tile only')}</dl><p><b>${p.name}:</b> ${p.text} ${T.waits(s, t, 0) ? `Recharges in ${T.waits(s, t, 0)} rounds.` : 'Ready again every round.'}</p><div class="stack"><button class="main" data-do="ok">Got it</button></div>`, { ok() {} });
}
$('panel').addEventListener('click', e => {
  const i = e.target.closest('[data-about]'); if (i) return about(i.dataset.about);
  const t = e.target.closest('[data-t]'), b = e.target.closest('[data-b]');
  if (t) { const k = t.dataset.t; why = noHire(k); buying = why || buying === k ? null : k; hiring = true; render(); if (why && $('game').classList.contains('slim')) toast(why.split('. ')[0], 1600); }
  if (b && !b.disabled && tile !== null) perform([{ k: 'build', at: tile, b: b.dataset.b }]);
});

// ---- Input ----
const clear = () => { sel = aim = peek = buying = tile = shot = null; casting = hiring = false; why = ''; };
function tap(i) {
  if (busy || !s || s.side !== 0 || s.won !== null) return;
  const v = T.at(my(), i), u = sel && T.byId(s, sel);
  if (buying) { const t = buying; if (T.spots(s, 0, t).includes(i)) return perform([{ k: 'buy', t, to: i }]); clear(); return render(); }
  if (u && casting) {
    if (T.special(s, u) === 'tide') { casting = false; shot = null; return render(); }
    if (T.aims(my(), u).includes(i)) { if (T.special(s, u) === 'R' || shot === i) { shot = i; return cast(); } shot = i; return render(); }
    casting = false; shot = null; if (i === u.at || !v) return render();
  }
  // A loaded cannon can be aimed just by tapping what it should hit.
  if (u && T.special(s, u) === 'N' && T.aims(my(), u).includes(i) && !(i in T.reach(my(), u) && !v)) { aim = null; casting = true; shot = i; return render(); }
  if (u) {
    if (v && v.side) { const t = targets(u)[v.id]; if (t) { if (aim?.v === v.id) return strike(); aim = t; return render(); } }
    else if (!v && !u.moved && !u.done && i in T.reach(my(), u)) return perform([{ k: 'move', u: u.id, to: i }], u.id);
  }
  // Tapping a unit on a port or fort again shows the place itself, as its Port or Fort button does. One more tap goes back to the unit.
  const again = v && (v.id === sel || v.id === peek), same = tile === i; clear();
  if (again) { if ('vK'.includes(s.map[i])) tile = i; } else if (v) v.side ? peek = v.id : sel = v.id; else if (!same) tile = i;
  render();
}
function strike() {
  if (!aim || busy) return;
  const u = T.byId(s, sel), a = [{ k: 'hit', u: sel, v: aim.v }]; if (aim.from !== u.at) a.unshift({ k: 'move', u: sel, to: aim.from });
  perform(a);
}
function cast() { if (shot === null || busy) return; const u = T.byId(s, sel); perform([{ k: 'cast', u: sel, at: shot }], T.special(s, u) === 'R' ? sel : undefined); }
board.addEventListener('click', e => { const h = e.target.closest('[data-i]'); if (h) tap(+h.dataset.i); });
board.addEventListener('keydown', e => {
  const go = { ArrowLeft: [-52, 0], ArrowRight: [52, 0], ArrowUp: [0, -45], ArrowDown: [0, 45] }[e.key];
  if (go) { const x = PX[cursor][0] + go[0], y = PX[cursor][1] + go[1]; let b = cursor, bd = 60; PX.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (i !== cursor && d < bd - .01) { b = i; bd = d; } }); if (bd < 40) cursor = b; e.preventDefault(); render(); }
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(cursor); }
});
board.addEventListener('focus', () => render()); board.addEventListener('blur', () => render());
addEventListener('keydown', e => { if ($('game').hidden || box.open || busy) return; if (e.key === 'Escape') { clear(); render(); } if (e.key === 'e') $('end').click(); if (e.key === 'u') $('undo').click(); if (e.key === 'n') $('next').click(); if (e.key === 'c') $('hire').click(); if (e.key === 'h') $('hide').click(); if (e.key === 's') $('spec')?.click(); if (e.key === 'p') $('port')?.click(); });
// On wide screens the side panel can be tucked away. The choice is remembered on this device.
function setSlim(on) { store.slim = on; $('game').classList.toggle('slim', on); const b = $('hide'); b.title = on ? 'Show panel' : 'Hide panel'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', !on); }
$('hide').onclick = () => { setSlim(!store.slim); keep(); };
setSlim(!!store.slim);
$('heavens').innerHTML = `<div class="gloom"></div><div class="shade"></div><div class="glow"></div>${Array.from({ length: 6 }, (_, k) => `<div class="cloud" style="--k:${k}"><svg viewBox="0 0 200 90"><path d="M22 78Q0 76 4 56 8 40 28 42 30 16 60 18 76 0 102 10 124 2 138 24 166 18 172 44 196 44 196 62 194 78 174 78z" fill="#1e2740"/><path d="M34 62Q40 40 64 46 78 26 104 36 128 30 136 50 156 46 164 62" fill="none" stroke="#3b4a70" stroke-width="7" stroke-linecap="round"/></svg></div>`).join('')}<div class="rain"></div><div class="beam"></div>`;
$('undo').onclick = () => { if (busy || !past.length) return; s = past.pop(); clear(); saveGame(); render(); };
$('hire').onclick = () => { if (busy || s.side !== 0 || s.won !== null) return; const on = hiring; clear(); hiring = !on || !$('game').classList.contains('slim'); render(); };
$('next').onclick = () => { const l = s.units.filter(u => !u.side && canAct(u)); if (!l.length) return; const k = l.findIndex(u => u.id === sel); clear(); sel = l[(k + 1) % l.length].id; render(); };
$('end').onclick = () => {
  if (busy || s.side !== 0 || s.won !== null) return;
  const wet = s.units.filter(u => !u.side && atRisk(u)), n = wet.length;
  if (!n) {
    const lost = s.units.filter(u => !u.side && T.galeHits(s, u) >= u.hp);
    if (!lost.length) return enemyTurn();
    return ask(`<h2>The storm is about to hit</h2><p>${lost.length === 1 ? 'One of your units' : `${lost.length} of your units`}${lost.some(u => u.t === 'H') ? ', <b>including your captain</b>,' : ''} won’t survive ${{ bolt: 'the lightning', wave: 'the rogue wave' }[s.gale.kinds.length > 1 ? '' : s.gale.kinds[0]] || 'the hurricane'} if you end the turn now.</p><div class="stack"><button class="main" data-do="no">Go back</button><button class="soft" data-do="yes">End turn anyway</button></div>`, { no() {}, yes: () => enemyTurn() });
  }
  ask(`<h2>${s.flood ? 'The shore is sinking' : 'The sea is coming back'}</h2><p>${n === 1 ? 'One of your units is' : `${n} of your units are`} still on the ${s.flood ? 'marked shore' : 'sand'}${wet.some(u => u.t === 'H') ? ', <b>including your captain</b>,' : ''} and will be swept away if you end the turn now.</p><div class="stack"><button class="main" data-do="no">Go back</button><button class="soft" data-do="yes">End turn anyway</button></div>`, { no() {}, yes: () => enemyTurn() });
};

// ---- Playing out what happened ----
const saveGame = () => { if (duel) { if (s.side === 0 && s.won === null) { store.duel = { id: duel.id, n: duel.n, acts: s.acts || [], due: duel.due }; keep(); } return; } store.save = s && s.won === null ? s : null; keep(); };
const NS = 'http://www.w3.org/2000/svg';
function fx(i, html, ms = 1000, dy = -14) { const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `translate(${PX[i][0]} ${PX[i][1] + dy})`); g.innerHTML = html; $('fx').append(g); setTimeout(() => g.remove(), ms); }
const float = (i, text, color = '#fff') => fx(i, `<text class="fx" fill="${color}">${text}</text>`);
const boom = i => { SFX.boom(); fx(i, '<g class="boom"><circle r="26" fill="#ff8a2b"/><circle r="16" fill="#ffe28a"/><circle r="7" fill="#fff"/></g>', 460, 0); };
// A cannonball arcing from one tile to another.
async function lob(a, b) {
  if (calm) return;
  const [ax, ay] = PX[a], [bx, by] = PX[b], g = document.createElementNS(NS, 'g'), ms = 300 + T.DIST[a][b] * 45, top = 30 + T.DIST[a][b] * 9;
  g.innerHTML = '<circle r="6.500" fill="#1b1a24" stroke="#fff" stroke-width="1.500"/>'; $('fx').append(g);
  g.animate(Array.from({ length: 13 }, (_, k) => { const p = k / 12; return { transform: `translate(${ax + (bx - ax) * p}px,${ay - 16 + (by - ay + 16) * p - Math.sin(p * Math.PI) * top}px)` }; }), { duration: ms, fill: 'forwards' });
  await wait(ms); g.remove();
}
const shake = id => els.get(id)?.querySelector('.body').animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: calm ? 1 : 200 });
let toastTimer;
function toast(text, ms = 1000) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }
// The whole map jolts, and whoever was hit is thrown back.
const quake = (px, ms) => calm || board.animate(Array.from({ length: Math.round(ms / 45) + 1 }, (_, k, n = Math.round(ms / 45)) => { const d = px * (1 - k / n); return { transform: `translate(${k % 2 ? d : -d}px,${(k % 3 - 1) * d * .6}px)` }; }), ms);
// Captain Flint's bullet, with a puff of smoke at the muzzle.
async function tracer(from, to) {
  const [ax, ay] = PX[from], [bx, by] = PX[to]; if (calm) return;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.innerHTML = `<circle class="puff" cx="${ax}" cy="${ay - 6}" r="9" fill="#fff" opacity=".8"/><circle class="ball" cx="${ax}" cy="${ay - 6}" r="4.500" fill="#28150c" stroke="#ffd35c" stroke-width="2"/>`; $('fx').append(g);
  g.firstChild.animate([{ opacity: .8 }, { opacity: 0 }], 260); g.lastChild.animate([{ transform: 'none' }, { transform: `translate(${bx - ax}px,${by - ay}px)` }], { duration: 70 + 45 * T.DIST[from][to], easing: 'linear', fill: 'forwards' });
  await wait(70 + 45 * T.DIST[from][to]); g.remove();
}
// Beating a Bosun or a Dread Captain brings one of four bonuses.
async function bonus(e) {
  toast({ health: `Bonus: +${e.n} health!`, might: `Bonus: +${e.n} attack!`, blast: 'Bonus: it explodes!', again: 'Bonus: another turn!' }[e.kind], 1400);
  if (e.kind === 'blast') { boom(e.at); if (e.big) for (const i of T.NEAR[e.at]) boom(i); quake(e.big ? 9 : 5, e.big ? 500 : 300); await wait(450); return; }
  SFX.win(); await wait(calm ? 200 : 500); if (e.kind === 'again') return;
  const g = els.get(e.id); if (e.kind === 'health' && g) showHp(e.id, +g.dataset.hp + e.n);
  g?.classList.add('boosted'); float(e.at, `+${e.n} ${e.kind === 'health' ? 'health' : 'attack'}`, e.kind === 'health' ? '#c9f7a5' : '#ffd35c'); await wait(650);
}
const fling = id => calm || els.get(id)?.querySelector('.body').animate([{ transform: 'none' }, { transform: 'translate(-9px,-17px) rotate(-22deg)', offset: .35 }, { transform: 'translate(-3px,0) rotate(6deg)', offset: .75 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
const WALL = '<svg width="100%" height="100%" aria-hidden="true"><defs><pattern id="crest" width="150" height="70" patternUnits="userSpaceOnUse"><path d="M0 44Q20 8 62 6 104 6 112 30 92 20 84 34 92 52 150 44V70H0z" fill="#2fa7ab"/><path d="M0 44Q20 8 62 6 104 6 112 30" fill="none" stroke="#f4fdff" stroke-width="9" stroke-linecap="round"/><circle cx="112" cy="33" r="7" fill="#f4fdff"/><circle cx="124" cy="25" r="4" fill="#f4fdff"/><circle cx="100" cy="42" r="5" fill="#f4fdff"/></pattern><pattern id="face" width="110" height="600" patternUnits="userSpaceOnUse"><path d="M14 0q14 60 0 130M62 20q-12 50 4 120M92 0q8 40-2 90" stroke="#7fd6d3" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/></pattern><pattern id="foam" width="64" height="40" patternUnits="userSpaceOnUse"><circle cx="12" cy="20" r="15" fill="#f4fdff"/><circle cx="36" cy="24" r="13" fill="#dff6ff"/><circle cx="56" cy="18" r="14" fill="#f4fdff"/></pattern></defs><rect width="100%" height="70" fill="url(#crest)"/><rect y="69" width="100%" height="100%" fill="#16808c"/><rect y="69" width="100%" height="100%" fill="url(#face)"/><svg y="100%" overflow="visible"><rect y="-40" width="100%" height="40" fill="url(#foam)"/></svg></svg>';
async function show(ev, id) {
  let kind = '';
  for (const e of ev) {
    if (run !== id) return;
    const g = els.get(e.id), who = T.byId(s, e.id), dark = i => who?.side === 1 && T.concealed(s, 1, i);
    // A rival's steps show only where you could see them.
    if (e.e === 'move') { $('army').append(g); for (let k = 1; k < e.path.length; k++) { const i = e.path[k], h = dark(i); if (h && dark(e.path[k - 1])) { g.style.transform = spotOf(i); continue; } g.classList.remove('cloak'); g.style.transform = spotOf(i); SFX.step(); await wait(calm ? 40 : s.flood && who?.side ? 75 : 155); g.classList.toggle('cloak', h); } }
    if (e.e === 'spot') { veil(); g?.classList.remove('cloak'); SFX.take(); float(e.at, 'Spotted!', '#ffd35c'); await wait(450); }
    if (e.e === 'hit') {
      if (T.DIST[e.from][e.to] > 1 && els.get(e.id)?.dataset.gun) { SFX.boom(); await tracer(e.from, e.to); }
      const [ax, ay] = PX[e.from], [bx, by] = PX[e.to]; if (g.classList.contains('cloak')) toast('A shot from the jungle!', 900);
      g.querySelector('.body').animate([{ transform: 'none' }, { transform: `translate(${(bx - ax) * .4}px,${(by - ay) * .4}px)` }, { transform: 'none' }], { duration: calm ? 1 : 280 }); await wait(130);
      SFX.hit(); float(e.to, `−${e.n}`); showHp(e.on, Math.max(0, els.get(e.on).dataset.hp - e.n)); shake(e.on); await wait(360);
    }
    if (e.e === 'wave') { SFX.wave(); toast(`Wave ${e.n}`, 1200); await wait(700); }
    if (e.e === 'stronger') { toast('The dead grow stronger!', 1500); syncUnits(); await wait(1300); }
    if (e.e === 'rise') { syncUnits(); SFX.splash(); for (const i of e.ids) els.get(i)?.querySelector('.body').animate([{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: calm ? 1 : 500 }); await wait(calm ? 40 : 520); }
    if (e.e === 'turn') { syncUnits(); float(e.at, 'Rises again', '#b6ff9c'); if (e.t === 'D') { SFX.rumble(); toast('Your captain has turned!', 1700); } await wait(e.t === 'D' ? 1100 : 450); }
    if (e.e === 'sink') { SFX.tide(); buildBoard(); render(); toast('The sea takes the shore', 1300); await wait(1100); }
    if (e.e === 'brew') {
      const c = $('sea').classList; SFX.rumble(); c.add('brew'); c.toggle('big', e.n > 2); mood();
      toast(e.kinds.length > 1 ? 'A hurricane is coming!' : (e.n > 1 ? { bolt: 'Fierce lightning coming!', wave: 'A huge wave is coming!', wet: 'A downpour is coming!' } : { bolt: 'Lightning is coming!', wave: 'A rogue wave is coming!', wet: 'Rain is coming!' })[e.kinds[0]], 1900); await wait(1600);
    }
    if (e.e === 'gale') {
      kind = 'gale'; const c = $('sea').classList, hits = ev.filter(x => x.e === 'hurt' && x.gale === e.kind), leave = (k, i) => { for (const m of s.scars.marks) if (m.k === k && (i === undefined || m.at === i)) $('marks').insertAdjacentHTML('beforeend', scar(m)); };
      const strike = h => { if (h.done || !els.get(h.id)) return; h.done = true; SFX.hit(); float(h.at, `−${h.n}`); showHp(h.id, Math.max(0, els.get(h.id).dataset.hp - h.n)); fling(h.id); };
      // Everything goes quiet for a moment before it hits.
      if (e.first) { clearTimeout(rumbling); rumbling = 0; wind(0); c.add('hush'); await wait(calm ? 350 : 950); if (e.n > 2) { toast('Hurricane!', 1300); SFX.thunder(); quake(5, 500); await wait(500); } }
      c.remove('hush'); c.add('hit');
      if (e.kind === 'bolt') {
        if (e.n < 3) toast('Lightning!', 1000);
        // One soft flash for the whole volley, and never more than three bolts a second.
        if (!calm) { c.add('flash'); setTimeout(() => c.remove('flash'), 260); }
        for (const [k, i] of e.tiles.entries()) {
          const turn = k % 2 ? 'scale(-1 1)' : ''; SFX.crack(); quake(e.n > 1 ? 7 : 5, 280);
          const m = board.getScreenCTM(), z = $('sea').getBoundingClientRect(), p = new DOMPoint(...PX[i]).matrixTransform(m);
          $('heavens').insertAdjacentHTML('beforeend', `<svg class="bolt" style="left:${p.x - z.left}px;top:${p.y - z.top}px"><g transform="scale(${m.a})"><g transform="${turn}"><path d="M30-470L2-330 20-338-14-200 8-210-12-88 6-96 0 0 26-118 8-110 34-226 12-216 44-356 24-348 56-470z" fill="#fffbe0" stroke="#ffc93c" stroke-width="4" stroke-linejoin="round"/></g><ellipse cy="4" rx="34" ry="17" fill="#fff7b8" opacity=".85"/></g></svg>`);
          const bolt = $('heavens').lastChild; setTimeout(() => bolt.remove(), 470); for (const n of board.querySelectorAll(`[data-bolt="${i}"]`)) n.remove();
          if (s.scars.marks.some(m => m.at === i && m.k === 'fire')) fx(i, `<g transform="translate(0 -12)scale(1.5)">${FLAME}</g>`, 1500, 0);
          leave('burn', i); hits.filter(h => h.at === i).forEach(strike); await wait(calm ? 90 : 340); if (run !== id) return;
        }
        await wait(250);
      } else if (e.kind === 'wave') {
        if (e.n < 3) toast('Rogue wave!', 1200);
        SFX.roar();
        if (calm) { hits.forEach(strike); await wait(500); } else {
          // A wall of water rolls down over the whole island, and hits everyone as it reaches them.
          const sea = $('sea').getBoundingClientRect(), wall = document.createElement('div'), ms = 1900, tall = Math.max(190, sea.height * .42), from = -tall, to = sea.height + 20; wall.className = 'wall'; wall.style.height = `${tall}px`; wall.innerHTML = WALL; $('heavens').append(wall);
          const roll = wall.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }], { duration: ms, fill: 'forwards' }); quake(4, ms);
          const due = hits.map(h => { const g = els.get(h.id)?.getBoundingClientRect(); return [h, g ? ((g.top + g.height / 2 - sea.top) - tall * .1 - from) / (to - from) * ms : 0]; }).sort((p, q) => p[1] - q[1]);
          let t = 0; for (const [h, at] of due) { const gap = Math.max(0, at - t); await wait(gap); t += gap; if (run !== id) break; strike(h); }
          if (run === id) { SFX.splash(); await wait(Math.max(0, ms * .72 - t)); leave('drift'); await wait(Math.max(0, ms - Math.max(t, ms * .72))); } roll.cancel(); wall.remove(); if (run !== id) return;
        }
        if (calm) leave('drift');
      } else {
        c.add('pour'); SFX.roar(); wind(.5); toast('The gunpowder is wet!', 1500); await wait(500); leave('pool');
        for (const i of [...s.units.filter(u => !u.side && 'AN'.includes(u.t)).map(u => u.at), ...Object.keys(s.built).filter(i => s.built[i] === 'F' && s.own[i] === 0).map(Number), ...(s.armor[0] ? [s.keep[0]] : [])]) fx(i, `<g class="fizz" transform="translate(10 -16)">${PUFF}</g>`, 1100, 0);
        await wait(900);
      }
      for (const n of board.querySelectorAll(e.last ? '.gale' : '.none-yet')) n.remove(); // it has hit, so the warnings go
      if (e.last) { c.remove('brew', 'big', 'hit'); mood(); if (!T.isWet(s)) { sunrise(); await wait(calm ? 100 : 500); } }
    }
    if (e.e === 'stay') { SFX.tide(); render(); toast('The sea holds back a round', 1300); await wait(1000); }
    if (e.e === 'cast') { const shy = g.classList.contains('cloak'); kind = e.kind; SFX.cast(); if (g.classList.contains('cloak')) { if (kind !== 'tide') toast(`${T.SPECIALS[kind].name} from the jungle!`, 1000); } else float(e.from, powerName(kind), '#ffd35c'); g.classList.remove('primed'); await wait(420); if (kind === 'broadside') { boom(e.at); await wait(160); } if (kind === 'A' || kind === 'longshot') { SFX.boom(); await tracer(e.from, e.at); } if (kind === 'N') { SFX.boom(); if (!shy) await lob(e.from, e.at); boom(e.at); await wait(120); } }
    if (e.e === 'fly') { $('army').append(g); g.classList.remove('cloak'); g.classList.add('air'); g.style.transform = spotOf(e.to); await wait(calm ? 40 : 520); g.classList.remove('air'); }
    if (e.e === 'push') { g.style.transform = spotOf(e.to); SFX.step(); await wait(200); veil(); }
    if (e.e === 'hurt' && g && !e.done) { SFX.hit(); float(e.at, `−${e.n}`); showHp(e.id, Math.max(0, g.dataset.hp - e.n)); shake(e.id); await wait(kind === 'broadside' || kind === 'N' || kind === 'gale' ? 140 : 300); }
    if (e.e === 'mire') { float(e.at, 'Stuck', '#ffe0a3'); SFX.step(); await wait(200); }
    if (e.e === 'hold') { float(e.at, 'Held', '#ffd35c'); await wait(250); }
    if (e.e === 'boon') { await bonus(e); }
    if (e.e === 'rally' && !g.classList.contains('cloak')) { SFX.take(); float(e.at, 'Go again', '#ffd35c'); await wait(350); }
    if (e.e === 'flip') { SFX.tide(); toast(`Next round: ${e.low ? 'low' : 'high'} tide`, 1300); render(); await wait(1200); }
    if (e.e === 'shot') { boom(e.to); await wait(180); }
    if ((e.e === 'die' || e.e === 'struck') && g) { SFX.die(); g.classList.add('gone'); await wait(260); }
    if (e.e === 'drown' && g) { SFX.splash(); g.classList.add('sink', 'gone'); float(e.at, s.flood && e.side ? 'Swept away' : 'Drowned', '#bdeee6'); await wait(450); }
    if (e.e === 'swim' && g) { SFX.splash(); float(e.at, 'Swims home', '#bdeee6'); g.style.transform = spotOf(e.to); showHp(e.id, e.hp); await wait(450); }
    if (e.e === 'take') { SFX.take(); for (const g of board.querySelectorAll(`[data-own="${e.at}"],[data-edge="${e.at}"]`)) g.setAttribute('class', e.side ? 'foe' : 'me'); if (e.fixed) { syncPorts(); float(e.at, 'Repaired', '#c9f7a5'); } await wait(e.fixed ? 400 : 180); }
    if (e.e === 'armor') { SFX.build(); syncPorts(); float(e.at, 'Armor Up!', '#ffd35c'); if (e.side) toast(`${duel ? duel.foe : s.names[1]} armored the fort`, 1300); await wait(500); }
    if (e.e === 'worn') { syncPorts(); float(e.at, 'Battery used up', '#ffd35c'); await wait(450); }
    if (e.e === 'raze' || e.e === 'ruin') { if (e.at !== ev.find(x => x.e === 'cast')?.at) boom(e.at); syncPorts(); float(e.at, e.e === 'ruin' ? 'Destroyed for good' : 'Knocked out', '#ffd35c'); await wait(e.e === 'ruin' ? 800 : 500); }
    if (e.e === 'burn') { boom(e.at); syncPorts(); float(e.at, s.flood && T.at(s, e.at)?.side ? 'Burned' : '+3 gold', '#ffd35c'); await wait(350); }
    if (e.e === 'build') { SFX.build(); syncPorts(); float(e.at, T.BUILDS[e.b].name, '#ffd35c'); await wait(350); }
    if (e.e === 'buy') { SFX.buy(); syncUnits(); await wait(220); }
    if (e.e === 'heal' && !g?.classList.contains('cloak')) { float(e.at, `+${e.n}`, '#c9f7a5'); showHp(e.id, T.byId(s, e.id)?.hp ?? ''); }
    if (e.e === 'noheal' && !g?.classList.contains('cloak')) float(e.at, 'Hit: no healing', '#ff9d9d');
    if (e.e === 'settle') { SFX.take(); syncPorts(); float(e.at, e.side ? 'Rivals can hire here' : 'Hire here!', '#ffd35c'); await wait(500); }
    if (e.e === 'chest') { SFX.chest(); toast(e.why === 'all' ? `Every port: ${e.side ? 'your rival digs' : 'you dig'} up 2 chests` : e.why ? `${e.side ? 'Your captain falls' : 'Rival captain falls'}: ${e.side ? 'they take' : 'you take'} 2 chests` : `${e.side ? 'Your rival digs' : 'You dig'} up ${e.n > 1 ? `${e.n} chests` : 'a chest'}`, e.why ? 1500 : 900); render(); await wait(e.why ? 1400 : 850); }
    if (e.e === 'storm') { SFX.boom(); render(); toast('A storm hits!', 1600); await wait(1500); }
    if (e.e === 'tide') { SFX.tide(); board.classList.toggle('low', e.low); toast(e.low ? 'Low tide' : 'High tide', 1100); await wait(1000); }
  }
}
async function perform(actions, stay) {
  const id = run; past.push(T.clone(s)); clear(); busy = true; render();
  let undo = true;
  for (const a of actions) {
    const ev = play(a); await show(ev, id); if (run !== id) return; veil(); if (ev.some(e => e.e === 'spot' || e.e === 'boon')) undo = false; if (s.won !== null) break;
    if (a.k === 'move' && T.byId(s, a.u)?.at !== a.to) { stay = a.u; break; }
  }
  if (!undo) past = [];
  busy = false; saveGame();
  if (s.won !== null) { if (duel) hand(); return finish(); }
  if (duel?.end) return settle();
  if (stay) { const u = T.byId(s, stay); if (u && canAct(u)) sel = stay; }
  render();
}
async function enemyTurn(resume) {
  if (duel) return passTurn();
  const id = run; clear(); past = []; busy = true;
  if (!resume) { const ev = T.endTurn(s); saveGame(); render(); toast(`${s.names[1]}’s turn`, 700); await show(ev, id); if (run !== id) return; if (s.won !== null) { busy = false; return finish(); } }
  render(); await wait(450); if (run !== id) return;
  let plan = T.think(s);
  while (plan.length) {
    const ev = T.act(s, plan.shift()); await show(ev, id); if (run !== id) return; saveGame(); veil(); if (s.won !== null) { busy = false; return finish(); } await wait(s.flood ? 40 : 140); if (run !== id) return;
    if (ev.some(e => e.e === 'spot')) plan = T.think(s); // it found someone it hadn't counted on
  }
  const ev = T.endTurn(s); saveGame(); await show(ev, id); if (run !== id) return;
  busy = false; if (s.won !== null) return finish();
  render();
}
// Who a side lost, as a row of pictures. Losses from before a battle kept track of them are only counted.
function losses(side) {
  const nameOf = t => (T.UNITS[t] || T.UNDEAD[t]).name;
  // There can be dozens of undead, so they are counted by kind.
  if (s.flood && side) { const kinds = [...'DBQZ'].map(t => [t, [...s.fallen[1]].filter(x => x === t).length]).filter(([, n]) => n); return `<div class="fallen"><b>Undead beaten:</b><span>${kinds.map(([t, n]) => `<em class="kind">${A.sprite(t, 1)}${n}<q> ${nameOf(t)}${n === 1 ? '' : 's'}</q></em>`).join('') || '<em>None</em>'}</span></div>`; }
  const l = [...'HSARCN'].flatMap(t => [...s.fallen[side]].filter(x => x === t)), older = s.lost[side] - l.length;
  const say = [...l.map(nameOf), ...(older ? [`${older} earlier`] : [])].join(', ') || 'none';
  return `<div class="fallen"><b>${side ? 'Enemy' : 'Your'} losses:</b><span role="img" aria-label="${say}">${l.map(t => A.sprite(t, side, s.captain[side])).join('')}${older ? `<em>${l.length ? '+' : ''}${older}${l.length ? '' : ' lost'}</em>` : l.length ? '' : '<em>None</em>'}</span></div>`;
}
// The wave that takes the fort doesn't count as outlasted.
function fallen() {
  const n = s.wave - 1, old = bestOf(s.mode), best = n > old, where = ` on ${T.ROUGH[s.mode][0]}`; store[bestKey(s.mode)] = Math.max(old, n); store.save = null; keep(); push(); (best ? SFX.win : SFX.lose)();
  ask(`<h2>${best ? 'A new best' : 'The fort has fallen'}</h2><p>You outlasted <b>${many(n, 'wave')}</b> at ${T.ISLES[s.isle].name}${where} and held out for ${many(s.round, 'round')}.${best && old ? ` Your old best${where} was ${old}.` : !best && old ? ` Your best${where} is ${old}.` : ''}</p>${losses(1)}${losses(0)}
    <div class="stack"><button class="main" data-do="again">Try again</button><button class="soft" data-do="quit">Back to the islands</button></div>`, { again: () => restart(), quit: () => home() });
}
function finish() {
  if (duel) return duelOver();
  render(); const won = s.won === 0, n = !won ? 0 : s.round <= s.par ? 3 : s.round <= s.par + 4 ? 2 : 1, lv = s.level, v = store.voyage;
  if (won && lv >= 0) { store.stars[lv] = Math.max(store.stars[lv], n); if (v && lv === v.done) v.done++; push(); }
  if (s.flood) return fallen();
  store.save = null; keep(); (won ? SFX.win : SFX.lose)();
  const how = won ? (s.how === 'keep' ? `You stormed ${s.names[1]}’s fort` : `You filled your hold with ${T.GOAL} chests`) : (s.how === 'keep' ? `${s.names[1]} took your fort` : `${s.names[1]} dug up ${T.GOAL} chests`);
  const pick = won && lv >= 0 && owed() > 0, more = won && lv >= 0 && lv < 5, last = won && lv === 5;
  ask(`<h2>${last ? 'The sea is yours' : won ? 'Victory' : 'Defeat'}</h2><p>${how} in round ${s.round}.</p>${losses(0)}${losses(1)}${won ? `<div class="star3" role="img" aria-label="${n} of 3 stars">${A.stars(n)}</div><p>${n === 3 ? 'As fast as it gets: three stars.' : `Win by round ${s.par} for three stars.`}</p>` : `<p>${lv >= 0 ? T.LEVELS[lv].tip : 'Hold more ports than your rival and the chests come to you.'}</p>`}${last ? '<p>Try another voyage with a different captain and new perks.</p>' : ''}
    <div class="stack">${pick || more ? `<button class="main" data-do="next">${pick ? 'Pick a perk' : `Sail to ${T.LEVELS[lv + 1].name}`}</button>` : ''}<button class="${pick || more ? 'soft' : 'main'}" data-do="again">Play this map again</button><button class="soft" data-do="quit">Back to the islands</button></div>`,
  { next() { start(lv + 1); return 'stay'; }, again: () => restart(), quit: () => home() });
}
// Leaving a dialog with Escape after a battle, or halfway through a choice, goes back to the title screen.
box.addEventListener('close', () => { if (!$('game').hidden && s?.won !== null && !busy) home(); });

function battle(state, net) {
  if (!net) leaveDuel();
  run++; $('sea').className = ''; document.querySelectorAll('#heavens .wall,#heavens .bolt').forEach(n => n.remove()); s = modern(state); past = []; clear(); busy = false; $('home').hidden = true; $('game').hidden = false;
  soaked = s.flood && T.isWet(s); buildBoard(); saveGame(); render();
  if (duel) return;
  if (s.side === 1) return enemyTurn(true);
  if (s.round === 1) toast(s.name, 1200); else if (T.stormy(s)) toast('Storm: 2 chests a round', 1800);
}

// A republished page reloads for whoever has it open: put them back where they were.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ s: $('game').hidden ? null : s }));
const boot = d => { home(); if (d?.s?.v === 2 && d.s.won === null) battle(d.s); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
