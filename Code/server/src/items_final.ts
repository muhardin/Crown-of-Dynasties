// Package 45, last item set: the eight items that waited for another system, and those systems.
//   #14 Bounty Warrant: Gold on a lord who beat your castle in the last 48 hours. The Gold leaves
//       your castle at once; the first lord to beat the target within 24 hours gets 90% of it, or it
//       comes back. Anti-harassment rules: only against a recent raider, no own words, one bounty
//       per target, 48 hours of rest for the target after it ends, never through a protection.
//   #16 Festival Lantern: lights the Guild Hive (the land around your castle) for 2 hours: Guildmates
//       gather and heal 10% faster and each takes one gift chest.
//   #23 Pardon Decree: lifts a Royal Mark. The King can mark a lord for 24 hours (Outlaw: gathering
//       10% slower; Idle Captain: training 10% slower), two at a time, once a week per lord.
//   #30 Triumph Fireworks: a 30-minute show over your castle with 10 gifts for other lords.
//   #33 Chameleon Banner: other lords see another Nation's flag on your castle for 4 hours.
//   #34 Siege Engineer's Kit: castle attacks damage the Wall, which repairs itself 10% an hour; the
//       kit gives 50% back at once (12-hour cooldown).
//   #35 Dynasty Tailor Token: unlocks one hero outfit of your choice. No combat effect.
//   #38 Forge Pattern Voucher: unlocks one locked Forge pattern (materials still needed).

const BOUNTY_SEC = 24 * 3600;
const BOUNTY_RAID_WINDOW = 48 * 3600;
const BOUNTY_REST_SEC = 48 * 3600;
const BOUNTY_MIN = 2000;
const BOUNTY_MAX = 50000;
const LANTERN_SEC = 2 * 3600;
const LANTERN_PERCENT = 10;
const LANTERN_GIFT = { food: 3000, speedups: 2 };
const FIREWORK_SEC = 1800;
const FIREWORK_GIFTS = 10;
const FIREWORK_DAILY = 5;
const FIREWORK_MIN_CASTLE = 5;
const WALL_REPAIR_PER_HOUR = 10;
const SIEGE_KIT_WAIT_SEC = 12 * 3600;
const ROYAL_MARK_SEC = 24 * 3600;
const ROYAL_MARK_REST_SEC = 7 * 86400;
const ROYAL_MARKS_MAX = 2;
const ROYAL_MARK_MIN_CASTLE = 8;
const VOUCHER_HUNTS = 5;

interface FestivalLantern { until: number; by: string; x: number; y: number; claims: { [userId: string]: number } }
interface FireworkShow { id: string; ownerId: string; by: string; x: number; y: number; until: number; claims: { [userId: string]: number } }
interface Bounty { id: string; gold: number; byId: string; until: number }

const ROYAL_MARKS: { [id: string]: { name: string; effect: string } } = {
  outlaw: { name: 'Outlaw', effect: 'Gathering 10% slower' },
  idle_captain: { name: 'Idle Captain', effect: 'Training 10% slower' }
};

type ItemUse = { effect: string; writes: nkruntime.StorageWriteRequest[] };

function finalItemUnusable(state: KingdomState, id: string): string | null {
  const now = nowSeconds();
  switch (id) {
    case 'item_bounty_warrant':
      if (bountyPlacedOf(state)) return 'Your last bounty is still open.';
      return recentRaiders(state, now).length ? null : 'A bounty needs a lord who beat your castle in the last 48 hours.';
    case 'item_festival_lantern':
      return state.guildId ? null : 'Join a Guild to light its Hive.';
    case 'item_pardon_decree':
      return royalMarkOf(state, now) ? null : 'You carry no Royal Mark.';
    case 'item_triumph_fireworks': {
      const wait = Number((state as any).fireworksAt || 0) + 86400 - now;
      return wait > 0 ? `One show a day: the next in ${formatDuration(wait)}.` : null;
    }
    case 'item_siege_engineers_kit': {
      const ready = Number((state as any).siegeKitReadyAt || 0);
      if (ready > now) return `The engineers are ready again in ${formatDuration(ready - now)}.`;
      return wallHpPercent(state, now) < 100 ? null : 'Your Wall is whole.';
    }
    case 'item_tailor_token':
      return COSMETICS.some((c) => c.slot === 'hero' && !ownsCosmetic(state, c.id)) ? null : 'You own every hero outfit.';
    case 'item_forge_voucher':
      return FORGE_RECIPES.some((r) => !!r.pattern && !patternOpen(state, r)) ? null : 'Every Forge pattern is already open.';
    default:
      return null;
  }
}

