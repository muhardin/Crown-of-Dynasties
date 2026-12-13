// Public v1.0 package 35: Quick competitive PvP — the 5v5 Hero Arena.
//
// Heroes only: no troops march, fight, are wounded or lost. A player sets a team of up to five owned
// heroes (the first two stand in front); empty places are filled with Arena Recruits, lent at
// level 1 for the match. "Find" spends one of five daily tickets and matches an opponent's
// defense team by rating (Nakama leaderboard `arena_rating`, read around the player's own rank),
// never a Guildmate or one of the last three opponents; a sparring team of similar power stands in
// when nobody fits. "Fight" resolves the match on the server with a seeded simulation, so a retry
// returns the same result and the same rewards are granted once.
//
// Disconnects: a found match waits for 5 minutes. If the player does not fight it in time (closed
// the app, lost the connection), it is fought automatically with their saved team on their next
// Arena call — no forfeits, and no re-rolling for an easier opponent.
// Ties: after 20 rounds the side with more health left (as a share of its total) wins; within 2%
// it is a draw. Ratings move by Elo (K = 32); a draw counts half.

const ARENA_BOARD = 'arena_rating';
const ARENA_START_RATING = 1000;
const ARENA_TEAM_SIZE = 5;
const ARENA_FRONT = 2;
const ARENA_TICKETS = 5;
const ARENA_PENDING_SEC = 5 * 60;
const ARENA_ROUNDS = 20;
const ARENA_DRAW_MARGIN = 0.02;
const ARENA_ELO_K = 32;
const ARENA_ENERGY = 4;
const ARENA_HISTORY = 10;
const ARENA_REWARDS: { [o: string]: MailRewards } = {
  win: { resources: { gold: 1500, gems: 15 } },
  draw: { resources: { gold: 800, gems: 8 } },
  loss: { resources: { gold: 400, gems: 3 } }
};

interface ArenaUnit {
  heroId: string;
  name: string;
  role: string;
  nation: string;
  level: number;
  stars: number;
  loan: boolean;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  ultimate: string;
}

interface ArenaTeam { userId: string; name: string; nation: string; guildId: string; rating: number; power: number; units: ArenaUnit[]; bot: boolean }

interface ArenaPending { id: string; seed: number; createdAt: number; expiresAt: number; opponent: ArenaTeam; mine: ArenaTeam }

interface ArenaHistoryEntry { matchId: string; at: number; opponentName: string; opponentBot: boolean; outcome: string; ratingBefore: number; ratingAfter: number; rewardsText: string; auto: boolean; rounds: number }

interface ArenaState {
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  team: string[];
  day: number;
  ticketsUsed: number;
  pending: ArenaPending | null;
  history: ArenaHistoryEntry[];
  recent: string[];   // last opponents' ids
  last: any | null;   // the last full result, for the replay screen
  seq: number;
}

function arenaOf(state: KingdomState, now: number): ArenaState {
  const a: any = (state as any).arena || {};
  const day = dailyDayOf(now);
  return {
    rating: typeof a.rating === 'number' ? a.rating : ARENA_START_RATING,
    wins: a.wins || 0, losses: a.losses || 0, draws: a.draws || 0,
    team: a.team || [],
    day: day,
    ticketsUsed: a.day === day ? (a.ticketsUsed || 0) : 0,
    pending: a.pending || null,
    history: a.history || [],
    recent: a.recent || [],
    last: a.last || null,
    seq: a.seq || 0
  };
}

function saveArena(state: KingdomState, a: ArenaState): void {
  (state as any).arena = a;
}

function unitFromHero(def: HeroDefinition, level: number, stars: number, loan: boolean): ArenaUnit {
  const lv = 1 + 0.08 * (level - 1);
  const st = 1 + 0.15 * (stars - 1);
  return {
    heroId: def.id, name: def.name, role: def.role, nation: def.nation, level: level, stars: stars, loan: loan,
    hp: Math.round(def.stats.hp * lv * st), atk: Math.round(def.stats.attack * lv * st), def: Math.round(def.stats.defense * lv * st),
    spd: def.stats.attackSpeed, crit: def.stats.critRate, ultimate: def.skills.ultimateName
  };
}

function unitPower(u: ArenaUnit): number {
  return Math.round(u.hp * 0.1 + u.atk * 3 + u.def * 2);
}

