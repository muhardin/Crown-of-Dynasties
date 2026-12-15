// Package 39: Weekly Fortress War and two-Kingdom KvK.
//
// One war-front engine runs two events:
//   fortress  every week, Guild against Guild over five neutral forts in the Kingdom. Guild leaders
//             and Officers register their Guild before the battle opens.
//   kvk       two Kingdoms (realms) matched by the server on total Might. A preparation phase scores
//             real activity (timers started: building, training, research, healing), then the same
//             five forts are fought over realm against realm. (Realms are a player field for now:
//             this server hosts one Kingdom map, so KvK battles are fought over shared forts.)
// Troops sent to a fort leave home. On arrival they reinforce a fort their side holds, or attack it:
// stronger power takes the fort (the losing garrison is partly wounded, the rest sent home). Held
// forts score points every minute. When the battle ends every garrison and march goes home
// (auto-return), wounded troops wait in the revival camp (85% come back, free, once), and each
// player claims a contribution reward once.
// Anti-point-trading: a capture pays points only when the garrison was at least 30% of the
// attacker's power (or the fort was neutral), once per side per fort every 10 minutes, and at most
// twice for the same attacker against the same previous holder. Refused captures still take the
// fort, and say why no points were paid.

const FRONT_TRAVEL_SEC = 120;
const FRONT_REVIVE_PERCENT = 85;
const FRONT_MIN_GARRISON_SHARE = 0.3;
const FRONT_CAPTURE_COOLDOWN = 600;
const FRONT_PAIR_LIMIT = 2;
const FRONT_PREP_DAILY_CAP = 3000;
const FRONT_MAX_GUILDS = 8;
const KVK_MIN_PLAYERS = 2;

const FRONT_FORTS: { id: string; name: string; perMin: number; capture: number; guard: number }[] = [
  { id: 'fort_north', name: 'North Watch', perMin: 2, capture: 30, guard: 1500 },
  { id: 'fort_river', name: 'River Gate', perMin: 2, capture: 30, guard: 1500 },
  { id: 'fort_hill', name: 'Hill Redoubt', perMin: 3, capture: 40, guard: 2500 },
  { id: 'fort_market', name: 'Market Bastion', perMin: 3, capture: 40, guard: 2500 },
  { id: 'fort_crown', name: 'Crown Citadel', perMin: 5, capture: 80, guard: 4000 }
];

interface FrontUnit { ownerId: string; side: string; troops: MarchTroops; power: number }
interface FrontPending extends FrontUnit { fortId: string; arriveAt: number; seq: number }
interface FrontFort { id: string; holder: string; garrison: FrontUnit[]; lastPaid: { [side: string]: number } }
interface FrontSide { id: string; name: string; score: number; prep: number }
interface FrontMember { side: string; name: string; contrib: number; sent: number; captures: number; prep: number }
interface FrontEvent {
  realm?: number; // the Kingdom of a Fortress War (missing = 1); KvK and other modes span Kingdoms
  id: string; kind: string; name: string;
  prepStartAt: number; battleStartAt: number; battleEndAt: number; travelSec: number;
  sides: FrontSide[]; forts: FrontFort[]; pending: FrontPending[]; seq: number; lastTick: number;
  members: { [userId: string]: FrontMember };
  pairs: { [pair: string]: number };
  wounded: { [userId: string]: MarchTroops };
  revived: string[]; claimed: { [userId: string]: string };
  log: { at: number; text: string }[];
  settled: boolean; winner: string; reason: string;
  // Package 40 war modes (absent on Fortress War and KvK events).
  mode?: string; sideType?: string; fortDefs?: FortDef[]; equalized?: boolean; revivePercent?: number; maxGuilds?: number;
  npc?: { power: number; growth: number; every: number; next: number }; aborted?: boolean;
}

interface FortDef { id: string; name: string; perMin: number; capture: number; guard: number }

function frontFortDefs(ev: FrontEvent): FortDef[] {
  return ev.fortDefs || FRONT_FORTS;
}

function fortDefOf(ev: FrontEvent, id: string): FortDef {
  return frontFortDefs(ev).filter((d) => d.id === id)[0];
}

function frontWeekStart(now: number): number {
  const local = now + DAILY_TZ_OFFSET_SEC;
  const day = Math.floor(local / 86400);
  const dow = (day + 4) % 7; // 1970-01-01 was a Thursday; 0 = Sunday
  return (day - dow) * 86400 - DAILY_TZ_OFFSET_SEC; // Sunday 00:00 local
}

function newFront(id: string, kind: string, name: string, prepStart: number, start: number, end: number, travel: number, sides: FrontSide[]): FrontEvent {
  return {
    id: id, kind: kind, name: name, prepStartAt: prepStart, battleStartAt: start, battleEndAt: end, travelSec: travel,
    sides: sides, forts: FRONT_FORTS.map((f) => ({ id: f.id, holder: '', garrison: [], lastPaid: {} })), pending: [], seq: 0, lastTick: start,
    members: {}, pairs: {}, wounded: {}, revived: [], claimed: {}, log: [], settled: false, winner: '', reason: ''
  };
}

