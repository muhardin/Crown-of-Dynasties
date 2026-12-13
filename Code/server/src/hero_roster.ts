// Package 20: nations and heroes.
//
// The 25 Launch Heroes (5 per nation, LAUNCH_HEROES in heroes.ts) become a full roster:
//   * Acquisition with no random draws. Every earnable hero has one named path:
//       - Starters of other nations: Tavern exchange for Gold.
//       - Campaign heroes: shards from campaign victories, sent to the hero the player chooses.
//       - Guild heroes: Tavern exchange for Guild Merit, earned by donating to your Guild.
//       - Every earnable hero: one free Tavern pick a day (2 shards of the player's choice).
//     10 shards recruit a hero. The 7 premium heroes are listed as proposed and are not on sale:
//     no offer is active until the economy package passes its fair-play review.
//   * Stars 1-5 from shards. Stars raise the level cap (20 at 1 star, +10 a star) and the passive.
//   * Lead hero (marches) and Governor (city). A hero's passive works in the slot it belongs to:
//     army passives while leading, city passives while governing.
//   * Might from every hero's level and stars. Lore chapters open at Lv.5 and 3 stars.

const HERO_RECRUIT_SHARDS = 10;
const HERO_STAR_SHARDS = [0, 10, 20, 40, 80]; // to reach 2, 3, 4, 5 stars
const HERO_MAX_STARS = 5;
const HERO_PASSIVE_STAR_MULT = [1, 1.25, 1.5, 1.75, 2];
const TAVERN_DAILY_SHARDS = 2;
const TAVERN_GOLD_PER_SHARD = 2000; // other nations' starters
const TAVERN_GOLD_DAILY_LIMIT = 10;
const TAVERN_MERIT_PER_SHARD = 5; // Guild heroes
const GUILD_MERIT_PER_GOLD = 1000; // 1 Guild Merit per 1,000 of anything donated
const CAMPAIGN_SHARDS_FIRST = 5;
const CAMPAIGN_SHARDS_REPLAY = 1;
const CAMPAIGN_REPLAY_SHARDS_DAILY = 10;

const ARMY_PASSIVES = ['infantry_attack', 'ranged_attack', 'cavalry_attack', 'infantry_hp', 'cavalry_hp', 'rally_attack', 'rally_capacity'];

const PASSIVE_TEXT: { [type: string]: string } = {
  infantry_attack: 'Infantry power in marches this hero leads',
  ranged_attack: 'Ranged power in marches this hero leads',
  cavalry_attack: 'Cavalry power in marches this hero leads',
  infantry_hp: 'Infantry toughness (half counts as power) in marches this hero leads',
  cavalry_hp: 'Cavalry toughness (half counts as power) in marches this hero leads',
  rally_attack: 'All troop power in marches this hero leads',
  rally_capacity: 'All troop power in marches this hero leads (rally size arrives with Guild progression)',
  construction_speed: 'faster construction while Governor',
  research_speed: 'faster research while Governor',
  gathering_speed: 'Food and Timber production while Governor',
  gold_production: 'Gold production while Governor',
  hospital_healing: 'faster healing while Governor',
  garrison_defense: 'castle garrison defense while Governor'
};

interface OwnedHero {
  heroId: string;
  level: number;
  stars: number;
  exp?: number;
  goldSpent?: number; // Gold paid for levels, refunded by the Rebirth Scroll (package 45)
}

function heroDef(id: string): HeroDefinition | null {
  return ALL_HEROES.filter((h) => h.id === id)[0] || null;
}

function ownedHero(state: KingdomState, id: string): OwnedHero | null {
  return (state.unlockedHeroes.filter((h) => h.heroId === id)[0] as OwnedHero) || null;
}

function heroLevelCap(stars: number): number {
  return 20 + 10 * (Math.max(1, Math.min(HERO_MAX_STARS, stars)) - 1);
}

