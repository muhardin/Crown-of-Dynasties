// Package 45: the 40 signature items (design §13). Every candidate is listed with its status: an
// enabled item works through `item_use` (checks first, then the stock and the effect are saved in
// one write, once per requestId); a waiting item names the system it still needs. Timed effects are
// kept on the castle as `itemEffects[key] = until` and read where the game resolves them.

interface SignatureEntry {
  n: number; // number in the design catalog
  name: string;
  itemId?: string; // enabled items only
  needs?: string; // waiting items: what is missing
}

const SIGNATURE_CATALOG: SignatureEntry[] = [
  { n: 1, name: "Guardian's Seal", itemId: 'item_guardians_seal' },
  { n: 2, name: 'Phantom Banner', itemId: 'item_phantom_banner' },
  { n: 3, name: 'Weather Horn', itemId: 'item_weather_horn' },
  { n: 4, name: 'Dynasty Charter', itemId: 'item_dynasty_charter' },
  { n: 5, name: 'KvK Revival Scroll', itemId: 'item_kvk_revival_scroll' },
  { n: 6, name: 'Mentor Summon Token', itemId: 'item_mentor_summon_token' },
  { n: 7, name: 'Shadow Cloak', itemId: 'item_shadow_cloak' },
  { n: 8, name: 'War Drum', itemId: 'item_war_drum' },
  { n: 9, name: 'Scout Hawk', itemId: 'item_scout_hawk' },
  { n: 10, name: 'Soul Link Stone', itemId: 'item_soul_link_stone' },
  { n: 11, name: '2nd Builder Contract', itemId: 'item_builder_contract_24h' },
  { n: 12, name: 'Royal Ceasefire Pact', itemId: 'item_ceasefire_pact' },
  { n: 13, name: 'Relic Compass', itemId: 'item_relic_compass' },
  { n: 14, name: 'Bounty Warrant', itemId: 'item_bounty_warrant' },
  { n: 15, name: 'Sanctuary Bell', itemId: 'item_sanctuary_bell' },
  { n: 16, name: 'Festival Lantern', itemId: 'item_festival_lantern' },
  { n: 17, name: 'Merchant Caravan Permit', itemId: 'item_caravan_permit' },
  { n: 18, name: 'Tactical Retrain Scroll', itemId: 'item_tactical_retrain_scroll' },
  { n: 19, name: "Timekeeper's Hourglass", itemId: 'item_timekeepers_hourglass' },
  { n: 20, name: 'Wall Trap Blueprint', itemId: 'item_wall_trap_blueprint' },
  { n: 21, name: 'Battle Elixir (Fire Oil)', itemId: 'item_battle_elixir' },
  { n: 22, name: 'Signal Flare', itemId: 'item_signal_flare' },
  { n: 23, name: 'Pardon Decree', itemId: 'item_pardon_decree' },
  { n: 24, name: 'Monster Lure', itemId: 'item_monster_lure' },
  { n: 25, name: 'Fortune Incense', itemId: 'item_fortune_incense' },
  { n: 26, name: 'Rebirth Scroll', itemId: 'item_rebirth_scroll' },
  { n: 27, name: 'Kingdom Migration Pass (Border Charter)', itemId: 'item_border_charter' },
  { n: 28, name: 'Outpost Banner', itemId: 'item_outpost_banner' },
  { n: 29, name: 'Royal Vault Lock', itemId: 'item_royal_vault_lock' },
  { n: 30, name: 'Triumph Fireworks', itemId: 'item_triumph_fireworks' },
  { n: 31, name: 'Mercenary Contract', itemId: 'item_mercenary_contract' },
  { n: 32, name: 'Supply Drop Beacon', itemId: 'item_supply_drop_beacon' },
  { n: 33, name: 'Chameleon Banner', itemId: 'item_chameleon_banner' },
  { n: 34, name: "Siege Engineer's Kit", itemId: 'item_siege_engineers_kit' },
  { n: 35, name: 'Dynasty Tailor Token', itemId: 'item_tailor_token' },
  { n: 36, name: 'Siege Practice Writ', itemId: 'item_siege_practice_writ' },
  { n: 37, name: 'Guild Muster Notice', itemId: 'item_guild_muster_notice' },
  { n: 38, name: 'Forge Pattern Voucher', itemId: 'item_forge_voucher' },
  { n: 39, name: 'Heritage Dossier', itemId: 'item_heritage_dossier' },
  { n: 40, name: 'Wonder Chronicle Seal', itemId: 'item_chronicle_seal' }
];

