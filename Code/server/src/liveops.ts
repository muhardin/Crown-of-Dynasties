// Package 32: live-ops engine.
//
// * Seasons of 28 days (UTC+7 days, like daily quests), each with a name and four weekly chapters.
//   Ops can move or rename the season in remote config (`liveops_season`) with no app update.
// * Battle Pass: 30 tiers of 200 XP. XP comes from daily quests (2 XP per activity point) and the
//   week's chapter challenges. The free track is open to everyone; the premium track opens when the
//   player owns this season's pass (shop offer `battle_pass_s1`, closed until the economy review).
// * Weekly rotating events: each week of the season is a chapter with three challenges measured
//   from the player's lifetime stats (build, train, gather, hunt, battle, help, forge, quest).
//   Clearing all four chapters pays the season finale.
// * Remote config: GMs read and write a short list of keys (`gm_config_get` / `gm_config_set`),
//   every change audited; clients read the safe parts through `liveops_config`.
// * Offer A/B tests: players are bucketed by a hash of their id; the shop reports the variant,
//   exposures are counted once per player and store purchases count as conversions.
// * Economy dashboard (`gm_economy_dashboard`): players, 24-hour actives, Gem and resource sources
//   and sinks summed across kingdoms, ledger drift, revenue, ARPDAU, payer mix, pass and A/B results.

const SEASON_DAYS = 28;
const SEASON_ANCHOR_DAY = 20787; // dailyDayOf of 2026-11-30 (a Monday, UTC+7): season 1
const SEASON_NAMES = ['The Shattered Crown', 'Spice Winds', 'Iron Monsoon', 'Jade Mandate'];
const PASS_TIERS = 30;
const PASS_XP_PER_TIER = 200;
const PASS_XP_PER_POINT = 2;
const WEEK_CHALLENGE_XP = 300;
const LIVEOPS_CONFIG_KEYS = ['liveops_season', 'ab_tests', 'united_dynasty', 'throne_schedule', 'event_calendar', 'siege_legacy_reports'];
const AB_COUNTERS = 'ab_counters';

interface SeasonDef { id: string; name: string; startDay: number; days: number }
interface ChallengeDef { id: string; title: string; key: string; target: number }
interface ChapterDef { title: string; story: string; challenges: ChallengeDef[] }
interface PassReward { food?: number; timber?: number; gold?: number; gems?: number; items?: { [id: string]: number }; cosmetic?: string }
interface PassState { season: string; xp: number; premium: boolean; free: number[]; paid: number[]; week: number; base: { [key: string]: number }; done: string[]; chapters: number[]; finale: boolean }
interface AbTest { id: string; variants: string[]; active: boolean; note?: string }

const WEEKLY_CHAPTERS: ChapterDef[] = [
  { title: 'The Gathering Storm', story: 'Rebels mass beyond the border. Fill the granaries and drill the levies.', challenges: [
    { id: 'gather', title: 'Gather 20,000 resources', key: 'gather', target: 20000 },
    { id: 'train', title: 'Train 300 troops', key: 'train', target: 300 },
    { id: 'quest', title: 'Complete 10 daily quests', key: 'quest', target: 10 }] },
  { title: 'Fires on the Frontier', story: 'Beasts and raiders test the walls. Answer with steel.', challenges: [
    { id: 'hunt', title: 'Defeat 5 monsters', key: 'hunt', target: 5 },
    { id: 'battle', title: 'Win 5 Siege or Campaign battles', key: 'battle', target: 5 },
    { id: 'build', title: 'Start 5 building upgrades', key: 'build', target: 5 }] },
  { title: 'Banners of the Guild', story: 'No dynasty stands alone. Lend your Guild your hands.', challenges: [
    { id: 'help', title: 'Help Guildmates 20 times', key: 'help', target: 20 },
    { id: 'forge', title: 'Forge 2 pieces of gear', key: 'forge', target: 2 },
    { id: 'gather', title: 'Gather 30,000 resources', key: 'gather', target: 30000 }] },
  { title: 'The Crown Contested', story: 'The Wonder calls. Prove your dynasty worthy of the throne.', challenges: [
    { id: 'battle', title: 'Win 8 Siege or Campaign battles', key: 'battle', target: 8 },
    { id: 'train', title: 'Train 500 troops', key: 'train', target: 500 },
    { id: 'quest', title: 'Complete 12 daily quests', key: 'quest', target: 12 }] }
];

