// Milestone C package 12: Guilds.
// Create, join (open or by application), leave, directory, roles and permissions, chat with
// report and moderation controls, Guild Help (one Help per member per request), donations and
// contribution records, map pins and chat links, and Guild mail.
//
// The guild document (collection `guilds`, owned by the system user) is the source of truth for
// membership. A kingdom's `guildId` is a cache: joining and leaving write both in one storage
// write; a kick only writes the guild, and the kicked player's cache is cleared on their next read.

const GUILD_COLLECTION = 'guilds';
const GUILD_NAME_COLLECTION = 'guild_names';
const MODERATION_COLLECTION = 'moderation_reports';
const GUILD_MAX_MEMBERS = 30;
const GUILD_CREATE_GOLD = 500;
const GUILD_CHAT_KEEP = 100;
const GUILD_CHAT_MAX_LEN = 200;
const GUILD_REPORTS_TO_HIDE = 3;
const GUILD_HELP_MAX = 10;
const GUILD_HELP_MIN_SEC = 5;
const GUILD_HELP_PERCENT = 5; // of the time left
const GUILD_PINS_MAX = 5;
const GUILD_LOG_KEEP = 50;
const GUILD_CHAT_COOLDOWN_SEC = 1;
const GUILD_BLOCKED_WORDS = ['fuck', 'shit', 'bitch', 'anjing', 'bangsat', 'kontol', 'babi'];

type GuildRole = 'leader' | 'officer' | 'member';

// What each role may do beyond the member basics (chat, report, Help, donate, leave).
const GUILD_ROLE_PERMS: { [role: string]: string[] } = {
  leader: ['accept', 'kick', 'mute', 'hide', 'pin', 'mail', 'promote', 'edit', 'transfer', 'pin_rally', 'post_notice', 'edit_rules', 'cancel_rally', 'start_citadel'],
  officer: ['accept', 'kick', 'mute', 'hide', 'pin', 'mail', 'pin_rally', 'post_notice', 'cancel_rally', 'start_citadel'],
  member: []
};
const ROLE_RANK: { [role: string]: number } = { leader: 3, officer: 2, member: 1 };
const ROLE_NAMES: { [role: string]: string } = { leader: 'Leader', officer: 'Officer', member: 'Member' };

interface GuildMember {
  userId: string;
  name: string;
  role: GuildRole;
  joinedAt: number;
  helps: number;
  donated: number;
  points: number;
  mutedUntil: number;
}

interface GuildChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  at: number;
  requestId: string;
  link: { x: number; y: number; label: string } | null;
  hidden: boolean;
  hiddenBy: string; // '', 'reports' or an officer's name
  reports: string[];
  system: boolean;
}

interface GuildHelpRequest {
  id: string;
  userId: string;
  name: string;
  target: string;
  label: string;
  at: number;
  finishAt: number;
  helpedBy: string[];
  max: number;
  closed: boolean;
}

interface GuildPin {
  id: string;
  x: number;
  y: number;
  label: string;
  by: string;
  at: number;
}

interface GuildLogEntry {
  at: number;
  userId: string;
  name: string;
  kind: string; // help, donate, join, leave, kick, role, create
  text: string;
  points: number;
}

