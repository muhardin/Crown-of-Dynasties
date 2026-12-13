// Public v1.0 package 37: Anti-cheat and fraud.
//
// Rate limits: every guarded RPC counts against a per-player sliding window before it runs (failed
// calls count too). Map actions share one bucket. Limits are always enforced.
//
// Detection runs in shadow mode: detectors raise alerts for GMs and never punish anyone by
// themselves. A GM reviews each alert (confirm or dismiss) and may warn or restrict the player; the
// player can appeal once per alert from Settings, and a GM upholds or lifts it. Dismissed and
// overturned alerts are the measured false positives of each detector (gm_ac_stats).
//
// Detectors:
//   bot_timing     map actions at machine-regular intervals (low spread over the last 12 gaps)
//   bot_uptime     map actions in 20+ distinct hours of the last 24
//   bot_rate       hitting the rate limit again and again within an hour
//   rmt_feeder     three or more wins in a day against one undefended castle (resources passed
//                  between accounts by "attacking" a feeder); both accounts are named
//   topup_velocity many store purchases in an hour, stricter on new accounts
//   topup_refunds  two or more refunds in 30 days
//   topup_reuse    a store receipt sent from a second account

const AC_RATE = 'ac_rate';
const AC_STANDING = 'ac_standing';
const AC_ALERTS = 'ac_alerts';
const AC_FLOWS = 'ac_flows';
const AC_CONFIG_KEY = 'anticheat';

interface RateLimit { n: number; windowSec: number }
const AC_LIMITS: { [bucket: string]: RateLimit } = {
  map: { n: 30, windowSec: 60 },
  map_hour: { n: 600, windowSec: 3600 },
  purchase: { n: 20, windowSec: 3600 },
  chat: { n: 30, windowSec: 60 },
  donate: { n: 60, windowSec: 3600 },
  arena: { n: 40, windowSec: 3600 }
};

// Which buckets each guarded RPC counts against, and whether a restriction blocks it.
const AC_GUARDED: { [rpc: string]: { buckets: string[]; map: boolean } } = {
  march_to_tile: { buckets: ['map', 'map_hour'], map: true },
  march_dispatch: { buckets: ['map', 'map_hour'], map: true },
  pvp_dispatch: { buckets: ['map', 'map_hour'], map: true },
  scout_tile: { buckets: ['map', 'map_hour'], map: true },
  rally_start: { buckets: ['map', 'map_hour'], map: true },
  rally_join: { buckets: ['map', 'map_hour'], map: true },
  shop_purchase: { buckets: ['purchase'], map: false },
  guild_chat_send: { buckets: ['chat'], map: false },
  guild_donate: { buckets: ['donate'], map: false },
  arena_find: { buckets: ['arena'], map: true },
  arena_fight: { buckets: ['arena'], map: true }
};

const AC_DEFAULTS = {
  timingActions: 12,     // gaps looked at
  timingMaxSpread: 0.05, // coefficient of variation of the gaps
  timingMinGapSec: 2,    // faster than this is rate limiting's job
  uptimeHours: 20,       // distinct active hours in the last 24
  rateHits: 5,           // rate-limit hits in an hour
  feederWins: 3,         // wins against one undefended castle in 24 h
  feederLoot: 2000,
  velocityNew: 5,        // purchases in an hour on an account under 2 days old
  velocityAny: 10,       // purchases in an hour on any account
  refunds: 2             // refunds in 30 days
};

const AC_DETECTORS: { [kind: string]: { label: string; severity: string; area: string } } = {
  bot_timing: { label: 'Machine-regular map actions', severity: 'medium', area: 'bot' },
  bot_uptime: { label: 'Map actions around the clock', severity: 'medium', area: 'bot' },
  bot_rate: { label: 'Repeated rate-limit hits', severity: 'low', area: 'bot' },
  rmt_feeder: { label: 'Resources fed from an undefended castle', severity: 'high', area: 'rmt' },
  topup_velocity: { label: 'Many store purchases in an hour', severity: 'medium', area: 'topup' },
  topup_refunds: { label: 'Repeated refunds', severity: 'high', area: 'topup' },
  topup_reuse: { label: 'Store receipt sent from a second account', severity: 'high', area: 'topup' },
  referral_farm: { label: 'Many new accounts on one referral code', severity: 'medium', area: 'rmt' } // package 31
};

