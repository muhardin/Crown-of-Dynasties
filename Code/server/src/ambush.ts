// Package 53: Jungle warfare and castle voice (design §17: "camp in Jungle tiles", "Day/Night cycle",
// "Castle Badges/Emotes").
//
// - Ambush Camp: hide troops in a forest near your castle for up to 6 hours. An enemy attack whose
//   route to your castle passes the camp is struck from the trees before it reaches the gate and
//   loses part of its power. The attacker does not see the camp coming.
// - Day and night: the map follows a day/night cycle on Western Indonesia Time (night 18:00–06:00).
//   Ambushes hit 50% harder at night and can take up to 35% of an attack's power (25% by day).
// - Castle banners: a short status shown over your castle on the map for 12 hours ("Recruiting!",
//   "Ready for war", "Open to trade"...).

const AMBUSH_RANGE = 60; // the camp must be this close to your castle
const AMBUSH_RADIUS = 15; // an attack whose route passes this close to the camp is ambushed
const AMBUSH_SEC = 6 * 3600;
const AMBUSH_MIN_TROOPS = 100;
const AMBUSH_STRIKES = 3; // after three ambushes the camp goes home
const AMBUSH_HIT = 0.5; // share of the camp's power that hits the attack
const AMBUSH_CAP = 0.25; // an ambush takes at most this share of an attack's power by day
const NIGHT_CAP = 0.35; // and this share at night
const AMBUSH_CAMP_WOUNDS = 0.1; // share of the camp wounded in each ambush
const NIGHT_BONUS = 1.5;
const WIB_OFFSET_SEC = 7 * 3600; // Western Indonesia Time, UTC+7
const NIGHT_FROM_HOUR = 18;
const NIGHT_UNTIL_HOUR = 6;

const BANNER_SEC = 12 * 3600;
const BANNER_COOLDOWN_SEC = 10 * 60;
const BANNER_KINDS: { [kind: string]: string } = {
  recruiting: 'Recruiting!',
  peace: 'Peace, please',
  war: 'Ready for war',
  trade: 'Open to trade',
  hunting: 'Out hunting',
  celebrate: 'Celebrating!'
};

interface AmbushCamp { x: number; y: number; troops: MarchTroops; since: number; until: number; strikes: number; struck: { at: number; from: string; cut: number }[] }

// ---------------------------------------------------------------- day and night

function isNight(at: number): boolean {
  const hour = Math.floor(((at + WIB_OFFSET_SEC) % 86400) / 3600);
  return hour >= NIGHT_FROM_HOUR || hour < NIGHT_UNTIL_HOUR;
}

// The next 06:00 or 18:00 in Western Indonesia Time.
function daylightChangesAt(at: number): number {
  const local = at + WIB_OFFSET_SEC;
  const dayStart = local - (local % 86400);
  const marks = [NIGHT_UNTIL_HOUR, NIGHT_FROM_HOUR, 24 + NIGHT_UNTIL_HOUR].map((h) => dayStart + h * 3600);
  for (let i = 0; i < marks.length; i++) if (marks[i] > local) return marks[i] - WIB_OFFSET_SEC;
  return dayStart + 86400 + NIGHT_UNTIL_HOUR * 3600 - WIB_OFFSET_SEC;
}

function daylightView(at: number): { night: boolean; changesAt: number; ambushBonusPercent: number } {
  const night = isNight(at);
  return { night: night, changesAt: daylightChangesAt(at), ambushBonusPercent: night ? Math.round((NIGHT_BONUS - 1) * 100) : 0 };
}

// ---------------------------------------------------------------- ambush camp

function ambushCampOf(state: KingdomState): AmbushCamp | null {
  return ((state as any).ambushCamp as AmbushCamp) || null;
}

function campPower(state: KingdomState, camp: AmbushCamp): number {
  return Math.round(powerWith(withTerrain(huntConditions(state), 'forest'), camp.troops));
}

// The camp's troops come home: when it ends, after its last ambush, or when dismissed.
function endAmbushCamp(state: KingdomState): MarchTroops | null {
  const camp = ambushCampOf(state);
  if (!camp) return null;
  setHomeTroops(state, addTroops(homeTroopsOf(state), camp.troops));
  delete (state as any).ambushCamp;
  return camp.troops;
}

function settleAmbush(state: KingdomState, now: number): boolean {
  const camp = ambushCampOf(state);
  if (!camp || camp.until > now) return false;
  endAmbushCamp(state);
  return true;
}