interface Guild {
  realm?: number; // the founder's Kingdom; only players of that Kingdom can join (missing = 1)
  id: string;
  name: string;
  tag: string;
  description: string;
  joinPolicy: 'open' | 'approval';
  leaderId: string;
  createdAt: number;
  members: GuildMember[];
  applications: { userId: string; name: string; at: number }[];
  chat: GuildChatMessage[];
  chatSeq: number;
  helps: GuildHelpRequest[];
  helpSeq: number;
  pins: GuildPin[];
  pinSeq: number;
  log: GuildLogEntry[];
  treasury: { food: number; timber: number; gold: number };
  // Package 18 (Operations Board) and 13 (Dark Citadel) keep their state here too.
  board?: any;
  citadel?: any;
  _version?: string;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------
function loadGuild(nk: nkruntime.Nakama, guildId: string): Guild | null {
  if (!guildId) return null;
  const objs = nk.storageRead([{ collection: GUILD_COLLECTION, key: guildId, userId: SYSTEM_USER_ID }]);
  if (objs.length === 0) return null;
  const g = objs[0].value as Guild;
  g._version = objs[0].version;
  return g;
}

function guildWrite(g: Guild): nkruntime.StorageWriteRequest {
  const value: any = {};
  for (const k in g) if (k !== '_version') value[k] = (g as any)[k];
  return { collection: GUILD_COLLECTION, key: g.id, userId: SYSTEM_USER_ID, value: value, version: g._version ? g._version : '*', permissionRead: 0, permissionWrite: 0 };
}

function kingdomWrite(state: KingdomState): nkruntime.StorageWriteRequest {
  bumpRev(state);
  const value: any = {};
  for (const k in state) if (k !== '_version') value[k] = (state as any)[k];
  return { collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: state.userId, value: value, version: state._version ? state._version : '*', permissionRead: 1, permissionWrite: 0 };
}

// One atomic write of a guild and the kingdoms it touches. A conflict means another request
// changed one of them first: the client retries with the same requestId.
function commitGuild(nk: nkruntime.Nakama, g: Guild | null, kingdoms: KingdomState[], extra?: nkruntime.StorageWriteRequest[]): void {
  const writes: nkruntime.StorageWriteRequest[] = [];
  if (g) writes.push(guildWrite(g));
  for (let i = 0; i < kingdoms.length; i++) writes.push(kingdomWrite(kingdoms[i]));
  if (extra) for (let i = 0; i < extra.length; i++) writes.push(extra[i]);
  let acks: nkruntime.StorageWriteAck[];
  try {
    acks = nk.storageWrite(writes);
  } catch (e) {
    throw new Error('Your Guild changed while you were doing this (another request got there first). Retry with the same requestId.');
  }
  for (let i = 0; i < acks.length; i++) {
    const a = acks[i];
    if (g && a.collection === GUILD_COLLECTION && a.key === g.id) g._version = a.version;
    for (let j = 0; j < kingdoms.length; j++) if (a.collection === KINGDOM_COLLECTION && a.userId === kingdoms[j].userId) kingdoms[j]._version = a.version;
  }
}

function memberOf(g: Guild, userId: string): GuildMember | null {
  return g.members.filter((m) => m.userId === userId)[0] || null;
}

// The player's guild, or null. Clears a stale cache (kicked, or the guild was disbanded).
function guildOf(nk: nkruntime.Nakama, state: KingdomState): Guild | null {
  if (!state.guildId) return null;
  const g = loadGuild(nk, state.guildId);
  if (g && memberOf(g, state.userId)) return g;
  state.guildId = '';
  state.guildRole = '';
  return null;
}

function requireGuild(nk: nkruntime.Nakama, state: KingdomState): { g: Guild; me: GuildMember } {
  const g = guildOf(nk, state);
  if (!g) throw new Error('Join a Guild first.');
  return { g: g, me: memberOf(g, state.userId) as GuildMember };
}

function can(me: GuildMember, perm: string): boolean {
  return (GUILD_ROLE_PERMS[me.role] || []).indexOf(perm) >= 0 || rankPerms(me).indexOf(perm) >= 0; // package 24 ranks
}

function requirePerm(me: GuildMember, perm: string, what: string): void {
  if (!can(me, perm)) throw new Error(`Only ${perm === 'promote' || perm === 'edit' || perm === 'transfer' || perm === 'edit_rules' ? 'the Leader' : 'the Leader and Officers'} can ${what}.`);
}

// Officers act on members only; the Leader on anyone.
function requireOutranks(me: GuildMember, other: GuildMember, what: string): void {
  if (ROLE_RANK[me.role] <= ROLE_RANK[other.role]) throw new Error(`You cannot ${what} a ${ROLE_NAMES[other.role]}.`);
}

function addGuildLog(g: Guild, entry: GuildLogEntry): void {
  const list = (g.log || []).slice();
  list.unshift(entry);
  while (list.length > GUILD_LOG_KEEP) list.pop();
  g.log = list;
}

function addSystemChat(g: Guild, text: string, now: number): void {
  const seq = (g.chatSeq || 0) + 1;
  g.chatSeq = seq;
  const list = (g.chat || []).slice();
  list.push({ id: `c_${seq}`, userId: '', name: '', text: text, at: now, requestId: '', link: null, hidden: false, hiddenBy: '', reports: [], system: true });
  while (list.length > GUILD_CHAT_KEEP) list.shift();
  g.chat = list;
}

function cleanText(raw: any, max: number, what: string): string {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (text.length < 1) throw new Error(`Write a ${what}.`);
  if (text.length > max) throw new Error(`Keep the ${what} under ${max} characters.`);
  return text;
}

function filterWords(text: string): string {
  let out = text;
  for (let i = 0; i < GUILD_BLOCKED_WORDS.length; i++) {
    const w = GUILD_BLOCKED_WORDS[i];
    out = out.replace(new RegExp(w, 'gi'), Array(w.length + 1).join('*'));
  }
  return out;
}

function nameKey(name: string): string {
  return 'n:' + name.toLowerCase().replace(/\s+/g, ' ');
}

function tagKey(tag: string): string {
  return 't:' + tag.toLowerCase();
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------
function guildSummary(g: Guild): any {
  const leader = memberOf(g, g.leaderId);
  return { id: g.id, name: g.name, tag: g.tag, description: g.description, joinPolicy: g.joinPolicy, members: g.members.length, maxMembers: GUILD_MAX_MEMBERS, leaderName: leader ? leader.name : '', level: guildLevel(g), emblem: progressOf(g).emblem };
}

function openHelps(g: Guild, now: number): GuildHelpRequest[] {
  return (g.helps || []).filter((h) => !h.closed && h.finishAt > now && h.helpedBy.length < h.max);
}

function guildView(g: Guild, state: KingdomState, now: number): any {
  const me = memberOf(g, state.userId) as GuildMember;
  const officer = ROLE_RANK[me.role] >= 2;
  const members = g.members.slice().sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role] || b.points - a.points);
  return {
    guild: guildSummary(g),
    myRole: me.role,
    permissions: (GUILD_ROLE_PERMS[me.role] || []).concat(rankPerms(me)),
    mutedUntil: me.mutedUntil || 0,
    members: members.map((m) => ({ userId: m.userId, name: m.name, role: m.role, roleName: ROLE_NAMES[m.role], rank: memberRank(g, m), joinedAt: m.joinedAt, helps: m.helps, donated: m.donated, points: m.points, muted: (m.mutedUntil || 0) > now })),
    applications: can(me, 'accept') ? g.applications : [],
    chat: (g.chat || []).slice(-50).map((c) => ({
      id: c.id, userId: c.userId, name: c.name, at: c.at, system: c.system, link: c.link,
      // Hidden messages stay readable to officers, who decide whether they come back.
      text: c.hidden && !officer ? '[hidden by moderation]' : c.text,
      hidden: c.hidden, hiddenBy: c.hiddenBy, reports: c.reports.length, reportedByMe: c.reports.indexOf(state.userId) >= 0
    })),
    helps: openHelps(g, now).map((h) => ({ id: h.id, userId: h.userId, name: h.name, label: h.label, target: h.target, finishAt: h.finishAt, helps: h.helpedBy.length, max: h.max, mine: h.userId === state.userId, helpedByMe: h.helpedBy.indexOf(state.userId) >= 0 })),
    pins: g.pins || [],
    log: (g.log || []).slice(0, 20),
    treasury: g.treasury,
    board: boardView(g, me, now)
  };
}