// Returns null when the item is not one of this set.
function useFinalItem(nk: nkruntime.Nakama, state: KingdomState, id: string, req: any, now: number): ItemUse | null {
  switch (id) {
    case 'item_bounty_warrant': return placeBounty(nk, state, String(req.targetUserId || ''), Number(req.gold), now);
    case 'item_festival_lantern': return lightLantern(nk, state, now);
    case 'item_pardon_decree': {
      const m = royalMarkOf(state, now) as any;
      delete (state as any).royalMark;
      const c = readCourt(nk, realmOfState(state));
      (c.court as any).marks = (((c.court as any).marks || []) as any[]).filter((x) => x.userId !== state.userId);
      return { effect: `Pardoned: the mark of the ${ROYAL_MARKS[m.mark].name} is lifted.`, writes: [{ collection: EVENTS_COLLECTION, key: realmKey(realmOfState(state), ROYAL_KEY), userId: SYSTEM_USER_ID, value: c.court, version: c.version, permissionRead: 0, permissionWrite: 0 }] };
    }
    case 'item_triumph_fireworks': return launchFireworks(nk, state, now);
    case 'item_chameleon_banner': {
      const nation = String(req.nation || '') as NationId;
      if (nationsOn((state as any).expansionFlags).indexOf(nation) < 0) throw new Error('Choose the flag to fly.');
      if (nation === state.nation) throw new Error('That is already your flag.');
      const until = now + 4 * 3600;
      (state as any).disguise = { nation: nation, until: until };
      setItemEffect(state, 'chameleon_banner', until, now);
      return { effect: `Other lords see the flag of ${nationName(nation)} on your castle for 4 hours.`, writes: castleTileWrites(nk, state.userId, { disguise: { nation: nation, until: until, guildId: state.guildId || '' } }) };
    }
    case 'item_siege_engineers_kit': {
      const before = wallHpPercent(state, now);
      (state as any).wallDamage = { percent: Math.max(0, 100 - before - 50), at: now };
      (state as any).siegeKitReadyAt = now + SIEGE_KIT_WAIT_SEC;
      return { effect: `Wall repaired from ${before}% to ${wallHpPercent(state, now)}%.`, writes: [] };
    }
    case 'item_tailor_token': {
      const c = cosmeticById(String(req.cosmeticId || ''));
      if (!c || c.slot !== 'hero') throw new Error('Choose a hero outfit.');
      if (ownsCosmetic(state, c.id)) throw new Error('You already own that outfit.');
      state.cosmetics = (state.cosmetics || []).concat([c.id]);
      return { effect: `${c.name} is yours. Wear it from the Shop.`, writes: [] };
    }
    case 'item_forge_voucher': {
      const r = FORGE_RECIPES.filter((x) => x.id === String(req.recipeId || '') && !!x.pattern)[0];
      if (!r) throw new Error('Choose a Forge pattern.');
      if (patternOpen(state, r)) throw new Error('That pattern is already open.');
      (state as any).forgePatterns = (((state as any).forgePatterns || []) as string[]).concat([r.id]);
      return { effect: `The ${r.name} pattern is open in your Forge.`, writes: [] };
    }
    default:
      return null;
  }
}

// What the Bag needs to offer a choice for an item of this set.
function finalItemChoices(state: KingdomState, now: number): any {
  return {
    raiders: bountyPlacedOf(state) ? [] : recentRaiders(state, now),
    bountyMin: BOUNTY_MIN, bountyMax: BOUNTY_MAX,
    outfits: COSMETICS.filter((c) => c.slot === 'hero' && !ownsCosmetic(state, c.id)).map((c) => ({ id: c.id, name: c.name })),
    patterns: FORGE_RECIPES.filter((r) => !!r.pattern && !patternOpen(state, r)).map((r) => ({ id: r.id, name: r.name }))
  };
}

