// Public v1.0 package 28: Operations.
//
// - GM console RPCs (moderators listed in COD_MODERATORS, or flagged in local development): look
//   up a player, read their battle and economy logs, send mail or a claim-once grant with a
//   written reason, refund a store purchase, approve paid categories after the economy review,
//   schedule server-driven events (with one-step rollback) and answer support tickets.
// - Every GM action, and every fraud signal, is written to the `ops_audit` log.
// - Crash and error telemetry from the client, grouped per day and message, rate-limited per player.
// - Player support tickets with replies by mail.
// - Server-driven live events: scheduled from the server, shown to every client, with a reward each
//   player can claim once while the event runs.
// Load, reconnect and backup-restore drills run from `ops_drills.mjs`.

const OPS_AUDIT = 'ops_audit';
const TELEMETRY = 'telemetry';
const TELEMETRY_RATE = 'telemetry_rate';
const TELEMETRY_PER_HOUR = 30;
const TICKETS = 'support_tickets';
const TICKET_INDEX = 'support_index';
const TICKET_OPEN_MAX = 3;
const TICKET_CATEGORIES = ['account', 'purchase', 'bug', 'report_player', 'other'];
const LIVE_EVENTS_KEY = 'live_events';
const GM_GRANT_MAX = 100000;

function opsAudit(nk: nkruntime.Nakama, kind: string, actorId: string, action: string, details: any, now: number): void {
  try {
    nk.storageWrite([{
      collection: OPS_AUDIT, key: `${now}_${nk.uuidv4().slice(0, 8)}`, userId: SYSTEM_USER_ID,
      value: { at: now, kind: kind, actorId: actorId, action: action, details: details }, permissionRead: 0, permissionWrite: 0
    }]);
  } catch (e) {
    // the audit must never block the action it records twice; a failed write is retried by the caller's retry
  }
}

function requireGm(ctx: nkruntime.Context, nk: nkruntime.Nakama): KingdomState {
  const state = requireKingdom(ctx, nk);
  if (!isModerator(ctx, state)) throw new Error('Only GMs can do this.');
  return state;
}

function gmReason(req: any): string {
  const r = String(req.reason || '').trim();
  if (r.length < 5) throw new Error('Write the reason for this action (at least 5 characters). It goes in the audit log.');
  return r.slice(0, 300);
}

// The newest system-owned records of a collection. `where` adds a filter on `value` with parameters from $4 on.
// (Paging with storageList returns the oldest first, so a page limit hid every new record.)
function newestRecords(nk: nkruntime.Nakama, collection: string, limit: number, where?: string, params?: any[]): { key: string; version: string; value: any }[] {
  const rows = nk.sqlQuery(
    `SELECT key, value::text AS value, version FROM storage WHERE collection = $1 AND user_id = $2 ${where ? 'AND ' + where : ''} ORDER BY update_time DESC, key DESC LIMIT $3`,
    ([collection, SYSTEM_USER_ID, limit] as any[]).concat(params || [])
  );
  return rows.map((r: any) => ({ key: String(r.key), version: String(r.version), value: sqlJson(r.value) }));
}

function countRecords(nk: nkruntime.Nakama, collection: string, where?: string): number {
  const rows = nk.sqlQuery(`SELECT count(*) AS n FROM storage WHERE collection = $1 AND user_id = $2 ${where ? 'AND ' + where : ''}`, [collection, SYSTEM_USER_ID]);
  return rows.length ? Number(rows[0].n) : 0;
}

// ---------------------------------------------------------------- GM console
function findPlayer(nk: nkruntime.Nakama, req: any): KingdomState {
  const id = String(req.userId || '').trim();
  if (id) {
    const k = loadKingdom(nk, id);
    if (!k) throw new Error('No kingdom for that player id.');
    return k;
  }
  const name = String(req.castleName || '').trim().toLowerCase();
  if (!name) throw new Error('Give a player id or castle name.');
  const tile = castleTileByLabel(nk, name);
  if (tile && tile.ownerUserId) {
    const k = loadKingdom(nk, tile.ownerUserId as string);
    if (k) return k;
  }
  throw new Error('No castle with that name.');
}

