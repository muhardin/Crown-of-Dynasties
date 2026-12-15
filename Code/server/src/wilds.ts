// Package 59: the wilds (design §16.6 "Distinct Kingdom Biomes", §17 "Minor Tribe Alliances",
// "Neutral Tribe Bidding" and "Tameable World Bosses (Behemoth Lairs)"). Each part has its own GM
// switch, all off by default.
//   Biomes (`biomes`)       every Kingdom has a biome by its number: Archipelago (Monsoon & coastal
//                           ports), Highland (snowy passes & cliffs) or Frontier Oasis (golden valleys &
//                           sandstorms). The biome changes the weather mix and travel times.
//   Tribe warbands          a lord who found a Neutral Tribe can hire its warband once a day; it joins
//   (`mercenaries`)         the next castle attack or war-front strike with extra power.
//   Tribe bidding           in a war-front event with 3 or more Kingdoms (Tri-Realm), lords bid Gold for
//                           the tribes; Gold from the Kingdom in last place counts double. The side with
//                           the highest bid strikes forts with +10%.
//   Behemoth Lairs          the Leviathan and the Volcanic Garuda. A Guild officer calls a 30-minute hunt;
//   (`behemoths`)           the beast is tamed only if 10 or more Guildmates strike it in that hunt. A
//                           tamed beast can be summoned once in a Throne War.

