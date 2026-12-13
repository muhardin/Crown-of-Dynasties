// Kingdoms (realms), package 46 overflow. Each Kingdom has its own map: castles, the castle cell
// index, tile states, public marches, the Throne War, the Central Wonder and the Royal Court.
// A player's Kingdom is state.realm (missing means Kingdom 1). Sign-ups go to the open Kingdom;
// when its Starter Lands are full (no spot left, or the GM cap reached) the next Kingdom opens.
//
// Storage keys: Kingdom 1 keeps the original keys, so existing data needs no migration. Kingdom N
// prefixes its keys with `kN_` (see realmKey). World castles carry a `realm` field instead.

const REALM_REGISTRY_COLLECTION = 'kingdom_registry';
const REALM_REGISTRY_KEY = 'registry';

interface RealmRegistry {
  open: number; // the Kingdom new players join
  cap: number; // castles per Kingdom before the next opens (0 = only when no spot is left)
  opened: { [realm: string]: number }; // when each Kingdom opened
  merged?: { [realm: string]: number }; // Kingdom -> the Kingdom it was merged into
  migration?: MigrationRules;
}

// Border Charter limits ("within age/power limits", design §14 item 27). The design gives no
// numbers: these defaults are placeholders for design to confirm, and GMs can change them.
interface MigrationRules {
  maxMight: number; // castles above this Might cannot move
  minDaysInKingdom: number; // days in the current Kingdom before moving
  cooldownDays: number; // days between two moves
}
const MIGRATION_DEFAULTS: MigrationRules = { maxMight: 5000000, minDaysInKingdom: 7, cooldownDays: 30 };
const BORDER_CHARTER = 'item_border_charter';

function realmOfState(state: KingdomState | null | undefined): number {
  return Math.max(1, Math.floor(Number(state && (state as any).realm) || 1));
}

function realmKey(realm: number, base: string): string {
  return realm <= 1 ? base : `k${realm}_${base}`;
}

function readRealmRegistry(nk: nkruntime.Nakama): { doc: RealmRegistry; version: string } {
  const o = nk.storageRead([{ collection: REALM_REGISTRY_COLLECTION, key: REALM_REGISTRY_KEY, userId: SYSTEM_USER_ID }]);
  if (!o.length) return { doc: { open: 1, cap: 0, opened: { '1': 0 }, merged: {}, migration: { maxMight: MIGRATION_DEFAULTS.maxMight, minDaysInKingdom: MIGRATION_DEFAULTS.minDaysInKingdom, cooldownDays: MIGRATION_DEFAULTS.cooldownDays } }, version: '*' };
  const d = o[0].value as RealmRegistry;
  const m = (d.migration || {}) as any;
  const migration: MigrationRules = {
    maxMight: m.maxMight !== undefined ? Number(m.maxMight) : MIGRATION_DEFAULTS.maxMight,
    minDaysInKingdom: m.minDaysInKingdom !== undefined ? Number(m.minDaysInKingdom) : MIGRATION_DEFAULTS.minDaysInKingdom,
    cooldownDays: m.cooldownDays !== undefined ? Number(m.cooldownDays) : MIGRATION_DEFAULTS.cooldownDays
  };
  const opened: { [r: string]: number } = {};
  for (const k in d.opened || { '1': 0 }) opened[k] = (d.opened as any)[k];
  const merged: { [r: string]: number } = {};
  for (const k in d.merged || {}) merged[k] = (d.merged as any)[k];
  return { doc: { open: Math.max(1, Number(d.open) || 1), cap: Math.max(0, Number(d.cap) || 0), opened: opened, merged: merged, migration: migration }, version: o[0].version };
}

function writeRealmRegistry(nk: nkruntime.Nakama, doc: RealmRegistry, version: string): boolean {
  try {
    nk.storageWrite([{ collection: REALM_REGISTRY_COLLECTION, key: REALM_REGISTRY_KEY, userId: SYSTEM_USER_ID, value: doc, version: version, permissionRead: 0, permissionWrite: 0 }]);
    return true;
  } catch (e) {
    return false; // someone else changed it first
  }
}

