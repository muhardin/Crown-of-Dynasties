// Package 47: Guild Credits and the Guild Shop.
//
// Members earn Guild Credits for contributions: each Help given, a donation, marching in a Citadel
// rally, and a Citadel win. Each contribution counts once (keyed by what it was), and a member earns
// at most GC_DAILY_CAP a day; anything past the cap is recorded as capped. Credits are kept on the
// Guild record beside the member's Fest points, so they are written in the same commit as the
// contribution itself. Leaving the Guild leaves its credits behind, as the shop screen says.
//
// The Guild Shop sells earnable items with a weekly limit per member. Redemption is idempotent by
// requestId and every redemption is kept in the member's history.

const GC_DAILY_CAP = 200;
const GC_HISTORY_KEEP = 30;
const GC_KEYS_KEEP = 200;
const GC_RATES = { help: 5, donate_per_1000: 1, donate_max: 10, rally_join: 20, citadel_win: 50 };

interface GcMember {
  balance: number;
  earned: number;
  day: number;
  today: number;
  capped: number;
  keys: string[];
  week: number;
  bought: { [itemId: string]: number };
  history: { at: number; kind: string; delta: number; text: string; balance: number }[];
}

interface GuildShopItem {
  id: string;
  name: string;
  price: number;
  weekly: number;
  grants: { items?: { [id: string]: number }; shards?: { heroId: string; count: number } };
  note: string;
  bannerHero?: boolean; // the featured banner Legendary: its earnable counter (package 33)
}

const GUILD_SHOP_ITEMS: GuildShopItem[] = [
  { id: 'gs_speedup', name: 'Speedup (15m)', price: 20, weekly: 10, grants: { items: { item_speedup_15m: 1 } }, note: 'Also from quests and chests.' },
  { id: 'gs_shield', name: 'Peace Shield (4h)', price: 120, weekly: 1, grants: { items: { item_peace_shield_4h: 1 } }, note: 'Also from events.' },
  { id: 'gs_scrap', name: 'Bronze Scrap x5', price: 30, weekly: 5, grants: { items: { bronze_scrap: 5 } }, note: 'Forge material.' },
  { id: 'gs_scroll', name: 'Banner Scroll', price: 60, weekly: 3, grants: { items: { item_banner_scroll: 1 } }, note: 'One draw on the Hero Banner.' },
  { id: 'gs_shard_raden_patah', name: 'Raden Patah shard', price: 40, weekly: 5, grants: { shards: { heroId: 'id_raden_patah', count: 1 } }, note: 'Guild hero (Indonesia).' },
  { id: 'gs_shard_mat_kilau', name: 'Mat Kilau shard', price: 40, weekly: 5, grants: { shards: { heroId: 'my_mat_kilau', count: 1 } }, note: 'Guild hero (Malaysia).' },
  { id: 'gs_shard_barbarossa', name: 'Barbarossa shard', price: 40, weekly: 5, grants: { shards: { heroId: 'de_barbarossa', count: 1 } }, note: 'Guild hero (Germany).' },
  { id: 'gs_shard_featured', name: 'Featured Legendary shard', price: 150, weekly: 2, grants: {}, note: 'The Hero Banner\'s featured Legendary, earned without draws.', bannerHero: true }
];

function gcWeek(now: number): number {
  return Math.floor((now + DAILY_TZ_OFFSET_SEC - 4 * 86400) / (7 * 86400)); // weeks start Monday 00:00 (UTC+7)
}

function gcBook(g: Guild): { [userId: string]: GcMember } {
  return ((g as any).credits && (g as any).credits.byMember) || {};
}

function gcMember(g: Guild, userId: string, now: number): GcMember {
  const m = gcBook(g)[userId];
  const day = dailyDayOf(now);
  const week = gcWeek(now);
  const base: GcMember = m || { balance: 0, earned: 0, day: day, today: 0, capped: 0, keys: [], week: week, bought: {}, history: [] };
  return {
    balance: base.balance, earned: base.earned,
    day: day, today: base.day === day ? base.today : 0, capped: base.day === day ? base.capped : 0,
    keys: base.keys || [], week: week, bought: base.week === week ? (base.bought || {}) : {}, history: base.history || []
  };
}

function gcSave(g: Guild, userId: string, m: GcMember): void {
  const by: { [id: string]: GcMember } = {};
  const cur = gcBook(g);
  for (const k in cur) by[k] = cur[k];
  by[userId] = m;
  (g as any).credits = { byMember: by };
}

// Awards credits for one contribution. `key` names the contribution; the same key never pays twice.
// Returns the credits actually added (0 when already counted or over today's cap).
function awardGuildCredits(g: Guild | null, userId: string, kind: string, key: string, amount: number, now: number): number {
  if (!g || amount <= 0 || !memberOf(g, userId)) return 0;
  const m = gcMember(g, userId, now);
  if (m.keys.indexOf(key) >= 0) return 0;
  const room = Math.max(0, GC_DAILY_CAP - m.today);
  const add = Math.min(room, Math.floor(amount));
  const keys = m.keys.concat([key]);
  while (keys.length > GC_KEYS_KEEP) keys.shift();
  const history = m.history.slice();
  if (add > 0) history.unshift({ at: now, kind: kind, delta: add, text: GC_LABELS[kind] || kind, balance: m.balance + add });
  while (history.length > GC_HISTORY_KEEP) history.pop();
  gcSave(g, userId, {
    balance: m.balance + add, earned: m.earned + add, day: m.day, today: m.today + add, capped: m.capped + (amount - add),
    keys: keys, week: m.week, bought: m.bought, history: history
  });
  return add;
}