function isArmyPassive(type: string): boolean {
  return ARMY_PASSIVES.indexOf(type) >= 0;
}

function heroPassivePercent(def: HeroDefinition, stars: number): number {
  return Math.round(def.skills.armyBuffPercent * HERO_PASSIVE_STAR_MULT[Math.max(1, Math.min(HERO_MAX_STARS, stars)) - 1]);
}

function heroMight(def: HeroDefinition, h: OwnedHero): number {
  return Math.round(def.basePower * (1 + 0.1 * (h.level - 1)) * (1 + 0.5 * (h.stars - 1)));
}

function rosterMight(state: KingdomState): number {
  let m = 0;
  for (let i = 0; i < state.unlockedHeroes.length; i++) {
    const d = heroDef(state.unlockedHeroes[i].heroId);
    if (d) m += heroMight(d, state.unlockedHeroes[i] as OwnedHero);
  }
  return m;
}

function shardKey(heroId: string): string {
  return 'shard_' + heroId;
}

function shardsOf(state: KingdomState, heroId: string): number {
  return (state.inventory || {})[shardKey(heroId)] || 0;
}

// Adds hero Might changes to the kingdom's Might.
function withHeroMight(state: KingdomState, change: () => void): void {
  const before = rosterMight(state);
  change();
  state.might += rosterMight(state) - before;
}

function setOwnedHeroes(state: KingdomState, list: OwnedHero[]): void {
  state.unlockedHeroes = list.map((h) => {
    const o: any = { heroId: h.heroId, level: h.level, stars: h.stars, exp: h.exp || 0 };
    if (h.goldSpent) o.goldSpent = h.goldSpent;
    if ((h as any).awakened) o.awakened = true; // package 44
    return o;
  }) as any;
}

// ---------------------------------------------------------------- slots and passives

function governorHero(state: KingdomState): OwnedHero | null {
  const id = (state as any).governorHeroId as string | undefined;
  return id ? ownedHero(state, id) : null;
}

// A city passive (construction_speed, research_speed, ...) of the Governor.
function governorPercent(state: KingdomState, type: string): number {
  const g = governorHero(state);
  if (!g) return 0;
  const d = heroDef(g.heroId);
  return d && d.skills.armyBuffType === type ? heroPassivePercent(d, g.stars) * (heroAwakened(g) ? 1.2 : 1) : 0;
}

function governorLabel(state: KingdomState): string {
  const g = governorHero(state);
  const d = g ? heroDef(g.heroId) : null;
  return d ? `Governor ${d.name}` : 'Governor';
}

// Army passive of the lead hero, by troop type (percent of that type's power).
function leadTypePercents(state: KingdomState): { infantry: number; ranged: number; cavalry: number } {
  const out = { infantry: 0, ranged: 0, cavalry: 0 };
  const h = starterHeroOf(state);
  const d = h ? heroDef(h.heroId) : null;
  if (!h || !d || !isArmyPassive(d.skills.armyBuffType)) return out;
  const p = heroPassivePercent(d, h.stars || 1) * (heroAwakened(h) ? 1.2 : 1); // Mythic +20% (package 44)
  const t = d.skills.armyBuffType;
  if (t === 'infantry_attack') out.infantry = p;
  else if (t === 'ranged_attack') out.ranged = p;
  else if (t === 'cavalry_attack') out.cavalry = p;
  else if (t === 'infantry_hp') out.infantry = Math.round(p / 2);
  else if (t === 'cavalry_hp') out.cavalry = Math.round(p / 2);
  else { out.infantry = p; out.ranged = p; out.cavalry = p; }
  return out;
}

// ---------------------------------------------------------------- acquisition