function guildRespond(state: KingdomState, g: Guild | null, now: number, extra?: any): string {
  const out: any = extra || {};
  out.guild = g ? guildView(g, state, now) : null;
  out.applications = state.guildApplications || [];
  return respond(state, out);
}

// ---------------------------------------------------------------------------
// Membership
// ---------------------------------------------------------------------------
function newMember(state: KingdomState, role: GuildRole, now: number): GuildMember {
  return { userId: state.userId, name: playerName(state), role: role, joinedAt: now, helps: 0, donated: 0, points: 0, mutedUntil: 0 };
}

function setMembership(state: KingdomState, g: Guild | null, role: string): void {
  state.guildId = g ? g.id : '';
  state.guildTag = g ? g.tag : '';
  state.guildRole = g ? role : '';
  state.guildApplications = [];
}

const rpcGuildCreate: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  if (guildOf(nk, state)) throw new Error('Leave your Guild before founding another.');
  const name = cleanText(req.name, 24, 'Guild name');
  if (name.length < 3) throw new Error('A Guild name needs 3 to 24 characters.');
  const tag = String(req.tag || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,4}$/.test(tag)) throw new Error('A tag is 2 to 4 letters or digits.');
  if (filterWords(name) !== name || filterWords(tag) !== tag) throw new Error('Choose another name.');
  if (state.resources.gold < GUILD_CREATE_GOLD) throw new Error(`Founding a Guild costs ${GUILD_CREATE_GOLD} Gold.`);
  const taken = nk.storageRead([
    { collection: GUILD_NAME_COLLECTION, key: nameKey(name), userId: SYSTEM_USER_ID },
    { collection: GUILD_NAME_COLLECTION, key: tagKey(tag), userId: SYSTEM_USER_ID }
  ]);
  if (taken.length > 0) throw new Error(taken[0].key === nameKey(name) ? 'That Guild name is taken.' : 'That tag is taken.');
  const g: Guild = {
    id: nk.uuidv4(), realm: realmOfState(state), name: name, tag: tag, description: req.description ? cleanText(req.description, 200, 'description') : '',
    joinPolicy: req.joinPolicy === 'approval' ? 'approval' : 'open', leaderId: state.userId, createdAt: now,
    members: [newMember(state, 'leader', now)], applications: [], chat: [], chatSeq: 0, helps: [], helpSeq: 0, pins: [], pinSeq: 0, log: [],
    treasury: { food: 0, timber: 0, gold: 0 }
  };
  addGuildLog(g, { at: now, userId: state.userId, name: playerName(state), kind: 'create', text: `${playerName(state)} founded [${tag}] ${name}.`, points: 0 });
  addSystemChat(g, `${playerName(state)} founded the Guild.`, now);
  state.resources.gold -= GUILD_CREATE_GOLD;
  setMembership(state, g, 'leader');
  const result = { created: guildSummary(g) };
  logRequest(state, req.requestId, 'guild_create', result);
  try {
    commitGuild(nk, g, [state], [
      { collection: GUILD_NAME_COLLECTION, key: nameKey(name), userId: SYSTEM_USER_ID, value: { guildId: g.id }, version: '*', permissionRead: 0, permissionWrite: 0 },
      { collection: GUILD_NAME_COLLECTION, key: tagKey(tag), userId: SYSTEM_USER_ID, value: { guildId: g.id }, version: '*', permissionRead: 0, permissionWrite: 0 }
    ]);
  } catch (e) {
    throw new Error('That Guild name or tag was just taken, or your kingdom changed. Retry with the same requestId.');
  }
  chronicleAdd(nk, realmOfState(state), { key: 'guild_first', kind: 'guild', text: `[${tag}] ${name} became the first Guild of the Kingdom.`, guildId: g.id }, now); // package 25
  return guildRespond(state, g, now, result);
};

const rpcGuildList: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const q = String(req.query || '').trim().toLowerCase();
  // Guilds of the caller's Kingdom only. Postgres searches, sorts and cuts the list, so the cost here
  // stays the same however many Guilds there are.
  const rows = nk.sqlQuery(
    "SELECT value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $3 " +
    "AND ($4::text = '' OR strpos(lower(value->>'name'), $4::text) > 0 OR strpos(lower(value->>'tag'), $4::text) > 0) " +
    "ORDER BY jsonb_array_length(value->'members') DESC, value->>'name' COLLATE \"C\" LIMIT 50",
    [GUILD_COLLECTION, SYSTEM_USER_ID, realmOfState(state), q]
  );
  const out = rows.map((r: any) => {
    const g = sqlJson(r.value) as Guild;
    const s = guildSummary(g);
    s.applied = (state.guildApplications || []).indexOf(g.id) >= 0;
    s.full = g.members.length >= GUILD_MAX_MEMBERS;
    return s;
  });
  return respond(state, { guilds: out, myGuildId: state.guildId || '' });
};

const rpcGuildView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const before = state.guildId;
  const now = nowSeconds();
  const g = guildOf(nk, state);
  if (before && !g) saveKingdom(nk, state.userId, state); // kicked or disbanded since the last look
  if (g) {
    const others = settleCitadel(nk, state, g, now); // a rally that left or returned since the last look
    if (others) commitGuild(nk, g, [state].concat(others));
  }
  return guildRespond(state, g, now);
};

