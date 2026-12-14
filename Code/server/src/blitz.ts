// Package 44: Blitz Kingdoms (design: 7-day mini-seasons at 5x speed where everyone starts equal).
//
// A player who joins gets a second castle with its own server account, so the main castle is never
// touched: the same start kit for everyone, no purchases, no items carried in or out. Training,
// building, research, healing, marches, gathering and production run 5 times faster. The final
// ranking is by Might; rewards are claimed by the main castle.
//
// The Blitz account's sign-in id is random and stays on the server (a guessable id would let anyone
// sign in to it). `blitz_enter` hands the main account a short session for it.

const BLITZ_COLLECTION = 'blitz';
const BLITZ_SEASON_KEY = 'season';
const BLITZ_ACCOUNTS = 'blitz_accounts';
const BLITZ_REALM_BASE = 9000; // far above normal Kingdoms, and not in the Kingdom registry
const BLITZ_SPEED = 5;
const BLITZ_DAYS = 7;
const BLITZ_SESSION_SEC = 6 * 3600;
const BLITZ_MIN_CASTLE = 5; // the main castle must reach this level first
const BLITZ_REWARD_MIGHT = 1500; // a little real play is needed for any reward
// Balance pass (2026-12-14): the Speedup (60m) these rewards give did not exist in the item list, so
// it never reached the Bag; inventory.ts now defines it. Gems checked against the approved free-Gem
// budget (about 270 a week): most players get 40 a season, the champion about two weeks' worth.
const BLITZ_REWARDS: { upTo: number; name: string; gems: number; items: { [id: string]: number } }[] = [
  { upTo: 1, name: 'Champion', gems: 500, items: { item_speedup_60m: 10 } },
  { upTo: 3, name: 'Top 3', gems: 300, items: { item_speedup_60m: 6 } },
  { upTo: 10, name: 'Top 10', gems: 200, items: { item_speedup_60m: 4 } },
  { upTo: 50, name: 'Top 50', gems: 100, items: { item_speedup_60m: 2 } },
  { upTo: 1000000, name: 'Everyone who played', gems: 40, items: { item_speedup_15m: 3 } }
];

interface BlitzSeason { n: number; startAt: number; endAt: number }
interface BlitzAccount { n: number; main: string; blitzId: string; secret: string; username: string }

function blitzRealm(n: number): number {
  return BLITZ_REALM_BASE + n;
}

function readBlitzSeason(nk: nkruntime.Nakama): BlitzSeason | null {
  const o = nk.storageRead([{ collection: BLITZ_COLLECTION, key: BLITZ_SEASON_KEY, userId: SYSTEM_USER_ID }]);
  return o.length ? (o[0].value as BlitzSeason) : null;
}

function isBlitz(state: KingdomState | null | undefined): boolean {
  return !!state && !!(state as any).blitz;
}

// 5 for a Blitz castle, 1 for every other castle.
function blitzSpeed(state: KingdomState): number {
  return isBlitz(state) ? BLITZ_SPEED : 1;
}

// Called whenever a castle loads for its owner. A Blitz castle closes when its season ends.
function syncBlitz(nk: nkruntime.Nakama, state: KingdomState): void {
  const b = (state as any).blitz as { n: number; endAt: number } | undefined;
  if (!b) return;
  const s = readBlitzSeason(nk);
  const endAt = s && s.n === b.n ? s.endAt : Math.min(b.endAt, nowSeconds());
  if (endAt <= nowSeconds()) throw new Error('This Blitz Kingdom has ended. Go back to your main castle for your reward.');
  (state as any).blitz = { n: b.n, endAt: endAt };
}

// For everything that is shared by all Kingdoms or that costs real money.
function refuseBlitz(state: KingdomState, what: string): void {
  if (isBlitz(state)) throw new Error(`${what} is not part of a Blitz Kingdom. Use your main castle.`);
}

function readBlitzAccount(nk: nkruntime.Nakama, n: number, main: string): BlitzAccount | null {
  const o = nk.storageRead([{ collection: BLITZ_ACCOUNTS, key: `${n}_${main}`, userId: SYSTEM_USER_ID }]);
  return o.length ? (o[0].value as BlitzAccount) : null;
}

function blitzReward(rank: number): { name: string; gems: number; items: { [id: string]: number } } {
  return BLITZ_REWARDS.filter((r) => rank <= r.upTo)[0];
}

function blitzStanding(nk: nkruntime.Nakama, n: number, blitzId: string): { top: any[]; mine: any | null } {
  ensureBoards(nk, blitzRealm(n));
  return boardRows(nk, boardId(BOARD_MIGHT, blitzRealm(n)), blitzId, 20);
}