// Closes `full` and opens the next Kingdom. Safe when many sign-ups find it full at once: only the
// first moves `open` on; the rest see it already moved.
function openNextRealm(nk: nkruntime.Nakama, full: number, logger?: nkruntime.Logger): number {
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = readRealmRegistry(nk);
    if (r.doc.open > full) return r.doc.open;
    let next = Math.max(full, highestRealm(r.doc)) + 1;
    while (r.doc.merged && r.doc.merged[String(next)]) next++;
    r.doc.open = next;
    r.doc.opened[String(next)] = nowSeconds();
    if (writeRealmRegistry(nk, r.doc, r.version)) {
      if (logger) logger.info('Kingdom %d is full; Kingdom %d is now open for new players.', full, next);
      return next;
    }
  }
  return readRealmRegistry(nk).doc.open;
}

function realmCastleCount(nk: nkruntime.Nakama, realm: number): number {
  const rows = nk.sqlQuery(
    "SELECT count(*) AS n FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $3",
    [CASTLE_COLLECTION, SYSTEM_USER_ID, realm]
  );
  return rows.length ? Number(rows[0].n) : 0;
}

function realmAtCap(nk: nkruntime.Nakama, realm: number, cap: number): boolean {
  return cap > 0 && realmCastleCount(nk, realm) >= cap;
}

// The highest Kingdom ever opened (a GM may point `open` back at an older one).
function highestRealm(reg: RealmRegistry): number {
  let h = reg.open;
  for (const k in reg.opened || {}) h = Math.max(h, Math.floor(Number(k) || 1));
  return h;
}

// Kingdoms that exist (1..highest), for sweeps that run per Kingdom.
function existingRealms(nk: nkruntime.Nakama): number[] {
  const top = highestRealm(readRealmRegistry(nk).doc);
  const out: number[] = [];
  for (let r = 1; r <= top; r++) out.push(r);
  return out;
}

// Places a new player's castle: in the open Kingdom, moving on to the next one when it is full.
function claimSignupSpot(nk: nkruntime.Nakama, userId: string): { realm: number; spot: MapPoint } {
  let realm = readRealmRegistry(nk).doc.open;
  for (let step = 0; step < 3; step++) {
    const cap = readRealmRegistry(nk).doc.cap;
    if (!realmAtCap(nk, realm, cap)) {
      try {
        return { realm: realm, spot: claimStarterCastleSpot(nk, userId, realm, true) };
      } catch (e) {
        if (String(e).indexOf('Starter Lands are full') < 0) throw e;
      }
    }
    realm = openNextRealm(nk, realm);
  }
  throw new Error('The Starter Lands are full. Please try again later.');
}

// Moves a castle into another Kingdom's Starter Lands, at `prefer` when that spot is free (merge
// rollback puts castles back where they were). Used by migration, merges, dev bots and test realms.
// The caller saves `state`.
function moveCastleToRealm(nk: nkruntime.Nakama, state: KingdomState, realm: number, prefer?: MapPoint): void {
  const from = realmOfState(state);
  const spot = prefer && ringOf(prefer) === 3 && claimCastleSpotChecked(nk, prefer, state.userId, realm) ? { x: prefer.x, y: prefer.y } : claimStarterCastleSpot(nk, state.userId, realm);
  releaseCastleCell(nk, state.coords, state.userId, from);
  const objs = nk.storageRead([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID }]);
  const tile: WorldTile = objs.length > 0
    ? (objs[0].value as WorldTile)
    : { id: `castle_${state.userId}`, type: 'castle', x: spot.x, y: spot.y, label: state.castleName, level: state.buildings.castle.level, ownerUserId: state.userId, nation: state.nation || undefined };
  tile.x = spot.x;
  tile.y = spot.y;
  (tile as any).realm = realm;
  nk.storageWrite([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID, value: tile, permissionRead: 2, permissionWrite: 0 }]);
  state.coords = { x: spot.x, y: spot.y };
  state.realm = realm;
  if (from !== realm) leaveRealmBookkeeping(nk, state, from);
}