function requireSameRealm(g: Guild, k: KingdomState): void {
  if (Math.max(1, Number(g.realm) || 1) !== realmOfState(k)) throw new Error('That Guild is in another Kingdom.');
}

function joinNow(nk: nkruntime.Nakama, g: Guild, joiner: KingdomState, now: number, by: string): void {
  requireSameRealm(g, joiner);
  if (g.members.length >= GUILD_MAX_MEMBERS) throw new Error('That Guild is full.');
  const members = g.members.slice();
  members.push(newMember(joiner, 'member', now));
  g.members = members;
  g.applications = (g.applications || []).filter((a) => a.userId !== joiner.userId);
  addGuildLog(g, { at: now, userId: joiner.userId, name: playerName(joiner), kind: 'join', text: by ? `${playerName(joiner)} was accepted by ${by}.` : `${playerName(joiner)} joined.`, points: 0 });
  addSystemChat(g, `${playerName(joiner)} joined the Guild.`, now);
  setMembership(joiner, g, 'member');
}

const rpcGuildJoin: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (guildOf(nk, state)) throw new Error('Leave your Guild before joining another.');
  const g = loadGuild(nk, String(req.guildId || ''));
  if (!g) throw new Error('That Guild no longer exists.');
  requireSameRealm(g, state);
  if (g.joinPolicy === 'open') {
    joinNow(nk, g, state, now, '');
    commitGuild(nk, g, [state]);
    return guildRespond(state, g, now, { joined: true });
  }
  if ((g.applications || []).some((a) => a.userId === state.userId)) return guildRespond(state, null, now, { applied: true });
  if (g.members.length >= GUILD_MAX_MEMBERS) throw new Error('That Guild is full.');
  const apps = (g.applications || []).slice();
  apps.push({ userId: state.userId, name: playerName(state), at: now });
  g.applications = apps;
  const mine = (state.guildApplications || []).slice();
  mine.push(g.id);
  state.guildApplications = mine;
  commitGuild(nk, g, [state]);
  return guildRespond(state, null, now, { applied: true });
};

const rpcGuildDecide: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'accept', 'accept applications');
  const app = (g.applications || []).filter((a) => a.userId === req.userId)[0];
  if (!app) throw new Error('That application was already handled.');
  const applicant = loadKingdom(nk, app.userId);
  g.applications = g.applications.filter((a) => a.userId !== app.userId);
  if (!applicant) {
    commitGuild(nk, g, []);
    return guildRespond(state, g, now, { accepted: false });
  }
  applicant.guildApplications = (applicant.guildApplications || []).filter((id) => id !== g.id);
  if (req.accept) {
    if (guildOf(nk, applicant)) {
      commitGuild(nk, g, [applicant]);
      throw new Error(`${app.name} has joined another Guild.`);
    }
    joinNow(nk, g, applicant, now, me.name);
    // Other pending applications of the new member are dropped with their next directory look.
  }
  commitGuild(nk, g, [applicant]);
  return guildRespond(state, g, now, { accepted: !!req.accept });
};

function removeMember(g: Guild, userId: string): void {
  g.members = g.members.filter((m) => m.userId !== userId);
  g.helps = (g.helps || []).map((h) => (h.userId === userId ? shallowWith(h, { closed: true }) : h));
}

const rpcGuildLeave: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  if (me.role === 'leader' && g.members.length > 1) throw new Error('Make another member Leader before you leave.');
  if (state.rally) throw new Error('Your troops are in a Guild rally. Withdraw before departure, or wait for them to return.');
  setMembership(state, null, '');
  if (g.members.length === 1) {
    // The last member leaving disbands the Guild and frees its name and tag.
    commitGuild(nk, null, [state]);
    nk.storageDelete([
      { collection: GUILD_COLLECTION, key: g.id, userId: SYSTEM_USER_ID },
      { collection: GUILD_NAME_COLLECTION, key: nameKey(g.name), userId: SYSTEM_USER_ID },
      { collection: GUILD_NAME_COLLECTION, key: tagKey(g.tag), userId: SYSTEM_USER_ID }
    ]);
    return guildRespond(state, null, now, { left: true, disbanded: true });
  }
  removeMember(g, state.userId);
  addGuildLog(g, { at: now, userId: state.userId, name: me.name, kind: 'leave', text: `${me.name} left.`, points: 0 });
  addSystemChat(g, `${me.name} left the Guild.`, now);
  commitGuild(nk, g, [state]);
  return guildRespond(state, null, now, { left: true });
};

const rpcGuildKick: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'kick', 'remove members');
  const other = memberOf(g, String(req.userId || ''));
  if (!other) throw new Error('That player is not in your Guild.');
  if (other.userId === me.userId) throw new Error('Use Leave to leave the Guild.');
  requireOutranks(me, other, 'remove');
  const r = citadelOf(g).rally;
  if (r && r.participants.some((p) => p.userId === other.userId)) throw new Error(`${other.name} has troops in the Guild rally. Wait until it returns.`);
  removeMember(g, other.userId);
  addGuildLog(g, { at: now, userId: other.userId, name: other.name, kind: 'kick', text: `${other.name} was removed by ${me.name}.`, points: 0 });
  addSystemChat(g, `${other.name} was removed from the Guild.`, now);
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, { removed: other.userId });
};