const SIGNATURE_DEFS: InventoryItemDef[] = [
  { id: 'item_phantom_banner', name: 'Phantom Banner', category: 'signature', durationSec: 4 * 3600, effect: 'For 4 hours, scouts see false troop numbers at your castle.', source: 'Events, Guild Shop.' },
  { id: 'item_weather_horn', name: 'Weather Horn', category: 'signature', durationSec: 2 * 3600, effect: 'Calls Fog or Monsoon Rain around your castle for 2 hours (Map → weather).', source: 'Guild events.' },
  { id: 'item_dynasty_charter', name: 'Dynasty Charter', category: 'signature', effect: 'Changes your Nation and keeps all castle progress. Choose the new Nation when you use it.', source: 'Events.' },
  { id: 'item_shadow_cloak', name: 'Shadow Cloak', category: 'signature', durationSec: 4 * 3600, effect: 'For 4 hours, your march lines stay hidden until 30 seconds before they arrive. Watchtower 5 sees them.', source: 'Events.' },
  { id: 'item_war_drum', name: 'War Drum', category: 'signature', effect: 'Halves the wait of the next Dark Citadel rally you lead.', source: 'Guild events.' },
  { id: 'item_scout_hawk', name: 'Scout Hawk', category: 'signature', durationSec: 3600, effect: 'For 1 hour, your scouts see rough troop numbers through Anti-Scout.', source: 'Events.' },
  { id: 'item_builder_contract_24h', name: '2nd Builder Contract (24h)', category: 'signature', durationSec: 24 * 3600, effect: 'One more builder for 24 hours.', source: 'Events, VIP rewards.' },
  { id: 'item_relic_compass', name: 'Relic Compass', category: 'signature', durationSec: 3600, effect: 'Reveals a private Ancient Ruin near your castle for 1 hour (package 43).', source: 'Trial of Ages.' },
  { id: 'item_sanctuary_bell', name: 'Sanctuary Bell', category: 'signature', effect: 'Brings every gathering and hunting march home at once with what it carries. Attacks and scouts on the way keep going.', source: 'Events.' },
  { id: 'item_caravan_permit', name: 'Merchant Caravan Permit', category: 'signature', effect: 'Sends a trade caravan of resources to a Guildmate (Guild → Caravans).', source: 'Guild Shop.' },
  { id: 'item_battle_elixir', name: 'Battle Elixir (Fire Oil)', category: 'signature', durationSec: 3600, effect: 'For 1 hour, castle attacks you send hit 15% harder.', source: 'Events.' },
  { id: 'item_monster_lure', name: 'Monster Lure', category: 'signature', effect: 'Calls a strong monster next to your castle for 1 hour, for you and your Guild (Map).', source: 'Monster Hunt.' },
  { id: 'item_fortune_incense', name: 'Fortune Incense', category: 'signature', durationSec: 3600, effect: 'For 1 hour, Monster Hunt victories bring double Bronze Scrap.', source: 'Events.' },
  { id: 'item_rebirth_scroll', name: 'Rebirth Scroll', category: 'signature', effect: 'Returns a hero to Lv.1 and refunds all Gold spent on their levels. Choose the hero when you use it.', source: 'Events.' },
  { id: 'item_outpost_banner', name: 'Outpost Banner', category: 'signature', effect: 'Claims a mountain pass for your Guild for 24 hours (Map → pass).', source: 'Guild events.' },
  { id: 'item_royal_vault_lock', name: 'Royal Vault Lock', category: 'signature', durationSec: 24 * 3600, effect: 'For 24 hours, attackers cannot take any of your resources.', source: 'Events.' },
  { id: 'item_timekeepers_hourglass', name: "Timekeeper's Hourglass", category: 'signature', effect: 'Pauses your Anti-Scout and Battle Elixir timers (up to 7 days). Resume them when you need them.', source: 'Events.' },
  { id: 'item_signal_flare', name: 'Signal Flare', category: 'signature', effect: 'Marks a map spot for your Guild for 1 hour (up to 3 flares per Guild). Choose the spot when you use it.', source: 'Guild Shop.' },
  { id: 'item_guild_muster_notice', name: 'Guild Muster Notice', category: 'signature', effect: 'Officers: mails every member who has not answered an operation on the Operations Board.', source: 'Guild Shop.' },
  { id: 'item_ceasefire_pact', name: 'Royal Ceasefire Pact', category: 'signature', effect: 'Guild Leaders: offer another Guild 24 hours without attacks or scouts between you. It starts when their Leader accepts.', source: 'Events.' },
  { id: 'item_supply_drop_beacon', name: 'Supply Drop Beacon', category: 'signature', effect: 'Drops a crate for your Guild: 5 members each claim 5,000 Food, 5,000 Timber and 1,000 Stone within 24 hours.', source: 'Guild Shop.' },
  { id: 'item_kvk_revival_scroll', name: 'KvK Revival Scroll', category: 'signature', effect: 'After your next KvK battle, all of your wounded troops can be revived (100% instead of 85%).', source: 'KvK events.' },
  { id: 'item_soul_link_stone', name: 'Soul Link Stone', category: 'signature', durationSec: 4 * 3600, effect: 'For 4 hours, your lead hero fights at the level of your highest-level hero.', source: 'Events.' },
  { id: 'item_mercenary_contract', name: 'Mercenary Contract', category: 'signature', durationSec: 8 * 3600, effect: 'For 8 hours, 1,000 hired Infantry stand with your castle garrison when it is attacked (they add power and take no wounds).', source: 'Events.' },
  { id: 'item_heritage_dossier', name: 'Heritage Dossier', category: 'signature', effect: "Opens your Nation's Chapter 1 Heritage Dossier in the Codex if you cleared the stage without it.", source: 'Events.' },
  { id: 'item_tactical_retrain_scroll', name: 'Tactical Retrain Scroll', category: 'signature', durationSec: 4 * 3600, effect: 'For 4 hours, 15% of one troop type at home fights as another type; they change back when it ends.', source: 'Events.' },
  { id: 'item_wall_trap_blueprint', name: 'Wall Trap Blueprint', category: 'signature', effect: 'Oil Gate and Iron Spikes: the next attack on your castle loses 15% of its power at the gate. Used up by that attack.', source: 'Events.' },
  { id: 'item_siege_practice_writ', name: 'Siege Practice Writ', category: 'signature', effect: "Opens one practice run of tomorrow's Daily Siege with a trial lineup (hero Lv.30). No rewards.", source: 'Early Campaign milestones.' },
  { id: 'item_mentor_summon_token', name: 'Mentor Summon Token', category: 'signature', effect: "The hero you borrowed from a Guildmate fights beside yours in one Daily Siege run.", source: 'Guild Shop.' },
  { id: 'item_bounty_warrant', name: 'Bounty Warrant', category: 'signature', effect: 'Puts 2,000 to 50,000 of your Gold on a lord who beat your castle in the last 48 hours. The first lord to beat them within 24 hours gets 90%; unclaimed Gold comes back.', source: 'Events.' },
  { id: 'item_festival_lantern', name: 'Festival Lantern', category: 'signature', effect: 'Lights your Guild Hive for 2 hours: Guildmates gather and heal 10% faster and each takes one gift chest.', source: 'Guild events.' },
  { id: 'item_pardon_decree', name: 'Pardon Decree', category: 'signature', effect: 'Lifts a Royal Mark the King set on you.', source: 'Events.' },
  { id: 'item_triumph_fireworks', name: 'Triumph Fireworks', category: 'signature', effect: 'Fireworks over your castle for 30 minutes, with 10 small gifts for other lords. One show a day.', source: 'Events.' },
  { id: 'item_chameleon_banner', name: 'Chameleon Banner', category: 'signature', effect: 'For 4 hours, lords outside your Guild see the flag of another Nation on your castle.', source: 'Events.' },
  { id: 'item_siege_engineers_kit', name: "Siege Engineer's Kit", category: 'signature', effect: 'Repairs 50% of your Castle Wall at once. Ready again after 12 hours.', source: 'Guild events.' },
  { id: 'item_tailor_token', name: 'Dynasty Tailor Token', category: 'signature', effect: 'Unlocks one hero outfit of your choice. No combat effect.', source: 'Events, Battle Pass.' },
  { id: 'item_forge_voucher', name: 'Forge Pattern Voucher', category: 'signature', effect: 'Opens one locked Forge pattern of your choice. Crafting still needs its materials.', source: 'Your fifth Monster Hunt victory.' },
  { id: 'item_chronicle_seal', name: 'Wonder Chronicle Seal', category: 'signature', effect: 'Writes your current deeds into your personal Chronicle (kept on your castle).', source: 'Events.' }
];

