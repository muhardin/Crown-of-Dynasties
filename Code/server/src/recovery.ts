// Milestone B package 15: Recovery and reports.
// Troop status, Hospital capacity, the starter overflow queue, beginner and post-defeat protection,
// system and Guild mail with claim-once rewards, and viewer-safe combat and scout reports.

const HOSPITAL_CAPACITY_PER_LEVEL = 10; // wounded + healing troops the Hospital holds per level
const OVERFLOW_SEC_PER_TROOP = 10; // starter overflow comes home free, one entry after another
const BEGINNER_PROTECTION_SEC = 72 * 3600;
const BEGINNER_ENDS_AT_CASTLE = 6; // reaching this Castle level ends beginner protection early
const POST_DEFEAT_PROTECTION_SEC = 2 * 3600;
const MAIL_LIMIT = 50;
const SCOUT_FOOD = 50;
const SCOUT_REPORT_LIMIT = 10;

interface OverflowEntry {
  id: string;
  troops: MarchTroops;
  addedAt: number;
  readyAt: number;
  source: string;
}

interface Protection {
  beginnerUntil: number;
  beginnerEndedReason?: string;
  postDefeatUntil: number;
}

interface MailRewards {
  resources?: { [res: string]: number };
  items?: { [itemId: string]: number };
}

interface MailEntry {
  id: string;
  category: 'system' | 'guild' | 'report';
  title: string;
  body: string;
  at: number;
  read: boolean;
  reportId?: string;
  rewards?: MailRewards | null;
  claimed?: boolean;
}

interface ScoutReport {
  id: string;
  tileId: string;
  tileLabel: string;
  kind: string;
  level: number;
  at: number;
  monsterPower: number;
  yourPower: number;
  remaining: number;
  occupied: boolean;
  verdict: string;
  shared?: boolean;
}

const WELCOME_MAIL_REWARDS: MailRewards = { resources: { food: 500, timber: 500 }, items: { item_speedup_15m: 1 } };

// ---------------------------------------------------------------------------
// Hospital capacity and the starter overflow queue
// ---------------------------------------------------------------------------
function emptyTroops(): MarchTroops {
  return { infantry: 0, ranged: 0, cavalry: 0 };
}

function addTroops(a: MarchTroops, b: MarchTroops): MarchTroops {
  return { infantry: a.infantry + b.infantry, ranged: a.ranged + b.ranged, cavalry: a.cavalry + b.cavalry };
}

function hospitalCapacity(state: KingdomState): number {
  const level = Math.max(1, state.buildings.hospital ? state.buildings.hospital.level : 1);
  return HOSPITAL_CAPACITY_PER_LEVEL * level;
}

function hospitalUsed(state: KingdomState): number {
  return totalTroops(woundedOf(state)) + (state.healing ? totalTroops(state.healing.troops) : 0);
}

function protectionOf(state: KingdomState, now: number): Protection {
  if (!state.protection) state.protection = { beginnerUntil: now + BEGINNER_PROTECTION_SEC, postDefeatUntil: 0 };
  const p = state.protection;
  if (p.beginnerUntil > now && state.buildings.castle.level >= BEGINNER_ENDS_AT_CASTLE) {
    state.protection = { beginnerUntil: now, beginnerEndedReason: `Castle reached level ${BEGINNER_ENDS_AT_CASTLE}`, postDefeatUntil: p.postDefeatUntil };
  }
  return state.protection;
}

// A starter is a kingdom still under beginner protection: its troops beyond Hospital space are
// kept in the overflow queue instead of being lost.
function isStarter(state: KingdomState, now: number): boolean {
  return protectionOf(state, now).beginnerUntil > now;
}