const SEASON_FINALE: PassReward = { gems: 150, items: { item_speedup_15m: 10 } };

const DEFAULT_AB_TESTS: AbTest[] = [
  { id: 'shop_ladder_order', variants: ['control', 'value_first'], active: true, note: 'value_first shows the monthly card before the first-purchase pack.' }
];

function passFreeReward(tier: number): PassReward {
  if (tier % 10 === 0) return { gems: 30, items: { item_speedup_15m: 3 } };
  if (tier % 5 === 0) return { items: { item_speedup_15m: 2 }, gold: 2000 };
  return tier % 2 === 0 ? { timber: 1500 + 100 * tier } : { food: 1500 + 100 * tier };
}

function passPremiumReward(tier: number): PassReward {
  if (tier === 15) return { cosmetic: 'trail_cherry_petals', gems: 50 };
  if (tier === 30) return { cosmetic: 'skin_hero_admiral', gems: 100 };
  if (tier % 5 === 0) return { items: { item_speedup_15m: 4, item_peace_shield_4h: 1 } };
  return { gold: 1000 + 150 * tier, items: { item_speedup_15m: 1 } };
}

function passRewardLine(r: PassReward): string {
  const parts: string[] = [];
  if (r.cosmetic) { const c = cosmeticById(r.cosmetic); parts.push(c ? c.name : r.cosmetic); }
  if (r.gems) parts.push(`${r.gems} Gems`);
  if (r.food) parts.push(`${r.food.toLocaleString()} Food`);
  if (r.timber) parts.push(`${r.timber.toLocaleString()} Timber`);
  if (r.gold) parts.push(`${r.gold.toLocaleString()} Gold`);
  for (const k in r.items || {}) parts.push(`${(r.items as any)[k]} ${k === 'item_speedup_15m' ? 'Speedup (15m)' : k === 'item_peace_shield_4h' ? 'Peace Shield (4h)' : k}`);
  return parts.join(', ');
}

function grantPassReward(state: KingdomState, r: PassReward, source: string, now: number): PassReward {
  if (r.food) state.resources.food += r.food;
  if (r.timber) state.resources.timber += r.timber;
  if (r.gold) state.resources.gold += r.gold;
  if (r.gems) { state.resources.gems += r.gems; econLog(state, 'gems', r.gems, source, now); payGemDebt(state, now); }
  if (r.items) addItems(state, r.items);
  if (r.cosmetic && !ownsCosmetic(state, r.cosmetic)) state.cosmetics = (state.cosmetics || []).concat([r.cosmetic]);
  return r;
}

// ---------------------------------------------------------------- config
function readConfig(nk: nkruntime.Nakama, key: string): any {
  const objs = nk.storageRead([{ collection: 'remote_config', key: key, userId: SYSTEM_USER_ID }]);
  return objs.length ? objs[0].value : null;
}

function currentSeason(nk: nkruntime.Nakama, now: number): SeasonDef {
  const day = dailyDayOf(now);
  const cfg = readConfig(nk, 'liveops_season');
  if (cfg && cfg.id && cfg.startDay && day >= cfg.startDay && day < cfg.startDay + (cfg.days || SEASON_DAYS)) {
    return { id: String(cfg.id), name: String(cfg.name || cfg.id), startDay: Number(cfg.startDay), days: Number(cfg.days || SEASON_DAYS) };
  }
  const n = Math.floor((day - SEASON_ANCHOR_DAY) / SEASON_DAYS);
  return { id: `s${n + 1}`, name: SEASON_NAMES[((n % SEASON_NAMES.length) + SEASON_NAMES.length) % SEASON_NAMES.length], startDay: SEASON_ANCHOR_DAY + n * SEASON_DAYS, days: SEASON_DAYS };
}