function acquisitionText(def: HeroDefinition, state: KingdomState): string {
  if (def.acquisition === 'premium_pack') return 'Proposed premium hero. Not on sale: offers wait for the fair-play review.';
  if (def.acquisition === 'free_starter') return def.nation === state.nation ? 'Your starting hero.' : `Tavern: ${TAVERN_GOLD_PER_SHARD.toLocaleString()} Gold a shard (${TAVERN_GOLD_DAILY_LIMIT} a day), or the free daily pick.`;
  if (def.acquisition === 'free_campaign') return `Campaign: ${CAMPAIGN_SHARDS_FIRST} shards per first clear, ${CAMPAIGN_SHARDS_REPLAY} per replay win (${CAMPAIGN_REPLAY_SHARDS_DAILY} a day) when chosen as the campaign target; or the free daily pick.`;
  return `Tavern: ${TAVERN_MERIT_PER_SHARD} Guild Merit a shard (donate to your Guild for Merit), or the free daily pick.`;
}

function earnable(def: HeroDefinition): boolean {
  return def.acquisition !== 'premium_pack';
}

interface HeroRosterState {
  day: number;
  dailyPickDone: boolean;
  goldShardsToday: number;
  campaignShardsToday: number;
  campaignTarget: string;
}

function rosterOf(state: KingdomState, now: number): HeroRosterState {
  const cur = (state as any).heroRoster as HeroRosterState | undefined;
  const day = dailyDayOf(now);
  const own = ALL_HEROES.filter((h) => h.nation === state.nation && h.acquisition === 'free_campaign')[0];
  const fallback = own ? own.id : (LAUNCH_HEROES.filter((h) => h.acquisition === 'free_campaign')[0] as HeroDefinition).id;
  if (!cur || cur.day !== day) {
    return { day: day, dailyPickDone: false, goldShardsToday: 0, campaignShardsToday: 0, campaignTarget: cur ? cur.campaignTarget || fallback : fallback };
  }
  return { day: cur.day, dailyPickDone: cur.dailyPickDone, goldShardsToday: cur.goldShardsToday, campaignShardsToday: cur.campaignShardsToday, campaignTarget: cur.campaignTarget || fallback };
}

function setRoster(state: KingdomState, r: HeroRosterState): void {
  (state as any).heroRoster = { day: r.day, dailyPickDone: r.dailyPickDone, goldShardsToday: r.goldShardsToday, campaignShardsToday: r.campaignShardsToday, campaignTarget: r.campaignTarget };
}

// Called from campaign_finish on a victory. Returns the shards given.
function grantCampaignShards(state: KingdomState, firstClear: boolean, now: number): { heroId: string; shards: number } | null {
  const r = rosterOf(state, now);
  let n = firstClear ? CAMPAIGN_SHARDS_FIRST : Math.min(CAMPAIGN_SHARDS_REPLAY, CAMPAIGN_REPLAY_SHARDS_DAILY - r.campaignShardsToday);
  if (n <= 0) return null;
  if (!firstClear) r.campaignShardsToday += n;
  addItems(state, { [shardKey(r.campaignTarget)]: n });
  setRoster(state, r);
  return { heroId: r.campaignTarget, shards: n };
}

// Called from guild_donate.
function grantGuildMerit(state: KingdomState, donated: number): number {
  const n = Math.floor(donated / GUILD_MERIT_PER_GOLD);
  if (n > 0) addItems(state, { guild_merit: n });
  return n;
}

// ---------------------------------------------------------------- views