interface RateDoc {
  b: { [bucket: string]: number[] };
  map: number[];          // last map-action times
  hours: { [hour: string]: number };
  hits: number[];         // rate-limit hits
  purchases: number[];
  refunds: number[];
}

interface Standing {
  warnings: { alertId: string; at: number; text: string }[];
  restriction: { until: number; reason: string; alertId: string; at: number } | null;
}

interface AcAlert {
  id: string;
  kind: string;
  label: string;
  severity: string;
  area: string;
  userId: string;
  name: string;
  linked: string[];
  at: number;
  evidence: string[];
  status: 'open' | 'confirmed' | 'dismissed' | 'overturned';
  action: string;            // none, warn, restrict
  restrictHours: number;
  reviewedBy: string;
  reviewedAt: number;
  reviewNote: string;
  appeal: { text: string; at: number; status: 'pending' | 'upheld' | 'lifted'; resolvedBy: string; resolvedAt: number; note: string } | null;
}

function acConfig(nk: nkruntime.Nakama): typeof AC_DEFAULTS {
  const out: any = shallowWith(AC_DEFAULTS, {});
  try {
    const r = nk.storageRead([{ collection: 'remote_config', key: AC_CONFIG_KEY, userId: SYSTEM_USER_ID }]);
    const v = r.length ? (r[0].value as any) : null;
    if (v && v.thresholds) for (const k in v.thresholds) if (typeof v.thresholds[k] === 'number' && k in AC_DEFAULTS) out[k] = v.thresholds[k];
  } catch (e) { /* defaults */ }
  return out;
}

function emptyRateDoc(): RateDoc {
  return { b: {}, map: [], hours: {}, hits: [], purchases: [], refunds: [] };
}

function readRateDoc(nk: nkruntime.Nakama, userId: string): { doc: RateDoc; version: string } {
  const r = nk.storageRead([{ collection: AC_RATE, key: 'r', userId: userId }]);
  if (!r.length) return { doc: emptyRateDoc(), version: '*' };
  const d = r[0].value as any;
  return { doc: { b: d.b || {}, map: d.map || [], hours: d.hours || {}, hits: d.hits || [], purchases: d.purchases || [], refunds: d.refunds || [] }, version: r[0].version };
}

function writeRateDoc(nk: nkruntime.Nakama, userId: string, doc: RateDoc, version: string): void {
  nk.storageWrite([{ collection: AC_RATE, key: 'r', userId: userId, value: doc, version: version, permissionRead: 0, permissionWrite: 0 }]);
}

// Read, change and write one player's rate document; a version conflict is retried, and after
// that the change is dropped (anti-cheat bookkeeping must never block play).
function updateRateDoc(nk: nkruntime.Nakama, userId: string, change: (d: RateDoc) => void): RateDoc | null {
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = readRateDoc(nk, userId);
    change(cur.doc);
    try {
      writeRateDoc(nk, userId, cur.doc, cur.version);
      return cur.doc;
    } catch (e) { /* retry */ }
  }
  return null;
}

function readStanding(nk: nkruntime.Nakama, userId: string): { doc: Standing; version: string } {
  const r = nk.storageRead([{ collection: AC_STANDING, key: 'standing', userId: userId }]);
  if (!r.length) return { doc: { warnings: [], restriction: null }, version: '*' };
  const v = r[0].value as any;
  return { doc: { warnings: v.warnings || [], restriction: v.restriction || null }, version: r[0].version };
}

function writeStanding(nk: nkruntime.Nakama, userId: string, doc: Standing, version: string): void {
  nk.storageWrite([{ collection: AC_STANDING, key: 'standing', userId: userId, value: doc, version: version, permissionRead: 1, permissionWrite: 0 }]);
}

function activeRestriction(s: Standing, now: number) {
  return s.restriction && s.restriction.until > now ? s.restriction : null;
}

function acPlayerName(nk: nkruntime.Nakama, userId: string): string {
  const k = loadKingdom(nk, userId);
  return k ? (k.castleName || playerName(k)) : userId.slice(0, 8);
}