// The weekly Fortress War: registration all week, battle Saturday 13:00–14:00 (UTC+7).
// Each Kingdom fights its own weekly Fortress War (package 46); Kingdom 1 keeps the original ids.
function weeklyFortress(now: number, realm: number): FrontEvent {
  const w = frontWeekStart(now);
  const start = w + 6 * 86400 + 13 * 3600;
  const ev = newFront(`fortress_${Math.floor(w / 604800)}${realm > 1 ? '_k' + realm : ''}`, 'fortress', 'Weekly Fortress War', w, start, start + 3600, FRONT_TRAVEL_SEC, []);
  ev.realm = realm;
  return ev;
}

function frontPointerKey(kind: string, realm: number): string {
  return kind === 'fortress' ? realmKey(realm, `front_${kind}_current`) : `front_${kind}_current`;
}

// Storage values are host objects: a field reassigned on one loses later pushes. Work on a copy.
function plainFront(v: any): FrontEvent {
  return JSON.parse(JSON.stringify(v)) as FrontEvent;
}

function frontPointer(nk: nkruntime.Nakama, kind: string, realm: number): string {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: frontPointerKey(kind, realm), userId: SYSTEM_USER_ID }]);
  return o.length ? String((o[0].value as any).id || '') : '';
}

function readFront(nk: nkruntime.Nakama, kind: string, eventId: string, now: number, realm: number): { ev: FrontEvent | null; version: string } {
  let id = eventId || frontPointer(nk, kind, realm);
  if (!id && kind === 'fortress') {
    const ev = weeklyFortress(now, realm);
    const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: 'front_' + ev.id, userId: SYSTEM_USER_ID }]);
    return o.length ? { ev: plainFront(o[0].value), version: o[0].version } : { ev: ev, version: '*' };
  }
  if (!id) return { ev: null, version: '*' };
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: 'front_' + id, userId: SYSTEM_USER_ID }]);
  if (!o.length) return { ev: null, version: '*' };
  const ev = plainFront(o[0].value);
  // A finished weekly war gives way to the next week's once its week is over.
  if (!eventId && kind === 'fortress' && ev.settled && now >= frontWeekStart(ev.battleEndAt) + 604800) {
    const next = weeklyFortress(now, realm);
    const n = nk.storageRead([{ collection: EVENTS_COLLECTION, key: 'front_' + next.id, userId: SYSTEM_USER_ID }]);
    return n.length ? { ev: plainFront(n[0].value), version: n[0].version } : { ev: next, version: '*' };
  }
  return { ev: ev, version: o[0].version };
}

function frontPhase(ev: FrontEvent, now: number): string {
  if (ev.settled) return 'ended';
  if (now < ev.prepStartAt) return 'scheduled';
  if (now < ev.battleStartAt) return ev.kind === 'kvk' ? 'preparation' : 'registration';
  if (now < ev.battleEndAt) return 'battle';
  return 'closing';
}

function frontLog(ev: FrontEvent, at: number, text: string): void {
  ev.log.push({ at: at, text: text });
  if (ev.log.length > 60) ev.log = ev.log.slice(-60);
}

function frontSide(ev: FrontEvent, id: string): FrontSide | null {
  return ev.sides.filter((s) => s.id === id)[0] || null;
}

function realmOf(state: KingdomState): number {
  return Number((state as any).realm || 1);
}

interface FrontCache { kingdoms: { [id: string]: KingdomState } }
function frontKingdom(nk: nkruntime.Nakama, c: FrontCache, id: string): KingdomState | null {
  if (!c.kingdoms[id]) { const k = loadKingdom(nk, id); if (k) c.kingdoms[id] = k; }
  return c.kingdoms[id] || null;
}

function frontSendHome(nk: nkruntime.Nakama, c: FrontCache, u: FrontUnit): void {
  const k = frontKingdom(nk, c, u.ownerId);
  if (!k) return;
  k.troops.infantry += u.troops.infantry; k.troops.ranged += u.troops.ranged; k.troops.cavalry += u.troops.cavalry;
}

function woundInto(ev: FrontEvent, ownerId: string, t: MarchTroops): void {
  ev.wounded[ownerId] = addTroops(ev.wounded[ownerId] || emptyTroops(), t);
}

function accrueFront(ev: FrontEvent, until: number): void {
  const end = Math.min(until, ev.battleEndAt);
  const minutes = Math.floor((end - ev.lastTick) / 60);
  if (minutes <= 0) return;
  for (let i = 0; i < ev.forts.length; i++) {
    const f = ev.forts[i];
    const s = f.holder ? frontSide(ev, f.holder) : null;
    if (s) s.score += fortDefOf(ev, f.id).perMin * minutes;
  }
  ev.lastTick += minutes * 60;
}

