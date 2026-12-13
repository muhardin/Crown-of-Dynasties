// Public v1.0 package 24: Guild progression.
// Guild level and XP, ranks R1–R5, Guild Gifts, a custom emblem, rally capacity, the weekly
// Guild Fest, Dark Citadel progression (levels 4 and 5 unlock by clearing the level below) and
// the United Dynasty rally combo.
//
// Everything lives on the guild document (package 12), so it is written in the same storage
// write as the action that earned it: one Help, one donation or one rally settlement can never
// count twice. Gifts and Fest rewards are claimed once per member and land in the same write.

const GUILD_LEVEL_XP = [0, 0, 1000, 3000, 6000, 10000, 16000, 24000, 34000, 46000, 60000]; // XP to reach level i
const GUILD_MAX_LEVEL = 10;
const GUILD_GIFT_KEEP = 30;
const GUILD_GIFT_DAYS = 7;
const FEST_WEEK_SEC = 7 * 86400;
const FEST_EPOCH = 345600; // 1970-01-05 00:00 UTC, a Monday: weeks run Monday to Monday (UTC)
const UNITED_DYNASTY_BONUS = 10; // percent rally power
const UNITED_DYNASTY_NATIONS = 3;
const RALLY_BASE_CAPACITY = 9; // + guild level, so a new Guild keeps the 10 members of package 13

// Ranks: R5 is the Leader and R4 the Officers (package 12 roles). Leader and Officers set
// members to R1–R3; each rank adds the permissions below to those of the role.
const RANK_PERMS: { [rank: number]: string[] } = {
  1: [],
  2: ['pin'],
  3: ['pin', 'start_citadel', 'pin_rally']
};
const RANK_NAMES = ['', 'R1 Recruit', 'R2 Soldier', 'R3 Veteran', 'R4 Officer', 'R5 Leader'];

const EMBLEM_SHAPES = ['shield', 'banner', 'round'];
const EMBLEM_COLORS = ['crimson', 'gold', 'teal', 'navy', 'emerald', 'violet', 'obsidian', 'ivory'];
// Symbols unlock with Guild level.
const EMBLEM_SYMBOLS: { id: string; name: string; level: number }[] = [
  { id: 'crown', name: 'Crown', level: 1 },
  { id: 'keris', name: 'Keris', level: 1 },
  { id: 'sword', name: 'Broadsword', level: 1 },
  { id: 'lotus', name: 'Lotus', level: 2 },
  { id: 'dragon', name: 'Dragon', level: 3 },
  { id: 'wave', name: 'Wave', level: 5 },
  { id: 'eagle', name: 'Eagle', level: 7 }
];

// Fest tiers: the Guild's total this week. Members who earned at least one point claim each tier once.
const FEST_TIERS: { points: number; rewards: MailRewards }[] = [
  { points: 300, rewards: { resources: { food: 3000, timber: 3000 }, items: { item_speedup_15m: 1 } } },
  { points: 1000, rewards: { resources: { gold: 2000, gems: 30 }, items: { item_speedup_15m: 2 } } },
  { points: 2500, rewards: { resources: { gold: 5000, gems: 80 }, items: { item_speedup_15m: 4, bronze_scrap: 10 } } }
];
const FEST_POINTS = { help: 5, donate: 10, rally_join: 20, citadel_win: 50, hunt_gift: 5 };

// Each nation's Signature Unit. United Dynasty switches on once at least three are rally-eligible.
// By default the eligible units are those of the playable nations (Indonesia and Malaysia in this
// build), so the combo stays off; ops lists more in remote config (`remote_config/united_dynasty`)
// as each nation's unit is released, with no app update.
const SIGNATURE_UNITS: { [nation: string]: string } = {
  indonesia: 'Bhayangkara Guard',
  malaysia: 'Melaka Laksamana',
  china: 'Zhuge Crossbow',
  japan: 'Samurai Matchlock',
  germany: 'Gothic Knight'
};
// Package 20 opened all five nations, but only Indonesia's and Malaysia's signature units exist in
// battle; ops adds the others in remote config as each unit ships.
const DEFAULT_RALLY_ELIGIBLE = ['indonesia', 'malaysia'];
const UNITED_CONFIG_KEY = 'united_dynasty';

// Dark Citadel progression: levels 4 and 5 open once the Guild clears the level below.
const CITADEL_UNLOCK_FROM = 4;