// Items used from their own screen, not from the Bag.
const SIGNATURE_USED_ELSEWHERE: { [id: string]: string } = {
  item_mentor_summon_token: 'Borrow a Guildmate\'s hero, then choose "With mentor" on the Daily Siege card.',
  item_siege_practice_writ: 'Open the practice run from Daily Siege (Siege Practice).',
  item_relic_compass: 'Use the Relic Compass from the Hall of Relics.',
  item_caravan_permit: 'Use the permit from Guild → Caravans.',
  item_monster_lure: 'Use the Monster Lure from the map: it calls a monster next to your castle.',
  item_outpost_banner: 'Plant the Outpost Banner from a mountain pass on the map.',
  item_ceasefire_pact: 'Offer the pact from Field → Court (Guild Leaders).',
  item_guild_muster_notice: 'Send the Muster Notice from an operation on the Guild Operations Board.',
  item_weather_horn: 'Blow the Weather Horn from the map weather panel.'
};

function itemEffectUntil(state: KingdomState, key: string): number {
  const e = (state as any).itemEffects as { [k: string]: number } | undefined;
  return e && e[key] ? e[key] : 0;
}

function itemEffectActive(state: KingdomState, key: string, at: number): boolean {
  return itemEffectUntil(state, key) > at;
}

function setItemEffect(state: KingdomState, key: string, until: number, now: number): void {
  const old = ((state as any).itemEffects || {}) as { [k: string]: number };
  const next: { [k: string]: number } = {};
  for (const k in old) if (old[k] > now) next[k] = old[k]; // drop expired effects
  next[key] = until;
  (state as any).itemEffects = next;
}