// A write that adds fields to a castle's public map entry (none when the castle has no entry).
function castleTileWrites(nk: nkruntime.Nakama, userId: string, add: { [k: string]: any }): nkruntime.StorageWriteRequest[] {
  const o = nk.storageRead([{ collection: CASTLE_COLLECTION, key: userId, userId: SYSTEM_USER_ID }]);
  if (!o.length) return [];
  return [{ collection: CASTLE_COLLECTION, key: userId, userId: SYSTEM_USER_ID, value: shallowWith(o[0].value, add), version: o[0].version, permissionRead: 2, permissionWrite: 0 }];
}

// ---------------------------------------------------------------- Bounty Warrant

function recentRaiders(state: KingdomState, now: number): { userId: string; name: string; at: number }[] {
  return (((state as any).raidedBy || []) as any[]).filter((r) => r.at > now - BOUNTY_RAID_WINDOW).map((r) => ({ userId: r.userId, name: r.name, at: r.at }));
}

function bountyPlacedOf(state: KingdomState): { id: string; targetId: string; targetName: string; gold: number; until: number } | null {
  return (state as any).bountyPlaced || null;
}

function bountyOn(state: KingdomState, at: number): Bounty | null {
  const b = (state as any).bounty as Bounty | undefined;
  return b && b.until > at ? b : null;
}

function placeBounty(nk: nkruntime.Nakama, state: KingdomState, targetId: string, goldRaw: number, now: number): ItemUse {
  if (!recentRaiders(state, now).some((r) => r.userId === targetId)) throw new Error('Choose a lord who beat your castle in the last 48 hours.');
  const gold = Math.floor(goldRaw);
  if (!isFinite(gold) || gold < BOUNTY_MIN || gold > BOUNTY_MAX) throw new Error(`A bounty is ${BOUNTY_MIN.toLocaleString()} to ${BOUNTY_MAX.toLocaleString()} Gold.`);
  if (state.resources.gold < gold) throw new Error(`You do not have ${gold.toLocaleString()} Gold.`);
  const t = loadKingdom(nk, targetId);
  if (!t || !t.nation || realmOfState(t) !== realmOfState(state)) throw new Error('That castle is not in this Kingdom.');
  if (state.guildId && t.guildId === state.guildId) throw new Error('You cannot put a bounty on a Guildmate.');
  if (bountyOn(t, now)) throw new Error('There is already a bounty on that lord.');
  const rest = Number((t as any).bountyRestUntil || 0);
  if (rest > now) throw new Error(`That lord cannot be named again for ${formatDuration(rest - now)}.`);
  const prot = castleProtection(t, now);
  if (prot) throw new Error(`That castle is under ${prot}.`);
  const b: Bounty = { id: nk.uuidv4(), gold: gold, byId: state.userId, until: now + BOUNTY_SEC };
  state.resources.gold -= gold;
  (state as any).bountyPlaced = { id: b.id, targetId: t.userId, targetName: playerName(t), gold: gold, until: b.until };
  (t as any).bounty = b;
  (t as any).bountyRestUntil = b.until + BOUNTY_REST_SEC;
  addMail(t, { category: 'system', title: 'A bounty on your castle', body: `A lord you raided offers ${gold.toLocaleString()} Gold to whoever beats your castle in the next 24 hours. A Peace Shield still protects you.` }, now);
  const writes = castleTileWrites(nk, t.userId, { bounty: { gold: gold, until: b.until } });
  writes.push(kingdomWrite(t));
  return { effect: `Bounty of ${gold.toLocaleString()} Gold on ${playerName(t)} for 24 hours.`, writes: writes };
}

// Runs when the castle loads: an unclaimed bounty's Gold comes home.
function settleBounty(state: KingdomState, now: number): void {
  const p = bountyPlacedOf(state);
  if (!p || p.until > now) return;
  state.resources.gold += p.gold;
  delete (state as any).bountyPlaced;
}

