// Package 56: the King's realm.
//
// Outer Sanctums: four sites on the Guild Zones ring, north, east, south and west of the Wonder. During
// a Throne War battle a registered Guild marches on one (throne_march {target}) and holds it like the
// Wonder: the first to arrive occupies it, a stronger march drives the garrison out. Each Sanctum held
// scores half a point a second for its Guild, the Wonder one point. All troops come home at the close.
//
// King's Heritage Blessing: the Nation of the Guild that won the last Throne War sets a buff for every
// castle in the Kingdom until another Guild wins (behind the `blessings` GM switch, gm_expansion).
//
// Royal Reward Chests: while a King reigns, they may give five chests to players who fought in that
// Throne War (the members of the registered Guilds), one chest per player.

const SANCTUM_RADIUS = 115; // on the Guild Zones ring (90..180 from the centre)
const SANCTUMS: { id: string; name: string; dx: number; dy: number }[] = [
  { id: 'sanctum_north', name: 'North Sanctum', dx: 0, dy: -SANCTUM_RADIUS },
  { id: 'sanctum_east', name: 'East Sanctum', dx: SANCTUM_RADIUS, dy: 0 },
  { id: 'sanctum_south', name: 'South Sanctum', dx: 0, dy: SANCTUM_RADIUS },
  { id: 'sanctum_west', name: 'West Sanctum', dx: -SANCTUM_RADIUS, dy: 0 }
];

function sanctumDef(id: string): { id: string; name: string; dx: number; dy: number } {
  return SANCTUMS.filter((x) => x.id === id)[0] || { id: id, name: 'Outer Sanctum', dx: 0, dy: 0 };
}

function sanctumPoint(id: string): MapPoint {
  const d = sanctumDef(id);
  return { x: MAP_CENTER + d.dx, y: MAP_CENTER + d.dy };
}

function sanctumHolds(war: ThroneWar): SanctumHold[] {
  return (war.sanctums || []) as SanctumHold[];
}

function sanctumHold(war: ThroneWar, id: string): SanctumHold {
  return sanctumHolds(war).filter((h) => h.id === id)[0] || { id: id, holderGuildId: '', garrison: [] };
}

// Writes one Sanctum back as a fresh object in a fresh list (nested changes are not kept otherwise).
function putSanctum(war: ThroneWar, h: SanctumHold): void {
  war.sanctums = sanctumHolds(war).filter((x) => x.id !== h.id).concat([{ id: h.id, holderGuildId: h.holderGuildId, garrison: h.garrison.slice() }]);
}

function sanctumPower(h: SanctumHold): number {
  let p = 0;
  for (let i = 0; i < h.garrison.length; i++) p += h.garrison[i].power;
  return p;
}

// Half a point a second for each Sanctum held: whole points from the running seconds, so nothing is lost.
function accrueSanctums(war: ThroneWar, gain: number): void {
  const hs = sanctumHolds(war).filter((h) => !!h.holderGuildId);
  if (!hs.length || gain <= 0) return;
  war.guilds = war.guilds.map((g) => {
    const held = hs.filter((h) => h.holderGuildId === g.guildId).length;
    if (!held) return g;
    const before = g.sanctumSec || 0;
    const after = before + gain * held;
    return shallowWith(g, { sanctumSec: after, score: g.score + Math.floor(after / 2) - Math.floor(before / 2) });
  });
}