// What belongs to the old Kingdom goes: its leaderboard rows, map bookmarks, Guild applications,
// its KvK index entry and unstarted Royal Court appointments.
function leaveRealmBookkeeping(nk: nkruntime.Nakama, state: KingdomState, from: number): void {
  for (let i = 0; i < BOARD_IDS.length; i++) {
    if (BOARD_IDS[i] === BOARD_GUILD) continue;
    try { nk.leaderboardRecordDelete(boardId(BOARD_IDS[i], from), state.userId); } catch (e) { /* no row */ }
  }
  delete (state as any).boardMarks;
  delete (state as any).realmIndexed;
  state.bookmarks = [];
  state.guildApplications = [];
  const now = nowSeconds();
  (state as any).royalHolds = ((state as any).royalHolds || []).filter((h: any) => h.start <= now && now < h.end);
  (state as any).kingdomJoinedAt = now;
}

// GM: see the Kingdoms, set the cap, or (tests, rollbacks) set which Kingdom is open.
const rpcGmKingdoms: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.cap !== undefined || req.open !== undefined || req.migration) {
    const r = readRealmRegistry(nk);
    const before = { open: r.doc.open, cap: r.doc.cap, migration: r.doc.migration };
    if (req.cap !== undefined) r.doc.cap = Math.max(0, Math.floor(Number(req.cap) || 0));
    if (req.migration) {
      const cur = r.doc.migration || MIGRATION_DEFAULTS;
      const m = req.migration;
      r.doc.migration = {
        maxMight: m.maxMight !== undefined ? Math.max(0, Number(m.maxMight) || 0) : cur.maxMight,
        minDaysInKingdom: m.minDaysInKingdom !== undefined ? Math.max(0, Number(m.minDaysInKingdom) || 0) : cur.minDaysInKingdom,
        cooldownDays: m.cooldownDays !== undefined ? Math.max(0, Number(m.cooldownDays) || 0) : cur.cooldownDays
      };
    }
    if (req.open !== undefined) {
      r.doc.open = Math.max(1, Math.floor(Number(req.open) || 1));
      if (!r.doc.opened[String(r.doc.open)]) r.doc.opened[String(r.doc.open)] = now;
    }
    if (!writeRealmRegistry(nk, r.doc, r.version)) throw new Error('Kingdom settings changed meanwhile. Retry.');
    opsAudit(nk, 'gm', gm.userId, 'kingdoms_set', { before: before, after: { open: r.doc.open, cap: r.doc.cap, migration: r.doc.migration }, reason: String(req.reason || '') }, now);
  }
  const reg = readRealmRegistry(nk).doc;
  const kingdoms = existingRealms(nk).map((r) => ({ realm: r, castles: realmCastleCount(nk, r), openedAt: reg.opened[String(r)] || 0, mergedInto: (reg.merged || {})[String(r)] || 0, starterLands: starterLandsStatus(nk, r) }));
  return JSON.stringify({ open: reg.open, cap: reg.cap, merged: reg.merged || {}, migration: reg.migration, kingdoms: kingdoms });
};

// ---------------------------------------------------------------- migration (Border Charter)
function migrationBlock(nk: nkruntime.Nakama, state: KingdomState, target: number, reg: RealmRegistry, now: number): string {
  const rules = reg.migration || MIGRATION_DEFAULTS;
  const mine = realmOfState(state);
  if (isBlitz(state)) return 'A Blitz castle stays in its Blitz Kingdom.';
  if (target === mine) return 'You are already in that Kingdom.';
  if (target < 1 || target > highestRealm(reg)) return 'That Kingdom does not exist.';
  if (reg.merged && reg.merged[String(target)]) return `Kingdom ${target} has joined Kingdom ${reg.merged[String(target)]}.`;
  if (state.guildId) return 'Leave your Guild before moving to another Kingdom.';
  if ((state.marches || []).length > 0) return 'Bring every march home first.';
  if ((state.pvpMarches || []).some((m: any) => m.status !== 'done')) return 'Bring every march home first.';
  if ((readInbound(nk, state.userId).doc.entries || []).length > 0) return 'Troops are on their way to your castle.';
  if (state.might > rules.maxMight) return `Only castles with up to ${rules.maxMight.toLocaleString()} Might can move.`;
  const joined = Number((state as any).kingdomJoinedAt || 0);
  if (rules.minDaysInKingdom > 0 && joined > 0 && now - joined < rules.minDaysInKingdom * 86400) return `Stay ${rules.minDaysInKingdom} days in a Kingdom before moving.`;
  const last = Number((state as any).lastMigratedAt || 0);
  if (rules.cooldownDays > 0 && last > 0 && now - last < rules.cooldownDays * 86400) return `You can move again ${Math.ceil((last + rules.cooldownDays * 86400 - now) / 86400)} days from now.`;
  if (((state.inventory || {}) as any)[BORDER_CHARTER] > 0) return '';
  return 'Moving needs a Border Charter.';
}