const rpcGuildSetRole: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const role = String(req.role || '');
  if (['leader', 'officer', 'member'].indexOf(role) < 0) throw new Error('Choose Leader, Officer or Member.');
  requirePerm(me, role === 'leader' ? 'transfer' : 'promote', role === 'leader' ? 'hand over leadership' : 'change roles');
  const other = memberOf(g, String(req.userId || ''));
  if (!other || other.userId === me.userId) throw new Error('Choose another member of your Guild.');
  const members = g.members.map((m) => {
    if (m.userId === other.userId) return shallowWith(m, { role: role });
    if (role === 'leader' && m.userId === me.userId) return shallowWith(m, { role: 'officer' });
    return m;
  });
  g.members = members;
  if (role === 'leader') g.leaderId = other.userId;
  addGuildLog(g, { at: now, userId: other.userId, name: other.name, kind: 'role', text: `${other.name} is now ${ROLE_NAMES[role]} (by ${me.name}).`, points: 0 });
  addSystemChat(g, `${other.name} is now ${ROLE_NAMES[role]}.`, now);
  if (role === 'leader') state.guildRole = 'officer';
  commitGuild(nk, g, role === 'leader' ? [state] : []);
  return guildRespond(state, g, now, {});
};

const rpcGuildEdit: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'edit', 'edit the Guild');
  if (req.description !== undefined) g.description = req.description ? filterWords(cleanText(req.description, 200, 'description')) : '';
  if (req.joinPolicy === 'open' || req.joinPolicy === 'approval') g.joinPolicy = req.joinPolicy;
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, {});
};

// ---------------------------------------------------------------------------
// Chat and moderation
// ---------------------------------------------------------------------------
const rpcGuildChatSend: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const requestId = String(req.requestId || '');
  if (requestId && (g.chat || []).some((c) => c.userId === me.userId && c.requestId === requestId)) return guildRespond(state, g, now, { sent: true, replayed: true });
  if ((me.mutedUntil || 0) > now) throw new Error(`You are muted in Guild chat for ${formatDuration(me.mutedUntil - now)}.`);
  const text = filterWords(cleanText(req.text, GUILD_CHAT_MAX_LEN, 'message'));
  const last = (g.chat || []).filter((c) => c.userId === me.userId).slice(-1)[0];
  if (last && now - last.at < GUILD_CHAT_COOLDOWN_SEC) throw new Error('Slow down: one message a second.');
  let link: GuildChatMessage['link'] = null;
  if (req.link && req.link.x !== undefined && req.link.y !== undefined) {
    link = { x: Math.round(clampCoord(req.link.x, 0)), y: Math.round(clampCoord(req.link.y, 0)), label: req.link.label ? filterWords(String(req.link.label).slice(0, 40)) : '' };
  }
  const seq = (g.chatSeq || 0) + 1;
  g.chatSeq = seq;
  const list = (g.chat || []).slice();
  list.push({ id: `c_${seq}`, userId: me.userId, name: me.name, text: text, at: now, requestId: requestId, link: link, hidden: false, hiddenBy: '', reports: [], system: false });
  while (list.length > GUILD_CHAT_KEEP) list.shift();
  g.chat = list;
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, { sent: true });
};

function findChat(g: Guild, id: string): GuildChatMessage {
  const c = (g.chat || []).filter((x) => x.id === id)[0];
  if (!c || c.system) throw new Error('That message is no longer in chat.');
  return c;
}

const rpcGuildChatReport: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const c = findChat(g, String(req.messageId || ''));
  if (c.userId === me.userId) throw new Error('You cannot report your own message.');
  if (c.reports.indexOf(me.userId) >= 0) return guildRespond(state, g, now, { reported: true, already: true });
  const reports = c.reports.slice();
  reports.push(me.userId);
  const hide = !c.hidden && reports.length >= GUILD_REPORTS_TO_HIDE;
  g.chat = g.chat.map((x) => (x.id === c.id ? shallowWith(x, { reports: reports, hidden: x.hidden || hide, hiddenBy: hide ? 'reports' : x.hiddenBy }) : x));
  const reason = String(req.reason || 'abuse').slice(0, 40);
  commitGuild(nk, g, [], [{
    collection: MODERATION_COLLECTION, key: `${g.id}_${c.id}_${me.userId}`, userId: SYSTEM_USER_ID,
    value: { guildId: g.id, guildName: g.name, messageId: c.id, authorId: c.userId, authorName: c.name, text: c.text, reporterId: me.userId, reason: reason, at: now, status: 'open' },
    permissionRead: 0, permissionWrite: 0
  }]);
  return guildRespond(state, g, now, { reported: true, hidden: hide });
};

const rpcGuildChatHide: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'hide', 'hide chat messages');
  const c = findChat(g, String(req.messageId || ''));
  const author = memberOf(g, c.userId);
  if (author && author.userId !== me.userId) requireOutranks(me, author, 'moderate');
  const hidden = req.hidden !== false;
  g.chat = g.chat.map((x) => (x.id === c.id ? shallowWith(x, { hidden: hidden, hiddenBy: hidden ? me.name : '' }) : x));
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, { hidden: hidden });
};

const rpcGuildMute: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'mute', 'mute members');
  const other = memberOf(g, String(req.userId || ''));
  if (!other || other.userId === me.userId) throw new Error('Choose another member of your Guild.');
  requireOutranks(me, other, 'mute');
  const minutes = Math.floor(Number(req.minutes));
  if (!isFinite(minutes) || minutes < 0 || minutes > 24 * 60) throw new Error('Mute for 0 (unmute) to 1440 minutes.');
  g.members = g.members.map((m) => (m.userId === other.userId ? shallowWith(m, { mutedUntil: minutes > 0 ? now + minutes * 60 : 0 }) : m));
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, { muted: minutes > 0 });
};