interface GuildGift {
  id: string;
  source: string; // citadel, fest, purchase, hunt
  label: string;
  at: number;
  expiresAt: number;
  rewards: MailRewards;
  eligible: string[]; // members when the gift arrived
  claimedBy: string[];
}

interface GuildFest {
  week: number;
  points: number;
  byMember: { [userId: string]: number };
  claimed: { [tier: string]: string[] };
}

interface GuildProgress {
  xp: number;
  emblem: { shape: string; color: string; symbol: string };
  gifts: GuildGift[];
  giftSeq: number;
  fest: GuildFest;
  citadelClears: { [level: string]: number };
}

function festWeek(now: number): number {
  return Math.floor((now - FEST_EPOCH) / FEST_WEEK_SEC);
}

function progressOf(g: Guild): GuildProgress {
  const p = (g as any).progress as GuildProgress | undefined;
  return {
    xp: p ? p.xp : 0,
    emblem: p && p.emblem ? p.emblem : { shape: 'shield', color: 'crimson', symbol: 'crown' },
    gifts: p && p.gifts ? p.gifts : [],
    giftSeq: p ? p.giftSeq || 0 : 0,
    fest: p && p.fest ? p.fest : { week: 0, points: 0, byMember: {}, claimed: {} },
    citadelClears: p && p.citadelClears ? p.citadelClears : {}
  };
}

function saveProgress(g: Guild, p: GuildProgress): void {
  (g as any).progress = p;
}

function guildLevelFromXp(xp: number): number {
  let level = 1;
  for (let i = 2; i <= GUILD_MAX_LEVEL; i++) if (xp >= GUILD_LEVEL_XP[i]) level = i;
  return level;
}

function guildLevel(g: Guild): number {
  return guildLevelFromXp(progressOf(g).xp);
}

function memberRank(g: Guild, m: GuildMember): number {
  if (m.role === 'leader') return 5;
  if (m.role === 'officer') return 4;
  const r = (m as any).rank || 1;
  return Math.max(1, Math.min(3, r));
}

// Called by package 12's can(): the rank's permissions on top of the role's.
function rankPerms(m: GuildMember): string[] {
  if (m.role !== 'member') return [];
  return RANK_PERMS[Math.max(1, Math.min(3, (m as any).rank || 1))] || [];
}

function addGuildXp(g: Guild, xp: number, now: number): void {
  if (xp <= 0) return;
  const p = progressOf(g);
  const before = guildLevelFromXp(p.xp);
  p.xp += Math.floor(xp);
  const after = guildLevelFromXp(p.xp);
  saveProgress(g, p);
  if (after > before) {
    addSystemChat(g, `The Guild reached level ${after}. Rally capacity is now ${RALLY_BASE_CAPACITY + after}.`, now);
    addGuildLog(g, { at: now, userId: '', name: '', kind: 'level', text: `Guild level ${after}.`, points: 0 });
  }
}

// Fest points for one member (the Guild total grows with them). A new week starts empty.
function addFestPoints(g: Guild, userId: string, points: number, now: number): void {
  if (points <= 0) return;
  const p = progressOf(g);
  const week = festWeek(now);
  const f: GuildFest = p.fest.week === week ? p.fest : { week: week, points: 0, byMember: {}, claimed: {} };
  const by: { [id: string]: number } = {};
  for (const k in f.byMember) by[k] = f.byMember[k];
  by[userId] = (by[userId] || 0) + points;
  p.fest = { week: week, points: f.points + points, byMember: by, claimed: f.claimed };
  saveProgress(g, p);
}

function currentFest(g: Guild, now: number): GuildFest {
  const f = progressOf(g).fest;
  return f.week === festWeek(now) ? f : { week: festWeek(now), points: 0, byMember: {}, claimed: {} };
}

// A gift for every current member, claimable once each for GUILD_GIFT_DAYS.
function addGuildGift(g: Guild, source: string, label: string, rewards: MailRewards, now: number): GuildGift {
  const p = progressOf(g);
  const seq = p.giftSeq + 1;
  const gift: GuildGift = {
    id: `gift_${seq}`, source: source, label: label, at: now, expiresAt: now + GUILD_GIFT_DAYS * 86400, rewards: rewards,
    eligible: g.members.map((m) => m.userId), claimedBy: []
  };
  const list = p.gifts.filter((x) => x.expiresAt > now);
  list.unshift(gift);
  while (list.length > GUILD_GIFT_KEEP) list.pop();
  p.gifts = list;
  p.giftSeq = seq;
  saveProgress(g, p);
  return gift;
}