function distToSegment(p: MapPoint, a: MapPoint, b: MapPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

// Called by pvp.ts when an attack reaches the defender's castle, before the battle. Returns the
// power the attack still has and a line for both reports; changes the defender's camp.
function ambushAttack(defender: KingdomState, from: MapPoint | null, attackPower: number, attackerName: string, at: number, sea: boolean): { power: number; cut: number; line: string } {
  const camp = ambushCampOf(defender);
  if (!camp || !from || sea || camp.until <= at || camp.since > at) return { power: attackPower, cut: 0, line: '' };
  if (distToSegment({ x: camp.x, y: camp.y }, from, defender.coords) > AMBUSH_RADIUS) return { power: attackPower, cut: 0, line: '' };
  const night = isNight(at);
  const hit = Math.round(campPower(defender, camp) * AMBUSH_HIT * (night ? NIGHT_BONUS : 1));
  const cut = Math.min(hit, Math.round(attackPower * (night ? NIGHT_CAP : AMBUSH_CAP)));
  const wounded = scaleTroops(camp.troops, AMBUSH_CAMP_WOUNDS);
  camp.troops = subTroops(camp.troops, wounded);
  camp.strikes += 1;
  camp.struck = (camp.struck || []).concat([{ at: at, from: attackerName, cut: cut }]).slice(-5);
  if (totalTroops(wounded) > 0) admitWounded(defender, wounded, at, 'Ambush Camp');
  const spent = camp.strikes >= AMBUSH_STRIKES || totalTroops(camp.troops) <= 0;
  if (spent) endAmbushCamp(defender);
  else (defender as any).ambushCamp = camp;
  const line = `${night ? 'A night ambush' : 'An ambush'} from the forest at (${camp.x},${camp.y}) cut the attack by ${cut.toLocaleString()} power before it reached the gate.` +
    (spent ? ' The camp has struck its last blow and is going home.' : '');
  return { power: attackPower - cut, cut: cut, line: line };
}

// Forest spots near the castle, nearest first, for the camp picker.
function forestSpotsNear(p: MapPoint): MapPoint[] {
  const out: { pt: MapPoint; d: number }[] = [];
  for (let dx = -AMBUSH_RANGE; dx <= AMBUSH_RANGE; dx += 5) {
    for (let dy = -AMBUSH_RANGE; dy <= AMBUSH_RANGE; dy += 5) {
      const pt = { x: round1(p.x + dx), y: round1(p.y + dy) };
      const d = distance(pt, p);
      if (d < 8 || d > AMBUSH_RANGE || pt.x < 0 || pt.y < 0 || pt.x > MAP_W || pt.y > MAP_W) continue;
      if (terrainAt(pt) === 'forest') out.push({ pt: pt, d: d });
    }
  }
  out.sort((a, b) => a.d - b.d);
  // Spread them out: keep spots at least 15 apart.
  const picked: MapPoint[] = [];
  for (let i = 0; i < out.length && picked.length < 6; i++) {
    if (picked.every((q) => distance(q, out[i].pt) >= 15)) picked.push(out[i].pt);
  }
  return picked;
}

function ambushView(state: KingdomState, now: number): any {
  const camp = ambushCampOf(state);
  return {
    camp: camp ? {
      x: camp.x, y: camp.y, troops: camp.troops, power: campPower(state, camp), until: camp.until,
      strikesLeft: AMBUSH_STRIKES - camp.strikes, struck: camp.struck || []
    } : null,
    daylight: daylightView(now),
    forestSpots: forestSpotsNear(state.coords),
    rules: { range: AMBUSH_RANGE, radius: AMBUSH_RADIUS, hours: AMBUSH_SEC / 3600, minTroops: AMBUSH_MIN_TROOPS, strikes: AMBUSH_STRIKES, capPercent: Math.round(AMBUSH_CAP * 100), nightCapPercent: Math.round(NIGHT_CAP * 100) }
  };
}

// ambush_camp: {} reads; {x, y, troops} sets up camp; {dismiss: true} calls the troops home.
const rpcAmbushCamp: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) {
    const out = JSON.parse(replayResponse(state, logged));
    out.ambush = ambushView(state, now);
    return JSON.stringify(out);
  }
  requireMapUnlocked(state);
  settlePvpFor(nk, state, now); // an attack already due meets the camp as it stood
  const fresh = requireKingdom(ctx, nk);
  let changed = settleAmbush(fresh, now);
  let result: any = null;
  if (req.dismiss) {
    const back = endAmbushCamp(fresh);
    if (!back) throw new Error('You have no Ambush Camp.');
    result = { dismissed: true, troops: back };
    changed = true;
  } else if (req.troops) {
    if (ambushCampOf(fresh)) throw new Error('You already have an Ambush Camp. Call it home first.');
    const at = { x: round1(Number(req.x)), y: round1(Number(req.y)) };
    if (!isFinite(at.x) || !isFinite(at.y)) throw new Error('Choose a forest spot on the map.');
    if (distance(at, fresh.coords) > AMBUSH_RANGE) throw new Error(`The camp must be within ${AMBUSH_RANGE} of your castle.`);
    if (terrainAt(at) !== 'forest') throw new Error('Ambush Camps hide only in forest.');
    const troops = parseMix(req.troops);
    if (totalTroops(troops) < AMBUSH_MIN_TROOPS) throw new Error(`Send at least ${AMBUSH_MIN_TROOPS} troops.`);
    const home = homeTroopsOf(fresh);
    if (troops.infantry > home.infantry || troops.ranged > home.ranged || troops.cavalry > home.cavalry) throw new Error('You do not have those troops at home.');
    setHomeTroops(fresh, subTroops(home, troops));
    (fresh as any).ambushCamp = { x: at.x, y: at.y, troops: troops, since: now, until: now + AMBUSH_SEC, strikes: 0, struck: [] } as AmbushCamp;
    result = { camped: true, x: at.x, y: at.y, until: now + AMBUSH_SEC };
    changed = true;
  }
  if (result) logRequest(fresh, req.requestId, 'ambush_camp', { result: result });
  if (changed) saveKingdom(nk, fresh.userId, fresh);
  return respond(fresh, { result: result, ambush: ambushView(fresh, now) });
};

