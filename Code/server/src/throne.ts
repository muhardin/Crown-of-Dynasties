// Milestone C package 16: First Throne War and the Event Hub.
// One war document (collection `events`, key `throne_war`) holds the schedule, the two registered
// Guilds, the Wonder's holder and garrison, marches on their way, scores and the result. Every
// change to it is one versioned write together with the kingdoms it touches, so arrivals resolve
// once, in arrival order (ties: dispatch order), and rewards are claimed once per player.
//
// Scoring: the Guild holding the Central Wonder earns 1 point per second while the battle window
// is open. Marches arriving at or after the close do not fight and turn home. Equal scores go to
// the Guild holding the Wonder at the close; if nobody holds it, the war is a draw. When the war
// closes every garrison troop marches home, and the Wonder takes the winning Guild's national form.
//
// Wars repeat every week. The result stays on show for a day after the close; then registration
// opens for the next war. The Wonder keeps the last winner's form, and rewards of the last war can
// still be claimed until the war after it closes. GMs move the slot with the remote config key
// `throne_schedule` { weekday 0-6 (0 = Sunday), hourUtc 0-23, durationMin 10-240, paused }.

const EVENTS_COLLECTION = 'events';
const THRONE_KEY = 'throne_war';
const THRONE_REGISTER_MAX = 2;
const THRONE_LOG_KEEP = 30;
const THRONE_RESULT_SEC = 86400; // the result stays on show this long before the next registration
const THRONE_MIN_REGISTRATION_SEC = 2 * 86400; // Guilds always get at least two days to register
// Saturday 12:00 UTC: 19:00 in Jakarta, 20:00 in Kuala Lumpur.
const THRONE_SCHEDULE = { weekday: 6, hourUtc: 12, durationMin: 60, paused: false };
const THRONE_REWARDS: { [kind: string]: { title: string; cosmetic: string; gold: number } } = {
  victor: { title: 'Throne Holder', cosmetic: 'banner_throne_victor', gold: 2000 },
  contender: { title: 'Throne Contender', cosmetic: 'banner_throne_contender', gold: 500 }
};
const WONDER_FORMS: { [nation: string]: string } = {
  // Label strings only (UI Kit v1 §22.8): the client draws one shared Wonder themed by the winner's tokens.
  indonesia: 'Candi Agung, Wonder of Nusantara',
  malaysia: 'Istana Mahkota, Wonder of the Peninsula',
  china: 'Hall of Supreme Harmony, Wonder of the Middle Kingdom',
  japan: 'Tenshu of the Rising Sun, Wonder of the Islands',
  germany: 'Kaiserburg, Wonder of the Rhine'
};

interface ThroneGuild { guildId: string; name: string; tag: string; nation: string; registeredAt: number; score: number; sanctumSec?: number; }
interface ThroneTroops { marchId: string; ownerId: string; ownerName: string; guildId: string; troops: MarchTroops; power: number; }
interface ThronePending extends ThroneTroops { arriveAt: number; seq: number; travelSec: number; target?: string; }
// Package 56: the four Outer Sanctums are held like the Wonder during the battle and score half as much.
interface SanctumHold { id: string; holderGuildId: string; garrison: ThroneTroops[]; }

interface ThroneWar {
  realm?: number; // the Kingdom this war is fought in (missing = 1)
  id: string;
  name: string;
  regOpenAt: number;
  battleStartAt: number;
  battleEndAt: number;
  travelSec: number; // 0: by distance (dev schedules set a fixed time)
  guilds: ThroneGuild[];
  holderGuildId: string;
  lastTick: number;
  garrison: ThroneTroops[];
  pending: ThronePending[];
  seq: number;
  log: { at: number; text: string }[];
  settled: boolean;
  winner: { guildId: string; name: string; tag: string; nation: string; reason: string } | null;
  rewardees: { [userId: string]: string };
  claimed: string[];
  number?: number; // 1 = the First Throne War (missing = 1)
  last?: ThroneLast | null; // the war before this one
  sanctums?: SanctumHold[]; // package 56 (missing = all four empty)
}

interface ThroneLast {
  id: string;
  name: string;
  winner: { guildId: string; name: string; tag: string; nation: string; reason: string } | null;
  formNation: string; // the Wonder's form, kept through wars nobody won
  rewardees: { [userId: string]: string };
  claimed: string[];
}

interface ThroneSchedule { weekday: number; hourUtc: number; durationMin: number; paused: boolean; }