function signatureEffectKey(id: string): string {
  return id.replace(/^item_/, '').replace(/_24h$/, '');
}

function signatureUnusable(state: KingdomState, def: InventoryItemDef): string | null {
  if (SIGNATURE_USED_ELSEWHERE[def.id]) return SIGNATURE_USED_ELSEWHERE[def.id];
  if (def.id === 'item_sanctuary_bell') {
    const out = (state.marches || []).filter((m) => marchPhase(m, nowSeconds()) !== 'returning');
    return out.length > 0 ? null : 'No gathering or hunting march is on its way out.';
  }
  if (def.id === 'item_war_drum' && (state as any).warDrumArmed) return 'A War Drum is already waiting for your next rally.';
  if (def.id === 'item_timekeepers_hourglass') {
    if ((state as any).pausedBoosts) return 'Your boosts are already paused. Resume them first.';
    const now = nowSeconds();
    const anti = state.activeBuffs ? state.activeBuffs.antiScoutUntil : 0;
    if (anti <= now && !PAUSABLE_EFFECTS.some((k) => itemEffectActive(state, k, now))) return 'No Anti-Scout or Battle Elixir is running.';
  }
  if (def.id === 'item_signal_flare' && !state.guildId) return 'Join a Guild to fire a Signal Flare.';
  if (def.id === 'item_supply_drop_beacon' && !state.guildId) return 'Join a Guild to call a Supply Drop.';
  if (def.id === 'item_wall_trap_blueprint' && (state as any).wallTrapArmed) return 'A wall trap is already set at your gate.';
  if (def.id === 'item_tactical_retrain_scroll') {
    if ((state as any).retrain && (state as any).retrain.until > nowSeconds()) return 'A retrain is already running.';
  }
  if (def.id === 'item_kvk_revival_scroll' && (state as any).kvkRevivalArmed) return 'A Revival Scroll is already waiting for your next KvK battle.';
  if (def.id === 'item_heritage_dossier') {
    const stage = campaignStageIdFor(state.nation);
    const p = stage && state.ftue ? state.ftue.campaign[stage] : null;
    if (!p || !p.firstClear) return 'Clear your Nation\'s Chapter 1 stage first.';
    if (p.dossier) return 'You already hold this Heritage Dossier.';
  }
  return finalItemUnusable(state, def.id); // items_final.ts
}

