// Package 23: daily play. Daily quests with an activity chest, long-term achievements, the Royal
// Treasury (offline rewards) and a rotating weekly event calendar.
//
// Progress is counted by trackQuest() from the actions themselves (building, training, marches,
// gathering, hunts, battles, Guild help and donations), so nothing can be claimed without doing it.
// The daily reset is at 00:00 Western Indonesia Time (UTC+7), the launch region's evening players
// get a full day.

const DAILY_TZ_OFFSET_SEC = 7 * 3600;
const DAILY_QUEST_COUNT = 4; // plus the check-in quest
const DAILY_CHEST_TIERS = [20, 60, 100];
const TREASURY_CAP_SEC = 8 * 3600;
const TREASURY_MIN_SEC = 60;

interface DailyReward {
  food?: number;
  timber?: number;
  stone?: number;
  gold?: number;
  gems?: number;
  items?: { [id: string]: number };
}

interface DailyQuestDef {
  id: string;
  key: string;
  title: string;
  target: number;
  points: number;
  reward: DailyReward;
  guild?: boolean;
  screen: string; // where the client sends the player to do it
}

interface DailyState {
  day: number;
  counts: { [key: string]: number };
  claimed: string[];
  chests: number[];
  eventClaimed: boolean;
  stats: { [key: string]: number };
  achievements: { [id: string]: number };
  treasurySince: number;
}

const DAILY_CHECKIN: DailyQuestDef = { id: 'checkin', key: 'checkin', title: 'Check in at your kingdom', target: 1, points: 20, reward: { food: 1000, timber: 1000 }, screen: 'kingdom' };

const DAILY_POOL: DailyQuestDef[] = [
  { id: 'build', key: 'build', title: 'Start a building upgrade', target: 1, points: 20, reward: { timber: 1500 }, screen: 'city' },
  { id: 'train', key: 'train', title: 'Train 50 troops', target: 50, points: 20, reward: { food: 2000 }, screen: 'barracks' },
  { id: 'march', key: 'march', title: 'Send 2 marches out of your castle', target: 2, points: 20, reward: { food: 1500 }, screen: 'kingdom' },
  { id: 'gather', key: 'gather', title: 'Gather 3,000 resources', target: 3000, points: 20, reward: { gold: 500 }, screen: 'kingdom' },
  { id: 'hunt', key: 'hunt', title: 'Defeat a monster on the map', target: 1, points: 20, reward: { gold: 400, items: { bronze_scrap: 5 } }, screen: 'kingdom' },
  { id: 'battle', key: 'battle', title: 'Win a Siege or Campaign battle', target: 1, points: 20, reward: { timber: 1500, items: { item_speedup_15m: 1 } }, screen: 'campaign' },
  { id: 'heal', key: 'heal', title: 'Heal 10 wounded troops', target: 10, points: 20, reward: { food: 1500 }, screen: 'city' },
  { id: 'help', key: 'help', title: 'Help Guildmates 3 times', target: 3, points: 20, reward: { gold: 400 }, guild: true, screen: 'guild' },
  { id: 'donate', key: 'donate', title: 'Donate to your Guild treasury', target: 1, points: 20, reward: { gold: 400 }, guild: true, screen: 'guild' }
];

const DAILY_CHEST_REWARDS: DailyReward[] = [
  { food: 2000, items: { item_speedup_15m: 1 } },
  { timber: 3000, gems: 10, items: { item_speedup_15m: 2 } },
  { gold: 1500, gems: 20, items: { item_speedup_15m: 3, item_food_pack_1k: 1 } }
];

// ----------------------------------------------------------------- events
interface DailyEventDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  boostKey: string; // the daily quest whose reward is doubled
  bonus: DailyQuestDef; // the event's own task, once per day
}

