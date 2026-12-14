// Background settlement (Milestone C finishing pass).
//
// Castle arrivals, Dark Citadel rallies and the Throne War used to resolve only when someone
// involved opened a screen. One server-side match ("settler") now ticks and settles whatever is due,
// so reports, wounds, loot and scores land on time even when every player is offline.
//
// Everything goes through the same settle functions and versioned writes as the RPCs: if a player's
// request gets there first, the write conflicts, the sweep skips that item, and the next sweep sees
// it already settled. Nothing is settled twice.

const SETTLER_MODULE = 'settler';
const SETTLER_LABEL = 'cod_settler';
const SETTLER_TICK_RATE = 1;          // ticks per second
const SETTLER_SWEEP_EVERY = 3;        // sweep every 3 ticks
const SETTLER_MAX = 5000; // castles with attacks on the way, and Guilds with a rally, per sweep
const SETTLER_SCORE_EVERY_SEC = 30;   // bank Wonder score at most this often (arrivals and the close are immediate)

// Stands in for "the player who made the request". It never matches a real player and is never
// written: only the kingdoms the settle functions loaded are.
function settlerCaller(): KingdomState {
  return { userId: '__settler__' } as any as KingdomState;
}

function isConflict(e: any): boolean {
  return String(e && e.message ? e.message : e).indexOf('another request') >= 0;
}

interface SweepResult {
  castles: number;
  rallies: number;
  war: boolean;
  errors: number;
}

function sweepCastles(nk: nkruntime.Nakama, logger: nkruntime.Logger, now: number, out: SweepResult): void {
  const objs = newestRecords(nk, INBOUND_COLLECTION, SETTLER_MAX, "jsonb_array_length(COALESCE(value->'entries', '[]'::jsonb)) > 0");
  for (let i = 0; i < objs.length; i++) {
    const doc = objs[i].value as InboundDoc;
    if (!(doc.entries || []).some((e) => e.arriveAt <= now)) continue;
    const defender = loadKingdom(nk, objs[i].key);
    if (!defender) continue;
    try {
      if (settleCastle(nk, defender, objs[i].key, now)) out.castles++;
    } catch (e) {
      if (!isConflict(e)) { out.errors++; logger.warn('settler: castle %s: %s', objs[i].key, String(e)); }
    }
  }
}

function rallyDue(g: Guild, now: number): boolean {
  const r = g.citadel && g.citadel.rally;
  if (!r) return false;
  return (r.status === 'gathering' && now >= r.departAt) || (r.status === 'marching' && now >= r.returnAt);
}

function sweepRallies(nk: nkruntime.Nakama, logger: nkruntime.Logger, now: number, out: SweepResult): void {
  const objs = newestRecords(nk, GUILD_COLLECTION, SETTLER_MAX, "value->'citadel'->'rally'->>'status' IN ('gathering', 'marching')");
  for (let i = 0; i < objs.length; i++) {
    if (!rallyDue(objs[i].value as Guild, now)) continue;
    const g = loadGuild(nk, objs[i].key);
    if (!g || !rallyDue(g, now)) continue;
    try {
      const touched = settleCitadel(nk, settlerCaller(), g, now);
      if (touched) { commitGuild(nk, g, touched); out.rallies++; }
    } catch (e) {
      if (!isConflict(e) && String(e).indexOf('changed while') < 0) { out.errors++; logger.warn('settler: rally %s: %s', objs[i].key, String(e)); }
    }
  }
}

// Every Kingdom fights its own Throne War.
function sweepWar(nk: nkruntime.Nakama, logger: nkruntime.Logger, now: number, out: SweepResult): void {
  const realms = existingRealms(nk);
  for (let i = 0; i < realms.length; i++) sweepWarIn(nk, logger, now, out, realms[i]);
}