function throneSchedule(nk: nkruntime.Nakama): ThroneSchedule {
  const cfg = readConfig(nk, 'throne_schedule') || {};
  const pick = (v: any, d: number) => (v === undefined || v === null ? d : Number(v));
  return { weekday: pick(cfg.weekday, THRONE_SCHEDULE.weekday), hourUtc: pick(cfg.hourUtc, THRONE_SCHEDULE.hourUtc), durationMin: pick(cfg.durationMin, THRONE_SCHEDULE.durationMin), paused: cfg.paused === true };
}

function validateThroneSchedule(v: any): string {
  const whole = (x: any, lo: number, hi: number) => x === undefined || (typeof x === 'number' && Math.floor(x) === x && x >= lo && x <= hi);
  if (!whole(v.weekday, 0, 6)) return 'weekday must be 0 (Sunday) to 6 (Saturday).';
  if (!whole(v.hourUtc, 0, 23)) return 'hourUtc must be 0-23.';
  if (!whole(v.durationMin, 10, 240)) return 'durationMin must be 10-240.';
  if (v.paused !== undefined && typeof v.paused !== 'boolean') return 'paused must be true or false.';
  return '';
}

// The first weekly slot that leaves Guilds enough time to register.
function nextThroneStart(now: number, s: ThroneSchedule): number {
  const day = Math.floor(now / 86400);
  for (let i = 0; i < 15; i++) {
    // Day 0 of the epoch (1970-01-01) was a Thursday (4).
    const start = (day + i) * 86400 + s.hourUtc * 3600;
    if ((day + i + 4) % 7 === s.weekday && start - now >= THRONE_MIN_REGISTRATION_SEC) return start;
  }
  return now + 7 * 86400;
}

function throneRolloverDue(war: ThroneWar, now: number): boolean {
  return war.settled && war.pending.length === 0 && now >= war.battleEndAt + THRONE_RESULT_SEC;
}

// Replaces a finished war by the next one, in place: callers hold and write the same object.
function rollThroneWar(nk: nkruntime.Nakama, war: ThroneWar, now: number): boolean {
  if (!throneRolloverDue(war, now)) return false;
  const s = throneSchedule(nk);
  if (s.paused) return false;
  const start = nextThroneStart(now, s);
  const n = (war.number || 1) + 1;
  const last: ThroneLast = { id: war.id, name: war.name, winner: war.winner, formNation: wonderForm(war).nation, rewardees: war.rewardees, claimed: war.claimed };
  const next = newWar(`throne_war_${n}_${start}`, now, start, start + s.durationMin * 60, 0);
  for (const k in next) (war as any)[k] = (next as any)[k];
  war.name = `Throne War ${n}`;
  war.number = n;
  war.last = last;
  return true;
}

function defaultWar(now: number): ThroneWar {
  // Soft-launch default: registration now, battle tomorrow 12:00 UTC for one hour.
  const day = 86400;
  const start = Math.floor(now / day) * day + day + 12 * 3600;
  return newWar('throne_war_1', now, start, start + 3600, 0);
}

function newWar(id: string, regOpenAt: number, start: number, end: number, travelSec: number): ThroneWar {
  return { id: id, name: 'First Throne War', regOpenAt: regOpenAt, battleStartAt: start, battleEndAt: end, travelSec: travelSec, guilds: [], holderGuildId: '', lastTick: start, garrison: [], pending: [], seq: 0, log: [], settled: false, winner: null, rewardees: {}, claimed: [] };
}

// Each Kingdom fights its own Throne War for its own Central Wonder.
function throneKey(realm: number): string {
  return realmKey(realm, THRONE_KEY);
}

function readWar(nk: nkruntime.Nakama, now: number, realm: number): { war: ThroneWar; version: string } {
  const objs = nk.storageRead([{ collection: EVENTS_COLLECTION, key: throneKey(realm), userId: SYSTEM_USER_ID }]);
  const war = objs.length === 0 ? defaultWar(now) : (objs[0].value as ThroneWar);
  war.realm = realm;
  return { war: war, version: objs.length === 0 ? '*' : objs[0].version };
}

function commitWar(nk: nkruntime.Nakama, war: ThroneWar, version: string, kingdoms: KingdomState[]): void {
  const writes: nkruntime.StorageWriteRequest[] = [{ collection: EVENTS_COLLECTION, key: throneKey(war.realm || 1), userId: SYSTEM_USER_ID, value: war, version: version, permissionRead: 0, permissionWrite: 0 }];
  for (let i = 0; i < kingdoms.length; i++) writes.push(kingdomWrite(kingdoms[i]));
  let acks: nkruntime.StorageWriteAck[];
  try {
    acks = nk.storageWrite(writes);
  } catch (e) {
    throw new Error('The Throne War changed while this was being sent (another request got there first). Retry with the same requestId.');
  }
  for (let i = 0; i < acks.length; i++) {
    for (let j = 0; j < kingdoms.length; j++) if (acks[i].collection === KINGDOM_COLLECTION && acks[i].userId === kingdoms[j].userId) kingdoms[j]._version = acks[i].version;
  }
}