// Monday first. GMs reorder the week with the remote config key `event_calendar` (see eventOrder).
const DAILY_EVENTS: DailyEventDef[] = [
  { id: 'harvest', name: 'Harvest Festival', icon: 'wheat', description: 'The rice is in. Gathering quests pay double today.', boostKey: 'gather',
    bonus: { id: 'event_harvest', key: 'gather', title: 'Festival task: gather 10,000 resources', target: 10000, points: 0, reward: { food: 5000, timber: 3000 }, screen: 'kingdom' } },
  { id: 'drills', name: 'Training Drills', icon: 'swords', description: 'Drill sergeants are in the yard. Training quests pay double today.', boostKey: 'train',
    bonus: { id: 'event_drills', key: 'train', title: 'Drill task: train 200 troops', target: 200, points: 0, reward: { food: 4000, items: { item_speedup_15m: 2 } }, screen: 'barracks' } },
  { id: 'builders', name: "Builders' Guild", icon: 'hammer', description: 'Master masons visit. Building quests pay double today.', boostKey: 'build',
    bonus: { id: 'event_builders', key: 'build', title: 'Mason task: start 3 building upgrades', target: 3, points: 0, reward: { timber: 5000, items: { item_speedup_15m: 2 } }, screen: 'city' } },
  { id: 'hunters', name: "Hunter's Moon", icon: 'bow', description: 'Beasts roam under the full moon. Hunt quests pay double today.', boostKey: 'hunt',
    bonus: { id: 'event_hunters', key: 'hunt', title: 'Moon task: defeat 3 monsters', target: 3, points: 0, reward: { gold: 1500, items: { bronze_scrap: 15 } }, screen: 'kingdom' } },
  { id: 'unity', name: 'Guild Unity Day', icon: 'shield', description: 'Stand together. Guild quests pay double today.', boostKey: 'help',
    bonus: { id: 'event_unity', key: 'help', title: 'Unity task: help Guildmates 10 times', target: 10, points: 0, reward: { gold: 1500, gems: 30 }, screen: 'guild' } },
  { id: 'siege', name: 'Siege Day', icon: 'tower', description: 'The frontier calls. Battle quests pay double today.', boostKey: 'battle',
    bonus: { id: 'event_siege', key: 'battle', title: 'Siege task: win 3 battles', target: 3, points: 0, reward: { timber: 4000, gems: 30 }, screen: 'campaign' } },
  { id: 'market', name: 'Grand Market', icon: 'coin', description: 'Merchants fill the square. The Royal Treasury fills 50% faster today.', boostKey: 'march',
    bonus: { id: 'event_market', key: 'march', title: 'Market task: send 4 marches', target: 4, points: 0, reward: { gold: 2000, items: { item_timber_pack_1k: 2 } }, screen: 'kingdom' } }
];

// ----------------------------------------------------------------- achievements
interface AchievementDef {
  id: string;
  title: string;
  detail: string;
  key: string; // a lifetime stat, or '@castle' for the Castle level
  tiers: number[];
}

const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'castle', title: 'Rising Dynasty', detail: 'Raise your Castle', key: '@castle', tiers: [3, 6, 10] },
  { id: 'builder', title: 'Master Builder', detail: 'Start building upgrades', key: 'build', tiers: [3, 15, 50] },
  { id: 'drill', title: 'Drillmaster', detail: 'Train troops', key: 'train', tiers: [100, 1000, 5000] },
  { id: 'gatherer', title: 'Bountiful Lands', detail: 'Gather resources', key: 'gather', tiers: [5000, 50000, 500000] },
  { id: 'hunter', title: 'Monster Slayer', detail: 'Defeat monsters', key: 'hunt', tiers: [1, 10, 50] },
  { id: 'warlord', title: 'Battle-Hardened', detail: 'Win Siege and Campaign battles', key: 'battle', tiers: [1, 10, 40] },
  { id: 'ally', title: 'Faithful Ally', detail: 'Help Guildmates', key: 'help', tiers: [5, 50, 250] },
  { id: 'smith', title: 'Royal Smith', detail: 'Forge gear', key: 'forge', tiers: [1, 5, 15] },
  { id: 'devoted', title: 'Devoted Ruler', detail: 'Complete daily quests', key: 'quest', tiers: [5, 30, 150] }
];
const ACHIEVEMENT_REWARDS: DailyReward[] = [
  { gems: 20, items: { item_speedup_15m: 1 } },
  { gems: 50, items: { item_speedup_15m: 3 } },
  { gems: 120, items: { item_speedup_15m: 6 } }
];

// ----------------------------------------------------------------- state helpers
function dailyDayOf(now: number): number {
  return Math.floor((now + DAILY_TZ_OFFSET_SEC) / 86400);
}