const rpcKingdomInfo: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const reg = readRealmRegistry(nk).doc;
  const counts: { [realm: string]: number } = {}; // one query for all Kingdoms
  nk.sqlQuery("SELECT COALESCE((value->>'realm')::int, 1) AS realm, count(*) AS n FROM storage WHERE collection = $1 AND user_id = $2 GROUP BY 1", [CASTLE_COLLECTION, SYSTEM_USER_ID])
    .forEach((row: any) => { counts[String(row.realm)] = Number(row.n); });
  const kingdoms = existingRealms(nk)
    .filter((r) => !(reg.merged && reg.merged[String(r)]))
    .map((r) => {
      const why = migrationBlock(nk, state, r, reg, now);
      return { realm: r, castles: counts[String(r)] || 0, openedAt: reg.opened[String(r)] || 0, mine: r === realmOfState(state), open: r === reg.open, canMove: !why, reason: why };
    });
  return respond(state, {
    realm: realmOfState(state), open: reg.open, kingdoms: kingdoms, rules: reg.migration,
    charters: ((state.inventory || {}) as any)[BORDER_CHARTER] || 0, lastMigratedAt: (state as any).lastMigratedAt || 0
  });
};

const rpcKingdomMigrate: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const target = Math.floor(Number(req.realm) || 0);
  const reg = readRealmRegistry(nk).doc;
  const why = migrationBlock(nk, state, target, reg, now);
  if (why) throw new Error(why);
  const from = realmOfState(state);
  const old = { x: state.coords.x, y: state.coords.y };
  const inv: any = {};
  for (const k in state.inventory || {}) inv[k] = (state.inventory as any)[k];
  inv[BORDER_CHARTER] -= 1;
  state.inventory = inv;
  moveCastleToRealm(nk, state, target);
  (state as any).lastMigratedAt = now;
  const hist = ((state as any).migrations || []).slice(-9);
  hist.push({ from: from, to: target, at: now });
  (state as any).migrations = hist;
  const result = { moved: { from: from, to: target, coords: state.coords, previous: old } };
  logRequest(state, req.requestId, 'kingdom_migrate', result);
  saveKingdom(nk, state.userId, state);
  ensureRealmIndexed(nk, state);
  opsAudit(nk, 'player', state.userId, 'kingdom_migrate', { from: from, to: target }, now);
  return respond(state, result);
};

// ---------------------------------------------------------------- merges (GM)
const MERGE_COLLECTION = 'kingdom_merges';

interface MergeRecord {
  from: number; into: number; startedAt: number; by: string; done: boolean; rolledBack: boolean;
  moved: { userId: string; x: number; y: number }[]; guilds: string[]; skipped: string[];
}

function mergeKey(from: number, into: number): string {
  return `merge_${from}_into_${into}`;
}

function readMerge(nk: nkruntime.Nakama, from: number, into: number): { rec: MergeRecord | null; version: string } {
  const o = nk.storageRead([{ collection: MERGE_COLLECTION, key: mergeKey(from, into), userId: SYSTEM_USER_ID }]);
  return o.length ? { rec: JSON.parse(JSON.stringify(o[0].value)) as MergeRecord, version: o[0].version } : { rec: null, version: '*' };
}

function writeMerge(nk: nkruntime.Nakama, rec: MergeRecord): void {
  nk.storageWrite([{ collection: MERGE_COLLECTION, key: mergeKey(rec.from, rec.into), userId: SYSTEM_USER_ID, value: rec, permissionRead: 0, permissionWrite: 0 }]);
}

function realmOwners(nk: nkruntime.Nakama, realm: number, limit: number): string[] {
  const rows = nk.sqlQuery(
    "SELECT key FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $3 ORDER BY key LIMIT $4",
    [CASTLE_COLLECTION, SYSTEM_USER_ID, realm, limit]
  );
  return rows.map((r: any) => String(r.key));
}

