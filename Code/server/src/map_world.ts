// Package 42, second set (design §16.6): Royal Highways, capturable Buff Shrines and Neutral Tribes.
//   Highways: the roads between the passes of Ring 2 and Ring 1 and on to the Wonder. The part of a
//     route that runs on them is 30% faster (any march, caravans included).
//   Shrines: the Shrine of Wisdom (+10% research speed) and the Shrine of Valor (+5% attack power)
//     stand between the walls. A Guild takes one by striking it with more power than its guard (the
//     shrine's spirits at first, then the holder's winning strike) and holds it for 8 hours.
//   Neutral Tribes: six villages per Kingdom, hidden until a player's scouts find them. Each village
//     gives its finder once: Tech (research notes, Speedups), Troops (Infantry) or Lore (Gold); see TRIBE_GIFT.
// Repairable bridges, harbours and sea routes are in map_water.ts.

const HIGHWAY_SPEED = 1.3;
const SHRINE_SEC = 8 * 3600;
// Balance pass (2026-12-14): 20,000 was about 670 Tier 1 troops, so any Guild took a shrine in its first
// days. A Guild-wide buff between the walls should need a strong member: 150,000, one and a half times
// the strongest monster (100,000).
const SHRINE_SPIRITS = 150000;
// Neutral Tribe gifts (balance pass, 2026-12-14). Finding a village takes several 1,000-Food searches and
// happens once per village, but the gifts were worth about 15 minutes of play (300 Infantry is 15
// minutes of training since training became 3 s a troop). Each is now worth about an hour.
const TRIBE_GIFT = { speedups15m: 4, speedups60m: 1, infantry: 1200, gold: 10000 };
const TRIBE_FIND_RADIUS = 20;
const TRIBE_SCOUT_FOOD = 1000;
const TRIBE_SCOUTS_PER_DAY = 10;

interface ShrineDef { id: string; name: string; effect: string; angle: number }
const SHRINES: ShrineDef[] = [
  { id: 'shrine_wisdom', name: 'Shrine of Wisdom', effect: '+10% research speed for the holding Guild', angle: 22.5 },
  { id: 'shrine_valor', name: 'Shrine of Valor', effect: '+5% attack power for the holding Guild', angle: 202.5 }
];
const SHRINE_RADIUS = 135;

function shrinePoint(d: ShrineDef): MapPoint {
  const a = (d.angle * Math.PI) / 180;
  return { x: round1(MAP_CENTER + SHRINE_RADIUS * Math.cos(a)), y: round1(MAP_CENTER + SHRINE_RADIUS * Math.sin(a)) };
}

// ---------------------------------------------------------------- highways

function onHighwayPoint(p: MapPoint): boolean {
  if (distance(p, { x: MAP_CENTER, y: MAP_CENTER }) <= RING_RADII[0]) return true; // the Wonder
  return passPoints().some((q) => Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5);
}

// Travel factor from highways: the road part of the route counts 1/1.3 of its length.
function highwayFactor(path: MapPoint[]): { factor: number; roadPercent: number } {
  let total = 0, road = 0;
  for (let i = 1; i < path.length; i++) {
    const d = distance(path[i - 1], path[i]);
    total += d;
    if (onHighwayPoint(path[i - 1]) && onHighwayPoint(path[i])) road += d;
  }
  if (total <= 0 || road <= 0) return { factor: 1, roadPercent: 0 };
  return { factor: (total - road + road / HIGHWAY_SPEED) / total, roadPercent: Math.round((100 * road) / total) };
}

// ---------------------------------------------------------------- shrines

type ShrineHold = { guildId: string; tag: string; guard: number; until: number; by: string };

function liveShrines(doc: TacticsDoc, now: number): { [id: string]: ShrineHold } {
  const out: { [id: string]: ShrineHold } = {};
  const s = (doc.shrines || {}) as { [id: string]: ShrineHold };
  for (const k in s) if (s[k].until > now) out[k] = s[k];
  return out;
}

