// Public v1.0 package 25: Kingdom objectives — the Kingdom Chronicle and leaderboards.
//
// The Chronicle is one system-owned document of milestones that really happened in this Kingdom
// ("Day 14: [ABC] won the first Throne War"). Every entry has a key, so a milestone is recorded
// once even when two requests race or a settlement is retried. The Throne War Hall of Fame is
// read from the same entries.
//
// Leaderboards use Nakama leaderboards: player Might and Castle level, and Guild level. A player's
// rows are refreshed when their kingdom is read (only when a value changed) and when they open the
// boards. Throne War wins are counted from the Chronicle.
//
// Outer Sanctums, the King's Heritage Blessing and Royal Reward Chests are in royal_realm.ts;
// royal titles are Royal Marks and appointments in royal.ts.

const CHRONICLE_COLLECTION = 'chronicle';
const CHRONICLE_KEY = 'kingdom_1';
const CHRONICLE_KEEP = 300;
const BOARD_MIGHT = 'kingdom_might';
const BOARD_CASTLE = 'kingdom_castle';
const BOARD_GUILD = 'guild_level';
const BOARD_IDS = [BOARD_MIGHT, BOARD_CASTLE, BOARD_GUILD];
const CASTLE_MILESTONES = [10, 15, 20, 25];

interface ChronicleEntry {
  key: string;
  kind: string; // kingdom, guild, citadel, throne, castle
  day: number;
  at: number;
  text: string;
  guildId?: string;
  userId?: string;
  winner?: { guildId: string; name: string; tag: string; nation: string };
}

interface ChronicleDoc {
  startedAt: number;
  entries: ChronicleEntry[];
}

// Each Kingdom keeps its own Chronicle (Kingdom 1 is `kingdom_1`) and its own leaderboards.
function chronicleKey(realm: number): string {
  return realm <= 1 ? CHRONICLE_KEY : `kingdom_${realm}`;
}

function boardId(base: string, realm: number): string {
  return realm <= 1 ? base : `${base}_k${realm}`;
}

function readChronicle(nk: nkruntime.Nakama, realm: number): { doc: ChronicleDoc | null; version: string } {
  const objs = nk.storageRead([{ collection: CHRONICLE_COLLECTION, key: chronicleKey(realm), userId: SYSTEM_USER_ID }]);
  if (!objs.length) return { doc: null, version: '*' };
  return { doc: objs[0].value as ChronicleDoc, version: objs[0].version };
}

// Adds one entry unless its key is already there. Retries on a version conflict: with N writers
// racing for the one document, the last can lose N - 1 times, so allow well over that.
// Returns true when this call recorded it.
function chronicleAdd(nk: nkruntime.Nakama, realm: number, e: { key: string; kind: string; text: string; guildId?: string; userId?: string; winner?: any }, now: number): boolean {
  for (let attempt = 0; attempt < 12; attempt++) {
    const cur = readChronicle(nk, realm);
    const doc: ChronicleDoc = cur.doc || { startedAt: now, entries: [] };
    if (doc.entries.some((x) => x.key === e.key)) return false;
    const entry: ChronicleEntry = {
      key: e.key, kind: e.kind, at: now, day: Math.floor((now - doc.startedAt) / 86400) + 1, text: e.text,
      guildId: e.guildId, userId: e.userId, winner: e.winner
    };
    const entries = doc.entries.slice();
    entries.push(entry);
    // Keep the newest entries, but never drop a Throne War result (the Hall of Fame).
    while (entries.length > CHRONICLE_KEEP) {
      let i = -1;
      for (let j = 0; j < entries.length; j++) if (entries[j].kind !== 'throne') { i = j; break; }
      if (i < 0) break;
      entries.splice(i, 1);
    }
    try {
      nk.storageWrite([{ collection: CHRONICLE_COLLECTION, key: chronicleKey(realm), userId: SYSTEM_USER_ID, value: { startedAt: doc.startedAt, entries: entries }, version: cur.version, permissionRead: 0, permissionWrite: 0 }]);
      return true;
    } catch (err) {
      // someone else wrote first; read again and retry
    }
  }
  return false;
}

