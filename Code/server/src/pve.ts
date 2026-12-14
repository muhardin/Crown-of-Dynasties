// Package 43: PvE and collection. Guardian Beasts (Beast Sanctuary), the Trial of Ages (a solo
// 100-floor tower), the Hall of Relics (with private Ancient Ruins from the Relic Compass), Royal
// Decrees issued by the King, and cultural festivals. The Hero Colosseum is the 5v5 Arena
// (package 35). Not built here: the Living Throne Room (a 3D room that needs art).
// Numbers are first-pass values for the design team to tune.

// ---------------------------------------------------------------- Guardian Beasts

interface BeastDef { id: string; nation: NationId; name: string; skill: string; effect: 'attack' | 'defense' | 'research' | 'cavalry'; effectText: string }

const BEASTS: BeastDef[] = [
  { id: 'garuda', nation: 'indonesia', name: 'Garuda', skill: 'Solar Sky Strike', effect: 'attack', effectText: 'troop attack power' },
  { id: 'naga', nation: 'malaysia', name: 'Naga Tasik Chini', skill: 'Tidal Shield', effect: 'defense', effectText: 'castle garrison defense' },
  { id: 'qinglong', nation: 'china', name: 'Azure Dragon', skill: 'Lightning Storm', effect: 'research', effectText: 'research speed' },
  { id: 'kitsune', nation: 'japan', name: 'Nine-Tailed Kitsune', skill: 'Illusion Strike', effect: 'attack', effectText: 'troop attack power' },
  { id: 'griffin', nation: 'germany', name: 'Rhine Griffin', skill: 'Iron Dive', effect: 'cavalry', effectText: 'Cavalry power' },
  // With the nations4 switch (package 44).
  { id: 'erawan', nation: 'thailand', name: 'White Elephant Erawan', skill: 'Royal Trumpet', effect: 'defense', effectText: 'castle garrison defense' },
  { id: 'lacbird', nation: 'vietnam', name: 'Lac Bird', skill: 'Bronze Drum Wing', effect: 'research', effectText: 'research speed' },
  { id: 'anka', nation: 'turkey', name: 'Emerald Anka', skill: 'Mountain Ember', effect: 'attack', effectText: 'troop attack power' },
  { id: 'whitehart', nation: 'britain', name: 'White Hart', skill: 'Greenwood Charge', effect: 'cavalry', effectText: 'Cavalry power' }
];
const BEAST_SANCTUARY_CASTLE = 15;
const BEAST_HATCH_COST = { food: 20000, gold: 10000 };
const BEAST_FEED_FOOD = 5000;
const BEAST_FEED_EXP = 100;
const BEAST_MAX_LEVEL = 10;
// Bonus per beast level, by effect (balance pass, 2026-12-14). Bonuses that reach every troop or every
// research are worth more than ones for a single troop type or for defense only, so they grow more
// slowly: a grown attack or research beast (+10%) matches one held Shrine of Wisdom and twice the Shrine
// of Valor; garrison defense and Cavalry-only beasts keep +20%.
const BEAST_PERCENT_PER_LEVEL: { [effect: string]: number } = { attack: 1, research: 1, defense: 2, cavalry: 2 };

interface BeastState { id: string; level: number; exp: number; hatchedAt: number }

function beastOf(state: KingdomState): BeastState | null {
  return ((state as any).beast as BeastState) || null;
}

function beastExpToNext(level: number): number {
  return 500 * level;
}

// The beast's bonus of one kind, in percent (0 without a beast of that kind).
function beastPercent(state: KingdomState, effect: string): number {
  const b = beastOf(state);
  const d = b ? BEASTS.filter((x) => x.id === b.id)[0] : null;
  return d && d.effect === effect ? BEAST_PERCENT_PER_LEVEL[effect] * b!.level : 0;
}