// The player's five: their chosen heroes (or their strongest), then Arena Recruits for empty places.
function arenaTeamOf(state: KingdomState, a: ArenaState): ArenaTeam {
  const owned = state.unlockedHeroes.map((h) => ({ h: h as OwnedHero, d: heroDef(h.heroId), lender: '' })).filter((x) => !!x.d);
  const lent = borrowedHeroOf(state, nowSeconds()); // package 41: a hero borrowed from a Guildmate
  if (lent && !owned.some((o) => o.h.heroId === lent.heroId) && heroDef(lent.heroId)) owned.push({ h: { heroId: lent.heroId, level: lent.level, stars: lent.stars } as any, d: heroDef(lent.heroId), lender: lent.lenderName });
  let ids = a.team.filter((id) => owned.some((o) => o.h.heroId === id));
  if (ids.length === 0) {
    ids = owned.slice().sort((x, y) => heroMight(y.d as HeroDefinition, y.h) - heroMight(x.d as HeroDefinition, x.h)).slice(0, ARENA_TEAM_SIZE).map((o) => o.h.heroId);
  }
  const units: ArenaUnit[] = ids.map((id) => {
    const o = owned.filter((x) => x.h.heroId === id)[0];
    const u = unitFromHero(o.d as HeroDefinition, o.h.level || 1, o.h.stars || 1, false);
    if (o.lender) (u as any).lentBy = o.lender;
    return u;
  });
  const bonds = applyBonds(units); // package 41: historical hero bonds
  const recruits = LAUNCH_HEROES.filter((d) => earnable(d) && d.rarity !== 'legendary' && ids.indexOf(d.id) < 0 && FTUE_NATIONS.indexOf(d.nation) >= 0);
  for (let i = 0; units.length < ARENA_TEAM_SIZE && i < recruits.length; i++) units.push(unitFromHero(recruits[i], 1, 1, true));
  let power = 0;
  for (let i = 0; i < units.length; i++) power += unitPower(units[i]);
  return { userId: state.userId, name: state.castleName || playerName(state), nation: state.nation as string, guildId: state.guildId || '', rating: a.rating, power: power, units: units, bot: false, bonds: bonds } as ArenaTeam;
}

// A sparring team near a given power, for when no real opponent fits.
function sparringTeam(mine: ArenaTeam, seed: number): ArenaTeam {
  const rng = arenaRng(seed);
  const pool = LAUNCH_HEROES.filter((d) => earnable(d) && FTUE_NATIONS.indexOf(d.nation) >= 0);
  const units: ArenaUnit[] = [];
  const used: string[] = [];
  let avgLevel = 0;
  for (let i = 0; i < mine.units.length; i++) avgLevel += mine.units[i].level;
  avgLevel = Math.max(1, Math.round(avgLevel / Math.max(1, mine.units.length)));
  while (units.length < ARENA_TEAM_SIZE && used.length < pool.length) {
    const d = pool[Math.floor(rng() * pool.length)];
    if (used.indexOf(d.id) >= 0) continue;
    used.push(d.id);
    units.push(unitFromHero(d, avgLevel, 1, false));
  }
  // Scale to 90–105% of the player's power.
  let power = 0;
  for (let i = 0; i < units.length; i++) power += unitPower(units[i]);
  const k = (mine.power * (0.9 + rng() * 0.15)) / Math.max(1, power);
  const scaled = units.map((u) => shallowWith(u, { hp: Math.round(u.hp * k), atk: Math.round(u.atk * k), def: Math.round(u.def * k) }));
  let p2 = 0;
  for (let i = 0; i < scaled.length; i++) p2 += unitPower(scaled[i]);
  return { userId: 'bot', name: 'Arena Sparring Champions', nation: '', guildId: '', rating: Math.max(0, mine.rating + Math.round((rng() - 0.5) * 60)), power: p2, units: scaled, bot: true };
}