function resolveSanctumArrival(nk: nkruntime.Nakama, c: WarCache, war: ThroneWar, p: ThronePending): void {
  const at = p.arriveAt;
  const def = sanctumDef(p.target as string);
  const h = sanctumHold(war, def.id);
  const g = warGuild(war, p.guildId) as ThroneGuild;
  const station = (troops: MarchTroops, power: number) => {
    h.garrison = h.garrison.concat([{ marchId: p.marchId, ownerId: p.ownerId, ownerName: p.ownerName, guildId: p.guildId, troops: troops, power: power }]);
    patchMarch(nk, c, p.ownerId, p.marchId, () => ({ status: 'stationed', outcome: 'stationed' }));
  };
  if (!h.holderGuildId || h.holderGuildId === p.guildId) {
    const took = !h.holderGuildId;
    h.holderGuildId = p.guildId;
    station(p.troops, p.power);
    putSanctum(war, h);
    if (took) warLog(war, at, `[${g.tag}] ${p.ownerName} occupied the ${def.name}.`);
    addPvpReport(warKingdom(nk, c, p.ownerId) as KingdomState, { kind: 'attack', title: `You hold the ${def.name}`, lines: ['Your Guild scores half a point a second while it holds the Sanctum.'], outcome: 'stationed' }, at);
    return;
  }
  const dpow = sanctumPower(h);
  const ratio = dpow > 0 ? p.power / dpow : 99;
  const win = ratio >= 1;
  const atkWounded = scaleTroops(p.troops, win ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6);
  const defFrac = win ? 0.5 : Math.max(0.05, Math.min(0.3, 0.3 * ratio));
  const holder = warGuild(war, h.holderGuildId) as ThroneGuild;
  if (win) {
    for (let i = 0; i < h.garrison.length; i++) {
      const t = h.garrison[i];
      const w = scaleTroops(t.troops, defFrac);
      sendHome(nk, c, t, at, p.travelSec, 'driven out', w);
      addPvpReport(warKingdom(nk, c, t.ownerId) as KingdomState, { kind: 'defense', title: `[${g.tag}] took the ${def.name} from your Guild`, lines: [`Their ${p.power} power beat your garrison's ${dpow}. ${totalTroops(w)} of your troops were wounded; the rest are marching home.`], outcome: 'defeat' }, at);
    }
    h.garrison = [];
    h.holderGuildId = p.guildId;
    const left = subTroops(p.troops, atkWounded);
    patchMarch(nk, c, p.ownerId, p.marchId, (m) => ({ wounded: addTroops(m.wounded || emptyTroops(), atkWounded) }));
    station(left, Math.round(p.power * (1 - (totalTroops(atkWounded) / Math.max(1, totalTroops(p.troops))))));
    warLog(war, at, `[${g.tag}] ${p.ownerName} took the ${def.name} from [${holder.tag}] (${p.power} vs ${dpow}).`);
  } else {
    sendHome(nk, c, p, at, p.travelSec, 'repelled', atkWounded);
    h.garrison = h.garrison.map((t) => {
      const w = scaleTroops(t.troops, defFrac);
      if (totalTroops(w) === 0) return t;
      patchMarch(nk, c, t.ownerId, t.marchId, (m) => ({ wounded: addTroops(m.wounded || emptyTroops(), w) }));
      return shallowWith(t, { troops: subTroops(t.troops, w), power: Math.round(t.power * (1 - defFrac)) });
    });
    warLog(war, at, `[${holder.tag}] held the ${def.name} against [${g.tag}] ${p.ownerName} (${dpow} vs ${p.power}).`);
  }
  putSanctum(war, h);
  addPvpReport(warKingdom(nk, c, p.ownerId) as KingdomState, { kind: 'attack', title: win ? `You took the ${def.name}` : `Repelled at the ${def.name}`, lines: [`Your ${p.power} power vs the garrison's ${dpow} (ratio ${(Math.round(ratio * 100) / 100).toFixed(2)}).`, `${totalTroops(atkWounded)} of your troops were wounded.`], outcome: win ? 'victory' : 'defeat' }, at);
}

// Takes this player's troops out of every Sanctum (to be sent home by the caller).
function withdrawFromSanctums(war: ThroneWar, userId: string, now: number): ThroneTroops[] {
  const out: ThroneTroops[] = [];
  const hs = sanctumHolds(war);
  for (let i = 0; i < hs.length; i++) {
    const mine = hs[i].garrison.filter((t) => t.ownerId === userId);
    if (!mine.length) continue;
    for (let j = 0; j < mine.length; j++) out.push(mine[j]);
    const h: SanctumHold = { id: hs[i].id, holderGuildId: hs[i].holderGuildId, garrison: hs[i].garrison.filter((t) => t.ownerId !== userId) };
    if (!h.garrison.length && h.holderGuildId) {
      const g = warGuild(war, h.holderGuildId);
      warLog(war, now, `[${g ? g.tag : '?'}] left the ${sanctumDef(h.id).name} empty.`);
      h.holderGuildId = '';
    }
    putSanctum(war, h);
  }
  return out;
}

function sanctumsView(war: ThroneWar, state: KingdomState, now: number): any[] {
  const battle = warPhase(war, now) === 'battle';
  return SANCTUMS.map((d) => {
    const h = sanctumHold(war, d.id);
    const holder = battle && h.holderGuildId ? warGuild(war, h.holderGuildId) : null;
    let count = 0;
    let mine = 0;
    for (let i = 0; i < h.garrison.length; i++) { count += totalTroops(h.garrison[i].troops); if (h.garrison[i].ownerId === state.userId) mine += totalTroops(h.garrison[i].troops); }
    const p = sanctumPoint(d.id);
    return {
      id: d.id, name: d.name, x: p.x, y: p.y,
      holderTag: holder ? holder.tag : '', holderGuildId: holder ? holder.guildId : '',
      garrison: battle ? count : 0, garrisonPower: battle ? sanctumPower(h) : 0, myTroops: mine,
      travelSec: war.travelSec || Math.max(MIN_TRAVEL_SEC, Math.ceil(pathLength(routeBetween(state.coords, p)) / TROOP_SPEED.infantry))
    };
  });
}