function wildsNum(n: number): string { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

const WILDS_LAIR_PREFIX = 'behemoth_';
const MERC_HIRE_GOLD = 15000;
const MERC_SEC = 2 * 3600;
const MERC_POWER_PER_LEVEL = 600;
const TRIBE_BID_MIN = 1000;
const TRIBE_BID_MAX = 100000;
const TRIBE_BID_PCT = 10;
const LAIR_HUNT_SEC = 30 * 60;
const LAIR_MIN_HUNTERS = 10;
const LAIR_STRIKES_PER_HUNT = 2;
const LAIR_REWARD = { gold: 20000, gems: 30 };
const LEVIATHAN_POINTS = 600;
const GARUDA_POINTS = 300;
const GARUDA_BURN_PCT = 30;

interface BiomeDef { id: string; name: string; rules: string[] }
const BIOMES: { [id: string]: BiomeDef } = {
  archipelago: { id: 'archipelago', name: 'Archipelago', rules: ['Monsoon comes twice as often.', 'Marches by sea are 10% faster (the islanders are sailors).'] },
  highland: { id: 'highland', name: 'Highland', rules: ['Snow mist (fog) comes twice as often; monsoon rarely.', 'Marches over land are 10% slower in the snowy passes, except on a Royal Highway.'] },
  frontier: { id: 'frontier', name: 'Frontier Oasis', rules: ['No monsoon. Sandstorms hide marches like fog.', 'Marches over land are 10% faster across the open valleys.'] }
};

function biomeIdOf(realm: number): string {
  const r = (((Math.floor(realm) || 1) % 3) + 3) % 3;
  return r === 1 ? 'archipelago' : r === 2 ? 'highland' : 'frontier';
}

// Read with the Kingdom's map document (tactics.ts), so the weather knows it.
function biomeForTactics(nk: nkruntime.Nakama, realm: number): string {
  return readExpansionFlags(nk).biomes ? biomeIdOf(realm) : '';
}

// A weather roll (0-9) in a biome; null keeps the normal mix (2 fog, 2 monsoon, 6 clear).
function biomeWeather(biome: string, v: number): 'clear' | 'fog' | 'monsoon' | null {
  if (biome === 'archipelago') return v < 2 ? 'fog' : v < 6 ? 'monsoon' : 'clear';
  if (biome === 'highland') return v < 4 ? 'fog' : v < 5 ? 'monsoon' : 'clear';
  if (biome === 'frontier') return v < 3 ? 'fog' : 'clear';
  return null;
}

function biomeTravel(biome: string, bySea: boolean, onHighway: boolean): { factor: number; note: string } {
  if (biome === 'archipelago' && bySea) return { factor: 0.9, note: 'Archipelago sailors: 10% faster at sea' };
  if (biome === 'highland' && !bySea && !onHighway) return { factor: 1.1, note: 'Highland snow passes: 10% slower' };
  if (biome === 'frontier' && !bySea) return { factor: 0.9, note: 'Open frontier valleys: 10% faster' };
  return { factor: 1, note: '' };
}

function biomeView(realm: number, on: boolean): any {
  if (!on) return null;
  const b = BIOMES[biomeIdOf(realm)];
  return { id: b.id, name: b.name, rules: b.rules };
}

// ---------------------------------------------------------------- tribe warbands

interface TribeSquad { tribeId: string; name: string; power: number; until: number }

function squadOf(state: KingdomState, now: number): TribeSquad | null {
  const s = (state as any).tribeSquad as TribeSquad | undefined;
  return s && s.until > now ? s : null;
}

// Taken by the next castle attack or war-front strike.
function useTribeSquad(state: KingdomState, now: number): TribeSquad | null {
  if (!expansionOn(state, 'mercenaries')) return null;
  const s = squadOf(state, now);
  if (!s) return null;
  delete (state as any).tribeSquad;
  return s;
}

function tribeAllianceView(state: KingdomState, now: number): any {
  const found = ((state as any).tribesFound || {}) as { [id: string]: number };
  const level = state.buildings.castle.level;
  const day = dailyDayOf(now);
  const s = squadOf(state, now);
  return {
    on: expansionOn(state, 'mercenaries'),
    hireGold: MERC_HIRE_GOLD,
    squadPower: level * MERC_POWER_PER_LEVEL,
    hiredToday: (state as any).tribeHireDay === day,
    squad: s ? { tribeId: s.tribeId, name: s.name, power: s.power, until: s.until } : null,
    tribes: tribesOf(realmOfState(state)).filter((t) => !!found[t.id]).map((t) => ({ id: t.id, name: t.name, kind: t.kind })),
    rules: [
      `Hire the warband of a tribe your scouts found: ${wildsNum(MERC_HIRE_GOLD)} Gold, once a day.`,
      `It waits 2 hours and joins your next castle attack or war-front strike with ${MERC_POWER_PER_LEVEL} power per castle level.`,
      `In a war with 3 or more Kingdoms, bid Gold for the tribes in the War Front: the side with the highest bid strikes forts with +${TRIBE_BID_PCT}%. Gold from the Kingdom in last place counts double.`
    ]
  };
}

const rpcTribeAlliance: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  if (!req.hire) return respond(state, { alliance: tribeAllianceView(state, now) });
  if (!expansionOn(state, 'mercenaries')) throw new Error('Tribe warbands open later in this Kingdom.');
  const found = ((state as any).tribesFound || {}) as { [id: string]: number };
  const tribe = tribesOf(realmOfState(state)).filter((t) => t.id === String(req.hire))[0];
  if (!tribe || !found[tribe.id]) throw new Error('Your scouts have not found that tribe yet.');
  const day = dailyDayOf(now);
  if ((state as any).tribeHireDay === day) throw new Error('You hired a warband today already. The tribes answer again tomorrow.');
  if (squadOf(state, now)) throw new Error('A warband already waits at your castle.');
  if (state.resources.gold < MERC_HIRE_GOLD) throw new Error(`A warband costs ${wildsNum(MERC_HIRE_GOLD)} Gold.`);
  state.resources.gold -= MERC_HIRE_GOLD;
  econLog(state, 'gold', -MERC_HIRE_GOLD, `tribe_warband:${tribe.id}`, now);
  const squad: TribeSquad = { tribeId: tribe.id, name: `${tribe.name} warband`, power: state.buildings.castle.level * MERC_POWER_PER_LEVEL, until: now + MERC_SEC };
  (state as any).tribeSquad = squad;
  (state as any).tribeHireDay = day;
  const result = { hired: squad, alliance: tribeAllianceView(state, now) };
  logRequest(state, req.requestId, 'tribe_alliance', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, result);
};

// ---------------------------------------------------------------- tribe bidding (war front)

function tribeLastSide(ev: FrontEvent): string {
  if (ev.sides.length < 3) return '';
  const min = Math.min.apply(null, ev.sides.map((s) => s.score));
  const last = ev.sides.filter((s) => s.score === min);
  return last.length === 1 ? last[0].id : '';
}