// Raises an alert once per player, detector and day. Returns true when a new alert was written.
function raiseAlert(nk: nkruntime.Nakama, kind: string, userId: string, evidence: string[], now: number, linked?: string[]): boolean {
  const d = AC_DETECTORS[kind];
  if (!d) return false;
  const id = `${kind}:${userId}:${Math.floor(now / 86400)}`;
  const alert: AcAlert = {
    id: id, kind: kind, label: d.label, severity: d.severity, area: d.area, userId: userId, name: acPlayerName(nk, userId), linked: linked || [],
    at: now, evidence: evidence, status: 'open', action: 'none', restrictHours: 0, reviewedBy: '', reviewedAt: 0, reviewNote: '', appeal: null
  };
  try {
    nk.storageWrite([{ collection: AC_ALERTS, key: id, userId: SYSTEM_USER_ID, value: alert, version: '*', permissionRead: 0, permissionWrite: 0 }]);
    return true;
  } catch (e) {
    return false; // already raised today
  }
}

function pruneTimes(list: number[], since: number, keep: number): number[] {
  const out = list.filter((t) => t > since);
  return out.length > keep ? out.slice(out.length - keep) : out;
}

// Bot detectors on a player's recent map actions.
function checkBotSignals(nk: nkruntime.Nakama, userId: string, d: RateDoc, now: number): void {
  const cfg = acConfig(nk);
  const times = d.map;
  if (times.length >= cfg.timingActions + 1) {
    const gaps: number[] = [];
    for (let i = times.length - cfg.timingActions; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
    let mean = 0;
    for (let i = 0; i < gaps.length; i++) mean += gaps[i];
    mean /= gaps.length;
    if (mean >= cfg.timingMinGapSec) {
      let v = 0;
      for (let i = 0; i < gaps.length; i++) v += (gaps[i] - mean) * (gaps[i] - mean);
      const cv = Math.sqrt(v / gaps.length) / mean;
      if (cv <= cfg.timingMaxSpread) {
        raiseAlert(nk, 'bot_timing', userId, [`Last ${gaps.length} map actions every ${mean.toFixed(1)} s with a spread of ${(cv * 100).toFixed(1)}% (people vary by well over ${(cfg.timingMaxSpread * 100).toFixed(0)}%).`], now);
      }
    }
  }
  let hours = 0;
  for (const h in d.hours) if (Number(h) > Math.floor(now / 3600) - 24) hours++;
  if (hours >= cfg.uptimeHours) raiseAlert(nk, 'bot_uptime', userId, [`Map actions in ${hours} of the last 24 hours.`], now);
  const hits = d.hits.filter((t) => t > now - 3600).length;
  if (hits >= cfg.rateHits) raiseAlert(nk, 'bot_rate', userId, [`${hits} rate-limit hits in the last hour.`], now);
}

// Counts the call, refuses it over a limit or under a restriction, and records map-action timing.
function acGuard(ctx: nkruntime.Context, nk: nkruntime.Nakama, rpc: string): void {
  if (!ctx.userId || (ctx as any).devBot) return;
  const g = AC_GUARDED[rpc];
  if (!g) return;
  const now = Date.now() / 1000;
  if (g.map) {
    const r = activeRestriction(readStanding(nk, ctx.userId).doc, now);
    if (r) throw new Error(`Your account cannot use the map, PvP or the Arena until ${new Date(r.until * 1000).toISOString().replace('T', ' ').slice(0, 16)} UTC: ${r.reason}. You can appeal in Settings → Account.`);
  }
  let refused: { bucket: string; wait: number } | null = null;
  const doc = updateRateDoc(nk, ctx.userId, (d) => {
    refused = null;
    for (let i = 0; i < g.buckets.length; i++) {
      const b = g.buckets[i];
      const lim = AC_LIMITS[b];
      const list = (d.b[b] || []).filter((t) => t > now - lim.windowSec);
      if (list.length >= lim.n && !refused) refused = { bucket: b, wait: Math.ceil(list[0] + lim.windowSec - now) };
      d.b[b] = list;
    }
    if (refused) {
      d.hits = pruneTimes(d.hits.concat([now]), now - 3600, 50);
      return;
    }
    for (let i = 0; i < g.buckets.length; i++) d.b[g.buckets[i]] = d.b[g.buckets[i]].concat([now]);
    if (g.map) {
      d.map = pruneTimes(d.map.concat([now]), now - 86400, 40);
      const h = String(Math.floor(now / 3600));
      const hours: { [h: string]: number } = {};
      for (const k in d.hours) if (Number(k) > Math.floor(now / 3600) - 24) hours[k] = d.hours[k];
      hours[h] = (hours[h] || 0) + 1;
      d.hours = hours;
    }
  });
  if (doc && (g.map || refused)) checkBotSignals(nk, ctx.userId, doc, now);
  const r = refused as { bucket: string; wait: number } | null;
  if (r) throw new Error(`Too many requests. Wait ${Math.max(1, r.wait)} s and try again.`);
}

// ------------------------------------------------------------------ RMT: feeder castles
// Called for every won castle attack. A feeder is a castle that keeps being "beaten" with nothing
// defending it, passing its resources to one attacker.
function acRecordLoot(nk: nkruntime.Nakama, attackerId: string, defenderId: string, loot: { food: number; timber: number; gold: number }, defense: number, at: number, marchId: string): void {
  try {
    const cfg = acConfig(nk);
    const r = nk.storageRead([{ collection: AC_FLOWS, key: 'loot', userId: attackerId }]);
    const list: any[] = (r.length ? ((r[0].value as any).list || []) : []).filter((e: any) => e.at > at - 86400);
    if (list.some((e: any) => e.marchId === marchId)) return; // a retried settlement
    list.push({ marchId: marchId, defenderId: defenderId, at: at, loot: loot.food + loot.timber + loot.gold, defense: defense });
    nk.storageWrite([{ collection: AC_FLOWS, key: 'loot', userId: attackerId, value: { list: list.slice(-100) }, version: r.length ? r[0].version : '*', permissionRead: 0, permissionWrite: 0 }]);
    const fed = list.filter((e) => e.defenderId === defenderId && e.defense === 0);
    let total = 0;
    for (let i = 0; i < fed.length; i++) total += fed[i].loot;
    if (fed.length >= cfg.feederWins && total >= cfg.feederLoot) {
      raiseAlert(nk, 'rmt_feeder', attackerId, [`${fed.length} wins in 24 h against ${acPlayerName(nk, defenderId)}, which had no defense each time.`, `${total} resources taken from that castle.`], at, [defenderId]);
    }
  } catch (e) { /* bookkeeping only */ }
}

// ------------------------------------------------------------------ Top-up fraud
function acRecordPurchase(nk: nkruntime.Nakama, userId: string, now: number): void {
  const cfg = acConfig(nk);
  const d = updateRateDoc(nk, userId, (x) => { x.purchases = pruneTimes(x.purchases.concat([now]), now - 86400, 50); });
  if (!d) return;
  const hour = d.purchases.filter((t) => t > now - 3600).length;
  let ageDays = 99;
  try { ageDays = (now - Number(nk.accountGetId(userId).user.createTime)) / 86400; } catch (e) { /* unknown */ }
  if (hour >= cfg.velocityAny || (ageDays < 2 && hour >= cfg.velocityNew)) {
    raiseAlert(nk, 'topup_velocity', userId, [`${hour} store purchases in the last hour.`, ageDays < 2 ? `The account is ${Math.max(0, ageDays * 24).toFixed(0)} hours old.` : 'An older account.'], now);
  }
}

function acRecordRefund(nk: nkruntime.Nakama, userId: string, now: number): void {
  const cfg = acConfig(nk);
  const d = updateRateDoc(nk, userId, (x) => { x.refunds = pruneTimes(x.refunds.concat([now]), now - 30 * 86400, 50); });
  if (d && d.refunds.length >= cfg.refunds) raiseAlert(nk, 'topup_refunds', userId, [`${d.refunds.length} refunds in 30 days.`], now);
}

function acRecordReceiptReuse(nk: nkruntime.Nakama, userId: string, ownerId: string, key: string, now: number): void {
  raiseAlert(nk, 'topup_reuse', userId, [`Sent receipt ${key}, which already belongs to ${acPlayerName(nk, ownerId)}.`], now, [ownerId]);
}

// ------------------------------------------------------------------ Guarded RPCs
// Nakama registers only functions declared at the top level, so each guarded RPC has a wrapper.
function acRun(rpc: string, fn: nkruntime.RpcFunction, ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  acGuard(ctx, nk, rpc);
  return fn(ctx, logger, nk, payload) as string;
}
const rpcAcMarchToTile: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('march_to_tile', rpcMarchToTile, ctx, logger, nk, payload); };
const rpcAcMarchDispatch: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('march_dispatch', rpcMarchDispatch, ctx, logger, nk, payload); };
const rpcAcPvpDispatch: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('pvp_dispatch', rpcPvpDispatch, ctx, logger, nk, payload); };
const rpcAcScoutTile: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('scout_tile', rpcScoutTile, ctx, logger, nk, payload); };
const rpcAcRallyStart: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('rally_start', rpcRallyStart, ctx, logger, nk, payload); };
const rpcAcRallyJoin: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('rally_join', rpcRallyJoin, ctx, logger, nk, payload); };
const rpcAcShopPurchase: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('shop_purchase', rpcShopPurchase, ctx, logger, nk, payload); };
const rpcAcGuildChatSend: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('guild_chat_send', rpcGuildChatSend, ctx, logger, nk, payload); };
const rpcAcGuildDonate: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('guild_donate', rpcGuildDonate, ctx, logger, nk, payload); };
const rpcAcArenaFind: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('arena_find', rpcArenaFind, ctx, logger, nk, payload); };
const rpcAcArenaFight: nkruntime.RpcFunction = function (ctx, logger, nk, payload) { return acRun('arena_fight', rpcArenaFight, ctx, logger, nk, payload); };

