// Package 44: progression and world expansion. Each part is its own release (design §16, plan F),
// so each has a GM switch (`gm_expansion`, audited) and stays off until turned on:
//   castle30   Castle and buildings to Lv.30
//   t5         Tier 5 troops (Military research, Castle 30 and Academy 25)
//   awakening  Hero Awakening: a 5-star hero at its level cap becomes Mythic (+10 level cap, +20% passive)
//   capture    Leader capture and ransom after a winning castle attack
//   replays    Shareable battle replays of castle attacks
//   comeback   Returning-player event: 7 daily gifts after 14 days away
//   gazette    Weekly Kingdom Gazette
//   roster50   Five more heroes for each launch nation (heroes_waves.ts; draft texts)
//   nations4   Thailand, Vietnam, Ottoman/Turkey and Britain with ten heroes each (draft texts)
//   blessings  The King's Heritage Blessing for the whole Kingdom (royal_realm.ts)
//   rivalry    Spirit of Resistance, Kingdom Relics, Underdog Resistance and Kings' Council pacts (rivalry.ts)
//   territory  +5% defense for a castle inside its own Guild's territory (map_life.ts)
//   biomes, mercenaries, behemoths  the wilds (wilds.ts)
//   glory      War Report Cards, Rally Break, the Golden Tri-Realm Trophy and the Supreme Emperor (war_glory.ts)
//   emperor    the Grand Emperor's 90-day reign: Royal Titles, Global Festival, Gift Chests (war_glory.ts)
//   clash      KvK Clash of Realms: themed prep days, War Buff, Unity Lock, teleports, MVPs, brackets (kvk_clash.ts)
// Blitz Kingdoms are in blitz.ts with their own GM call (`gm_blitz`).

const EXPANSION_COLLECTION = 'expansion';
const EXPANSION_KEY = 'flags';
const EXPANSION_PARTS = ['castle30', 't5', 'awakening', 'capture', 'replays', 'comeback', 'gazette', 'roster50', 'nations4', 'blessings', 'rivalry', 'territory', 'biomes', 'mercenaries', 'behemoths', 'glory', 'emperor', 'clash'];
const REPLAY_COLLECTION = 'battle_replays';
const RANSOM_COLLECTION = 'ransom_credits';
const CAPTIVE_SEC = 24 * 3600;
const COMEBACK_AWAY_SEC = 14 * 86400;
const COMEBACK_DAYS = 7;
const AWAKEN_SHARDS = 100;
const AWAKEN_GOLD = 50000;

type ExpansionFlags = { [part: string]: boolean };