function heroCard(state: KingdomState, def: HeroDefinition) {
  const h = ownedHero(state, def.id);
  const stars = h ? h.stars || 1 : 1;
  const shards = shardsOf(state, def.id);
  const needStar = h && stars < HERO_MAX_STARS ? HERO_STAR_SHARDS[stars] : 0;
  const lead = starterHeroOf(state);
  const passive = heroPassivePercent(def, stars) * (heroAwakened(h) ? 1.2 : 1);
  return {
    id: def.id, name: def.name, title: def.title, nation: def.nation, rarity: def.rarity, role: def.role, acquisition: def.acquisition,
    premium: def.acquisition === 'premium_pack', earnable: earnable(def), howToGet: acquisitionText(def, state),
    owned: !!h, level: h ? h.level : 0, stars: h ? stars : 0, levelCap: h ? heroCapOf(h) : heroLevelCap(stars), awakened: heroAwakened(h), might: h ? heroMight(def, h) : 0,
    shards: shards, shardsToRecruit: h ? 0 : HERO_RECRUIT_SHARDS, shardsToStar: needStar,
    canRecruit: !h && earnable(def) && shards >= HERO_RECRUIT_SHARDS,
    canStar: !!h && stars < HERO_MAX_STARS && shards >= needStar,
    levelCost: h && h.level < heroCapOf(h) ? 200 * h.level : 0,
    isLead: !!(h && lead && lead.heroId === def.id), isGovernor: (state as any).governorHeroId === def.id,
    skills: {
      ultimateName: def.skills.ultimateName, ultimateDesc: def.skills.ultimateDesc,
      passiveType: def.skills.armyBuffType, passiveSlot: isArmyPassive(def.skills.armyBuffType) ? 'lead' : 'governor',
      passivePercent: passive, passiveText: `+${passive}% ${PASSIVE_TEXT[def.skills.armyBuffType] || def.skills.armyBuffType}`
    },
    stats: def.stats, quote: def.quote,
    lore: [
      { chapter: 1, text: def.lore.chapter1, open: true, needs: '' },
      { chapter: 2, text: h && h.level >= 5 ? def.lore.chapter2 : '', open: !!(h && h.level >= 5), needs: 'Lv.5' },
      { chapter: 3, text: h && stars >= 3 ? def.lore.chapter3 : '', open: !!(h && stars >= 3), needs: '3 stars' }
    ]
  };
}

function heroRosterView(state: KingdomState, now: number) {
  const r = rosterOf(state, now);
  const nations = nationsOn((state as any).expansionFlags);
  // Released heroes, and any other hero this castle already owns.
  const pool = ALL_HEROES.filter((h) => heroReleased(state, h.id) || !!ownedHero(state, h.id));
  const tavern = (state.buildings as any).tavern ? (state.buildings as any).tavern.level : 0;
  return {
    nations: nations.map((n) => ({ id: n, name: NATION_NAMES[n], heroes: pool.filter((h) => h.nation === n).map((h) => heroCard(state, h)) })),
    owned: state.unlockedHeroes.length,
    total: pool.length,
    earnableTotal: pool.filter(earnable).length,
    heroMight: rosterMight(state),
    leadHeroId: (starterHeroOf(state) || { heroId: '' }).heroId,
    governorHeroId: (state as any).governorHeroId || '',
    tavern: {
      level: tavern, dailyPickDone: r.dailyPickDone, dailyShards: TAVERN_DAILY_SHARDS,
      goldPerShard: TAVERN_GOLD_PER_SHARD, goldShardsLeft: TAVERN_GOLD_DAILY_LIMIT - r.goldShardsToday,
      meritPerShard: TAVERN_MERIT_PER_SHARD, merit: (state.inventory || {})['guild_merit'] || 0, inGuild: !!(state as any).guildId
    },
    campaignTarget: r.campaignTarget,
    campaignShardsLeft: CAMPAIGN_REPLAY_SHARDS_DAILY - r.campaignShardsToday,
    offers: [] as string[] // no premium offer is active (fair-play review pending, package 26)
  };
}

function heroRespond(state: KingdomState, now: number, extra: object): string {
  const out: any = { roster: heroRosterView(state, now) };
  for (const k in extra) out[k] = (extra as any)[k];
  return respond(state, out);
}

// ---------------------------------------------------------------- RPCs

const rpcHeroRoster: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, nowSeconds(), {});
};