function tribeHolder(ev: FrontEvent): string {
  const bids = ((ev as any).tribeBids || {}) as { [side: string]: number };
  let best = '', top = 0, tie = false;
  for (const k in bids) {
    if (bids[k] > top) { best = k; top = bids[k]; tie = false; } else if (bids[k] === top && top > 0) tie = true;
  }
  return tie ? '' : best;
}

function tribalFactor(nk: nkruntime.Nakama, ev: FrontEvent, side: string): number {
  if (ev.sides.length < 3 || !(ev as any).tribeBids) return 1;
  if (tribeHolder(ev) !== side) return 1;
  if (!readExpansionFlags(nk).mercenaries) return 1;
  return 1 + TRIBE_BID_PCT / 100;
}

function tribeBidView(ev: FrontEvent, state: KingdomState): any {
  if (ev.sides.length < 3 || !expansionOn(state, 'mercenaries')) return null;
  const bids = ((ev as any).tribeBids || {}) as { [side: string]: number };
  const holder = tribeHolder(ev);
  const last = tribeLastSide(ev);
  return {
    holder: holder ? (frontSide(ev, holder) || { name: '' }).name : '',
    last: last ? (frontSide(ev, last) || { name: '' }).name : '',
    bids: ev.sides.map((s) => ({ side: s.name, bid: bids[s.id] || 0 })),
    min: TRIBE_BID_MIN, max: TRIBE_BID_MAX, percent: TRIBE_BID_PCT
  };
}

const rpcFrontTribeBid: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withFront(ctx, nk, payload, (state, ev, req, now) => {
    if (!expansionOn(state, 'mercenaries')) throw new Error('The tribes do not take sides in this Kingdom yet.');
    if (ev.sides.length < 3) throw new Error('The tribes take sides only in a war of three or more Kingdoms.');
    if (ev.settled || now >= ev.battleEndAt) throw new Error('The war is over.');
    const m = ev.members[state.userId];
    if (!m) throw new Error('Join the event first.');
    const reqs = ((ev as any).tribeBidReqs || []) as string[];
    const reqId = String(req.requestId || '');
    if (reqId && reqs.indexOf(reqId) >= 0) return { already: true, tribes: tribeBidView(ev, state) };
    const gold = Math.floor(Number(req.gold || 0));
    if (!(gold >= TRIBE_BID_MIN && gold <= TRIBE_BID_MAX)) throw new Error(`Bid between ${wildsNum(TRIBE_BID_MIN)} and ${wildsNum(TRIBE_BID_MAX)} Gold.`);
    if (state.resources.gold < gold) throw new Error('You do not have that much Gold.');
    state.resources.gold -= gold;
    econLog(state, 'gold', -gold, `tribe_bid:${ev.id}`, now);
    const double = tribeLastSide(ev) === m.side;
    const bids = shallowWith(((ev as any).tribeBids || {}), {});
    bids[m.side] = (bids[m.side] || 0) + gold * (double ? 2 : 1);
    (ev as any).tribeBids = bids;
    if (reqId) (ev as any).tribeBidReqs = reqs.concat([reqId]).slice(-200);
    const before = (ev as any).tribeHolderLogged || '';
    const holder = tribeHolder(ev);
    if (holder && holder !== before) {
      frontLog(ev, now, `The tribes now fight for ${(frontSide(ev, holder) || { name: holder }).name} (+${TRIBE_BID_PCT}% on fort strikes).`);
      (ev as any).tribeHolderLogged = holder;
    }
    return { bid: gold, counted: gold * (double ? 2 : 1), doubled: double, tribes: tribeBidView(ev, state) };
  });
};

// ---------------------------------------------------------------- Behemoth Lairs

interface BehemothDef { id: string; name: string; dx: number; dy: number; hp: number; summon: string }
const BEHEMOTHS: BehemothDef[] = [
  { id: 'leviathan', name: 'Leviathan', dx: 210, dy: -160, hp: 6000000, summon: `Tidal Surge: +${LEVIATHAN_POINTS} Throne War points for your Guild at once.` },
  { id: 'volcanic_garuda', name: 'Volcanic Garuda', dx: -200, dy: 190, hp: 6000000, summon: `Firestorm: the other Guild's Wonder garrison loses ${GARUDA_BURN_PCT}% of its power and your Guild gains ${GARUDA_POINTS} points.` }
];