function realmGuildIds(nk: nkruntime.Nakama, realm: number): string[] {
  const rows = nk.sqlQuery(
    "SELECT key FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $3",
    [GUILD_COLLECTION, SYSTEM_USER_ID, realm]
  );
  return rows.map((r: any) => String(r.key));
}

function setGuildRealm(nk: nkruntime.Nakama, guildId: string, realm: number, from: number): void {
  for (let attempt = 0; attempt < 5; attempt++) {
    const o = nk.storageRead([{ collection: GUILD_COLLECTION, key: guildId, userId: SYSTEM_USER_ID }]);
    if (!o.length) return;
    const g = JSON.parse(JSON.stringify(o[0].value));
    g.realm = realm;
    try {
      nk.storageWrite([{ collection: GUILD_COLLECTION, key: guildId, userId: SYSTEM_USER_ID, value: g, version: o[0].version, permissionRead: o[0].permissionRead, permissionWrite: o[0].permissionWrite }]);
      try { nk.leaderboardRecordDelete(boardId(BOARD_GUILD, from), guildId); } catch (e) { /* no row */ }
      return;
    } catch (e) { /* changed meanwhile: retry */ }
  }
  throw new Error(`Guild ${guildId} kept changing; run the merge again.`);
}

// Saves a kingdom whose castle tile was just moved. If the player changed the kingdom meanwhile,
// reloads it and applies the tile's Kingdom and spot, so the tile and the kingdom always agree.
function saveMovedKingdom(nk: nkruntime.Nakama, state: KingdomState): boolean {
  try { saveKingdom(nk, state.userId, state); return true; } catch (e) { /* changed meanwhile */ }
  for (let attempt = 0; attempt < 4; attempt++) {
    const fresh = loadKingdom(nk, state.userId);
    const t = nk.storageRead([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID }]);
    if (!fresh || !t.length) return false;
    const tile = t[0].value as WorldTile;
    const from = realmOfState(fresh);
    fresh.coords = { x: tile.x, y: tile.y };
    fresh.realm = Math.max(1, Number((tile as any).realm) || 1);
    if (from !== fresh.realm) leaveRealmBookkeeping(nk, fresh, from);
    try { saveKingdom(nk, fresh.userId, fresh); return true; } catch (e) { /* again */ }
  }
  return false;
}