function beastView(state: KingdomState): any {
  const b = beastOf(state);
  const castle = state.buildings.castle.level;
  return {
    sanctuaryOpen: castle >= BEAST_SANCTUARY_CASTLE, sanctuaryCastle: BEAST_SANCTUARY_CASTLE, hatchCost: BEAST_HATCH_COST,
    feed: { food: BEAST_FEED_FOOD, exp: BEAST_FEED_EXP },
    beasts: BEASTS.filter((d) => nationsOn((state as any).expansionFlags).indexOf(d.nation) >= 0).map((d) => ({ id: d.id, nation: d.nation, name: d.name, skill: d.skill, effectText: d.effectText, yours: d.nation === state.nation })),
    mine: b ? (() => {
      const d = BEASTS.filter((x) => x.id === b.id)[0];
      return { id: b.id, name: d.name, skill: d.skill, level: b.level, exp: b.exp, expToNext: b.level < BEAST_MAX_LEVEL ? beastExpToNext(b.level) : 0, maxLevel: BEAST_MAX_LEVEL, percentPerLevel: BEAST_PERCENT_PER_LEVEL[d.effect], effect: `+${BEAST_PERCENT_PER_LEVEL[d.effect] * b.level}% ${d.effectText}` };
    })() : null
  };
}

const rpcBeast: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.action === 'hatch') {
    if (state.buildings.castle.level < BEAST_SANCTUARY_CASTLE) throw new Error(`The Beast Sanctuary opens at Castle Lv.${BEAST_SANCTUARY_CASTLE}.`);
    if (beastOf(state)) throw new Error('Your Sanctuary already raises a beast.');
    const d = BEASTS.filter((x) => x.nation === state.nation)[0];
    if (!d) throw new Error('Choose a Nation first.');
    if (state.resources.food < BEAST_HATCH_COST.food || state.resources.gold < BEAST_HATCH_COST.gold) throw new Error(`Hatching needs ${BEAST_HATCH_COST.food.toLocaleString()} Food and ${BEAST_HATCH_COST.gold.toLocaleString()} Gold.`);
    state.resources.food -= BEAST_HATCH_COST.food;
    state.resources.gold -= BEAST_HATCH_COST.gold;
    (state as any).beast = { id: d.id, level: 1, exp: 0, hatchedAt: now };
    state.might += 500;
  } else if (req.action === 'feed') {
    const b = beastOf(state);
    if (!b) throw new Error('Hatch your beast first.');
    if (b.level >= BEAST_MAX_LEVEL) throw new Error('Your beast is fully grown.');
    const times = Math.max(1, Math.min(20, Math.floor(Number(req.times) || 1)));
    if (state.resources.food < BEAST_FEED_FOOD * times) throw new Error(`Feeding ${times}x needs ${(BEAST_FEED_FOOD * times).toLocaleString()} Food.`);
    state.resources.food -= BEAST_FEED_FOOD * times;
    let exp = b.exp + BEAST_FEED_EXP * times;
    let level = b.level;
    while (level < BEAST_MAX_LEVEL && exp >= beastExpToNext(level)) { exp -= beastExpToNext(level); level++; state.might += 300; }
    (state as any).beast = { id: b.id, level: level, exp: level >= BEAST_MAX_LEVEL ? 0 : exp, hatchedAt: b.hatchedAt };
  } else if (req.action !== undefined) {
    throw new Error('Choose hatch or feed.');
  }
  if (req.action) saveKingdom(nk, state.userId, state);
  return respond(state, { beast: beastView(state) });
};

// ---------------------------------------------------------------- Trial of Ages

const TRIAL_FLOORS = 100;
const TRIAL_ATTEMPTS_PER_DAY = 10;
const TRIAL_COMPASS_FLOORS = [5, 25, 45, 65, 85];
const TRIAL_GROWTH = 1.057;

function trialEnemyPower(floor: number): number {
  // Floor 1 approved 2026-12-12. Growth 6% -> 5.7% (2026-12-14): at 6% the strongest fully upgraded
  // team stopped at floor 96 and needed an attack Guardian Beast, which only three Nations have, to go
  // further. At 5.7% that team just clears floor 100 with no beast; a new Lv.1 Legendary still stops near 25.
  return Math.round(3000 * Math.pow(TRIAL_GROWTH, floor - 1));
}

// The hero team: the three strongest heroes, at 10x their Might (no troops are risked).
function trialTeam(state: KingdomState): { heroes: { heroId: string; name: string; might: number }[]; power: number } {
  const list = (state.unlockedHeroes as OwnedHero[]).map((h) => {
    const d = heroDef(h.heroId);
    return { heroId: h.heroId, name: d ? d.name : h.heroId, might: d ? Math.round(heroMight(d, h) * (heroAwakened(h) ? 1.2 : 1)) : 0 };
  }).sort((a, b) => b.might - a.might).slice(0, 3);
  let p = 0;
  for (const h of list) p += h.might * 10;
  p = Math.round(p * (1 + beastPercent(state, 'attack') / 100));
  return { heroes: list, power: p };
}

