// Tidehold rules and AI. No drawing in here, so it also runs in Node for balance tests.
// The board is 9 rows of hexes, 7 then 6 then 7..., 59 tiles, numbered left to right, top to bottom.
// Side 0 is the player (bottom), side 1 the rival crew (top). Every map is the same turned upside down.
{
const ROWS = 9, XY = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < 7 - (r & 1); c++) XY.push([r, c]);
const N = XY.length;
const cube = ([r, c]) => { const q = c - (r - (r & 1)) / 2; return [q, r]; };
const uncube = (q, r) => XY.findIndex(([y, c]) => y === r && c === q + (r - (r & 1)) / 2);
const DIST = XY.map(a => XY.map(b => { const [q, r] = cube(a), [p, t] = cube(b); return Math.max(Math.abs(q - p), Math.abs(r - t), Math.abs(q + r - p - t)); }));
const NEAR = DIST.map(row => row.flatMap((d, i) => d === 1 ? [i] : []));
// BEYOND[a][b]: the tile a unit lands on when pushed from b, straight away from a. -1 is open sea off the map.
const BEYOND = XY.map((_, a) => Object.fromEntries(NEAR[a].map(b => { const [q, r] = cube(XY[a]), [p, t] = cube(XY[b]); return [b, uncube(2 * p - q, 2 * t - r)]; })));

const UNITS = {
  S: { name: 'Cutlass', cost: 4, hp: 10, atk: 5, mv: 2, rng: 1, note: 'Deals 3 extra damage when it attacks a Parrot.' },
  A: { name: 'Musketeer', cost: 5, hp: 8, atk: 4, mv: 2, rng: 2, note: 'Shoots over troops, up to 2 tiles, or 3 from rocks. Can’t shoot after moving 2 tiles.' },
  R: { name: 'Parrot', cost: 7, hp: 10, atk: 5, mv: 4, rng: 1, note: 'Fast. Grabs ports before anyone else.' },
  C: { name: 'Crab', cost: 10, hp: 15, atk: 4, mv: 3, rng: 1, note: 'Crosses shoals at any tide and never drowns.' },
  N: { name: 'Cannon', cost: 10, hp: 6, atk: 5, mv: 1, rng: 0, note: 'Fires anywhere on the map, then has to reload. Can’t hit back when attacked.' },
  H: { name: 'Captain', cost: 18, hp: 16, atk: 6, mv: 3, rng: 1, note: 'Lose your captain and the rivals take 2 chests.' },
};
// Outlast the Flood: the crew of the dead. They wade through the sea at any tide, and have no specials.
const UNDEAD = {
  Z: { name: 'Deckhand', hp: 6, atk: 4, mv: 1, rng: 1, note: 'Slow, but there are always more.' },
  Q: { name: 'Bilge Runner', hp: 4, atk: 3, mv: 3, rng: 1, note: 'Fast. Slips through gaps to reach your fort.' },
  B: { name: 'Bloated Bosun', hp: 16, atk: 6, mv: 1, rng: 1, note: 'Too heavy to shove. Beat it for a random bonus.' },
  D: { name: 'Dread Captain', hp: 22, atk: 6, mv: 1, rng: 1, note: 'Slow, but too heavy to shove. Beat it for a big random bonus.' },
};
const FLOOD = { first: 4, gap: 3, every: 2, bounty: { Z: 1, Q: 1, B: 3, D: 8 }, most: 18, base: 0, grow: 1.1, rush: .16, tough: { hp: 3, atk: 1 }, cost: { Z: 1, Q: 1.5, B: 3 } };
// Every fifth wave the dead grow stronger.
const deadStats = wave => Object.fromEntries(Object.entries(UNDEAD).map(([t, d]) => { const k = Math.floor(wave / 5); return [t, { ...d, hp: d.hp + k * FLOOD.tough.hp, atk: d.atk + k * FLOOD.tough.atk }]; }));
// What beating one of the big ones brings, picked at random: health or attack for whoever beat it, for the rest of the run, a blast that hits only the undead, or a whole new turn.
const BOONS = ['health', 'might', 'blast', 'again'], BOON = { B: { health: 4, might: 1, blast: 4, reach: 1 }, D: { health: 8, might: 2, blast: 6, reach: 2 } };
const wades = t => t === 'C' || t in UNDEAD;
const SPECIALS = {
  S: { name: 'Shove', wait: 3, text: 'Deal 2 and push an enemy back a tile. In the sea, it drowns. Fails on Crabs, captains, forts, batteries and anyone healthier than you.' },
  A: { name: 'Aimed shot', wait: 3, text: 'Hit an enemy up to 3 tiles away for 1 extra damage, ignoring cover. Only if the Musketeer hasn’t moved.' },
  R: { name: 'Fly', wait: 3, text: 'Land on any free tile within 4, over water and enemies, then attack as normal.' },
  N: { name: 'Fire', wait: 3, text: 'Hit any enemy you can see, or any empty port that isn’t yours, anywhere on the map. Everyone within 1 tile of the target takes 3 damage. A direct hit on a port knocks it out, or destroys it for good if nobody owns it. Only if the Cannon hasn’t moved.' },
  C: { name: 'Pinch', wait: 3, text: 'Deal 3 damage and hold an enemy so it can’t move next turn. Hold one on the sand and the tide does the rest.' },
  broadside: { name: 'Broadside', wait: 4, text: 'Your ship fires on an enemy within 3 tiles: 4 damage, and 2 to enemies beside it.' },
  rally: { name: 'Rally', wait: 4, text: 'A crew member within 2 tiles who has already acted gets a whole new turn.' },
  longshot: { name: 'Long shot', wait: 4, text: 'Hit an enemy up to 5 tiles away for 2 extra damage, ignoring cover. Only if the captain hasn’t moved.' },
  tide: { name: 'Turn the tide', wait: 4, text: 'Next round’s tide flips: high becomes low, low becomes high.' },
};
const CAPTAINS = { broadside: 'Captain Brack', rally: 'Captain Juno', tide: 'Captain Selka', longshot: 'Captain Flint' };
// Captain Flint trades strength for a long gun. In wet weather it's only good as a club.
const GUNNER = { hp: 13, atk: 5, mv: 2, rng: 3 }, LONG = { reach: 5, extra: 2 };
const BUILDS = {
  F: { name: 'Battery', cost: 5, text: 'Blocks 3 damage and shoots an enemy within 2 tiles for 3 each round. Lasts 2 rounds, and you can only build one per battle.' },
  M: { name: 'Market', cost: 6, text: 'Earns 2 more gold each round.' },
  T: { name: 'Tavern', cost: 6, text: 'New crew can join here right away.' },
};
const BATTERY = { rounds: 2, hit: 3 };
// Cannons on your own fort, bought once. They fire on every enemy they can see nearby as your turn starts.
const ARMOR = { cost: 10, hit: 3, reach: 2 };
const PERKS = {
  steel: ['Sharp steel', 'Cutlasses hit for 1 more.'],
  powder: ['Dry powder', 'Musketeers hit for 1 more.'],
  wings: ['Trade winds', 'Parrots move 1 farther.'],
  shells: ['Thick shells', 'Crabs have 4 more health.'],
  pockets: ['Deep pockets', 'Start each battle with 5 more gold.'],
  dues: ['Harbor dues', 'Your fort earns 1 more gold each round.'],
  carpenter: ['Ship’s carpenter', 'Buildings cost 2 less.'],
  swim: ['Strong swimmers', 'The first 2 crew the sea takes each battle swim back to your fort, hurt.'],
  rum: ['Rum ration', 'Resting crew heal 2 more.'],
  legend: ['Living legend', 'Your captain has 4 more health and hits for 1 more.'],
  quick: ['Quick hands', 'Specials are ready 1 round sooner.'],
  extra: ['Full crew', 'Start each battle with an extra Cutlass.'],
};
const CAP = 8, GOAL = 12, STORM = 12;

// Maps list rows 0 to 3, then row 4 up to its middle tile. The rest is mirrored.
// ~ deep water, . shoal, g open ground, j jungle, h rocks, v port, K fort
const LEVELS = [
  { name: 'First Sands', map: '~~gKg~~ ~gvgg~ ~jghjv~ ..gg.. ~..v', tide: 'HHLLL', units: 'SAN', skill: 1.5, bonus: 0, gold: 6, par: 13, build: false, rival: ['Butterfingers Bo', 'broadside'], foe: [], tip: 'Cross while the sand is dry.' },
  { name: 'Twin Cays', map: '~gKgg~~ vggh.. ~gg~..v jh~~.j g..v', tide: 'HHHLL', units: 'SARN', skill: 1.5, bonus: 1, gold: 7, par: 17, build: true, rival: ['Salt Bess', 'rally'], foe: [], tip: 'The west road never floods. The east one does.' },
  { name: 'The Causeway', map: '~~gKg~~ vgggjv ...h... .~jg~. v~.v', tide: 'HHLL', units: 'SARCN', skill: 2, bonus: 0, gold: 8, par: 14, build: true, rival: ['Old Grudge', 'tide'], foe: ['steel'], tip: 'Hold the middle, or walk around it with Crabs.' },
  { name: 'Broken Ring', map: '~ggKgg~ gvghvg j.~.~.j .~..~. v.~v', tide: 'HLLL', units: 'SARCN', skill: 2, bonus: 1, gold: 8, par: 15, build: true, rival: ['The Quiet Knife', 'rally'], foe: ['wings', 'swim'], tip: 'One round of high water, three of low.' },
  { name: 'Gullstone', map: '~.gKg.~ .gg~v. v..h.j. .~.g.. j..v', tide: 'HHLL', units: 'SARCN', skill: 3, bonus: 0, gold: 9, par: 15, build: true, rival: ['Widow Gale', 'broadside'], foe: ['shells', 'swim'], tip: 'Hardly any dry land. Watch the forecast.' },
  { name: 'The Drowned Crown', map: '~gKgg~~ gvgj.v .j~..~. h.~v.. ..hv', tide: 'HHHLLL', units: 'SARCN', skill: 3, bonus: 1, gold: 10, par: 16, build: true, rival: ['King Drown', 'tide'], foe: ['legend', 'shells', 'powder', 'pockets'], tip: 'Three ports mid-sea. Whoever holds them wins.' },
];