// ---------------------------------------------------------------- castle banners

function castleBannerOf(tile: any, now: number): string {
  return tile && tile.banner && tile.banner.until > now && BANNER_KINDS[tile.banner.kind] ? tile.banner.kind : '';
}

// castle_banner: {kind} raises one of BANNER_KINDS over your castle for 12 hours; {kind: ''} lowers it.
const rpcCastleBanner: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  requireMapUnlocked(state);
  const kind = String(req.kind || '');
  if (kind && !BANNER_KINDS[kind]) throw new Error('Choose one of the castle banners.');
  if (kind === 'recruiting' && !state.guildId) throw new Error('Join or found a Guild before you recruit.');
  const last = Number((state as any).bannerSetAt || 0);
  if (kind && now - last < BANNER_COOLDOWN_SEC) throw new Error(`You can change your banner again in ${Math.ceil((last + BANNER_COOLDOWN_SEC - now) / 60)} min.`);
  const objs = nk.storageRead([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID }]);
  if (objs.length === 0) throw new Error('Your castle is not on the map yet.');
  const tile = objs[0].value as any;
  tile.banner = kind ? { kind: kind, until: now + BANNER_SEC } : null;
  nk.storageWrite([{ collection: CASTLE_COLLECTION, key: state.userId, userId: SYSTEM_USER_ID, value: tile, version: objs[0].version, permissionRead: 2, permissionWrite: 0 }]);
  if (kind) {
    (state as any).bannerSetAt = now;
    saveKingdom(nk, state.userId, state);
  }
  return respond(state, { banner: kind ? { kind: kind, text: BANNER_KINDS[kind], until: now + BANNER_SEC } : null, kinds: Object.keys(BANNER_KINDS).map((k) => ({ id: k, text: BANNER_KINDS[k] })) });
};

// Local dev only: end a camp sooner ({endIn: sec}), move it ({moveCamp: {x, y}}), or clear the banner wait ({bannerCooldown: false}).
const rpcDevAmbush: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Dev tools are off.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const camp = ambushCampOf(state);
  if (req.endIn !== undefined && camp) camp.until = nowSeconds() + Number(req.endIn);
  if (req.moveCamp && camp) { camp.x = Number(req.moveCamp.x); camp.y = Number(req.moveCamp.y); } // test the route rule without hunting for forest
  if (req.bannerCooldown === false) delete (state as any).bannerSetAt;
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ ok: true, ambush: ambushView(state, nowSeconds()) });
};