function giftsFor(g: Guild, userId: string, now: number): GuildGift[] {
  return progressOf(g).gifts.filter((x) => x.expiresAt > now && x.eligible.indexOf(userId) >= 0 && x.claimedBy.indexOf(userId) < 0);
}

// The rally size: grows with Guild level, plus one per five levels of the opener's War Pavilion.
function rallyCapacity(g: Guild, opener: KingdomState | null): number {
  let pav = 0;
  if (opener) {
    const b = ((opener.buildings as any).warPavilion as BuildingState | undefined);
    pav = b ? Math.floor((b.level || 0) / 5) : 0;
  }
  return RALLY_BASE_CAPACITY + guildLevel(g) + pav;
}

function citadelUnlocked(g: Guild, level: number): boolean {
  if (level < CITADEL_UNLOCK_FROM) return true;
  return (progressOf(g).citadelClears[String(level - 1)] || 0) > 0;
}

// ---------------------------------------------------------------- United Dynasty
function rallyEligibleNations(nk: nkruntime.Nakama): string[] {
  const objs = nk.storageRead([{ collection: 'remote_config', key: UNITED_CONFIG_KEY, userId: SYSTEM_USER_ID }]);
  if (objs.length && objs[0].value && (objs[0].value as any).eligible) {
    return ((objs[0].value as any).eligible as string[]).filter((n) => !!SIGNATURE_UNITS[n]);
  }
  return DEFAULT_RALLY_ELIGIBLE.slice();
}

function unitedDynastyStatus(nk: nkruntime.Nakama): { enabled: boolean; eligible: string[]; units: any[]; needed: number; bonusPercent: number } {
  const eligible = rallyEligibleNations(nk);
  const units: any[] = [];
  for (const n in SIGNATURE_UNITS) units.push({ nation: n, unit: SIGNATURE_UNITS[n], rallyEligible: eligible.indexOf(n) >= 0 });
  return { enabled: eligible.length >= UNITED_DYNASTY_NATIONS, eligible: eligible, units: units, needed: UNITED_DYNASTY_NATIONS, bonusPercent: UNITED_DYNASTY_BONUS };
}

// The distinct eligible nations among a rally's members (their kingdoms, loaded at departure).
function rallyNations(ks: { [userId: string]: KingdomState }, eligible: string[]): string[] {
  const seen: string[] = [];
  for (const id in ks) {
    const n = ks[id].nation as string;
    if (n && eligible.indexOf(n) >= 0 && seen.indexOf(n) < 0) seen.push(n);
  }
  return seen;
}

// ---------------------------------------------------------------- views
function progressView(nk: nkruntime.Nakama, g: Guild, state: KingdomState, me: GuildMember, now: number): any {
  const p = progressOf(g);
  const level = guildLevelFromXp(p.xp);
  const fest = currentFest(g, now);
  const mine = fest.byMember[state.userId] || 0;
  const mineGifts = giftsFor(g, state.userId, now);
  const officer = me.role === 'leader' || me.role === 'officer';
  const opener = state;
  return {
    level: level,
    maxLevel: GUILD_MAX_LEVEL,
    xp: p.xp,
    levelXp: GUILD_LEVEL_XP[level],
    nextXp: level < GUILD_MAX_LEVEL ? GUILD_LEVEL_XP[level + 1] : 0,
    rallyCapacity: rallyCapacity(g, opener),
    myRank: memberRank(g, me),
    myRankName: RANK_NAMES[memberRank(g, me)],
    canSetRanks: officer,
    ranks: g.members.map((m) => ({ userId: m.userId, name: m.name, rank: memberRank(g, m), rankName: RANK_NAMES[memberRank(g, m)] })),
    rankPerms: [1, 2, 3].map((r) => ({ rank: r, name: RANK_NAMES[r], perms: RANK_PERMS[r] })),
    emblem: p.emblem,
    canEditEmblem: can(me, 'edit'),
    emblemOptions: {
      shapes: EMBLEM_SHAPES,
      colors: EMBLEM_COLORS,
      symbols: EMBLEM_SYMBOLS.map((s) => ({ id: s.id, name: s.name, level: s.level, unlocked: level >= s.level }))
    },
    gifts: mineGifts.map((x) => ({ id: x.id, source: x.source, label: x.label, at: x.at, expiresAt: x.expiresAt, rewardsText: rewardsText(x.rewards) })),
    giftsWaiting: mineGifts.length,
    fest: {
      week: fest.week,
      endsAt: FEST_EPOCH + (fest.week + 1) * FEST_WEEK_SEC,
      points: fest.points,
      myPoints: mine,
      pointsPer: FEST_POINTS,
      tiers: FEST_TIERS.map((t, i) => {
        const claimed = (fest.claimed[String(i)] || []).indexOf(state.userId) >= 0;
        return { tier: i, points: t.points, rewardsText: rewardsText(t.rewards), reached: fest.points >= t.points, claimed: claimed, canClaim: fest.points >= t.points && mine > 0 && !claimed };
      }),
      top: Object.keys(fest.byMember).map((id) => ({ userId: id, name: (memberOf(g, id) || { name: '' } as any).name, points: fest.byMember[id] }))
        .filter((x) => !!x.name).sort((a, b) => b.points - a.points).slice(0, 10)
    },
    citadel: CITADELS.map((d) => ({ id: d.id, label: d.label, level: d.level, clears: p.citadelClears[String(d.level)] || 0, unlocked: citadelUnlocked(g, d.level) })),
    unitedDynasty: unitedDynastyStatus(nk)
  };
}