// Seasons the main castle joined and has not been paid for.
function blitzJoined(state: KingdomState): { n: number; blitzId: string; claimed: boolean }[] {
  return (((state as any).blitzSeasons || []) as { n: number; blitzId: string; claimed: boolean }[]);
}

function blitzView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const s = readBlitzSeason(nk);
  const live = !!s && s.startAt <= now && now < s.endAt;
  const joined = blitzJoined(state);
  const cur = s ? joined.filter((j) => j.n === s.n)[0] : null;
  const board = s ? blitzStanding(nk, s.n, cur ? cur.blitzId : '') : { top: [], mine: null };
  const due = joined.filter((j) => !j.claimed && (!s || s.n !== j.n || now >= s.endAt)).map((j) => {
    const mine = blitzStanding(nk, j.n, j.blitzId).mine;
    const ok = !!mine && Number(mine.score) >= BLITZ_REWARD_MIGHT;
    return { season: j.n, rank: mine ? Number(mine.rank) : 0, might: mine ? Number(mine.score) : 0, reward: ok ? blitzReward(Number(mine.rank)) : null };
  });
  return {
    season: s ? s.n : 0, live: live, startAt: s ? s.startAt : 0, endAt: s ? s.endAt : 0, speed: BLITZ_SPEED,
    joined: !!cur, minCastle: BLITZ_MIN_CASTLE, canJoin: live && state.buildings.castle.level >= BLITZ_MIN_CASTLE,
    top: board.top.map((r) => ({ rank: Number(r.rank), name: r.name, might: Number(r.score), nation: r.meta.nation || '', mine: !!cur && r.ownerId === cur.blitzId })),
    myRank: board.mine ? Number(board.mine.rank) : 0, myMight: board.mine ? Number(board.mine.score) : 0,
    rewards: BLITZ_REWARDS.map((r) => ({ name: r.name, gems: r.gems, items: Object.keys(r.items).map((k) => ({ id: k, count: r.items[k] })) })),
    rewardMight: BLITZ_REWARD_MIGHT, due: due
  };
}

const rpcBlitzView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The season page');
  return respond(state, { blitz: blitzView(nk, state, nowSeconds()) });
};

// The same castle for everyone: level 1 buildings, 120 troops, the chosen nation's starter hero.
function createBlitzCastle(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, main: KingdomState, blitzId: string, s: BlitzSeason): void {
  const realm = blitzRealm(s.n);
  const name = playerName(main);
  if (!nk.storageRead([{ collection: CASTLE_COLLECTION, key: blitzId, userId: SYSTEM_USER_ID }]).length) {
    const spot = claimStarterCastleSpot(nk, blitzId, realm);
    const tile: any = { id: `castle_${blitzId}`, type: 'castle', x: spot.x, y: spot.y, label: name, level: 1, ownerUserId: blitzId, nation: main.nation, realm: realm };
    nk.storageWrite([{ collection: CASTLE_COLLECTION, key: blitzId, userId: SYSTEM_USER_ID, value: tile, permissionRead: 2, permissionWrite: 0 }]);
  }
  const sub: any = {};
  for (const k in ctx) sub[k] = (ctx as any)[k];
  sub.userId = blitzId;
  rpcChooseNation(sub, logger, nk, JSON.stringify({ nation: main.nation, castleName: name }));
  const b = loadKingdom(nk, blitzId) as KingdomState;
  if ((b as any).blitz) return;
  const now = nowSeconds();
  // The guided opening is done: production runs and the map is open from the first minute.
  (b as any).ftue = undefined;
  migrateKingdomState(b);
  const f = ftueOf(b);
  const stage = campaignStageIdFor(b.nation);
  if (stage) f.campaign = { [stage]: { firstClear: true, dossier: false, attempts: 1, victories: 1 } };
  b.buildings.farm.level = 1;
  b.buildings.lumberMill.level = 1;
  b.buildings.barracks.level = 1;
  b.resources = { food: 5000, timber: 5000, stone: 2000, ore: 500, gold: 5000, gems: 100 };
  b.troops = { infantry: 40, cavalry: 40, ranged: 40, siege: 0 };
  b.inventory = { item_peace_shield_4h: 1, item_speedup_15m: 3 };
  b.protection = { beginnerUntil: now + Math.floor(BEGINNER_PROTECTION_SEC / BLITZ_SPEED), postDefeatUntil: 0 };
  b.lastResourceSync = now;
  b.realm = realm;
  (b as any).blitz = { n: s.n, endAt: s.endAt };
  saveKingdom(nk, blitzId, b);
}