function sweepWarIn(nk: nkruntime.Nakama, logger: nkruntime.Logger, now: number, out: SweepResult, realm: number): void {
  const r = readWar(nk, now, realm);
  if (r.version === '*') return;
  const war = r.war;
  // Only when something is due: an arrival, a close, or score to bank during the battle.
  const due = war.pending.some((p) => p.arriveAt <= now) || (!war.settled && now >= war.battleEndAt) || (warPhase(war, now) === 'battle' && !!war.holderGuildId && now - war.lastTick >= SETTLER_SCORE_EVERY_SEC) || throneRolloverDue(war, now);
  if (!due) return;
  try {
    const s = settleWar(nk, settlerCaller(), war, now);
    if (s.changed) { commitWar(nk, war, r.version, s.kingdoms); out.war = true; }
  } catch (e) {
    if (!isConflict(e)) { out.errors++; logger.warn('settler: war (Kingdom %d): %s', realm, String(e)); }
  }
}

function settleEverythingDue(nk: nkruntime.Nakama, logger: nkruntime.Logger, now: number): SweepResult {
  const out: SweepResult = { castles: 0, rallies: 0, war: false, errors: 0 };
  sweepCastles(nk, logger, now, out);
  sweepRallies(nk, logger, now, out);
  sweepWar(nk, logger, now, out);
  return out;
}

// ---------------------------------------------------------------------------
// The match that runs the sweep. No players join it.
// ---------------------------------------------------------------------------

const settlerInit: nkruntime.MatchInitFunction<any> = function (_ctx, _logger, _nk, _params) {
  return { state: { ticks: 0 }, tickRate: SETTLER_TICK_RATE, label: SETTLER_LABEL };
};

const settlerJoinAttempt: nkruntime.MatchJoinAttemptFunction<any> = function (_ctx, _logger, _nk, _d, _tick, state, _presence, _meta) {
  return { state: state, accept: false, rejectMessage: 'This is a server process.' };
};

const settlerJoin: nkruntime.MatchJoinFunction<any> = function (_ctx, _logger, _nk, _d, _tick, state, _presences) {
  return { state: state };
};

const settlerLeave: nkruntime.MatchLeaveFunction<any> = function (_ctx, _logger, _nk, _d, _tick, state, _presences) {
  return { state: state };
};

const settlerLoop: nkruntime.MatchLoopFunction<any> = function (ctx, logger, nk, _d, tick, state, _messages) {
  if (tick % SETTLER_SWEEP_EVERY === 0) {
    pushSweep(nk, logger, ctx.env, nowSeconds()); // package 50: held notices and the day's event
    try {
      const r = settleEverythingDue(nk, logger, nowSeconds());
      if (r.castles || r.rallies || r.war) logger.info('settler: %d castle(s), %d rally(ies), war %s', r.castles, r.rallies, r.war ? 'updated' : '-');
    } catch (e) {
      logger.error('settler sweep failed: %s', String(e));
    }
  }
  return { state: state };
};

const settlerTerminate: nkruntime.MatchTerminateFunction<any> = function (_ctx, _logger, _nk, _d, _tick, state, _grace) {
  return { state: state };
};

const settlerSignal: nkruntime.MatchSignalFunction<any> = function (_ctx, _logger, _nk, _d, _tick, state, data) {
  return { state: state, data: data };
};

// Starts the settler unless one is already running.
function ensureSettler(nk: nkruntime.Nakama, logger: nkruntime.Logger): string {
  const running = nk.matchList(1, true, SETTLER_LABEL, 0, 100);
  if (running.length > 0) return running[0].matchId;
  const id = nk.matchCreate(SETTLER_MODULE, {});
  logger.info('settler started: %s', id);
  return id;
}

// Dev: run one sweep now and report what it settled (tests use it instead of waiting for a tick).
const rpcDevSettleNow: nkruntime.RpcFunction = function (ctx, logger, nk, _payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const matchId = ensureSettler(nk, logger);
  const r = settleEverythingDue(nk, logger, nowSeconds());
  return JSON.stringify({ settled: r, settler: matchId });
};
