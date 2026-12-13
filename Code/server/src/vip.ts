// Package 26 (economy) additions: storage caps and the VIP ladder.
//
// Storage caps: passive production stops filling a resource once it reaches the cap, which the
// Castle and the Vault raise. Rewards, purchases, gathering and grants are never cut, so nothing a
// player earned is lost; only idle production waits for room.
//
// VIP (design §10 "Monetization & VIP System (Fair-Play Focus)"): levels 1-15 from VIP points.
// Points come free from a daily login streak. Every perk is convenience: an extra builder, more and
// stronger Guild Help, a daily chest of Speedups and Gold, and a VIP Shop discount on Gem items.
// No perk adds combat power (checked by `vipFairPlayOffenders`, part of the fair-play report).

const STORAGE_BASE = 20000;
const STORAGE_PER_CASTLE = 20000;
const STORAGE_PER_VAULT = 50000;
const CAPPED_RESOURCES = ['food', 'timber', 'stone', 'ore', 'gold'];

const VIP_THRESHOLDS = [0, 100, 300, 700, 1200, 2000, 3000, 4500, 6500, 9000, 12000, 16000, 21000, 27000, 35000];
const VIP_STREAK_BASE = 30;
const VIP_STREAK_STEP = 10;
const VIP_STREAK_MAX = 100;

interface VipPerks {
  extraBuilders: number;
  helpExtra: number; // more Guild Help on your own requests
  helpCutBonus: number; // extra % of the time left that each Help removes
  shopDiscount: number; // % off Gem prices of VIP Shop (convenience) items
  chest: { gold: number; items: { [id: string]: number } };
  combatPower: number; // must stay 0: fair-play guard
}

interface VipState { streak: number; lastDay: number; chestDay: number; earned: number }

function storageCapsOf(state: KingdomState): { [res: string]: number } {
  const castle = state.buildings.castle ? state.buildings.castle.level : 1;
  const vault = (state.buildings as any).vault ? (state.buildings as any).vault.level : 0;
  const cap = STORAGE_BASE + STORAGE_PER_CASTLE * castle + STORAGE_PER_VAULT * vault;
  const out: { [res: string]: number } = {};
  for (let i = 0; i < CAPPED_RESOURCES.length; i++) out[CAPPED_RESOURCES[i]] = cap;
  return out;
}

// How much of `amount` passive production may add to `res` before the cap.
function roomFor(state: KingdomState, caps: { [res: string]: number }, res: string, amount: number): number {
  const have = (state.resources as any)[res] || 0;
  return Math.max(0, Math.min(amount, caps[res] - have));
}

function vipLevelOf(points: number): number {
  let level = 1;
  for (let i = 0; i < VIP_THRESHOLDS.length; i++) if (points >= VIP_THRESHOLDS[i]) level = i + 1;
  return level;
}

function vipPerksAt(level: number): VipPerks {
  return {
    extraBuilders: level >= 6 ? 1 : 0,
    helpExtra: level >= 14 ? 3 : level >= 9 ? 2 : level >= 3 ? 1 : 0,
    helpCutBonus: level >= 12 ? 2 : level >= 5 ? 1 : 0,
    shopDiscount: Math.floor(level / 3),
    chest: { gold: 500 * level, items: { item_speedup_15m: 1 + Math.floor(level / 4) } },
    combatPower: 0
  };
}

function vipPerksOf(state: KingdomState): VipPerks {
  return vipPerksAt(vipLevelOf(state.vipPoints || 0));
}

function vipPerkText(p: VipPerks): string[] {
  const out: string[] = [];
  if (p.extraBuilders) out.push(`+${p.extraBuilders} builder`);
  if (p.helpExtra) out.push(`+${p.helpExtra} Guild Help on your requests`);
  if (p.helpCutBonus) out.push(`Each Help removes ${p.helpCutBonus}% more time`);
  if (p.shopDiscount) out.push(`${p.shopDiscount}% off VIP Shop items`);
  out.push(`Daily chest: ${p.chest.gold.toLocaleString()} Gold, ${p.chest.items.item_speedup_15m} Speedup (15m)`);
  return out;
}