function dailyOf(state: KingdomState, now: number): DailyState {
  const day = dailyDayOf(now);
  const cur = state.daily;
  if (!cur) {
    state.daily = { day: day, counts: {}, claimed: [], chests: [], eventClaimed: false, stats: {}, achievements: {}, treasurySince: now };
  } else if (cur.day !== day) {
    // A new day: fresh quests, lifetime stats and achievements carry on.
    state.daily = { day: day, counts: {}, claimed: [], chests: [], eventClaimed: false, stats: cur.stats || {}, achievements: cur.achievements || {}, treasurySince: cur.treasurySince || now };
  }
  return state.daily as DailyState;
}

// Called by the gameplay RPCs. Assigns fresh objects: storage-backed objects in the Nakama JS
// runtime do not keep changes made through nested references.
function trackQuest(state: KingdomState, key: string, amount: number): void {
  if (!(amount > 0)) return;
  const d = dailyOf(state, nowSeconds());
  const counts: { [k: string]: number } = {};
  for (const k in d.counts) counts[k] = d.counts[k];
  counts[key] = (counts[key] || 0) + amount;
  const stats: { [k: string]: number } = {};
  for (const k in d.stats) stats[k] = d.stats[k];
  stats[key] = (stats[key] || 0) + amount;
  state.daily = { day: d.day, counts: counts, claimed: d.claimed, chests: d.chests, eventClaimed: d.eventClaimed, stats: stats, achievements: d.achievements, treasurySince: d.treasurySince };
}

function grantDailyReward(state: KingdomState, r: DailyReward, times: number): DailyReward {
  const out: DailyReward = {};
  const keys: ('food' | 'timber' | 'stone' | 'gold' | 'gems')[] = ['food', 'timber', 'stone', 'gold', 'gems'];
  for (let i = 0; i < keys.length; i++) {
    const v = (r[keys[i]] || 0) * times;
    if (v > 0) {
      (state.resources as any)[keys[i]] += v;
      out[keys[i]] = v;
      if (keys[i] === 'gems') econLog(state, 'gems', v, 'daily', nowSeconds()); // package 26 ledger
    }
  }
  if (r.items) {
    const add: { [id: string]: number } = {};
    for (const k in r.items) add[k] = r.items[k] * times;
    addItems(state, add);
    out.items = add;
  }
  return out;
}

// The week's event ids, Monday first. A new order starts the day after a GM sets it, so nobody's
// quests change halfway through a day; `prev` is the order until then.
interface EventCalendar { order: string[]; fromDay: number; prev: string[]; }

function defaultEventOrder(): string[] {
  return DAILY_EVENTS.map((e) => e.id);
}

function eventCalendar(nk: nkruntime.Nakama): EventCalendar {
  const cfg = readConfig(nk, 'event_calendar');
  if (cfg && cfg.order && cfg.order.length === 7) return { order: cfg.order, fromDay: Number(cfg.fromDay) || 0, prev: cfg.prev && cfg.prev.length === 7 ? cfg.prev : defaultEventOrder() };
  return { order: defaultEventOrder(), fromDay: 0, prev: defaultEventOrder() };
}

// What a GM's new order (null = the built-in one) is stored as.
function nextEventCalendar(nk: nkruntime.Nakama, order: string[] | null, now: number): EventCalendar {
  const cur = eventCalendar(nk);
  const today = dailyDayOf(now);
  return { order: order || defaultEventOrder(), fromDay: today + 1, prev: today >= cur.fromDay ? cur.order : cur.prev };
}

function validateEventCalendar(v: any): string {
  const known = defaultEventOrder();
  if (!v.order || v.order.length !== 7) return 'event_calendar needs an order of 7 event ids, Monday first.';
  for (let i = 0; i < 7; i++) if (known.indexOf(String(v.order[i])) < 0) return `Unknown event "${v.order[i]}". Use: ${known.join(', ')}.`;
  return '';
}

function eventOfDay(cal: EventCalendar, day: number): DailyEventDef {
  // Day 0 of the epoch (1970-01-01) was a Thursday; shift so index 0 is Monday.
  const id = (day >= cal.fromDay ? cal.order : cal.prev)[(day + 3) % 7];
  return DAILY_EVENTS.filter((e) => e.id === id)[0] || DAILY_EVENTS[(day + 3) % 7];
}