// Splits fresh wounds into Hospital beds, starter overflow and losses. Fills by type in a fixed
// order so the same wounds always split the same way.
function admitWounded(state: KingdomState, wounded: MarchTroops, now: number, source: string): { hospital: MarchTroops; overflow: MarchTroops; lost: MarchTroops } {
  let free = Math.max(0, hospitalCapacity(state) - hospitalUsed(state));
  const hospital = emptyTroops();
  const rest = emptyTroops();
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    const n = (wounded as any)[t];
    const take = Math.min(n, free);
    (hospital as any)[t] = take;
    (rest as any)[t] = n - take;
    free -= take;
  }
  state.wounded = addTroops(woundedOf(state), hospital);
  const restN = totalTroops(rest);
  if (restN === 0) return { hospital: hospital, overflow: emptyTroops(), lost: emptyTroops() };
  if (!isStarter(state, now)) return { hospital: hospital, overflow: emptyTroops(), lost: rest };
  const queue = (state.overflow || []).slice();
  const last = queue.length > 0 ? queue[queue.length - 1].readyAt : now;
  const seq = (state.overflowSeq || 0) + 1;
  state.overflowSeq = seq;
  queue.push({ id: `ov_${seq}`, troops: rest, addedAt: now, readyAt: Math.max(now, last) + restN * OVERFLOW_SEC_PER_TROOP, source: source });
  state.overflow = queue;
  return { hospital: hospital, overflow: rest, lost: emptyTroops() };
}

// Overflow entries come home in the order they were queued.
function settleOverflow(state: KingdomState, now: number): boolean {
  const queue = state.overflow || [];
  if (queue.length === 0 || queue[0].readyAt > now) return false;
  const keep: OverflowEntry[] = [];
  let changed = false;
  for (let i = 0; i < queue.length; i++) {
    const e = queue[i];
    if (keep.length === 0 && e.readyAt <= now) {
      state.troops.infantry += e.troops.infantry;
      state.troops.ranged += e.troops.ranged;
      state.troops.cavalry += e.troops.cavalry;
      changed = true;
    } else {
      keep.push(e);
    }
  }
  state.overflow = keep;
  return changed;
}

// ---------------------------------------------------------------------------
// Protection
// ---------------------------------------------------------------------------
function protectionView(state: KingdomState, now: number): any {
  const p = protectionOf(state, now);
  const shieldUntil = state.activeBuffs ? state.activeBuffs.shieldUntil || 0 : 0;
  const sources: { source: string; name: string; until: number }[] = [];
  if (p.beginnerUntil > now) sources.push({ source: 'beginner', name: 'Beginner protection', until: p.beginnerUntil });
  if (shieldUntil > now) sources.push({ source: 'shield', name: 'Peace Shield', until: shieldUntil });
  if (p.postDefeatUntil > now) sources.push({ source: 'post_defeat', name: 'Post-defeat protection', until: p.postDefeatUntil });
  sources.sort((a, b) => b.until - a.until);
  return {
    protected: sources.length > 0,
    until: sources.length > 0 ? sources[0].until : 0,
    source: sources.length > 0 ? sources[0].source : '',
    name: sources.length > 0 ? sources[0].name : 'Not protected',
    sources: sources,
    beginnerUntil: p.beginnerUntil,
    beginnerEndedReason: p.beginnerEndedReason || '',
    beginnerEndsAtCastle: BEGINNER_ENDS_AT_CASTLE,
    postDefeatUntil: p.postDefeatUntil,
    shieldUntil: shieldUntil,
    starter: p.beginnerUntil > now
  };
}

// Called when the castle loses a defense (PvP attacks arrive in package 14). Grants a short
// protection unless a longer one is already running, and tells the player by mail.
function applyCastleDefeat(state: KingdomState, now: number, attacker: string): void {
  const p = protectionOf(state, now);
  const view = protectionView(state, now);
  const until = now + POST_DEFEAT_PROTECTION_SEC;
  const granted = view.until < until;
  if (granted) state.protection = { beginnerUntil: p.beginnerUntil, beginnerEndedReason: p.beginnerEndedReason, postDefeatUntil: until };
  addMail(state, {
    category: 'system',
    title: 'Your castle was defeated',
    body: granted
      ? `${attacker} broke through your defenses. Post-defeat protection keeps attackers and scouts away for 2 hours.`
      : `${attacker} broke through your defenses. Your current protection already lasts longer than post-defeat protection.`
  }, now);
}