const rpcBlitzEnter: nkruntime.RpcFunction = function (ctx, logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'Joining again');
  const now = nowSeconds();
  const s = readBlitzSeason(nk);
  if (!s || now < s.startAt || now >= s.endAt) throw new Error('No Blitz Kingdom is open now.');
  if (state.buildings.castle.level < BLITZ_MIN_CASTLE) throw new Error(`Reach Castle Lv.${BLITZ_MIN_CASTLE} to join a Blitz Kingdom.`);
  let acc = readBlitzAccount(nk, s.n, state.userId);
  if (!acc) {
    const secret = `blitz-${nk.uuidv4()}-${nk.uuidv4()}`;
    const made = nk.authenticateCustom(secret, undefined, true);
    acc = { n: s.n, main: state.userId, blitzId: made.userId, secret: secret, username: made.username };
    try {
      nk.storageWrite([{ collection: BLITZ_ACCOUNTS, key: `${s.n}_${state.userId}`, userId: SYSTEM_USER_ID, value: acc, version: '*', permissionRead: 0, permissionWrite: 0 }]);
    } catch (e) {
      acc = readBlitzAccount(nk, s.n, state.userId) as BlitzAccount; // a repeated tap made it first
    }
  }
  createBlitzCastle(ctx, logger, nk, state, acc.blitzId, s);
  if (!blitzJoined(state).some((j) => j.n === s.n)) {
    (state as any).blitzSeasons = blitzJoined(state).slice(-9).concat([{ n: s.n, blitzId: acc.blitzId, claimed: false }]);
    saveKingdom(nk, state.userId, state);
  }
  const t = nk.authenticateTokenGenerate(acc.blitzId, acc.username, Math.min(s.endAt, now + BLITZ_SESSION_SEC));
  return JSON.stringify({ token: t.token, endAt: s.endAt, season: s.n });
};

const rpcBlitzClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The reward');
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const n = Math.floor(Number(req.season) || 0);
  const j = blitzJoined(state).filter((x) => x.n === n)[0];
  if (!j) throw new Error('You did not play that season.');
  if (j.claimed) throw new Error('That reward was already claimed.');
  const s = readBlitzSeason(nk);
  if (s && s.n === n && now < s.endAt) throw new Error('Rewards are ready when the season ends.');
  const mine = blitzStanding(nk, n, j.blitzId).mine;
  if (!mine || Number(mine.score) < BLITZ_REWARD_MIGHT) throw new Error(`Rewards need ${BLITZ_REWARD_MIGHT.toLocaleString()} Might in the Blitz Kingdom.`);
  const r = blitzReward(Number(mine.rank));
  state.resources.gems += r.gems;
  econLog(state, 'gems', r.gems, 'blitz_reward', now, `season_${n}`);
  addItems(state, r.items);
  (state as any).blitzSeasons = blitzJoined(state).map((x) => (x.n === n ? { n: x.n, blitzId: x.blitzId, claimed: true } : x));
  const result = { claimed: { season: n, rank: Number(mine.rank), name: r.name, gems: r.gems, items: r.items } };
  logRequest(state, req.requestId, 'blitz_claim', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, shallowWith(result, { blitz: blitzView(nk, state, now) }));
};

// GM: { start: true, days? } opens the next season; { end: true } closes it now.
const rpcGmBlitz: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  let s = readBlitzSeason(nk);
  if (req.start) {
    if (s && now < s.endAt) throw new Error(`Season ${s.n} is still open.`);
    const days = req.days === undefined ? BLITZ_DAYS : Math.max(1, Math.min(14, Math.floor(Number(req.days) || BLITZ_DAYS)));
    s = { n: s ? s.n + 1 : 1, startAt: now, endAt: now + days * 86400 };
  } else if (req.end) {
    if (!s || now >= s.endAt) throw new Error('No season is open.');
    s = { n: s.n, startAt: s.startAt, endAt: now };
  }
  if (req.start || req.end) {
    nk.storageWrite([{ collection: BLITZ_COLLECTION, key: BLITZ_SEASON_KEY, userId: SYSTEM_USER_ID, value: s as any, permissionRead: 0, permissionWrite: 0 }]);
    opsAudit(nk, 'gm', gm.userId, 'blitz_season', { season: s, reason: gmReason(req) }, now);
  }
  return JSON.stringify({ season: s, live: !!s && now < s.endAt, castles: s ? realmCastleCount(nk, blitzRealm(s.n)) : 0 });
};