// For the map overlay (kingdom.ts).
function sanctumsOverlay(war: ThroneWar, now: number): any[] {
  const battle = warPhase(war, now) === 'battle';
  return SANCTUMS.map((d) => {
    const h = sanctumHold(war, d.id);
    const holder = battle && h.holderGuildId ? warGuild(war, h.holderGuildId) : null;
    const p = sanctumPoint(d.id);
    return { id: d.id, name: d.name, x: p.x, y: p.y, holderTag: holder ? holder.tag : '', holderNation: holder ? holder.nation : '', phase: warPhase(war, now) };
  });
}

// ---------------------------------------------------------------- King's Heritage Blessing

interface BlessingDef { name: string; effect: string; pct: { [key: string]: number } }

// Keys: march, gather, garrison, gold, food, research, training, construction, attack, infantry, cavalry.
const BLESSINGS: { [nation: string]: BlessingDef } = {
  indonesia: { name: 'Maritime Blessing', effect: '+10% march speed, +15% gathering', pct: { march: 10, gather: 15 } },
  malaysia: { name: 'Melaka Bastion', effect: '+10% garrison defense, +10% Gold production', pct: { garrison: 10, gold: 10 } },
  china: { name: 'Imperial Academy', effect: '+10% research speed, +10% attack on castles', pct: { research: 10, attack: 10 } },
  japan: { name: 'Bushido', effect: '+10% Infantry power in castle battles, +10% training speed', pct: { infantry: 10, training: 10 } },
  germany: { name: 'Iron Fortress', effect: '+10% Cavalry power in castle battles, +5% garrison defense', pct: { cavalry: 10, garrison: 5 } },
  thailand: { name: 'Elephant Court', effect: '+10% training speed, +10% Food production', pct: { training: 10, food: 10 } },
  vietnam: { name: 'Bamboo Wall', effect: '+10% garrison defense, +10% gathering', pct: { garrison: 10, gather: 10 } },
  turkey: { name: 'Grand Bazaar', effect: '+10% Gold production, +10% construction speed', pct: { gold: 10, construction: 10 } },
  britain: { name: 'Royal Navy', effect: '+10% march speed, +5% research speed', pct: { march: 10, research: 5 } }
};

// The Nation of the last Guild to win a Throne War: the current one once settled, else the one before.
function blessingNation(war: ThroneWar): string {
  if (war.settled && war.winner && war.winner.guildId) return war.winner.nation || '';
  if (war.last && war.last.winner && war.last.winner.guildId) return war.last.winner.nation || '';
  return '';
}

// Copied onto the castle when it loads (with the expansion switches), like the King's decree.
function syncBlessing(nk: nkruntime.Nakama, state: KingdomState): void {
  if (!expansionOn(state, 'blessings')) { (state as any).blessing = null; return; }
  const war = readWar(nk, nowSeconds(), realmOfState(state)).war;
  const nation = blessingNation(war);
  const def = BLESSINGS[nation];
  (state as any).blessing = def ? { nation: nation, name: def.name, effect: def.effect, pct: def.pct, guildTag: war.settled && war.winner ? war.winner.tag : war.last && war.last.winner ? war.last.winner.tag : '' } : null;
}

function blessingPercent(state: KingdomState, key: string): number {
  const b = (state as any).blessing as { pct: { [k: string]: number } } | null;
  return b && b.pct && b.pct[key] ? b.pct[key] : 0;
}

function blessingLabel(state: KingdomState): string {
  const b = (state as any).blessing as { name: string } | null;
  return b ? `King's Blessing: ${b.name}` : '';
}

// Attack power factor for a castle battle: flat attack, plus Infantry or Cavalry by their share of the march.
function blessingAttackFactor(state: KingdomState, troops: MarchTroops): number {
  const total = Math.max(1, totalTroops(troops));
  const pct = blessingPercent(state, 'attack') + blessingPercent(state, 'infantry') * (troops.infantry / total) + blessingPercent(state, 'cavalry') * (troops.cavalry / total);
  return 1 + pct / 100;
}

function blessingView(state: KingdomState): any {
  const b = (state as any).blessing;
  return {
    on: expansionOn(state, 'blessings'),
    active: b ? { nation: b.nation, name: b.name, effect: b.effect, guildTag: b.guildTag } : null,
    all: Object.keys(BLESSINGS).map((n) => ({ nation: n, name: BLESSINGS[n].name, effect: BLESSINGS[n].effect }))
  };
}

// ---------------------------------------------------------------- Royal Reward Chests

const ROYAL_CHESTS = 5;
const ROYAL_CHEST: { gold: number; food: number; timber: number; gems: number } = { gold: 2000, food: 5000, timber: 5000, gems: 20 };
const ROYAL_CHEST_KEY = 'royal_chests';