function readExpansionFlags(nk: nkruntime.Nakama): ExpansionFlags {
  const o = nk.storageRead([{ collection: EXPANSION_COLLECTION, key: EXPANSION_KEY, userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  const out: ExpansionFlags = {};
  for (const p of EXPANSION_PARTS) out[p] = !!v[p];
  return out;
}

// Copied onto the castle each time it is loaded for its owner, so city and research rules can read it.
function syncExpansionFlags(nk: nkruntime.Nakama, state: KingdomState): void {
  (state as any).expansionFlags = readExpansionFlags(nk);
  syncBlitz(nk, state); // a Blitz castle closes with its season
  syncDecree(nk, state); // package 43: the King's decree
  syncBlessing(nk, state); // package 56: the King's Heritage Blessing
  syncRivalry(nk, state); // package 57: Kingdom Relics
  syncTerritory(nk, state); // package 58: Guild territory
  syncGlory(nk, state); // package 60: Supreme Emperor, Global Festival, Royal Titles
  syncShrines(nk, state); // package 42: shrines held by the castle's Guild
  settleRetrain(state, nowSeconds()); // package 45: Tactical Retrain Scroll ends
  settleBounty(state, nowSeconds()); // package 45: an unclaimed bounty comes home
}

function expansionOn(state: KingdomState, part: string): boolean {
  const f = (state as any).expansionFlags as ExpansionFlags | undefined;
  return !!(f && f[part]);
}

function cityMaxLevel(state: KingdomState): number {
  return expansionOn(state, 'castle30') ? 30 : 25;
}

// Troop tier research goes to Tier 5 with the t5 switch, Castle 30 and Academy 25.
function researchMaxLevelOf(state: KingdomState, n: ResearchNode): number {
  if (n.unit === 'tier' && expansionOn(state, 't5') && state.buildings.castle.level >= 30) return 4;
  return n.maxLevel;
}

function heroAwakened(h: any): boolean {
  return !!(h && h.awakened);
}

// ---------------------------------------------------------------- Awakening

const rpcHeroAwaken: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  if (!expansionOn(state, 'awakening')) throw new Error('Hero Awakening is not open yet.');
  const req = parsePayload(payload);
  const def = heroDef(String(req.heroId || ''));
  const h = def ? ownedHero(state, def.id) : null;
  if (!def || !h) throw new Error('Recruit the hero first.');
  if (heroAwakened(h)) throw new Error(`${def.name} is already Mythic.`);
  if ((h.stars || 1) < HERO_MAX_STARS) throw new Error(`Awakening needs ${HERO_MAX_STARS} stars.`);
  if (h.level < heroLevelCap(h.stars || 1)) throw new Error(`Raise ${def.name} to Lv.${heroLevelCap(h.stars || 1)} first.`);
  const shardKey = `shard_${def.id}`;
  const have = (state.inventory || {})[shardKey] || 0;
  if (have < AWAKEN_SHARDS) throw new Error(`Awakening needs ${AWAKEN_SHARDS} ${def.name} shards (you have ${have}).`);
  if (state.resources.gold < AWAKEN_GOLD) throw new Error(`Awakening needs ${AWAKEN_GOLD.toLocaleString()} Gold.`);
  state.resources.gold -= AWAKEN_GOLD;
  addItems(state, { [shardKey]: -AWAKEN_SHARDS } as { [id: string]: number });
  withHeroMight(state, () => setOwnedHeroes(state, (state.unlockedHeroes as OwnedHero[]).map((x) => (x.heroId === def.id ? shallowWith(x, { awakened: true }) : x))));
  saveKingdom(nk, state.userId, state);
  return heroRespond(state, nowSeconds(), { awakened: def.id, levelCap: heroCapOf(shallowWith(h, { awakened: true })) });
};

// Level cap with Awakening (+10).
function heroCapOf(h: { stars?: number; awakened?: boolean }): number {
  return heroLevelCap(h.stars || 1) + (heroAwakened(h) ? 10 : 0);
}

// ---------------------------------------------------------------- capture and ransom

interface Captive { heroId: string; heroName: string; byId: string; byName: string; at: number; until: number; ransomGold: number }

function captiveOf(state: KingdomState, now: number): Captive | null {
  const c = (state as any).captive as Captive | undefined;
  return c && c.until > now ? c : null;
}

// A captured lead hero does not lead (hunts, attacks, defense) until ransomed or released.
function leadHeroCaptured(state: KingdomState, heroId: string, now: number): boolean {
  const c = captiveOf(state, now);
  return !!c && c.heroId === heroId;
}

// Called when a castle attack wins. Returns a report line, or ''.
function captureAfterVictory(attacker: KingdomState, defender: KingdomState, at: number): string {
  if (!expansionOn(attacker, 'capture') || captiveOf(defender, at)) return '';
  const lead = starterHeroOf(defender);
  if (!lead) return '';
  const name = heroName(lead.heroId);
  const c: Captive = { heroId: lead.heroId, heroName: name, byId: attacker.userId, byName: attacker.castleName || playerName(attacker), at: at, until: at + CAPTIVE_SEC, ransomGold: 1000 * Math.max(1, lead.level) };
  (defender as any).captive = c;
  setItemEffect(attacker, 'war_trophy', at + CAPTIVE_SEC, at);
  return `${name} was captured. Ransom: ${c.ransomGold.toLocaleString()} Gold, or wait 24 hours.`;
}

const rpcHeroRansom: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const c = captiveOf(state, now);
  const req = parsePayload(payload);
  if (req.pay === undefined) return respond(state, { captive: c, credits: ransomCredits(nk, state.userId) });
  if (!c) throw new Error('None of your heroes is held.');
  if (state.resources.gold < c.ransomGold) throw new Error(`The ransom is ${c.ransomGold.toLocaleString()} Gold.`);
  state.resources.gold -= c.ransomGold;
  delete (state as any).captive;
  // The captor collects the Gold with ransom_claim (one record per capture).
  nk.storageWrite([{ collection: RANSOM_COLLECTION, key: `${c.at}_${state.userId.slice(0, 8)}`, userId: c.byId, value: { gold: c.ransomGold, from: state.castleName || playerName(state), heroName: c.heroName, at: now }, version: '*', permissionRead: 1, permissionWrite: 0 }]);
  saveKingdom(nk, state.userId, state);
  return respond(state, { ransomed: c.heroName, paid: c.ransomGold });
};

function ransomCredits(nk: nkruntime.Nakama, userId: string): any[] {
  return (nk.storageList(userId, RANSOM_COLLECTION, 100).objects || []).map((o) => shallowWith(o.value, { key: o.key }));
}

const rpcRansomClaim: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const list = nk.storageList(state.userId, RANSOM_COLLECTION, 100).objects || [];
  if (!list.length) return respond(state, { claimed: 0 });
  let gold = 0;
  for (const o of list) gold += Math.max(0, Math.floor((o.value as any).gold || 0));
  state.resources.gold += gold;
  // Delete the records and save the castle together: a retry finds nothing left to claim.
  const kVersion = state._version ? state._version : '*';
  delete state._version;
  bumpRev(state);
  nk.storageWrite([{ collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: state.userId, value: state, version: kVersion, permissionRead: 1, permissionWrite: 0 }]);
  nk.storageDelete(list.map((o) => ({ collection: RANSOM_COLLECTION, key: o.key, userId: state.userId, version: o.version })));
  return respond(state, { claimed: gold });
};

