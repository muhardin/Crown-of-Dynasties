// Package 48: Royal appointment schedule.
//
// After a Throne War is won, the winning Guild's leader reigns as King. The King may name up to
// two Royal Stewards. Any player can apply for one of four royal posts for a one-hour slot; the
// King or a Steward approves or rejects. An approved holder gets the post's speed bonus for exactly
// that hour (it shows in the timer breakdown, and timers started in the hour keep it).
//
// Slots are whole UTC hours given as Unix time, so two players in different time zones who pick
// "the same hour" on their own clocks are talking about the same slot; each sees it in local time.
// A post has one holder per slot, and a player holds at most one post at a time. When the reign
// changes, appointments that have not started are cleared (and the holders told); one that is
// running finishes its hour.

const ROYAL_KEY = 'royal_court';
const ROYAL_SLOT_SEC = 3600;
const ROYAL_AHEAD_SEC = 72 * 3600;
const ROYAL_MAX_FUTURE = 3;
const ROYAL_MAX_STEWARDS = 2;
const ROYAL_KEEP = 200;

const ROYAL_POSTS: { [id: string]: { name: string; queue: TimerQueue; percent: number; effect: string } } = {
  chancellor: { name: 'Royal Chancellor', queue: 'construction', percent: 10, effect: 'Construction 10% faster' },
  marshal: { name: 'Grand Marshal', queue: 'training', percent: 10, effect: 'Training 10% faster' },
  scholar: { name: 'Court Scholar', queue: 'research', percent: 10, effect: 'Research 10% faster' },
  physician: { name: 'Royal Physician', queue: 'recovery', percent: 20, effect: 'Healing 20% faster' }
};

interface RoyalBooking { id: string; position: string; start: number; end: number; userId: string; name: string; status: string; tzOffsetMin: number; appliedAt: number; decidedBy: string; reignId: string }
interface RoyalCourt { reignId: string; kingId: string; kingName: string; guildTag: string; since: number; stewards: string[]; bookings: RoyalBooking[]; seq: number }
interface RoyalHold { id: string; position: string; start: number; end: number; reignId: string }

function royalHolds(state: KingdomState): RoyalHold[] {
  return ((state as any).royalHolds || []) as RoyalHold[];
}

// The bonus a player holds right now for one timer queue (0 when none). Used by timerBreakdown.
function royalPercent(state: KingdomState, queue: TimerQueue, now: number): { percent: number; label: string } {
  const h = royalHolds(state).filter((x) => x.start <= now && now < x.end && ROYAL_POSTS[x.position] && ROYAL_POSTS[x.position].queue === queue)[0];
  return h ? { percent: ROYAL_POSTS[h.position].percent, label: ROYAL_POSTS[h.position].name } : { percent: 0, label: '' };
}

// Each Kingdom has its own Royal Court, filled by the winner of its own Throne War.
function readCourt(nk: nkruntime.Nakama, realm: number): { court: RoyalCourt; version: string } {
  const objs = nk.storageRead([{ collection: EVENTS_COLLECTION, key: realmKey(realm, ROYAL_KEY), userId: SYSTEM_USER_ID }]);
  if (!objs.length) return { court: { reignId: '', kingId: '', kingName: '', guildTag: '', since: 0, stewards: [], bookings: [], seq: 0 }, version: '*' };
  return { court: JSON.parse(JSON.stringify(objs[0].value)) as RoyalCourt, version: objs[0].version }; // a plain copy (see plainFront)
}

// Who reigns, from the last settled Throne War (a dev override wins while it is set).
function reignFromWar(nk: nkruntime.Nakama, now: number, realm: number): { reignId: string; kingId: string; kingName: string; guildTag: string } | null {
  const dev = nk.storageRead([{ collection: EVENTS_COLLECTION, key: realmKey(realm, 'royal_dev_reign'), userId: SYSTEM_USER_ID }]);
  if (dev.length && (dev[0].value as any).kingId) return dev[0].value as any;
  const { war } = readWar(nk, now, realm);
  if (!war.settled || !war.winner || !war.winner.guildId) return null;
  const g = loadGuild(nk, war.winner.guildId);
  if (!g) return null;
  const k = loadKingdom(nk, g.leaderId);
  return { reignId: war.id, kingId: g.leaderId, kingName: k ? playerName(k) : 'the King', guildTag: g.tag };
}