interface ChestLog { reignId: string; given: { userId: string; name: string; at: number }[] }

function readChests(nk: nkruntime.Nakama, realm: number): { doc: ChestLog; version: string } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: realmKey(realm, ROYAL_CHEST_KEY), userId: SYSTEM_USER_ID }]);
  return o.length ? { doc: JSON.parse(JSON.stringify(o[0].value)) as ChestLog, version: o[0].version } : { doc: { reignId: '', given: [] }, version: '*' };
}

// The fighters of the war that made this King: members of the registered Guilds at the close.
function chestCandidates(nk: nkruntime.Nakama, realm: number, reignId: string, kingId: string, now: number): string[] {
  const war = readWar(nk, now, realm).war;
  const src: { [u: string]: string } = war.id === reignId ? war.rewardees || {} : war.last && war.last.id === reignId ? war.last.rewardees || {} : {};
  return Object.keys(src).filter((u) => u !== kingId);
}

function royalRealmView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const realm = realmOfState(state);
  const court = syncCourt(nk, now, realm);
  const isKing = !!court.kingId && court.kingId === state.userId;
  const { doc } = readChests(nk, realm);
  const given = doc.reignId === court.reignId ? doc.given : [];
  let candidates: any[] = [];
  if (isKing) {
    const ids = chestCandidates(nk, realm, court.reignId, court.kingId, now).slice(0, 100);
    const objs = ids.length ? nk.storageRead(ids.map((u) => ({ collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: u }))) : [];
    candidates = objs.map((o) => ({ userId: o.userId, name: playerName(o.value as KingdomState), given: given.some((x) => x.userId === o.userId) }));
  }
  return {
    king: court.kingId ? { name: court.kingName, guildTag: court.guildTag, me: isKing } : null,
    blessing: blessingView(state),
    chests: { left: court.kingId ? Math.max(0, ROYAL_CHESTS - given.length) : 0, max: ROYAL_CHESTS, contents: ROYAL_CHEST, given: given.map((x) => ({ name: x.name, at: x.at })), candidates: candidates }
  };
}

// royal_realm {}: the King, the blessing and the chests. {chestTo: userId, requestId}: the King gives a chest.
const rpcRoyalRealm: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (!req.chestTo) return respond(state, royalRealmView(nk, state, now));
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const realm = realmOfState(state);
  const court = syncCourt(nk, now, realm);
  if (!court.kingId || court.kingId !== state.userId) throw new Error('Only the King gives Royal Reward Chests.');
  const to = String(req.chestTo);
  if (to === state.userId) throw new Error('The King gives the chests to others.');
  if (chestCandidates(nk, realm, court.reignId, court.kingId, now).indexOf(to) < 0) throw new Error('Royal Reward Chests go to players who fought in your Throne War.');
  const { doc, version } = readChests(nk, realm);
  const given = doc.reignId === court.reignId ? doc.given : [];
  if (given.length >= ROYAL_CHESTS) throw new Error(`You have given all ${ROYAL_CHESTS} Royal Reward Chests of this reign.`);
  if (given.some((x) => x.userId === to)) throw new Error('This player already has a chest from you.');
  const target = loadKingdom(nk, to);
  if (!target) throw new Error('That player was not found.');
  target.resources.gold += ROYAL_CHEST.gold;
  target.resources.food += ROYAL_CHEST.food;
  target.resources.timber += ROYAL_CHEST.timber;
  target.resources.gems += ROYAL_CHEST.gems;
  econLog(target, 'gems', ROYAL_CHEST.gems, 'royal_chest', now);
  addMail(target, { category: 'system', title: 'A Royal Reward Chest from the King', body: `King ${playerName(state)} sent you a Royal Reward Chest: ${ROYAL_CHEST.gold} Gold, ${ROYAL_CHEST.food} Food, ${ROYAL_CHEST.timber} Timber and ${ROYAL_CHEST.gems} Gems.` }, now);
  const next: ChestLog = { reignId: court.reignId, given: given.concat([{ userId: to, name: playerName(target), at: now }]) };
  const result = { gave: { name: playerName(target), contents: ROYAL_CHEST } };
  logRequest(state, req.requestId, 'royal_chest', result);
  nk.storageWrite([
    { collection: EVENTS_COLLECTION, key: realmKey(realm, ROYAL_CHEST_KEY), userId: SYSTEM_USER_ID, value: next, version: version, permissionRead: 0, permissionWrite: 0 },
    kingdomWrite(target),
    kingdomWrite(state)
  ]);
  chronicleAdd(nk, realm, { key: `chest_${court.reignId}_${to}`, kind: 'kingdom', text: `King ${playerName(state)} gave a Royal Reward Chest to ${playerName(target)}.` }, now);
  const view = royalRealmView(nk, state, now);
  view.gave = result.gave;
  return respond(state, view);
};