function weekOf(season: SeasonDef, now: number): number {
  return Math.min(WEEKLY_CHAPTERS.length - 1, Math.max(0, Math.floor((dailyDayOf(now) - season.startDay) / 7)));
}

function abTests(nk: nkruntime.Nakama): AbTest[] {
  const cfg = readConfig(nk, 'ab_tests');
  return cfg && cfg.tests ? (cfg.tests as AbTest[]) : DEFAULT_AB_TESTS;
}

function abVariant(userId: string, t: AbTest): string {
  return t.variants[hashString(`${t.id}:${userId}`) % t.variants.length];
}

function abAssignments(nk: nkruntime.Nakama, userId: string): { [test: string]: string } {
  const out: { [test: string]: string } = {};
  const tests = abTests(nk);
  for (let i = 0; i < tests.length; i++) if (tests[i].active) out[tests[i].id] = abVariant(userId, tests[i]);
  return out;
}

function abCount(nk: nkruntime.Nakama, testId: string, variant: string, field: 'exposed' | 'converted'): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    const objs = nk.storageRead([{ collection: AB_COUNTERS, key: testId, userId: SYSTEM_USER_ID }]);
    const v: any = objs.length ? JSON.parse(JSON.stringify(objs[0].value)) : {};
    const row = v[variant] || { exposed: 0, converted: 0 };
    row[field] = (row[field] || 0) + 1;
    v[variant] = row;
    try {
      nk.storageWrite([{ collection: AB_COUNTERS, key: testId, userId: SYSTEM_USER_ID, value: v, version: objs.length ? objs[0].version : '*', permissionRead: 0, permissionWrite: 0 }]);
      return;
    } catch (e) {
      // another write won; read again
    }
  }
}

// Records the first exposure of this player to each active test. Mutates state (caller saves).
function abExpose(nk: nkruntime.Nakama, state: KingdomState): { [test: string]: string } {
  const a = abAssignments(nk, state.userId);
  const seen: string[] = ((state as any).abSeen || []).slice();
  for (const t in a) {
    if (seen.indexOf(t) >= 0) continue;
    seen.push(t);
    abCount(nk, t, a[t], 'exposed');
  }
  (state as any).abSeen = seen;
  return a;
}

function abConvert(nk: nkruntime.Nakama, state: KingdomState): void {
  const a = abAssignments(nk, state.userId);
  const conv: string[] = ((state as any).abConverted || []).slice();
  for (const t in a) {
    if (conv.indexOf(t) >= 0) continue;
    conv.push(t);
    abCount(nk, t, a[t], 'converted');
  }
  (state as any).abConverted = conv;
}

// ---------------------------------------------------------------- pass state
function passOf(state: KingdomState, season: SeasonDef, now: number): PassState {
  const cur = (state as any).pass as PassState | undefined;
  const week = weekOf(season, now);
  const stats = (state.daily && state.daily.stats) || {};
  let p: PassState;
  if (!cur || cur.season !== season.id) {
    p = { season: season.id, xp: 0, premium: false, free: [], paid: [], week: week, base: shallowWith(stats, {}), done: [], chapters: [], finale: false };
  } else {
    p = { season: cur.season, xp: cur.xp, premium: cur.premium, free: cur.free.slice(), paid: cur.paid.slice(), week: cur.week, base: cur.base, done: cur.done.slice(), chapters: (cur.chapters || []).slice(), finale: !!cur.finale };
    if (p.week !== week) {
      // A new week: a new chapter, measured from today's lifetime stats.
      p.week = week;
      p.base = shallowWith(stats, {});
      p.done = [];
    }
  }
  // A pass bought this season (grantOffer records the time) opens the premium track.
  const bought = Number((state as any).passBoughtAt || 0);
  if (bought && dailyDayOf(bought) >= season.startDay && dailyDayOf(bought) < season.startDay + season.days) p.premium = true;
  (state as any).pass = p;
  return p;
}