// Applies one signature item. Returns the effect text and everything to write with the castle.
function useSignatureItem(nk: nkruntime.Nakama, state: KingdomState, def: InventoryItemDef, req: any, now: number): { effect: string; tiles: { tileId: string; doc: TileStateDoc; version: string }[]; writes?: nkruntime.StorageWriteRequest[] } {
  const tiles: { tileId: string; doc: TileStateDoc; version: string }[] = [];
  const timed = def.durationSec || 0;
  const last = useFinalItem(nk, state, def.id, req, now);
  if (last) return { effect: last.effect, tiles: tiles, writes: last.writes };
  switch (def.id) {
    case 'item_dynasty_charter': {
      const nation = String(req.nation || '') as NationId;
      if (nationsOn((state as any).expansionFlags).indexOf(nation) < 0) throw new Error('Choose the new Nation.');
      if (nation === state.nation) throw new Error('That is already your Nation.');
      if ((state.marches || []).length > 0 || ((state as any).pvpMarches || []).length > 0) throw new Error('Bring every march home first.');
      const from = state.nation;
      // Chapter 1 cleared under the old Nation counts for the new one (no second reward), so the
      // Kingdom map and the guided path stay open. The new Nation's Chapter 2 starts fresh.
      const f = state.ftue;
      const oldStage = campaignStageIdFor(from);
      const newStage = campaignStageIdFor(nation);
      if (f && oldStage && newStage && f.campaign[oldStage] && f.campaign[oldStage].firstClear && !(f.campaign[newStage] && f.campaign[newStage].firstClear)) {
        f.campaign[newStage] = shallowWith(f.campaign[oldStage], { dossier: false });
      }
      state.nation = nation;
      setCastleNation(nk, state.userId, nation);
      return { effect: `Your castle now flies the banners of ${nationName(nation)} (was ${nationName(from)}).`, tiles: tiles };
    }
    case 'item_timekeepers_hourglass': {
      // Stores what is left of each boost; boosts_resume starts them again.
      const b = state.activeBuffs || { shieldUntil: 0, antiScoutUntil: 0, guardiansSealArmed: false };
      const paused: { [k: string]: number } = {};
      if (b.antiScoutUntil > now) { paused.anti_scout = b.antiScoutUntil - now; state.activeBuffs = { shieldUntil: b.shieldUntil, antiScoutUntil: now, guardiansSealArmed: b.guardiansSealArmed }; }
      const e = ((state as any).itemEffects || {}) as { [k: string]: number };
      for (const k of PAUSABLE_EFFECTS) if (e[k] > now) { paused[k] = e[k] - now; setItemEffect(state, k, now, now); }
      (state as any).pausedBoosts = { at: now, left: paused };
      return { effect: `Paused: ${Object.keys(paused).map((k) => `${k.replace(/_/g, ' ')} (${formatDuration(paused[k])})`).join(', ')}.`, tiles: tiles };
    }
    case 'item_supply_drop_beacon':
      return { effect: dropSupplyCrate(nk, state, now), tiles: tiles };
    case 'item_wall_trap_blueprint':
      (state as any).wallTrapArmed = true;
      return { effect: 'Oil Gate and Iron Spikes set: the next attack on your castle loses 15% of its power.', tiles: tiles };
    case 'item_tactical_retrain_scroll': {
      const kinds = ['infantry', 'ranged', 'cavalry'];
      if (kinds.indexOf(String(req.from)) < 0 || kinds.indexOf(String(req.to)) < 0 || req.from === req.to) throw new Error('Choose a troop type to retrain and the type it becomes.');
      if (Math.floor(((state.troops as any)[req.from] || 0) * 0.15) < 1) throw new Error(`You need ${req.from} at home to retrain.`);
      const count = Math.floor(((state.troops as any)[req.from] || 0) * 0.15);
      const t: any = shallowWith(state.troops, {});
      t[req.from] -= count;
      t[req.to] += count;
      state.troops = t;
      (state as any).retrain = { from: req.from, to: req.to, count: count, until: now + 4 * 3600 };
      return { effect: `${count} ${req.from} fight as ${req.to} for 4 hours.`, tiles: tiles };
    }
    case 'item_signal_flare':
      return { effect: fireSignalFlare(nk, state, req, now), tiles: tiles };
    case 'item_chronicle_seal': {
      const t = (state as any).trial || {};
      const text = `${playerName(state)} sealed their deeds: Castle Lv.${state.buildings.castle.level}, Might ${Math.round(state.might || 0).toLocaleString()}` + (t.best ? `, Trial of Ages floor ${t.best}` : '') + '.';
      const list = (((state as any).personalChronicle || []) as any[]).concat([{ at: now, text: text }]);
      (state as any).personalChronicle = list.slice(-20);
      return { effect: 'Written in your Chronicle: ' + text, tiles: tiles };
    }
    case 'item_kvk_revival_scroll':
      (state as any).kvkRevivalArmed = true;
      return { effect: 'Revival Scroll ready: after your next KvK battle, 100% of your wounded troops can be revived.', tiles: tiles };
    case 'item_heritage_dossier': {
      const stage = campaignStageIdFor(state.nation) as string;
      const f = state.ftue as NonNullable<KingdomState['ftue']>;
      f.campaign[stage] = shallowWith(f.campaign[stage], { dossier: true }) as any;
      if (f.heritageDossiers.indexOf(stage) === -1) f.heritageDossiers.push(stage);
      return { effect: 'The Heritage Dossier is open in your Codex.', tiles: tiles };
    }
    case 'item_war_drum':
      (state as any).warDrumArmed = true;
      return { effect: 'War Drum ready: your next Dark Citadel rally waits half as long.', tiles: tiles };
    case 'item_sanctuary_bell': {
      let n = 0;
      for (const m of state.marches || []) {
        if (marchPhase(m, now) === 'returning') continue;
        const t = recallMarch(nk, m, now, realmOfState(state));
        if (t) tiles.push(t);
        m.returnStartAt = Math.min(m.returnStartAt, now);
        m.returnAt = now;
        n++;
      }
      return { effect: `${n} march${n === 1 ? '' : 'es'} came home.`, tiles: tiles };
    }
    case 'item_rebirth_scroll': {
      const h = ownedHero(state, String(req.heroId || ''));
      if (!h) throw new Error('Choose one of your heroes.');
      if (h.level <= 1) throw new Error('That hero is already Lv.1.');
      if ((state as any).leadHeroId === h.heroId && (state.marches || []).length > 0) throw new Error('Bring your marches home before resetting the lead hero.');
      const refund = Math.max(0, Math.floor((h as any).goldSpent || 0));
      state.resources.gold += refund;
      withHeroMight(state, () => setOwnedHeroes(state, (state.unlockedHeroes as OwnedHero[]).map((x) => (x.heroId === h.heroId ? shallowWith(x, { level: 1, exp: 0, goldSpent: 0 }) : x))));
      return { effect: `${heroName(h.heroId)} is Lv.1 again. ${refund.toLocaleString()} Gold refunded.`, tiles: tiles };
    }
    default: {
      if (!timed) throw new Error('That item cannot be used here.');
      const key = signatureEffectKey(def.id);
      const until = Math.max(now, itemEffectUntil(state, key)) + timed;
      setItemEffect(state, key, until, now);
      return { effect: `${def.name} active for ${formatDuration(until - now)}.`, tiles: tiles };
    }
  }
}