// ---------------------------------------------------------------- battle replays

// Saved when a castle attack resolves; anyone with the id can watch (share link).
function saveReplay(nk: nkruntime.Nakama, attacker: KingdomState, defender: KingdomState, marchId: string, f: any, at: number): string {
  if (!expansionOn(attacker, 'replays')) return '';
  const id = `r_${marchId.replace(/[^A-Za-z0-9_]/g, '')}`;
  const atk = Number(f.power) || 0;
  const def = Number(f.defense && f.defense.total) || 0;
  // Five rounds: each side's strength falls toward the result the server fixed.
  const rounds: any[] = [];
  const atkEnd = 1 - (Number(f.attackerWoundPercent) || 0) / 100;
  const defEnd = 1 - (Number(f.defenderWoundPercent) || 0) / 100;
  for (let i = 1; i <= 5; i++) rounds.push({ round: i, attacker: Math.round(atk * (1 - (1 - atkEnd) * i / 5)), defender: Math.round(def * (1 - (1 - defEnd) * i / 5)) });
  const doc = {
    id: id, at: at, victory: !!f.victory,
    attacker: { name: attacker.castleName || playerName(attacker), nation: attacker.nation, troops: f.troops, power: atk, hero: f.cond && f.cond.heroName ? f.cond.heroName : '' },
    defender: { name: defender.castleName || playerName(defender), nation: defender.nation, power: def, wallPercent: f.defense ? f.defense.wallPercent : 0, reinforcement: f.defense ? f.defense.reinforcement : 0 },
    ratio: f.ratio, rounds: rounds
  };
  nk.storageWrite([{ collection: REPLAY_COLLECTION, key: id, userId: SYSTEM_USER_ID, value: doc, permissionRead: 2, permissionWrite: 0 }]);
  return id;
}

const rpcReplayView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  const id = String(parsePayload(payload).id || '');
  if (!/^r_[A-Za-z0-9_]{4,80}$/.test(id)) throw new Error('That replay link is not valid.');
  const o = nk.storageRead([{ collection: REPLAY_COLLECTION, key: id, userId: SYSTEM_USER_ID }]);
  if (!o.length) throw new Error('That replay no longer exists.');
  return JSON.stringify({ replay: o[0].value });
};

// ---------------------------------------------------------------- returning players

const COMEBACK_GIFTS: { [day: number]: { resources?: { [k: string]: number }; items?: { [id: string]: number } } } = {
  1: { resources: { food: 20000, timber: 20000 }, items: { item_speedup_15m: 4 } },
  2: { items: { item_peace_shield_8h: 1 } },
  3: { resources: { gold: 10000 }, items: { item_speedup_15m: 6 } },
  4: { items: { item_builder_contract_24h: 1 } },
  5: { resources: { food: 40000, timber: 40000, stone: 10000 } },
  6: { items: { item_speedup_15m: 10, item_fortune_incense: 1 } },
  7: { resources: { gems: 200 }, items: { item_banner_scroll: 1 } }
};

// On load: after 14 days away, a 7-day comeback event starts.
function touchComeback(state: KingdomState, now: number): void {
  const last = Number((state as any).lastSeenAt || 0);
  if (expansionOn(state, 'comeback') && last > 0 && now - last >= COMEBACK_AWAY_SEC) {
    (state as any).comeback = { startedAt: now, awayDays: Math.floor((now - last) / 86400), claimed: [] };
  }
  (state as any).lastSeenAt = now;
}

