// Moderation (Milestone C finishing pass): the review side of Guild chat reports.
//
// Players report Guild chat messages (guilds.ts); three reports hide a message automatically. Each
// report is stored in `moderation_reports`. Moderators — user ids listed in the COD_MODERATORS
// environment value (comma separated), or in local development an account flagged with
// dev_make_moderator — review them here, grouped per message:
//   hide     keep the message hidden (or hide it now)
//   restore  show it again and clear its reports (a false alarm)
//   dismiss  close the reports and leave the message as it is
// and may mute the author in that Guild's chat (1 or 24 hours). Every decision is written to
// `moderation_log` and the author gets a system mail when a message is hidden or they are muted.

const MODERATION_LOG_COLLECTION = 'moderation_log';
const MOD_LIST_LIMIT = 50;
const MOD_MUTE_HOURS = [0, 1, 24];

function isModerator(ctx: nkruntime.Context, state: KingdomState | null): boolean {
  const env = ctx.env || {};
  const ids = String(env['COD_MODERATORS'] || '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
  if (ids.indexOf(ctx.userId || '') >= 0) return true;
  return env['COD_DEV_TOOLS'] === 'true' && !!state && !!(state as any).moderator;
}

function requireModerator(ctx: nkruntime.Context, nk: nkruntime.Nakama): KingdomState {
  const state = requireKingdom(ctx, nk);
  if (!isModerator(ctx, state)) throw new Error('Only moderators can do this.');
  return state;
}

interface ModReport {
  guildId: string;
  guildName: string;
  messageId: string;
  authorId: string;
  authorName: string;
  text: string;
  reporterId: string;
  reason: string;
  at: number;
  status: string; // open | resolved
  action?: string;
  resolvedBy?: string;
  resolvedAt?: number;
}

function readAllReports(nk: nkruntime.Nakama): { key: string; version: string; value: ModReport }[] {
  return newestRecords(nk, MODERATION_COLLECTION, 5000);
}

// One entry per reported message, newest report first.
function groupReports(all: { value: ModReport }[], includeResolved: boolean, nk: nkruntime.Nakama): any[] {
  const groups: { [k: string]: any } = {};
  for (let i = 0; i < all.length; i++) {
    const r = all[i].value;
    if (!includeResolved && r.status !== 'open') continue;
    const k = r.guildId + '|' + r.messageId;
    let g = groups[k];
    if (!g) {
      g = groups[k] = { guildId: r.guildId, guildName: r.guildName, messageId: r.messageId, authorId: r.authorId, authorName: r.authorName, text: r.text, reports: 0, reasons: [] as string[], lastAt: 0, status: r.status, action: r.action || '' };
    }
    g.reports++;
    if (g.reasons.indexOf(r.reason) < 0) g.reasons.push(r.reason);
    if (r.at > g.lastAt) g.lastAt = r.at;
    if (r.status === 'open') g.status = 'open';
  }
  const list: any[] = [];
  for (const k in groups) list.push(groups[k]);
  list.sort((a, b) => b.lastAt - a.lastAt);
  const page = list.slice(0, MOD_LIST_LIMIT);
  // Whether the message is still in chat, and hidden.
  const guilds: { [id: string]: Guild | null } = {};
  for (let i = 0; i < page.length; i++) {
    const e = page[i];
    if (!(e.guildId in guilds)) guilds[e.guildId] = loadGuild(nk, e.guildId);
    const g = guilds[e.guildId];
    const c = g ? (g.chat || []).filter((x) => x.id === e.messageId)[0] : null;
    e.inChat = !!c;
    e.hidden = !!c && c.hidden;
    const m = g ? memberOf(g, e.authorId) : null;
    e.authorMutedUntil = m ? m.mutedUntil || 0 : 0;
  }
  return page;
}

const rpcModReports: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  requireModerator(ctx, nk);
  const req = parsePayload(payload);
  const all = readAllReports(nk);
  return JSON.stringify({ reports: groupReports(all, !!req.includeResolved, nk), open: all.filter((r) => r.value.status === 'open').length, now: nowSeconds() });
};

const rpcModResolve: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const mod = requireModerator(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const action = String(req.action || '');
  if (['hide', 'restore', 'dismiss'].indexOf(action) < 0) throw new Error('Choose hide, restore or dismiss.');
  const muteHours = Number(req.muteHours || 0);
  if (MOD_MUTE_HOURS.indexOf(muteHours) < 0) throw new Error('Mute for 0, 1 or 24 hours.');
  const guildId = String(req.guildId || '');
  const messageId = String(req.messageId || '');
  const reports = readAllReports(nk).filter((r) => r.value.guildId === guildId && r.value.messageId === messageId);
  if (reports.length === 0) throw new Error('No reports for that message.');
  const first = reports[0].value;
  const g = loadGuild(nk, guildId);
  const modName = playerName(mod);
  const kingdoms: KingdomState[] = [];
  const lines: string[] = [];
  if (g) {
    const inChat = (g.chat || []).some((x) => x.id === messageId);
    if (inChat && action === 'hide') g.chat = g.chat.map((x) => (x.id === messageId ? shallowWith(x, { hidden: true, hiddenBy: 'moderator' }) : x));
    if (inChat && action === 'restore') g.chat = g.chat.map((x) => (x.id === messageId ? shallowWith(x, { hidden: false, hiddenBy: '', reports: [] }) : x));
    if (muteHours > 0 && memberOf(g, first.authorId)) {
      g.members = g.members.map((m) => (m.userId === first.authorId ? shallowWith(m, { mutedUntil: now + muteHours * 3600 }) : m));
      lines.push(`You are muted in Guild chat for ${muteHours} hour${muteHours === 1 ? '' : 's'}.`);
    }
  }
  if (action === 'hide') lines.unshift(`A moderator hid your Guild chat message: "${first.text.slice(0, 80)}"`);
  if (lines.length > 0 && first.authorId) {
    const author = loadKingdom(nk, first.authorId);
    if (author) {
      addMail(author, { category: 'system', title: 'Guild chat moderation', body: lines.join('\n') + '\nPlease keep Guild chat friendly. Repeated reports can lead to longer mutes.' }, now);
      kingdoms.push(author);
    }
  }
  const extra: nkruntime.StorageWriteRequest[] = reports.map((r) => ({
    collection: MODERATION_COLLECTION, key: r.key, userId: SYSTEM_USER_ID, version: r.version,
    value: shallowWith(r.value, { status: 'resolved', action: action, resolvedBy: modName, resolvedAt: now }), permissionRead: 0, permissionWrite: 0
  } as nkruntime.StorageWriteRequest));
  extra.push({
    collection: MODERATION_LOG_COLLECTION, key: `${now}_${guildId}_${messageId}`, userId: SYSTEM_USER_ID,
    value: { at: now, moderatorId: mod.userId, moderatorName: modName, guildId: guildId, messageId: messageId, authorId: first.authorId, text: first.text, action: action, muteHours: muteHours, reports: reports.length },
    permissionRead: 0, permissionWrite: 0
  });
  commitGuild(nk, g, kingdoms, extra);
  return JSON.stringify({ resolved: reports.length, action: action, muteHours: muteHours });
};

// Local development: flag (or unflag) the caller as a moderator.
const rpcDevMakeModerator: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  (state as any).moderator = parsePayload(payload).off ? false : true;
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ moderator: (state as any).moderator });
};