function passTier(xp: number): number {
  return Math.min(PASS_TIERS, Math.floor(xp / PASS_XP_PER_TIER));
}

// Called from daily quest claims: activity points become pass XP.
function passAddXp(nk: nkruntime.Nakama, state: KingdomState, xp: number, now: number): void {
  if (!(xp > 0)) return;
  const p = passOf(state, currentSeason(nk, now), now);
  p.xp = Math.min(PASS_TIERS * PASS_XP_PER_TIER, p.xp + xp);
  (state as any).pass = p;
}

function challengeProgress(state: KingdomState, p: PassState, c: ChallengeDef): number {
  const stats = (state.daily && state.daily.stats) || {};
  return Math.max(0, Math.min(c.target, (stats[c.key] || 0) - (p.base[c.key] || 0)));
}

function passView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const season = currentSeason(nk, now);
  const p = passOf(state, season, now);
  const tier = passTier(p.xp);
  const chapter = WEEKLY_CHAPTERS[p.week];
  const tiers = [];
  for (let t = 1; t <= PASS_TIERS; t++) {
    tiers.push({
      tier: t, xp: t * PASS_XP_PER_TIER, reached: t <= tier,
      free: passRewardLine(passFreeReward(t)), freeClaimed: p.free.indexOf(t) >= 0,
      premium: passRewardLine(passPremiumReward(t)), premiumClaimed: p.paid.indexOf(t) >= 0
    });
  }
  const daysLeft = season.startDay + season.days - dailyDayOf(now);
  return {
    season: { id: season.id, name: season.name, daysLeft: daysLeft, week: p.week + 1, weeks: WEEKLY_CHAPTERS.length },
    xp: p.xp, tier: tier, tiers: tiers, xpPerTier: PASS_XP_PER_TIER, maxTier: PASS_TIERS,
    premium: p.premium,
    premiumOffer: 'battle_pass_s1',
    chapter: {
      title: chapter.title, story: chapter.story, cleared: p.chapters.indexOf(p.week) >= 0,
      challenges: chapter.challenges.map((c) => ({ id: c.id, title: c.title, target: c.target, progress: challengeProgress(state, p, c), xp: WEEK_CHALLENGE_XP, claimed: p.done.indexOf(c.id) >= 0 }))
    },
    chapters: WEEKLY_CHAPTERS.map((c, i) => ({ week: i + 1, title: c.title, cleared: p.chapters.indexOf(i) >= 0, current: i === p.week })),
    finale: { reward: passRewardLine(SEASON_FINALE), canClaim: !p.finale && p.chapters.length >= WEEKLY_CHAPTERS.length, claimed: p.finale },
    howToEarn: `Daily quests give ${PASS_XP_PER_POINT} XP per activity point; each weekly challenge gives ${WEEK_CHALLENGE_XP} XP.`
  };
}

function savePass(nk: nkruntime.Nakama, state: KingdomState, extra: any, now: number): string {
  saveKingdom(nk, state.userId, state);
  return respond(state, shallowWith(extra, { pass: passView(nk, state, now) }));
}

// ---------------------------------------------------------------- RPCs
const rpcPassView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const view = passView(nk, state, now);
  saveKingdom(nk, state.userId, state);
  return respond(state, { pass: view });
};

const rpcPassClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const p = passOf(state, currentSeason(nk, now), now);
  const tier = Math.floor(Number(req.tier));
  const track = String(req.track || 'free');
  if (!(tier >= 1 && tier <= PASS_TIERS)) throw new Error('Unknown pass tier.');
  if (tier > passTier(p.xp)) throw new Error(`Reach tier ${tier} first (${tier * PASS_XP_PER_TIER} XP).`);
  let granted: PassReward;
  if (track === 'premium') {
    if (!p.premium) throw new Error('The premium track needs this season\'s Battle Pass.');
    if (p.paid.indexOf(tier) >= 0) throw new Error('Already claimed.');
    granted = grantPassReward(state, passPremiumReward(tier), 'pass_premium', now);
    p.paid = p.paid.concat([tier]);
  } else {
    if (p.free.indexOf(tier) >= 0) throw new Error('Already claimed.');
    granted = grantPassReward(state, passFreeReward(tier), 'pass_free', now);
    p.free = p.free.concat([tier]);
  }
  (state as any).pass = p;
  return savePass(nk, state, { granted: granted, grantedText: passRewardLine(granted) }, now);
};

const rpcPassChallengeClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const p = passOf(state, currentSeason(nk, now), now);
  const chapter = WEEKLY_CHAPTERS[p.week];
  const c = chapter.challenges.filter((x) => x.id === String(req.challengeId || ''))[0];
  if (!c) throw new Error('That challenge is not in this week\'s chapter.');
  if (p.done.indexOf(c.id) >= 0) throw new Error('Already claimed.');
  if (challengeProgress(state, p, c) < c.target) throw new Error('This challenge is not finished yet.');
  p.done = p.done.concat([c.id]);
  p.xp = Math.min(PASS_TIERS * PASS_XP_PER_TIER, p.xp + WEEK_CHALLENGE_XP);
  let cleared = false;
  if (p.done.length >= chapter.challenges.length && p.chapters.indexOf(p.week) < 0) {
    p.chapters = p.chapters.concat([p.week]);
    cleared = true;
  }
  (state as any).pass = p;
  return savePass(nk, state, { xp: WEEK_CHALLENGE_XP, chapterCleared: cleared }, now);
};

const rpcSeasonFinaleClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const p = passOf(state, currentSeason(nk, now), now);
  if (p.finale) throw new Error('Already claimed.');
  if (p.chapters.length < WEEKLY_CHAPTERS.length) throw new Error('Clear all four chapters of the season first.');
  p.finale = true;
  (state as any).pass = p;
  const granted = grantPassReward(state, SEASON_FINALE, 'season_finale', now);
  return savePass(nk, state, { granted: granted, grantedText: passRewardLine(granted) }, now);
};

// Client-safe config: season, A/B assignments.
const rpcLiveopsConfig: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const s = currentSeason(nk, now);
  return JSON.stringify({ season: { id: s.id, name: s.name, daysLeft: s.startDay + s.days - dailyDayOf(now) }, ab: abAssignments(nk, state.userId) });
};

const rpcGmConfigGet: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  requireGm(ctx, nk);
  const out: any = {};
  for (let i = 0; i < LIVEOPS_CONFIG_KEYS.length; i++) out[LIVEOPS_CONFIG_KEYS[i]] = readConfig(nk, LIVEOPS_CONFIG_KEYS[i]);
  return JSON.stringify({ config: out, keys: LIVEOPS_CONFIG_KEYS, defaults: { ab_tests: { tests: DEFAULT_AB_TESTS }, throne_schedule: THRONE_SCHEDULE, event_calendar: { order: defaultEventOrder() } }, season: currentSeason(nk, nowSeconds()) });
};

function validateConfig(key: string, value: any): string {
  if (value === null) return '';
  if (typeof value !== 'object') return 'The value must be a JSON object, or null to restore the default.';
  if (key === 'liveops_season') {
    if (!value.id || !(Number(value.startDay) > 0)) return 'liveops_season needs id and startDay (a day number, see `season`).';
    if (value.days !== undefined && !(Number(value.days) >= 7 && Number(value.days) <= 90)) return 'days must be 7-90.';
  }
  if (key === 'throne_schedule') return validateThroneSchedule(value);
  if (key === 'siege_legacy_reports') {
    if (typeof value.enabled !== 'boolean') return 'siege_legacy_reports needs enabled (true or false).';
    if (value.enabled && !(Number(value.until) > 0)) return 'siege_legacy_reports needs until (unix seconds) when enabled, so the window always closes.';
    if (value.enabled && Number(value.until) > nowSeconds() + 30 * 86400) return 'until may be at most 30 days ahead.';
  }
  if (key === 'event_calendar') return validateEventCalendar(value);
  if (key === 'ab_tests') {
    if (!value.tests || !value.tests.length) return 'ab_tests needs a tests list.';
    for (let i = 0; i < value.tests.length; i++) {
      const t = value.tests[i];
      if (!t.id || !t.variants || t.variants.length < 2) return `Test ${i + 1} needs an id and at least two variants.`;
    }
  }
  return '';
}