function questsForToday(cal: EventCalendar, state: KingdomState, day: number): DailyQuestDef[] {
  const inGuild = !!state.guildId;
  const pool = DAILY_POOL.filter((q) => inGuild || !q.guild);
  const picked: DailyQuestDef[] = [];
  let h = hashString(state.userId + ':' + day);
  const left = pool.slice();
  while (picked.length < DAILY_QUEST_COUNT && left.length > 0) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    picked.push(left.splice(h % left.length, 1)[0]);
  }
  // Today's event quest type is always offered.
  const ev = eventOfDay(cal, day);
  if (!picked.some((q) => q.key === ev.boostKey)) {
    const boosted = pool.filter((q) => q.key === ev.boostKey)[0];
    if (boosted) picked[picked.length - 1] = boosted;
  }
  return [DAILY_CHECKIN].concat(picked);
}

function castleLevelOf(state: KingdomState): number {
  return state.buildings && state.buildings.castle ? state.buildings.castle.level : 1;
}

function treasuryView(cal: EventCalendar, state: KingdomState, d: DailyState, now: number) {
  const ev = eventOfDay(cal, d.day);
  const rate = ev.id === 'market' ? 1.5 : 1;
  const lvl = castleLevelOf(state);
  const elapsed = Math.max(0, Math.min(TREASURY_CAP_SEC, now - d.treasurySince));
  const hours = elapsed / 3600;
  return {
    since: d.treasurySince,
    elapsedSec: elapsed,
    capSec: TREASURY_CAP_SEC,
    full: elapsed >= TREASURY_CAP_SEC,
    canClaim: elapsed >= TREASURY_MIN_SEC,
    perHour: { food: Math.floor(300 * lvl * rate), timber: Math.floor(250 * lvl * rate), gold: Math.floor(60 * lvl * rate) },
    pending: { food: Math.floor(300 * lvl * rate * hours), timber: Math.floor(250 * lvl * rate * hours), gold: Math.floor(60 * lvl * rate * hours) },
    pendingText: rewardText({ food: Math.floor(300 * lvl * rate * hours), timber: Math.floor(250 * lvl * rate * hours), gold: Math.floor(60 * lvl * rate * hours) }),
    boosted: rate > 1
  };
}

function statValue(state: KingdomState, d: DailyState, key: string): number {
  if (key === '@castle') return castleLevelOf(state);
  return d.stats[key] || 0;
}

function dailyView(nk: nkruntime.Nakama, state: KingdomState, now: number) {
  const cal = eventCalendar(nk);
  const d = dailyOf(state, now);
  const ev = eventOfDay(cal, d.day);
  const quests = questsForToday(cal, state, d.day).map((q) => {
    const progress = Math.min(q.target, d.counts[q.key] || 0);
    const doubled = q.key === ev.boostKey;
    return {
      id: q.id, title: q.title, target: q.target, progress: progress, points: q.points, screen: q.screen,
      reward: doubled ? scaleReward(q.reward, 2) : q.reward, rewardText: rewardText(doubled ? scaleReward(q.reward, 2) : q.reward), boosted: doubled,
      done: progress >= q.target, claimed: d.claimed.indexOf(q.id) >= 0
    };
  });
  let points = 0;
  for (let i = 0; i < quests.length; i++) if (quests[i].claimed) points += quests[i].points;
  const bonusProgress = Math.min(ev.bonus.target, d.counts[ev.bonus.key] || 0);
  const calendar = [];
  for (let i = 0; i < 7; i++) {
    const e = eventOfDay(cal, d.day + i);
    calendar.push({ id: e.id, name: e.name, icon: e.icon, description: e.description, startsAt: (d.day + i) * 86400 - DAILY_TZ_OFFSET_SEC, today: i === 0 });
  }
  const achievements = ACHIEVEMENTS.map((a) => {
    const claimedTier = d.achievements[a.id] || 0;
    const value = statValue(state, d, a.key);
    const next = claimedTier < a.tiers.length ? a.tiers[claimedTier] : a.tiers[a.tiers.length - 1];
    return {
      id: a.id, title: a.title, detail: a.detail, value: value, tier: claimedTier, tiers: a.tiers.length, target: next,
      canClaim: claimedTier < a.tiers.length && value >= next,
      reward: claimedTier < a.tiers.length ? ACHIEVEMENT_REWARDS[claimedTier] : null,
      rewardText: claimedTier < a.tiers.length ? rewardText(ACHIEVEMENT_REWARDS[claimedTier]) : ''
    };
  });
  return {
    day: d.day,
    resetAt: (d.day + 1) * 86400 - DAILY_TZ_OFFSET_SEC,
    quests: quests,
    points: points,
    chests: DAILY_CHEST_TIERS.map((t, i) => ({ tier: i, points: t, reward: DAILY_CHEST_REWARDS[i], rewardText: rewardText(DAILY_CHEST_REWARDS[i]), claimed: d.chests.indexOf(i) >= 0, canClaim: points >= t && d.chests.indexOf(i) < 0 })),
    event: {
      id: ev.id, name: ev.name, icon: ev.icon, description: ev.description,
      bonus: { id: ev.bonus.id, title: ev.bonus.title, target: ev.bonus.target, progress: bonusProgress, reward: ev.bonus.reward, rewardText: rewardText(ev.bonus.reward), screen: ev.bonus.screen, done: bonusProgress >= ev.bonus.target, claimed: d.eventClaimed }
    },
    calendar: calendar,
    achievements: achievements,
    treasury: treasuryView(cal, state, d, now),
    claimable: quests.filter((q) => q.done && !q.claimed).length
      + (bonusProgress >= ev.bonus.target && !d.eventClaimed ? 1 : 0)
      + achievements.filter((a) => a.canClaim).length
  };
}