// ------------------------------------------------------------------ GM review
function readAlert(nk: nkruntime.Nakama, id: string): { alert: AcAlert; version: string } {
  const r = nk.storageRead([{ collection: AC_ALERTS, key: id, userId: SYSTEM_USER_ID }]);
  if (!r.length) throw new Error('That alert does not exist.');
  return { alert: r[0].value as AcAlert, version: r[0].version };
}

function allAlerts(nk: nkruntime.Nakama): AcAlert[] {
  return newestRecords(nk, AC_ALERTS, 2000).map((o) => o.value as AcAlert).sort((a, b) => b.at - a.at);
}

function alertView(a: AcAlert): any {
  return shallowWith(a, {});
}

const rpcGmAcAlerts: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  let list = allAlerts(nk);
  if (req.status) list = list.filter((a) => a.status === req.status);
  if (req.kind) list = list.filter((a) => a.kind === req.kind);
  if (req.appeals) list = list.filter((a) => !!a.appeal && a.appeal.status === 'pending');
  if (req.userId) list = list.filter((a) => a.userId === req.userId || a.linked.indexOf(String(req.userId)) >= 0);
  opsAudit(nk, 'gm', gm.userId, 'ac_alerts', { status: req.status || '', kind: req.kind || '' }, nowSeconds());
  return JSON.stringify({ alerts: list.slice(0, 100).map(alertView), open: allAlerts(nk).filter((a) => a.status === 'open').length, detectors: AC_DETECTORS });
};

