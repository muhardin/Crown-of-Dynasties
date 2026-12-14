// Package 40: Larger war modes, run on the package 39 war-front engine.
//
// Each mode is a configuration: who the sides are, which forts are fought over, and its modifiers.
//   tri_realm        three Kingdoms on one battlefield
//   grand_emperor    two or more Kingdoms; the Imperial Throne is worth far more, and the winning
//                    side's top contributor is proclaimed Grand Emperor
//   guild_arena      exactly two Guilds on a small three-fort field (registration like Fortress War)
//   nations_cup      the nations (Indonesia, Malaysia, ...) as sides
//   naval_armada     harbours instead of forts, with longer sailing times
//   equalized        a championship where troops count the same for everyone (no research or heroes)
//   blood_moon       strong guards, double points and no revival
//   imperial_invasion everyone against an NPC empire that retakes weak forts in timed waves
// A GM starts a mode (it can only run once at a time per mode), and can abort it: troops come home,
// every wounded troop is revived, and no rewards are paid. Ties end in a draw.

const WAR_MODES: { [id: string]: { name: string; sideType: string; forts: FortDef[]; travelSec: number; equalized?: boolean; revivePercent?: number; maxGuilds?: number; npc?: boolean; minSides: number } } = {
  tri_realm: { name: 'Tri-Realm War', sideType: 'realm', forts: FRONT_FORTS, travelSec: 180, minSides: 3 },
  grand_emperor: {
    name: 'Grand Emperor War', sideType: 'realm', travelSec: 180, minSides: 2,
    forts: FRONT_FORTS.filter((f) => f.id !== 'fort_crown').concat([{ id: 'imperial_throne', name: 'Imperial Throne', perMin: 15, capture: 300, guard: 8000 }])
  },
  guild_arena: {
    name: 'Guild War Arena', sideType: 'guild', travelSec: 60, maxGuilds: 2, minSides: 0,
    forts: [{ id: 'arena_west', name: 'West Gate', perMin: 3, capture: 30, guard: 1000 }, { id: 'arena_center', name: 'Arena Center', perMin: 6, capture: 60, guard: 2000 }, { id: 'arena_east', name: 'East Gate', perMin: 3, capture: 30, guard: 1000 }]
  },
  nations_cup: { name: 'Nations Cup', sideType: 'nation', forts: FRONT_FORTS, travelSec: 120, minSides: 2 },
  naval_armada: {
    name: 'Naval Armada', sideType: 'realm', travelSec: 300, minSides: 2,
    forts: [{ id: 'harbour_strait', name: 'Strait Harbour', perMin: 3, capture: 40, guard: 2000 }, { id: 'harbour_isle', name: 'Spice Isle', perMin: 4, capture: 50, guard: 3000 }, { id: 'harbour_cape', name: 'Cape Lighthouse', perMin: 2, capture: 30, guard: 1500 }]
  },
  equalized: { name: 'Equalized Championship', sideType: 'guild', forts: FRONT_FORTS, travelSec: 120, equalized: true, maxGuilds: 8, minSides: 0 },
  blood_moon: { name: 'Blood Moon', sideType: 'realm', travelSec: 120, revivePercent: 0, minSides: 1, forts: FRONT_FORTS.map((f) => ({ id: f.id, name: f.name, perMin: f.perMin * 2, capture: f.capture * 2, guard: f.guard * 3 })) },
  imperial_invasion: { name: 'Imperial Invasion', sideType: 'all', forts: FRONT_FORTS, travelSec: 120, npc: true, minSides: 0 }
};

// Naval Armada sails from the real coast (map_water.ts). Each fort is one of the map's harbours.
// A fleet leaves from whichever harbour gets it there soonest: a march over land from the sender's
// castle to that harbour, then the sea lane at sea speed. A harbour the sender's Guild holds and
// monsoon winds make the sea part faster, exactly as for marches by sea on the World Map.
// NAVAL_REF_COST is the trip the mode's travelSec is made for, so a typical castle keeps the old
// 5 minutes; near the right harbour it can drop to 40%, far away it can reach twice as long.
const NAVAL_HARBOUR: { [fortId: string]: number } = { harbour_strait: 0, harbour_isle: 1, harbour_cape: 2 };
const NAVAL_REF_COST = 300;
const NAVAL_MIN_FACTOR = 0.4;
const NAVAL_MAX_FACTOR = 2;

function navalSail(doc: TacticsDoc, realm: number, state: KingdomState, fortId: string, baseSec: number, now: number): { sec: number; from: string; notes: string[] } | null {
  const b = NAVAL_HARBOUR[fortId];
  if (b === undefined) return null;
  const list = harbourList();
  let best: { cost: number; a: number; notes: string[] } | null = null;
  for (let a = 0; a < list.length; a++) {
    const land = pathLength(routeBetween(state.coords, list[a]));
    let cost = land, notes: string[] = [];
    if (a !== b) {
      const s = seaSpeedOf(doc, realm, state, a, b, now);
      cost += pathLength(seaLane(a, b)) / s.speed;
      notes = s.notes;
    }
    if (!best || cost < best.cost) best = { cost: cost, a: a, notes: notes };
  }
  if (!best) return null;
  const factor = Math.min(NAVAL_MAX_FACTOR, Math.max(NAVAL_MIN_FACTOR, best.cost / NAVAL_REF_COST));
  const from = best.a === b ? `Marching straight to the ${list[b].name}` : `Sailing from the ${list[best.a].name}`;
  return { sec: Math.max(1, Math.round(baseSec * factor)), from: from, notes: best.notes };
}