const GC_LABELS: { [k: string]: string } = { help: 'Helped a Guildmate', donate: 'Donated to the treasury', rally_join: 'Marched in a Citadel rally', citadel_win: 'Citadel victory' };

function donationCredits(amount: number): number {
  return Math.min(GC_RATES.donate_max, Math.max(1, Math.floor(amount / 1000) * GC_RATES.donate_per_1000));
}

function shopItemFor(nk: nkruntime.Nakama, it: GuildShopItem, now: number): { shardHero: string; available: boolean; reason: string } {
  if (!it.bannerHero) return { shardHero: it.grants.shards ? it.grants.shards.heroId : '', available: true, reason: '' };
  const b = currentBanner(now);
  if (!bannerOpen(nk)) return { shardHero: b.featured, available: false, reason: 'Opens with the Hero Banner, after its review.' };
  return { shardHero: b.featured, available: true, reason: '' };
}

function guildShopView(nk: nkruntime.Nakama, g: Guild, userId: string, now: number): any {
  const m = gcMember(g, userId, now);
  return {
    balance: m.balance, earned: m.earned, today: m.today, dailyCap: GC_DAILY_CAP, cappedToday: m.capped,
    rates: GC_RATES, resetsAt: (gcWeek(now) + 1) * 7 * 86400 + 4 * 86400 - DAILY_TZ_OFFSET_SEC,
    items: GUILD_SHOP_ITEMS.map((it) => {
      const s = shopItemFor(nk, it, now);
      const def = s.shardHero ? heroDef(s.shardHero) : null;
      return {
        id: it.id, name: it.bannerHero && def ? `${def.name} shard (featured Legendary)` : it.name, price: it.price, weekly: it.weekly,
        boughtThisWeek: m.bought[it.id] || 0, note: it.note, available: s.available, reason: s.reason, heroId: s.shardHero
      };
    }),
    history: m.history,
    rules: [
      `Help ${GC_RATES.help} · donation 1 per 1,000 (up to ${GC_RATES.donate_max}) · rally march ${GC_RATES.rally_join} · Citadel win ${GC_RATES.citadel_win}.`,
      `Up to ${GC_DAILY_CAP} credits a day. Each contribution counts once.`,
      'Credits belong to this Guild: leaving it leaves them behind.'
    ]
  };
}

const rpcGuildShopView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const { g } = requireGuild(nk, state);
  return respond(state, { guildShop: guildShopView(nk, g, state.userId, now) });
};

const rpcGuildShopBuy: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) {
    const g0 = guildOf(nk, state);
    const r = JSON.parse(logged.result);
    return respond(state, shallowWith(r, { replayed: true, guildShop: g0 ? guildShopView(nk, g0, state.userId, nowSeconds()) : null }));
  }
  if (!req.requestId) throw new Error('Missing requestId.');
  const now = nowSeconds();
  const { g } = requireGuild(nk, state);
  const it = GUILD_SHOP_ITEMS.filter((x) => x.id === String(req.itemId || ''))[0];
  if (!it) throw new Error('That is not in the Guild Shop.');
  const s = shopItemFor(nk, it, now);
  if (!s.available) throw new Error(s.reason);
  const m = gcMember(g, state.userId, now);
  if ((m.bought[it.id] || 0) >= it.weekly) throw new Error(`You can buy ${it.weekly} of these a week.`);
  if (m.balance < it.price) throw new Error(`That costs ${it.price} Guild Credits; you have ${m.balance}.`);
  const granted: { [id: string]: number } = {};
  if (it.grants.items) for (const k in it.grants.items) granted[k] = it.grants.items[k];
  if (s.shardHero) granted[shardKey(s.shardHero)] = it.grants.shards ? it.grants.shards.count : 1;
  addItems(state, granted);
  const bought: { [k: string]: number } = shallowWith(m.bought, {});
  bought[it.id] = (bought[it.id] || 0) + 1;
  const history = m.history.slice();
  history.unshift({ at: now, kind: 'buy', delta: -it.price, text: `Bought ${it.bannerHero && heroDef(s.shardHero) ? heroDef(s.shardHero)!.name + ' shard' : it.name}`, balance: m.balance - it.price });
  while (history.length > GC_HISTORY_KEEP) history.pop();
  gcSave(g, state.userId, { balance: m.balance - it.price, earned: m.earned, day: m.day, today: m.today, capped: m.capped, keys: m.keys, week: m.week, bought: bought, history: history });
  const result = { bought: it.id, spent: it.price, granted: granted };
  logRequest(state, req.requestId, 'guild_shop_buy', result);
  try {
    commitGuild(nk, g, [state]);
  } catch (e) {
    throw new Error('Another request changed the Guild first. Try again.');
  }
  return respond(state, shallowWith(result, { guildShop: guildShopView(nk, g, state.userId, now) }));
};

// Dev only: add credits or reset today's cap and this week's limits.
const rpcDevGuildCredits: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g } = requireGuild(nk, state);
  const m = gcMember(g, state.userId, now);
  gcSave(g, state.userId, {
    balance: m.balance + Math.floor(Number(req.add || 0)), earned: m.earned, day: m.day, today: req.resetDay ? 0 : m.today, capped: req.resetDay ? 0 : m.capped,
    keys: m.keys, week: m.week, bought: req.resetWeek ? {} : m.bought, history: m.history
  });
  commitGuild(nk, g, []);
  return respond(state, { guildShop: guildShopView(nk, g, state.userId, now) });
};