// Called when an attack wins. The issuer's castle still holding the same bounty proves it was not
// paid back or claimed before. Returns a report line, or ''.
function bountyAfterVictory(nk: nkruntime.Nakama, c: PvpCache, sender: KingdomState, defender: KingdomState, at: number): string {
  const raids = (((defender as any).raidedBy || []) as any[]).filter((r) => r.userId !== sender.userId && r.at > at - BOUNTY_RAID_WINDOW);
  (defender as any).raidedBy = raids.concat([{ userId: sender.userId, name: playerName(sender), at: at }]).slice(-5);
  const b = bountyOn(defender, at);
  if (!b || b.byId === sender.userId) return '';
  const issuer = cached(nk, c, b.byId);
  const p = issuer ? bountyPlacedOf(issuer) : null;
  delete (defender as any).bounty;
  if (!issuer || !p || p.id !== b.id) return '';
  const paid = Math.floor(b.gold * 0.9);
  sender.resources.gold += paid;
  delete (issuer as any).bountyPlaced;
  addMail(issuer, { category: 'system', title: 'Your bounty was claimed', body: `${playerName(sender)} beat ${playerName(defender)} and took the bounty of ${b.gold.toLocaleString()} Gold (10% went to the Crown).` }, at);
  try { nk.storageWrite(castleTileWrites(nk, defender.userId, { bounty: null })); } catch (e) { /* the map label only; it ends by itself */ }
  return `Bounty claimed: ${paid.toLocaleString()} Gold.`;
}

const rpcBounties: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const rows = nk.sqlQuery(
    "SELECT value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 AND COALESCE((value->>'realm')::int, 1) = $3 AND (value->'bounty'->>'until')::bigint > $4 LIMIT 50",
    [CASTLE_COLLECTION, SYSTEM_USER_ID, realmOfState(state), now]
  );
  const list = rows.map((r: any) => sqlJson(r.value)).map((t: any) => ({ userId: t.ownerUserId, name: t.label, x: t.x, y: t.y, gold: t.bounty.gold, until: t.bounty.until, mine: t.ownerUserId === state.userId }));
  return respond(state, { bounties: list, placed: bountyPlacedOf(state), raiders: recentRaiders(state, now) });
};

// ---------------------------------------------------------------- Festival Lantern

function lanternActive(state: KingdomState): boolean {
  return Number((state as any).lanternUntil || 0) > nowSeconds();
}

function lightLantern(nk: nkruntime.Nakama, state: KingdomState, now: number): ItemUse {
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  if (!g || !memberOf(g, state.userId)) throw new Error('Join a Guild to light its Hive.');
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  const cur = (t.doc.lanterns || {})[g.id];
  if (cur && cur.until > now) throw new Error(`${cur.by}'s lantern still burns for ${formatDuration(cur.until - now)}.`);
  t.doc.lanterns = shallowWith(t.doc.lanterns || {}, { [g.id]: { until: now + LANTERN_SEC, by: playerName(state), x: state.coords.x, y: state.coords.y, claims: {} } });
  (state as any).lanternUntil = now + LANTERN_SEC;
  pruneTactics(t.doc, now);
  return { effect: 'The Guild Hive is lit for 2 hours: Guildmates gather and heal 10% faster, and each can take one gift chest.', writes: [tacticsWrite(realm, t.doc, t.version)] };
}

function lanternsOverlay(doc: TacticsDoc, state: KingdomState, now: number): any[] {
  const l = doc.lanterns || {};
  return Object.keys(l).filter((k) => l[k].until > now).map((k) => ({ x: l[k].x, y: l[k].y, by: l[k].by, until: l[k].until, mine: k === state.guildId, claimed: k === state.guildId && !!l[k].claims[state.userId] }));
}

const rpcLanternGift: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  if (!g || !memberOf(g, state.userId)) throw new Error('Join a Guild first.');
  const t = readTactics(nk, realmOfState(state));
  const l = (t.doc.lanterns || {})[g.id];
  if (!l || l.until <= now) throw new Error('No Festival Lantern is burning for your Guild.');
  // The castle keeps the mark too, so leaving and joining again in one show gives nothing more.
  if (l.claims[state.userId] || Number((state as any).lanternGiftUntil || 0) > now) throw new Error('You already took your gift chest.');
  t.doc.lanterns = shallowWith(t.doc.lanterns || {}, { [g.id]: shallowWith(l, { claims: shallowWith(l.claims, { [state.userId]: now }) }) });
  (state as any).lanternGiftUntil = l.until;
  state.resources.food += LANTERN_GIFT.food;
  addItems(state, { item_speedup_15m: LANTERN_GIFT.speedups });
  commitTactics(nk, state, t.doc, t.version);
  return respond(state, { gift: `${LANTERN_GIFT.food.toLocaleString()} Food and ${LANTERN_GIFT.speedups} Speedups (15m)` });
};

// ---------------------------------------------------------------- Triumph Fireworks