// ---------------------------------------------------------------------------
// Guild Help: a member asks for Help on a running queue; every other member may Help it once.
// ---------------------------------------------------------------------------
const rpcGuildHelpRequest: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const target = speedupTarget(state, now, String(req.target || ''));
  if (!target) throw new Error('That queue is not running.');
  if (openHelps(g, now).some((h) => h.userId === me.userId && h.target === target.id)) return guildRespond(state, g, now, { requested: false, already: true });
  if (g.members.length < 2) throw new Error('Guild Help needs at least one other member.');
  const seq = (g.helpSeq || 0) + 1;
  g.helpSeq = seq;
  const list = (g.helps || []).filter((h) => !h.closed && h.finishAt > now);
  list.push({ id: `h_${seq}`, userId: me.userId, name: me.name, target: target.id, label: target.label, at: now, finishAt: target.finishAt, helpedBy: [], max: Math.min(GUILD_HELP_MAX + vipPerksOf(state).helpExtra, g.members.length - 1), closed: false });
  g.helps = list;
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, { requested: true });
};

// Applies one Help from `helper` to `h` on the requester's kingdom. Returns the seconds taken, or
// -1 when the request is no longer eligible (closed, finished, full, or already helped).
function applyOneHelp(g: Guild, h: GuildHelpRequest, requester: KingdomState, helper: GuildMember, now: number): number {
  if (h.closed || h.userId === helper.userId || h.helpedBy.indexOf(helper.userId) >= 0 || h.helpedBy.length >= h.max) return -1;
  const target = speedupTarget(requester, now, h.target);
  if (!target) {
    g.helps = g.helps.map((x) => (x.id === h.id ? shallowWith(x, { closed: true }) : x));
    return -1;
  }
  const cut = Math.max(GUILD_HELP_MIN_SEC, Math.round(((target.finishAt - now) * (GUILD_HELP_PERCENT + vipPerksOf(requester).helpCutBonus)) / 100));
  const done = applyQueueCut(requester, target, cut, now, 'guild_help', `Guild Help (${helper.name})`);
  if (h.target.indexOf('construction:') === 0) {
    const b = (requester.buildings as any)[h.target.slice(13)] as BuildingState;
    const by = (b.helpedBy || []).slice();
    by.push(helper.userId);
    b.helpedBy = by;
  }
  const helpedBy = h.helpedBy.slice();
  helpedBy.push(helper.userId);
  g.helps = g.helps.map((x) => (x.id === h.id ? shallowWith(x, { helpedBy: helpedBy, finishAt: done.finishAt, closed: helpedBy.length >= x.max || done.finishAt <= now }) : x));
  g.members = g.members.map((m) => (m.userId === helper.userId ? shallowWith(m, { helps: m.helps + 1, points: m.points + 10 }) : m));
  return done.taken;
}

function helpRequests(nk: nkruntime.Nakama, state: KingdomState, g: Guild, me: GuildMember, list: GuildHelpRequest[], now: number): { helped: number; seconds: number } {
  const touched: { [userId: string]: KingdomState } = {};
  let helped = 0;
  let seconds = 0;
  for (let i = 0; i < list.length && helped < 20; i++) {
    const h = list[i];
    let requester = touched[h.userId];
    if (!requester) {
      const k = loadKingdom(nk, h.userId);
      if (!k) continue;
      requester = k;
    }
    const taken = applyOneHelp(g, h, requester, me, now);
    if (taken < 0) continue;
    touched[h.userId] = requester;
    helped++;
    seconds += taken;
    awardGuildCredits(g, me.userId, 'help', `help:${h.id}`, GC_RATES.help, now); // package 47
  }
  if (helped > 0) {
    addGuildLog(g, { at: now, userId: me.userId, name: me.name, kind: 'help', text: `${me.name} helped ${helped} time${helped > 1 ? 's' : ''}.`, points: 10 * helped });
    addGuildXp(g, 10 * helped, now); // package 24
    addFestPoints(g, me.userId, FEST_POINTS.help * helped, now);
  }
  const ks: KingdomState[] = [];
  for (const id in touched) ks.push(touched[id]);
  if (helped > 0) {
    trackQuest(state, 'help', helped);
    ks.push(state);
  }
  commitGuild(nk, g, ks);
  return { helped: helped, seconds: seconds };
}

const rpcGuildHelpAll: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const res = helpRequests(nk, state, g, me, openHelps(g, now), now);
  return guildRespond(state, g, now, res);
};

// The older single-target call (package 19 and the e2e suite): helps one guildmate's building.
const rpcGuildHelp: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  prototypeOnly(ctx);
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (!req.targetUserId || !req.building) throw new Error('Missing targetUserId or building.');
  if (req.targetUserId === state.userId) throw new Error('Cannot help your own building.');
  const { g, me } = requireGuild(nk, state);
  const other = memberOf(g, req.targetUserId);
  if (!other) throw new Error('You can only help members of your Guild.');
  const key = `construction:${req.building}`;
  let h = openHelps(g, now).filter((x) => x.userId === other.userId && x.target === key)[0];
  if (!h) {
    const requester = loadKingdom(nk, other.userId);
    const target = requester ? speedupTarget(requester, now, key) : null;
    if (!target) throw new Error('Target building is not upgrading.');
    const seq = (g.helpSeq || 0) + 1;
    g.helpSeq = seq;
    h = { id: `h_${seq}`, userId: other.userId, name: other.name, target: key, label: target.label, at: now, finishAt: target.finishAt, helpedBy: [], max: Math.min(GUILD_HELP_MAX + (requester ? vipPerksOf(requester).helpExtra : 0), g.members.length - 1), closed: false };
    const list = (g.helps || []).slice();
    list.push(h);
    g.helps = list;
  }
  if (h.helpedBy.indexOf(me.userId) >= 0) throw new Error('You already helped this upgrade.');
  const res = helpRequests(nk, state, g, me, [h], now);
  if (res.helped === 0) throw new Error('That upgrade no longer needs Help.');
  const target = loadKingdom(nk, other.userId) as KingdomState;
  return JSON.stringify({ helpedUserId: other.userId, building: req.building, newFinishAt: (target.buildings as any)[req.building].upgradeFinishAt, seconds: res.seconds });
};