function vipStateOf(state: KingdomState): VipState {
  const v = (state as any).vip as VipState | undefined;
  return v || { streak: 0, lastDay: 0, chestDay: 0, earned: 0 };
}

function vipStreakPoints(streak: number): number {
  return Math.min(VIP_STREAK_MAX, VIP_STREAK_BASE + VIP_STREAK_STEP * (Math.max(1, streak) - 1));
}

function vipFairPlayOffenders(): string[] {
  const out: string[] = [];
  for (let l = 1; l <= VIP_THRESHOLDS.length; l++) if (vipPerksAt(l).combatPower !== 0) out.push(`vip_${l}`);
  return out;
}

function vipView(state: KingdomState, now: number): any {
  const points = state.vipPoints || 0;
  const level = vipLevelOf(points);
  const v = vipStateOf(state);
  const today = dailyDayOf(now);
  const claimedToday = v.lastDay === today;
  const nextStreak = claimedToday ? v.streak : v.lastDay === today - 1 ? v.streak + 1 : 1;
  const levels = [];
  for (let l = 1; l <= VIP_THRESHOLDS.length; l++) {
    levels.push({ level: l, points: VIP_THRESHOLDS[l - 1], perks: vipPerkText(vipPerksAt(l)), current: l === level });
  }
  return {
    level: level,
    points: points,
    nextAt: level < VIP_THRESHOLDS.length ? VIP_THRESHOLDS[level] : 0,
    maxLevel: VIP_THRESHOLDS.length,
    perks: vipPerksAt(level),
    perkText: vipPerkText(vipPerksAt(level)),
    streak: claimedToday ? v.streak : v.lastDay === today - 1 ? v.streak : 0,
    canClaim: !claimedToday,
    todayPoints: vipStreakPoints(nextStreak),
    chestClaimed: v.chestDay === today,
    levels: levels,
    storageCaps: storageCapsOf(state),
    note: 'VIP points are free from daily logins. VIP perks are convenience only and add no combat power.'
  };
}

// RPC: vip_view
const rpcVipView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return JSON.stringify({ vip: vipView(state, nowSeconds()) });
};

// RPC: vip_claim — today's login-streak points, then the VIP chest of the level reached.
const rpcVipClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const replay = findLoggedRequest(state, req.requestId);
  if (replay) return replayResponse(state, replay);
  const now = nowSeconds();
  const today = dailyDayOf(now);
  const v = vipStateOf(state);
  if (v.lastDay === today) throw new Error('You already claimed today\'s VIP reward. Come back tomorrow.');
  const streak = v.lastDay === today - 1 ? v.streak + 1 : 1;
  const points = vipStreakPoints(streak);
  const before = vipLevelOf(state.vipPoints || 0);
  state.vipPoints = (state.vipPoints || 0) + points;
  const level = vipLevelOf(state.vipPoints);
  const perks = vipPerksAt(level);
  state.resources.gold += perks.chest.gold;
  addItems(state, perks.chest.items);
  (state as any).vip = { streak: streak, lastDay: today, chestDay: today, earned: v.earned + points };
  const result = {
    granted: { vipPoints: points, gold: perks.chest.gold, items: perks.chest.items },
    levelUp: level > before,
    vip: vipView(state, now)
  };
  logRequest(state, req.requestId, 'vip_claim', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, result);
};

// Dev only: set VIP points, or move the last claim back a day to test the streak.
const rpcDevVip: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.points !== undefined) state.vipPoints = Math.max(0, Math.floor(Number(req.points)));
  const v = vipStateOf(state);
  if (req.backDays) (state as any).vip = { streak: v.streak, lastDay: v.lastDay - Math.floor(Number(req.backDays)), chestDay: 0, earned: v.earned };
  saveKingdom(nk, state.userId, state);
  return respond(state, { vip: vipView(state, nowSeconds()) });
};