// Merges Kingdom `from` into `into`, `limit` castles per call (run again until done). Players with
// marches out are skipped and retried on the next call. Every move is recorded for rollback.
const rpcGmKingdomMerge: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const from = Math.floor(Number(req.from) || 0), into = Math.floor(Number(req.into) || 0);
  const limit = Math.max(1, Math.min(500, Math.floor(Number(req.limit) || 200)));
  const r = readRealmRegistry(nk);
  if (from === into || from < 1 || into < 1 || from > highestRealm(r.doc) || into > highestRealm(r.doc)) throw new Error('Choose two different Kingdoms that exist.');
  if (r.doc.merged && r.doc.merged[String(into)]) throw new Error(`Kingdom ${into} has itself joined another Kingdom.`);
  const already = r.doc.merged && r.doc.merged[String(from)];
  if (already && already !== into) throw new Error(`Kingdom ${from} already joined Kingdom ${already}.`);
  for (const k of [from, into]) {
    const war = readWar(nk, now, k).war;
    if (!war.settled && warPhase(war, now) === 'battle') throw new Error(`Kingdom ${k} is fighting its Throne War. Merge after it ends.`);
  }
  if (req.dryRun) {
    return JSON.stringify({ dryRun: true, from: from, into: into, castles: realmCastleCount(nk, from), guilds: realmGuildIds(nk, from).length, intoCastles: realmCastleCount(nk, into), intoStarterLands: starterLandsStatus(nk, into) });
  }
  const m = readMerge(nk, from, into);
  const rec: MergeRecord = m.rec && !m.rec.rolledBack ? m.rec : { from: from, into: into, startedAt: now, by: gm.userId, done: false, rolledBack: false, moved: [], guilds: [], skipped: [] };
  if (!already) {
    // Close `from` first so no new player or migration lands there during the merge.
    r.doc.merged = r.doc.merged || {};
    r.doc.merged[String(from)] = into;
    if (r.doc.open === from) r.doc.open = into;
    if (!writeRealmRegistry(nk, r.doc, r.version)) throw new Error('Kingdom settings changed meanwhile. Retry.');
    writeMerge(nk, rec);
    opsAudit(nk, 'gm', gm.userId, 'kingdom_merge_start', { from: from, into: into, reason: String(req.reason || '') }, now);
  }
  let moved = 0;
  const skipped: string[] = [];
  const owners = realmOwners(nk, from, limit + rec.skipped.length);
  for (let i = 0; i < owners.length && moved < limit; i++) {
    const state = loadKingdom(nk, owners[i]);
    if (!state) continue;
    if ((state.marches || []).length > 0 || (state.pvpMarches || []).some((x: any) => x.status !== 'done')) { skipped.push(state.userId); continue; }
    const before = { userId: state.userId, x: state.coords.x, y: state.coords.y };
    state.realm = from; // castles without the field are Kingdom 1
    moveCastleToRealm(nk, state, into);
    (state as any).kingdomJoinedAt = now;
    if (!saveMovedKingdom(nk, state)) { skipped.push(state.userId); continue; }
    rec.moved.push(before);
    moved++;
  }
  rec.skipped = skipped;
  const left = realmCastleCount(nk, from);
  if (left === 0) {
    const gids = realmGuildIds(nk, from);
    for (let i = 0; i < gids.length; i++) { setGuildRealm(nk, gids[i], into, from); rec.guilds.push(gids[i]); }
    if (!rec.done) chronicleAdd(nk, into, { key: `merge_${from}_into_${into}_${rec.startedAt}`, kind: 'kingdom', text: `The lords of Kingdom ${from} crossed the border and joined Kingdom ${into}.` }, now);
    rec.done = true;
  }
  writeMerge(nk, rec);
  opsAudit(nk, 'gm', gm.userId, 'kingdom_merge_step', { from: from, into: into, moved: moved, skipped: skipped.length, left: left }, now);
  return JSON.stringify({ from: from, into: into, moved: moved, movedTotal: rec.moved.length, skipped: skipped, remaining: left, done: rec.done });
};

// Undoes a merge: castles go back to their old spots in `from` (or the nearest free spot), Guilds
// go back, and `from` reopens. Also `limit` castles per call.
const rpcGmKingdomMergeRollback: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const from = Math.floor(Number(req.from) || 0), into = Math.floor(Number(req.into) || 0);
  const limit = Math.max(1, Math.min(500, Math.floor(Number(req.limit) || 200)));
  const m = readMerge(nk, from, into);
  if (!m.rec || m.rec.rolledBack) throw new Error('No merge of those Kingdoms to roll back.');
  const rec = m.rec;
  let restored = 0;
  const keep: { userId: string; x: number; y: number }[] = [];
  for (let i = 0; i < rec.moved.length; i++) {
    const e = rec.moved[i];
    if (restored >= limit) { keep.push(e); continue; }
    const state = loadKingdom(nk, e.userId);
    if (!state || realmOfState(state) !== into) continue; // gone, or moved on by itself since
    if ((state.marches || []).length > 0 || (state.pvpMarches || []).some((x: any) => x.status !== 'done')) { keep.push(e); continue; }
    moveCastleToRealm(nk, state, from, { x: e.x, y: e.y });
    if (!saveMovedKingdom(nk, state)) { keep.push(e); continue; }
    restored++;
  }
  rec.moved = keep;
  if (!keep.length) {
    for (let i = 0; i < rec.guilds.length; i++) setGuildRealm(nk, rec.guilds[i], from, into);
    rec.guilds = [];
    rec.rolledBack = true;
    for (let attempt = 0; attempt < 5; attempt++) {
      const r = readRealmRegistry(nk);
      if (r.doc.merged) delete r.doc.merged[String(from)];
      if (writeRealmRegistry(nk, r.doc, r.version)) break;
    }
  }
  writeMerge(nk, rec);
  opsAudit(nk, 'gm', gm.userId, 'kingdom_merge_rollback', { from: from, into: into, restored: restored, left: keep.length }, now);
  return JSON.stringify({ from: from, into: into, restored: restored, remaining: keep.length, rolledBack: rec.rolledBack });
};