function playerSummary(nk: nkruntime.Nakama, k: KingdomState, now: number): any {
  const econ = reconcile(k, 'gems');
  return {
    userId: k.userId, castleName: k.castleName, nation: k.nation, might: k.might, castleLevel: k.buildings.castle.level,
    coords: k.coords, resources: k.resources, troops: k.troops, wounded: k.wounded || null,
    guildId: k.guildId || '', guildTag: k.guildTag || '', guildRole: k.guildRole || '',
    protection: protectionOf(k, now), cosmetics: k.cosmetics || [], gemReconcile: econ,
    mail: (k.mail || []).length, unclaimedMail: (k.mail || []).filter((m) => !!m.rewards && !m.claimed).length,
    purchases: myPurchases(nk, k.userId).map((p) => ({ id: p.id, offerId: p.offerId, status: p.status, at: p.at }))
  };
}

const rpcGmLookup: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const k = findPlayer(nk, req);
  opsAudit(nk, 'gm', gm.userId, 'lookup', { userId: k.userId }, now);
  return JSON.stringify({ player: playerSummary(nk, k, now) });
};

// Battle log: map marches, hunts, PvP fights and the request log of battles for one player.
const rpcGmBattleLog: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const k = findPlayer(nk, req);
  opsAudit(nk, 'gm', gm.userId, 'battle_log', { userId: k.userId }, now);
  const battles = (k.requestLog || []).filter((r) => /siege|campaign|finish|hunt|pvp|rally|throne/.test(r.rpc)).map((r) => ({ requestId: r.id, rpc: r.rpc, result: r.result.slice(0, 400) }));
  return JSON.stringify({
    userId: k.userId,
    marchReports: (k.marchReports || []).slice(0, 30),
    pvpReports: (k.pvpReports || []).slice(0, 30),
    battleRequests: battles.slice(-30),
    activeMarches: (k.marches || []).length + (k.pvpMarches || []).length
  });
};

const rpcGmEconomyLog: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const k = findPlayer(nk, req);
  opsAudit(nk, 'gm', gm.userId, 'economy_log', { userId: k.userId }, now);
  const e = econOf(k);
  return JSON.stringify({ userId: k.userId, gems: reconcile(k, 'gems'), entries: e.entries, debt: e.debt });
};

// A claim-once grant by mail, always with a reason. Compensation, not a balance edit.
const rpcGmGrant: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const k = findPlayer(nk, req);
  const rewards: MailRewards = { resources: {}, items: {} };
  const res = req.resources || {};
  for (const r in res) {
    if (['food', 'timber', 'stone', 'ore', 'gold', 'gems'].indexOf(r) < 0) throw new Error(`Unknown resource ${r}.`);
    const n = Math.floor(Number(res[r]));
    if (!(n > 0 && n <= GM_GRANT_MAX)) throw new Error(`Grant 1 to ${GM_GRANT_MAX} ${r}.`);
    rewards.resources![r] = n;
  }
  const items = req.items || {};
  for (const id in items) {
    const n = Math.floor(Number(items[id]));
    if (!(n > 0 && n <= 100)) throw new Error('Grant 1 to 100 of an item.');
    rewards.items![id] = n;
  }
  if (!Object.keys(rewards.resources!).length && !Object.keys(rewards.items!).length) throw new Error('Choose what to grant.');
  const mail = addMail(k, { category: 'system', title: String(req.title || 'A gift from the Crown of Dynasties team').slice(0, 60), body: `${String(req.body || reason).slice(0, 500)}`, rewards: rewards }, now);
  saveKingdom(nk, k.userId, k);
  opsAudit(nk, 'gm', gm.userId, 'grant', { userId: k.userId, rewards: rewards, reason: reason, mailId: mail.id }, now);
  return JSON.stringify({ mailId: mail.id, rewards: rewards });
};