function nationName(n: NationId | null): string {
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'no Nation';
}

function setCastleNation(nk: nkruntime.Nakama, userId: string, nation: NationId): void {
  const objs = nk.storageRead([{ collection: CASTLE_COLLECTION, key: userId, userId: SYSTEM_USER_ID }]);
  if (objs.length === 0) return;
  const t = objs[0].value as WorldTile;
  t.nation = nation;
  try {
    nk.storageWrite([{ collection: CASTLE_COLLECTION, key: userId, userId: SYSTEM_USER_ID, value: t, version: objs[0].version, permissionRead: 2, permissionWrite: 0 }]);
  } catch (e) {
    // the map label only; the next castle update writes it again
  }
}

// Scout intel under Phantom Banner: believable but false numbers (the same for one banner).
function phantomTroops(n: number, until: number): number {
  const k = 1.4 + ((until % 7) / 10); // 1.4x to 2.0x
  return Math.round((n * k + 40) / 10) * 10;
}

const rpcSignatureCatalog: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const inv = state.inventory || {};
  const effects: any[] = [];
  const e = ((state as any).itemEffects || {}) as { [k: string]: number };
  for (const k in e) if (e[k] > now) effects.push({ key: k, until: e[k] });
  return JSON.stringify({
    items: SIGNATURE_CATALOG.map((s) => ({ n: s.n, name: s.name, itemId: s.itemId || '', enabled: !!s.itemId, needs: s.needs || '', owned: s.itemId ? inv[s.itemId] || 0 : 0 })),
    enabled: SIGNATURE_CATALOG.filter((s) => !!s.itemId).length,
    total: SIGNATURE_CATALOG.length,
    effects: effects,
    choices: finalItemChoices(state, now),
    wallHp: wallHpPercent(state, now),
    warDrumArmed: !!(state as any).warDrumArmed,
    pausedBoosts: (state as any).pausedBoosts || null,
    chronicle: ((state as any).personalChronicle || []).slice().reverse()
  });
};