function resolveFrontArrival(nk: nkruntime.Nakama, c: FrontCache, ev: FrontEvent, p: FrontPending): void {
  const fort = ev.forts.filter((f) => f.id === p.fortId)[0];
  const def = fortDefOf(ev, p.fortId);
  const m = ev.members[p.ownerId];
  const unit: FrontUnit = { ownerId: p.ownerId, side: p.side, troops: p.troops, power: p.power };
  if (fort.holder === p.side) {
    fort.garrison.push(unit);
    if (m) m.contrib += Math.floor(totalTroops(p.troops) / 10);
    frontLog(ev, p.arriveAt, `${m ? m.name : 'A player'} reinforced ${def.name}.`);
    return;
  }
  // Package 57: a truce signed while the march was on the road turns it home.
  if (fort.holder && pactBlocksSides(nk, p.side, fort.holder, p.arriveAt)) {
    frontSendHome(nk, c, p);
    frontLog(ev, p.arriveAt, `${m ? m.name : 'A player'}'s troops turned home from ${def.name}: a Non-Aggression Pact stands.`);
    return;
  }
  // A fort with no troops in it (neutral, or held by the NPC empire) is defended by its guards.
  let garrisonPower = fort.garrison.length ? fort.garrison.reduce((s, g) => s + g.power, 0) : def.guard;
  const underdog = underdogFactor(nk, ev, fort.holder, p.side, p.arriveAt); // package 57
  if (underdog > 1) { garrisonPower = Math.round(garrisonPower * underdog); frontLog(ev, p.arriveAt, `Underdog Resistance: ${(frontSide(ev, fort.holder) || { name: 'the holder' }).name} defends ${def.name} with +${Math.round((underdog - 1) * 100)}%.`); }
  const atk = frontKingdom(nk, c, p.ownerId);
  const tribal = tribalFactor(nk, ev, p.side); // package 59: the tribes fight for the highest bidder
  const warBuff = kvkWarBuffFactor(ev, p.side); // package 61: the KvK preparation winner's War Buff
  const strike = tribal * warBuff > 1 ? Math.round(p.power * tribal * warBuff) : p.power;
  if (strike > garrisonPower) {
    const prevHolder = fort.holder;
    for (let i = 0; i < fort.garrison.length; i++) {
      const g = fort.garrison[i];
      const hurt = scaleTroops(g.troops, 0.4);
      woundInto(ev, g.ownerId, hurt);
      frontSendHome(nk, c, { ownerId: g.ownerId, side: g.side, troops: subTroops(g.troops, hurt), power: 0 });
      const dk = frontKingdom(nk, c, g.ownerId);
      if (dk) addPvpReport(dk, { kind: 'defense', title: `${def.name} fell`, lines: [`${totalTroops(hurt)} of your troops were wounded (in the revival camp); the rest are home.`], outcome: 'defeat' }, p.arriveAt);
    }
    const hurtA = scaleTroops(p.troops, 0.1);
    woundInto(ev, p.ownerId, hurtA);
    unit.troops = subTroops(p.troops, hurtA);
    unit.power = Math.round(p.power * 0.9);
    fort.garrison = [unit];
    fort.holder = p.side;
    // Anti-point-trading checks.
    let refused = '';
    // (These rules stop players trading points; the NPC Empire of an invasion is exempt.)
    if (prevHolder && prevHolder !== 'empire' && garrisonPower < strike * FRONT_MIN_GARRISON_SHARE) refused = 'the garrison was under 30% of your power';
    else if (kvkLowCastle(nk, ev, atk)) refused = `castles under level ${KVK_MIN_CASTLE} score no KvK points`; // package 61
    else if ((fort.lastPaid[p.side] || 0) > p.arriveAt - FRONT_CAPTURE_COOLDOWN) refused = 'your side was paid for this fort in the last 10 minutes';
    else if (prevHolder && prevHolder !== 'empire') {
      const pair = `${p.ownerId}|${prevHolder}`;
      if ((ev.pairs[pair] || 0) >= FRONT_PAIR_LIMIT) refused = 'you were already paid twice against this side';
      else ev.pairs[pair] = (ev.pairs[pair] || 0) + 1;
    }
    const side = frontSide(ev, p.side);
    if (!refused && side) {
      side.score += def.capture;
      fort.lastPaid[p.side] = p.arriveAt;
      if (m) { m.contrib += def.capture; m.captures += 1; }
    }
    frontLog(ev, p.arriveAt, `${side ? side.name : p.side} took ${def.name}${refused ? ` (no capture points: ${refused})` : ` (+${def.capture})`}.`);
    if (atk) addPvpReport(atk, { kind: 'attack', title: `You took ${def.name}`, lines: [`Your ${strike} power${tribal > 1 ? ' (with the tribes)' : ''} beat ${garrisonPower}.`, refused ? `No capture points: ${refused}.` : `+${def.capture} points for your side.`], outcome: 'victory' }, p.arriveAt);
  } else {
    const hurt = scaleTroops(p.troops, 0.3);
    woundInto(ev, p.ownerId, hurt);
    frontSendHome(nk, c, { ownerId: p.ownerId, side: p.side, troops: subTroops(p.troops, hurt), power: 0 });
    if (m) m.contrib += 5;
    frontLog(ev, p.arriveAt, `An attack on ${def.name} was repelled.`);
    kvkCreditDefenders(ev, fort.garrison); // package 61: Top Garrison Defender
    const stolen = rallyBreak(nk, ev, fort.holder, p.side, p.power, garrisonPower, p.arriveAt); // package 60: Rally Break
    if (atk) addPvpReport(atk, { kind: 'attack', title: `Repelled at ${def.name}`, lines: [`Your ${p.power} power against ${garrisonPower}. ${totalTroops(hurt)} wounded (revival camp); the rest are home.`].concat(stolen ? [`The defenders broke your rally and took ${stolen} points from your side.`] : []), outcome: 'defeat' }, p.arriveAt);
  }
}

