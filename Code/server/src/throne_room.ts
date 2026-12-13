// Package 43: the Living Throne Room. Each castle shows up to five of its heroes round the war
// table and up to three relics on stands. Guildmates can visit and pay their respects once a day;
// both sides get a little Gold. It gives no battle power.

const THRONE_HEROES = 5;
const THRONE_RELICS = 3;
const THRONE_RESPECT_GOLD = 500;
const THRONE_RESPECT_MAX = 10; // respects that pay the host each day

interface ThroneRoomState { heroes: string[]; relics: string[]; day: number; respects: number; total: number; paid: string[] }

function throneRoomOf(state: KingdomState, now: number): ThroneRoomState {
  const t = ((state as any).throneRoom || {}) as ThroneRoomState;
  const day = dailyDayOf(now);
  const same = t.day === day;
  return { heroes: (t.heroes || []).slice(), relics: (t.relics || []).slice(), day: day, respects: same ? t.respects || 0 : 0, total: t.total || 0, paid: same ? (t.paid || []).slice() : [] };
}

function throneRoomView(state: KingdomState, now: number, mine: boolean): any {
  const t = throneRoomOf(state, now);
  const owned = state.unlockedHeroes.slice().sort((a, b) => b.level * 10 + (b.stars || 1) - (a.level * 10 + (a.stars || 1)));
  const picked = t.heroes.filter((id) => !!ownedHero(state, id));
  const ids = picked.length ? picked : owned.slice(0, THRONE_HEROES).map((h) => h.heroId);
  const have = relicsOf(state);
  const relicIds = t.relics.filter((id) => !!have[id]);
  const shown = relicIds.length ? relicIds : RELICS.filter((r) => !!have[r.id]).slice(0, THRONE_RELICS).map((r) => r.id);
  const hero = (id: string) => {
    const d = heroDef(id) as HeroDefinition;
    const h = ownedHero(state, id) as OwnedHero;
    return { id: id, name: d.name, title: d.title, nation: d.nation, role: d.role, quote: d.quote, level: h.level, stars: h.stars || 1, awakened: heroAwakened(h), might: heroMight(d, h) };
  };
  const relic = (id: string) => {
    const r = RELICS.filter((x) => x.id === id)[0];
    return { id: r.id, name: r.name, nation: r.nation, story: r.story };
  };
  return {
    owner: playerName(state), userId: state.userId, nation: state.nation, castle: state.buildings.castle.level, might: state.might, mine: mine,
    heroes: ids.map(hero), relics: shown.map(relic), heroSeats: THRONE_HEROES, relicStands: THRONE_RELICS,
    respectsToday: t.respects, respectsTotal: t.total, respectGold: THRONE_RESPECT_GOLD,
    allHeroes: mine ? owned.map((h) => ({ id: h.heroId, name: (heroDef(h.heroId) as HeroDefinition).name, shown: ids.indexOf(h.heroId) >= 0 })) : [],
    allRelics: mine ? RELICS.filter((r) => !!have[r.id]).map((r) => ({ id: r.id, name: r.name, shown: shown.indexOf(r.id) >= 0 })) : []
  };
}

function throneList(v: any, max: number, ok: (id: string) => boolean, what: string): string[] {
  if (Object.prototype.toString.call(v) !== '[object Array]') throw new Error(`Choose the ${what} to show.`);
  const out: string[] = [];
  for (let i = 0; i < v.length; i++) {
    const id = String(v[i]);
    if (out.indexOf(id) >= 0) continue;
    if (!ok(id)) throw new Error(`You can only show ${what} you own.`);
    out.push(id);
  }
  if (out.length > max) throw new Error(`Show up to ${max} ${what}.`);
  return out;
}

// { } my room | { heroes: [...], relics: [...] } arrange it | { userId } visit a Guildmate
const rpcThroneRoom: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const other = String(req.userId || '');
  if (other && other !== state.userId) {
    const host = throneHost(nk, state, other);
    const view = throneRoomView(host, now, false);
    view.canRespect = throneRoomOf(state, now).paid.indexOf(other) < 0;
    return respond(state, { room: view });
  }
  if (req.heroes !== undefined || req.relics !== undefined) {
    const t = throneRoomOf(state, now);
    const have = relicsOf(state);
    if (req.heroes !== undefined) t.heroes = throneList(req.heroes, THRONE_HEROES, (id) => !!ownedHero(state, id), 'heroes');
    if (req.relics !== undefined) t.relics = throneList(req.relics, THRONE_RELICS, (id) => !!have[id], 'relics');
    (state as any).throneRoom = t;
    saveKingdom(nk, state.userId, state);
  }
  return respond(state, { room: throneRoomView(state, now, true) });
};

function throneHost(nk: nkruntime.Nakama, state: KingdomState, userId: string): KingdomState {
  if (!state.guildId) throw new Error('Join a Guild to visit throne rooms.');
  const host = loadKingdom(nk, userId);
  const g = loadGuild(nk, state.guildId);
  if (!host || !g || !memberOf(g, userId)) throw new Error('You can visit the throne rooms of your Guildmates.');
  return host;
}

const rpcThroneRespect: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const req = parsePayload(payload);
  const other = String(req.userId || '');
  for (let attempt = 0; attempt < 5; attempt++) {
    const state = requireKingdom(ctx, nk);
    const now = nowSeconds();
    if (!other || other === state.userId) throw new Error('Visit a Guildmate to pay your respects.');
    const host = throneHost(nk, state, other);
    const me = throneRoomOf(state, now);
    if (me.paid.indexOf(other) >= 0) throw new Error('You already paid your respects here today.');
    const ht = throneRoomOf(host, now);
    const hostPaid = ht.respects < THRONE_RESPECT_MAX;
    ht.respects++;
    ht.total++;
    if (hostPaid) host.resources.gold += THRONE_RESPECT_GOLD;
    (host as any).throneRoom = ht;
    if (me.paid.length < THRONE_RESPECT_MAX) state.resources.gold += THRONE_RESPECT_GOLD;
    me.paid.push(other);
    (state as any).throneRoom = me;
    try {
      nk.storageWrite([kingdomWrite(state), kingdomWrite(host)]);
    } catch (e) {
      continue; // either castle changed meanwhile
    }
    const view = throneRoomView(host, now, false);
    view.canRespect = false;
    return respond(state, { room: view, gold: me.paid.length <= THRONE_RESPECT_MAX ? THRONE_RESPECT_GOLD : 0 });
  }
  throw new Error('The castle is busy. Please try again.');
};