// ---------------------------------------------------------------- leaderboards
function ensureBoards(nk: nkruntime.Nakama, realm: number): void {
  const ids = BOARD_IDS.map((b) => boardId(b, realm));
  const found = nk.leaderboardsGetId(ids);
  const have = found.map((b) => b.id);
  for (let i = 0; i < ids.length; i++) {
    if (have.indexOf(ids[i]) < 0) nk.leaderboardCreate(ids[i], true, nkruntime.SortOrder.DESCENDING, nkruntime.Operator.SET, null, {}, true);
  }
}

interface BoardMarks { might: number; castle: number; guildId: string; guildXp: number; milestone: number }

// Refreshes the player's rows (and their Guild's) when something changed since the last write,
// and records castle milestones in the Chronicle. Mutates state.boardMarks: save the kingdom after.
function syncKingdomBoards(nk: nkruntime.Nakama, logger: nkruntime.Logger | null, state: KingdomState, now: number): void {
  const marks: BoardMarks = (state as any).boardMarks || { might: -1, castle: -1, guildId: '', guildXp: -1, milestone: 0 };
  const castle = state.buildings.castle.level;
  const name = state.castleName || playerName(state);
  const meta = { nation: state.nation, guildTag: state.guildTag || '', name: name };
  const realm = realmOfState(state);
  try {
    if (marks.might !== state.might || marks.castle !== castle) {
      ensureBoards(nk, realm);
      nk.leaderboardRecordWrite(boardId(BOARD_MIGHT, realm), state.userId, name, Math.max(0, Math.floor(state.might)), castle, meta);
      nk.leaderboardRecordWrite(boardId(BOARD_CASTLE, realm), state.userId, name, castle, Math.max(0, Math.floor(state.might)), meta);
      marks.might = state.might;
      marks.castle = castle;
    }
    if (state.guildId) {
      const g = loadGuild(nk, state.guildId);
      if (g && memberOf(g, state.userId)) {
        const xp = progressOf(g).xp;
        if (marks.guildId !== g.id || marks.guildXp !== xp) {
          ensureBoards(nk, realm);
          nk.leaderboardRecordWrite(boardId(BOARD_GUILD, realm), g.id, `[${g.tag}] ${g.name}`, guildLevel(g), xp, { tag: g.tag, name: g.name, members: g.members.length, emblem: progressOf(g).emblem });
          marks.guildId = g.id;
          marks.guildXp = xp;
        }
      }
    }
  } catch (e) {
    if (logger) logger.warn('leaderboard write failed: %s', String(e));
  }
  for (let i = 0; i < CASTLE_MILESTONES.length; i++) {
    const m = CASTLE_MILESTONES[i];
    if (castle >= m && marks.milestone < m) {
      chronicleAdd(nk, realm, { key: `castle_first_${m}`, kind: 'castle', text: `${name} was the first to raise a Castle to level ${m}.`, userId: state.userId }, now);
      marks.milestone = m;
    }
  }
  (state as any).boardMarks = marks;
}

function boardRows(nk: nkruntime.Nakama, id: string, ownerId: string, limit: number): { top: any[]; mine: any | null } {
  const res = nk.leaderboardRecordsList(id, ownerId ? [ownerId] : [], limit, undefined, 0);
  const map = (r: nkruntime.LeaderboardRecord) => ({
    rank: r.rank, ownerId: r.ownerId, name: r.username, score: r.score, subscore: r.subscore, meta: r.metadata || {}
  });
  const top = (res.records || []).map(map);
  const own = (res.ownerRecords || [])[0];
  return { top: top, mine: own ? map(own) : null };
}