// Confirm or dismiss an alert. A confirmed alert may warn the player or restrict their map, PvP and
// Arena actions for some hours; either is mailed to the player with the reason, and can be appealed.
const rpcGmAcReview: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const { alert, version } = readAlert(nk, String(req.alertId || ''));
  if (alert.status !== 'open') throw new Error(`That alert was already ${alert.status}.`);
  const decision = String(req.decision || '');
  if (decision !== 'confirm' && decision !== 'dismiss') throw new Error('Choose confirm or dismiss.');
  const action = decision === 'dismiss' ? 'none' : String(req.action || 'none');
  if (['none', 'warn', 'restrict'].indexOf(action) < 0) throw new Error('Choose no action, warn or restrict.');
  const hours = action === 'restrict' ? Math.max(1, Math.min(720, Math.floor(Number(req.hours) || 24))) : 0;
  const updated: AcAlert = shallowWith(alert, { status: decision === 'confirm' ? 'confirmed' : 'dismissed', action: action, restrictHours: hours, reviewedBy: gm.userId, reviewedAt: now, reviewNote: reason });
  nk.storageWrite([{ collection: AC_ALERTS, key: alert.id, userId: SYSTEM_USER_ID, value: updated, version: version, permissionRead: 0, permissionWrite: 0 }]);
  if (action !== 'none') applyStanding(nk, alert, action, hours, reason, now);
  opsAudit(nk, 'anticheat', gm.userId, `review_${decision}`, { alertId: alert.id, userId: alert.userId, action: action, hours: hours, reason: reason }, now);
  return JSON.stringify({ alert: alertView(updated) });
};