const rpcHeroRecruit: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string } = parsePayload(payload);
  const def = heroDef(req.heroId || '');
  if (!def || !heroReleased(state, def.id)) throw new Error('Unknown hero.');
  if (ownedHero(state, def.id)) throw new Error(`${def.name} already serves you.`);
  // Package 33: a banner Legendary is recruitable from shards once the banner and its Guild Shop counter are open.
  if (!earnable(def) && !bannerHeroRecruitable(nk, def.id)) throw new Error(`${def.name} is a proposed premium hero and is not on sale.`);
  if (shardsOf(state, def.id) < HERO_RECRUIT_SHARDS) throw new Error(`Recruiting ${def.name} needs ${HERO_RECRUIT_SHARDS} shards; you have ${shardsOf(state, def.id)}.`);
  addItems(state, { [shardKey(def.id)]: -HERO_RECRUIT_SHARDS });
  withHeroMight(state, () => setOwnedHeroes(state, (state.unlockedHeroes as OwnedHero[]).concat([{ heroId: def.id, level: 1, stars: 1, exp: 0 }])));
  trackQuest(state, 'recruit', 1);
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, nowSeconds(), { recruited: def.id });
};

const rpcHeroStarUp: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string } = parsePayload(payload);
  const def = heroDef(req.heroId || '');
  const h = def ? ownedHero(state, def.id) : null;
  if (!def || !h) throw new Error('Recruit the hero first.');
  const stars = h.stars || 1;
  if (stars >= HERO_MAX_STARS) throw new Error(`${def.name} already has ${HERO_MAX_STARS} stars.`);
  const need = HERO_STAR_SHARDS[stars];
  if (shardsOf(state, def.id) < need) throw new Error(`${stars + 1} stars needs ${need} ${def.name} shards; you have ${shardsOf(state, def.id)}.`);
  addItems(state, { [shardKey(def.id)]: -need });
  withHeroMight(state, () => setOwnedHeroes(state, (state.unlockedHeroes as OwnedHero[]).map((x) => (x.heroId === def.id ? shallowWith(x, { stars: stars + 1 }) : x))));
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, nowSeconds(), { heroId: def.id, stars: stars + 1 });
};

const rpcHeroLevelUp: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string } = parsePayload(payload);
  const def = heroDef(req.heroId || '');
  const h = def ? ownedHero(state, def.id) : null;
  if (!def || !h) throw new Error('Recruit the hero first.');
  const cap = heroCapOf(h);
  if (h.level >= cap) throw new Error(`${def.name} is at the Lv.${cap} cap for ${h.stars || 1} stars. Add a star to raise it.`);
  const cost = 200 * h.level;
  if (state.resources.gold < cost) throw new Error(`Not enough Gold. Needs ${cost.toLocaleString()}.`);
  state.resources.gold -= cost;
  withHeroMight(state, () => setOwnedHeroes(state, (state.unlockedHeroes as OwnedHero[]).map((x) => (x.heroId === def.id ? shallowWith(x, { level: x.level + 1, stars: x.stars || 1, goldSpent: (x.goldSpent || 0) + cost }) : x))));
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, nowSeconds(), { heroId: def.id, level: h.level + 1 });
};

const rpcHeroAssign: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string; slot?: string } = parsePayload(payload);
  const def = heroDef(req.heroId || '');
  if (!def || !ownedHero(state, def.id)) throw new Error('Recruit the hero first.');
  if (req.slot === 'lead') {
    if (state.marches && (state.marches as any[]).length > 0) throw new Error('Change the lead hero when no march is out.');
    (state as any).leadHeroId = def.id;
  } else if (req.slot === 'governor') {
    (state as any).governorHeroId = def.id;
  } else throw new Error('Choose lead or governor.');
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, nowSeconds(), { assigned: def.id, slot: req.slot });
};