function throneHallOfFame(doc: ChronicleDoc | null): { wars: any[]; wins: any[] } {
  const wars = (doc ? doc.entries : []).filter((e) => e.kind === 'throne').map((e) => ({ day: e.day, at: e.at, text: e.text, winner: e.winner || null }));
  const count: { [id: string]: { guildId: string; name: string; tag: string; nation: string; wins: number } } = {};
  for (let i = 0; i < wars.length; i++) {
    const w = wars[i].winner;
    if (!w || !w.guildId) continue;
    if (!count[w.guildId]) count[w.guildId] = { guildId: w.guildId, name: w.name, tag: w.tag, nation: w.nation, wins: 0 };
    count[w.guildId].wins++;
  }
  const wins: any[] = [];
  for (const k in count) wins.push(count[k]);
  wins.sort((a, b) => b.wins - a.wins || (a.name < b.name ? -1 : 1));
  return { wars: wars.reverse(), wins: wins.map((w, i) => shallowWith(w, { rank: i + 1 })) };
}

// ---------------------------------------------------------------- RPCs
const rpcChronicleView: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  syncKingdomBoards(nk, logger, state, now);
  saveKingdom(nk, state.userId, state);
  const cur = readChronicle(nk, realmOfState(state));
  const kind = String(req.kind || '');
  const all = cur.doc ? cur.doc.entries : [];
  const matching = all.filter((e) => !kind || e.kind === kind);
  // The newest 100, plus the Kingdom's 10 oldest records (its founding "firsts") at the bottom,
  // so a long history never pushes out how the Kingdom began.
  const list = matching.length <= 110 ? matching.slice().reverse() : matching.slice(-100).reverse().concat(matching.slice(0, 10).reverse());
  const hall = throneHallOfFame(cur.doc);
  return respond(state, {
    chronicle: {
      startedAt: cur.doc ? cur.doc.startedAt : now,
      day: cur.doc ? Math.floor((now - cur.doc.startedAt) / 86400) + 1 : 1,
      entries: list.map((e) => ({ key: e.key, kind: e.kind, day: e.day, at: e.at, text: e.text, mine: e.userId === state.userId || (!!e.guildId && e.guildId === state.guildId) })),
      total: all.length,
      hallOfFame: hall,
      timelapse: territoryTimelapse(nk, realmOfState(state), now), // package 58
      notYet: 'Outer Sanctums, the King\'s Heritage Blessing and Royal Reward Chests are open in the King\'s Realm.'
    }
  });
};

const rpcLeaderboards: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  syncKingdomBoards(nk, logger, state, now);
  saveKingdom(nk, state.userId, state);
  const realm = realmOfState(state);
  ensureBoards(nk, realm);
  const limit = Math.max(1, Math.min(50, Math.floor(Number(req.limit) || 20)));
  const might = boardRows(nk, boardId(BOARD_MIGHT, realm), state.userId, limit);
  const castle = boardRows(nk, boardId(BOARD_CASTLE, realm), state.userId, limit);
  const guild = boardRows(nk, boardId(BOARD_GUILD, realm), state.guildId || '', limit);
  const hall = throneHallOfFame(readChronicle(nk, realm).doc);
  return respond(state, {
    boards: [
      { id: 'might', title: 'Might', top: might.top, mine: might.mine },
      { id: 'castle', title: 'Castle level', top: castle.top, mine: castle.mine },
      { id: 'guild', title: 'Guild level', top: guild.top, mine: guild.mine },
      { id: 'throne', title: 'Throne War wins', top: hall.wins.slice(0, limit).map((w) => ({ rank: w.rank, ownerId: w.guildId, name: `[${w.tag}] ${w.name}`, score: w.wins, subscore: 0, meta: { nation: w.nation } })), mine: null }
    ]
  });
};

// Local development only: write an entry (to check ordering and dedupe), or clear the Chronicle.
const rpcDevChronicle: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  const realm = req.realm !== undefined ? Math.max(1, Math.floor(Number(req.realm) || 1)) : realmOfState(ctx.userId ? loadKingdom(nk, ctx.userId) : null);
  if (req.reset) {
    nk.storageDelete([{ collection: CHRONICLE_COLLECTION, key: chronicleKey(realm), userId: SYSTEM_USER_ID }]);
    return JSON.stringify({ reset: true });
  }
  const added = chronicleAdd(nk, realm, { key: String(req.key), kind: String(req.kind || 'kingdom'), text: String(req.text || '') }, nowSeconds());
  return JSON.stringify({ added: added });
};