// Brings the court up to the current reign. On a change, unstarted appointments are cleared from
// the court and from their holders' kingdoms.
function syncCourt(nk: nkruntime.Nakama, now: number, realm: number): RoyalCourt {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { court, version } = readCourt(nk, realm);
    const r = reignFromWar(nk, now, realm);
    if (!r || r.reignId === court.reignId) return court;
    const cleared = court.bookings.filter((b) => b.status === 'pending' || (b.status === 'approved' && b.start > now));
    const writes: nkruntime.StorageWriteRequest[] = [];
    const touched: { [u: string]: KingdomState } = {};
    for (let i = 0; i < cleared.length; i++) {
      const b = cleared[i];
      const wasApproved = b.status === 'approved';
      b.status = 'cleared';
      if (!wasApproved) continue; // an undecided application is simply closed
      if (!touched[b.userId]) { const k = loadKingdom(nk, b.userId); if (k) touched[b.userId] = k; }
      const k = touched[b.userId];
      if (!k) continue;
      (k as any).royalHolds = royalHolds(k).filter((h) => h.id !== b.id);
      addMail(k, { category: 'system', title: 'Royal appointment cleared', body: `A new reign began, so your ${ROYAL_POSTS[b.position].name} slot that had not started was cleared.` }, now);
    }
    for (const u in touched) writes.push(kingdomWrite(touched[u]));
    const next: RoyalCourt = { reignId: r.reignId, kingId: r.kingId, kingName: r.kingName, guildTag: r.guildTag, since: now, stewards: [], bookings: court.bookings, seq: court.seq };
    writes.push({ collection: EVENTS_COLLECTION, key: realmKey(realm, ROYAL_KEY), userId: SYSTEM_USER_ID, value: next, version: version, permissionRead: 0, permissionWrite: 0 });
    try { nk.storageWrite(writes); return next; } catch (e) { /* someone else synced: read again */ }
  }
  throw new Error('The royal court is busy. Try again.');
}

function royalRole(court: RoyalCourt, userId: string): string {
  if (court.kingId && court.kingId === userId) return 'king';
  if (court.stewards.indexOf(userId) >= 0) return 'steward';
  return 'subject';
}