// ---------------------------------------------------------------------------
// Mail
// ---------------------------------------------------------------------------
function hasUnclaimed(m: MailEntry): boolean {
  return !!m.rewards && !m.claimed;
}

function addMail(state: KingdomState, mail: { category: MailEntry['category']; title: string; body: string; reportId?: string; rewards?: MailRewards }, now: number): MailEntry {
  const seq = (state.mailSeq || 0) + 1;
  state.mailSeq = seq;
  const entry: MailEntry = { id: `mail_${seq}`, category: mail.category, title: mail.title, body: mail.body, at: now, read: false, reportId: mail.reportId, rewards: mail.rewards || null, claimed: false };
  const list = (state.mail || []).slice();
  list.unshift(entry);
  // Over the limit, drop the oldest mail that has nothing left to claim.
  while (list.length > MAIL_LIMIT) {
    let drop = -1;
    for (let i = list.length - 1; i >= 0; i--) if (!hasUnclaimed(list[i])) { drop = i; break; }
    if (drop < 0) break;
    list.splice(drop, 1);
  }
  state.mail = list;
  return entry;
}

// The first look at the mailbox brings the welcome letter (once: mailSeq starts it).
function ensureWelcomeMail(state: KingdomState, now: number): boolean {
  if (state.mailSeq) return false;
  addMail(state, {
    category: 'system',
    title: 'Welcome to the Kingdom',
    body: 'Supplies for your first days. Rewards in mail are added once you claim them.',
    rewards: WELCOME_MAIL_REWARDS
  }, now);
  return true;
}

function rewardsText(r: MailRewards | null | undefined): string {
  if (!r) return '';
  const parts: string[] = [];
  for (const k in r.resources || {}) parts.push(`${r.resources![k]} ${k.charAt(0).toUpperCase()}${k.slice(1)}`);
  for (const k in r.items || {}) parts.push(`${r.items![k]}x ${itemName(k)}`);
  return parts.join(', ');
}

function grantRewards(state: KingdomState, r: MailRewards, source?: string): void {
  for (const k in r.resources || {}) if ((state.resources as any)[k] !== undefined) {
    (state.resources as any)[k] += r.resources![k];
    if (k === 'gems') econLog(state, 'gems', r.resources![k], source || 'mail', nowSeconds()); // package 26 ledger
  }
  if (r.items) addItems(state, r.items);
}

function mailView(state: KingdomState): any {
  const list = state.mail || [];
  return {
    mail: list.map((m) => ({
      id: m.id, category: m.category, title: m.title, body: m.body, at: m.at, read: m.read,
      reportId: m.reportId || '', hasRewards: !!m.rewards, claimed: !!m.claimed, rewardsText: rewardsText(m.rewards)
    })),
    unread: list.filter((m) => !m.read).length,
    unclaimed: list.filter(hasUnclaimed).length,
    guildMailEnabled: !!state.guildId || list.some((m) => m.category === 'guild'),
    guildMailNote: state.guildId ? '' : 'Join a Guild to get Guild mail.'
  };
}

function findMail(state: KingdomState, id: string): MailEntry {
  const m = (state.mail || []).filter((x) => x.id === id)[0];
  if (!m) throw new Error('That mail is no longer in your mailbox.');
  return m;
}

const rpcMailList: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  ensureWelcomeMail(state, nowSeconds());
  saveKingdom(nk, state.userId, state);
  return respond(state, mailView(state));
};

const rpcMailRead: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const ids: string[] = req.mailIds || (req.mailId ? [req.mailId] : []);
  state.mail = (state.mail || []).map((m) => (ids.indexOf(m.id) >= 0 || req.all ? { id: m.id, category: m.category, title: m.title, body: m.body, at: m.at, read: true, reportId: m.reportId, rewards: m.rewards, claimed: m.claimed } : m));
  saveKingdom(nk, state.userId, state);
  return respond(state, mailView(state));
};