// Park–Miller: exact in double precision, so every server gives the same sequence for a seed.
function arenaRng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return function () {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function ensureArenaBoard(nk: nkruntime.Nakama): void {
  if (nk.leaderboardsGetId([ARENA_BOARD]).length === 0) {
    try { nk.leaderboardCreate(ARENA_BOARD, true, nkruntime.SortOrder.DESCENDING, nkruntime.Operator.SET, null, {}, true); } catch (e) { /* created by another call */ }
  }
}

// The player's defense team is published in the leaderboard row, where matchmaking reads it.
function publishArena(nk: nkruntime.Nakama, state: KingdomState, a: ArenaState): void {
  ensureArenaBoard(nk);
  const t = arenaTeamOf(state, a);
  nk.leaderboardRecordWrite(ARENA_BOARD, state.userId, t.name.slice(0, 60), Math.max(0, Math.round(a.rating)), a.wins, { team: t });
}

function findOpponent(nk: nkruntime.Nakama, state: KingdomState, a: ArenaState, mine: ArenaTeam, seed: number): ArenaTeam {
  ensureArenaBoard(nk);
  let rows: nkruntime.LeaderboardRecord[] = [];
  try { rows = nk.leaderboardRecordsHaystack(ARENA_BOARD, state.userId, 40, '', 0).records || []; } catch (e) { rows = []; }
  // Guildmates are checked against the live Guild: a published team may predate joining.
  const g = guildOf(nk, state);
  const candidates = rows.filter((r) => {
    const t = r.metadata && (r.metadata as any).team as ArenaTeam;
    if (!t || r.ownerId === state.userId || a.recent.indexOf(r.ownerId) >= 0) return false;
    if (g && memberOf(g, r.ownerId)) return false;
    return true;
  });
  const bands = [100, 200, 400];
  for (let b = 0; b < bands.length; b++) {
    const fit = candidates.filter((r) => Math.abs(r.score - a.rating) <= bands[b]);
    if (fit.length > 0) {
      const r = fit[seed % fit.length];
      return shallowWith((r.metadata as any).team as ArenaTeam, { userId: r.ownerId, rating: r.score, bot: false });
    }
  }
  return sparringTeam(mine, seed);
}

// ------------------------------------------------------------------ the fight
interface Fighter extends ArenaUnit { side: number; slot: number; maxHp: number; energy: number }

function simulateArena(mine: ArenaTeam, theirs: ArenaTeam, seed: number): any {
  const rng = arenaRng(seed);
  const fighters: Fighter[] = [];
  [mine, theirs].forEach((team, side) => team.units.forEach((u, slot) => fighters.push(shallowWith(u, { side: side, slot: slot, maxHp: u.hp, energy: 0 }) as Fighter)));
  const alive = (side: number) => fighters.filter((f) => f.side === side && f.hp > 0);
  const log: any[] = [];
  const push = (e: any) => { if (log.length < 600) log.push(e); };
  let round = 0;
  while (round < ARENA_ROUNDS && alive(0).length > 0 && alive(1).length > 0) {
    round++;
    // Faster heroes act first; ties alternate by slot, attacker first.
    const order = fighters.filter((f) => f.hp > 0).sort((x, y) => (y.spd - x.spd) || (x.slot - y.slot) || (x.side - y.side));
    for (let i = 0; i < order.length; i++) {
      const f = order[i];
      if (f.hp <= 0) continue;
      const foes = alive(1 - f.side);
      if (foes.length === 0) break;
      const melee = f.role === 'infantry' || f.role === 'cavalry' || f.role === 'commander';
      const front = foes.filter((x) => x.slot < ARENA_FRONT);
      const target = melee ? (front.length ? front : foes).sort((x, y) => x.slot - y.slot)[0] : foes.slice().sort((x, y) => (x.hp - y.hp) || (x.slot - y.slot))[0];
      f.energy++;
      const ult = f.energy >= ARENA_ENERGY;
      if (ult) f.energy = 0;
      const hit = (t: Fighter, mult: number) => {
        const crit = rng() < f.crit;
        const dmg = Math.max(1, Math.round(f.atk * 1.6 * (200 / (200 + t.def)) * mult * (crit ? 1.5 : 1) * (0.9 + rng() * 0.2)));
        t.hp = Math.max(0, t.hp - dmg);
        push({ r: round, a: [f.side, f.slot], t: [t.side, t.slot], dmg: dmg, crit: crit, ult: ult, ko: t.hp === 0 });
      };
      if (!ult) { hit(target, 1); continue; }
      if (f.role === 'support' || f.role === 'commander') {
        const friends = alive(f.side);
        for (let k = 0; k < friends.length; k++) {
          const heal = Math.round(friends[k].maxHp * 0.12);
          friends[k].hp = Math.min(friends[k].maxHp, friends[k].hp + heal);
          push({ r: round, a: [f.side, f.slot], t: [friends[k].side, friends[k].slot], heal: heal, ult: true });
        }
        hit(target, 1.3);
      } else if (f.role === 'ranged') {
        const two = foes.slice().sort((x, y) => x.hp - y.hp).slice(0, 2);
        for (let k = 0; k < two.length; k++) hit(two[k], 1.6);
      } else {
        hit(target, 2.1);
        const next = alive(1 - f.side).filter((x) => x !== target)[0];
        if (next) hit(next, 0.5);
      }
    }
  }
  const share = (side: number) => {
    let hp = 0, max = 0;
    fighters.filter((f) => f.side === side).forEach((f) => { hp += f.hp; max += f.maxHp; });
    return max > 0 ? hp / max : 0;
  };
  const s0 = share(0), s1 = share(1);
  let outcome: string;
  let reason: string;
  if (alive(1).length === 0 && alive(0).length > 0) { outcome = 'win'; reason = `Every enemy hero fell in round ${round}.`; }
  else if (alive(0).length === 0 && alive(1).length > 0) { outcome = 'loss'; reason = `Your last hero fell in round ${round}.`; }
  else if (Math.abs(s0 - s1) < ARENA_DRAW_MARGIN) { outcome = 'draw'; reason = `Time ran out after ${round} rounds with ${Math.round(s0 * 100)}% and ${Math.round(s1 * 100)}% health left: a draw.`; }
  else { outcome = s0 > s1 ? 'win' : 'loss'; reason = `Time ran out after ${round} rounds: ${Math.round(s0 * 100)}% of your health left against ${Math.round(s1 * 100)}%.`; }
  return {
    outcome: outcome, reason: reason, rounds: round, log: log, healthLeft: [Math.round(s0 * 1000) / 10, Math.round(s1 * 1000) / 10],
    final: [0, 1].map((side) => fighters.filter((f) => f.side === side).map((f) => ({ heroId: f.heroId, name: f.name, hp: f.hp, maxHp: f.maxHp })))
  };
}

function eloAfter(rating: number, opp: number, score: number): number {
  const expected = 1 / (1 + Math.pow(10, (opp - rating) / 400));
  return Math.max(0, Math.round(rating + ARENA_ELO_K * (score - expected)));
}

// Fights a pending match: rating, record, rewards (once), history and the published team.
function resolvePending(nk: nkruntime.Nakama, state: KingdomState, a: ArenaState, now: number, auto: boolean): any {
  const p = a.pending as ArenaPending;
  const sim = simulateArena(p.mine, p.opponent, p.seed);
  const score = sim.outcome === 'win' ? 1 : sim.outcome === 'draw' ? 0.5 : 0;
  const before = a.rating;
  a.rating = eloAfter(a.rating, p.opponent.rating, score);
  if (sim.outcome === 'win') a.wins++; else if (sim.outcome === 'draw') a.draws++; else a.losses++;
  const rewards = ARENA_REWARDS[sim.outcome];
  grantRewards(state, rewards, 'arena');
  const entry: ArenaHistoryEntry = { matchId: p.id, at: now, opponentName: p.opponent.name, opponentBot: p.opponent.bot, outcome: sim.outcome, ratingBefore: before, ratingAfter: a.rating, rewardsText: rewardsText(rewards), auto: auto, rounds: sim.rounds };
  a.history = [entry].concat(a.history).slice(0, ARENA_HISTORY);
  if (!p.opponent.bot) a.recent = [p.opponent.userId].concat(a.recent.filter((x) => x !== p.opponent.userId)).slice(0, 3);
  const result = {
    matchId: p.id, outcome: sim.outcome, reason: sim.reason, rounds: sim.rounds, auto: auto, healthLeft: sim.healthLeft,
    ratingBefore: before, ratingAfter: a.rating, rewards: rewards, rewardsText: rewardsText(rewards),
    mine: p.mine, opponent: p.opponent, final: sim.final, log: sim.log,
    troopsNote: 'Heroes only: no troops took part, so none were wounded or lost.'
  };
  a.last = result;
  a.pending = null;
  if (!p.opponent.bot) recordDefense(nk, p.opponent.userId, state, sim.outcome, now);
  return result;
}

// The defender sees the fight in their Arena log; their rating does not change while they are away.
function recordDefense(nk: nkruntime.Nakama, defenderId: string, attacker: KingdomState, outcome: string, now: number): void {
  try {
    const r = nk.storageRead([{ collection: 'arena_log', key: 'defense', userId: defenderId }]);
    const list = r.length ? ((r[0].value as any).list || []) : [];
    list.unshift({ at: now, attackerName: attacker.castleName || playerName(attacker), outcome: outcome === 'win' ? 'lost' : outcome === 'loss' ? 'held' : 'draw' });
    nk.storageWrite([{ collection: 'arena_log', key: 'defense', userId: defenderId, value: { list: list.slice(0, 10) }, version: r.length ? r[0].version : '*', permissionRead: 1, permissionWrite: 0 }]);
  } catch (e) { /* the log is best effort */ }
}

// A pending match older than 5 minutes is fought automatically (the player left or lost the connection).
function settleExpiredArena(nk: nkruntime.Nakama, state: KingdomState, a: ArenaState, now: number): any {
  if (a.pending && a.pending.expiresAt <= now) {
    const res = resolvePending(nk, state, a, now, true);
    addMail(state, { category: 'report', title: `Arena: ${res.outcome === 'win' ? 'victory' : res.outcome === 'draw' ? 'draw' : 'defeat'} against ${res.opponent.name}`, body: `You left a found match, so it was fought with your saved team. ${res.reason} Rating ${res.ratingBefore} → ${res.ratingAfter}. Rewards: ${res.rewardsText}.` }, now);
    return res;
  }
  return null;
}

function arenaView(nk: nkruntime.Nakama, state: KingdomState, a: ArenaState, now: number): any {
  const team = arenaTeamOf(state, a);
  let rank = 0;
  let top: any[] = [];
  try {
    ensureArenaBoard(nk);
    const own = nk.leaderboardRecordsList(ARENA_BOARD, [state.userId], 1);
    rank = own.ownerRecords && own.ownerRecords.length ? own.ownerRecords[0].rank : 0;
    top = (nk.leaderboardRecordsList(ARENA_BOARD, [], 10).records || []).map((r) => ({ rank: r.rank, name: r.username, rating: r.score, wins: r.subscore, mine: r.ownerId === state.userId }));
  } catch (e) { /* the board is optional for the view */ }
  let defense: any[] = [];
  try {
    const r = nk.storageRead([{ collection: 'arena_log', key: 'defense', userId: state.userId }]);
    defense = r.length ? ((r[0].value as any).list || []) : [];
  } catch (e) { defense = []; }
  const p = a.pending;
  return {
    rating: a.rating, rank: rank, wins: a.wins, losses: a.losses, draws: a.draws,
    tickets: ARENA_TICKETS - a.ticketsUsed, ticketsPerDay: ARENA_TICKETS, resetAt: (a.day + 1) * 86400 - DAILY_TZ_OFFSET_SEC,
    team: team, chosen: a.team, owned: state.unlockedHeroes.map((h) => h.heroId).filter((id) => !!heroDef(id)),
    pending: p ? { id: p.id, expiresAt: p.expiresAt, opponent: p.opponent } : null,
    history: a.history, last: a.last, top: top, defense: defense,
    rules: [
      'Heroes only: troops never take part, so no troop is wounded or lost.',
      'Your first two heroes stand in front; melee heroes strike the enemy front, ranged and support heroes the weakest enemy.',
      `After ${ARENA_ROUNDS} rounds the side with more health left wins; within ${Math.round(ARENA_DRAW_MARGIN * 100)}% it is a draw.`,
      'A found match waits 5 minutes. If you leave, it is fought with your saved team.'
    ]
  };
}

function arenaRespond(nk: nkruntime.Nakama, state: KingdomState, a: ArenaState, now: number, extra: any): string {
  return respond(state, shallowWith(extra, { arena: arenaView(nk, state, a, now) }));
}

// ------------------------------------------------------------------ RPCs
function requireArena(state: KingdomState): void {
  refuseBlitz(state, 'The Arena');
  if (!state.unlockedHeroes || state.unlockedHeroes.length === 0) throw new Error('Recruit a hero first.');
}

const rpcArenaView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  requireArena(state);
  const now = nowSeconds();
  const a = arenaOf(state, now);
  const auto = settleExpiredArena(nk, state, a, now);
  if (auto) {
    saveArena(state, a);
    saveKingdom(nk, state.userId, state);
    publishArena(nk, state, a);
  }
  return arenaRespond(nk, state, a, now, { autoFought: auto ? { matchId: auto.matchId, outcome: auto.outcome } : null });
};