interface LairState { hp: number; maxHp: number; huntUntil: number; calledBy: string; hunters: { [userId: string]: { name: string; dmg: number; strikes: number } }; tamedAt: number; rewardees: string[]; claimed: string[]; summonedIn: string }
interface LairDoc { lairs: { [id: string]: LairState } }

function lairDef(id: string): BehemothDef | null {
  return BEHEMOTHS.filter((b) => b.id === id)[0] || null;
}

function readLairs(nk: nkruntime.Nakama, guildId: string): { doc: LairDoc; version: string } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: WILDS_LAIR_PREFIX + guildId, userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { doc: { lairs: v.lairs || {} }, version: o[0] ? o[0].version : '*' };
}

function writeLairs(nk: nkruntime.Nakama, guildId: string, doc: LairDoc, version: string): void {
  try {
    nk.storageWrite([{ collection: EVENTS_COLLECTION, key: WILDS_LAIR_PREFIX + guildId, userId: SYSTEM_USER_ID, value: doc, version: version, permissionRead: 0, permissionWrite: 0 }]);
  } catch (_e) {
    throw new Error('Your Guild\'s hunt changed while you were sending this. Retry with the same requestId.');
  }
}

function lairOf(doc: LairDoc, def: BehemothDef, now: number): LairState {
  const cur = doc.lairs[def.id];
  const fresh: LairState = { hp: def.hp, maxHp: def.hp, huntUntil: 0, calledBy: '', hunters: {}, tamedAt: 0, rewardees: (cur && cur.rewardees) || [], claimed: (cur && cur.claimed) || [], summonedIn: (cur && cur.summonedIn) || '' };
  if (!cur) return fresh;
  // A hunt that ran out before the beast was tamed starts again from full health.
  if (!cur.tamedAt && cur.huntUntil && cur.huntUntil <= now) return fresh;
  return cur;
}

function lairPoint(def: BehemothDef): MapPoint {
  return { x: MAP_CENTER + def.dx, y: MAP_CENTER + def.dy };
}

function lairsMapView(state: KingdomState): any[] {
  if (!expansionOn(state, 'behemoths')) return [];
  return BEHEMOTHS.map((b) => { const p = lairPoint(b); return { id: b.id, name: b.name, x: p.x, y: p.y }; });
}

function behemothView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const on = expansionOn(state, 'behemoths');
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  const doc = g ? readLairs(nk, g.id).doc : { lairs: {} };
  return {
    on: on,
    guild: g ? { tag: g.tag, name: g.name } : null,
    minHunters: LAIR_MIN_HUNTERS, huntSec: LAIR_HUNT_SEC, strikesPerHunt: LAIR_STRIKES_PER_HUNT,
    lairs: BEHEMOTHS.map((b) => {
      const l = lairOf(doc, b, now);
      const me = l.hunters[state.userId];
      const p = lairPoint(b);
      return {
        id: b.id, name: b.name, x: p.x, y: p.y, hp: l.hp, maxHp: l.maxHp, huntUntil: l.huntUntil > now ? l.huntUntil : 0,
        hunters: Object.keys(l.hunters).length, strikesLeft: LAIR_STRIKES_PER_HUNT - (me ? me.strikes : 0),
        tamed: !!l.tamedAt, summon: b.summon,
        reward: l.rewardees.indexOf(state.userId) >= 0 && l.claimed.indexOf(state.userId) < 0 ? `${wildsNum(LAIR_REWARD.gold)} Gold and ${LAIR_REWARD.gems} Gems` : '',
        ranking: Object.keys(l.hunters).map((k) => ({ name: l.hunters[k].name, damage: l.hunters[k].dmg })).sort((a, c) => c.damage - a.damage).slice(0, 10)
      };
    }),
    rules: [
      'A Guild officer calls a 30-minute hunt. Every Guildmate can strike twice in a hunt.',
      `The beast is tamed only when it falls with ${LAIR_MIN_HUNTERS} or more Guildmates in the hunt; with fewer it holds on at the last breath.`,
      'A hunt that runs out starts again from full health next time.',
      `Every hunter of a tamed beast claims ${wildsNum(LAIR_REWARD.gold)} Gold and ${LAIR_REWARD.gems} Gems. A Guild officer can summon the tamed beast once in a Throne War.`
    ]
  };
}