const rpcGmRefund: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const out = refundPurchase(nk, String(req.purchaseId || ''), gm.userId, now);
  if (!out.already) opsAudit(nk, 'gm', gm.userId, 'refund', { purchaseId: req.purchaseId, reason: reason, revoked: out.purchase.revoked }, now);
  return JSON.stringify(out);
};

const rpcGmEconomyReview: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const out = setEconomyReview(nk, String(req.category || ''), !!req.approve, reason);
  opsAudit(nk, 'gm', gm.userId, req.approve ? 'economy_approve' : 'economy_close', { category: req.category, reason: reason }, now);
  return JSON.stringify(out);
};

const rpcGmAudit: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  requireGm(ctx, nk);
  const req = parsePayload(payload);
  const kind = String(req.kind || '');
  const actor = String(req.actorId || '');
  const list = newestRecords(nk, OPS_AUDIT, 100, "($4::text = '' OR value->>'kind' = $4::text) AND ($5::text = '' OR value->>'actorId' = $5::text)", [kind, actor])
    .map((o) => o.value).sort((a, b) => b.at - a.at);
  return JSON.stringify({ audit: list });
};

// ---------------------------------------------------------------- telemetry
function telemetryKey(day: number, kind: string, message: string, nk: nkruntime.Nakama): string {
  return `${day}_${kind}_${nk.sha256Hash(message).slice(0, 16)}`;
}

const rpcTelemetryReport: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  const req = parsePayload(payload);
  const events = (req.events || []).slice(0, 10);
  const now = nowSeconds();
  const hour = Math.floor(now / 3600);
  const rate = nk.storageRead([{ collection: TELEMETRY_RATE, key: 'rate', userId: ctx.userId }]);
  const cur = rate.length && (rate[0].value as any).hour === hour ? (rate[0].value as any).count : 0;
  const room = Math.max(0, TELEMETRY_PER_HOUR - cur);
  const take = events.slice(0, room);
  let stored = 0;
  for (let i = 0; i < take.length; i++) {
    const e = take[i] || {};
    const kind = ['crash', 'error', 'perf'].indexOf(e.kind) >= 0 ? e.kind : 'error';
    const message = String(e.message || '').slice(0, 300);
    if (!message) continue;
    const day = Math.floor(now / 86400);
    const key = telemetryKey(day, kind, message, nk);
    for (let attempt = 0; attempt < 3; attempt++) {
      const objs = nk.storageRead([{ collection: TELEMETRY, key: key, userId: SYSTEM_USER_ID }]);
      const v: any = objs.length ? objs[0].value : { day: day, kind: kind, message: message, count: 0, first: now, users: [], stack: '', device: '', appVersion: '', scene: '', fpsSamples: [] };
      v.count += 1;
      v.last = now;
      if (v.users.indexOf(ctx.userId) < 0 && v.users.length < 50) v.users.push(ctx.userId);
      if (!v.stack && e.stack) v.stack = String(e.stack).slice(0, 2000);
      v.device = String(e.device || v.device).slice(0, 80);
      v.appVersion = String(e.appVersion || v.appVersion).slice(0, 20);
      v.scene = String(e.scene || v.scene).slice(0, 40);
      if (kind === 'perf' && isFinite(Number(e.fps))) { v.fpsSamples.push(Math.round(Number(e.fps))); while (v.fpsSamples.length > 50) v.fpsSamples.shift(); }
      try {
        nk.storageWrite([{ collection: TELEMETRY, key: key, userId: SYSTEM_USER_ID, value: v, version: objs.length ? objs[0].version : '*', permissionRead: 0, permissionWrite: 0 }]);
        stored++;
        break;
      } catch (err) {
        // another report of the same error got there first; read again
      }
    }
    if (kind === 'crash') logger.error('client crash %s: %s', ctx.userId, message);
  }
  nk.storageWrite([{ collection: TELEMETRY_RATE, key: 'rate', userId: ctx.userId, value: { hour: hour, count: cur + take.length }, permissionRead: 0, permissionWrite: 0 }]);
  return JSON.stringify({ stored: stored, dropped: events.length - take.length });
};