const rpcArenaTeamSet: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireArena(state);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const a = arenaOf(state, now);
  const ids: string[] = (req.heroIds || []).map((x: any) => String(x));
  if (ids.length < 1 || ids.length > ARENA_TEAM_SIZE) throw new Error(`Choose 1 to ${ARENA_TEAM_SIZE} heroes.`);
  for (let i = 0; i < ids.length; i++) {
    if (ids.indexOf(ids[i]) !== i) throw new Error('Each hero can stand in one place only.');
    const lent = borrowedHeroOf(state, now);
    if (!state.unlockedHeroes.some((h) => h.heroId === ids[i]) && !(lent && lent.heroId === ids[i])) throw new Error('You can only field heroes you own or have borrowed.');
  }
  a.team = ids;
  saveArena(state, a);
  saveKingdom(nk, state.userId, state);
  publishArena(nk, state, a);
  return arenaRespond(nk, state, a, now, {});
};

const rpcArenaFind: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireArena(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const a = arenaOf(state, now);
  settleExpiredArena(nk, state, a, now);
  if (a.pending) throw new Error(`Fight ${a.pending.opponent.name} first: the match is waiting.`);
  if (a.ticketsUsed >= ARENA_TICKETS) throw new Error(`No Arena tickets left today. ${ARENA_TICKETS} more at the daily reset.`);
  a.ticketsUsed++;
  a.seq++;
  const id = `ar_${state.userId.slice(0, 8)}_${now}_${a.seq}`;
  const seed = hashString(id);
  const mine = arenaTeamOf(state, a);
  const opponent = findOpponent(nk, state, a, mine, seed);
  a.pending = { id: id, seed: seed, createdAt: now, expiresAt: now + ARENA_PENDING_SEC, opponent: opponent, mine: mine };
  const result = { matchId: id };
  logRequest(state, req.requestId, 'arena_find', result);
  saveArena(state, a);
  saveKingdom(nk, state.userId, state);
  publishArena(nk, state, a);
  return arenaRespond(nk, state, a, now, result);
};