function launchFireworks(nk: nkruntime.Nakama, state: KingdomState, now: number): ItemUse {
  const realm = realmOfState(state);
  const t = readTactics(nk, realm);
  const show: FireworkShow = { id: `fw_${state.userId.slice(0, 8)}_${now}`, ownerId: state.userId, by: playerName(state), x: state.coords.x, y: state.coords.y, until: now + FIREWORK_SEC, claims: {} };
  t.doc.fireworks = (t.doc.fireworks || []).concat([show]);
  (state as any).fireworksAt = now;
  pruneTactics(t.doc, now);
  return { effect: `Fireworks over your castle for 30 minutes, with ${FIREWORK_GIFTS} gifts for other lords.`, writes: [tacticsWrite(realm, t.doc, t.version)] };
}

function fireworksOverlay(doc: TacticsDoc, state: KingdomState, now: number): any[] {
  return (doc.fireworks || []).filter((f) => f.until > now).map((f) => ({ id: f.id, x: f.x, y: f.y, by: f.by, until: f.until, left: FIREWORK_GIFTS - Object.keys(f.claims).length, mine: f.ownerId === state.userId, claimed: !!f.claims[state.userId] }));
}

const rpcFireworksGift: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const t = readTactics(nk, realmOfState(state));
  const f = (t.doc.fireworks || []).filter((x) => x.id === String(req.id || '') && x.until > now)[0];
  if (!f) throw new Error('That show is over.');
  if (f.ownerId === state.userId) throw new Error('These gifts are for other lords.');
  if (state.buildings.castle.level < FIREWORK_MIN_CASTLE) throw new Error(`Firework gifts need Castle Lv.${FIREWORK_MIN_CASTLE}.`);
  if (f.claims[state.userId]) throw new Error('You already caught a gift from this show.');
  if (Object.keys(f.claims).length >= FIREWORK_GIFTS) throw new Error('Every gift of this show was caught.');
  const day = dailyDayOf(now);
  const used = (state as any).fireworkDay === day ? Number((state as any).fireworkGifts || 0) : 0;
  if (used >= FIREWORK_DAILY) throw new Error(`You can catch ${FIREWORK_DAILY} firework gifts a day.`);
  (state as any).fireworkDay = day;
  (state as any).fireworkGifts = used + 1;
  const gems = Object.keys(f.claims).length % 2 === 0;
  if (gems) { state.resources.gems += 5; econLog(state, 'gems', 5, 'fireworks', now); }
  else addItems(state, { item_speedup_15m: 1 });
  t.doc.fireworks = (t.doc.fireworks || []).map((x) => (x.id === f.id ? shallowWith(x, { claims: shallowWith(x.claims, { [state.userId]: now }) }) : x));
  commitTactics(nk, state, t.doc, t.version);
  return respond(state, { gift: gems ? '5 Gems' : '1 Speedup (15m)', leftToday: FIREWORK_DAILY - used - 1 });
};

// ---------------------------------------------------------------- Chameleon Banner

// The flag a viewer sees: the owner and their Guild always see the real one.
function shownNation(nation: string | null | undefined, disguise: any, ownerId: string, viewer: KingdomState, now: number): string {
  if (!disguise || disguise.until <= now || ownerId === viewer.userId) return nation || '';
  if (viewer.guildId && disguise.guildId === viewer.guildId) return nation || '';
  return disguise.nation;
}

// ---------------------------------------------------------------- Wall condition

function wallHpPercent(state: KingdomState, at: number): number {
  const d = (state as any).wallDamage as { percent: number; at: number } | undefined;
  if (!d) return 100;
  return Math.min(100, Math.round(100 - Math.max(0, d.percent - ((at - d.at) / 3600) * WALL_REPAIR_PER_HOUR)));
}

function damageWall(state: KingdomState, percent: number, at: number): void {
  (state as any).wallDamage = { percent: Math.min(100, 100 - wallHpPercent(state, at) + percent), at: at };
}

// ---------------------------------------------------------------- Royal Marks

function royalMarkOf(state: KingdomState, now: number): { mark: string; until: number; by: string; at: number } | null {
  const m = (state as any).royalMark;
  return m && m.until > now && ROYAL_MARKS[m.mark] ? m : null;
}

function hasRoyalMark(state: KingdomState, mark: string): boolean {
  const m = royalMarkOf(state, nowSeconds());
  return !!m && m.mark === mark;
}