// Copied onto the castle when it loads (with the expansion switches), like the King's decree.
function syncShrines(nk: nkruntime.Nakama, state: KingdomState): void {
  const now = nowSeconds();
  const doc = readTactics(nk, realmOfState(state)).doc;
  const lantern = state.guildId ? (doc.lanterns || {})[state.guildId] : null;
  (state as any).lanternUntil = lantern && lantern.until > now ? lantern.until : 0; // items_final.ts
  const held = liveShrines(doc, now);
  const mine: { [id: string]: number } = {};
  for (const k in held) if (state.guildId && held[k].guildId === state.guildId) mine[k] = held[k].until;
  (state as any).shrineBuffs = mine;
}

function shrineActive(state: KingdomState, id: string): boolean {
  const b = ((state as any).shrineBuffs || {}) as { [id: string]: number };
  return (b[id] || 0) > nowSeconds();
}

function shrinesView(doc: TacticsDoc, state: KingdomState, now: number): any[] {
  const held = liveShrines(doc, now);
  return SHRINES.map((d) => {
    const h = held[d.id];
    const p = shrinePoint(d);
    return { id: d.id, name: d.name, effect: d.effect, x: p.x, y: p.y, tag: h ? h.tag : '', mine: !!(h && state.guildId && h.guildId === state.guildId), until: h ? h.until : 0, guard: h ? h.guard : SHRINE_SPIRITS };
  });
}

const rpcShrine: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  if (!req.shrineId) return respond(state, { shrines: shrinesView(t.doc, state, now) });
  const d = SHRINES.filter((x) => x.id === req.shrineId)[0];
  if (!d) throw new Error('Choose one of the shrines.');
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  if (!g) throw new Error('Join a Guild to take a shrine.');
  const held = liveShrines(t.doc, now)[d.id];
  if (held && held.guildId === g.id) throw new Error(`Your Guild already holds the ${d.name}.`);
  const guard = held ? held.guard : SHRINE_SPIRITS;
  const s = strikeWith(state, parseMix(req.troops), now, d.name);
  let result: any;
  if (s.power > guard) {
    t.doc.shrines = shallowWith(liveShrines(t.doc, now), { [d.id]: { guildId: g.id, tag: g.tag, guard: s.power, until: now + SHRINE_SEC, by: playerName(state) } }) as any;
    chronicleAdd(nk, realm, { key: `shrine_${d.id}_${now}`, kind: 'kingdom', text: `[${g.tag}] took the ${d.name}${held ? ` from [${held.tag}]` : ''}.` }, now);
    result = { taken: true, power: s.power, guard: guard, until: now + SHRINE_SEC };
  } else result = { taken: false, power: s.power, guard: guard };
  writeTactics(nk, realm, t.doc, t.version);
  syncShrines(nk, state);
  logRequest(state, req.requestId, 'shrine', { result: result });
  saveKingdom(nk, state.userId, state);
  return respond(state, { result: result, shrines: shrinesView(t.doc, state, now) });
};

// ---------------------------------------------------------------- neutral tribes

interface TribeDef { id: string; name: string; kind: 'tech' | 'troops' | 'lore'; x: number; y: number; lore: string }
const TRIBE_NAMES = ['Reed Weavers', 'Salt Riders', 'Cloud Terrace Folk', 'Amber Hunters', 'Lantern Keepers', 'Stone Singers'];
const TRIBE_LORE = [
  'They remember a king who traded his crown for a season of rain.',
  'Their riders carry salt to every court and swear to none.',
  'They farm the hills in steps and count the years by harvests.',
  'Their hunters read the forest the way scholars read scrolls.',
  'They keep a lamp burning for every traveller lost on the road.',
  'They sing to the quarry before they cut, so the mountain forgives them.'
];
const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];

