// Milestone B — package 11 (Inventory).
//
// One catalog describes every soft-launch item: what it is, what it costs to get, what it does and
// whether it can be used right now (and if not, why). Using an item checks everything first and
// throws before touching anything, so a failed use always leaves the stock intact. Each use carries
// a requestId: a retry replays the first answer and a simultaneous duplicate loses the optimistic
// write and is told to retry with the same id, so an item is consumed only once.

const MARCH_RECALL_ENABLED = true;
const SHIELD_STACK_LIMIT_SEC = 3600; // a new shield only when the current one has under 1 hour left
const ITEM_USE_MAX = 50;

type ItemCategory = 'material' | 'protection' | 'speedup' | 'resource' | 'march' | 'pvp' | 'kingdom' | 'signature';

interface InventoryItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  effect: string;
  source: string;
  durationSec?: number;
  resource?: string;
  amount?: number;
  multiUse?: boolean; // can use several at once
  needsMarch?: boolean;
}

const INVENTORY_DEFS: InventoryItemDef[] = [
  { id: 'forge_token', name: 'Forge Token', category: 'material', effect: 'Forges gear in the Forge.', source: 'Monster Hunt (first victory guaranteed).' },
  { id: 'bronze_scrap', name: 'Bronze Scrap', category: 'material', effect: 'Forge material for bronze gear.', source: 'Monster Hunt victories.' },
  { id: 'item_peace_shield_4h', name: 'Peace Shield (4h)', category: 'protection', durationSec: 4 * 3600, effect: 'No player can attack or scout your castle for 4 hours.', source: 'Starter supplies.' },
  { id: 'item_peace_shield_8h', name: 'Peace Shield (8h)', category: 'protection', durationSec: 8 * 3600, effect: 'No player can attack or scout your castle for 8 hours.', source: 'Events.' },
  { id: 'item_speedup_15m', name: 'Speedup (15m)', category: 'speedup', durationSec: 15 * 60, effect: 'Takes 15 minutes off troop training, Hospital healing, construction or research.', source: 'Starter supplies.', multiUse: true },
  { id: 'item_speedup_60m', name: 'Speedup (60m)', category: 'speedup', durationSec: 60 * 60, effect: 'Takes 60 minutes off troop training, Hospital healing, construction or research.', source: 'Blitz Kingdom rewards, Neutral Tribes.', multiUse: true },
  { id: 'item_food_pack_1k', name: 'Food Pack', category: 'resource', resource: 'food', amount: 1000, effect: 'Adds 1,000 Food.', source: 'Bag starter kit, events.', multiUse: true },
  { id: 'item_timber_pack_1k', name: 'Timber Pack', category: 'resource', resource: 'timber', amount: 1000, effect: 'Adds 1,000 Timber.', source: 'Bag starter kit, events.', multiUse: true },
  { id: 'item_stone_pack_500', name: 'Stone Pack', category: 'resource', resource: 'stone', amount: 500, effect: 'Adds 500 Stone.', source: 'Events.', multiUse: true },
  { id: 'item_march_recall', name: 'March Recall', category: 'march', effect: 'Brings one march home instantly with what it carries so far. Hunts called back before the fight do not fight.', source: 'Bag starter kit.', needsMarch: true },
  { id: 'item_anti_scout_8h', name: 'Anti-Scout (8h)', category: 'pvp', durationSec: 8 * 3600, effect: 'Hides your troops and resources from scouts for 8 hours.', source: 'Starter supplies.' },
  { id: 'item_banner_scroll', name: 'Banner Scroll', category: 'material', effect: 'One draw on the Hero Banner.', source: 'Guild Shop, referrals.' },
  { id: 'item_border_charter', name: 'Border Charter', category: 'kingdom', effect: 'Moves your castle to another Kingdom, from the Kingdom panel. Leave your Guild and bring your marches home first.', source: 'Events (package 46).' },
  { id: 'item_guardians_seal', name: "Guardian's Seal", category: 'pvp', effect: 'Raises a 4-hour Peace Shield if your castle is attacked while you are offline.', source: 'Starter supplies.' }
];