// Runs arrivals and scoring up to now, and closes the battle when it is over.
function settleFront(nk: nkruntime.Nakama, c: FrontCache, ev: FrontEvent, now: number): boolean {
  if (ev.settled) return false;
  let changed = false;
  // KvK: the preparation scores are fixed when the battle opens.
  if (ev.kind === 'kvk' && now >= ev.battleStartAt && ev.sides.every((s) => s.prep === 0) && Object.keys(ev.members).length) {
    for (const u in ev.members) {
      const k = frontKingdom(nk, c, u);
      const pp = k && (k as any).frontPrep && (k as any).frontPrep.eventId === ev.id ? (k as any).frontPrep.points : 0;
      ev.members[u].prep = pp;
      const s = frontSide(ev, ev.members[u].side);
      if (s) s.prep += pp;
    }
    const sorted = ev.sides.slice().sort((a, b) => b.prep - a.prep);
    if (sorted[0].prep > sorted[1].prep) { sorted[0].score += 100; frontLog(ev, ev.battleStartAt, `${sorted[0].name} won the preparation (${sorted[0].prep} to ${sorted[1].prep}) and starts with 100 points.`); kvkWarBuffOnPrep(nk, ev, sorted[0].id, ev.battleStartAt); } // War Buff: package 61
    changed = true;
  }
  // (Values read from storage do not keep object identity, so split by time, not by reference.)
  const limit = Math.min(now, ev.battleEndAt);
  const due = ev.pending.filter((p) => p.arriveAt <= limit).sort((a, b) => a.arriveAt - b.arriveAt || a.seq - b.seq);
  if (due.length) {
    ev.pending = ev.pending.filter((p) => p.arriveAt > limit);
    for (let i = 0; i < due.length; i++) { accrueFront(ev, due[i].arriveAt); resolveFrontArrival(nk, c, ev, due[i]); }
    changed = true;
  }
  if (ev.npc) npcWaves(nk, c, ev, Math.min(now, ev.battleEndAt));
  const before = ev.lastTick;
  if (now >= ev.battleStartAt) accrueFront(ev, now);
  if (ev.lastTick !== before) changed = true;
  if (now >= ev.battleEndAt) {
    // Auto-return: every garrison and every march still on the road goes home.
    let returned = 0;
    for (let i = 0; i < ev.forts.length; i++) { for (const g of ev.forts[i].garrison) { frontSendHome(nk, c, g); returned += totalTroops(g.troops); } ev.forts[i].garrison = []; }
    for (const p of ev.pending) { frontSendHome(nk, c, p); returned += totalTroops(p.troops); }
    ev.pending = [];
    const sorted = ev.sides.slice().sort((a, b) => b.score - a.score);
    if (sorted.length >= 2 && sorted[0].score === sorted[1].score) { ev.winner = ''; ev.reason = `A draw on ${sorted[0].score} points.`; }
    else if (sorted.length) { ev.winner = sorted[0].id; ev.reason = `${sorted[0].name} scored ${sorted[0].score}${sorted.length > 1 ? ` to ${sorted[1].score}` : ''}.`; }
    ev.settled = true;
    noteKvkResult(nk, ev, ev.battleEndAt); // package 57: Kingdom Relics and the Hall of Fame
    gloryOnSettle(nk, c, ev, now); // package 60: War Report Cards, Trophy, Supreme and Grand Emperor
    kvkMvpOnSettle(nk, c, ev, now); // package 61: 14-day KvK MVP titles
    frontLog(ev, ev.battleEndAt, `The battle is over. ${ev.reason} ${returned} troops marched home.`);
    for (const u in ev.members) {
      const k = frontKingdom(nk, c, u);
      if (k) addMail(k, { category: 'system', title: `${ev.name}: the battle is over`, body: `${ev.reason} Your troops at the forts are home. Wounded troops wait in the revival camp, and your contribution reward is ready in the event.` }, ev.battleEndAt);
    }
    changed = true;
  }
  return changed;
}

function frontReward(ev: FrontEvent, userId: string): MailRewards | null {
  if (ev.aborted) return null;
  const m = ev.members[userId];
  if (!m || m.contrib + m.prep <= 0) return null;
  const won = !!ev.winner && ev.winner === m.side;
  const gold = Math.min(3000, 200 + m.contrib * 5 + Math.floor(m.prep / 10));
  const items: { [id: string]: number } = { item_speedup_15m: Math.min(10, 1 + Math.floor(m.contrib / 50)) };
  if (won) items.item_banner_scroll = 1;
  return { resources: { gold: gold }, items: items };
}