const rpcGmTelemetry: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  requireGm(ctx, nk);
  const req = parsePayload(payload);
  const days = Math.max(1, Math.min(14, Math.floor(Number(req.days) || 1)));
  const today = Math.floor(nowSeconds() / 86400);
  const list = newestRecords(nk, TELEMETRY, 2000).map((o) => o.value).filter((v) => v.day > today - days);
  const groups = list.map((v) => {
    const fps = v.fpsSamples || [];
    const avg = fps.length ? Math.round(fps.reduce((a: number, b: number) => a + b, 0) / fps.length) : 0;
    return { kind: v.kind, message: v.message, count: v.count, players: v.users.length, first: v.first, last: v.last, appVersion: v.appVersion, device: v.device, scene: v.scene, stack: v.stack, avgFps: avg };
  }).sort((a, b) => b.count - a.count);
  const crashes = groups.filter((g) => g.kind === 'crash').reduce((a, g) => a + g.count, 0);
  return JSON.stringify({ days: days, crashes: crashes, groups: groups.slice(0, 100) });
};

// ---------------------------------------------------------------- support
function ticketView(t: any): any {
  return { id: t.id, userId: t.userId, castleName: t.castleName, category: t.category, text: t.text, purchaseId: t.purchaseId || '', status: t.status, at: t.at, replies: t.replies || [] };
}

function myTickets(nk: nkruntime.Nakama, userId: string): any[] {
  const idx = nk.storageList(userId, TICKET_INDEX, 100, undefined).objects || [];
  if (!idx.length) return [];
  const recs = nk.storageRead(idx.map((o) => ({ collection: TICKETS, key: o.key, userId: SYSTEM_USER_ID })));
  return recs.map((r) => ticketView(r.value)).sort((a, b) => b.at - a.at);
}

const rpcSupportTicketCreate: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const category = String(req.category || '');
  if (TICKET_CATEGORIES.indexOf(category) < 0) throw new Error('Choose account, purchase, bug, report_player or other.');
  const text = String(req.text || '').replace(/\s+/g, ' ').trim();
  if (text.length < 10) throw new Error('Describe the problem in at least 10 characters.');
  if (text.length > 1000) throw new Error('Keep it under 1,000 characters.');
  const open = myTickets(nk, state.userId).filter((t) => t.status !== 'closed');
  if (open.length >= TICKET_OPEN_MAX) throw new Error(`You have ${open.length} open tickets. Wait for a reply before opening another.`);
  const id = `t_${now}_${nk.uuidv4().slice(0, 6)}`;
  const t = { id: id, userId: state.userId, castleName: state.castleName, category: category, text: text, purchaseId: String(req.purchaseId || '').slice(0, 120), status: 'open', at: now, replies: [] as any[], appVersion: String(req.appVersion || '').slice(0, 20), device: String(req.device || '').slice(0, 80) };
  nk.storageWrite([
    { collection: TICKETS, key: id, userId: SYSTEM_USER_ID, value: t, version: '*', permissionRead: 0, permissionWrite: 0 },
    { collection: TICKET_INDEX, key: id, userId: state.userId, value: { at: now }, permissionRead: 1, permissionWrite: 0 }
  ]);
  return respond(state, { ticket: ticketView(t), tickets: myTickets(nk, state.userId) });
};

const rpcSupportTickets: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { tickets: myTickets(nk, state.userId), categories: TICKET_CATEGORIES });
};

const rpcGmTickets: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  requireGm(ctx, nk);
  const req = parsePayload(payload);
  const status = String(req.status || 'open');
  const list = newestRecords(nk, TICKETS, 2000, "($4::text = 'all' OR value->>'status' = $4::text)", [status]).map((o) => ticketView(o.value)).sort((a, b) => a.at - b.at);
  return JSON.stringify({ tickets: list.slice(0, 100) });
};