// ---------------------------------------------------------------------------
// Donations, pins and mail
// ---------------------------------------------------------------------------
const rpcGuildDonate: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const res = String(req.resource || '');
  if (['food', 'timber', 'gold'].indexOf(res) < 0) throw new Error('Donate Food, Timber or Gold.');
  const amount = Math.floor(Number(req.amount));
  if (!isFinite(amount) || amount < 100 || amount > 100000) throw new Error('Donate 100 to 100,000 at a time.');
  if ((state.resources as any)[res] < amount) throw new Error(`You do not have ${amount} ${res}.`);
  (state.resources as any)[res] -= amount;
  const t = { food: g.treasury.food, timber: g.treasury.timber, gold: g.treasury.gold };
  (t as any)[res] += amount;
  g.treasury = t;
  const points = Math.floor(amount / 100);
  g.members = g.members.map((m) => (m.userId === me.userId ? shallowWith(m, { donated: m.donated + amount, points: m.points + points }) : m));
  addGuildLog(g, { at: now, userId: me.userId, name: me.name, kind: 'donate', text: `${me.name} donated ${amount} ${res.charAt(0).toUpperCase() + res.slice(1)}.`, points: points });
  const merit = grantGuildMerit(state, amount); // package 20: Guild Merit for Guild heroes
  addGuildXp(g, points, now); // package 24: Guild XP and Fest points
  addFestPoints(g, me.userId, FEST_POINTS.donate, now);
  const credits = awardGuildCredits(g, me.userId, 'donate', `donate:${req.requestId || now + ':' + amount}`, donationCredits(amount), now); // package 47
  const result = { donated: amount, resource: res, points: points, merit: merit, credits: credits };
  trackQuest(state, 'donate', 1);
  logRequest(state, req.requestId, 'guild_donate', result);
  commitGuild(nk, g, [state]);
  return guildRespond(state, g, now, result);
};

const rpcGuildPinAdd: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'pin', 'pin map places');
  if ((g.pins || []).length >= GUILD_PINS_MAX) throw new Error(`A Guild keeps ${GUILD_PINS_MAX} pins. Remove one first.`);
  const label = filterWords(cleanText(req.label, 30, 'pin name'));
  const seq = (g.pinSeq || 0) + 1;
  g.pinSeq = seq;
  const pins = (g.pins || []).slice();
  pins.push({ id: `p_${seq}`, x: Math.round(clampCoord(req.x, 0)), y: Math.round(clampCoord(req.y, 0)), label: label, by: me.name, at: now });
  g.pins = pins;
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, {});
};

const rpcGuildPinRemove: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  requirePerm(me, 'pin', 'remove map pins');
  g.pins = (g.pins || []).filter((p) => p.id !== req.pinId);
  commitGuild(nk, g, []);
  return guildRespond(state, g, now, {});
};

// Leader and Officers write to every member's mailbox in one write.
const rpcGuildMailSend: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const g = guildOf(nk, state);
  if (!g) throw new Error('Join a Guild to send Guild mail.');
  const me = memberOf(g, state.userId) as GuildMember;
  requirePerm(me, 'mail', 'send Guild mail');
  const title = filterWords(cleanText(req.title || 'Guild notice', 40, 'title'));
  const body = filterWords(cleanText(req.body, 500, 'message'));
  const ks: KingdomState[] = [state];
  for (let i = 0; i < g.members.length; i++) {
    const m = g.members[i];
    if (m.userId === state.userId) continue;
    const k = loadKingdom(nk, m.userId);
    if (k) ks.push(k);
  }
  for (let i = 0; i < ks.length; i++) addMail(ks[i], { category: 'guild', title: `[${g.tag}] ${title}`, body: `${body}\n— ${me.name}, ${ROLE_NAMES[me.role]}` }, now);
  const result = { sent: ks.length };
  logRequest(state, req.requestId, 'guild_mail_send', result);
  commitGuild(nk, null, ks);
  for (let i = 1; i < ks.length; i++) pushNotifySafe(nk, _logger, ctx.env, ks[i].userId, 'guild', 'guild_mail', { name: me.name, title: title }, now); // package 50
  return respond(state, result);
};