// ---------------------------------------------------------------- RPCs
function withProgress(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: (state: KingdomState, g: Guild, me: GuildMember, req: any, now: number) => any): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const result = act(state, g, me, req, now) || {};
  logRequest(state, req.requestId, 'guild_progress', result);
  commitGuild(nk, g, [state]);
  result.progress = progressView(nk, g, state, me, now);
  return guildRespond(state, g, now, result);
}

const rpcGuildProgress: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  return respond(state, { progress: progressView(nk, g, state, me, now), guild: guildSummary(g) });
};

const rpcGuildSetRank: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withProgress(ctx, nk, payload, (state, g, me, req, now) => {
    if (me.role !== 'leader' && me.role !== 'officer') throw new Error('Only the Leader and Officers can set ranks.');
    const other = memberOf(g, String(req.userId || ''));
    if (!other || other.userId === me.userId) throw new Error('Choose another member of your Guild.');
    if (other.role !== 'member') throw new Error('Officers are R4 and the Leader is R5. Change their role instead.');
    const rank = Math.floor(Number(req.rank));
    if (!(rank >= 1 && rank <= 3)) throw new Error('Members are R1, R2 or R3.');
    g.members = g.members.map((m) => (m.userId === other.userId ? shallowWith(m, { rank: rank }) : m));
    addGuildLog(g, { at: now, userId: other.userId, name: other.name, kind: 'rank', text: `${other.name} is now ${RANK_NAMES[rank]} (by ${me.name}).`, points: 0 });
    return { userId: other.userId, rank: rank };
  });
};

const rpcGuildEmblemSet: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withProgress(ctx, nk, payload, (state, g, me, req, now) => {
    requirePerm(me, 'edit', 'change the emblem');
    const shape = String(req.shape || '');
    const color = String(req.color || '');
    const symbol = String(req.symbol || '');
    if (EMBLEM_SHAPES.indexOf(shape) < 0) throw new Error('Choose a shield, banner or round emblem.');
    if (EMBLEM_COLORS.indexOf(color) < 0) throw new Error('Choose one of the emblem colours.');
    const s = EMBLEM_SYMBOLS.filter((x) => x.id === symbol)[0];
    if (!s) throw new Error('Choose one of the emblem symbols.');
    const level = guildLevel(g);
    if (level < s.level) throw new Error(`The ${s.name} symbol unlocks at Guild level ${s.level}.`);
    const p = progressOf(g);
    p.emblem = { shape: shape, color: color, symbol: symbol };
    saveProgress(g, p);
    addSystemChat(g, `${me.name} changed the Guild emblem.`, now);
    return { emblem: p.emblem };
  });
};

const rpcGuildGiftClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withProgress(ctx, nk, payload, (state, g, me, req, now) => {
    const want = String(req.giftId || 'all');
    const list = giftsFor(g, state.userId, now).filter((x) => want === 'all' || x.id === want);
    if (list.length === 0) {
      const any = progressOf(g).gifts.filter((x) => x.id === want)[0];
      if (any && any.claimedBy.indexOf(state.userId) >= 0) throw new Error('You already opened that gift.');
      if (any && any.eligible.indexOf(state.userId) < 0) throw new Error('That gift arrived before you joined.');
      throw new Error(want === 'all' ? 'No gifts are waiting.' : 'That gift has expired.');
    }
    const p = progressOf(g);
    const ids = list.map((x) => x.id);
    p.gifts = p.gifts.map((x) => {
      if (ids.indexOf(x.id) < 0) return x;
      const by = x.claimedBy.slice();
      by.push(state.userId);
      return shallowWith(x, { claimedBy: by });
    });
    saveProgress(g, p);
    const total: any = { resources: {}, items: {} };
    for (let i = 0; i < list.length; i++) {
      grantRewards(state, list[i].rewards, 'guild_gift');
      const r = list[i].rewards;
      for (const k in r.resources || {}) total.resources[k] = (total.resources[k] || 0) + r.resources![k];
      for (const k in r.items || {}) total.items[k] = (total.items[k] || 0) + r.items![k];
    }
    return { opened: ids, granted: total, grantedText: rewardsText(total) };
  });
};

const rpcGuildFestClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withProgress(ctx, nk, payload, (state, g, me, req, now) => {
    const tier = Math.floor(Number(req.tier));
    const t = FEST_TIERS[tier];
    if (!t) throw new Error('Choose a Guild Fest tier.');
    const f = currentFest(g, now);
    if (f.points < t.points) throw new Error(`The Guild needs ${t.points} Fest points this week (it has ${f.points}).`);
    if (!(f.byMember[state.userId] > 0)) throw new Error('Earn at least one Fest point this week to share the rewards.');
    const claimed = f.claimed[String(tier)] || [];
    if (claimed.indexOf(state.userId) >= 0) throw new Error('You already claimed that tier this week.');
    const c: { [k: string]: string[] } = {};
    for (const k in f.claimed) c[k] = f.claimed[k];
    c[String(tier)] = claimed.concat([state.userId]);
    const p = progressOf(g);
    p.fest = { week: f.week, points: f.points, byMember: f.byMember, claimed: c };
    saveProgress(g, p);
    grantRewards(state, t.rewards, 'guild_fest');
    return { tier: tier, granted: t.rewards, grantedText: rewardsText(t.rewards) };
  });
};

// Local development only: add Guild XP or Fest points, move the Fest to another week, or set the
// rally-eligible nations (remote config) for United Dynasty tests.
const rpcDevGuildProgress: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  if (req.eligible) {
    if (req.eligible === 'default') nk.storageDelete([{ collection: 'remote_config', key: UNITED_CONFIG_KEY, userId: SYSTEM_USER_ID }]);
    else nk.storageWrite([{ collection: 'remote_config', key: UNITED_CONFIG_KEY, userId: SYSTEM_USER_ID, value: { eligible: req.eligible }, permissionRead: 0, permissionWrite: 0 }]);
    return JSON.stringify({ unitedDynasty: unitedDynastyStatus(nk) });
  }
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  if (req.xp) addGuildXp(g, Number(req.xp), now);
  if (req.festPoints) addFestPoints(g, String(req.userId || state.userId), Number(req.festPoints), now);
  if (req.festWeekBack) {
    const p = progressOf(g);
    p.fest = shallowWith(p.fest, { week: p.fest.week - Number(req.festWeekBack) });
    saveProgress(g, p);
  }
  if (req.clear) {
    const p = progressOf(g);
    const clears: { [k: string]: number } = {};
    for (const k in p.citadelClears) clears[k] = p.citadelClears[k];
    clears[String(req.clear)] = (clears[String(req.clear)] || 0) + 1;
    p.citadelClears = clears;
    saveProgress(g, p);
  }
  if (req.nation) {
    // Test only: play a nation that is not open yet, to check a three-nation rally.
    state.nation = String(req.nation) as NationId;
    saveKingdom(nk, state.userId, state);
    return JSON.stringify({ nation: state.nation });
  }
  if (req.gift) addGuildGift(g, 'purchase', String(req.gift), { resources: { gems: 10 }, items: { item_speedup_15m: 1 } }, now);
  commitGuild(nk, g, []);
  return JSON.stringify({ progress: progressView(nk, g, state, me, now) });
};