interface TrialState { best: number; day: number; attempts: number }

function trialOf(state: KingdomState, now: number): TrialState {
  const t = ((state as any).trial || { best: 0, day: 0, attempts: 0 }) as TrialState;
  const day = dailyDayOf(now);
  return t.day === day ? t : { best: t.best, day: day, attempts: 0 };
}

function trialReward(floor: number): { gold: number; relic?: string; items?: { [id: string]: number } } {
  const r: { gold: number; relic?: string; items?: { [id: string]: number } } = { gold: 500 * floor };
  if (floor % 10 === 0) r.relic = RELICS[floor / 10 - 1].id;
  if (TRIAL_COMPASS_FLOORS.indexOf(floor) >= 0) r.items = { item_relic_compass: 1 };
  return r;
}

const rpcTrial: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const t = trialOf(state, now);
  const team = trialTeam(state);
  const next = Math.min(TRIAL_FLOORS, t.best + 1);
  const view = () => {
    const nx = Math.min(TRIAL_FLOORS, t.best + 1); // after a win the next floor moves up
    return { best: t.best, next: t.best >= TRIAL_FLOORS ? 0 : nx, floors: TRIAL_FLOORS, attemptsLeft: TRIAL_ATTEMPTS_PER_DAY - t.attempts, enemyPower: trialEnemyPower(nx), team: team, nextReward: trialReward(nx) };
  };
  if (!req.challenge) return respond(state, { trial: view() });
  if (t.best >= TRIAL_FLOORS) throw new Error('You have conquered all 100 floors.');
  if (t.attempts >= TRIAL_ATTEMPTS_PER_DAY) throw new Error(`No attempts left today (${TRIAL_ATTEMPTS_PER_DAY} a day).`);
  if (!team.heroes.length) throw new Error('Recruit a hero first.');
  t.attempts++;
  const enemy = trialEnemyPower(next);
  const win = team.power >= enemy;
  let result: any = { floor: next, victory: win, yourPower: team.power, enemyPower: enemy };
  if (win) {
    t.best = next;
    const r = trialReward(next);
    state.resources.gold += r.gold;
    if (r.items) addItems(state, r.items);
    if (r.relic) addRelic(state, r.relic, now);
    result = shallowWith(result, { reward: r });
  }
  (state as any).trial = t;
  logRequest(state, req.requestId, 'trial', { result: result });
  saveKingdom(nk, state.userId, state);
  return respond(state, { result: result, trial: view() });
};

// ---------------------------------------------------------------- Hall of Relics and Ancient Ruins

interface RelicDef { id: string; name: string; nation: NationId | 'kingdom'; story: string }

// Fictional artifacts inspired by each nation's history, not real museum pieces.
const RELICS: RelicDef[] = [
  { id: 'relic_spice_drum', name: 'Spice Isles Kettledrum', nation: 'indonesia', story: 'Beaten to call ships home before the monsoon.' },
  { id: 'relic_melaka_ledger', name: 'Melaka Trade Ledger', nation: 'malaysia', story: 'Every cargo that passed the Straits, in four scripts.' },
  { id: 'relic_jade_seal', name: 'Jade Border Seal', nation: 'china', story: 'Pressed on passes that opened the frontier roads.' },
  { id: 'relic_war_fan', name: 'Lacquered War Fan', nation: 'japan', story: 'Raised once to turn a whole castle garrison.' },
  { id: 'relic_ford_banner', name: 'Rhine Ford Banner', nation: 'germany', story: 'Carried across the river before the first bridge.' },
  { id: 'relic_palapa_tablet', name: 'Palapa Oath Tablet', nation: 'indonesia', story: 'Words of a vow to unite the islands.' },
  { id: 'relic_straits_astrolabe', name: 'Straits Astrolabe', nation: 'malaysia', story: 'Set by the stars over the harbour mouth.' },
  { id: 'relic_night_lantern', name: 'Castle Night Lantern', nation: 'japan', story: 'Lit on the wall the night the castle held.' },
  { id: 'relic_guild_charter', name: 'Guild Hall Charter', nation: 'germany', story: 'Signed by the first free merchant guilds.' },
  { id: 'relic_crown_shard', name: 'Shard of the Shattered Crown', nation: 'kingdom', story: 'A piece of the crown every dynasty fights to restore.' }
];
const RELIC_RUIN_POOL = ['relic_jade_seal', 'relic_crown_shard', 'relic_war_fan', 'relic_spice_drum', 'relic_ford_banner'];
const RELIC_SET_GEMS = 100;
const RUIN_SEC = 3600;