// Plain text for the client ("+1,500 Timber · 2× Speedup (15m)"); Unity's JsonUtility cannot read maps.
function rewardText(r: DailyReward | null): string {
  if (!r) return '';
  const parts: string[] = [];
  const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (r.food) parts.push(`+${fmt(r.food)} Food`);
  if (r.timber) parts.push(`+${fmt(r.timber)} Timber`);
  if (r.stone) parts.push(`+${fmt(r.stone)} Stone`);
  if (r.gold) parts.push(`+${fmt(r.gold)} Gold`);
  if (r.gems) parts.push(`+${fmt(r.gems)} Gems`);
  if (r.items) for (const k in r.items) {
    const def = INVENTORY_DEFS.filter((d) => d.id === k)[0];
    if (r.items[k] > 0) parts.push(`${r.items[k]}× ${def ? def.name : k}`);
  }
  return parts.join(' · ');
}

function scaleReward(r: DailyReward, times: number): DailyReward {
  const out: DailyReward = {};
  if (r.food) out.food = r.food * times;
  if (r.timber) out.timber = r.timber * times;
  if (r.stone) out.stone = r.stone * times;
  if (r.gold) out.gold = r.gold * times;
  if (r.gems) out.gems = r.gems * times;
  if (r.items) {
    const it: { [id: string]: number } = {};
    for (const k in r.items) it[k] = r.items[k] * times;
    out.items = it;
  }
  return out;
}

function saveDaily(nk: nkruntime.Nakama, state: KingdomState, granted: any, now: number): string {
  saveKingdom(nk, state.userId, state);
  return respond(state, { granted: granted, grantedText: rewardText(granted), daily: dailyView(nk, state, now) });
}

// ----------------------------------------------------------------- RPCs
const rpcDailyView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const d = dailyOf(state, now);
  if (!d.counts['checkin']) trackQuest(state, 'checkin', 1);
  saveKingdom(nk, state.userId, state);
  return respond(state, { daily: dailyView(nk, state, now) });
};

const rpcDailyClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const d = dailyOf(state, now);
  const id = String(req.questId || '');
  const cal = eventCalendar(nk);
  const ev = eventOfDay(cal, d.day);
  if (id === ev.bonus.id) {
    if (d.eventClaimed) throw new Error('You already claimed today\'s event reward.');
    if ((d.counts[ev.bonus.key] || 0) < ev.bonus.target) throw new Error('The event task is not finished yet.');
    const granted = grantDailyReward(state, ev.bonus.reward, 1);
    state.daily = { day: d.day, counts: d.counts, claimed: d.claimed, chests: d.chests, eventClaimed: true, stats: d.stats, achievements: d.achievements, treasurySince: d.treasurySince };
    return saveDaily(nk, state, granted, now);
  }
  const q = questsForToday(cal, state, d.day).filter((x) => x.id === id)[0];
  if (!q) throw new Error('That quest is not on today\'s list.');
  if (d.claimed.indexOf(id) >= 0) throw new Error('You already claimed this quest.');
  if ((d.counts[q.key] || 0) < q.target) throw new Error('This quest is not finished yet.');
  const granted = grantDailyReward(state, q.reward, q.key === ev.boostKey ? 2 : 1);
  state.daily = { day: d.day, counts: d.counts, claimed: d.claimed.concat([id]), chests: d.chests, eventClaimed: d.eventClaimed, stats: d.stats, achievements: d.achievements, treasurySince: d.treasurySince };
  trackQuest(state, 'quest', 1);
  passAddXp(nk, state, q.points * PASS_XP_PER_POINT, now); // package 32: Battle Pass XP
  return saveDaily(nk, state, granted, now);
};

const rpcDailyChest: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const d = dailyOf(state, now);
  const tier = Math.floor(Number(req.tier));
  if (!(tier >= 0 && tier < DAILY_CHEST_TIERS.length)) throw new Error('Unknown chest.');
  if (d.chests.indexOf(tier) >= 0) throw new Error('You already opened this chest today.');
  const points = dailyView(nk, state, now).points;
  if (points < DAILY_CHEST_TIERS[tier]) throw new Error(`Earn ${DAILY_CHEST_TIERS[tier]} activity points to open this chest.`);
  const granted = grantDailyReward(state, DAILY_CHEST_REWARDS[tier], 1);
  const cur = state.daily as DailyState;
  state.daily = { day: cur.day, counts: cur.counts, claimed: cur.claimed, chests: cur.chests.concat([tier]), eventClaimed: cur.eventClaimed, stats: cur.stats, achievements: cur.achievements, treasurySince: cur.treasurySince };
  return saveDaily(nk, state, granted, now);
};

const rpcAchievementClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const d = dailyOf(state, now);
  const a = ACHIEVEMENTS.filter((x) => x.id === String(req.achievementId || ''))[0];
  if (!a) throw new Error('Unknown achievement.');
  const tier = d.achievements[a.id] || 0;
  if (tier >= a.tiers.length) throw new Error('You already earned every tier of this achievement.');
  if (statValue(state, d, a.key) < a.tiers[tier]) throw new Error('Not reached yet.');
  const granted = grantDailyReward(state, ACHIEVEMENT_REWARDS[tier], 1);
  const ach: { [id: string]: number } = {};
  for (const k in d.achievements) ach[k] = d.achievements[k];
  ach[a.id] = tier + 1;
  state.daily = { day: d.day, counts: d.counts, claimed: d.claimed, chests: d.chests, eventClaimed: d.eventClaimed, stats: d.stats, achievements: ach, treasurySince: d.treasurySince };
  state.might += 50 * (tier + 1);
  return saveDaily(nk, state, granted, now);
};

const rpcTreasuryClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const d = dailyOf(state, now);
  const cal = eventCalendar(nk);
  const t = treasuryView(cal, state, d, now);
  if (!t.canClaim) throw new Error('The Royal Treasury is still empty. Come back in a minute.');
  const granted = grantDailyReward(state, t.pending, 1);
  state.daily = { day: d.day, counts: d.counts, claimed: d.claimed, chests: d.chests, eventClaimed: d.eventClaimed, stats: d.stats, achievements: d.achievements, treasurySince: now };
  return saveDaily(nk, state, granted, now);
};

// Local development only: move the treasury clock and the daily counters for the e2e suite.
const rpcDevDaily: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const d = dailyOf(state, now);
  if (req.treasuryAgoSec) {
    state.daily = { day: d.day, counts: d.counts, claimed: d.claimed, chests: d.chests, eventClaimed: d.eventClaimed, stats: d.stats, achievements: d.achievements, treasurySince: now - Math.floor(Number(req.treasuryAgoSec)) };
  }
  if (req.track && typeof req.track === 'object') for (const k in req.track) trackQuest(state, k, Math.floor(Number(req.track[k]) || 0));
  saveKingdom(nk, state.userId, state);
  return respond(state, { daily: dailyView(nk, state, now) });
};