// The Tavern: daily free pick, Gold exchange (starters) and Guild Merit exchange (Guild heroes).
const rpcTavernExchange: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string; mode?: string; shards?: number; requestId?: string } = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const def = heroDef(req.heroId || '');
  if (!def || !heroReleased(state, def.id)) throw new Error('Unknown hero.');
  if (!earnable(def)) throw new Error(`${def.name} is a proposed premium hero and is not on sale.`);
  const tavern = (state.buildings as any).tavern ? (state.buildings as any).tavern.level : 0;
  if (tavern < 1) throw new Error('Build the Tavern first (Castle Lv.7).');
  const r = rosterOf(state, now);
  let given = 0;
  if (req.mode === 'daily') {
    if (r.dailyPickDone) throw new Error('Today\'s free pick is taken. It returns after the daily reset.');
    r.dailyPickDone = true;
    given = TAVERN_DAILY_SHARDS;
  } else if (req.mode === 'gold') {
    if (def.acquisition !== 'free_starter') throw new Error('Gold buys shards of other nations\' starting heroes only.');
    const n = Math.max(1, Math.floor(req.shards || 1));
    if (n > TAVERN_GOLD_DAILY_LIMIT - r.goldShardsToday) throw new Error(`${TAVERN_GOLD_DAILY_LIMIT - r.goldShardsToday} Gold shards left today.`);
    if (state.resources.gold < n * TAVERN_GOLD_PER_SHARD) throw new Error(`Needs ${(n * TAVERN_GOLD_PER_SHARD).toLocaleString()} Gold.`);
    state.resources.gold -= n * TAVERN_GOLD_PER_SHARD;
    r.goldShardsToday += n;
    given = n;
  } else if (req.mode === 'merit') {
    if (def.acquisition !== 'free_guild') throw new Error('Guild Merit buys shards of Guild heroes only.');
    const n = Math.max(1, Math.floor(req.shards || 1));
    const merit = (state.inventory || {})['guild_merit'] || 0;
    if (merit < n * TAVERN_MERIT_PER_SHARD) throw new Error(`Needs ${n * TAVERN_MERIT_PER_SHARD} Guild Merit; you have ${merit}. Donate to your Guild for Merit.`);
    addItems(state, { guild_merit: -n * TAVERN_MERIT_PER_SHARD });
    given = n;
  } else throw new Error('Choose daily, gold or merit.');
  addItems(state, { [shardKey(def.id)]: given });
  setRoster(state, r);
  const result = { heroId: def.id, shards: given, mode: req.mode };
  logRequest(state, req.requestId, 'tavern_exchange', result);
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, now, { exchanged: result });
};

const rpcHeroCampaignTarget: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string } = parsePayload(payload);
  const def = heroDef(req.heroId || '');
  if (!def || def.acquisition !== 'free_campaign' || !heroReleased(state, def.id)) throw new Error('Choose a campaign hero.');
  const now = nowSeconds();
  const r = rosterOf(state, now);
  r.campaignTarget = def.id;
  setRoster(state, r);
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, now, {});
};

// Local dev: give shards or set a hero's level and stars.
const rpcDevHero: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req: { heroId?: string; shards?: number; level?: number; stars?: number; merit?: number; resetDay?: boolean } = parsePayload(payload);
  if (req.merit) addItems(state, { guild_merit: Math.floor(req.merit) });
  if (req.resetDay) (state as any).heroRoster = null;
  const def = heroDef(req.heroId || '');
  if (def && req.shards) addItems(state, { [shardKey(def.id)]: Math.floor(req.shards) });
  if (def && (req.level || req.stars)) {
    const h = ownedHero(state, def.id);
    if (!h) throw new Error('Not owned.');
    withHeroMight(state, () => setOwnedHeroes(state, (state.unlockedHeroes as OwnedHero[]).map((x) => (x.heroId === def.id
      ? { heroId: x.heroId, level: req.level || x.level, stars: req.stars || x.stars || 1, exp: x.exp } : x))));
  }
  saveKingdom(nk, ctx.userId as string, state);
  return heroRespond(state, nowSeconds(), {});
};