function relicsOf(state: KingdomState): { [id: string]: number } {
  return ((state as any).relics || {}) as { [id: string]: number };
}

function addRelic(state: KingdomState, id: string, now: number): boolean {
  const r = relicsOf(state);
  if (r[id]) return false;
  const next: { [id: string]: number } = {};
  for (const k in r) next[k] = r[k];
  next[id] = now;
  (state as any).relics = next;
  state.might += 200;
  return true;
}

// A nation's set is complete when every relic of that nation is in the Hall.
function relicSets(state: KingdomState): { nation: string; have: number; total: number; complete: boolean; claimed: boolean }[] {
  const r = relicsOf(state);
  const claimed = ((state as any).relicSetsClaimed || []) as string[];
  return VALID_NATIONS.map((n) => {
    const all = RELICS.filter((x) => x.nation === n);
    const have = all.filter((x) => !!r[x.id]).length;
    return { nation: n, have: have, total: all.length, complete: have === all.length, claimed: claimed.indexOf(n) >= 0 };
  });
}

const rpcRelics: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const ruin = (state as any).ruin as { until: number; explored: boolean; seed: number } | undefined;
  let result: any = null;
  if (req.action === 'compass') {
    if (ruin && ruin.until > now && !ruin.explored) throw new Error('Your Ancient Ruin is still waiting to be explored.');
    if (((state.inventory || {})['item_relic_compass'] || 0) < 1) throw new Error('You have no Relic Compass.');
    addItems(state, { item_relic_compass: -1 });
    (state as any).ruin = { until: now + RUIN_SEC, explored: false, seed: now };
    result = { ruin: 'An Ancient Ruin appeared near your castle for 1 hour.' };
  } else if (req.action === 'explore') {
    if (!ruin || ruin.until <= now || ruin.explored) throw new Error('There is no Ancient Ruin to explore. Use a Relic Compass.');
    const missing = RELIC_RUIN_POOL.filter((id) => !relicsOf(state)[id]);
    const found = missing.length ? missing[ruin.seed % missing.length] : '';
    if (found) addRelic(state, found, now);
    state.resources.gold += 3000;
    (state as any).ruin = { until: ruin.until, explored: true, seed: ruin.seed };
    result = { found: found, gold: 3000 };
  } else if (req.action === 'claim_set') {
    const n = String(req.nation || '');
    const s = relicSets(state).filter((x) => x.nation === n)[0];
    if (!s) throw new Error('Choose a Nation.');
    if (!s.complete) throw new Error(`The ${n} set has ${s.have} of ${s.total} relics.`);
    if (s.claimed) throw new Error('That set reward was already claimed.');
    state.resources.gems += RELIC_SET_GEMS;
    (state as any).relicSetsClaimed = (((state as any).relicSetsClaimed || []) as string[]).concat([n]);
    result = { set: n, gems: RELIC_SET_GEMS };
  } else if (req.action !== undefined) {
    throw new Error('Choose compass, explore or claim_set.');
  }
  if (result) {
    logRequest(state, req.requestId, 'relics', { result: result });
    saveKingdom(nk, state.userId, state);
  }
  const r = relicsOf(state);
  const ru = (state as any).ruin;
  return respond(state, {
    result: result,
    hall: {
      relics: RELICS.map((x) => ({ id: x.id, name: x.name, nation: x.nation, story: x.story, owned: !!r[x.id], foundAt: r[x.id] || 0 })),
      owned: RELICS.filter((x) => !!r[x.id]).length, total: RELICS.length, sets: relicSets(state), setGems: RELIC_SET_GEMS,
      ruin: ru && ru.until > now && !ru.explored ? { until: ru.until } : null
    }
  });
};

// ---------------------------------------------------------------- Royal Decrees

