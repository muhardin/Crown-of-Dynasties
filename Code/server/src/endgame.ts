const TRAP_COLLECTION = 'guild_events';
const TRAP_KEY = 'hunting_trap_1';
const WONDER_COLLECTION = 'throne_war';
const WONDER_KEY = 'central_wonder_1';

interface HuntingTrapState {
  active: boolean;
  expiresAt: number;
  bossHp: number;
  maxHp: number;
  damageByUser: { [userId: string]: number };
}

interface WonderState {
  kingUserId: string | null;
  kingNation: NationId | null;
  kingCastleName: string | null;
  garrisonPower: number;
  heritageBuff: string;
  capturedAt: number;
}

function getHeritageForNation(nation: NationId | null): string {
  if (nation === 'indonesia') return 'Maritime Nusantara (+10% March, +15% Gather)';
  if (nation === 'malaysia') return 'Melaka Bastion (+10% Garrison, +10% Gold)';
  if (nation === 'china') return 'Imperial Academy (+10% Research & Siege)';
  if (nation === 'japan') return 'Bushido Vanguard (+10% Infantry & Rally)';
  if (nation === 'germany') return 'Iron Fortress (+10% Cavalry & Armor)';
  if (nation === 'thailand') return 'Siam Guard (+10% Infantry & Garrison)';
  if (nation === 'vietnam') return 'River Defenders (+10% Garrison & March)';
  if (nation === 'turkey') return 'Frontier Riders (+10% Cavalry & Siege)';
  if (nation === 'britain') return 'Longbow Watch (+10% Ranged & Armor)';
  return 'Unclaimed';
}

// RPC: start_research / complete_research / upgrade_talent (prototype names, package 22 rules)
const rpcStartResearch: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const out = JSON.parse(rpcResearchStart(ctx, logger, nk, payload) as string);
  out.researchId = out.started.researchId;
  out.finishAt = out.started.finishAt;
  return JSON.stringify(out);
};

const rpcCompleteResearch: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  // Loads without the passive sync, as before: other queues finish through their own calls.
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state || !state.nation) throw new Error('Kingdom not initialized.');
  if (!state.activeResearch) throw new Error('No active research.');
  const now = nowSeconds();
  if (now < state.activeResearch.finishAt) {
    throw new Error(`Research not finished. ${state.activeResearch.finishAt - now}s remaining.`);
  }
  const rId = state.activeResearch.researchId;
  const level = finishResearch(state);
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { completed: rId, newLevel: level });
};

const rpcUpgradeTalent: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  return rpcTalentUpgrade(ctx, logger, nk, payload) as string;
};

// RPC: deposit_gem_bank (Treasure Trove)
const rpcDepositGemBank: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');
  if (state.gemBank) throw new Error('Gem Bank already has an active deposit.');

  const req: { amount?: number; durationSec?: number } = payload ? JSON.parse(payload) : {};
  const amount = Math.floor(req.amount || 0);
  const durationSec = Math.max(3, Math.floor(req.durationSec || 5)); // 5s default for fast testing
  if (amount <= 0 || state.resources.gems < amount) {
    throw new Error('Invalid gem amount or insufficient gems.');
  }

  state.resources.gems -= amount;
  econLog(state, 'gems', -amount, 'gem_bank_deposit', nowSeconds());
  state.gemBank = {
    deposited: amount,
    unlockAt: nowSeconds() + durationSec,
    interestRatePercent: 30
  };
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ gemBank: state.gemBank, kingdom: state });
};

// RPC: claim_gem_bank
const rpcClaimGemBank: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');
  if (!state.gemBank) throw new Error('No active Gem Bank deposit.');

  const now = nowSeconds();
  if (now < state.gemBank.unlockAt) {
    throw new Error(`Gem Bank locked for ${state.gemBank.unlockAt - now}s.`);
  }

  const payout = Math.floor(state.gemBank.deposited * (1 + state.gemBank.interestRatePercent / 100));
  state.resources.gems += payout;
  econLog(state, 'gems', payout, 'gem_bank_payout', nowSeconds());
  state.gemBank = null;
  saveKingdom(nk, ctx.userId, state);

  return JSON.stringify({ payoutGems: payout, kingdom: state });
};