// The reply also goes to the player's mailbox.
const rpcGmTicketReply: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const text = String(req.text || '').trim();
  if (text.length < 2) throw new Error('Write a reply.');
  const objs = nk.storageRead([{ collection: TICKETS, key: String(req.ticketId || ''), userId: SYSTEM_USER_ID }]);
  if (!objs.length) throw new Error('No ticket with that id.');
  const t = objs[0].value as any;
  const replies = (t.replies || []).concat([{ at: now, by: 'Support', text: text.slice(0, 1000) }]);
  const next = shallowWith(t, { replies: replies, status: req.close ? 'closed' : 'answered' });
  const k = loadKingdom(nk, t.userId);
  const writes: nkruntime.StorageWriteRequest[] = [{ collection: TICKETS, key: t.id, userId: SYSTEM_USER_ID, value: next, version: objs[0].version, permissionRead: 0, permissionWrite: 0 }];
  if (k) {
    addMail(k, { category: 'system', title: 'Support replied', body: `About your ${t.category} ticket: ${text.slice(0, 450)}` }, now);
    writes.push(kingdomWrite(k));
  }
  try {
    nk.storageWrite(writes);
  } catch (e) {
    throw new Error('The ticket changed while you replied. Reload it.');
  }
  opsAudit(nk, 'gm', gm.userId, 'ticket_reply', { ticketId: t.id, close: !!req.close }, now);
  return JSON.stringify({ ticket: ticketView(next) });
};

// ---------------------------------------------------------------- live events
interface LiveEvent { id: string; name: string; description: string; startAt: number; endAt: number; reward: MailRewards | null }

function readLiveEvents(nk: nkruntime.Nakama): { value: { events: LiveEvent[]; previous: LiveEvent[] | null; publishedAt: number; by: string }; version: string } {
  const objs = nk.storageRead([{ collection: 'remote_config', key: LIVE_EVENTS_KEY, userId: SYSTEM_USER_ID }]);
  if (!objs.length) return { value: { events: [], previous: null, publishedAt: 0, by: '' }, version: '*' };
  return { value: objs[0].value as any, version: objs[0].version };
}

function validateEvents(raw: any): LiveEvent[] {
  if (!Array.isArray(raw)) throw new Error('events must be a list.');
  if (raw.length > 20) throw new Error('Schedule at most 20 events.');
  const ids: string[] = [];
  return raw.map((e: any) => {
    const id = String(e.id || '');
    if (!/^[a-z0-9_]{3,40}$/.test(id)) throw new Error(`Event id "${id}" must be 3–40 lowercase letters, digits or _.`);
    if (ids.indexOf(id) >= 0) throw new Error(`Event id ${id} is used twice.`);
    ids.push(id);
    const startAt = Math.floor(Number(e.startAt));
    const endAt = Math.floor(Number(e.endAt));
    if (!(startAt > 0 && endAt > startAt)) throw new Error(`Event ${id} must end after it starts.`);
    if (endAt - startAt > 14 * 86400) throw new Error(`Event ${id} is longer than 14 days.`);
    let reward: MailRewards | null = null;
    if (e.reward) {
      reward = { resources: {}, items: {} };
      for (const r in e.reward.resources || {}) {
        const n = Math.floor(Number(e.reward.resources[r]));
        if (['food', 'timber', 'stone', 'gold', 'gems'].indexOf(r) < 0 || !(n > 0 && n <= 50000)) throw new Error(`Event ${id}: reward ${r} must be 1 to 50,000.`);
        reward.resources![r] = n;
      }
      for (const it in e.reward.items || {}) {
        const n = Math.floor(Number(e.reward.items[it]));
        if (!(n > 0 && n <= 20)) throw new Error(`Event ${id}: reward items must be 1 to 20.`);
        reward.items![it] = n;
      }
    }
    return { id: id, name: String(e.name || id).slice(0, 40), description: String(e.description || '').slice(0, 200), startAt: startAt, endAt: endAt, reward: reward };
  });
}