// Travel time for one sender to one fort. Every mode but Naval Armada uses the event's fixed time.
function frontTravelSec(nk: nkruntime.Nakama | null, ev: FrontEvent, state: KingdomState, fortId: string, now: number, cache?: { doc?: TacticsDoc }): { sec: number; from: string; notes: string[] } {
  if (ev.mode === 'naval_armada' && nk && ev.travelSec > 0) {
    const realm = realmOfState(state);
    const c = cache || {};
    if (!c.doc) c.doc = readTactics(nk, realm).doc; // one read for all the forts of a view
    const sail = navalSail(c.doc, realm, state, fortId, ev.travelSec, now);
    if (sail) return sail;
  }
  return { sec: ev.travelSec, from: '', notes: [] };
}

const NATION_NAMES: { [n: string]: string } = { indonesia: 'Indonesia', malaysia: 'Malaysia', china: 'China', japan: 'Japan', germany: 'Germany', thailand: 'Thailand', vietnam: 'Vietnam', turkey: 'Turkey', britain: 'Britain' };

// The NPC empire: from the start, then every `every` seconds, it retakes each player-held fort whose
// garrison is weaker than the wave. Each wave is stronger than the last.
function npcWaves(nk: nkruntime.Nakama, c: FrontCache, ev: FrontEvent, until: number): void {
  const npc = ev.npc as { power: number; growth: number; every: number; next: number };
  while (npc.next <= until) {
    const at = npc.next;
    accrueFront(ev, at);
    const wave = npc.power;
    const empire = frontSide(ev, 'empire');
    let taken = 0;
    for (const f of ev.forts) {
      if (f.holder !== 'players') continue;
      const gp = f.garrison.reduce((s, g) => s + g.power, 0);
      if (gp >= wave) continue;
      for (const g of f.garrison) {
        const hurt = scaleTroops(g.troops, 0.4);
        woundInto(ev, g.ownerId, hurt);
        frontSendHome(nk, c, { ownerId: g.ownerId, side: g.side, troops: subTroops(g.troops, hurt), power: 0 });
      }
      f.garrison = [];
      f.holder = 'empire';
      if (empire) empire.score += fortDefOf(ev, f.id).capture;
      taken += 1;
    }
    frontLog(ev, at, taken ? `An imperial wave (${wave} power) retook ${taken} fort${taken > 1 ? 's' : ''}.` : `An imperial wave (${wave} power) broke on your garrisons.`);
    npc.power = Math.round(npc.power * npc.growth);
    npc.next += npc.every;
  }
}