const CATEGORY_NAMES: { [c: string]: string } = {
  material: 'Materials',
  protection: 'Peace Shields',
  speedup: 'Speedups',
  resource: 'Resource Packs',
  march: 'March',
  pvp: 'PvP (opens later)',
  kingdom: 'Kingdom',
  signature: 'Signature items'
};

// Granted once, the first time the Bag is opened.
const BAG_STARTER_KIT: { [id: string]: number } = { item_food_pack_1k: 2, item_timber_pack_1k: 2, item_march_recall: 1 };

// Package 45: the signature items (signature_items.ts) join the soft-launch catalog.
function allItemDefs(): InventoryItemDef[] {
  return INVENTORY_DEFS.concat(SIGNATURE_DEFS);
}

function inventoryDef(id: string): InventoryItemDef | null {
  return allItemDefs().filter((d) => d.id === id)[0] || null;
}

function shieldUntil(state: KingdomState): number {
  return state.activeBuffs && state.activeBuffs.shieldUntil ? state.activeBuffs.shieldUntil : 0;
}

// What a speedup would shorten right now (first match wins).
// With `prefer` (training, healing, research or construction:<building>) only that queue counts.
function speedupTargets(state: KingdomState, now: number): { id: string; label: string; finishAt: number }[] {
  const out: { id: string; label: string; finishAt: number }[] = [];
  const q = state.trainingQueue;
  if (q && q.finishAt > now) out.push({ id: 'training', label: 'troop training', finishAt: q.finishAt });
  const h = state.healing;
  if (h && h.finishAt > now) out.push({ id: 'healing', label: 'Hospital healing', finishAt: h.finishAt });
  for (const k in state.buildings) {
    const b = (state.buildings as any)[k] as BuildingState;
    if (b.upgradeFinishAt > now) out.push({ id: `construction:${k}`, label: `${BUILDING_NAMES[k] || k} construction`, finishAt: b.upgradeFinishAt });
  }
  const r = state.activeResearch;
  if (r && r.finishAt > now) out.push({ id: 'research', label: 'research', finishAt: r.finishAt });
  return out;
}

function speedupTarget(state: KingdomState, now: number, prefer?: string): { id: string; label: string; finishAt: number } | null {
  const list = speedupTargets(state, now);
  if (prefer) return list.filter((t) => t.id === prefer)[0] || null;
  return list[0] || null;
}

// Takes seconds off a running queue and records the shortcut in its timer breakdown.
function applyQueueCut(state: KingdomState, target: { id: string; finishAt: number }, cut: number, now: number, source: string, label: string): { finishAt: number; taken: number } {
  const done = cutFinish(target.finishAt, cut, now);
  if (target.id === 'training' && state.trainingQueue) {
    state.trainingQueue.finishAt = done.finishAt;
  } else if (target.id === 'healing' && state.healing) {
    state.healing = { troops: state.healing.troops, startAt: state.healing.startAt, finishAt: done.finishAt };
  } else if (target.id === 'research' && state.activeResearch) {
    state.activeResearch = { researchId: state.activeResearch.researchId, finishAt: done.finishAt };
  } else if (target.id.indexOf('construction:') === 0) {
    (state.buildings as any)[target.id.slice(13)].upgradeFinishAt = done.finishAt;
  }
  recordShortcut(state, target.id === 'healing' ? 'recovery' : target.id, source, label, done.taken, now);
  return done;
}