// ---------------------------------------------------------------- items 19, 22, 37 (package 45, second set)

const PAUSABLE_EFFECTS = ['battle_elixir'];
const PAUSE_KEEP_SEC = 7 * 86400;

// Timekeeper's Hourglass: start the paused boosts again (free; paused boosts are kept 7 days).
const rpcBoostsResume: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const p = (state as any).pausedBoosts as { at: number; left: { [k: string]: number } } | undefined;
  if (!p) throw new Error('No boosts are paused.');
  delete (state as any).pausedBoosts;
  const resumed: string[] = [];
  if (now - p.at <= PAUSE_KEEP_SEC) {
    for (const k in p.left) {
      if (k === 'anti_scout') {
        const b = state.activeBuffs || { shieldUntil: 0, antiScoutUntil: 0, guardiansSealArmed: false };
        state.activeBuffs = { shieldUntil: b.shieldUntil, antiScoutUntil: Math.max(now, b.antiScoutUntil) + p.left[k], guardiansSealArmed: b.guardiansSealArmed };
      } else setItemEffect(state, k, Math.max(now, itemEffectUntil(state, k)) + p.left[k], now);
      resumed.push(k.replace(/_/g, ' '));
    }
  }
  saveKingdom(nk, state.userId, state);
  return respond(state, { resumed: resumed });
};