const rpcGmWarModeStart: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const modeId = String(req.mode || '');
  const mode = WAR_MODES[modeId];
  if (!mode) throw new Error(`Choose a war mode: ${Object.keys(WAR_MODES).join(', ')}.`);
  const cur = frontPointer(nk, modeId, 1); // war modes span Kingdoms
  if (cur) {
    const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: 'front_' + cur, userId: SYSTEM_USER_ID }]);
    if (o.length && !(o[0].value as FrontEvent).settled) throw new Error(`${mode.name} is already running.`);
  }
  const dev = ctx.env && ctx.env['COD_DEV_TOOLS'] === 'true';
  const regSec = dev && req.registerSec !== undefined ? Number(req.registerSec) : 86400;
  const battleSec = dev && req.battleSec !== undefined ? Number(req.battleSec) : 3600;
  const travel = dev && req.travelSec !== undefined ? Number(req.travelSec) : mode.travelSec;
  let sides: FrontSide[] = [];
  if (mode.sideType === 'realm') {
    const realms: string[] = (req.realms || []).map((x: any) => String(x));
    if (realms.length < mode.minSides) throw new Error(`${mode.name} needs ${mode.minSides} Kingdom${mode.minSides > 1 ? 's' : ''}.`);
    if (modeId === 'tri_realm' && realms.length !== 3) throw new Error('The Tri-Realm War is fought by exactly three Kingdoms.');
    sides = realms.map((r) => ({ id: 'realm_' + r, name: `Kingdom ${r}`, score: 0, prep: 0 }));
  } else if (mode.sideType === 'nation') {
    const nations: string[] = (req.nations || nationsOn(readExpansionFlags(nk))).map((x: any) => String(x)).filter((n: string) => !!NATION_NAMES[n]);
    if (nations.length < 2) throw new Error('The Nations Cup needs at least two nations.');
    sides = nations.map((n) => ({ id: 'nation_' + n, name: NATION_NAMES[n], score: 0, prep: 0 }));
  } else if (mode.sideType === 'all') {
    sides = [{ id: 'players', name: 'The Kingdom', score: 0, prep: 0 }, { id: 'empire', name: 'The Empire', score: 0, prep: 0 }];
  }
  const id = `${modeId}_${now}`;
  const ev = newFront(id, modeId, mode.name, now, now + regSec, now + regSec + battleSec, travel, sides);
  ev.mode = modeId;
  ev.sideType = mode.sideType;
  ev.fortDefs = mode.forts;
  ev.forts = mode.forts.map((f) => ({ id: f.id, holder: '', garrison: [], lastPaid: {} }));
  if (mode.equalized) ev.equalized = true;
  if (mode.revivePercent !== undefined) ev.revivePercent = mode.revivePercent;
  if (mode.maxGuilds) ev.maxGuilds = mode.maxGuilds;
  if (mode.npc) {
    // The empire holds every fort when the battle opens (behind its guards).
    ev.forts.forEach((f) => { f.holder = 'empire'; });
    const every = dev && req.waveSec !== undefined ? Number(req.waveSec) : 600;
    ev.npc = { power: dev && req.wavePower !== undefined ? Number(req.wavePower) : 20000, growth: 1.25, every: every, next: now + regSec + every };
  }
  frontLog(ev, now, `${mode.name} announced by the Crown.`);
  nk.storageWrite([
    { collection: EVENTS_COLLECTION, key: 'front_' + id, userId: SYSTEM_USER_ID, value: ev, version: '*', permissionRead: 0, permissionWrite: 0 },
    { collection: EVENTS_COLLECTION, key: `front_${modeId}_current`, userId: SYSTEM_USER_ID, value: { id: id }, permissionRead: 0, permissionWrite: 0 }
  ]);
  opsAudit(nk, 'gm', gm.userId, 'war_mode_start', { mode: modeId, id: id }, now);
  return JSON.stringify({ eventId: id, mode: modeId, sides: sides.map((s) => s.name) });
};

// Abort: everyone's troops come home now, every wounded troop is revived at once, no rewards.
const rpcGmWarModeAbort: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const modeId = String(req.mode || '');
  for (let attempt = 0; attempt < 6; attempt++) {
    const now = nowSeconds();
    const { ev, version } = readFront(nk, modeId, '', now, 1);
    if (!ev) throw new Error('That mode is not running.');
    if (ev.settled) throw new Error(ev.aborted ? 'Already aborted.' : 'That event has already finished.');
    const c: FrontCache = { kingdoms: {} };
    let returned = 0;
    for (const f of ev.forts) { for (const g of f.garrison) { if (g.side !== 'empire') { frontSendHome(nk, c, g); returned += totalTroops(g.troops); } } f.garrison = []; }
    for (const p of ev.pending) { frontSendHome(nk, c, p); returned += totalTroops(p.troops); }
    ev.pending = [];
    for (const u in ev.wounded) {
      if (!ev.members[u]) continue;
      frontSendHome(nk, c, { ownerId: u, side: '', troops: ev.wounded[u], power: 0 });
      returned += totalTroops(ev.wounded[u]);
      ev.revived.push(u);
    }
    ev.settled = true;
    ev.aborted = true;
    ev.winner = '';
    ev.reason = `Aborted by the Crown: ${reason}`;
    frontLog(ev, now, `${ev.name} was aborted. ${returned} troops came home, the wounded included.`);
    for (const u in ev.members) {
      const k = frontKingdom(nk, c, u);
      if (k) addMail(k, { category: 'system', title: `${ev.name} aborted`, body: `${ev.reason}. Every troop you sent is home, wounded ones too. No rewards are paid for an aborted event.` }, now);
    }
    const writes: nkruntime.StorageWriteRequest[] = [{ collection: EVENTS_COLLECTION, key: 'front_' + ev.id, userId: SYSTEM_USER_ID, value: ev, version: version, permissionRead: 0, permissionWrite: 0 }];
    for (const id in c.kingdoms) writes.push(kingdomWrite(c.kingdoms[id]));
    try { nk.storageWrite(writes); } catch (e) { continue; }
    opsAudit(nk, 'gm', gm.userId, 'war_mode_abort', { mode: modeId, id: ev.id, reason: reason }, now);
    return JSON.stringify({ aborted: ev.id, returned: returned });
  }
  throw new Error('The event is busy. Try again.');
};

// The Grand Emperor: the top contributor of the winning side, once the war is over.
function grandEmperorOf(ev: FrontEvent): { userId: string; name: string } | null {
  if (ev.mode !== 'grand_emperor' || !ev.settled || ev.aborted || !ev.winner) return null;
  let best: { userId: string; name: string; contrib: number } | null = null;
  for (const u in ev.members) {
    const m = ev.members[u];
    if (m.side === ev.winner && (!best || m.contrib > best.contrib)) best = { userId: u, name: m.name, contrib: m.contrib };
  }
  return best ? { userId: best.userId, name: best.name } : null;
}