// Claim once: the reward and the claimed mark are written together, a retry with the same
// requestId replays the first answer, and a second claim is refused.
const rpcMailClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const targets = req.all ? (state.mail || []).filter(hasUnclaimed) : [findMail(state, String(req.mailId || ''))];
  if (targets.length === 0) throw new Error('There is nothing to claim.');
  const ids = targets.map((m) => m.id);
  for (let i = 0; i < targets.length; i++) {
    if (!targets[i].rewards) throw new Error('That mail has no rewards.');
    if (targets[i].claimed) throw new Error('Already claimed.');
  }
  const total: MailRewards = { resources: {}, items: {} };
  for (let i = 0; i < targets.length; i++) {
    const r = targets[i].rewards!;
    for (const k in r.resources || {}) total.resources![k] = (total.resources![k] || 0) + r.resources![k];
    for (const k in r.items || {}) total.items![k] = (total.items![k] || 0) + r.items![k];
  }
  grantRewards(state, total);
  state.mail = (state.mail || []).map((m) => (ids.indexOf(m.id) >= 0 ? { id: m.id, category: m.category, title: m.title, body: m.body, at: m.at, read: true, reportId: m.reportId, rewards: m.rewards, claimed: true } : m));
  const result = { claimed: ids, rewards: total, rewardsText: rewardsText(total) };
  logRequest(state, req.requestId, 'mail_claim', result);
  saveKingdom(nk, state.userId, state);
  const out = JSON.parse(respond(state, result));
  const v = mailView(state);
  for (const k in v) out[k] = v[k];
  return JSON.stringify(out);
};

const rpcMailDelete: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const m = findMail(state, String(req.mailId || ''));
  if (hasUnclaimed(m)) throw new Error('Claim the rewards before deleting this mail.');
  state.mail = (state.mail || []).filter((x) => x.id !== m.id);
  saveKingdom(nk, state.userId, state);
  return respond(state, mailView(state));
};


// ---------------------------------------------------------------------------
// Reports: the owner sees everything; anyone else sees a shared report without troops, wounds,
// hero, loot or location.
// ---------------------------------------------------------------------------
function findReport(state: KingdomState, id: string): { march?: MarchReport; scout?: ScoutReport } | null {
  const march = (state.marchReports || []).filter((r) => r.marchId === id)[0];
  if (march) return { march: march };
  const scout = (state.scoutReports || []).filter((r) => r.id === id)[0];
  return scout ? { scout: scout } : null;
}

function reportView(owner: KingdomState, found: { march?: MarchReport; scout?: ScoutReport }, isOwner: boolean): any {
  const head = { ownerId: owner.userId, ownerCastle: owner.castleName, ownerNation: owner.nation, viewer: isOwner ? 'owner' : 'guest', redacted: !isOwner };
  if (found.scout) {
    const s = found.scout;
    const out: any = { id: s.id, type: 'scout', title: `Scout: ${s.tileLabel}`, tileLabel: s.tileLabel, kind: s.kind, level: s.level, at: s.at, monsterPower: s.monsterPower, occupied: s.occupied, shared: !!s.shared };
    if (isOwner) {
      out.tileId = s.tileId;
      out.yourPower = s.yourPower;
      out.remaining = s.remaining;
      out.verdict = s.verdict;
    }
    for (const k in head) out[k] = (head as any)[k];
    return out;
  }
  const r = found.march!;
  const kind = r.kind || 'gather';
  const out: any = {
    id: r.marchId,
    type: kind === 'hunt' ? 'combat' : 'gather',
    title: kind === 'hunt' ? `${r.victory ? 'Victory' : 'Defeat'}: ${r.tileLabel}` : `Gathered at ${r.tileLabel}`,
    tileLabel: r.tileLabel,
    kind: kind,
    level: r.level || 0,
    at: r.at,
    recalled: r.recalled,
    victory: kind === 'hunt' ? !!r.victory : true,
    shared: !!r.shared
  };
  if (isOwner) {
    out.tileId = r.tileId || '';
    out.troops = r.troops || emptyTroops();
    out.amount = r.amount;
    out.resource = r.resource;
    out.wounded = r.wounded || 0;
    out.woundedTroops = r.woundedTroops || emptyTroops();
    out.toHospital = r.toHospital || 0;
    out.toOverflow = r.toOverflow || 0;
    out.lost = r.lost || 0;
    out.loot = r.loot || null;
    out.power = r.power || 0;
    out.monsterPower = r.monsterPower || 0;
    out.heroId = r.heroId || '';
  }
  for (const k in head) out[k] = (head as any)[k];
  return out;
}