const expand = half => { const s = half.replace(/ /g, ''); return s + [...s.slice(0, 29)].reverse().join(''); };

function randomMap(rnd) {
  for (;;) {
    const kc = 2 + Math.floor(rnd() * 3), t = [];
    for (let i = 0; i < 30; i++) {
      const d = DIST[i][kc], x = rnd();
      t[i] = d <= 1 ? 'g' : x < .14 ? '~' : x < .42 ? '.' : x < .54 ? 'h' : x < .66 ? 'j' : 'g';
    }
    t[kc] = 'K';
    for (let k = 0, n = 2 + Math.floor(rnd() * 2); k < n;) {
      const i = Math.floor(rnd() * 30), d = DIST[i][kc];
      if (d >= 1 && t[i] !== 'v' && t[i] !== 'K' && !NEAR[i].some(j => t[j] === 'v')) { t[i] = 'v'; k++; }
    }
    t[29] = 'v';
    const m = t.join('') + t.slice(0, 29).reverse().join('');
    const cost = roads(m).land[kc];
    if (cost[58 - kc] < 40 && cost[58 - kc] >= 7 && [...m].every((ch, i) => ch !== 'v' || cost[i] < 40)) return m;
  }
}

// Walking distance between every pair of tiles, ignoring the tide's timing.
const roadCache = {};
function roads(map) {
  if (roadCache[map]) return roadCache[map];
  const all = crab => XY.map((_, from) => {
    const d = Array(N).fill(99), open = [from]; d[from] = 0;
    while (open.length) {
      open.sort((a, b) => d[a] - d[b]);
      const i = open.shift();
      for (const j of NEAR[i]) {
        const ch = map[j]; if (ch === '~') continue;
        const w = d[i] + (!crab && ch === '.' ? 1.4 : 1);
        if (w < d[j]) { d[j] = w; open.push(j); }
      }
    }
    return d;
  });
  return roadCache[map] = { land: all(false), crab: all(true) };
}