function warPhase(war: ThroneWar, now: number): string {
  if (now < war.battleStartAt) return 'registration';
  return now < war.battleEndAt ? 'battle' : 'ended';
}

function warGuild(war: ThroneWar, guildId: string): ThroneGuild | null {
  return war.guilds.filter((g) => g.guildId === guildId)[0] || null;
}

function warLog(war: ThroneWar, at: number, text: string): void {
  war.log = [{ at: at, text: text }].concat(war.log || []).slice(0, THRONE_LOG_KEEP);
}

function garrisonPower(war: ThroneWar): number {
  let p = 0;
  for (let i = 0; i < war.garrison.length; i++) p += war.garrison[i].power;
  return p;
}

// Points for the holder up to `to` (never past the close).
function accrue(war: ThroneWar, to: number): void {
  const until = Math.min(to, war.battleEndAt);
  const from = Math.max(war.lastTick, war.battleStartAt);
  if (until > from && war.holderGuildId) {
    const gain = until - from;
    war.guilds = war.guilds.map((g) => (g.guildId === war.holderGuildId ? shallowWith(g, { score: g.score + gain }) : g));
  }
  if (until > from) accrueSanctums(war, until - from); // package 56: half a point a second for each Sanctum held
  if (until > war.lastTick) war.lastTick = until;
}

interface WarCache { caller: KingdomState; kingdoms: { [id: string]: KingdomState } }

function warKingdom(nk: nkruntime.Nakama, c: WarCache, id: string): KingdomState | null {
  if (id === c.caller.userId) return c.caller;
  if (!c.kingdoms[id]) {
    const k = loadKingdom(nk, id);
    if (!k) return null;
    c.kingdoms[id] = k;
  }
  return c.kingdoms[id];
}

function patchMarch(nk: nkruntime.Nakama, c: WarCache, ownerId: string, marchId: string, patch: (m: PvpMarch) => any): void {
  const k = warKingdom(nk, c, ownerId);
  if (!k) return;
  k.pvpMarches = (k.pvpMarches || []).map((m) => (m.id === marchId ? shallowWith(m, patch(m)) : m));
}

function sendHome(nk: nkruntime.Nakama, c: WarCache, t: ThroneTroops, at: number, travel: number, outcome: string, extraWounded: MarchTroops): void {
  patchMarch(nk, c, t.ownerId, t.marchId, (m) => ({ status: 'returning', returnAt: at + travel, outcome: outcome, wounded: addTroops(m.wounded || emptyTroops(), extraWounded) }));
}