// Signal Flare: a Guild-only map marker for 1 hour, at most 3 live per Guild.
function fireSignalFlare(nk: nkruntime.Nakama, state: KingdomState, req: any, now: number): string {
  const x = Math.floor(Number(req.x)), y = Math.floor(Number(req.y));
  if (!isFinite(x) || !isFinite(y) || x < 0 || y < 0 || x >= MAP_W || y >= MAP_W) throw new Error('Choose a spot on the map for the flare.');
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  const live = t.doc.flares.filter((f) => f.until > now);
  const mine = live.filter((f) => f.guildId === state.guildId);
  const keep = mine.length >= 3 ? live.filter((f) => f !== mine[0]) : live; // the oldest of the Guild's flares burns out
  const label = String(req.label || '').trim().slice(0, 30);
  t.doc.flares = keep.concat([{ guildId: state.guildId as string, x: x, y: y, by: playerName(state), label: label ? filterWords(label) : '', until: now + 3600 }]);
  writeTactics(nk, realm, t.doc, t.version);
  return `Signal Flare over (${x}, ${y}) for 1 hour. Your Guild sees it on the map.`;
}

// Guild Muster Notice: an officer mails every member who has not answered an operation.
const rpcGuildMuster: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (state, g, me, b, req, now) => {
    requirePerm(me, 'pin_rally', 'send a Muster Notice');
    if (((state.inventory || {})['item_guild_muster_notice'] || 0) < 1) throw new Error('You have no Guild Muster Notice.');
    const op = b.ops.filter((o) => o.id === String(req.opId || ''))[0];
    if (!op || opStatus(g, op).status !== 'scheduled') throw new Error('Choose an operation that is still scheduled.');
    const kingdoms: KingdomState[] = [state];
    for (const m of g.members) {
      if (m.userId === state.userId || op.rsvps[m.userId]) continue;
      const k = loadKingdom(nk, m.userId);
      if (!k) continue;
      addMail(k, { category: 'system', title: `Muster: ${op.title}`, body: `${me.name} calls you to answer "${op.title}" on the Guild Operations Board (starts ${formatDuration(Math.max(0, op.startAt - now))} from the notice).` }, now);
      kingdoms.push(k);
    }
    addItems(state, { item_guild_muster_notice: -1 });
    addGuildLog(g, { at: now, userId: me.userId, name: me.name, kind: 'board', text: `${me.name} sent a Muster Notice for ${op.title}.`, points: 0 });
    return { kingdoms: kingdoms, result: { mustered: kingdoms.length - 1 } };
  });
};

// Tactical Retrain Scroll: when the 4 hours end, the retrained troops change back (as many as are at home).
function settleRetrain(state: KingdomState, now: number): void {
  const r = (state as any).retrain;
  if (!r || r.until > now) return;
  const t: any = shallowWith(state.troops, {});
  const back = Math.min(r.count, t[r.to] || 0);
  t[r.to] -= back;
  t[r.from] += back;
  state.troops = t;
  delete (state as any).retrain;
}