const rpcArenaFight: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  requireArena(state);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  const now = nowSeconds();
  if (logged) {
    const a0 = arenaOf(state, now);
    const id = (JSON.parse(logged.result) || {}).matchId;
    return arenaRespond(nk, state, a0, now, { result: a0.last && a0.last.matchId === id ? a0.last : null, matchId: id, replayed: true });
  }
  const a = arenaOf(state, now);
  const matchId = String(req.matchId || '');
  if (!a.pending || a.pending.id !== matchId) {
    // Already fought (a retry after a lost reply, or fought automatically): show that result.
    if (a.last && a.last.matchId === matchId) return arenaRespond(nk, state, a, now, { result: a.last, already: true });
    throw new Error('That match is no longer waiting. Find a new opponent.');
  }
  const result = resolvePending(nk, state, a, now, false);
  logRequest(state, req.requestId, 'arena_fight', { matchId: result.matchId });
  saveArena(state, a);
  saveKingdom(nk, state.userId, state);
  publishArena(nk, state, a);
  return arenaRespond(nk, state, a, now, { result: result });
};

const rpcDevArena: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const a = arenaOf(state, now);
  if (typeof req.rating === 'number') a.rating = req.rating;
  if (req.resetTickets) a.ticketsUsed = 0;
  if (req.clearRecent) a.recent = [];
  if (typeof req.pendingAge === 'number' && a.pending) {
    // Test only: age the waiting match, as if the player left.
    a.pending = shallowWith(a.pending, { createdAt: now - req.pendingAge, expiresAt: now - req.pendingAge + ARENA_PENDING_SEC });
  }
  saveArena(state, a);
  saveKingdom(nk, state.userId, state);
  publishArena(nk, state, a);
  return arenaRespond(nk, state, a, now, {});
};