const rpcReportView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  const req = parsePayload(payload);
  const ownerId = String(req.ownerId || ctx.userId);
  const isOwner = ownerId === ctx.userId;
  const owner = isOwner ? requireKingdom(ctx, nk) : loadKingdom(nk, ownerId);
  if (!owner) throw new Error('That report is not available.');
  const found = findReport(owner, String(req.reportId || ''));
  // A guest gets the same answer for "missing" and "not shared", so ids cannot be probed.
  if (!found || (!isOwner && !(found.march ? found.march.shared : found.scout!.shared))) throw new Error('That report is not available.');
  return JSON.stringify({ report: reportView(owner, found, isOwner) });
};

const rpcReportShare: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const id = String(req.reportId || '');
  const found = findReport(state, id);
  if (!found) throw new Error('That report is no longer kept.');
  if (found.march) state.marchReports = (state.marchReports || []).map((r) => (r.marchId === id ? shallowWith(r, { shared: true }) : r));
  else state.scoutReports = (state.scoutReports || []).map((r) => (r.id === id ? shallowWith(r, { shared: true }) : r));
  saveKingdom(nk, state.userId, state);
  return respond(state, { share: { ownerId: state.userId, reportId: id } });
};

function shallowWith<T>(obj: T, patch: any): T {
  const out: any = {};
  for (const k in obj as any) out[k] = (obj as any)[k];
  for (const k in patch) out[k] = patch[k];
  return out as T;
}

const rpcReportList: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const list: any[] = [];
  const marches = state.marchReports || [];
  for (let i = 0; i < marches.length; i++) list.push(reportView(state, { march: marches[i] }, true));
  const scouts = state.scoutReports || [];
  for (let i = 0; i < scouts.length; i++) list.push(reportView(state, { scout: scouts[i] }, true));
  list.sort((a, b) => b.at - a.at);
  return respond(state, { reports: list });
};

// Scouting a monster or resource tile: instant, costs Food, files a scout report.
// Scouting other players' castles arrives with PvP (package 14).
const rpcScoutTile: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const def = tileById(String(req.tileId || ''));
  if (!def) throw new Error('Choose a monster or resource tile to scout.');
  if (state.resources.food < SCOUT_FOOD) throw new Error(`Scouting costs ${SCOUT_FOOD} Food.`);
  const s = effectiveTile(def, (readTileStates(nk, [def.id], realmOfState(state))[def.id] || { doc: undefined }).doc, now);
  const home: MarchTroops = { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry };
  const isMonster = def.kind === 'monster';
  const mp = isMonster ? monsterPower(def.level) : 0;
  const yp = huntPower(state, home);
  const alive = s.remaining > 0 || !!s.occupant;
  const verdict = isMonster
    ? (!alive ? 'Already slain. It returns later.' : yp >= mp ? `Your ${totalTroops(home)} troops at home would win (power ${yp} vs ${mp}).` : `Your troops at home would lose (power ${yp} vs ${mp}). Bring more troops or a stronger hero.`)
    : (s.occupant ? 'Someone is gathering here now.' : `${s.remaining} left to gather.`);
  state.resources.food -= SCOUT_FOOD;
  const seq = (state.scoutSeq || 0) + 1;
  state.scoutSeq = seq;
  const report: ScoutReport = { id: `sc_${seq}`, tileId: def.id, tileLabel: def.label, kind: def.kind, level: def.level, at: now, monsterPower: mp, yourPower: yp, remaining: s.remaining, occupied: !!s.occupant, verdict: verdict };
  const list = (state.scoutReports || []).slice();
  list.unshift(report);
  while (list.length > SCOUT_REPORT_LIMIT) list.pop();
  state.scoutReports = list;
  addMail(state, { category: 'report', title: `Scout report: ${def.label} Lv.${def.level}`, body: verdict, reportId: report.id }, now);
  const result = { report: reportView(state, { scout: report }, true) };
  logRequest(state, req.requestId, 'scout_tile', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, result);
};