// Why an item cannot be used now, or null when it can.
function unusableReason(state: KingdomState, def: InventoryItemDef, count: number, now: number): string | null {
  if (count <= 0) return `You have no ${def.name}.`;
  switch (def.category) {
    case 'material':
      return 'Materials are spent in the Forge.';
    case 'kingdom':
      return 'Use the Border Charter from the Kingdom panel.';
    case 'signature':
      return signatureUnusable(state, def);
    case 'pvp':
      if (def.id === 'item_guardians_seal' && state.activeBuffs && state.activeBuffs.guardiansSealArmed) return "A Guardian's Seal is already armed.";
      return null;
    case 'protection': {
      const left = shieldUntil(state) - now;
      if (left > SHIELD_STACK_LIMIT_SEC) return `A Peace Shield is already up for ${formatDuration(left)}. Use another when under 1 hour is left.`;
      return null;
    }
    case 'speedup':
      return speedupTarget(state, now) ? null : 'Nothing is training, healing, building or researching right now.';
    case 'march':
      if (!MARCH_RECALL_ENABLED) return 'March Recall is not enabled on this server.';
      return (state.marches || []).length > 0 ? null : 'You have no marches out.';
    default:
      return null;
  }
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${r}s` : `${r}s`;
}

function grantBagStarterKit(state: KingdomState): boolean {
  if (!state.ftue || state.ftue.bagKitGranted) return false;
  addItems(state, BAG_STARTER_KIT);
  state.ftue.bagKitGranted = true;
  return true;
}

function inventoryView(state: KingdomState, now: number): any {
  const inv = state.inventory || {};
  const items: any[] = [];
  const defs = allItemDefs();
  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    const count = inv[d.id] || 0;
    if (count <= 0) continue;
    const reason = unusableReason(state, d, count, now);
    items.push({
      id: d.id,
      name: d.name,
      category: d.category,
      categoryName: CATEGORY_NAMES[d.category],
      count: count,
      effect: d.effect,
      source: d.source,
      usable: reason === null,
      reason: reason || '',
      multiUse: !!d.multiUse,
      needsMarch: !!d.needsMarch
    });
  }
  // Anything stored that the catalog does not describe is still shown, never hidden.
  for (const k in inv) {
    if (!(inv[k] > 0) || inventoryDef(k)) continue;
    // Package 20: hero shards and Guild Merit are spent in the Heroes screen and the Tavern.
    if (k.indexOf('shard_') === 0 || k === 'guild_merit') {
      const shard = k !== 'guild_merit';
      items.push({ id: k, name: itemName(k), category: 'material', categoryName: CATEGORY_NAMES['material'], count: inv[k],
        effect: shard ? `${HERO_RECRUIT_SHARDS} recruit the hero; more raise their stars (Heroes screen).` : `${TAVERN_MERIT_PER_SHARD} buy one Guild hero shard in the Tavern.`,
        source: shard ? 'Campaign victories, the Tavern.' : 'Donating to your Guild.', usable: false, reason: 'Used in the Heroes screen.', multiUse: false, needsMarch: false });
      continue;
    }
    items.push({ id: k, name: itemName(k), category: 'material', categoryName: 'Other', count: inv[k], effect: '', source: '', usable: false, reason: 'Cannot be used.', multiUse: false, needsMarch: false });
  }
  const t = speedupTarget(state, now);
  return {
    items: items,
    gear: (state.gearItems || []).map((g) => {
      const r = FORGE_RECIPES.filter((x) => x.id === g.recipeId)[0];
      return { uid: g.uid, recipeId: g.recipeId, name: r ? r.name : g.recipeId, slot: r ? r.slot : '', attackPercent: r ? r.attackPercent : 0, heroId: g.heroId, heroName: g.heroId ? heroName(g.heroId) : '' };
    }),
    effects: {
      shieldUntil: shieldUntil(state) > now ? shieldUntil(state) : 0,
      speedupTarget: t ? t.label : '',
      speedupFinishAt: t ? t.finishAt : 0
    },
    marches: (state.marches || []).map((m) => ({ id: m.id, label: m.tileLabel, kind: m.kind || 'gather', phase: marchPhase(m, now), returnAt: m.returnAt })),
    marchRecallEnabled: MARCH_RECALL_ENABLED,
    now: now
  };
}

const rpcInventory: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  if (grantBagStarterKit(state)) saveKingdom(nk, state.userId, state);
  return respond(state, { inventory: inventoryView(state, now) });
};

const rpcItemUse: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  settleMarches(state, now);
  const def = inventoryDef(String(req.itemId || ''));
  if (!def) throw new Error('Unknown item.');
  const count = (state.inventory || {})[def.id] || 0;
  const qty = req.quantity === undefined || req.quantity === null ? 1 : Math.floor(Number(req.quantity));
  if (!isFinite(qty) || qty < 1 || qty > ITEM_USE_MAX) throw new Error(`Use between 1 and ${ITEM_USE_MAX} at a time.`);
  if (qty > 1 && !def.multiUse) throw new Error(`${def.name} is used one at a time.`);
  if (qty > count) throw new Error(`You have ${count} ${def.name}, not ${qty}.`);
  const reason = unusableReason(state, def, count, now);
  if (reason) throw new Error(reason);

  let effect = '';
  let tile: { tileId: string; doc: TileStateDoc; version: string } | null = null;
  let extraTiles: { tileId: string; doc: TileStateDoc; version: string }[] = [];
  let extraWrites: nkruntime.StorageWriteRequest[] = [];
  if (def.category === 'signature') {
    const r = useSignatureItem(nk, state, def, req, now);
    effect = r.effect;
    extraTiles = r.tiles;
    extraWrites = r.writes || [];
  } else if (def.category === 'protection') {
    const until = Math.max(now, shieldUntil(state)) + (def.durationSec || 0);
    state.activeBuffs = { shieldUntil: until, antiScoutUntil: state.activeBuffs ? state.activeBuffs.antiScoutUntil : 0, guardiansSealArmed: state.activeBuffs ? state.activeBuffs.guardiansSealArmed : false };
    effect = `Peace Shield up for ${formatDuration(until - now)}.`;
  } else if (def.category === 'resource') {
    const gain = (def.amount || 0) * qty;
    (state.resources as any)[def.resource as string] += gain;
    effect = `+${gain} ${def.resource === 'food' ? 'Food' : def.resource === 'timber' ? 'Timber' : 'Stone'}.`;
  } else if (def.category === 'speedup') {
    const target = speedupTarget(state, now, req.target ? String(req.target) : undefined);
    if (!target) throw new Error('That queue is not running.');
    const done = applyQueueCut(state, target, (def.durationSec || 0) * qty, now, 'speedup', qty > 1 ? `${def.name} x${qty}` : def.name);
    effect = `${target.label} sped up by ${formatDuration(done.taken)}.`;
  } else if (def.category === 'pvp') {
    const b = state.activeBuffs || { shieldUntil: 0, antiScoutUntil: 0, guardiansSealArmed: false };
    if (def.id === 'item_guardians_seal') {
      state.activeBuffs = { shieldUntil: b.shieldUntil, antiScoutUntil: b.antiScoutUntil, guardiansSealArmed: true };
      effect = "Guardian's Seal armed: if your castle is defeated, a 4-hour Peace Shield rises.";
    } else {
      const until = Math.max(now, b.antiScoutUntil) + (def.durationSec || 0) * qty;
      state.activeBuffs = { shieldUntil: b.shieldUntil, antiScoutUntil: until, guardiansSealArmed: b.guardiansSealArmed };
      effect = `Anti-Scout active for ${formatDuration(until - now)}.`;
    }
  } else if (def.category === 'march') {
    const m = (state.marches || []).filter((x) => x.id === req.marchId)[0];
    if (!m) throw new Error('Choose one of your marches that is still out.');
    if (marchPhase(m, now) !== 'returning') tile = recallMarch(nk, m, now, realmOfState(state));
    // Home now: the march settles in this same write.
    m.returnStartAt = Math.min(m.returnStartAt, now);
    m.returnAt = now;
    effect = `Your march from ${m.tileLabel} is home.`;
  }

  addItems(state, { [def.id]: -qty } as { [id: string]: number });
  settleMarches(state, now);
  settleHealing(state, now);
  settleDueTraining(state, now);
  const result = { used: { itemId: def.id, name: def.name, quantity: qty, effect: effect } };
  logRequest(state, req.requestId, 'item_use', result);
  commitKingdomAndTile(nk, state, tile ? tile.tileId : null, tile ? tile.doc : null, tile ? tile.version : '*', extraTiles, extraWrites);
  return respond(state, { used: result.used, inventory: inventoryView(state, now) });
};