// RPC: trigger_hunting_trap (Guild Bear-Hunt Style Event)
const rpcTriggerHuntingTrap: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const trap: HuntingTrapState = {
    active: true,
    expiresAt: nowSeconds() + 1800,
    bossHp: 10000,
    maxHp: 10000,
    damageByUser: {}
  };
  nk.storageWrite([
    {
      collection: TRAP_COLLECTION,
      key: TRAP_KEY,
      userId: SYSTEM_USER_ID,
      value: trap,
      permissionRead: 2,
      permissionWrite: 0
    }
  ]);
  return JSON.stringify({ trap: trap });
};

// RPC: rally_hunting_trap
const rpcRallyHuntingTrap: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');

  const objs = nk.storageRead([{ collection: TRAP_COLLECTION, key: TRAP_KEY, userId: SYSTEM_USER_ID }]);
  if (objs.length === 0) throw new Error('Hunting Trap not active.');
  const trap = objs[0].value as HuntingTrapState;
  if (!trap.active || nowSeconds() > trap.expiresAt) throw new Error('Hunting Trap expired.');

  const dmg = 1500 + state.troops.infantry * 5 + state.troops.cavalry * 8;
  trap.bossHp = Math.max(0, trap.bossHp - dmg);
  trap.damageByUser[ctx.userId] = (trap.damageByUser[ctx.userId] || 0) + dmg;

  state.materials.ironIngot += 2;
  state.resources.gold += 300;
  saveKingdom(nk, ctx.userId, state);

  nk.storageWrite([
    {
      collection: TRAP_COLLECTION,
      key: TRAP_KEY,
      userId: SYSTEM_USER_ID,
      value: trap,
      permissionRead: 2,
      permissionWrite: 0
    }
  ]);

  return JSON.stringify({ damageDealt: dmg, bossHpRemaining: trap.bossHp, rewards: { ironIngot: 2, gold: 300 }, kingdom: state });
};

// Each Kingdom has its own Central Wonder (Kingdom 1 keeps the original key).
function wonderKey(realm: number): string {
  return realm <= 1 ? WONDER_KEY : `central_wonder_${realm}`;
}

function loadWonder(nk: nkruntime.Nakama, realm: number): WonderState {
  const objs = nk.storageRead([{ collection: WONDER_COLLECTION, key: wonderKey(realm), userId: SYSTEM_USER_ID }]);
  if (objs.length > 0) return objs[0].value as WonderState;
  return {
    kingUserId: null,
    kingNation: null,
    kingCastleName: null,
    garrisonPower: 1200,
    heritageBuff: 'Unclaimed',
    capturedAt: 0
  };
}

// RPC: get_wonder_status
const rpcGetWonderStatus: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  return JSON.stringify({ wonder: loadWonder(nk, realmOfState(loadKingdom(nk, ctx.userId))) });
};

// RPC: attack_wonder (Throne War)
const rpcAttackWonder: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): string {
  prototypeOnly(ctx);
  if (!ctx.userId) throw new Error('Unauthorized');
  const state = loadKingdom(nk, ctx.userId);
  if (!state) throw new Error('Kingdom not initialized.');

  const wonder = loadWonder(nk, realmOfState(state));
  const attackerPower = state.might;

  if (attackerPower <= wonder.garrisonPower && wonder.kingUserId !== ctx.userId) {
    return JSON.stringify({ captured: false, attackerPower: attackerPower, garrisonPower: wonder.garrisonPower, wonder: wonder });
  }

  wonder.kingUserId = ctx.userId;
  wonder.kingNation = state.nation;
  wonder.kingCastleName = state.castleName;
  wonder.garrisonPower = attackerPower;
  wonder.heritageBuff = getHeritageForNation(state.nation);
  wonder.capturedAt = nowSeconds();

  nk.storageWrite([
    {
      collection: WONDER_COLLECTION,
      key: wonderKey(realmOfState(state)),
      userId: SYSTEM_USER_ID,
      value: wonder,
      permissionRead: 2,
      permissionWrite: 0
    }
  ]);

  return JSON.stringify({ captured: true, wonder: wonder });
};