function frontView(ev: FrontEvent, state: KingdomState, now: number, nk?: nkruntime.Nakama): any {
  const me = ev.members[state.userId] || null;
  const r = frontReward(ev, state.userId);
  const sea: { doc?: TacticsDoc } = {};
  return {
    id: ev.id, kind: ev.kind, name: ev.name, phase: frontPhase(ev, now),
    prepStartAt: ev.prepStartAt, battleStartAt: ev.battleStartAt, battleEndAt: ev.battleEndAt, travelSec: ev.travelSec,
    sides: ev.sides.map((s) => shallowWith({ id: s.id, name: s.name, score: s.score, prep: s.prep, mine: !!me && me.side === s.id }, truceBadge(nk, me ? me.side : '', s.id, now))), // truce: package 60
    forts: ev.forts.map((f) => {
      const d = fortDefOf(ev, f.id);
      const holder = f.holder ? frontSide(ev, f.holder) : null;
      const trip = kvkTravel(ev, state, frontTravelSec(nk || null, ev, state, f.id, now, sea), now); // teleport: package 61
      return { id: f.id, name: d.name, perMin: d.perMin, capture: d.capture, holder: holder ? holder.name : '', mine: !!me && f.holder === me.side, garrison: f.garrison.reduce((s, g) => s + totalTroops(g.troops), 0), power: f.garrison.length ? f.garrison.reduce((s, g) => s + g.power, 0) : d.guard,
        travelSec: trip.sec, route: trip.from ? [trip.from].concat(trip.notes).join(' · ') : '' };
    }),
    me: me ? { side: me.side, contrib: me.contrib, captures: me.captures, sent: me.sent, prep: ev.settled || now >= ev.battleStartAt ? me.prep : ((state as any).frontPrep && (state as any).frontPrep.eventId === ev.id ? (state as any).frontPrep.points : 0) } : null,
    marching: ev.pending.filter((p) => p.ownerId === state.userId).map((p) => ({ fortId: p.fortId, arriveAt: p.arriveAt, troops: totalTroops(p.troops) })),
    wounded: totalTroops(ev.wounded[state.userId] || emptyTroops()), revived: ev.revived.indexOf(state.userId) >= 0,
    reward: r ? { text: rewardsText(r), claimed: !!ev.claimed[state.userId], ready: ev.settled } : null,
    winner: ev.winner ? (frontSide(ev, ev.winner) || { name: '' }).name : '', reason: ev.reason,
    mode: ev.mode || ev.kind, aborted: !!ev.aborted, equalized: !!ev.equalized, revivePercent: ev.revivePercent === undefined ? FRONT_REVIVE_PERCENT : ev.revivePercent,
    nextWaveAt: ev.npc && !ev.settled ? ev.npc.next : 0, nextWavePower: ev.npc && !ev.settled ? ev.npc.power : 0,
    grandEmperor: grandEmperorOf(ev),
    tribes: tribeBidView(ev, state), // package 59
    clash: kvkClashView(ev, state, now), // package 61
    log: ev.log.slice(-8).reverse(),
    rules: (ev.mode === 'naval_armada' ? ['Fleets sail from the harbour that gets them there soonest. A harbour your Guild holds and monsoon winds make the sailing faster, so each harbour shows your own sailing time.'] : []).concat([
      'Send troops to a fort: reinforce one your side holds, or attack it. Held forts score every minute.',
      'Captures pay only against a garrison of at least 30% of your power, once per side per fort every 10 minutes, and twice at most against the same side.',
      ev.revivePercent === 0 ? 'When the battle ends all troops come home. There is no revival in this mode.' : `When the battle ends all troops come home. ${ev.revivePercent || FRONT_REVIVE_PERCENT}% of the wounded can be revived free.`
    ])
  };
}

// Runs one action on an event with a versioned write of the event and every kingdom it touched.
function withFront(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: (state: KingdomState, ev: FrontEvent, req: any, now: number, c: FrontCache) => any): string {
  const req = parsePayload(payload);
  const kind = String(req.kind || 'fortress');
  if (kind !== 'fortress' && kind !== 'kvk' && !WAR_MODES[kind]) throw new Error('Choose a war event.');
  for (let attempt = 0; attempt < 8; attempt++) {
    const now = nowSeconds();
    const state = requireKingdom(ctx, nk);
    refuseBlitz(state, 'The war events');
    const { ev, version } = readFront(nk, kind, String(req.eventId || ''), now, realmOfState(state));
    if (ev && ev.kind === 'fortress' && Math.max(1, Number(ev.realm) || 1) !== realmOfState(state)) throw new Error('That Fortress War is in another Kingdom.');
    if (!ev) {
      if (act !== frontViewAct) throw new Error(kind === 'kvk' ? 'No KvK is scheduled for your Kingdom.' : 'No Fortress War is scheduled.');
      ensureRealmIndexed(nk, state);
      saveKingdom(nk, state.userId, state);
      return respond(state, { front: null, kind: kind });
    }
    const c: FrontCache = { kingdoms: {} };
    c.kingdoms[state.userId] = state;
    settleFront(nk, c, ev, now);
    const result = act(state, ev, req, now, c) || {};
    const writes: nkruntime.StorageWriteRequest[] = [{ collection: EVENTS_COLLECTION, key: 'front_' + ev.id, userId: SYSTEM_USER_ID, value: ev, version: version, permissionRead: 0, permissionWrite: 0 }];
    if (ev.kind === 'fortress' && !ev.mode) writes.push({ collection: EVENTS_COLLECTION, key: frontPointerKey('fortress', Math.max(1, Number(ev.realm) || 1)), userId: SYSTEM_USER_ID, value: { id: ev.id }, permissionRead: 0, permissionWrite: 0 });
    for (const id in c.kingdoms) writes.push(kingdomWrite(c.kingdoms[id]));
    try { nk.storageWrite(writes); } catch (e) { continue; }
    return respond(state, shallowWith(result, { front: frontView(ev, state, now, nk) }));
  }
  throw new Error('The war front is busy. Try again.');
}