function resolveArrival(nk: nkruntime.Nakama, c: WarCache, war: ThroneWar, p: ThronePending): void {
  const at = p.arriveAt;
  if (at >= war.battleEndAt) {
    sendHome(nk, c, p, at, p.travelSec, 'closed', emptyTroops());
    addPvpReport(warKingdom(nk, c, p.ownerId) as KingdomState, { kind: 'attack', title: `Your march reached the ${p.target && p.target !== 'wonder' ? sanctumDef(p.target).name : 'Wonder'} after the war closed`, lines: ['No battle; your troops are marching home.'], outcome: 'closed' }, at);
    return;
  }
  if (p.target && p.target !== 'wonder') { resolveSanctumArrival(nk, c, war, p); return; } // package 56
  const station = (troops: MarchTroops, power: number) => {
    war.garrison = war.garrison.concat([{ marchId: p.marchId, ownerId: p.ownerId, ownerName: p.ownerName, guildId: p.guildId, troops: troops, power: power }]);
    patchMarch(nk, c, p.ownerId, p.marchId, () => ({ status: 'stationed', outcome: 'stationed' }));
  };
  const g = warGuild(war, p.guildId) as ThroneGuild;
  if (!war.holderGuildId || war.holderGuildId === p.guildId) {
    const took = !war.holderGuildId;
    war.holderGuildId = p.guildId;
    station(p.troops, p.power);
    if (took) warLog(war, at, `[${g.tag}] ${p.ownerName} occupied the Wonder.`);
    return;
  }
  // Battle against the garrison.
  const def = garrisonPower(war);
  const ratio = def > 0 ? p.power / def : 99;
  const win = ratio >= 1;
  const atkWounded = scaleTroops(p.troops, win ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6);
  const defFrac = win ? 0.5 : Math.max(0.05, Math.min(0.3, 0.3 * ratio));
  const holder = warGuild(war, war.holderGuildId) as ThroneGuild;
  if (win) {
    for (let i = 0; i < war.garrison.length; i++) {
      const t = war.garrison[i];
      const w = scaleTroops(t.troops, defFrac);
      sendHome(nk, c, t, at, p.travelSec, 'driven out', w);
      addPvpReport(warKingdom(nk, c, t.ownerId) as KingdomState, { kind: 'defense', title: `[${g.tag}] took the Wonder from your Guild`, lines: [`Their ${p.power} power beat your garrison's ${def}. ${totalTroops(w)} of your troops were wounded; the rest are marching home.`], outcome: 'defeat' }, at);
    }
    war.garrison = [];
    war.holderGuildId = p.guildId;
    const left = subTroops(p.troops, atkWounded);
    patchMarch(nk, c, p.ownerId, p.marchId, (m) => ({ wounded: addTroops(m.wounded || emptyTroops(), atkWounded) }));
    station(left, Math.round(p.power * (1 - (totalTroops(atkWounded) / Math.max(1, totalTroops(p.troops))))));
    warLog(war, at, `[${g.tag}] ${p.ownerName} took the Wonder from [${holder.tag}] (${p.power} vs ${def}).`);
  } else {
    sendHome(nk, c, p, at, p.travelSec, 'repelled', atkWounded);
    war.garrison = war.garrison.map((t) => {
      const w = scaleTroops(t.troops, defFrac);
      if (totalTroops(w) === 0) return t;
      patchMarch(nk, c, t.ownerId, t.marchId, (m) => ({ wounded: addTroops(m.wounded || emptyTroops(), w) }));
      return shallowWith(t, { troops: subTroops(t.troops, w), power: Math.round(t.power * (1 - defFrac)) });
    });
    warLog(war, at, `[${holder.tag}] held the Wonder against [${g.tag}] ${p.ownerName} (${def} vs ${p.power}).`);
  }
  addPvpReport(warKingdom(nk, c, p.ownerId) as KingdomState, { kind: 'attack', title: win ? 'You took the Central Wonder' : 'Repelled at the Central Wonder', lines: [`Your ${p.power} power vs the garrison's ${def} (ratio ${(Math.round(ratio * 100) / 100).toFixed(2)}).`, `${totalTroops(atkWounded)} of your troops were wounded.`], outcome: win ? 'victory' : 'defeat' }, at);
}

function closeWar(nk: nkruntime.Nakama, c: WarCache, war: ThroneWar): void {
  const end = war.battleEndAt;
  for (let i = 0; i < war.garrison.length; i++) sendHome(nk, c, war.garrison[i], end, war.travelSec || 30, 'war over', emptyTroops());
  war.garrison = [];
  const hs = sanctumHolds(war); // package 56
  for (let i = 0; i < hs.length; i++) for (let j = 0; j < hs[i].garrison.length; j++) sendHome(nk, c, hs[i].garrison[j], end, war.travelSec || 30, 'war over', emptyTroops());
  war.sanctums = [];
  const sorted = war.guilds.slice().sort((a, b) => b.score - a.score);
  let winner: ThroneGuild | null = null;
  let reason = '';
  if (sorted.length > 0 && sorted[0].score > 0) {
    if (sorted.length > 1 && sorted[1].score === sorted[0].score) {
      winner = war.holderGuildId ? warGuild(war, war.holderGuildId) : null;
      reason = winner ? `Tied on ${sorted[0].score} points; [${winner.tag}] held the Wonder at the close.` : `Tied on ${sorted[0].score} points with the Wonder empty at the close: a draw.`;
    } else {
      winner = sorted[0];
      reason = `[${winner.tag}] scored ${winner.score} points${sorted.length > 1 ? ` to ${sorted[1].score}` : ''}.`;
    }
  } else reason = 'No Guild held the Wonder.';
  war.winner = winner ? { guildId: winner.guildId, name: winner.name, tag: winner.tag, nation: winner.nation, reason: reason } : { guildId: '', name: '', tag: '', nation: '', reason: reason };
  const rewardees: { [u: string]: string } = {};
  for (let i = 0; i < war.guilds.length; i++) {
    const gd = loadGuild(nk, war.guilds[i].guildId);
    if (!gd) continue;
    for (let j = 0; j < gd.members.length; j++) rewardees[gd.members[j].userId] = winner && winner.guildId === gd.id ? 'victor' : 'contender';
  }
  war.rewardees = rewardees;
  war.settled = true;
  warLog(war, end, winner ? `The war is over: [${winner.tag}] ${winner.name} wins. ${reason}` : `The war is over. ${reason}`);
  // Package 25: the result goes into the Kingdom Chronicle (once per war, keyed by its id).
  chronicleAdd(nk, war.realm || 1, {
    key: `throne_${war.id}`, kind: 'throne',
    text: winner ? `[${winner.tag}] ${winner.name} won ${war.name || 'the Throne War'} and the Wonder took its ${winner.nation.charAt(0).toUpperCase() + winner.nation.slice(1)} form. ${reason}` : `${war.name || 'The Throne War'} ended without a winner. ${reason}`,
    guildId: winner ? winner.guildId : '', winner: winner ? { guildId: winner.guildId, name: winner.name, tag: winner.tag, nation: winner.nation } : undefined
  }, end);
}