// ---------------------------------------------------------------------------
// Local development only (COD_DEV_TOOLS=true): a second player for single-device tests.
// action: join (new bot joins the caller's Guild), chat, help_all, report (botId given).
// ---------------------------------------------------------------------------
const rpcDevGuildBot: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const action = String(req.action || 'join');
  let botId = String(req.botId || '');
  if (action === 'join') {
    const auth = nk.authenticateDevice(`bot-${nk.uuidv4()}`, undefined, true);
    botId = auth.userId;
    const botCtx: any = {};
    for (const k in ctx) botCtx[k] = (ctx as any)[k];
    botCtx.userId = botId;
    rpcChooseNation(botCtx, logger, nk, JSON.stringify({ nation: req.nation === 'indonesia' ? 'indonesia' : 'malaysia', castleName: String(req.name || 'Bot Keep').slice(0, 24) }));
    const g = guildOf(nk, state);
    if (!g) throw new Error('Join a Guild first.');
    const bot = loadKingdom(nk, botId) as KingdomState;
    if (realmOfState(bot) !== realmOfState(state)) moveCastleToRealm(nk, bot, realmOfState(state)); // bots live in the caller's Kingdom
    joinNow(nk, g, bot, nowSeconds(), '');
    commitGuild(nk, g, [bot]);
    return JSON.stringify({ botId: botId });
  }
  if (action === 'rival') {
    // A castle outside the caller's Guild, beginner protection over, with troops at home.
    const auth = nk.authenticateDevice(`bot-${nk.uuidv4()}`, undefined, true);
    botId = auth.userId;
    const rivalCtx: any = {};
    for (const k in ctx) rivalCtx[k] = (ctx as any)[k];
    rivalCtx.userId = botId;
    rpcChooseNation(rivalCtx, logger, nk, JSON.stringify({ nation: req.nation === 'malaysia' ? 'malaysia' : 'indonesia', castleName: String(req.name || 'Rival Keep').slice(0, 24) }));
    const bot = loadKingdom(nk, botId) as KingdomState;
    if (realmOfState(bot) !== realmOfState(state)) moveCastleToRealm(nk, bot, realmOfState(state));
    const now = nowSeconds();
    const p = protectionOf(bot, now);
    bot.protection = { beginnerUntil: now - 1, beginnerEndedReason: 'Ended for testing', postDefeatUntil: p.postDefeatUntil };
    const t: any = {};
    for (const k in bot.troops) t[k] = (bot.troops as any)[k];
    const n = Math.max(0, Math.min(500, Math.floor(Number(req.troops) || 20)));
    t.infantry += n; t.ranged += n; t.cavalry += n;
    bot.troops = t;
    ensureCastleOnMap(nk, bot);
    commitKingdomAndTile(nk, bot, null, null, '*');
    return JSON.stringify({ botId: botId, x: bot.coords.x, y: bot.coords.y });
  }
  const botCtx: any = {};
  for (const k in ctx) botCtx[k] = (ctx as any)[k];
  botCtx.userId = botId;
  botCtx.devBot = true;
  if (action === 'throne_rival') {
    // A bot that founds its own Guild and registers it for the Throne War.
    const auth = nk.authenticateDevice(`bot-${nk.uuidv4()}`, undefined, true);
    botId = auth.userId;
    botCtx.userId = botId;
    rpcChooseNation(botCtx, logger, nk, JSON.stringify({ nation: req.nation === 'indonesia' ? 'indonesia' : 'malaysia', castleName: String(req.name || 'Rival Keep').slice(0, 24) }));
    const bot = loadKingdom(nk, botId) as KingdomState;
    bot.resources.gold += GUILD_CREATE_GOLD;
    saveKingdom(nk, botId, bot);
    const tag = 'Z' + nk.uuidv4().replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase();
    rpcGuildCreate(botCtx, logger, nk, JSON.stringify({ name: String(req.guildName || 'Rival Host').slice(0, 20) + ' ' + tag, tag: tag, joinPolicy: 'open' }));
    rpcThroneRegister(botCtx, logger, nk, JSON.stringify({ requestId: nk.uuidv4() }));
    return JSON.stringify({ botId: botId });
  }
  if (action === 'throne_march') {
    const bot = loadKingdom(nk, botId) as KingdomState;
    const n = Math.max(1, Math.min(500, Math.floor(Number(req.troops) || 10)));
    const t: any = {};
    for (const k in bot.troops) t[k] = (bot.troops as any)[k];
    t.infantry += n;
    bot.troops = t;
    saveKingdom(nk, botId, bot);
    rpcThroneMarch(botCtx, logger, nk, JSON.stringify({ requestId: nk.uuidv4(), troops: { infantry: n, ranged: 0, cavalry: 0 } }));
    return JSON.stringify({ botId: botId });
  }
  if (action === 'attack') {
    const bot = loadKingdom(nk, botId) as KingdomState;
    const n = Math.max(1, Math.min(500, Math.floor(Number(req.troops) || 10)));
    const t: any = {};
    for (const k in bot.troops) t[k] = (bot.troops as any)[k];
    t.infantry += n;
    bot.troops = t;
    saveKingdom(nk, botId, bot);
    const res = JSON.parse(String(rpcPvpDispatch(botCtx, logger, nk, JSON.stringify({ requestId: nk.uuidv4(), kind: String(req.kind || 'attack'), targetUserId: state.userId, troops: { infantry: n, ranged: 0, cavalry: 0 }, dropProtection: true }))));
    return JSON.stringify({ botId: botId, marchId: res.march.id, arriveAt: res.march.arriveAt });
  }
  if (action === 'rally_join') {
    const bot = loadKingdom(nk, botId) as KingdomState;
    const t: any = {};
    for (const k in bot.troops) t[k] = (bot.troops as any)[k];
    t.infantry += 50; t.ranged += 50; t.cavalry += 50;
    bot.troops = t;
    saveKingdom(nk, botId, bot);
    const res = JSON.parse(String(rpcRallyJoin(botCtx, logger, nk, JSON.stringify({ requestId: nk.uuidv4(), rallyId: req.rallyId, troops: { infantry: 50, ranged: 50, cavalry: 50 } }))));
    return JSON.stringify({ botId: botId, joined: !!res.joined });
  }
  const rpc = action === 'chat' ? rpcGuildChatSend : action === 'help_all' ? rpcGuildHelpAll : action === 'report' ? rpcGuildChatReport : null;
  if (!rpc) throw new Error('Unknown bot action.');
  const out = JSON.parse(String(rpc(botCtx, logger, nk, JSON.stringify({ requestId: nk.uuidv4(), text: req.text, messageId: req.messageId }))));
  return JSON.stringify({ botId: botId, helped: out.helped || 0 });
};