const frontViewAct = function (state: KingdomState, _ev: FrontEvent, _req: any, _now: number, c: FrontCache): any {
  void c;
  return {};
};

const rpcFrontView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withFront(ctx, nk, payload, frontViewAct);
};

const rpcFrontRegister: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withFront(ctx, nk, payload, (state, ev, _req, now) => {
    if (ev.members[state.userId]) return { already: true };
    const phase = frontPhase(ev, now);
    const sideType = ev.sideType || (ev.kind === 'fortress' ? 'guild' : 'realm');
    if (sideType === 'guild') {
      if (phase !== 'registration' && phase !== 'battle') throw new Error('Registration is closed.');
      const g = guildOf(nk, state);
      if (!g) throw new Error('Join a Guild to fight in the Fortress War.');
      let side = frontSide(ev, g.id);
      if (!side) {
        if (phase !== 'registration') throw new Error('Guilds register before the battle opens.');
        const me = memberOf(g, state.userId);
        if (!me || (me.role !== 'leader' && me.role !== 'officer')) throw new Error('Your Guild leader or an Officer registers the Guild first.');
        const maxG = ev.maxGuilds || FRONT_MAX_GUILDS;
        if (ev.sides.length >= maxG) throw new Error(`${ev.name} is full (${maxG} Guilds).`);
        side = { id: g.id, name: `[${g.tag}] ${g.name}`, score: 0, prep: 0 };
        ev.sides.push(side);
        frontLog(ev, now, `${side.name} registered.`);
      }
      ev.members[state.userId] = { side: side.id, name: playerName(state), contrib: 0, sent: 0, captures: 0, prep: 0 };
      return { joined: side.name };
    }
    // Realm, nation or everyone: you fight for the side you belong to.
    if (phase === 'ended' || phase === 'closing') throw new Error(`${ev.name} is over.`);
    const sideId = sideType === 'nation' ? 'nation_' + (state.nation || '') : sideType === 'all' ? 'players' : 'realm_' + realmOf(state);
    const side = frontSide(ev, sideId);
    if (!side) throw new Error(sideType === 'nation' ? 'Your nation is not in this event.' : ev.kind === 'kvk' ? 'Your Kingdom is not in this KvK.' : 'Your Kingdom is not in this event.');
    ev.members[state.userId] = { side: side.id, name: playerName(state), contrib: 0, sent: 0, captures: 0, prep: 0 };
    if (ev.kind === 'kvk') (state as any).frontPrep = { eventId: ev.id, points: 0, day: dailyDayOf(now), today: 0 };
    return { joined: side.name };
  });
};

const rpcFrontSend: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withFront(ctx, nk, payload, (state, ev, req, now) => {
    if (frontPhase(ev, now) !== 'battle') throw new Error('Troops can be sent while the battle is on.');
    const m = ev.members[state.userId];
    if (!m) throw new Error('Join the event first.');
    const fort = ev.forts.filter((f) => f.id === String(req.fortId || ''))[0];
    if (!fort) throw new Error('Choose a fort.');
    const truce = fort.holder && fort.holder !== m.side ? pactBlocksSides(nk, m.side, fort.holder, now) : null; // package 57
    if (truce) throw new Error(`Your King has a Non-Aggression Pact with ${(frontSide(ev, fort.holder) || { name: 'that Kingdom' }).name} until ${new Date(pactEnds(truce) * 1000).toISOString().slice(11, 16)} UTC.`);
    const t = req.troops || {};
    const troops: MarchTroops = { infantry: Math.max(0, Math.floor(Number(t.infantry || 0))), ranged: Math.max(0, Math.floor(Number(t.ranged || 0))), cavalry: Math.max(0, Math.floor(Number(t.cavalry || 0))) };
    if (totalTroops(troops) <= 0) throw new Error('Choose troops to send.');
    if (troops.infantry > state.troops.infantry || troops.ranged > state.troops.ranged || troops.cavalry > state.troops.cavalry) throw new Error('Not enough troops at home.');
    if (ev.pending.filter((p) => p.ownerId === state.userId).length >= 3) throw new Error('You have 3 marches on the way already.');
    state.troops.infantry -= troops.infantry; state.troops.ranged -= troops.ranged; state.troops.cavalry -= troops.cavalry;
    ev.seq += 1;
    const squad = ev.equalized ? null : useTribeSquad(state, now); // package 59: a hired tribe warband
    const power = (ev.equalized ? totalTroops(troops) * 30 : huntPower(state, troops)) + (squad ? squad.power : 0); // equalized modes ignore research and heroes
    const trip = kvkTravel(ev, state, frontTravelSec(nk, ev, state, fort.id, now), now); // teleport: package 61; war_modes.ts: Naval Armada sails from the real harbours
    ev.pending.push({ ownerId: state.userId, side: m.side, troops: troops, power: power, fortId: fort.id, arriveAt: now + trip.sec, seq: ev.seq });
    m.sent += totalTroops(troops);
    return { sent: { fortId: fort.id, power: power, arriveAt: now + trip.sec, travelSec: trip.sec, from: trip.from, notes: squad ? trip.notes.concat([`${squad.name}: +${squad.power} power`]) : trip.notes } };
  });
};