// Resolves arrivals and scoring up to now, and closes the war once. Returns the cache of touched kingdoms.
function settleWar(nk: nkruntime.Nakama, caller: KingdomState, war: ThroneWar, now: number): { changed: boolean; kingdoms: KingdomState[] } {
  const c: WarCache = { caller: caller, kingdoms: {} };
  let changed = false;
  const due = war.pending.filter((p) => p.arriveAt <= now).sort((a, b) => a.arriveAt - b.arriveAt || a.seq - b.seq);
  if (due.length > 0) {
    war.pending = war.pending.filter((p) => p.arriveAt > now);
    for (let i = 0; i < due.length; i++) {
      accrue(war, due[i].arriveAt);
      resolveArrival(nk, c, war, due[i]);
    }
    changed = true;
  }
  const before = war.lastTick;
  accrue(war, now);
  if (war.lastTick !== before) changed = true;
  if (!war.settled && now >= war.battleEndAt && war.pending.length === 0) {
    closeWar(nk, c, war);
    changed = true;
  }
  if (rollThroneWar(nk, war, now)) changed = true;
  const ks: KingdomState[] = [];
  for (const id in c.kingdoms) ks.push(c.kingdoms[id]);
  return { changed: changed, kingdoms: ks };
}

// What the map shows under the Wonder while a war is on.
function wonderStatus(war: ThroneWar, now: number): any {
  const holder = war.holderGuildId ? warGuild(war, war.holderGuildId) : null;
  let count = 0;
  for (let i = 0; i < war.garrison.length; i++) count += totalTroops(war.garrison[i].troops);
  return { phase: warPhase(war, now), holderTag: holder && warPhase(war, now) === 'battle' ? holder.tag : '', garrison: warPhase(war, now) === 'battle' ? count : 0 };
}

function wonderForm(war: ThroneWar): { nation: string; label: string } {
  if (war.settled && war.winner && war.winner.nation) return { nation: war.winner.nation, label: WONDER_FORMS[war.winner.nation] || 'Central Wonder' };
  // Until this war is won, the Wonder keeps the form of the last one.
  if (war.last && war.last.formNation) return { nation: war.last.formNation, label: WONDER_FORMS[war.last.formNation] || 'Central Wonder' };
  return { nation: '', label: 'Central Wonder' };
}

// The reward this player can see: last war's while it is unclaimed, otherwise this war's.
function throneRewardOf(war: ThroneWar, userId: string): { source: ThroneWar | ThroneLast; kind: string; claimed: boolean } | null {
  const last = war.last;
  if (last && last.rewardees[userId] && last.claimed.indexOf(userId) < 0) return { source: last, kind: last.rewardees[userId], claimed: false };
  if (war.settled && war.rewardees[userId]) return { source: war, kind: war.rewardees[userId], claimed: war.claimed.indexOf(userId) >= 0 };
  return null;
}