interface DecreeDef { id: string; name: string; effect: string }
const DECREES: DecreeDef[] = [
  { id: 'harvest_festival', name: 'Harvest Festival', effect: '+10% Food and Timber production for everyone in the Kingdom' },
  { id: 'martial_law', name: 'Martial Law', effect: '+5% castle garrison defense for everyone in the Kingdom' },
  { id: 'scholarly_era', name: 'Scholarly Era', effect: '+10% research speed for everyone in the Kingdom' }
];
const DECREE_SEC = 24 * 3600;
const DECREE_COOLDOWN_SEC = 72 * 3600;
const DECREE_COLLECTION = 'royal_decrees';

function decreeKey(realm: number): string {
  return realmKey(realm, 'decree');
}

function readDecree(nk: nkruntime.Nakama, realm: number): { id: string; until: number; issuedAt: number; by: string } | null {
  const o = nk.storageRead([{ collection: DECREE_COLLECTION, key: decreeKey(realm), userId: SYSTEM_USER_ID }]);
  return o.length ? (o[0].value as any) : null;
}

// Copied onto the castle when it loads (with the expansion switches), for production, research and defense.
function syncDecree(nk: nkruntime.Nakama, state: KingdomState): void {
  const d = readDecree(nk, realmOfState(state));
  (state as any).decree = d && d.until > nowSeconds() ? { id: d.id, until: d.until } : null;
}

function decreeActive(state: KingdomState, id: string): boolean {
  const d = (state as any).decree as { id: string; until: number } | null;
  return !!d && d.id === id && d.until > nowSeconds();
}

const rpcRoyalDecree: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const cur = readDecree(nk, realm);
  const court = syncCourt(nk, now, realm);
  const isKing = !!court.kingId && court.kingId === state.userId;
  if (req.decree !== undefined) {
    if (!isKing) throw new Error('Only the King issues Royal Decrees.');
    const d = DECREES.filter((x) => x.id === req.decree)[0];
    if (!d) throw new Error('Choose one of the Royal Decrees.');
    if (cur && now - cur.issuedAt < DECREE_COOLDOWN_SEC) throw new Error(`A new decree can be issued ${Math.ceil((cur.issuedAt + DECREE_COOLDOWN_SEC - now) / 3600)} hours from now.`);
    const doc = { id: d.id, until: now + DECREE_SEC, issuedAt: now, by: playerName(state) };
    nk.storageWrite([{ collection: DECREE_COLLECTION, key: decreeKey(realm), userId: SYSTEM_USER_ID, value: doc, version: cur ? undefined : '*', permissionRead: 2, permissionWrite: 0 }]);
    chronicleAdd(nk, realm, { key: `decree_${now}`, kind: 'kingdom', text: `King ${playerName(state)} proclaimed the ${d.name}.` }, now);
    syncDecree(nk, state);
    return respond(state, { decree: doc, decrees: DECREES, isKing: isKing, cooldownUntil: now + DECREE_COOLDOWN_SEC });
  }
  return respond(state, { decree: cur && cur.until > now ? cur : null, decrees: DECREES, isKing: isKing, cooldownUntil: cur ? cur.issuedAt + DECREE_COOLDOWN_SEC : 0 });
};

// ---------------------------------------------------------------- cultural festivals

interface FestivalDef { id: string; nation: NationId; name: string; month: number; from: number; to: number; gift: { [k: string]: number } }

// Default windows (UTC dates). A GM can move a window with gm_festival (e.g. Mid-Autumn follows the lunar calendar).
const FESTIVALS: FestivalDef[] = [
  { id: 'tanabata', nation: 'japan', name: 'Star Festival', month: 7, from: 5, to: 9, gift: { timber: 10000, gold: 2000 } },
  { id: 'merdeka_id', nation: 'indonesia', name: 'Independence Festival', month: 8, from: 15, to: 19, gift: { food: 10000, gold: 2000 } },
  { id: 'merdeka_my', nation: 'malaysia', name: 'National Day Festival', month: 8, from: 28, to: 31, gift: { food: 10000, gold: 2000 } },
  { id: 'mid_autumn', nation: 'china', name: 'Mid-Autumn Festival', month: 9, from: 14, to: 18, gift: { stone: 4000, gold: 2000 } },
  { id: 'harvest_fair', nation: 'germany', name: 'Autumn Harvest Fair', month: 9, from: 21, to: 30, gift: { food: 10000, timber: 5000 } },
  // With the nations4 switch (package 44). The lunar new year moves: a GM sets its window each year.
  { id: 'tet', nation: 'vietnam', name: 'Lunar New Year', month: 2, from: 5, to: 9, gift: { food: 10000, gold: 2000 } },
  { id: 'songkran', nation: 'thailand', name: 'Water Festival', month: 4, from: 13, to: 16, gift: { food: 10000, gold: 2000 } },
  { id: 'may_fair', nation: 'britain', name: 'May Day Fair', month: 4, from: 29, to: 30, gift: { timber: 10000, gold: 2000 } },
  { id: 'hidirellez', nation: 'turkey', name: 'Spring Festival', month: 5, from: 4, to: 7, gift: { food: 10000, gold: 2000 } }
];
const FESTIVAL_COLLECTION = 'festival_windows';