function applyStanding(nk: nkruntime.Nakama, alert: AcAlert, action: string, hours: number, reason: string, now: number): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    const s = readStanding(nk, alert.userId);
    const doc = s.doc;
    if (action === 'warn') doc.warnings = doc.warnings.concat([{ alertId: alert.id, at: now, text: reason }]).slice(-20);
    else doc.restriction = { until: now + hours * 3600, reason: reason, alertId: alert.id, at: now };
    try { writeStanding(nk, alert.userId, doc, s.version); break; } catch (e) { if (attempt === 2) throw e; }
  }
  mailPlayer(nk, alert.userId, action === 'warn' ? 'A warning on your account' : 'Your account is restricted',
    action === 'warn'
      ? `A game master reviewed your account and issued a warning: ${reason}. If you think this is wrong, appeal in Settings → Account.`
      : `A game master restricted map, PvP and Arena actions for ${hours} hours: ${reason}. Everything else still works. If you think this is wrong, appeal in Settings → Account.`, now);
}

function mailPlayer(nk: nkruntime.Nakama, userId: string, title: string, body: string, now: number): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    const k = loadKingdom(nk, userId);
    if (!k) return;
    addMail(k, { category: 'system', title: title, body: body }, now);
    try { saveKingdom(nk, userId, k); return; } catch (e) { /* retry on a version conflict */ }
  }
}

const rpcGmAcAppealResolve: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const now = nowSeconds();
  const { alert, version } = readAlert(nk, String(req.alertId || ''));
  if (!alert.appeal || alert.appeal.status !== 'pending') throw new Error('That alert has no open appeal.');
  const lift = req.decision === 'lift';
  if (!lift && req.decision !== 'uphold') throw new Error('Choose uphold or lift.');
  const updated: AcAlert = shallowWith(alert, {
    status: lift ? 'overturned' : alert.status,
    appeal: shallowWith(alert.appeal, { status: lift ? 'lifted' : 'upheld', resolvedBy: gm.userId, resolvedAt: now, note: reason })
  });
  nk.storageWrite([{ collection: AC_ALERTS, key: alert.id, userId: SYSTEM_USER_ID, value: updated, version: version, permissionRead: 0, permissionWrite: 0 }]);
  if (lift) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const s = readStanding(nk, alert.userId);
      const doc = s.doc;
      if (doc.restriction && doc.restriction.alertId === alert.id) doc.restriction = null;
      doc.warnings = doc.warnings.filter((w) => w.alertId !== alert.id);
      try { writeStanding(nk, alert.userId, doc, s.version); break; } catch (e) { if (attempt === 2) throw e; }
    }
  }
  mailPlayer(nk, alert.userId, lift ? 'Your appeal was accepted' : 'Your appeal was reviewed',
    lift ? `Your appeal was accepted and the ${alert.action === 'restrict' ? 'restriction' : 'warning'} is removed. ${reason}` : `A game master reviewed your appeal and kept the decision: ${reason}`, now);
  opsAudit(nk, 'anticheat', gm.userId, lift ? 'appeal_lift' : 'appeal_uphold', { alertId: alert.id, userId: alert.userId, reason: reason }, now);
  return JSON.stringify({ alert: alertView(updated) });
};

// False positives by detector: dismissed and overturned alerts out of all reviewed. A detector is
// only a candidate for automatic action after 20 reviews under 5% false positives; this package
// never enforces automatically.
function detectorStats(nk: nkruntime.Nakama): any[] {
  const all = allAlerts(nk);
  const out: any[] = [];
  for (const kind in AC_DETECTORS) {
    const list = all.filter((a) => a.kind === kind);
    const confirmed = list.filter((a) => a.status === 'confirmed').length;
    const dismissed = list.filter((a) => a.status === 'dismissed').length;
    const overturned = list.filter((a) => a.status === 'overturned').length;
    const reviewed = confirmed + dismissed + overturned;
    const fp = reviewed > 0 ? Math.round(((dismissed + overturned) / reviewed) * 1000) / 10 : 0;
    out.push({
      kind: kind, label: AC_DETECTORS[kind].label, total: list.length, open: list.filter((a) => a.status === 'open').length,
      confirmed: confirmed, dismissed: dismissed, overturned: overturned, reviewed: reviewed, falsePositivePercent: fp,
      readiness: reviewed < 20 ? `shadow: ${reviewed} of 20 reviews` : fp >= 5 ? `shadow: ${fp}% false positives` : 'candidate for automatic action (still off)'
    });
  }
  return out;
}

const rpcGmAcStats: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  requireGm(ctx, nk);
  return JSON.stringify({ detectors: detectorStats(nk), limits: AC_LIMITS, thresholds: acConfig(nk), enforcement: 'GM review only' });
};