function warView(nk: nkruntime.Nakama, war: ThroneWar, state: KingdomState, now: number): any {
  const g = guildOf(nk, state);
  const me = g ? memberOf(g, state.userId) : null;
  const mine = g ? warGuild(war, g.id) : null;
  const phase = warPhase(war, now);
  const reward = throneRewardOf(war, state.userId);
  const holder = war.holderGuildId ? warGuild(war, war.holderGuildId) : null;
  return {
    id: war.id, name: war.name, phase: phase,
    regOpenAt: war.regOpenAt, battleStartAt: war.battleStartAt, battleEndAt: war.battleEndAt,
    guilds: war.guilds.map((x) => ({ guildId: x.guildId, name: x.name, tag: x.tag, nation: x.nation, score: x.score, mine: !!g && x.guildId === g.id })),
    slotsLeft: THRONE_REGISTER_MAX - war.guilds.length,
    holder: holder ? { guildId: holder.guildId, name: holder.name, tag: holder.tag } : null,
    garrisonPower: garrisonPower(war),
    garrison: war.garrison.map((t) => ({ ownerName: t.ownerName, count: totalTroops(t.troops), power: t.power, mine: t.ownerId === state.userId })),
    incoming: war.pending.filter((p) => !!g && p.guildId === g.id).map((p) => ({ ownerName: p.ownerName, count: totalTroops(p.troops), arriveAt: p.arriveAt })),
    registered: !!mine,
    canRegister: phase === 'registration' && !mine && !!me && can(me, 'start_citadel') && war.guilds.length < THRONE_REGISTER_MAX,
    canMarch: phase === 'battle' && !!mine,
    travelSec: war.travelSec || Math.max(MIN_TRAVEL_SEC, Math.ceil(pathLength(routeBetween(state.coords, { x: MAP_CENTER, y: MAP_CENTER })) / TROOP_SPEED.infantry)),
    winner: war.settled ? war.winner : null,
    wonder: wonderForm(war),
    myReward: reward ? { kind: reward.kind, title: THRONE_REWARDS[reward.kind].title, cosmetic: THRONE_REWARDS[reward.kind].cosmetic, gold: THRONE_REWARDS[reward.kind].gold, claimed: reward.claimed, warName: reward.source.name } : null,
    lastWar: war.last ? { name: war.last.name, winnerTag: war.last.winner ? war.last.winner.tag : '', winnerName: war.last.winner ? war.last.winner.name : '', reason: war.last.winner ? war.last.winner.reason : '' } : null,
    nextRegistrationAt: war.settled && !throneSchedule(nk).paused ? war.battleEndAt + THRONE_RESULT_SEC : 0,
    log: war.log.slice(0, 10),
    sanctums: sanctumsView(war, state, now), // package 56
    sanctumRule: 'Each Outer Sanctum held scores half a point a second; the Wonder scores one.',
    now: now
  };
}

// Wonder marches of this player that arrived, or a war that closed with this player's troops still
// stationed: settle the war now (called from the map and PvP status).
function settleWarFor(nk: nkruntime.Nakama, state: KingdomState, now: number): void {
  const ms = state.pvpMarches || [];
  if (!ms.some((m) => m.kind === 'wonder' && (m.status === 'outbound' ? m.arriveAt <= now : m.status === 'stationed'))) return;
  const r = readWar(nk, now, realmOfState(state));
  if (r.version === '*') return;
  const s = settleWar(nk, state, r.war, now);
  if (s.changed) commitWar(nk, r.war, r.version, [state].concat(s.kingdoms));
}

// Every RPC here: read, settle, act, write once.
function withWar(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: ((state: KingdomState, war: ThroneWar, req: any, now: number) => any) | null): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const r = readWar(nk, now, realmOfState(state));
  const war = r.war;
  const s = settleWar(nk, state, war, now);
  const result = act ? act(state, war, req, now) || {} : {};
  if (act && req.requestId) logRequest(state, req.requestId, 'throne', result);
  if (act || s.changed || r.version === '*') commitWar(nk, war, r.version, [state].concat(s.kingdoms));
  result.war = warView(nk, war, state, now);
  return respond(state, result);
}

const rpcEventHub: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withWar(ctx, nk, payload, null);
};

const rpcThroneRegister: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withWar(ctx, nk, payload, (state, war, _req, now) => {
    if (warPhase(war, now) !== 'registration') throw new Error('Registration is closed.');
    const { g, me } = requireGuild(nk, state);
    requirePerm(me, 'start_citadel', 'register the Guild');
    if (warGuild(war, g.id)) throw new Error('Your Guild is already registered.');
    if (war.guilds.length >= THRONE_REGISTER_MAX) throw new Error(`The Throne War takes ${THRONE_REGISTER_MAX} Guilds and both places are taken.`);
    const leader = g.leaderId === state.userId ? state : loadKingdom(nk, g.leaderId);
    const nation = leader && leader.nation ? leader.nation : state.nation || 'indonesia';
    war.guilds = war.guilds.concat([{ guildId: g.id, name: g.name, tag: g.tag, nation: nation, registeredAt: now, score: 0 }]);
    warLog(war, now, `[${g.tag}] ${g.name} registered.`);
    return { registered: true };
  });
};