function festivalWindows(nk: nkruntime.Nakama, now: number): { def: FestivalDef; start: number; end: number }[] {
  const o = nk.storageRead([{ collection: FESTIVAL_COLLECTION, key: 'windows', userId: SYSTEM_USER_ID }]);
  const over = (o[0] ? o[0].value : {}) as { [id: string]: { start: number; end: number } };
  const year = new Date(now * 1000).getUTCFullYear();
  const open = nationsOn(readExpansionFlags(nk));
  return FESTIVALS.filter((f) => open.indexOf(f.nation) >= 0).map((f) => over[f.id] && over[f.id].end > now - 366 * 86400
    ? { def: f, start: over[f.id].start, end: over[f.id].end }
    : { def: f, start: Date.UTC(year, f.month - 1, f.from) / 1000, end: Date.UTC(year, f.month - 1, f.to + 1) / 1000 });
}

const rpcFestival: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const day = dailyDayOf(now);
  const claims = ((state as any).festivalClaims || {}) as { [id: string]: number };
  const list = festivalWindows(nk, now).map((w) => ({ id: w.def.id, nation: w.def.nation, name: w.def.name, start: w.start, end: w.end, active: now >= w.start && now < w.end, home: w.def.nation === state.nation, gift: w.def.gift, claimedToday: claims[w.def.id] === day }));
  if (req.claim === undefined) return respond(state, { festivals: list });
  const f = list.filter((x) => x.id === req.claim)[0];
  if (!f) throw new Error('Choose a festival.');
  if (!f.active) throw new Error(`The ${f.name} is not on right now.`);
  if (f.claimedToday) return respond(state, { festivals: list, already: true });
  const mult = f.home ? 2 : 1; // your own Nation's festival gives double
  for (const k in f.gift) (state.resources as any)[k] = ((state.resources as any)[k] || 0) + f.gift[k] * mult;
  const next: { [id: string]: number } = {};
  for (const k in claims) next[k] = claims[k];
  next[f.id] = day;
  (state as any).festivalClaims = next;
  saveKingdom(nk, state.userId, state);
  return respond(state, { festivals: list.map((x) => (x.id === f.id ? shallowWith(x, { claimedToday: true }) : x)), claimed: f.id, multiplier: mult });
};

const rpcGmFestival: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const id = String(req.id || '');
  if (!FESTIVALS.some((f) => f.id === id)) throw new Error('Unknown festival.');
  const start = Math.floor(Number(req.start));
  const end = Math.floor(Number(req.end));
  if (!(end > start) || end - start > 14 * 86400) throw new Error('A festival lasts from 1 hour to 14 days.');
  const o = nk.storageRead([{ collection: FESTIVAL_COLLECTION, key: 'windows', userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  v[id] = { start: start, end: end };
  nk.storageWrite([{ collection: FESTIVAL_COLLECTION, key: 'windows', userId: SYSTEM_USER_ID, value: v, permissionRead: 0, permissionWrite: 0 }]);
  opsAudit(nk, 'gm', gm.userId, 'festival_window', { id: id, start: start, end: end, reason: reason }, nowSeconds());
  return JSON.stringify({ windows: v });
};

// Local dev only: clear the Kingdom's decree (tests), or move a festival's claim day.
const rpcDevPve: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.clearDecree) nk.storageDelete([{ collection: DECREE_COLLECTION, key: decreeKey(realmOfState(state)), userId: SYSTEM_USER_ID }]);
  if (req.trialAttempts !== undefined) { const t = trialOf(state, nowSeconds()); t.attempts = Math.floor(Number(req.trialAttempts)); (state as any).trial = t; }
  if (req.trialBest !== undefined) { const t = trialOf(state, nowSeconds()); t.best = Math.floor(Number(req.trialBest)); (state as any).trial = t; }
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ ok: true });
};