function slotLabel(start: number, tzOffsetMin: number): string {
  const d = new Date((start + tzOffsetMin * 60) * 1000);
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  const sign = tzOffsetMin >= 0 ? '+' : '-';
  const off = Math.abs(tzOffsetMin);
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:00 (UTC${sign}${Math.floor(off / 60)}${off % 60 ? ':' + p(off % 60) : ''})`;
}

function courtView(court: RoyalCourt, state: KingdomState, now: number, tzOffsetMin: number): any {
  const role = royalRole(court, state.userId);
  const live = court.bookings.filter((b) => b.end > now && (b.status === 'approved' || b.status === 'pending'));
  const mine = court.bookings.filter((b) => b.userId === state.userId).slice(-10).reverse();
  return {
    reignId: court.reignId, king: court.kingId ? { userId: court.kingId, name: court.kingName, guildTag: court.guildTag } : null,
    role: role, stewards: court.stewards, canDecide: role === 'king' || role === 'steward',
    posts: Object.keys(ROYAL_POSTS).map((id) => ({ id: id, name: ROYAL_POSTS[id].name, effect: ROYAL_POSTS[id].effect })),
    schedule: live.filter((b) => b.status === 'approved').sort((a, b) => a.start - b.start).map((b) => ({ id: b.id, position: b.position, start: b.start, end: b.end, name: b.name, label: slotLabel(b.start, tzOffsetMin), running: b.start <= now })),
    pending: role === 'subject' ? [] : live.filter((b) => b.status === 'pending').map((b) => ({ id: b.id, position: b.position, start: b.start, name: b.name, label: slotLabel(b.start, tzOffsetMin), applicantLabel: slotLabel(b.start, b.tzOffsetMin) })),
    mine: mine.map((b) => ({ id: b.id, position: b.position, start: b.start, end: b.end, status: b.status, label: slotLabel(b.start, tzOffsetMin) })),
    marks: royalMarksView(court, now),
    markKinds: Object.keys(ROYAL_MARKS).map((id) => ({ id: id, name: ROYAL_MARKS[id].name, effect: ROYAL_MARKS[id].effect })),
    active: royalHolds(state).filter((h) => h.start <= now && now < h.end).map((h) => ({ position: h.position, name: ROYAL_POSTS[h.position].name, endsAt: h.end })),
    rules: [
      'Slots are whole hours, shown in your time; up to 72 hours ahead.',
      'One holder per post per hour, and one post at a time per player; up to 3 upcoming slots each.',
      'The King or a Royal Steward approves. A new reign clears slots that have not started.'
    ]
  };
}

function withCourt(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: (state: KingdomState, court: RoyalCourt, req: any, now: number) => { kingdoms?: KingdomState[]; result?: any }): string {
  const req = parsePayload(payload);
  const tz = Math.max(-720, Math.min(840, Math.round(Number(req.tzOffsetMin || 0))));
  for (let attempt = 0; attempt < 6; attempt++) {
    const now = nowSeconds();
    const state = requireKingdom(ctx, nk);
    syncCourt(nk, now, realmOfState(state));
    const { court, version } = readCourt(nk, realmOfState(state));
    const out = act(state, court, req, now);
    court.bookings = court.bookings.slice(-ROYAL_KEEP);
    const writes: nkruntime.StorageWriteRequest[] = [{ collection: EVENTS_COLLECTION, key: realmKey(realmOfState(state), ROYAL_KEY), userId: SYSTEM_USER_ID, value: court, version: version, permissionRead: 0, permissionWrite: 0 }];
    for (const k of out.kingdoms || []) writes.push(kingdomWrite(k));
    if (!out.kingdoms || out.kingdoms.indexOf(state) < 0) writes.push(kingdomWrite(state));
    try { nk.storageWrite(writes); } catch (e) { continue; }
    return respond(state, shallowWith(out.result || {}, { court: courtView(court, state, now, tz) }));
  }
  throw new Error('The royal court is busy. Try again.');
}

const rpcRoyalView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCourt(ctx, nk, payload, () => ({}));
};

const rpcRoyalApply: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCourt(ctx, nk, payload, (state, court, req, now) => {
    if (!court.kingId) throw new Error('No one reigns yet. Royal posts open after a Throne War is won.');
    const position = String(req.position || '');
    if (!ROYAL_POSTS[position]) throw new Error('Choose a royal post.');
    const start = Math.floor(Number(req.start || 0));
    if (start % ROYAL_SLOT_SEC !== 0) throw new Error('A slot starts on the hour.');
    if (start + ROYAL_SLOT_SEC <= now) throw new Error('That hour has passed.');
    if (start > now + ROYAL_AHEAD_SEC) throw new Error('Slots can be booked up to 72 hours ahead.');
    const live = court.bookings.filter((b) => (b.status === 'approved' || b.status === 'pending') && b.end > now);
    if (live.some((b) => b.position === position && b.start === start && b.status === 'approved')) throw new Error(`${ROYAL_POSTS[position].name} is already taken for that hour.`);
    const mineLive = live.filter((b) => b.userId === state.userId);
    if (mineLive.some((b) => b.start < start + ROYAL_SLOT_SEC && start < b.end)) throw new Error('You already hold or applied for a post in that hour.');
    if (mineLive.length >= ROYAL_MAX_FUTURE) throw new Error(`You can hold or apply for at most ${ROYAL_MAX_FUTURE} upcoming slots.`);
    court.seq = (court.seq || 0) + 1;
    const tz = Math.max(-720, Math.min(840, Math.round(Number(req.tzOffsetMin || 0))));
    const b: RoyalBooking = { id: `rb${court.seq}_${start}`, position: position, start: start, end: start + ROYAL_SLOT_SEC, userId: state.userId, name: playerName(state), status: 'pending', tzOffsetMin: tz, appliedAt: now, decidedBy: '', reignId: court.reignId };
    court.bookings.push(b);
    return { result: { applied: { id: b.id, label: slotLabel(start, tz) } } };
  });
};

const rpcRoyalDecide: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCourt(ctx, nk, payload, (state, court, req, now) => {
    const role = royalRole(court, state.userId);
    if (role === 'subject') throw new Error('Only the King or a Royal Steward decides applications.');
    const b = court.bookings.filter((x) => x.id === String(req.bookingId || ''))[0];
    if (!b) throw new Error('No such application.');
    if (b.status !== 'pending') return { result: { already: true } };
    if (b.end <= now) throw new Error('That hour has passed.');
    b.decidedBy = state.userId;
    if (!req.approve) { b.status = 'rejected'; return { result: { decided: 'rejected' } }; }
    const clash = court.bookings.filter((x) => x.status === 'approved' && x.end > now && ((x.position === b.position && x.start === b.start) || (x.userId === b.userId && x.start < b.end && b.start < x.end)))[0];
    if (clash) throw new Error(clash.userId === b.userId ? 'That player already holds a post in that hour.' : `${ROYAL_POSTS[b.position].name} is already taken for that hour.`);
    b.status = 'approved';
    // Other applications for the same post and hour are turned down.
    court.bookings.forEach((x) => { if (x.id !== b.id && x.status === 'pending' && x.position === b.position && x.start === b.start) { x.status = 'rejected'; x.decidedBy = state.userId; } });
    const holder = b.userId === state.userId ? state : loadKingdom(nk, b.userId);
    if (!holder) throw new Error('That player was not found.');
    (holder as any).royalHolds = royalHolds(holder).filter((h) => h.end > now).concat([{ id: b.id, position: b.position, start: b.start, end: b.end, reignId: b.reignId }]);
    addMail(holder, { category: 'system', title: `Appointed ${ROYAL_POSTS[b.position].name}`, body: `${playerName(state)} approved your slot: ${slotLabel(b.start, b.tzOffsetMin)}. ${ROYAL_POSTS[b.position].effect} for that hour.` }, now);
    return { kingdoms: holder === state ? [state] : [state, holder], result: { decided: 'approved' } };
  });
};

// The King names or removes a Royal Steward (a Steward can decide applications, nothing else).
const rpcRoyalSteward: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCourt(ctx, nk, payload, (state, court, req) => {
    if (royalRole(court, state.userId) !== 'king') throw new Error('Only the King names Royal Stewards.');
    const uid = String(req.userId || '');
    if (!uid || uid === state.userId) throw new Error('Choose another player.');
    if (req.remove) court.stewards = court.stewards.filter((s) => s !== uid);
    else {
      if (court.stewards.indexOf(uid) >= 0) return { result: { already: true } };
      if (court.stewards.length >= ROYAL_MAX_STEWARDS) throw new Error(`The King can name at most ${ROYAL_MAX_STEWARDS} Stewards.`);
      if (!loadKingdom(nk, uid)) throw new Error('That player was not found.');
      court.stewards.push(uid);
    }
    return {};
  });
};

// Dev only: set who reigns (a new reignId starts a new reign), or go back to the Throne War result.
const rpcDevRoyal: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  if (req.shiftHolds) {
    // Move the caller's appointments earlier by N seconds (to see a slot start and end).
    const state = requireKingdom(ctx, nk);
    const s = Number(req.shiftHolds);
    (state as any).royalHolds = royalHolds(state).map((h) => shallowWith(h, { start: h.start - s, end: h.end - s }));
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ holds: (state as any).royalHolds });
  }
  let realm = realmOfState(ctx.userId ? loadKingdom(nk, ctx.userId) : null);
  if (req.clear) nk.storageDelete([{ collection: EVENTS_COLLECTION, key: realmKey(realm, 'royal_dev_reign'), userId: SYSTEM_USER_ID }]);
  else {
    const k = loadKingdom(nk, String(req.kingId || ''));
    if (!k) throw new Error('No such king.');
    realm = realmOfState(k);
    nk.storageWrite([{ collection: EVENTS_COLLECTION, key: realmKey(realm, 'royal_dev_reign'), userId: SYSTEM_USER_ID, value: { reignId: String(req.reignId || 'dev_reign'), kingId: k.userId, kingName: playerName(k), guildTag: 'DEV' }, permissionRead: 0, permissionWrite: 0 }]);
  }
  const court = syncCourt(nk, nowSeconds(), realm);
  return JSON.stringify({ reignId: court.reignId, kingId: court.kingId });
};