const rpcGmConfigSet: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const reason = gmReason(req);
  const key = String(req.key || '');
  if (LIVEOPS_CONFIG_KEYS.indexOf(key) < 0) throw new Error(`Only these keys can be set here: ${LIVEOPS_CONFIG_KEYS.join(', ')}.`);
  let value = req.value === undefined ? null : req.value;
  const why = validateConfig(key, value);
  if (why) throw new Error(why);
  const now = nowSeconds();
  // The event week changes tomorrow, never halfway through a day.
  if (key === 'event_calendar') value = nextEventCalendar(nk, value ? value.order.map(String) : null, now);
  const before = readConfig(nk, key);
  if (value === null) nk.storageDelete([{ collection: 'remote_config', key: key, userId: SYSTEM_USER_ID }]);
  else nk.storageWrite([{ collection: 'remote_config', key: key, userId: SYSTEM_USER_ID, value: value, permissionRead: 0, permissionWrite: 0 }]);
  opsAudit(nk, 'gm', gm.userId, 'config_set', { key: key, before: before, after: value, reason: reason }, now);
  return JSON.stringify({ key: key, value: value, before: before });
};

const rpcGmEconomyDashboard: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const gm = requireGm(ctx, nk);
  const now = nowSeconds();
  const today = dailyDayOf(now);
  const season = currentSeason(nk, now);
  const sample = castleOwnerSample(nk, 2000);
  const seen: { [id: string]: boolean } = {};
  let players = 0, active = 0, drifting = 0, premium = 0, tierSum = 0, vipSum = 0;
  const gemFlows: { [src: string]: number } = {};
  const resources: { [res: string]: number } = { food: 0, timber: 0, stone: 0, ore: 0, gold: 0, gems: 0 };
  const capped: { [res: string]: number } = { food: 0, timber: 0, stone: 0, ore: 0, gold: 0 };
  const sampled: { [uid: string]: boolean } = {};
  for (let i = 0; i < sample.owners.length && players < 2000; i++) {
    const id = sample.owners[i];
    if (!id || seen[id]) continue;
    seen[id] = true;
    const k = loadKingdom(nk, id);
    if (!k) continue;
    players++;
    sampled[id] = true; // the payer mix counts exactly the sampled kingdoms
    if (now - (k.lastResourceSync || 0) < 86400) active++;
    const r = reconcile(k, 'gems');
    if (r.drift !== 0) drifting++;
    const e = econOf(k);
    for (const key in e.totals) if (key.indexOf('gems:') === 0) gemFlows[key.slice(5)] = (gemFlows[key.slice(5)] || 0) + e.totals[key];
    for (const res in resources) resources[res] += (k.resources as any)[res] || 0;
    const caps = storageCapsOf(k);
    for (const res in capped) if (((k.resources as any)[res] || 0) >= caps[res]) capped[res]++;
    const p = (k as any).pass as PassState | undefined;
    if (p && p.season === season.id) tierSum += passTier(p.xp);
    vipSum += vipLevelOf(k.vipPoints || 0);
  }
  // Revenue from validated purchases.
  const purchases = newestRecords(nk, PURCHASE_COLLECTION, 5000).map((o) => o.value as any).filter((p) => p.status === 'granted');
  const spend: { [uid: string]: number } = {};
  let revenue = 0, revenueToday = 0;
  for (let i = 0; i < purchases.length; i++) {
    const o = offerById(purchases[i].offerId);
    const usd = o ? o.usd : 0;
    revenue += usd;
    if (dailyDayOf(purchases[i].at || 0) === today) revenueToday += usd;
    spend[purchases[i].userId] = (spend[purchases[i].userId] || 0) + usd;
  }
  // Pass owners this season, from the purchase records (every player, not only the sampled ones).
  const owners: { [uid: string]: boolean } = {};
  for (let i = 0; i < purchases.length; i++) {
    const d = dailyDayOf(purchases[i].at || 0);
    if (purchases[i].offerId === 'battle_pass_s1' && d >= season.startDay && d < season.startDay + season.days) owners[purchases[i].userId] = true;
  }
  premium = Object.keys(owners).length;
  const mix = { nonPayer: 0, minnow: 0, dolphin: 0, whale: 0 };
  for (const uid in sampled) {
    const s = spend[uid] || 0;
    if (s <= 0) mix.nonPayer++; else if (s < 5) mix.minnow++; else if (s < 50) mix.dolphin++; else mix.whale++;
  }
  const sources: any[] = [], sinks: any[] = [];
  for (const k in gemFlows) (gemFlows[k] >= 0 ? sources : sinks).push({ source: k, amount: gemFlows[k] });
  sources.sort((a, b) => b.amount - a.amount);
  sinks.sort((a, b) => a.amount - b.amount);
  const ab = abTests(nk).map((t) => {
    const objs = nk.storageRead([{ collection: AB_COUNTERS, key: t.id, userId: SYSTEM_USER_ID }]);
    const v: any = objs.length ? objs[0].value : {};
    return { id: t.id, active: t.active, note: t.note || '', variants: t.variants.map((name) => {
      const row = v[name] || { exposed: 0, converted: 0 };
      return { variant: name, exposed: row.exposed || 0, converted: row.converted || 0, rate: row.exposed ? Math.round((1000 * (row.converted || 0)) / row.exposed) / 10 : 0 };
    }) };
  });
  opsAudit(nk, 'gm', gm.userId, 'economy_dashboard', {}, now);
  return JSON.stringify({
    at: now,
    players: players, active24h: active, sampled: players >= 2000, totalCastles: sample.total, starterLands: starterLandsStatus(nk, readRealmRegistry(nk).doc.open), openKingdom: readRealmRegistry(nk).doc.open,
    gems: { sources: sources, sinks: sinks, playersWithDrift: drifting },
    resources: resources, playersAtCap: capped,
    revenue: { totalUsd: Math.round(revenue * 100) / 100, todayUsd: Math.round(revenueToday * 100) / 100, arpdau: active ? Math.round((revenueToday / active) * 1000) / 1000 : 0, purchases: purchases.length },
    payerMix: mix,
    pass: { season: season.id, name: season.name, premiumOwners: premium, averageTier: players ? Math.round((tierSum / players) * 10) / 10 : 0 },
    vip: { averageLevel: players ? Math.round((vipSum / players) * 10) / 10 : 0 },
    abTests: ab
  });
};

// Dev only: add pass XP, or restart the week's chapter from the current stats.
const rpcDevPass: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const p = passOf(state, currentSeason(nk, now), now);
  if (req.xp) p.xp = Math.max(0, Math.min(PASS_TIERS * PASS_XP_PER_TIER, p.xp + Math.floor(Number(req.xp))));
  if (req.restartWeek) {
    p.base = shallowWith((state.daily && state.daily.stats) || {}, {});
    p.done = [];
  }
  if (req.stats) {
    // bump lifetime stats (e.g. { gather: 20000 }) as if played
    const keys = Object.keys(req.stats);
    for (let i = 0; i < keys.length; i++) trackQuest(state, keys[i], Math.floor(Number(req.stats[keys[i]])));
  }
  (state as any).pass = p;
  saveKingdom(nk, state.userId, state);
  return respond(state, { pass: passView(nk, state, now) });
};