// ---------------------------------------------------------------------------
// Troop status: where every troop is right now.
// ---------------------------------------------------------------------------
function troopStatusView(state: KingdomState, now: number): any {
  const home: MarchTroops = { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry };
  const marches = (state.marches || []).map((m) => ({ id: m.id, label: m.tileLabel, kind: m.kind || 'gather', phase: marchPhase(m, now), troops: m.troops, returnAt: m.returnAt }));
  let away = emptyTroops();
  for (let i = 0; i < marches.length; i++) away = addTroops(away, marches[i].troops);
  const pvp = state.pvpMarches || [];
  for (let i = 0; i < pvp.length; i++) away = addTroops(away, pvp[i].troops);
  const wounded = woundedOf(state);
  const healing = state.healing ? state.healing.troops : emptyTroops();
  let overflow = emptyTroops();
  const queue = state.overflow || [];
  for (let i = 0; i < queue.length; i++) overflow = addTroops(overflow, queue[i].troops);
  const tq = state.trainingQueue;
  let training = emptyTroops();
  if (tq) {
    if (tq.batch) training = { infantry: tq.batch.infantry, ranged: tq.batch.ranged, cavalry: tq.batch.cavalry };
    else if (tq.troopType === 'infantry' || tq.troopType === 'ranged' || tq.troopType === 'cavalry') (training as any)[tq.troopType] = tq.amount;
  }
  const rally = state.rally ? state.rally.troops : emptyTroops();
  const camp = (state as any).ambushCamp ? ((state as any).ambushCamp.troops as MarchTroops) : emptyTroops(); // package 53: Ambush Camp
  const total = addTroops(addTroops(addTroops(addTroops(addTroops(home, away), addTroops(wounded, healing)), overflow), rally), camp);
  return {
    home: home,
    rally: rally,
    ambush: camp,
    rallyId: state.rally ? state.rally.rallyId : '',
    marching: away,
    marches: marches,
    wounded: wounded,
    healing: state.healing ? { troops: healing, startAt: state.healing.startAt, finishAt: state.healing.finishAt } : null,
    overflow: overflow,
    overflowQueue: queue.map((e) => ({ id: e.id, troops: e.troops, count: totalTroops(e.troops), readyAt: e.readyAt, source: e.source })),
    training: training,
    trainingFinishAt: tq ? tq.finishAt : 0,
    total: total,
    totalCount: totalTroops(total),
    hospital: { capacity: hospitalCapacity(state), used: hospitalUsed(state), healCost: healCost(state, wounded) },
    protection: protectionView(state, now),
    now: now
  };
}

const rpcTroopStatus: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { status: troopStatusView(state, nowSeconds()) });
};

// Dev only: stands in for a lost castle defense until PvP exists (package 14).
const rpcDevCastleDefeat: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.endBeginner) {
    const p = protectionOf(state, now);
    state.protection = { beginnerUntil: now, beginnerEndedReason: 'Ended for testing', postDefeatUntil: p.postDefeatUntil };
  }
  if (!req.onlyEndBeginner) applyCastleDefeat(state, now, String(req.attacker || 'An enemy army'));
  saveKingdom(nk, state.userId, state);
  return respond(state, { protection: protectionView(state, now) });
};