const rpcFrontRevive: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withFront(ctx, nk, payload, (state, ev) => {
    if (!ev.settled) throw new Error('Wounded troops can be revived after the battle.');
    if (ev.revived.indexOf(state.userId) >= 0) return { already: true };
    const w = ev.wounded[state.userId];
    if (!w || totalTroops(w) === 0) throw new Error('None of your troops were wounded.');
    if (ev.revivePercent === 0) throw new Error('There is no revival in this mode.');
    const scroll = !ev.aborted && ev.kind === 'kvk' && !!(state as any).kvkRevivalArmed; // KvK Revival Scroll (package 45)
    if (scroll) delete (state as any).kvkRevivalArmed;
    const back = scaleTroops(w, (ev.aborted || scroll ? 100 : ev.revivePercent || FRONT_REVIVE_PERCENT) / 100);
    state.troops.infantry += back.infantry; state.troops.ranged += back.ranged; state.troops.cavalry += back.cavalry;
    ev.revived.push(state.userId);
    return { revivedTroops: totalTroops(back) };
  });
};

const rpcFrontClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withFront(ctx, nk, payload, (state, ev) => {
    if (!ev.settled) throw new Error('Rewards are ready when the battle is over.');
    if (ev.aborted) throw new Error('No rewards are paid for an aborted event.');
    if (ev.claimed[state.userId]) return { already: true };
    const r = frontReward(ev, state.userId);
    if (!r) throw new Error('You have no contribution in this event.');
    grantRewards(state, r, 'front:' + ev.id);
    ev.claimed[state.userId] = rewardsText(r);
    return { granted: rewardsText(r) };
  });
};

// GM (or a test): pair two Kingdoms for KvK. With no realms given, the two closest in total Might
// that each have enough players are matched.
function realmIndex(nk: nkruntime.Nakama): { [realm: string]: string[] } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: 'realm_index', userId: SYSTEM_USER_ID }]);
  return o.length ? (o[0].value as any).realms || {} : {};
}

function ensureRealmIndexed(nk: nkruntime.Nakama, state: KingdomState): void {
  const r = String(realmOf(state));
  if ((state as any).realmIndexed === r) return;
  for (let attempt = 0; attempt < 5; attempt++) {
    const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: 'realm_index', userId: SYSTEM_USER_ID }]);
    const realms: { [k: string]: string[] } = o.length ? (o[0].value as any).realms || {} : {};
    for (const k in realms) realms[k] = realms[k].filter((u) => u !== state.userId);
    realms[r] = (realms[r] || []).concat([state.userId]).slice(-500);
    try {
      nk.storageWrite([{ collection: EVENTS_COLLECTION, key: 'realm_index', userId: SYSTEM_USER_ID, value: { realms: realms }, version: o.length ? o[0].version : '*', permissionRead: 0, permissionWrite: 0 }]);
      (state as any).realmIndexed = r;
      return;
    } catch (e) { /* retry */ }
  }
}

function matchRealms(nk: nkruntime.Nakama, only: string[]): { a: string; b: string; might: { [r: string]: number }; skipped: string[] } {
  const idx = realmIndex(nk);
  const might: { [r: string]: number } = {};
  const skipped: string[] = [];
  const eligible: string[] = [];
  for (const r in idx) {
    if (only.length && only.indexOf(r) < 0) continue;
    const ids = idx[r].slice(-200);
    const ks = ids.length ? nk.storageRead(ids.map((u) => ({ collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: u }))) : [];
    might[r] = ks.reduce((s, o) => s + Number((o.value as any).might || 0), 0);
    if (ks.length >= KVK_MIN_PLAYERS) eligible.push(r); else skipped.push(r);
  }
  eligible.sort((x, y) => might[x] - might[y]);
  const seeded = clashOn(nk);
  let best: string[] = [];
  let bestRatio = 0;
  for (let i = 0; i + 1 < eligible.length; i++) {
    if (seeded && kvkBracketOf(might[eligible[i]]) !== kvkBracketOf(might[eligible[i + 1]])) continue; // package 61: seed brackets
    const lo = Math.max(1, might[eligible[i]]), hi = Math.max(1, might[eligible[i + 1]]);
    const ratio = lo / hi;
    if (ratio > bestRatio) { bestRatio = ratio; best = [eligible[i], eligible[i + 1]]; }
  }
  if (best.length < 2) throw new Error(seeded ? `Two Kingdoms of the same bracket with at least ${KVK_MIN_PLAYERS} players each are needed.` : `Two Kingdoms with at least ${KVK_MIN_PLAYERS} players each are needed.`);
  return { a: best[0], b: best[1], might: might, skipped: skipped };
}