function comebackView(state: KingdomState, now: number): any {
  const c = (state as any).comeback;
  if (!c || now >= c.startedAt + COMEBACK_DAYS * 86400) return null;
  const today = Math.floor((now - c.startedAt) / 86400) + 1;
  const days: any[] = [];
  for (let d = 1; d <= COMEBACK_DAYS; d++) days.push({ day: d, gift: COMEBACK_GIFTS[d], claimed: c.claimed.indexOf(d) >= 0, open: d <= today });
  return { startedAt: c.startedAt, endsAt: c.startedAt + COMEBACK_DAYS * 86400, awayDays: c.awayDays, today: today, days: days };
}

const rpcComeback: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const req = parsePayload(payload);
  const v = comebackView(state, now);
  if (req.day === undefined) return respond(state, { comeback: v });
  if (!v) throw new Error('There is no welcome-back event for you right now.');
  const day = Math.floor(Number(req.day));
  const d = v.days.filter((x: any) => x.day === day)[0];
  if (!d) throw new Error('Choose a day from 1 to 7.');
  if (!d.open) throw new Error(`Day ${day} opens tomorrow or later.`);
  if (d.claimed) return respond(state, { comeback: v, already: true });
  const g = COMEBACK_GIFTS[day];
  for (const k in g.resources || {}) (state.resources as any)[k] = ((state.resources as any)[k] || 0) + (g.resources as any)[k];
  if (g.items) addItems(state, g.items);
  (state as any).comeback.claimed = (state as any).comeback.claimed.concat([day]);
  saveKingdom(nk, state.userId, state);
  return respond(state, { comeback: comebackView(state, now), claimedDay: day });
};

// ---------------------------------------------------------------- Kingdom Gazette

const rpcKingdomGazette: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  if (!expansionOn(state, 'gazette')) throw new Error('The Kingdom Gazette is not published yet.');
  const now = nowSeconds();
  const realm = realmOfState(state);
  const weekStart = now - (((now / 86400 + 3) % 7) * 86400) - (now % 86400); // Monday 00:00 UTC
  const ws = Math.floor(weekStart);
  ensureBoards(nk, realm);
  const chron = readChronicle(nk, realm).doc;
  const news = (chron ? chron.entries : []).filter((e) => e.at >= ws).sort((a, b) => b.at - a.at).slice(0, 10).map((e) => ({ at: e.at, kind: e.kind, text: e.text }));
  const might = boardRows(nk, boardId(BOARD_MIGHT, realm), '', 3).top.map((r) => ({ rank: r.rank, name: r.name, might: r.score }));
  const newLords = nk.sqlQuery(
    "SELECT count(*) AS n FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $3 AND create_time >= to_timestamp($4)",
    [CASTLE_COLLECTION, SYSTEM_USER_ID, realm, ws]
  );
  const war = readWar(nk, now, realm).war;
  return respond(state, {
    gazette: {
      realm: realm, weekStart: ws, issue: Math.floor(ws / (7 * 86400)),
      headline: news.length ? news[0].text : `A quiet week in Kingdom ${realm}.`,
      news: news, mightLeaders: might, newLords: Number((newLords[0] || {}).n) || 0,
      throneWar: war ? { phase: (war as any).phase || '', startsAt: (war as any).battleStartAt || 0 } : null
    }
  });
};

// ---------------------------------------------------------------- GM

const rpcGmExpansion: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const gm = requireGm(ctx, nk);
  const req = parsePayload(payload);
  const flags = readExpansionFlags(nk);
  if (req.flags) {
    const reason = gmReason(req);
    for (const p in req.flags) {
      if (EXPANSION_PARTS.indexOf(p) < 0) throw new Error(`Unknown part: ${p}.`);
      flags[p] = !!req.flags[p];
    }
    nk.storageWrite([{ collection: EXPANSION_COLLECTION, key: EXPANSION_KEY, userId: SYSTEM_USER_ID, value: flags, permissionRead: 0, permissionWrite: 0 }]);
    opsAudit(nk, 'gm', gm.userId, 'expansion_flags', { flags: flags, reason: reason }, nowSeconds());
  }
  return JSON.stringify({ flags: flags, parts: EXPANSION_PARTS, notBuilt: [] as string[] });
};

// Local dev only: pretend the player was away (comeback) or release a captive.
const rpcDevExpansion: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.awayDays) (state as any).lastSeenAt = nowSeconds() - Math.floor(Number(req.awayDays)) * 86400;
  if (req.comebackShiftDays) (state as any).comeback.startedAt -= Math.floor(Number(req.comebackShiftDays)) * 86400;
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ ok: true });
};