function tribesOf(realm: number): TribeDef[] {
  const out: TribeDef[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i * 60 + (hash4(realm, i, 42, 9) % 40)) * Math.PI / 180;
    const r = 210 + (hash4(realm, i, 7, 3) % 60);
    out.push({ id: `tribe_${i}`, name: TRIBE_NAMES[i], kind: (['tech', 'troops', 'lore'] as const)[i % 3], x: Math.round(MAP_CENTER + r * Math.cos(angle)), y: Math.round(MAP_CENTER + r * Math.sin(angle)), lore: TRIBE_LORE[i] });
  }
  return out;
}

function compassOf(p: MapPoint): string {
  const a = Math.atan2(p.y - MAP_CENTER, p.x - MAP_CENTER) * 180 / Math.PI;
  return COMPASS[Math.round(((a + 360) % 360) / 45) % 8];
}

function tribesView(state: KingdomState): any {
  const found = ((state as any).tribesFound || {}) as { [id: string]: number };
  const all = tribesOf(realmOfState(state));
  return {
    found: all.filter((t) => found[t.id]).map((t) => ({ id: t.id, name: t.name, kind: t.kind, x: t.x, y: t.y, lore: t.lore, at: found[t.id] })),
    rumors: all.filter((t) => !found[t.id]).map((t) => `A village hides in the ${compassOf(t)} of the Kingdom, beyond the outer wall.`),
    total: all.length
  };
}

const rpcTribeScout: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const day = dailyDayOf(now);
  const used = (state as any).tribeScoutDay === day ? Number((state as any).tribeScouts || 0) : 0;
  if (req.x === undefined) return respond(state, { tribes: tribesView(state), scoutsLeft: TRIBE_SCOUTS_PER_DAY - used, scoutFood: TRIBE_SCOUT_FOOD });
  const p = { x: Math.floor(Number(req.x)), y: Math.floor(Number(req.y)) };
  if (!isFinite(p.x) || !isFinite(p.y) || p.x < 0 || p.y < 0 || p.x >= MAP_W || p.y >= MAP_W) throw new Error('Choose a spot on the map to scout.');
  if (used >= TRIBE_SCOUTS_PER_DAY) throw new Error(`Your scouts are out of the field until tomorrow (${TRIBE_SCOUTS_PER_DAY} searches a day).`);
  if (state.resources.food < TRIBE_SCOUT_FOOD) throw new Error(`A search costs ${TRIBE_SCOUT_FOOD.toLocaleString()} Food.`);
  state.resources.food -= TRIBE_SCOUT_FOOD;
  (state as any).tribeScoutDay = day;
  (state as any).tribeScouts = used + 1;
  const found = ((state as any).tribesFound || {}) as { [id: string]: number };
  const near = tribesOf(realmOfState(state)).filter((t) => !found[t.id] && distance(p, t) <= TRIBE_FIND_RADIUS)[0];
  let result: any = { found: null };
  if (near) {
    found[near.id] = now;
    (state as any).tribesFound = found;
    let gift = '';
    if (near.kind === 'tech') { addItems(state, { item_speedup_15m: TRIBE_GIFT.speedups15m, item_speedup_60m: TRIBE_GIFT.speedups60m }); gift = `${TRIBE_GIFT.speedups15m} Speedups (15m) and ${TRIBE_GIFT.speedups60m} Speedup (60m) from their research notes`; }
    else if (near.kind === 'troops') { state.troops.infantry += TRIBE_GIFT.infantry; gift = `${TRIBE_GIFT.infantry.toLocaleString()} Infantry joined your castle`; }
    else { state.resources.gold += TRIBE_GIFT.gold; gift = `${TRIBE_GIFT.gold.toLocaleString()} Gold for the stories you brought back`; }
    result = { found: { id: near.id, name: near.name, kind: near.kind, x: near.x, y: near.y, lore: near.lore }, gift: gift };
  }
  logRequest(state, req.requestId, 'tribe_scout', { result: result });
  saveKingdom(nk, state.userId, state);
  return respond(state, { result: result, tribes: tribesView(state), scoutsLeft: TRIBE_SCOUTS_PER_DAY - used - 1 });
};