const rpcGmKvkMatch: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const m = matchRealms(nk, (req.realms || []).map((x: any) => String(x)));
  const dev = ctx.env && ctx.env['COD_DEV_TOOLS'] === 'true';
  const prep = dev && req.prepSec !== undefined ? Number(req.prepSec) : 2 * 86400;
  const battle = dev && req.battleSec !== undefined ? Number(req.battleSec) : 2 * 3600;
  const travel = dev && req.travelSec !== undefined ? Number(req.travelSec) : FRONT_TRAVEL_SEC;
  const id = `kvk_${m.a}_${m.b}_${now}`;
  const ev = newFront(id, 'kvk', `KvK: Kingdom ${m.a} vs Kingdom ${m.b}`, now, now + prep, now + prep + battle, travel,
    [{ id: 'realm_' + m.a, name: `Kingdom ${m.a}`, score: 0, prep: 0 }, { id: 'realm_' + m.b, name: `Kingdom ${m.b}`, score: 0, prep: 0 }]);
  frontLog(ev, now, `Matched on Might: Kingdom ${m.a} (${m.might[m.a]}) and Kingdom ${m.b} (${m.might[m.b]})${clashOn(nk) ? `, bracket ${kvkBracketOf(m.might[m.a])}` : ''}.`);
  nk.storageWrite([
    { collection: EVENTS_COLLECTION, key: 'front_' + id, userId: SYSTEM_USER_ID, value: ev, version: '*', permissionRead: 0, permissionWrite: 0 },
    { collection: EVENTS_COLLECTION, key: 'front_kvk_current', userId: SYSTEM_USER_ID, value: { id: id }, permissionRead: 0, permissionWrite: 0 }
  ]);
  opsAudit(nk, 'gm', gm.userId, 'kvk_match', { id: id, a: m.a, b: m.b }, now);
  return JSON.stringify({ eventId: id, realms: [m.a, m.b], might: m.might, skipped: m.skipped });
};

// Preparation points: every timer a KvK member starts during preparation (building, training,
// research, healing) scores 1 point per 10 seconds of base time, up to 3,000 a day. Called from startTimer.
function frontPrepAdd(state: KingdomState, baseSeconds: number, now: number, queue?: string): void {
  const fp = (state as any).frontPrep;
  if (!fp || !fp.eventId || (fp.until && now >= fp.until)) return;
  const day = dailyDayOf(now);
  if (fp.day !== day) { fp.day = day; fp.today = 0; }
  // Seconds carry over, so many short timers count as much as one long one.
  const secs = (fp.secs || 0) + Math.max(0, baseSeconds) * kvkThemeFactor(state, queue || '', now); // themed days: package 61
  const whole = Math.floor(secs / 10);
  fp.secs = secs - whole * 10;
  const add = Math.max(0, Math.min(FRONT_PREP_DAILY_CAP - fp.today, whole));
  fp.today += add;
  fp.points += add;
}

// Dev only: schedule the Fortress War (start in N seconds, for M seconds), set a realm, or move
// an event's clock (arrivals and the end) forward.
const rpcDevFront: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.realm !== undefined) {
    const state = requireKingdom(ctx, nk);
    const target = Math.max(1, Math.floor(Number(req.realm) || 1));
    if (target !== realmOfState(state)) moveCastleToRealm(nk, state, target); // the castle moves with the player
    delete (state as any).realmIndexed;
    ensureRealmIndexed(nk, state);
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ realm: (state as any).realm });
  }
  const callerRealm = realmOfState(ctx.userId ? loadKingdom(nk, ctx.userId) : null);
  if (req.schedule) {
    const id = `fortress_dev_${now}`;
    const start = now + Number(req.startIn || 0);
    const ev = newFront(id, 'fortress', 'Weekly Fortress War', now, start, start + Number(req.duration || 3600), Number(req.travelSec === undefined ? 0 : req.travelSec), []);
    ev.realm = callerRealm;
    nk.storageWrite([
      { collection: EVENTS_COLLECTION, key: 'front_' + id, userId: SYSTEM_USER_ID, value: ev, permissionRead: 0, permissionWrite: 0 },
      { collection: EVENTS_COLLECTION, key: frontPointerKey('fortress', callerRealm), userId: SYSTEM_USER_ID, value: { id: id }, permissionRead: 0, permissionWrite: 0 }
    ]);
    return JSON.stringify({ eventId: id });
  }
  if (req.shift) {
    // Move every time in the current event earlier by N seconds.
    const kind = String(req.kind || 'fortress');
    const { ev, version } = readFront(nk, kind, String(req.eventId || ''), now, callerRealm);
    if (!ev) throw new Error('No event.');
    const s = Number(req.shift);
    ev.prepStartAt -= s; ev.battleStartAt -= s; ev.battleEndAt -= s; ev.lastTick -= s;
    ev.pending.forEach((p) => { p.arriveAt -= s; });
    ev.forts.forEach((f) => { for (const k in f.lastPaid) f.lastPaid[k] -= s; });
    if (ev.npc) ev.npc.next -= s;
    nk.storageWrite([{ collection: EVENTS_COLLECTION, key: 'front_' + ev.id, userId: SYSTEM_USER_ID, value: ev, version: version, permissionRead: 0, permissionWrite: 0 }]);
    return JSON.stringify({ eventId: ev.id });
  }
  if (req.reset) {
    nk.storageDelete([{ collection: EVENTS_COLLECTION, key: frontPointerKey(String(req.kind || 'fortress'), callerRealm), userId: SYSTEM_USER_ID }]);
    return JSON.stringify({ ok: true });
  }
  throw new Error('Nothing to do.');
};
