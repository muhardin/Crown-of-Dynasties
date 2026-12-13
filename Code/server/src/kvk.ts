const KVK_COLLECTION = 'kvk_events';
const KVK_KEY = 'clash_1';

interface KvKState {
  season: number;
  kingdomA: number;
  kingdomB: number;
  prepScoreA: number;
  prepScoreB: number;
  battleScoreA: number;
  battleScoreB: number;
  phase: 'prep' | 'battle' | 'revival';
}

interface MailMessage {
  id: string;
  category: 'system' | 'battle' | 'guild';
  title: string;
  body: string;
  createdAt: number;
}

function loadOrCreateKvK(nk: nkruntime.Nakama): KvKState {
  const objs = nk.storageRead([{ collection: KVK_COLLECTION, key: KVK_KEY, userId: SYSTEM_USER_ID }]);
  if (objs.length > 0) return objs[0].value as KvKState;
  const init: KvKState = {
    season: 1,
    kingdomA: 1,
    kingdomB: 2,
    prepScoreA: 1000,
    prepScoreB: 900,
    battleScoreA: 0,
    battleScoreB: 0,
    phase: 'prep'
  };
  nk.storageWrite([{
    collection: KVK_COLLECTION,
    key: KVK_KEY,
    userId: SYSTEM_USER_ID,
    value: init,
    permissionRead: 2,
    permissionWrite: 0
  }]);
  return init;
}

function saveKvK(nk: nkruntime.Nakama, kvk: KvKState): void {
  nk.storageWrite([{
    collection: KVK_COLLECTION,
    key: KVK_KEY,
    userId: SYSTEM_USER_ID,
    value: kvk,
    permissionRead: 2,
    permissionWrite: 0
  }]);
}

function appendMail(nk: nkruntime.Nakama, userId: string, category: MailMessage['category'], title: string, body: string): void {
  const objs = nk.storageRead([{ collection: 'player_mail', key: 'inbox', userId: userId }]);
  const list: MailMessage[] = objs.length > 0 ? (objs[0].value.messages || []) : [];
  list.unshift({ id: `mail_${nowSeconds()}_${list.length}`, category, title, body, createdAt: nowSeconds() });
  if (list.length > 30) list.pop();
  nk.storageWrite([{
    collection: 'player_mail',
    key: 'inbox',
    userId: userId,
    value: { messages: list },
    permissionRead: 1,
    permissionWrite: 0
  }]);
}

// RPC: get_kvk_status
const rpcGetKvkStatus: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  return JSON.stringify({ kvk: loadOrCreateKvK(nk) });
};

// RPC: submit_kvk_prep
const rpcSubmitKvkPrep: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const req: { points?: number } = payload ? JSON.parse(payload) : {};
  const pts = Math.max(10, Math.min(5000, Math.floor(req.points || 200)));

  const kvk = loadOrCreateKvK(nk);
  kvk.prepScoreA += pts;
  saveKvK(nk, kvk);
  return JSON.stringify({ addedPoints: pts, kvk: kvk });
};

// RPC: kvk_battle_clash (Battle Day + 85% Revival Pool)
const rpcKvkBattleClash: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');
  if (state.troops.infantry < 20) throw new Error('Need at least 20 infantry to march in KvK.');

  const kvk = loadOrCreateKvK(nk);
  kvk.phase = 'battle';
  const losses = 20;
  const scroll = !!(state as any).kvkRevivalArmed; // KvK Revival Scroll (package 45): 100% once
  const revivable = scroll ? losses : Math.floor(losses * 0.85); // 85% Revival Sanctuary!
  if (scroll) delete (state as any).kvkRevivalArmed;

  state.troops.infantry -= losses;
  state.kvkRevivalPool += revivable;
  state.might += 150;
  kvk.battleScoreA += 500;

  saveKingdom(nk, ctx.userId, state);
  saveKvK(nk, kvk);
  appendMail(nk, ctx.userId, 'battle', 'KvK Clash Report', `Defeated enemy vanguard! Lost ${losses} Infantry (${revivable} sent to the Revival Sanctuary${scroll ? ' — Revival Scroll: 100%' : ', 85%'}). +500 KvK Points.`);

  return JSON.stringify({
    losses: losses,
    sentToRevivalPool: revivable,
    kvkPointsEarned: 500,
    kvk: kvk,
    kingdom: state
  });
};

// RPC: revive_kvk_troops
const rpcReviveKvkTroops: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');
  if (state.kvkRevivalPool <= 0) throw new Error('No troops in KvK Revival Sanctuary.');

  const revived = state.kvkRevivalPool;
  state.troops.infantry += revived;
  state.kvkRevivalPool = 0;
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ revivedInfantry: revived, kingdom: state });
};

// RPC: get_mail_inbox
const rpcGetMailInbox: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  const objs = nk.storageRead([{ collection: 'player_mail', key: 'inbox', userId: ctx.userId }]);
  const messages: MailMessage[] = objs.length > 0 ? (objs[0].value.messages || []) : [];
  return JSON.stringify({ count: messages.length, messages: messages });
};

// RPC: claim_daily_quest
const rpcClaimDailyQuest: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');

  const today = Math.floor(nowSeconds() / 86400);
  if (state.lastDailyClaimDay === today) {
    throw new Error('Daily quest already claimed today.');
  }

  state.lastDailyClaimDay = today;
  state.resources.gems += 100;
  econLog(state, 'gems', 100, 'legacy_daily', nowSeconds());
  state.vipPoints += 50;
  state.inventory['item_speedup_15m'] = (state.inventory['item_speedup_15m'] || 0) + 1;
  saveKingdom(nk, ctx.userId, state);
  appendMail(nk, ctx.userId, 'system', 'Daily Quest Complete', 'Claimed +100 Gems, +50 VIP Points, and 1x Speedup (15m).');

  return JSON.stringify({ gemsEarned: 100, vipEarned: 50, kingdom: state });
};

// RPC: play_colosseum (5v5 Hero Arena)
const rpcPlayColosseum: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');

  state.colosseumRank = Math.max(1, state.colosseumRank - 50);
  state.resources.gems += 50;
  econLog(state, 'gems', 50, 'legacy_colosseum', nowSeconds());
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ victory: true, newRank: state.colosseumRank, gemsEarned: 50, kingdom: state });
};

// RPC: trade_cargo_ship (Merchant Harbor)
const rpcTradeCargoShip: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');
  if (state.resources.food < 500) throw new Error('Need 500 food to trade with Cargo Ship.');

  state.resources.food -= 500;
  state.resources.gems += 30;
  econLog(state, 'gems', 30, 'legacy_cargo', nowSeconds());
  state.inventory['item_speedup_15m'] = (state.inventory['item_speedup_15m'] || 0) + 1;
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ tradedFood: 500, gemsEarned: 30, kingdom: state });
};