function liveEventsView(nk: nkruntime.Nakama, state: KingdomState, now: number): any[] {
  const claimed: string[] = (state as any).liveEventsClaimed || [];
  return readLiveEvents(nk).value.events.filter((e) => e.endAt > now - 86400).map((e) => ({
    id: e.id, name: e.name, description: e.description, startAt: e.startAt, endAt: e.endAt,
    phase: now < e.startAt ? 'upcoming' : now < e.endAt ? 'live' : 'ended',
    rewardsText: e.reward ? rewardsText(e.reward) : '', claimed: claimed.indexOf(e.id) >= 0,
    canClaim: !!e.reward && now >= e.startAt && now < e.endAt && claimed.indexOf(e.id) < 0
  }));
}

const rpcLiveEvents: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { liveEvents: liveEventsView(nk, state, nowSeconds()) });
};

const rpcLiveEventClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const e = readLiveEvents(nk).value.events.filter((x) => x.id === req.eventId)[0];
  if (!e) throw new Error('That event is not scheduled.');
  if (now < e.startAt) throw new Error('That event has not started yet.');
  if (now >= e.endAt) throw new Error('That event has ended.');
  if (!e.reward) throw new Error('That event has no reward to claim.');
  const claimed: string[] = (state as any).liveEventsClaimed || [];
  if (claimed.indexOf(e.id) >= 0) throw new Error('You already claimed this event reward.');
  (state as any).liveEventsClaimed = claimed.concat([e.id]).slice(-50);
  grantRewards(state, e.reward, `event:${e.id}`);
  const result = { claimed: e.id, granted: e.reward, grantedText: rewardsText(e.reward) };
  logRequest(state, req.requestId, 'live_event_claim', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, shallowWith(result, { liveEvents: liveEventsView(nk, state, now) }));
};

const rpcGmEventsPublish: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const events = validateEvents(req.events);
  const cur = readLiveEvents(nk);
  try {
    nk.storageWrite([{ collection: 'remote_config', key: LIVE_EVENTS_KEY, userId: SYSTEM_USER_ID, value: { events: events, previous: cur.value.events, publishedAt: now, by: gm.userId }, version: cur.version, permissionRead: 0, permissionWrite: 0 }]);
  } catch (e) {
    throw new Error('Someone else published events first. Reload and try again.');
  }
  opsAudit(nk, 'gm', gm.userId, 'events_publish', { ids: events.map((e) => e.id), reason: reason }, now);
  return JSON.stringify({ events: events });
};

const rpcGmEventsRollback: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const cur = readLiveEvents(nk);
  if (!cur.value.previous) throw new Error('There is no earlier schedule to restore.');
  nk.storageWrite([{ collection: 'remote_config', key: LIVE_EVENTS_KEY, userId: SYSTEM_USER_ID, value: { events: cur.value.previous, previous: null, publishedAt: now, by: gm.userId }, version: cur.version, permissionRead: 0, permissionWrite: 0 }]);
  opsAudit(nk, 'gm', gm.userId, 'events_rollback', { restored: cur.value.previous.map((e) => e.id), reason: reason }, now);
  return JSON.stringify({ events: cur.value.previous });
};

// Server health for the console and the drills: time, counts and the build's feature flags.
const rpcOpsHealth: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  requireGm(ctx, nk);
  const now = nowSeconds();
  return JSON.stringify({
    serverTime: now,
    guilds: countRecords(nk, GUILD_COLLECTION),
    openTickets: countRecords(nk, TICKETS, "value->>'status' <> 'closed'"),
    liveEvents: readLiveEvents(nk).value.events.length,
    devTools: !!ctx.env && ctx.env['COD_DEV_TOOLS'] === 'true'
  });
};