// ------------------------------------------------------------------ Player: standing and appeals
function standingView(nk: nkruntime.Nakama, userId: string, now: number): any {
  const s = readStanding(nk, userId).doc;
  const ids: string[] = s.warnings.map((w) => w.alertId);
  if (s.restriction) ids.push(s.restriction.alertId);
  const alerts = ids.length ? nk.storageRead(ids.map((id) => ({ collection: AC_ALERTS, key: id, userId: SYSTEM_USER_ID }))).map((o) => o.value as AcAlert) : [];
  const appealOf = (id: string) => {
    const a = alerts.filter((x) => x.id === id)[0];
    return a && a.appeal ? { status: a.appeal.status, at: a.appeal.at, note: a.appeal.note } : null;
  };
  const r = activeRestriction(s, now);
  return {
    good: !r && s.warnings.length === 0,
    restriction: r ? { until: r.until, reason: r.reason, alertId: r.alertId, appeal: appealOf(r.alertId) } : null,
    warnings: s.warnings.map((w) => ({ alertId: w.alertId, at: w.at, text: w.text, appeal: appealOf(w.alertId) }))
  };
}

const rpcStandingView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { standing: standingView(nk, state.userId, nowSeconds()) });
};

const rpcStandingAppeal: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const text = String(req.text || '').trim();
  if (text.length < 10 || text.length > 1000) throw new Error('Explain your appeal in 10 to 1,000 characters.');
  const { alert, version } = readAlert(nk, String(req.alertId || ''));
  if (alert.userId !== state.userId || alert.action === 'none') throw new Error('There is nothing to appeal on that decision.');
  if (alert.appeal) throw new Error(`You already appealed this decision (${alert.appeal.status}).`);
  const updated = shallowWith(alert, { appeal: { text: text, at: now, status: 'pending', resolvedBy: '', resolvedAt: 0, note: '' } });
  nk.storageWrite([{ collection: AC_ALERTS, key: alert.id, userId: SYSTEM_USER_ID, value: updated, version: version, permissionRead: 0, permissionWrite: 0 }]);
  opsAudit(nk, 'anticheat', state.userId, 'appeal', { alertId: alert.id }, now);
  return respond(state, { standing: standingView(nk, state.userId, now) });
};

// ------------------------------------------------------------------ Dev tools
const rpcDevAc: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  const userId = String(req.userId || ctx.userId);
  const now = nowSeconds();
  if (req.action === 'clear') {
    nk.storageDelete([{ collection: AC_RATE, key: 'r', userId: userId }, { collection: AC_STANDING, key: 'standing', userId: userId }, { collection: AC_FLOWS, key: 'loot', userId: userId }]);
    return JSON.stringify({ cleared: true });
  }
  if (req.action === 'map_times' || req.action === 'hours') {
    // Test only: feed recorded map-action times (seconds ago) or active hours to the detectors.
    const doc = updateRateDoc(nk, userId, (d) => {
      if (req.action === 'map_times') d.map = (req.ago || []).map((a: number) => now - Number(a)).sort((a: number, b: number) => a - b);
      else {
        const hours: { [h: string]: number } = {};
        for (let i = 0; i < Number(req.count || 0); i++) hours[String(Math.floor(now / 3600) - i)] = 1;
        d.hours = hours;
      }
    });
    if (doc) checkBotSignals(nk, userId, doc, now);
    return JSON.stringify({ ok: !!doc });
  }
  if (req.action === 'loot') {
    // Test only: record a won castle attack, as pvp.ts does (repeat-attack and post-defeat
    // protection stop a test from beating one castle three times in a few seconds).
    acRecordLoot(nk, userId, String(req.defenderId), req.loot || { food: 0, timber: 0, gold: 0 }, Number(req.defense || 0), now, String(req.marchId || nk.uuidv4()));
    return JSON.stringify({ ok: true });
  }
  if (req.action === 'reset_alerts') {
    const keys = newestRecords(nk, AC_ALERTS, 2000).map((o) => ({ collection: AC_ALERTS, key: o.key, userId: SYSTEM_USER_ID }));
    for (let i = 0; i < keys.length; i += 100) nk.storageDelete(keys.slice(i, i + 100));
    return JSON.stringify({ deleted: keys.length });
  }
  throw new Error('Unknown dev action.');
};