const rpcThroneMarch: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withWar(ctx, nk, payload, (state, war, req, now) => {
    if (!(ctx as any).devBot) requireMapUnlocked(state);
    if (warPhase(war, now) !== 'battle') throw new Error(now < war.battleStartAt ? 'The battle has not started.' : 'The war is over.');
    const g = guildOf(nk, state);
    if (!g || !warGuild(war, g.id)) throw new Error('Only members of a registered Guild can march on the Wonder.');
    if (marchesInUse(state) >= marchSlots(state)) throw new Error(`All ${marchSlots(state)} march slots are in use.`);
    const troops = parseTroops(req.troops);
    if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop.');
    const home = homeTroopsOf(state);
    if (troops.infantry > home.infantry || troops.ranged > home.ranged || troops.cavalry > home.cavalry) throw new Error('You do not have that many troops in the castle.');
    const target = req.target && req.target !== 'wonder' ? String(req.target) : 'wonder'; // package 56: an Outer Sanctum
    if (target !== 'wonder' && !SANCTUMS.filter((x) => x.id === target)[0]) throw new Error('Choose the Wonder or one of the four Outer Sanctums.');
    const spot = target === 'wonder' ? { x: MAP_CENTER, y: MAP_CENTER } : sanctumPoint(target);
    const travel = war.travelSec || Math.max(MIN_TRAVEL_SEC, Math.ceil(pathLength(routeBetween(state.coords, spot)) / marchSpeed(troops)));
    const seq = war.seq + 1;
    war.seq = seq;
    const id = `tw_${state.userId.slice(0, 8)}_${now}_${seq}`;
    const power = Math.round(huntPower(state, troops) * (1 + researchPercent(state, 'res_wonder_march') / 100));
    const march: PvpMarch = { id: id, kind: 'wonder', targetId: target, targetName: target === 'wonder' ? wonderForm(war).label : sanctumDef(target).name, troops: troops, power: power, departAt: now, arriveAt: now + travel, returnAt: now + 2 * travel, travelSec: travel, status: 'outbound', outcome: '', wounded: emptyTroops(), loot: { food: 0, timber: 0, gold: 0 }, fromX: state.coords.x, fromY: state.coords.y, targetX: spot.x, targetY: spot.y };
    setHomeTroops(state, subTroops(home, troops));
    state.pvpMarches = (state.pvpMarches || []).concat([march]);
    war.pending = war.pending.concat([{ marchId: id, ownerId: state.userId, ownerName: state.castleName || playerName(state), guildId: g.id, troops: troops, power: power, arriveAt: now + travel, seq: seq, travelSec: travel, target: target }]);
    return { march: march };
  });
};

// Calls your garrison troops home (they stop counting for your Guild's hold).
const rpcThroneWithdraw: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withWar(ctx, nk, payload, (state, war, _req, now) => {
    const mine = war.garrison.filter((t) => t.ownerId === state.userId).concat(withdrawFromSanctums(war, state.userId, now)); // package 56
    const pend = war.pending.filter((p) => p.ownerId === state.userId);
    if (mine.length === 0 && pend.length === 0) throw new Error('You have no troops at the Wonder or the Sanctums.');
    const c: WarCache = { caller: state, kingdoms: {} };
    for (let i = 0; i < mine.length; i++) sendHome(nk, c, mine[i], now, war.travelSec || 30, 'withdrawn', emptyTroops());
    for (let i = 0; i < pend.length; i++) patchMarch(nk, c, state.userId, pend[i].marchId, (m) => ({ status: 'returning', returnAt: now + (now - m.departAt), outcome: 'recalled' }));
    war.garrison = war.garrison.filter((t) => t.ownerId !== state.userId);
    war.pending = war.pending.filter((p) => p.ownerId !== state.userId);
    if (war.garrison.length === 0 && war.holderGuildId) {
      const h = warGuild(war, war.holderGuildId) as ThroneGuild;
      warLog(war, now, `[${h.tag}] left the Wonder empty.`);
      war.holderGuildId = '';
    }
    return {};
  });
};

const rpcThroneClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withWar(ctx, nk, payload, (state, war, _req, now) => {
    const mine = throneRewardOf(war, state.userId);
    if (!mine && war.last && war.last.claimed.indexOf(state.userId) >= 0) throw new Error('You already claimed your Throne War rewards.');
    if (!mine && !war.settled) throw new Error('Rewards are given when the war is over.');
    if (!mine) throw new Error('Only members of the registered Guilds at the close receive rewards.');
    if (mine.claimed) throw new Error('You already claimed your Throne War rewards.');
    const kind = mine.kind;
    const warName = mine.source.name;
    const r = THRONE_REWARDS[kind];
    // A fresh object for the last war: changes through a nested reference are not kept.
    if (mine.source === war) war.claimed = war.claimed.concat([state.userId]);
    else war.last = shallowWith(war.last as ThroneLast, { claimed: (war.last as ThroneLast).claimed.concat([state.userId]) });
    state.resources.gold += r.gold;
    const cos = (state.cosmetics || []).slice();
    if (cos.indexOf(r.cosmetic) < 0) cos.push(r.cosmetic);
    state.cosmetics = cos;
    state.title = r.title;
    addMail(state, { category: 'system', title: `${warName}: ${r.title}`, body: `You received the ${r.title} title, the ${kind === 'victor' ? "victor's" : "contender's"} banner and ${r.gold} Gold.` }, now);
    return { claimed: { kind: kind, title: r.title, cosmetic: r.cosmetic, gold: r.gold } };
  });
};

// ---------------------------------------------------------------------------
// Local development only.
// ---------------------------------------------------------------------------
// Starts a fresh war: registration now, battle in `startIn` seconds for `duration` seconds.
const rpcDevThroneSchedule: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  const now = nowSeconds();
  const realm = req.realm !== undefined ? Math.max(1, Math.floor(Number(req.realm) || 1)) : realmOfState(ctx.userId ? loadKingdom(nk, ctx.userId) : null);
  const r = readWar(nk, now, realm);
  const start = now + Math.max(0, Math.floor(Number(req.startIn) || 60));
  const war = newWar(`throne_war_${now}`, now, start, start + Math.max(10, Math.floor(Number(req.duration) || 600)), Math.max(0, Math.floor(Number(req.travelSec) || 0)));
  war.realm = realm;
  nk.storageWrite([{ collection: EVENTS_COLLECTION, key: throneKey(realm), userId: SYSTEM_USER_ID, value: war, version: r.version, permissionRead: 0, permissionWrite: 0 }]);
  return JSON.stringify({ id: war.id, battleStartAt: war.battleStartAt, battleEndAt: war.battleEndAt });
};

// Moves the war clock forward: every time in the war and in its marches comes `seconds` sooner.
const rpcDevThroneAdvance: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const sec = Math.max(0, Math.floor(Number(req.seconds) || 0));
  const now = nowSeconds();
  const r = readWar(nk, now, realmOfState(state));
  const war = r.war;
  const c: WarCache = { caller: state, kingdoms: {} };
  const owners: string[] = [];
  for (let i = 0; i < war.pending.length; i++) if (owners.indexOf(war.pending[i].ownerId) < 0) owners.push(war.pending[i].ownerId);
  for (let i = 0; i < war.garrison.length; i++) if (owners.indexOf(war.garrison[i].ownerId) < 0) owners.push(war.garrison[i].ownerId);
  const hs = sanctumHolds(war); // package 56
  for (let i = 0; i < hs.length; i++) for (let j = 0; j < hs[i].garrison.length; j++) if (owners.indexOf(hs[i].garrison[j].ownerId) < 0) owners.push(hs[i].garrison[j].ownerId);
  for (let i = 0; i < owners.length; i++) {
    const k = warKingdom(nk, c, owners[i]);
    if (k) k.pvpMarches = (k.pvpMarches || []).map((m) => ((m.kind) === 'wonder' && m.status !== 'returning' ? shallowWith(m, { departAt: m.departAt - sec, arriveAt: m.arriveAt - sec, returnAt: m.returnAt - sec }) : m));
  }
  war.regOpenAt -= sec;
  war.battleStartAt -= sec;
  war.battleEndAt -= sec;
  war.lastTick -= sec;
  war.pending = war.pending.map((p) => shallowWith(p, { arriveAt: p.arriveAt - sec }));
  const ks: KingdomState[] = [state];
  for (const id in c.kingdoms) ks.push(c.kingdoms[id]);
  commitWar(nk, war, r.version, ks);
  return JSON.stringify({ shifted: sec });
};

// Sets Guild scores and optionally closes the battle window now (tie tests).
const rpcDevThroneSet: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const r = readWar(nk, now, realmOfState(state));
  const war = r.war;
  const s = settleWar(nk, state, war, now);
  const scores = req.scores || {};
  war.guilds = war.guilds.map((g) => (scores[g.guildId] !== undefined ? shallowWith(g, { score: Math.floor(Number(scores[g.guildId]) || 0) }) : g));
  if (req.endNow) war.battleEndAt = now;
  war.lastTick = now;
  commitWar(nk, war, r.version, [state].concat(s.kingdoms));
  return JSON.stringify({ ok: true });
};