const rpcBehemoth: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const act = req.call ? 'call' : req.attack ? 'attack' : req.claim ? 'claim' : '';
  if (!act) return respond(state, { behemoth: behemothView(nk, state, now) });
  if (!expansionOn(state, 'behemoths')) throw new Error('The Behemoth Lairs open later in this Kingdom.');
  const { g, me } = requireGuild(nk, state);
  const def = lairDef(String(req.call || req.attack || req.claim));
  if (!def) throw new Error('Choose the Leviathan or the Volcanic Garuda.');
  const r = readLairs(nk, g.id);
  const lair = lairOf(r.doc, def, now);
  let result: any = {};
  if (act === 'call') {
    requirePerm(me, 'start_citadel', 'call a Behemoth hunt');
    if (lair.tamedAt && !lair.summonedIn) throw new Error(`Your Guild has tamed the ${def.name}. Summon it in a Throne War first.`);
    if (lair.huntUntil > now) throw new Error('A hunt is already on.');
    const next: LairState = { hp: def.hp, maxHp: def.hp, huntUntil: now + LAIR_HUNT_SEC, calledBy: playerName(state), hunters: {}, tamedAt: 0, rewardees: lair.rewardees, claimed: lair.claimed, summonedIn: '' };
    r.doc.lairs[def.id] = next;
    result = { called: def.id, huntUntil: next.huntUntil };
  } else if (act === 'attack') {
    if (lair.tamedAt) throw new Error(`Your Guild has already tamed the ${def.name}.`);
    if (!(lair.huntUntil > now)) throw new Error('No hunt is on. A Guild officer calls one.');
    const prev = lair.hunters[state.userId];
    if (prev && prev.strikes >= LAIR_STRIKES_PER_HUNT) throw new Error(`You struck ${LAIR_STRIKES_PER_HUNT} times in this hunt.`);
    const s = strikeWith(state, parseMix(req.troops), now, def.name);
    let dmg = Math.min(lair.hp, s.power);
    const hunters = shallowWith(lair.hunters, {});
    hunters[state.userId] = { name: playerName(state), dmg: (prev ? prev.dmg : 0) + dmg, strikes: (prev ? prev.strikes : 0) + 1 };
    const count = Object.keys(hunters).length;
    let tamed = false;
    let held = false;
    if (lair.hp - dmg <= 0) {
      if (count >= LAIR_MIN_HUNTERS) tamed = true;
      else { dmg = Math.max(0, lair.hp - 1); held = true; hunters[state.userId].dmg = (prev ? prev.dmg : 0) + dmg; }
    }
    const next: LairState = shallowWith(lair, { hp: tamed ? 0 : lair.hp - dmg, hunters: hunters }) as LairState;
    if (tamed) {
      next.tamedAt = now;
      next.huntUntil = 0;
      next.rewardees = Object.keys(hunters);
      next.claimed = [];
      next.summonedIn = '';
      chronicleAdd(nk, realmOfState(state), { key: `behemoth_${g.id}_${def.id}_${now}`, kind: 'guild', guildId: g.id, text: `[${g.tag}] ${g.name} tamed the ${def.name} with ${count} hunters.` }, now);
    }
    r.doc.lairs[def.id] = next;
    const gold = 200 * Math.ceil(dmg / 1000);
    state.resources.gold += gold;
    result = { damage: dmg, gold: gold, wounded: totalTroops(s.wounded), hunters: count, tamed: tamed,
      note: held ? `The ${def.name} holds on at the last breath: ${count} of ${LAIR_MIN_HUNTERS} hunters so far.` : tamed ? `The ${def.name} is tamed!` : '' };
  } else {
    if (lair.rewardees.indexOf(state.userId) < 0) throw new Error(`You did not hunt the ${def.name} when it was tamed.`);
    if (lair.claimed.indexOf(state.userId) >= 0) throw new Error('You claimed this reward already.');
    r.doc.lairs[def.id] = shallowWith(lair, { claimed: lair.claimed.concat([state.userId]) }) as LairState;
    state.resources.gold += LAIR_REWARD.gold;
    state.resources.gems += LAIR_REWARD.gems;
    econLog(state, 'gems', LAIR_REWARD.gems, `behemoth:${def.id}`, now);
    result = { claimed: { gold: LAIR_REWARD.gold, gems: LAIR_REWARD.gems } };
  }
  writeLairs(nk, g.id, r.doc, r.version);
  result.behemoth = behemothView(nk, state, now);
  logRequest(state, req.requestId, 'behemoth', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, result);
};