function royalMarksView(court: RoyalCourt, now: number): any[] {
  return (((court as any).marks || []) as any[]).filter((m) => m.until > now).map((m) => ({ userId: m.userId, name: m.name, mark: m.mark, markName: ROYAL_MARKS[m.mark].name, effect: ROYAL_MARKS[m.mark].effect, until: m.until }));
}

// { userId, mark } sets a mark; { userId, lift: true } takes it away. King only.
const rpcRoyalMark: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCourt(ctx, nk, payload, (state, court, req, now) => {
    if (royalRole(court, state.userId) !== 'king') throw new Error('Only the King sets or lifts a Royal Mark.');
    const uid = String(req.userId || '');
    const live = (((court as any).marks || []) as any[]).filter((m) => m.until > now);
    const t = uid && uid !== state.userId ? loadKingdom(nk, uid) : null;
    if (!t || realmOfState(t) !== realmOfState(state)) throw new Error('Choose another lord of this Kingdom.');
    if (req.lift) {
      if (!live.some((m) => m.userId === uid)) throw new Error('That lord carries no mark.');
      (court as any).marks = live.filter((m) => m.userId !== uid);
      delete (t as any).royalMark;
      addMail(t, { category: 'system', title: 'Royal Mark lifted', body: 'The King lifted your Royal Mark.' }, now);
      return { kingdoms: [state, t], result: { lifted: uid } };
    }
    const def = ROYAL_MARKS[String(req.mark || '')];
    if (!def) throw new Error('Choose a Royal Mark.');
    if (live.length >= ROYAL_MARKS_MAX) throw new Error(`The King can mark ${ROYAL_MARKS_MAX} lords at a time.`);
    if (t.buildings.castle.level < ROYAL_MARK_MIN_CASTLE) throw new Error(`Lords below Castle Lv.${ROYAL_MARK_MIN_CASTLE} cannot be marked.`);
    const last = Number((t as any).royalMarkAt || 0);
    if (last && now - last < ROYAL_MARK_REST_SEC) throw new Error('A lord can be marked once a week.');
    const until = now + ROYAL_MARK_SEC;
    (t as any).royalMark = { mark: String(req.mark), until: until, by: playerName(state), at: now };
    (t as any).royalMarkAt = now;
    (court as any).marks = live.concat([{ userId: uid, name: playerName(t), mark: String(req.mark), until: until }]);
    addMail(t, { category: 'system', title: `Royal Mark: ${def.name}`, body: `The King marked you for 24 hours. ${def.effect}. A Pardon Decree lifts it at once.` }, now);
    return { kingdoms: [state, t], result: { marked: uid } };
  });
};

// Gathering speed from the Festival Lantern and the Outlaw mark (fixed when the march leaves).
function gatherBoost(state: KingdomState): number {
  return blitzSpeed(state) * (1 + ((lanternActive(state) ? LANTERN_PERCENT : 0) - (hasRoyalMark(state, 'outlaw') ? 10 : 0) + blessingPercent(state, 'gather') + relicPercent(state) + gloryPercent(state, 'gather')) / 100); // blessing: package 56; relics: package 57; glory: package 60
}

// ---------------------------------------------------------------- Forge patterns

function patternOpen(state: KingdomState, r: ForgeRecipe): boolean {
  return !r.pattern || (((state as any).forgePatterns || []) as string[]).indexOf(r.id) >= 0;
}

// Monster Hunt milestone: the fifth victory brings a Forge Pattern Voucher, once.
function countHuntVictory(state: KingdomState): void {
  const n = Number((state as any).huntVictories || 0) + 1;
  (state as any).huntVictories = n;
  if (n === VOUCHER_HUNTS) addItems(state, { item_forge_voucher: 1 });
}

// Local dev only: end the timers of this file for the caller's castle.
const rpcDevItemsFinal: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (req.bountyEnds && (state as any).bountyPlaced) (state as any).bountyPlaced = shallowWith((state as any).bountyPlaced, { until: now - 1 });
  if (req.sabotageReady) (state as any).sabotageReadyAt = 0;
  if (req.siegeKitReady) (state as any).siegeKitReadyAt = 0;
  if (req.wallDamage !== undefined) (state as any).wallDamage = { percent: Number(req.wallDamage), at: now };
  settleBounty(state, now);
  saveKingdom(nk, state.userId, state);
  return respond(state, { wallHp: wallHpPercent(state, now) });
};