function statsWith(perks, captain) {
  const out = JSON.parse(JSON.stringify(UNITS)), has = p => perks.includes(p); if (captain === 'longshot') Object.assign(out.H, GUNNER);
  if (has('steel')) out.S.atk++; if (has('powder')) out.A.atk++; if (has('wings')) out.R.mv++; if (has('shells')) out.C.hp += 4;
  if (has('legend')) { out.H.hp += 4; out.H.atk++; }
  return out;
}
function newGame(o) {
  const map = o.map.length === 59 ? o.map : expand(o.map), perks = o.perks || [[], []], has = (k, p) => perks[k].includes(p);
  const s = { v: 2, map, tide: o.tide, flips: {}, allowed: o.units, build: !!o.build, skill: o.skill, par: o.par, name: o.name, level: o.level ?? -1,
    captain: o.captain || ['broadside', 'broadside'], names: o.names || [CAPTAINS[o.captain?.[0]] || 'Captain Brack', 'The rival captain'], perks, stats: perks.map((p, k) => statsWith(p, o.captain?.[k])),
    bonus: [has(0, 'dues') ? 1 : 0, (o.bonus || 0) + (has(1, 'dues') ? 1 : 0)], swim: [0, 1].map(k => has(k, 'swim') ? 2 : 0),
    round: 1, side: 0, gold: [0, 1].map(k => o.gold + (has(k, 'pockets') ? 5 : 0)), units: [], own: {}, since: {}, built: {}, fuse: {}, cracked: {}, spent: [false, false], armor: [false, false], loot: [0, 0], next: 1, won: null, how: '', lost: [0, 0], fallen: ['', ''], startGold: o.gold, startBonus: o.bonus || 0 };
  const top = map.indexOf('K'); s.keep = [58 - top, top];
  const spots = NEAR[top].filter(i => map[i] !== '~' && map[i] !== '.').sort((a, b) => roads(map).land[58 - top][a] - roads(map).land[58 - top][b]);
  for (const k of [1, 0]) { ['S', 'A', ...(has(k, 'extra') ? ['S'] : [])].forEach((t, n) => spots[n] !== undefined && add(s, k, t, k ? spots[n] : 58 - spots[n])); add(s, k, 'H', s.keep[k]); }
  s.units.forEach(u => { u.moved = u.done = false; u.was = u.at; });
  return s;
}
// Outlast the Flood. Your fort stands in the middle of a round island, and the undead come from every side.
// sink lists the stretches of shore the sea will take, in order; the next one goes at the end of round sinkAt.
// How hard the undead press, and the gold a run starts with.
const ROUGH = {
  easy: ['Easy', 'Much smaller waves, and more gold to start with.', { press: .35, gold: 14 }],
  medium: ['Medium', 'Steady waves that soon get crowded.', { press: 1, gold: 10 }],
  hard: ['Hard', 'Waves twice the size, and less gold to start with.', { press: 2, gold: 8 }],
};
// The islands. lakes and bogs are how many of each, and press evens out how much the ground helps the crew.
const ISLES = {
  open: { name: 'Castaway Cay', text: 'Open ground on every side, with nothing to slow them down.', lakes: 0, bogs: 0, press: 1 },
  lakes: { name: 'Three Lakes', text: 'Nobody can cross the deep lakes, so the undead have to squeeze between them. Shove one in and it’s gone.', lakes: 3, bogs: 0, press: 1 },
  sands: { name: 'Sinking Sands', text: 'Quicksand holds the undead for a round whenever they step in it. Your crew know the way across.', lakes: 0, bogs: 5, press: 1 },
  marsh: { name: 'Skull Marsh', text: 'Deep lakes to squeeze between, and quicksand to trap them in.', lakes: 2, bogs: 3, press: 1 },
};
const MID = 29, ringOf = n => { const turn = i => { const [q, r] = cube(XY[i]), [p, t] = cube(XY[MID]); return Math.atan2((r - t) * .866, q - p + (r - t) / 2); }; return XY.map((_, i) => i).filter(i => DIST[MID][i] === n).sort((a, b) => turn(a) - turn(b)); };
// A round island for a run. Each lake and bog reaches from the second ring out to the shore, and the tiles around the fort are always open ground.
function isleMap(isle = 'open', rnd = Math.random) {
  const two = ringOf(2), three = ringOf(3), { lakes, bogs } = ISLES[isle], any = l => l[Math.floor(rnd() * l.length)];
  for (;;) {
    const m = XY.map((_, i) => DIST[MID][i] > 3 ? '.' : 'g'), is = (c, i) => m[i] === c; m[MID] = 'K'; let ok = true;
    const put = (c, l, fits) => { const can = l.filter(i => is('g', i) && fits(i)); if (!can.length) { ok = false; return; } const i = any(can); m[i] = c; return i; };
    for (let k = 0; k < lakes + bogs; k++) {
      const c = k < lakes ? '~' : 'q', a = put(c, two, i => !m.some((x, j) => x === c && DIST[i][j] < (c === '~' ? 3 : 2))); if (a === undefined) break;
      for (let n = k % 2 + 1; n--;) put(c, three, i => DIST[i][a] === 1);
    }
    for (const [l, n] of [[two, 2], [three, 2]]) for (let k = 0; k < n; k++) put('v', l, i => !m.some((c, j) => c === 'v' && DIST[i][j] < 3));
    for (const [l, n] of [[two, 2], [three, 3]]) for (let k = 0; k < n; k++) put('h', l, () => true);
    // Everyone on dry land has to be able to walk to the fort.
    const seen = new Set([MID]); for (const i of seen) for (const j of NEAR[i]) if (!'.~'.includes(m[j])) seen.add(j);
    if (ok && m.every((c, i) => '.~'.includes(c) || seen.has(i))) return m.join('');
  }
}
function newFlood(captain = 'broadside', rnd = Math.random, best = 0, { mode = 'medium', isle = 'open', map = isleMap(isle, rnd) } = {}) {
  const mid = MID, two = ringOf(2), three = ringOf(3);
  // Each ring goes in three stretches, from a random starting point and in a random order.
  const cut = l => { const k = Math.floor(rnd() * l.length), r = [...l.slice(k), ...l.slice(0, k)], n = l.length / 3, a = [0, 1, 2].map(x => r.slice(x * n, x * n + n)); return a.map(x => [rnd(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]); };
  const s = newGame({ name: 'Outlast the Flood', map, tide: 'H', units: 'SARCN', build: true, skill: 2, gold: ROUGH[mode][2].gold, par: 0, captain: [captain, captain], names: [CAPTAINS[captain], 'The undead'] });
  s.units = s.units.filter(u => !u.side); s.keep = [mid, -1];
  Object.assign(s, { flood: true, mode, isle, sink: [...cut(three), ...cut(two)], sinkAt: FLOOD.first, wave: 0, owing: [], gales: omens(rnd, best) }); s.stats[1] = deadStats(0);
  rise(s, [], rnd); return s;
}
// The next wave comes out of the water, as far from your crew as it can. Any that don't fit wait for the next round.
function rise(s, ev, rnd) {
  const w = ++s.wave, list = w % 5 ? [] : ['D']; let pay = (FLOOD.base + w * FLOOD.grow + w * w * FLOOD.rush) * ROUGH[s.mode || 'medium'][2].press * ISLES[s.isle || 'open'].press - list.length * 5; if (!list.length) pay = Math.max(1, pay); // never an empty wave
  if (w % 5 === 0) { s.stats = [s.stats[0], deadStats(w)]; ev.push({ e: 'stronger' }); }
  while (pay >= 1) { const can = ['Z', ...(w > 1 ? ['Q'] : []), ...(w > 3 ? ['B'] : [])].filter(t => FLOOD.cost[t] <= pay), t = rnd() < .45 ? 'Z' : can[Math.floor(rnd() * can.length)]; list.push(t); pay -= FLOOD.cost[t]; }
  s.owing = [...s.owing, ...list]; ev.push({ e: 'wave', n: w }); wadeIn(s, ev, rnd);
}
function wadeIn(s, ev, rnd) {
  const ids = [], left = [];
  for (const t of s.owing) {
    const gap = i => Math.min(9, ...s.units.filter(u => !u.side).map(u => DIST[i][u.at])), free = XY.map((_, i) => i).filter(i => s.map[i] === '.' && !at(s, i) && DIST[s.keep[0]][i] > 2 && gap(i) > 1);
    if (!free.length || s.units.filter(u => u.side).length >= FLOOD.most) { left.push(t); continue; }
    const far = free.filter(i => gap(i) > 2), l = far.length ? far : free, u = add(s, 1, t, l[Math.floor(rnd() * l.length)]); if (BOON[t]) u.boon = BOONS[Math.floor(rnd() * BOONS.length)]; ids.push(u.id);
  }
  s.owing = left; if (ids.length) ev.push({ e: 'rise', ids });
}
// The end of a round on the island: the sea may take a stretch of shore, then the next wave may come.
function swell(s, ev, rnd = Math.random) {
  if (s.gale) blow(s, ev, rnd);
  if (s.sink.length && s.round >= s.sinkAt) {
    const gone = s.sink[0]; s.sink = s.sink.slice(1); s.sinkAt = s.round + FLOOD.gap;
    s.map = [...s.map].map((c, i) => gone.includes(i) ? '.' : c).join('');
    for (const i of gone) for (const k of ['own', 'since', 'built', 'fuse', 'cracked']) delete s[k][i];
    for (const u of [...s.units]) if (gone.includes(u.at) && !wades(u.t)) lose(s, u, ev, 'drown');
    ev.push({ e: 'sink', tiles: gone });
  }
  s.round++;
  if (s.round % FLOOD.every === 1) rise(s, ev, rnd); else if (s.owing.length) wadeIn(s, ev, rnd);
  // Never in a round when the sea is about to take more shore: one thing at a time.
  if (s.round >= s.gales[0] && s.round >= (s.calm || 0) && !(s.sink.length && s.round >= s.sinkAt)) brew(s, ev, rnd);
}
// Storms on the island come at random. Clouds gather at the start of a round and show what is coming, and it hits once the undead have moved.
// bolt: lightning on the marked tiles, friend or foe, knocking out any port there. wave: crew beside the sea are battered, except Crabs, and it throws extra undead ashore.
// wet: nothing that needs gunpowder can fire for a round or more.
// Each storm in a run is stronger than the last. From the third on it's a hurricane: two kinds at once.
// least: the chance that a run has at least 1 storm, at least 2, and so on. So 50% have one, 25% two, 11% three, 1% four, and about 1 in 300 more.
const GALE = { least: [.873, .373, .123, .013, .003, .0005], first: 5, lure: 6, scars: 3,
  power: [{ bolts: 6, bolt: 5, wave: 4, surge: .4, rain: 1 }, { bolts: 8, bolt: 6, wave: 5, surge: .7, rain: 2 }, { bolts: 8, bolt: 6, wave: 5, surge: .7, rain: 2 }] };
const force = n => GALE.power[Math.min(n, GALE.power.length) - 1];
const dryLand = (s, i) => s.map[i] !== '.' && s.map[i] !== '~';
const bySea = (s, i) => dryLand(s, i) && (NEAR[i].length < 6 || NEAR[i].some(j => s.map[j] === '.')) // lakes don't count;
const isWet = s => !!s.flood && s.wet >= s.round;
// What the coming storm would do to u if it were on tile i when it hits.
const galePart = (s, kind, tiles, n, u, i) => kind === 'bolt' ? tiles.includes(i) ? force(n).bolt : 0 : kind === 'wave' && !u.side && u.t !== 'C' && bySea(s, i) ? force(n).wave : 0;
const galeHits = (s, u, i = u.at) => !s.gale ? 0 : s.gale.kinds.reduce((sum, k) => sum + galePart(s, k, s.gale.tiles, s.gale.n, u, i), 0);
// The rounds when a new run's storms will gather, at most one between two sinkings of the shore. Nearly every run has to last long enough to meet them,
// so they come early for a new player, and are spread further for someone whose best run is longer.
function omens(rnd = Math.random, best = 0) {
  const x = rnd(), n = GALE.least.filter(p => x < p).length, from = n > 2 ? -1 : 0, to = Math.max(1, from + n - 1, Math.floor((best * 1.4 - 1 - GALE.first) / FLOOD.gap)), gaps = [];
  for (let k = from; k <= to; k++) gaps.push(k);
  while (gaps.length > n) gaps.splice(Math.floor(rnd() * gaps.length), 1);
  return gaps.map(k => k < 0 ? GALE.first - 2 : GALE.first + k * FLOOD.gap + Math.floor(rnd() * 2));
}
function brew(s, ev, rnd) {
  const n = (s.storms || 0) + 1, all = ['bolt', 'wave', 'wet'], any = l => l[Math.floor(rnd() * l.length)], pick = any(n > 2 ? all : all.filter(k => k !== s.lastGale)), tiles = [];
  const kinds = n > 2 ? all.filter(k => k !== pick) : [pick]; // a hurricane is everything but one
  if (kinds.includes('bolt')) {
    // Lightning is drawn to your crew and to ports, but never the fort. As the island shrinks there are fewer bolts.
    const land = XY.map((_, i) => i).filter(i => dryLand(s, i) && i !== s.keep[0]), pull = i => at(s, i)?.side === 0 ? GALE.lure : s.map[i] === 'v' ? 3 : 1, count = Math.min(force(n).bolts, Math.floor(land.length / 3));
    while (tiles.length < count) { let x = rnd() * land.reduce((n, i) => n + pull(i), 0), k = 0; while ((x -= pull(land[k])) > 0 && k < land.length - 1) k++; tiles.push(...land.splice(k, 1)); }
  }
  s.gale = { kinds, tiles, n }; s.storms = n; s.lastGale = pick; s.gales = s.gales.slice(1); ev.push({ e: 'brew', kinds, n });
}
function blow(s, ev, rnd) {
  const { kinds, tiles, n } = s.gale, p = force(n), marks = [], land = XY.map((_, i) => i).filter(i => dryLand(s, i) && s.map[i] !== 'K');
  const strew = (k, from, count) => { const l = from.filter(i => 'gj'.includes(s.map[i])); while (count-- > 0 && l.length) marks.push({ at: l.splice(Math.floor(rnd() * l.length), 1)[0], k }); };
  s.gale = null; s.calm = s.round + 2;
  kinds.forEach((kind, k) => {
    const hits = s.units.map(u => [u, galePart(s, kind, tiles, n, u, u.at)]).filter(([, d]) => d);
    ev.push({ e: 'gale', kind, n, tiles: kind === 'bolt' ? tiles : [], first: !k, last: k === kinds.length - 1 });
    if (kind === 'bolt') for (const i of tiles) { marks.push({ at: i, k: s.map[i] === 'v' ? 'fire' : 'burn' }); if (s.map[i] === 'v') batter(s, i, ev, !!s.cracked[i]); }
    if (kind === 'wave') { s.owing = [...s.owing, ...Array(Math.ceil(s.wave * p.surge)).fill('Z')]; strew('drift', land.filter(i => bySea(s, i)), 5); }
    if (kind === 'wet') { s.wet = s.round + p.rain; strew('pool', land, 7); }
    for (const [u, d] of hits) if (s.units.includes(u)) { const at = ev.length; hurt(s, u.id, Math.min(d, u.hp), ev, u.side, kind === 'bolt' ? 'struck' : 'drown'); ev[at].gale = kind; }
  });
  // What the storm leaves on the island for a few rounds. Only for show.
  s.scars = { until: s.round + GALE.scars, marks };
}
const sinksSoon = (s, i) => !!s.flood && s.sink.length > 0 && s.round >= s.sinkAt - 1 && s.map[i] !== '~' && s.sink[0].includes(i);
// Most units share their kind's stats. Bonuses add to one unit's own.
const st = (s, u) => { const d = s.stats[u.side][u.t]; return u.plus ? { ...d, hp: d.hp + u.plus.hp, atk: d.atk + u.plus.atk } : d; };
// Rounds before a special is ready again. Against the undead, Cannons never stop to reload.
const waits = (s, k, side) => s.flood && k === 'N' ? 0 : SPECIALS[k].wait - (s.perks[side].includes('quick') ? 1 : 0);
// A port held for this many rounds in a row lets its owner hire there. Losing it starts the count again.
const SETTLE = 3;
function claim(s, i, side) { if (s.own[i] !== side) { s.own[i] = side; s.since[i] = s.round; delete s.cracked[i]; } }
// A direct hit from a Cannon knocks out a port, but a blast beside it does nothing to it. Once it's out, nobody owns it and its building is gone. Claiming it repairs it.
// A port nobody owns, whether knocked out or never claimed, is rubble ('x' on the map) after one hit, for the rest of the battle.
// Lightning is weaker: it only finishes off a port that was already knocked out.
const doomed = (s, i) => s.own[i] === undefined;
function batter(s, i, ev, gone = doomed(s, i)) {
  for (const k of ['own', 'since', 'built', 'fuse']) delete s[k][i];
  if (gone) { delete s.cracked[i]; s.map = s.map.slice(0, i) + 'x' + s.map.slice(i + 1); } else s.cracked[i] = true;
  ev.push({ e: gone ? 'ruin' : 'raze', at: i });
}
const settles = (s, i) => Math.max(0, SETTLE - (s.round - s.since[i]));
function add(s, side, t, at) {
  const u = { id: s.next++, side, t, at, hp: s.stats[side][t].hp, moved: true, done: true, cd: 0, held: false };
  s.units.push(u); if (s.map[at] === 'v') claim(s, at, side); return u;
}
const clone = s => ({ ...s, flips: { ...s.flips }, gold: [...s.gold], lost: [...s.lost], fallen: [...s.fallen], loot: [...s.loot], swim: [...s.swim], own: { ...s.own }, since: { ...s.since }, built: { ...s.built }, fuse: { ...s.fuse }, cracked: { ...s.cracked }, spent: [...s.spent], armor: [...s.armor], units: s.units.map(u => ({ ...u })) });

const isLow = (s, round = s.round) => (s.tide[(round - 1) % s.tide.length] === 'L') !== !!s.flips[round];
const floodsAfter = (s, round = s.round) => isLow(s, round) && !isLow(s, round + 1);
const at = (s, i) => s.units.find(u => u.at === i);
const byId = (s, id) => s.units.find(u => u.id === id);
const canStand = (s, t, i, low = isLow(s)) => s.map[i] !== '~' && (s.map[i] !== '.' || low || wades(t));
const isSea = (s, i, low = isLow(s)) => i === -1 || s.map[i] === '~' || (s.map[i] === '.' && !low);
const ports = (s, side) => Object.values(s.own).filter(o => o === side).length;
const income = (s, side) => { let n = 3 + s.bonus[side] - (side && s.skill === 1 ? EASY.less : 0); for (const i in s.own) if (s.own[i] === side) n += s.built[i] === 'M' ? 4 : 2; return n; };
// From round 12 a storm forces the battle to a finish: double chests, the bigger crew wins port ties, and nobody heals.
const stormy = (s, r = s.round) => !s.flood && r >= STORM;
const crew = (s, k) => s.units.filter(u => u.side === k).length + (s.unseen?.[1 - k] || 0);
const ahead = s => { if (s.flood) return null; const d = ports(s, 0) - ports(s, 1) || (stormy(s) ? crew(s, 0) - crew(s, 1) : 0); return d > 0 ? 0 : d < 0 ? 1 : null; };

// Whoever holds every port still standing digs up 2 chests a round, as in the storm.
const holdsAll = (s, side) => ports(s, side) > 0 && ports(s, side) === [...s.map].filter(c => c === 'v').length;
const digs = s => stormy(s) || holdsAll(s, ahead(s)) ? 2 : 1;

// ---- Jungle ----
// A unit of `side` on tile i can't be seen while it is in jungle with no rival next to it.
const concealed = (s, side, i) => s.map[i] === 'j' && !s.units.some(v => v.side !== side && DIST[v.at][i] === 1);
const hidden = (s, u) => concealed(s, u.side, u.at);
// Would u still see v after walking to `from`? Someone has to stay next to a rival in the jungle.
const sees = (s, u, v, from) => s.map[v.at] !== 'j' || DIST[from][v.at] === 1 || s.units.some(w => w.side === u.side && w.id !== u.id && DIST[w.at][v.at] === 1);
// The battle as one side knows it: rivals it can't see are left out, and only their number is kept.
function view(s, side) {
  const units = s.units.filter(u => u.side === side || !hidden(s, u)), n = s.units.length - units.length;
  return n ? { ...s, units, unseen: { ...s.unseen, [side]: (s.unseen?.[side] || 0) + n } } : s;
}

// Tiles a unit can end on: {tile: previous tile}. Stepping beside an enemy ends the walk.
function reach(s, u, low = isLow(s)) {
  if (u.held || u.mire >= s.round) return { [u.at]: -1 };
  const bog = u.t in UNDEAD, foe = {}, friend = {}, watched = {};
  for (const v of s.units) if (v.side === u.side) friend[v.at] = 1; else { foe[v.at] = 1; for (const j of NEAR[v.at]) watched[j] = 1; }
  const left = { [u.at]: st(s, u).mv }, from = { [u.at]: -1 }, open = [u.at];
  while (open.length) {
    open.sort((a, b) => left[b] - left[a]);
    const i = open.shift(); if (left[i] <= 0) continue;
    for (const j of NEAR[i]) {
      if (foe[j] || !canStand(s, u.t, j, low)) continue;
      const l = watched[j] || bog && s.map[j] === 'q' ? 0 : left[i] - 1;
      if (left[j] === undefined || l > left[j]) { left[j] = l; from[j] = i; open.push(j); }
    }
  }
  for (const k in friend) if (+k !== u.at) delete from[k];
  return from;
}
// The walk itself may pass through friends, so it is worked out again tile by tile.
function pathTo(s, u, to) {
  const ghost = clone(s); ghost.units = ghost.units.filter(v => v.side !== u.side || v.id === u.id);
  const from = reach(ghost, byId(ghost, u.id)), p = [to];
  while (from[p[0]] >= 0) p.unshift(from[p[0]]);
  return p;
}

const cover = (s, u, i) => s.built[i] === 'F' ? 3 : ({ h: 2, K: 2, v: 1, '.': wades(u.t) ? 0 : -1 })[s.map[i]] || 0;
// How far a unit can attack from a tile: Musketeers and Captain Flint see further from the rocks.
// One that covers more than a tile in a turn (`ran`) can't shoot until its next.
const gunner = (s, u) => u.t === 'H' && s.captain[u.side] === 'longshot';
const range = (s, u, i = u.at) => u.t === 'A' && (u.ran || isWet(s) || DIST[u.at][i] > 1) ? 0 : gunner(s, u) && isWet(s) ? 1 : st(s, u).rng + ((u.t === 'A' || gunner(s, u)) && s.map[i] === 'h' ? 1 : 0);
function damage(s, a, b, atTile = b.at, reply = false) {
  const extra = a.t === 'S' && b.t === 'R' ? 3 : 0;
  return Math.max(1, st(s, a).atk + extra - (reply ? 2 : 0) - cover(s, b, atTile));
}
function forecast(s, a, b, from = a.at) {
  const deal = Math.min(b.hp, damage(s, a, b));
  // Nobody can hit back at a shooter they can't see.
  const back = deal < b.hp && !concealed(s, a.side, from) && DIST[from][b.at] <= range(s, b) ? Math.min(a.hp, damage(s, b, a, from, true)) : 0;
  return { deal, back, kills: deal >= b.hp, dies: back >= a.hp };
}

// ---- Specials ----
const special = (s, u) => u.t === 'H' ? s.captain[u.side] : u.t;
const heldFast = (s, v) => 'CHBD'.includes(v.t) || s.map[v.at] === 'K' || s.built[v.at] === 'F';
// Tiles the unit's special can be aimed at if it stood on `from`.
function aims(s, u, from = u.at, moved = u.moved) {
  if (u.cd || u.done) return [];
  const foes = s.units.filter(v => v.side !== u.side && sees(s, u, v, from)), k = special(s, u);
  if (isWet(s) && (k === 'A' || k === 'N' || k === 'longshot')) return [];
  if (k === 'S') return foes.filter(v => DIST[from][v.at] === 1 && !heldFast(s, v) && v.hp <= u.hp).map(v => v.at);
  if (k === 'A') return moved || from !== u.at ? [] : foes.filter(v => DIST[from][v.at] <= 3).map(v => v.at);
  if (k === 'longshot') return moved || from !== u.at ? [] : foes.filter(v => DIST[from][v.at] <= LONG.reach).map(v => v.at);
  if (k === 'C') return foes.filter(v => DIST[from][v.at] === 1).map(v => v.at);
  if (k === 'R') return moved || u.held ? [] : XY.map((_, i) => i).filter(i => i !== u.at && DIST[from][i] <= 4 && s.map[i] !== 'K' && s.map[i] !== 'j' && canStand(s, 'R', i) && !at(s, i));
  if (k === 'N') return moved || from !== u.at ? [] : [...foes.map(v => v.at), ...XY.map((_, i) => i).filter(i => s.map[i] === 'v' && s.own[i] !== u.side && !at(s, i))];
  if (k === 'broadside') return foes.filter(v => DIST[from][v.at] <= 3).map(v => v.at);
  if (k === 'tide' && s.flood && !s.sink.length) return []; // nothing left to hold back
  if (k === 'rally') return s.units.filter(v => v.side === u.side && v.id !== u.id && v.done && DIST[from][v.at] <= 2).map(v => v.at);
  return [from];
}
const SPLASH = 3; // a Cannon shot's damage to everyone next to its target
// What the special would do: who gets hurt, who is pushed where, who drowns.
function preview(s, u, tile, from = u.at) {
  const k = special(s, u), v = at(s, tile), hurt = (w, n) => ({ id: w.id, n: Math.min(n, w.hp), kills: n >= w.hp });
  if (k === 'S') {
    const to = BEYOND[from][v.at];
    if (isSea(s, to)) return { k, sea: true, hurt: [{ id: v.id, n: v.hp, kills: true }] };
    const stuck = at(s, to) || s.map[to] === 'K';
    return { k, stuck: !!stuck, to: stuck ? v.at : to, hurt: [hurt(v, stuck ? 4 : 2)] };
  }
  if (k === 'A') return { k, hurt: [hurt(v, st(s, u).atk + 1)] };
  if (k === 'longshot') return { k, hurt: [hurt(v, st(s, u).atk + LONG.extra)] };
  if (k === 'C') return { k, hurt: [hurt(v, 3)], hold: true };
  if (k === 'N') { // the blast spares nobody, friend or foe, and cover doesn't help against it
    const near = s.units.filter(w => DIST[w.at][tile] === 1).map(w => hurt(w, SPLASH));
    const ports = s.map[tile] === 'v' ? [{ i: tile, side: s.own[tile], gone: doomed(s, tile) }] : [];
    return { k, ports, hurt: v ? [hurt(v, Math.max(SPLASH, damage(s, u, v))), ...near] : near };
  }
  if (k === 'broadside') return { k, hurt: [hurt(v, 4), ...s.units.filter(w => w.side !== u.side && DIST[w.at][tile] === 1).map(w => hurt(w, 2))] };
  return { k, hurt: [] };
}

const buildCost = (s, side, b) => BUILDS[b].cost - (s.perks[side].includes('carpenter') ? 2 : 0);
const armorCost = (s, side) => ARMOR.cost - (s.perks[side].includes('carpenter') ? 2 : 0);
const canArmor = (s, side) => s.build && !s.armor[side] && s.gold[side] >= armorCost(s, side);
const canBuild = (s, side, i, b) => s.build && s.own[i] === side && !s.built[i] && !(b === 'T' && !settles(s, i)) && !(b === 'F' && s.spent[side]) && s.gold[side] >= buildCost(s, side, b) && at(s, i)?.side !== 1 - side;
function spots(s, side, t) {
  const from = [s.keep[side], ...Object.keys(s.own).map(Number).filter(i => s.own[i] === side && (s.built[i] === 'T' || !settles(s, i)))];
  return [...new Set(from.flatMap(k => [k, ...NEAR[k]]))].filter(i => canStand(s, t, i) && s.map[i] !== 'j' && !at(s, i) && i !== s.keep[1 - side] && (s.map[i] !== 'v' || s.own[i] === side));
}
const canBuy = (s, side, t) => s.allowed.includes(t) && s.gold[side] >= UNITS[t].cost && s.units.filter(u => u.side === side).length < CAP;

// ---- Turning actions into events, for the screen to act out ----
function chest(s, side, n, ev, why) {
  s.loot[side] = Math.min(GOAL, s.loot[side] + n); ev.push({ e: 'chest', side, n, why });
  if (s.loot[side] >= GOAL && s.won === null) { s.won = side; s.how = 'loot'; ev.push({ e: 'win', side }); }
}
function lose(s, u, ev, e, own) {
  if (e === 'drown' && s.swim[u.side] > 0) {
    const home = [s.keep[u.side], ...NEAR[s.keep[u.side]]].find(i => canStand(s, u.t, i, false) && !at(s, i));
    if (home !== undefined) { s.swim[u.side]--; const was = u.at; u.at = home; u.hp = Math.ceil(u.hp / 2); u.moved = u.done = true; ev.push({ e: 'swim', id: u.id, at: was, to: home, hp: u.hp }); return; }
  }
  s.units.splice(s.units.indexOf(u), 1); s.lost[u.side]++; s.fallen[u.side] += u.t; ev.push({ e, id: u.id, at: u.at, side: u.side });
  if (s.flood) {
    // The dead pay a bounty. Crew they bring down rise again on their side, except inside the fort. A captain comes back as a Dread Captain, and a Cannon is only wood and iron.
    if (u.side) { s.gold[0] += FLOOD.bounty[u.t]; if (BOON[u.t] && e === 'die') boon(s, u, ev); } else if (e === 'die' && u.t !== 'N' && !(own && u.t === 'H') && u.at !== s.keep[0]) { const t = u.t === 'H' ? 'D' : 'Z'; ev.push({ e: 'turn', id: add(s, 1, t, u.at).id, at: u.at, t }); }
  } else if (u.t === 'H') chest(s, 1 - u.side, 2, ev, 'captain');
}
// The bonus was settled when it came ashore, so planning ahead and playing it out agree. If that one would do nothing here, the next in line takes its place.
// It goes to whoever struck the blow. When the fort's or a Battery's guns did, it goes to the nearest of the crew.
function boon(s, u, ev) {
  const b = BOON[u.t], crew = s.units.filter(w => !w.side), near = s.units.filter(w => w.side && DIST[w.at][u.at] <= b.reach), last = [...ev].reverse().find(x => ['hit', 'cast', 'shot'].includes(x.e));
  const by = last?.e !== 'shot' && crew.find(w => w.id === last?.id), to = by || crew.sort((a, c) => DIST[a.at][u.at] - DIST[c.at][u.at] || a.id - c.id)[0], big = u.t === 'D';
  const fits = { health: !!to, might: !!to, blast: near.length > 0, again: !!by && s.side === 0 }; let k = BOONS.indexOf(u.boon ?? BOONS[u.id % BOONS.length]);
  for (let n = 0; n < BOONS.length && !fits[BOONS[k]]; n++) k = (k + 1) % BOONS.length;
  const kind = BOONS[k]; if (!fits[kind]) return;
  ev.push({ e: 'boon', kind, big, at: kind === 'blast' ? u.at : to.at, id: to?.id, n: b[kind] });
  if (kind === 'blast') { for (const w of near) hurt(s, w.id, Math.min(b.blast, w.hp), ev, 0); return; }
  if (kind === 'again') { to.moved = to.done = to.ran = false; ev.push({ e: 'rally', id: to.id, at: to.at }); return; }
  to.plus = { hp: (to.plus?.hp || 0) + (kind === 'health' ? b.health : 0), atk: (to.plus?.atk || 0) + (kind === 'might' ? b.might : 0) };
  if (kind === 'health') to.hp += b.health;
}
// Only a rival's hits stop a unit from healing, not its own side's blast.
function hurt(s, id, n, ev, by = -1, how = 'die') { const v = byId(s, id); if (!v) return; n = Math.min(n, v.hp); v.hp -= n; if (v.side !== by) v.hit = true; ev.push({ e: 'hurt', id, n, at: v.at }); if (v.hp <= 0) lose(s, v, ev, how, v.side === by); }
function arrive(s, u, ev) {
  if (s.map[u.at] === 'v' && s.own[u.at] !== u.side) {
    const had = s.built[u.at], fixed = !!s.cracked[u.at]; claim(s, u.at, u.side); ev.push({ e: 'take', at: u.at, side: u.side, fixed });
    if (had) { delete s.built[u.at]; s.gold[u.side] += 3; ev.push({ e: 'burn', at: u.at, side: u.side }); }
  }
  if (u.at === s.keep[1 - u.side]) { s.won = u.side; s.how = 'keep'; ev.push({ e: 'win', side: u.side }); }
}
// Quicksand holds the undead for the whole of their next turn. The crew know the way across.
function mire(s, u, ev, n) { if (s.map[u.at] === 'q' && u.t in UNDEAD) { u.mire = s.round + n; ev.push({ e: 'mire', id: u.id, at: u.at }); } }
function act(s, a, quiet) {
  const side = s.side, dark = s.units.filter(v => v.side !== side && hidden(s, v)).map(v => [v, v.hp, v.at]);
  const ev = resolve(s, a, quiet, dark);
  for (const [v, hp, i] of dark) if (v.hp < hp || v.at === ev.bump || (s.units.includes(v) && !hidden(s, v))) ev.push({ e: 'spot', id: v.id, at: i });
  return ev;
}
function resolve(s, a, quiet, dark) {
  const ev = [], side = s.side, u = a.u && byId(s, a.u);
  if (a.k === 'move') {
    // Walking up to someone unseen ends the move right there.
    let path = quiet && !dark.length ? null : pathTo(view(s, u.side), u, a.to);
    const stop = dark.length ? path.findIndex((i, n) => n && dark.some(([v]) => DIST[v.at][i] === 1)) : -1;
    if (stop > 0) path = path.slice(0, stop + 1);
    ev.push({ e: 'move', id: u.id, path });
    const start = u.at; u.at = path ? path[path.length - 1] : a.to; u.moved = true; if (DIST[start][u.at] > 1) u.ran = true; mire(s, u, ev, 1); arrive(s, u, ev);
  } else if (a.k === 'hit') {
    const v = byId(s, a.v), f = forecast(s, u, v);
    u.moved = u.done = true; v.hp -= f.deal; v.hit = true; ev.push({ e: 'hit', id: u.id, on: v.id, n: f.deal, from: u.at, to: v.at });
    if (f.kills) lose(s, v, ev, 'die');
    else if (f.back) { u.hp -= f.back; ev.push({ e: 'hit', id: v.id, on: u.id, n: f.back, from: v.at, to: u.at }); if (f.dies) lose(s, u, ev, 'die'); }
  } else if (a.k === 'cast') {
    const k = special(s, u), p = preview(s, u, a.at), v = at(s, a.at);
    if (p.stuck) ev.bump = BEYOND[u.at][v.at];
    u.cd = waits(s, k, u.side);
    ev.push({ e: 'cast', id: u.id, kind: k, from: u.at, at: a.at });
    if (k === 'R') { ev.push({ e: 'fly', id: u.id, to: a.at }); u.at = a.at; u.moved = true; arrive(s, u, ev); return ev; }
    u.moved = u.done = true;
    if (k === 'rally') { v.moved = v.done = v.ran = false; ev.push({ e: 'rally', id: v.id, at: v.at }); }
    if (k === 'tide' && s.flood) { s.sinkAt++; ev.push({ e: 'stay', at: u.at }); }
    else if (k === 'tide') { s.flips[s.round + 1] = !s.flips[s.round + 1]; ev.push({ e: 'flip', low: isLow(s, s.round + 1) }); }
    for (const q of p.ports || []) batter(s, q.i, ev);
    if (p.sea) lose(s, v, ev, 'drown');
    else {
      if (p.to !== undefined && p.to !== v.at) { v.at = p.to; ev.push({ e: 'push', id: v.id, to: p.to }); mire(s, v, ev, 0); }
      if (p.hold) { v.held = true; ev.push({ e: 'hold', id: v.id, at: v.at }); }
      for (const h of p.hurt) hurt(s, h.id, h.n, ev, side);
    }
  } else if (a.k === 'buy') {
    s.gold[s.side] -= UNITS[a.t].cost; const w = add(s, s.side, a.t, a.to); ev.push({ e: 'buy', id: w.id, at: a.to });
  } else if (a.k === 'build') {
    s.gold[s.side] -= buildCost(s, s.side, a.b); s.built[a.at] = a.b; ev.push({ e: 'build', at: a.at, b: a.b });
    if (a.b === 'F') { s.spent[side] = true; s.fuse[a.at] = BATTERY.rounds; }
  } else if (a.k === 'armor') {
    s.gold[side] -= armorCost(s, side); s.armor[side] = true; ev.push({ e: 'armor', at: s.keep[side], side });
  }
  return ev;
}
// How much a unit will heal if the turn ended now. In a port or its own fort it only has to stay put, so it can still fight. Elsewhere it must do nothing.
function healing(s, u) {
  if (stormy(s, s.round + (s.side === u.side && u.side === 1 ? 0 : 1))) return 0;
  const idle = !u.moved && !u.done, home = s.map[u.at] === 'v' || u.at === s.keep[u.side], base = home && (idle || u.was === u.at) ? 4 : idle ? 2 : 0;
  return base && Math.max(0, Math.min(base + (s.perks[u.side].includes('rum') ? 2 : 0), st(s, u).hp - u.hp));
}
function endTurn(s) {
  const ev = [], me = s.side;
  // Rested units recover before their flags are cleared.
  for (const u of s.units) if (u.side === me) { u.rest = !u.moved && !u.done || u.was === u.at && (s.map[u.at] === 'v' || u.at === s.keep[me]); u.held = u.ran = false; }
  if (me === 1) {
    if (floodsAfter(s)) for (const u of [...s.units]) if (s.map[u.at] === '.' && u.t !== 'C') { lose(s, u, ev, 'drown'); if (s.won !== null) return ev; }
    const lead = ahead(s);
    if (lead !== null) { chest(s, lead, digs(s), ev, !stormy(s) && digs(s) > 1 ? 'all' : undefined); if (s.won !== null) return ev; }
    if (s.flood) swell(s, ev); else {
    const was = isLow(s); s.round++; if (was !== isLow(s)) ev.push({ e: 'tide', low: isLow(s) }); if (s.round === STORM) ev.push({ e: 'storm' });
    }
  }
  // Anyone standing in a port that was knocked out around them takes it back at the end of their turn.
  for (const u of s.units) if (u.side === me && s.map[u.at] === 'v' && s.own[u.at] === undefined) { claim(s, u.at, me); ev.push({ e: 'take', at: u.at, side: me, fixed: true }); }
  s.side = 1 - me;
  if (s.round > 1) s.gold[s.side] += income(s, s.side);
  for (const u of s.units) if (u.side === s.side) {
    if (u.t in UNDEAD) u.rest = false; // the dead don't heal
    if (u.rest && u.hit && !stormy(s) && u.hp < st(s, u).hp && (s.map[u.at] === 'v' || u.at === s.keep[u.side])) ev.push({ e: 'noheal', id: u.id, at: u.at });
    if (u.rest && !u.hit && !stormy(s)) { const home = s.map[u.at] === 'v' || u.at === s.keep[u.side], n = Math.min((home ? 4 : 2) + (s.perks[u.side].includes('rum') ? 2 : 0), st(s, u).hp - u.hp); if (n > 0) { u.hp += n; ev.push({ e: 'heal', id: u.id, at: u.at, n }); } }
    u.moved = u.done = u.rest = u.hit = false; u.was = u.at; if (u.cd) u.cd--;
  }
  for (const k in s.own) if (s.own[k] === s.side && s.round - s.since[k] === SETTLE && s.built[k] !== 'T' && !(s.flood && s.side)) ev.push({ e: 'settle', at: +k, side: s.side });
  const near = (i, n) => s.units.filter(w => w.side !== s.side && DIST[i][w.at] <= n && !hidden(s, w)).sort((a, b) => a.hp - b.hp || a.id - b.id);
  const fire = (from, v, n) => { ev.push({ e: 'shot', from, to: v.at }); hurt(s, v.id, Math.min(n, v.hp), ev); };
  for (const k in s.built) if (s.built[k] === 'F' && s.own[k] === s.side && s.won === null && !isWet(s)) {
    const v = near(k, 2)[0]; if (v) fire(+k, v, BATTERY.hit);
    if (--s.fuse[k] <= 0) { delete s.built[k]; ev.push({ e: 'worn', at: +k, side: s.side }); }
  }
  if (s.armor[s.side] && !isWet(s)) for (const v of near(s.keep[s.side], ARMOR.reach)) if (s.won === null && s.units.includes(v)) fire(s.keep[s.side], v, ARMOR.hit);
  return ev;
}

// ---- AI ----
// Tide on the other side's next turn: the rival moves second, so the round turns over after it.
const replyRound = s => s.side === 0 ? s.round : s.round + 1;
const WORTH = { S: 4, A: 5, R: 7, C: 10, N: 9, H: 20, Z: 3, Q: 3, B: 8, D: 16 };
function threats(s, side) {
  const low = isLow(s, side === s.side ? s.round : replyRound(s)), hurt = Array(N).fill(0), walk = new Set(), shove = new Set();
  for (const u of s.units) if (u.side === side) {
    const seen = new Set(), d = st(s, u);
    for (const k in reach(s, u, low)) { walk.add(+k); if (u.t === 'S' && u.cd < 2) shove.add(+k); for (let j = 0; j < N; j++) if (DIST[k][j] <= range(s, u, +k)) seen.add(j); }
    for (const j of seen) hurt[j] += d.atk;
  }
  // Guns on the shore count too, so nobody lingers in front of them.
  const guns = (i, n) => { for (let j = 0; j < N; j++) if (DIST[i][j] <= 2) hurt[j] += n; };
  for (const k in s.built) if (s.built[k] === 'F' && s.own[k] === side) guns(k, BATTERY.hit);
  if (s.armor[side]) guns(s.keep[side], ARMOR.hit);
  return { hurt, walk, shove, low };
}
function pull(s, u, i) {
  if (u.t === 'N') return 0; // cannons have no reason to march
  const road = roads(s.map)[u.t === 'C' ? 'crab' : 'land'][i], foe = 1 - u.side;
  let best = 11 * .84 ** road[s.keep[foe]];
  for (let j = 0; j < N; j++) if (s.map[j] === 'v' && s.own[j] !== u.side) {
    const friend = s.units.some(v => v.side === u.side && v.id !== u.id && roads(s.map).land[v.at][j] < road[j]);
    best = Math.max(best, (friend ? 4 : 9) * .78 ** road[j]);
  }
  return best;
}
function castValue(s, u, tile, from) {
  const p = preview(s, u, tile, from); let v = -.6;
  if (p.k === 'rally') { const w = at(s, tile); return s.units.some(f => f.side !== u.side && DIST[f.at][tile] <= (w.t === 'A' ? 1 : st(s, w).mv) + range(s, { ...w, ran: false })) ? WORTH[w.t] * .7 : 1; }
  if (p.k === 'tide') {
    // Good when the flipped tide catches rivals on the sand, or spares our own.
    const now = floodsAfter(s), sign = now ? -1 : isLow(s) ? 1 : 0; let sum = 0;
    for (const w of s.units) if (s.map[w.at] === '.' && w.t !== 'C') sum += w.side === u.side ? -WORTH[w.t] * 1.2 : WORTH[w.t] * (u.side ? 1 : .5);
    return sum * sign - 3;
  }
  for (const h of p.hurt) { const w = byId(s, h.id), vw = WORTH[w.t]; v += (vw * h.n / st(s, w).hp * 1.5 + (h.kills ? vw * .9 + 3 : 0)) * (w.side === u.side ? -1.2 : 1); }
  if (p.ports?.length) {
    const lead = ahead(s); let hit = false;
    for (const q of p.ports) {
      const b = s.built[q.i] ? 4 : 0;
      if (q.side === u.side) v -= 8 + b; else if (q.side === undefined) v += lead === u.side ? 2.5 : -1.5; else { v += (at(s, q.i) ? 3.5 : 6.6) + b; hit = true; }
    }
    if (hit && lead !== u.side) v += holdsAll(s, 1 - u.side) ? 5 : 3;
  }
  const w = at(s, tile); if (!w) return v;
  if (p.k === 'S' && !p.sea && !p.stuck && s.map[w.at] === 'v') v += 3;
  if (p.hold && !p.hurt[0].kills) v += s.map[w.at] === '.' && w.t !== 'C' && floodsAfter(s, replyRound(s)) ? WORTH[w.t] * 1.8 : 1.5;
  return v;
}
// Easy rivals hold back: one attack a turn, a small crew, less gold, no Cannons, a captain who stays near the fort,
// and no storming your fort until round `peace`.
const EASY = { hits: 1, crew: 4, less: 2, home: 1, peace: 12 };
function bestMove(s, u, danger, rnd, noise, wary, calm, easy) {
  const me = u.side, d = st(s, u), home = s.keep[me], worth = WORTH[u.t], tiles = u.moved ? { [u.at]: -1 } : reach(s, u), foes = s.units.filter(v => v.side !== me);
  // Rivals gone from sight near the fort are a worry too, as they would be to anyone watching.
  const lurk = s.unseen?.[me] && [...s.map].some((c, i) => c === 'j' && roads(s.map).land[i][home] <= 4);
  const raid = danger.walk.has(home) || lurk, guard = lurk && !danger.walk.has(home) ? 8 : s.gold[me] >= 4 && s.units.filter(v => v.side === me).length < CAP ? 5 : 45;
  const fly = u.t === 'R' ? aims(s, u).filter(i => !(i in tiles)) : [];
  const shut = !s.flood && holdsAll(s, 1 - me); // the rival has every port and is digging at double speed
  let best = null; const better = (score, to, then) => { if (!best || score > best.score) best = { to, then, score, fly: fly.includes(to) }; };
  for (const to of [...Object.keys(tiles).map(Number), ...fly]) {
    if (easy && (to === s.keep[1 - me] ? s.round < EASY.peace : u.t === 'H' && DIST[to][home] > EASY.home && to !== u.at)) continue;
    if (to === s.keep[1 - me]) return { to, then: null, score: 9999 };
    let base = pull(s, u, to) + noise * rnd() - (to in tiles ? 0 : 1.5);
    if (s.map[to] === 'v' && s.own[to] !== me) base += (s.own[to] === undefined ? 7 : 10) + (s.built[to] ? 4 : 0) + (shut ? 4 : 0);
    if (raid && to === home) base += guard;
    if (to === u.at && u.hp < d.hp - 3 && !danger.hurt[to]) base += 2;
    if (s.map[to] === '.' && u.t !== 'C') {
      const r = s.round;
      if (floodsAfter(s, r)) base -= worth * (s.swim[me] ? 1 : 4); else if (floodsAfter(s, r + 1)) base -= wary * (u.t === 'H' ? 4 : 1);
    }
    if (danger.shove.size && s.map[to] !== 'j' && u.t !== 'C' && u.t !== 'H' && s.map[to] !== 'K' && s.built[to] !== 'F' && NEAR[to].some(j => danger.shove.has(j) && isSea(s, BEYOND[j][to], danger.low))) base -= wary * worth * .35;
    const cloak = s.map[to] === 'j' && !foes.some(v => DIST[v.at][to] === 1) ? .3 : 1;
    const expect = Math.max(0, danger.hurt[to] - cover(s, u, to) * 1.5) * cloak;
    const risk = hp => wary * (expect >= hp ? worth * .45 : worth * .25 * expect / d.hp);
    better(base - risk(u.hp), to, null);
    if (u.done || calm) continue;
    for (const v of foes) if (DIST[to][v.at] <= range(s, u, to) && sees(s, u, v, to)) {
      const f = forecast(s, u, v, to), vw = WORTH[v.t];
      let score = base + vw * f.deal / st(s, v).hp * 1.5 + (f.kills ? vw * .9 + 3 : 0) - worth * f.back / d.hp * 1.1 - (f.dies ? worth : 0);
      if (raid && DIST[v.at][home] <= 4) score += f.kills ? 14 : 3;
      if (s.map[v.at] === '.' && v.t !== 'C') score += 1;
      score -= f.dies ? 0 : risk(u.hp - f.back) * (f.kills ? .7 : 1);
      better(score, to, { k: 'hit', u: u.id, v: v.id });
    }
    if (u.t !== 'R' && !u.cd) for (const tile of aims(s, u, to, u.moved || to !== u.at)) better(base - risk(u.hp) + castValue(s, u, tile, to), to, { k: 'cast', u: u.id, at: tile });
  }
  return best;
}
// A Battery is worth it where enemies are close and someone is there to hold it, with gold left to hire.
const wantsBattery = (s, side, i) => s.gold[side] >= BUILDS.F.cost + 4
  && s.units.some(u => u.side === side && DIST[u.at][i] <= 1) && s.units.some(u => u.side !== side && !hidden(s, u) && DIST[u.at][i] <= 3);
function works(s, side, rnd, out, easy) {
  if (!s.build || s.units.filter(u => u.side === side).length < 3) return;
  const danger = threats(s, 1 - side), road = roads(s.map).land, foe = s.keep[1 - side]; if (danger.walk.has(s.keep[side]) && !at(s, s.keep[side])) return;
  // Arm the fort once there's a good crew and gold to spare. Before that, more crew is worth more.
  if (!easy && canArmor(s, side) && s.gold[side] >= ARMOR.cost + 5 && s.units.filter(u => u.side === side).length >= 5) { const a = { k: 'armor' }; out.push(a); act(s, a, true); return; }
  let best = null;
  for (const k in s.own) if (s.own[k] === side && !s.built[k]) {
    const i = +k, calm = !danger.hurt[i], score = { M: calm ? 7 - s.round * .4 : 0, F: wantsBattery(s, side, i) ? 4.5 : 0, T: calm && road[i][foe] < road[s.keep[side]][foe] - 2 && !Object.values(s.built).includes('T') ? 5 : 0 };
    for (const b in score) if (canBuild(s, side, i, b)) { const v = score[b] + rnd() * 2; if (v > 4.6 && (!best || v > best.v)) best = { v, k: 'build', at: i, b }; }
  }
  if (best) { const a = { k: 'build', at: best.at, b: best.b }; out.push(a); act(s, a, true); }
}
function shop(s, side, rnd, out, easy) {
  for (let guard = 0; guard < 4; guard++) {
    if (easy && s.units.filter(u => u.side === side).length >= EASY.crew) return;
    const kinds = Object.keys(UNITS).filter(t => s.allowed.includes(t)), can = kinds.filter(t => canBuy(s, side, t)); if (!can.length) return;
    const danger = threats(s, 1 - side), home = s.keep[side], foes = s.units.filter(u => u.side !== side), raid = !at(s, home) && (danger.walk.has(home) || foes.some(f => DIST[f.at][home] <= 3));
    const mine = s.units.filter(u => u.side === side), count = (l, t) => l.filter(u => u.t === t).length;
    const wet = [...s.map].filter(c => c === '.').length / N;
    const want = { S: 4 + 2 * count(foes, 'R') - count(mine, 'S'), A: 4.5 - count(mine, 'A') * 1.2, R: 4.5 - 1.5 * count(mine, 'R') - count(foes, 'S') * .6, C: 4 + wet * 6 - count(mine, 'C'), N: 3 + ports(s, 1 - side) * .5 - count(mine, 'N') * 4 };
    // Saving one turn for a better unit is fine unless the fort is open.
    let t = kinds.map(k => [want[k] + rnd() * 3, k]).sort((a, b) => b[0] - a[0])[0][1];
    if (!can.includes(t)) { if (!raid && mine.length >= 3 && UNITS[t].cost - s.gold[side] <= income(s, side)) return; t = can[Math.floor(rnd() * can.length)]; }
    const place = spots(s, side, t).filter(i => s.map[i] !== '.' || t === 'C' || !floodsAfter(s)); if (!place.length) return;
    const ghost = { side, t, id: -1 };
    place.sort((a, b) => pull(s, ghost, b) - danger.hurt[b] * .25 - (pull(s, ghost, a) - danger.hurt[a] * .25));
    const a = { k: 'buy', t, to: raid && place.includes(home) ? home : place[0] };
    out.push(a); act(s, a, true);
  }
}
// Plays one whole turn on s and returns the list of actions.
function greedy(s, rnd, noise, wary, shuffled, easy) {
  let hits = 0;
  const side = s.side, out = [], late = u => u.t === 'H' && ['rally', 'tide'].includes(s.captain[side]) && !u.cd;
  let todo = s.units.filter(u => u.side === side && !u.done);
  if (shuffled) todo.sort(() => rnd() - .5);
  // Captains who rally or turn the tide wait to see how the rest of the turn went.
  todo = [...todo.filter(u => !late(u)), ...todo.filter(late)].map(u => u.id);
  while (todo.length && s.won === null) {
    const seen = view(s, side), danger = threats(seen, 1 - side); let pick = null;
    const pool = shuffled ? todo.slice(0, 1) : todo.filter(id => !late(byId(s, id)));
    for (const id of pool.length ? pool : todo) { const b = bestMove(seen, byId(s, id), danger, rnd, noise, wary, easy && hits >= EASY.hits, easy); if (!pick || b.score > pick.score) pick = { ...b, id }; }
    todo.splice(todo.indexOf(pick.id), 1);
    const steps = [];
    if (pick.to !== byId(s, pick.id).at) steps.push(pick.fly ? { k: 'cast', u: pick.id, at: pick.to } : { k: 'move', u: pick.id, to: pick.to });
    if (pick.then) { steps.push(pick.then); hits++; }
    for (const a of steps) {
      out.push(a); const ev = act(s, a, true); if (s.won !== null) return out;
      const again = ev.find(e => e.e === 'rally'); if (again) todo.push(again.id);
      if (a.k === 'move' && byId(s, a.u)?.at !== a.to) { todo.push(a.u); break; }
    }
    todo = todo.filter(id => byId(s, id));
  }
  works(s, side, rnd, out, easy);
  shop(s, side, rnd, out, easy);
  return out;
}
function rate(s, side) {
  if (s.won !== null) return s.won === side ? 1e4 : -1e4;
  let v = 0;
  for (const u of s.units) v += (u.side === side ? 1 : -1) * (WORTH[u.t] * (.45 + .55 * u.hp / st(s, u).hp) + pull(s, u, u.at) * .5 - (u.cd ? .5 : 0));
  for (const i in s.own) v += (s.own[i] === side ? 1 : -1) * (5 + (s.built[i] ? s.built[i] === 'F' ? 1 : 4 : 0));
  for (const k of [0, 1]) if (s.armor[k]) v += k === side ? 4 : -4;
  return v + (s.loot[side] - s.loot[1 - side]) * 3 + (s.gold[side] - s.gold[1 - side]) * .7;
}
// The undead head for the fort by the shortest way through land or sea, and go for anyone within reach on the way.
function prowl(s, rnd) {
  const t = clone(s), out = [], home = s.keep[0], road = roads(t.map).crab;
  for (const { id } of t.units.filter(u => u.side).sort((a, b) => road[a.at][home] - road[b.at][home])) {
    const u = byId(t, id); if (!u || u.done) continue;
    let best = null;
    for (const k in reach(t, u)) {
      const to = +k, base = to === home ? 999 : -1.5 * road[to][home] + (t.own[to] === 0 ? 1 : 0) + rnd() * .6;
      if (!best || base > best.score) best = { score: base, to };
      if (to !== home) for (const v of t.units) if (!v.side && DIST[to][v.at] === 1) { const g = forecast(t, u, v, to), score = base + 5 + g.deal * .4 + (g.kills ? 4 : 0); if (score > best.score) best = { score, to, hit: v.id }; }
    }
    for (const a of [...(best.to !== u.at ? [{ k: 'move', u: id, to: best.to }] : []), ...(best.hit ? [{ k: 'hit', u: id, v: best.hit }] : [])]) { out.push(a); act(t, a, true); if (t.won !== null) return out; }
  }
  return out;
}
// Skill 1 plays loosely and holds back, 1.5 only plays loosely, 2 plays its best guess, 3 tries many turns and imagines the answer to each.
function think(s, skill = s.skill, rnd = Math.random, limit = 450) {
  if (s.flood && s.side === 1) return prowl(s, rnd);
  const start = performance.now(); s = view(s, s.side);
  if (skill === 1) { const t = clone(s); t.allowed = t.allowed.replace('N', ''); return greedy(t, rnd, 5, .35, false, true); }
  if (skill === 1.5) return greedy(clone(s), rnd, 5, .35, false);
  if (skill === 2) return greedy(clone(s), rnd, .8, 1, false);
  let best = null;
  for (let k = 0; k < 22; k++) {
    const t = clone(s), plan = greedy(t, rnd, k ? 3 : .2, k ? .5 + rnd() : 1, k > 0);
    if (t.won === null) { endTurn(t); if (t.won === null) { greedy(t, rnd, .2, .8, true); if (t.won === null) endTurn(t); } }
    const v = rate(t, s.side);
    if (!best || v > best.v) best = { v, plan };
    if (v >= 1e4 || performance.now() - start > limit) break;
  }
  return best.plan;
}

// Campaign difficulty. Medium is what each island lists; the others swap in a different rival: [skill, extra gold a round].
const MODES = {
  easy: ['Easy', 'Rivals attack once a turn, keep a small crew and earn less gold.', LEVELS.map(() => [1, 0])],
  medium: ['Medium', 'Rivals fight with their whole crew and get smarter as you go.', LEVELS.map(l => [l.skill, l.bonus])],
  hard: ['Hard', 'Rivals are smarter from the start, and later ones earn extra gold.', [[2, 0], [3, 0], [3, 0], [3, 2], [3, 2], [3, 2]]],
};
const rivalAt = (level, mode) => { const [skill, bonus] = MODES[mode][2][level]; return { skill, bonus }; };

// ---- Two players ----
// Both players keep the same battle, where side 0 always moves first. Each sees their own fort at the bottom, so the second player's screen shows it turned around.
// Turning it twice gives back the original.
const across = i => N - 1 - i, swapped = ([a, b]) => [b, a], rekey = (o, f = v => v) => Object.fromEntries(Object.entries(o).map(([k, v]) => [across(k), f(v)]));
const mirror = s => ({ ...s, map: [...s.map].reverse().join(''), side: 1 - s.side, won: s.won === 0 || s.won === 1 ? 1 - s.won : s.won, flips: { ...s.flips },
  ...Object.fromEntries(['captain', 'names', 'perks', 'stats', 'bonus', 'swim', 'gold', 'spent', 'armor', 'loot', 'lost', 'fallen'].map(k => [k, swapped(s[k])])), keep: swapped(s.keep).map(across),
  own: rekey(s.own, o => 1 - o), since: rekey(s.since), built: rekey(s.built), fuse: rekey(s.fuse), cracked: rekey(s.cracked),
  units: s.units.map(u => ({ ...u, side: 1 - u.side, at: across(u.at), ...(u.was === undefined ? {} : { was: across(u.was) }) })) });
// The same for an action, or for something that happened.
const turned = e => { const o = { ...e }; for (const k of ['at', 'to', 'from']) if (o[k] !== undefined) o[k] = across(o[k]); if (o.path) o.path = o.path.map(across); if (o.side !== undefined) o.side = 1 - o.side; return o; };
// Moving first is a big help, so whoever goes second starts with more gold. In simulated battles this makes it even.
const SECOND = 5;
// On some islands going first matters less, so going second earns less. Tuned with simulated battles, in the order of LEVELS.
const second = map => [2, 4, 5, 2, 5, 5][LEVELS.findIndex(l => expand(l.map) === map)] ?? SECOND;
const newDuel = ({ map, tide, captains }) => { const s = newGame({ name: 'PvP match', map, tide, units: 'SARCN', build: true, skill: 2, gold: 8, par: 14, captain: captains, names: captains.map(c => CAPTAINS[c]) }); s.gold[1] += second(map); return s; };
// Whether the side to move may really do this. Checks every action that arrives from another player.
function legal(s, a) {
  const side = s.side, v = view(s, side), tile = i => Number.isInteger(i) && i >= 0 && i < N;
  if (!a || typeof a !== 'object' || s.won !== null) return false;
  if (a.k === 'buy') return typeof a.t === 'string' && Object.hasOwn(UNITS, a.t) && canBuy(s, side, a.t) && spots(v, side, a.t).includes(a.to);
  if (a.k === 'build') return tile(a.at) && Object.hasOwn(BUILDS, a.b) && !!canBuild(s, side, a.at, a.b);
  if (a.k === 'armor') return !!canArmor(s, side);
  const u = v.units.find(w => w.id === a.u); if (!u || u.side !== side || u.done) return false;
  if (a.k === 'move') return tile(a.to) && !u.moved && a.to !== u.at && Object.hasOwn(reach(v, u), a.to) && !at(v, a.to);
  if (a.k === 'hit') { const w = v.units.find(x => x.id === a.v); return !!w && w.side !== side && sees(v, u, w, u.at) && DIST[u.at][w.at] <= range(s, u); }
  return a.k === 'cast' && tile(a.at) && aims(v, u).includes(a.at);
}
// A short fingerprint of the battle, so two players' games can tell when they no longer match.
function print(s) {
  let h = 2166136261; const all = JSON.stringify([s.round, s.side, s.won, s.map, s.gold, s.loot, s.armor, s.own, s.built, s.cracked, s.flips, s.units.map(u => [u.id, u.side, u.t, u.at, u.hp, u.cd, !!u.held])]);
  for (let i = 0; i < all.length; i++) h = Math.imul(h ^ all.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}
// Plays one saved turn: {a: actions, h: fingerprint afterwards}. Throws if it couldn't have happened.
function replay(s, line) {
  const turn = JSON.parse(line); if (!Array.isArray(turn.a) || turn.a.length > 80) throw Error('bad turn');
  for (const a of turn.a) { if (!legal(s, a)) throw Error('bad move'); act(s, a); if (s.won !== null) break; }
  if (s.won === null) endTurn(s);
  if (print(s) !== turn.h) throw Error('out of step');
}
globalThis.Tide = { SECOND, mirror, turned, newDuel, legal, print, replay, BOONS, BOON, ROUGH, ISLES, isleMap, gunner, GUNNER, LONG, waits, GALE, force, omens, galeHits, bySea, isWet, holdsAll, digs, UNDEAD, FLOOD, newFlood, deadStats, sinksSoon, wades, ARMOR, BATTERY, armorCost, canArmor, MODES, rivalAt, SETTLE, settles, EASY, range, statsWith, healing, stormy, STORM, XY, N, DIST, NEAR, BEYOND, UNITS, SPECIALS, CAPTAINS, BUILDS, PERKS, CAP, GOAL, LEVELS, ports, ahead, expand, randomMap, roads, newGame, st, clone, isLow, floodsAfter, at, byId, canStand, isSea, income, reach, pathTo, cover, concealed, hidden, sees, view, forecast, special, aims, preview, buildCost, canBuild, spots, canBuy, act, endTurn, think, threats };
}