// A tamed beast enters the Throne War once.
const rpcBehemothSummon: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withWar(ctx, nk, payload, (state, war, req, now) => {
    if (!expansionOn(state, 'behemoths')) throw new Error('The Behemoth Lairs open later in this Kingdom.');
    if (warPhase(war, now) !== 'battle') throw new Error('A Behemoth can be summoned while the Throne War battle is on.');
    const { g, me } = requireGuild(nk, state);
    requirePerm(me, 'start_citadel', 'summon a Behemoth');
    const mine = warGuild(war, g.id);
    if (!mine) throw new Error('Only a Guild registered for this Throne War can summon a Behemoth.');
    const def = lairDef(String(req.lairId || ''));
    if (!def) throw new Error('Choose the Leviathan or the Volcanic Garuda.');
    const used = ((war as any).behemoths || {}) as { [guildId: string]: string };
    if (used[g.id]) throw new Error('Your Guild has summoned a Behemoth in this war already.');
    const r = readLairs(nk, g.id);
    const lair = lairOf(r.doc, def, now);
    if (!lair.tamedAt || lair.summonedIn) throw new Error(`Your Guild has no tamed ${def.name}.`);
    accrue(war, now);
    let text = '';
    if (def.id === 'leviathan') {
      war.guilds = war.guilds.map((x) => (x.guildId === g.id ? shallowWith(x, { score: x.score + LEVIATHAN_POINTS }) : x));
      text = `[${g.tag}] summoned the Leviathan: a Tidal Surge gives +${LEVIATHAN_POINTS} points.`;
    } else {
      const burnt = war.holderGuildId && war.holderGuildId !== g.id;
      if (burnt) war.garrison = war.garrison.map((t) => shallowWith(t, { power: Math.round(t.power * (1 - GARUDA_BURN_PCT / 100)) }));
      war.guilds = war.guilds.map((x) => (x.guildId === g.id ? shallowWith(x, { score: x.score + GARUDA_POINTS }) : x));
      text = `[${g.tag}] summoned the Volcanic Garuda: a Firestorm${burnt ? ` burns the Wonder garrison (-${GARUDA_BURN_PCT}% power) and` : ''} gives +${GARUDA_POINTS} points.`;
    }
    r.doc.lairs[def.id] = shallowWith(lair, { summonedIn: war.id, tamedAt: 0 }) as LairState;
    writeLairs(nk, g.id, r.doc, r.version);
    const next = shallowWith(used, {});
    next[g.id] = def.id;
    (war as any).behemoths = next;
    warLog(war, now, text);
    return { summoned: def.id, text: text };
  });
};

// Dev only: add hunters to the running hunt so a test needs no ten accounts.
const rpcDevBehemoth: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const { g } = requireGuild(nk, state);
  const def = lairDef(String(req.lairId || 'leviathan'));
  if (!def) throw new Error('Unknown lair.');
  const now = nowSeconds();
  const r = readLairs(nk, g.id);
  const lair = lairOf(r.doc, def, now);
  const hunters = shallowWith(lair.hunters, {});
  for (let i = 0; i < Math.min(20, Number(req.addHunters || 0)); i++) hunters[`dev_hunter_${i}`] = { name: `Hunter ${i + 1}`, dmg: 1, strikes: 1 };
  const patch: any = { hunters: hunters };
  if (req.hp !== undefined) patch.hp = Math.max(1, Math.floor(Number(req.hp)));
  if (req.endHunt) patch.huntUntil = now - 1;
  r.doc.lairs[def.id] = shallowWith(lair, patch) as LairState;
  writeLairs(nk, g.id, r.doc, r.version);
  return JSON.stringify({ hunters: Object.keys(hunters).length, hp: r.doc.lairs[def.id].hp });
};
