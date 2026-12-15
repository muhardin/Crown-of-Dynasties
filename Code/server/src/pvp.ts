// Milestone C package 14: PvP scouting and defense.
// Players scout, attack and reinforce castles. Every march toward a castle is written to that
// castle's inbound list (collection `castle_inbound`) as well as to the sender's kingdom. When a
// march's arrival time has passed, the next request that touches either side resolves every due
// arrival at that castle in arrival order (ties: dispatch order) in one storage write of the
// inbound list, the defender, every sender and every reinforcing owner — so simultaneous attacks
// resolve one after the other, a shield raised mid-march is checked on arrival, and nothing is
// applied twice. Troops always stay their owner's: reinforcements' wounds go to their owner.

const INBOUND_COLLECTION = 'castle_inbound';
const SCOUT_SPEED = 8; // map units per second
const PVP_SCOUT_FOOD = 100;
const MIN_TRAVEL_SEC = 5;
const EMBASSY_PER_LEVEL = 100;
const WALL_BONUS_PERCENT = 5; // per Wall level above 1
const REPEAT_ATTACK_LIMIT = 2; // attacks on one castle per attacker per hour
const REPEAT_ATTACK_WINDOW = 3600;
const LOOT_PERCENT = 10;
const PVP_REPORT_KEEP = 20;
const GUARDIAN_SHIELD_SEC = 4 * 3600;

type PvpKind = 'scout' | 'attack' | 'reinforce' | 'wonder';

interface PvpMarch {
  id: string;
  kind: PvpKind;
  targetId: string;
  targetName: string;
  troops: MarchTroops;
  power: number;
  departAt: number;
  arriveAt: number;
  returnAt: number;
  travelSec: number;
  status: 'outbound' | 'stationed' | 'returning';
  outcome: string;
  wounded: MarchTroops;
  loot: { food: number; timber: number; gold: number };
  // Map line ends (set on dispatch; older marches have none and are not drawn).
  fromX?: number;
  fromY?: number;
  targetX?: number;
  targetY?: number;
  // Package 17: the attacker's conditions at dispatch, so the fight can be explained and replayed.
  cond?: HuntConditions;
  siegePercent?: number;
  path?: MapPoint[]; // sea routes only: the map draws the way round the coast
}

interface InboundEntry {
  marchId: string;
  seq: number;
  kind: PvpKind;
  fromId: string;
  fromName: string;
  troops: MarchTroops;
  power: number;
  departAt: number;
  arriveAt: number;
  fromX?: number;
  fromY?: number;
}

interface EmbassyEntry {
  marchId: string;
  ownerId: string;
  ownerName: string;
  troops: MarchTroops;
  power: number;
  arrivedAt: number;
}

interface InboundDoc {
  seq: number;
  entries: InboundEntry[];
  embassy: EmbassyEntry[];
}

interface PvpReport {
  id: string;
  kind: string; // scout, scouted, attack, defense, reinforcement
  at: number;
  title: string;
  lines: string[];
  outcome: string;
  intel: any;
  factors?: any; // package 17: an attack's recorded combat factors, for explain and replay
}

function marchesInUse(state: KingdomState): number {
  return (state.marches || []).length + (state.rally ? 1 : 0) + (state.pvpMarches || []).length;
}

function embassyCapacity(state: KingdomState): number {
  return EMBASSY_PER_LEVEL * ((state.buildings as any).embassy ? (state.buildings as any).embassy.level : 1);
}

function watchtowerLevel(state: KingdomState): number {
  return (state.buildings as any).watchtower ? (state.buildings as any).watchtower.level : 1;
}

function readInbound(nk: nkruntime.Nakama, userId: string): { doc: InboundDoc; version: string } {
  const objs = nk.storageRead([{ collection: INBOUND_COLLECTION, key: userId, userId: SYSTEM_USER_ID }]);
  if (objs.length === 0) return { doc: { seq: 0, entries: [], embassy: [] }, version: '*' };
  return { doc: objs[0].value as InboundDoc, version: objs[0].version };
}

function inboundWrite(userId: string, doc: InboundDoc, version: string): nkruntime.StorageWriteRequest {
  return { collection: INBOUND_COLLECTION, key: userId, userId: SYSTEM_USER_ID, value: doc, version: version, permissionRead: 0, permissionWrite: 0 };
}

function commitPvp(nk: nkruntime.Nakama, kingdoms: KingdomState[], inbound: { userId: string; doc: InboundDoc; version: string }[]): void {
  const writes: nkruntime.StorageWriteRequest[] = [];
  for (let i = 0; i < inbound.length; i++) writes.push(inboundWrite(inbound[i].userId, inbound[i].doc, inbound[i].version));
  for (let i = 0; i < kingdoms.length; i++) writes.push(kingdomWrite(kingdoms[i]));
  let acks: nkruntime.StorageWriteAck[];
  try {
    acks = nk.storageWrite(writes);
  } catch (e) {
    throw new Error('A castle changed while this was being sent (another request or player got there first). Retry with the same requestId.');
  }
  for (let i = 0; i < acks.length; i++) {
    for (let j = 0; j < kingdoms.length; j++) if (acks[i].collection === KINGDOM_COLLECTION && acks[i].userId === kingdoms[j].userId) kingdoms[j]._version = acks[i].version;
  }
}

function subTroops(a: MarchTroops, b: MarchTroops): MarchTroops {
  return { infantry: a.infantry - b.infantry, ranged: a.ranged - b.ranged, cavalry: a.cavalry - b.cavalry };
}

function scaleTroops(t: MarchTroops, frac: number): MarchTroops {
  return { infantry: Math.min(t.infantry, Math.round(t.infantry * frac)), ranged: Math.min(t.ranged, Math.round(t.ranged * frac)), cavalry: Math.min(t.cavalry, Math.round(t.cavalry * frac)) };
}

function homeTroopsOf(state: KingdomState): MarchTroops {
  return { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry };
}

function setHomeTroops(state: KingdomState, t: MarchTroops): void {
  const next: any = {};
  for (const k in state.troops) next[k] = (state.troops as any)[k];
  next.infantry = t.infantry;
  next.ranged = t.ranged;
  next.cavalry = t.cavalry;
  state.troops = next;
}

function addPvpReport(state: KingdomState, r: { kind: string; title: string; lines: string[]; outcome: string; intel?: any; factors?: any; replayId?: string }, now: number): void {
  const seq = (state.pvpReportSeq || 0) + 1;
  state.pvpReportSeq = seq;
  const list = (state.pvpReports || []).slice();
  list.unshift({ id: `pvp_${seq}`, kind: r.kind, at: now, title: r.title, lines: r.lines, outcome: r.outcome, intel: r.intel || null, factors: r.factors || null, replayId: r.replayId || '' } as any); // replayId: package 44
  while (list.length > PVP_REPORT_KEEP) list.pop();
  state.pvpReports = list;
  addMail(state, { category: 'report', title: r.title, body: r.lines.join('\n') }, now);
}

// Is the castle closed to attacks and scouts at `at`? Peace Shield, beginner or post-defeat protection.
function castleProtection(state: KingdomState, at: number): string {
  if (shieldUntil(state) > at) return 'a Peace Shield';
  const p = protectionOf(state, at);
  if (p.beginnerUntil > at) return 'beginner protection';
  if (p.postDefeatUntil > at) return 'post-defeat protection';
  return '';
}

function defensePower(defender: KingdomState, embassy: EmbassyEntry[]): { garrison: number; wallPercent: number; reinforcement: number; total: number } {
  // Package 22: Fortification adds to the Wall; Shield Craft and Bulwark strengthen the garrison.
  const wallPercent = WALL_BONUS_PERCENT * Math.max(0, defender.buildings.wall.level - 1) + researchPercent(defender, 'siege_walls');
  const wallNow = Math.round(wallPercent * wallHpPercent(defender, nowSeconds())) / 100; // a damaged Wall protects less (items_final.ts)
  const guard = 1 + (researchPercent(defender, 'mil_shields') + talentPercent(defender, 'war_defense') + governorPercent(defender, 'garrison_defense') + beastPercent(defender, 'defense') + (decreeActive(defender, 'martial_law') ? 5 : 0) + blessingPercent(defender, 'garrison') + resistancePercent(defender) + territoryPercent(defender) + (onHighGround(defender.coords) ? 10 : 0)) / 100; // hills: package 42 // beast and decree: package 43
  const home = homeTroopsOf(defender);
  // Mercenary Contract (package 45): 1,000 hired Infantry add power to the garrison and take no wounds.
  const hired = itemEffectActive(defender, 'mercenary_contract', nowSeconds()) ? { infantry: home.infantry + 1000, ranged: home.ranged, cavalry: home.cavalry } : home;
  const ground = terrainAt(defender.coords); // terrain.ts: the garrison and reinforcements fight on it too
  const garrison = Math.round(powerWith(withTerrain(huntConditions(defender), ground), hired) * guard * (1 + wallNow / 100));
  let reinforcement = 0;
  for (let i = 0; i < embassy.length; i++) reinforcement += Math.round(embassy[i].power * terrainFactorFor(embassy[i].troops, ground, ''));
  return { garrison: garrison, wallPercent: wallNow, reinforcement: reinforcement, total: garrison + reinforcement };
}

// What a scout learns, by the scout's Watchtower level. Anti-Scout hides everything.
function castleScoutIntel(attacker: KingdomState, defender: KingdomState, embassy: EmbassyEntry[], at: number): any {
  if (defender.activeBuffs && defender.activeBuffs.antiScoutUntil > at) {
    // Scout Hawk (package 45): a rough troop count through Anti-Scout, nothing else.
    if (itemEffectActive(attacker, 'scout_hawk', at)) {
      const n = totalTroops(homeTroopsOf(defender));
      const shown = itemEffectActive(defender, 'phantom_banner', at) ? phantomTroops(n, itemEffectUntil(defender, 'phantom_banner')) : n;
      return { hidden: false, pierced: true, approximate: true, troopsTotal: Math.round(shown / 100) * 100, note: 'Your Scout Hawk saw through Anti-Scout: a rough troop count only.' };
    }
    return { hidden: true, note: 'Anti-Scout hid this castle: nothing could be seen.' };
  }
  const w = watchtowerLevel(attacker);
  const home = homeTroopsOf(defender);
  const r10 = (n: number) => Math.round(n / 10) * 10;
  const intel: any = {
    hidden: false,
    watchtower: w,
    resources: { food: r10(defender.resources.food), timber: r10(defender.resources.timber), gold: r10(defender.resources.gold) },
    troopsTotal: w >= 2 ? totalTroops(home) : r10(totalTroops(home)),
    approximate: w < 2
  };
  if (w >= 2) {
    intel.troops = home;
    intel.wallLevel = defender.buildings.wall.level;
  }
  // Phantom Banner (package 45): the scout believes false numbers.
  if (itemEffectActive(defender, 'phantom_banner', at)) {
    const pu = itemEffectUntil(defender, 'phantom_banner');
    intel.troopsTotal = phantomTroops(totalTroops(home), pu);
    if (intel.troops) intel.troops = { infantry: phantomTroops(home.infantry, pu), ranged: phantomTroops(home.ranged, pu), cavalry: phantomTroops(home.cavalry, pu) };
  }
  if (w >= 3) {
    let rein = 0;
    for (let i = 0; i < embassy.length; i++) rein += totalTroops(embassy[i].troops);
    intel.reinforcements = rein;
    const cond = huntConditions(defender);
    intel.hero = cond.heroId ? `${cond.heroName} Lv.${cond.heroLevel}` : '';
    intel.defensePower = defensePower(defender, embassy).total;
  }
  intel.note = w >= 3 ? 'Watchtower Lv.3: troops by type, Wall, reinforcements and hero.' : w >= 2 ? 'Watchtower Lv.2: troops by type and Wall. Lv.3 also shows reinforcements and hero.' : 'Watchtower Lv.1: resources and rounded troop total. Lv.2 shows troops by type.';
  return intel;
}

function intelLines(intel: any): string[] {
  if (intel.hidden) return [intel.note];
  if (intel.pierced) return [`Troops at home: about ${intel.troopsTotal}.`, intel.note]; // Scout Hawk (package 45)
  const lines = [`Resources: ${intel.resources.food} Food, ${intel.resources.timber} Timber, ${intel.resources.gold} Gold.`];
  lines.push(intel.troops ? `Troops at home: ${intel.troops.infantry} Infantry, ${intel.troops.ranged} Ranged, ${intel.troops.cavalry} Cavalry. Wall Lv.${intel.wallLevel}.` : `Troops at home: about ${intel.troopsTotal}.`);
  if (intel.reinforcements !== undefined) lines.push(`Reinforcements: ${intel.reinforcements}. Hero: ${intel.hero || 'none'}. Defense power ${intel.defensePower}.`);
  lines.push(intel.note);
  return lines;
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------
interface PvpCache {
  caller: KingdomState;
  kingdoms: { [id: string]: KingdomState };
}

function cached(nk: nkruntime.Nakama, c: PvpCache, id: string): KingdomState | null {
  if (id === c.caller.userId) return c.caller;
  if (!c.kingdoms[id]) {
    const k = loadKingdom(nk, id);
    if (!k) return null;
    c.kingdoms[id] = k;
  }
  return c.kingdoms[id];
}

function marchOf(state: KingdomState, id: string): PvpMarch | null {
  return (state.pvpMarches || []).filter((m) => m.id === id)[0] || null;
}

function updateMarch(state: KingdomState, id: string, patch: any): void {
  state.pvpMarches = (state.pvpMarches || []).map((m) => (m.id === id ? shallowWith(m, patch) : m));
}

function resolveEntry(nk: nkruntime.Nakama, c: PvpCache, defender: KingdomState, doc: InboundDoc, e: InboundEntry): void {
  const sender = cached(nk, c, e.fromId);
  if (!sender) return;
  const m = marchOf(sender, e.marchId);
  if (!m || m.status !== 'outbound') return; // recalled before arrival
  const at = e.arriveAt;
  const dName = defender.castleName || playerName(defender);
  if (e.kind === 'scout') {
    const blocked = castleProtection(defender, at);
    if (blocked) {
      updateMarch(sender, m.id, { status: 'returning', outcome: 'blocked' });
      addPvpReport(sender, { kind: 'scout', title: `Scout turned back at ${dName}`, lines: [`${dName} was under ${blocked} when your scout arrived.`], outcome: 'blocked' }, at);
      return;
    }
    const intel = castleScoutIntel(sender, defender, doc.embassy, at);
    intel.targetId = defender.userId; // package 17: the planner finds the latest scout of a castle
    updateMarch(sender, m.id, { status: 'returning', outcome: intel.hidden ? 'hidden' : 'scouted' });
    addPvpReport(sender, { kind: 'scout', title: `Scout report: ${dName}`, lines: intelLines(intel), outcome: intel.hidden ? 'hidden' : 'scouted', intel: intel }, at);
    const known = watchtowerLevel(defender) >= 2;
    addPvpReport(defender, { kind: 'scouted', title: known ? `${e.fromName} scouted your castle` : 'Your castle was scouted', lines: [intel.hidden ? 'Anti-Scout hid your castle from them.' : 'They saw your resources and troops.', known ? '' : 'Watchtower Lv.2 shows who scouts you.'].filter((x) => !!x), outcome: intel.hidden ? 'hidden' : 'scouted' }, at);
    return;
  }
  if (e.kind === 'reinforce') {
    let held = 0;
    for (let i = 0; i < doc.embassy.length; i++) held += totalTroops(doc.embassy[i].troops);
    if (held + totalTroops(e.troops) > embassyCapacity(defender) || !defender.guildId || defender.guildId !== sender.guildId) {
      const why = defender.guildId !== sender.guildId ? 'You are no longer in the same Guild.' : `The Embassy was full (${held}/${embassyCapacity(defender)}).`;
      updateMarch(sender, m.id, { status: 'returning', outcome: 'refused' });
      addPvpReport(sender, { kind: 'reinforcement', title: `Reinforcement turned back at ${dName}`, lines: [why, 'Your troops are marching home.'], outcome: 'refused' }, at);
      return;
    }
    const list = doc.embassy.slice();
    list.push({ marchId: m.id, ownerId: sender.userId, ownerName: e.fromName, troops: e.troops, power: e.power, arrivedAt: at });
    doc.embassy = list;
    updateMarch(sender, m.id, { status: 'stationed', outcome: 'stationed' });
    addPvpReport(defender, { kind: 'reinforcement', title: `${e.fromName} reinforced your castle`, lines: [`${totalTroops(e.troops)} troops arrived at your Embassy. They stay ${e.fromName}'s and return when recalled.`], outcome: 'stationed' }, at);
    return;
  }
  // Attack: shields and protection are checked on arrival, so one raised mid-march still holds.
  const blocked = castleProtection(defender, at);
  if (blocked) {
    updateMarch(sender, m.id, { status: 'returning', outcome: 'shielded' });
    addPvpReport(sender, { kind: 'attack', title: `Attack on ${dName} bounced`, lines: [`${dName} was under ${blocked} when your march arrived. No battle; all ${totalTroops(e.troops)} troops are marching home.`], outcome: 'shielded' }, at);
    addPvpReport(defender, { kind: 'defense', title: `${e.fromName}'s attack bounced off your ${blocked}`, lines: ['No battle took place.'], outcome: 'shielded' }, at);
    return;
  }
  // Ambush Camp (package 53): a camp in the forest by the route strikes the attack before the gate.
  const amb = ambushAttack(defender, e.fromX !== undefined && e.fromY !== undefined ? { x: e.fromX, y: e.fromY } : null, e.power, e.fromName, at, !!(m.path && m.path.length));
  const def0 = defensePower(defender, doc.embassy);
  // Champion Duel (package 54): the challenger's lead hero meets the defender's before the battle.
  const duel = (m as any).duel ? championDuel(sender, defender, m.id) : null;
  const def = duel && duel.winner === 'defender' ? shallowWith(def0, { total: Math.round(def0.total * (1 + DUEL_BONUS)) }) : def0;
  if (duel && duel.winner) { addDuelRecord(sender, duel.winner === 'attacker'); addDuelRecord(defender, duel.winner === 'defender'); }
  // Wall Trap Blueprint (package 45): the first attack at the gate loses 15% of its power; used up.
  const trapped = !!(defender as any).wallTrapArmed;
  if (trapped) delete (defender as any).wallTrapArmed;
  const duelPower = duel && duel.winner === 'attacker' ? Math.round(amb.power * (1 + DUEL_BONUS)) : amb.power;
  // Vengeance (package 55): an attack on your Nemesis gains 15%.
  const vengeance = isNemesis(sender, defender.userId, at);
  const vengPower0 = vengeance ? Math.round(duelPower * (1 + VENGEANCE_BONUS)) : duelPower;
  const blessF = blessingAttackFactor(sender, e.troops); // package 56: the King's Heritage Blessing
  const vengPower = blessF > 1 ? Math.round(vengPower0 * blessF) : vengPower0;
  const power = trapped ? Math.round(vengPower * 0.85) : vengPower;
  const ratio = def.total > 0 ? power / def.total : 99;
  const win = ratio >= 1;
  const atkFrac = win ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6;
  const defFrac = win ? 0.5 : Math.max(0.05, Math.min(0.3, 0.3 * ratio));
  const atkWounded = scaleTroops(e.troops, atkFrac);
  // Garrison wounds go to the defender's Hospital.
  const garrisonWounded = scaleTroops(homeTroopsOf(defender), defFrac);
  setHomeTroops(defender, subTroops(homeTroopsOf(defender), garrisonWounded));
  const dAdmit = admitWounded(defender, garrisonWounded, at, `Defense against ${e.fromName}`);
  // Reinforcement wounds leave the Embassy and go to each owner's Hospital.
  const reinLines: string[] = [];
  doc.embassy = doc.embassy.map((r) => {
    const w = scaleTroops(r.troops, defFrac);
    if (totalTroops(w) === 0) return r;
    const owner = cached(nk, c, r.ownerId);
    const left = subTroops(r.troops, w);
    if (owner) {
      admitWounded(owner, w, at, `Defending ${dName}`);
      updateMarch(owner, r.marchId, { troops: left, wounded: addTroops(marchOf(owner, r.marchId) ? (marchOf(owner, r.marchId) as PvpMarch).wounded : emptyTroops(), w) });
      addPvpReport(owner, { kind: 'reinforcement', title: `Your reinforcement fought at ${dName}`, lines: [`${e.fromName} attacked. ${totalTroops(w)} of your troops were wounded and sent to your Hospital; ${totalTroops(left)} remain at the Embassy.`], outcome: win ? 'defeat' : 'victory' }, at);
    }
    reinLines.push(`${r.ownerName}: ${totalTroops(w)} wounded`);
    return shallowWith(r, { troops: left, power: Math.round(r.power * (1 - defFrac)) });
  });
  let loot = { food: 0, timber: 0, gold: 0 };
  if (win) {
    const cap = marchCapacity(subTroops(e.troops, atkWounded));
    const safe = itemEffectActive(defender, 'royal_vault_lock', at) ? 1e15 : vaultProtected(defender); // Royal Vault Lock
    const exposed = (n: number) => Math.max(0, n - safe);
    const want = { food: Math.floor((exposed(defender.resources.food) * LOOT_PERCENT) / 100), timber: Math.floor((exposed(defender.resources.timber) * LOOT_PERCENT) / 100), gold: Math.floor((exposed(defender.resources.gold) * LOOT_PERCENT) / 100) };
    const sumWant = want.food + want.timber + want.gold;
    const k = sumWant > cap && sumWant > 0 ? cap / sumWant : 1;
    loot = { food: Math.floor(want.food * k), timber: Math.floor(want.timber * k), gold: Math.floor(want.gold * k) };
    defender.resources.food -= loot.food;
    defender.resources.timber -= loot.timber;
    defender.resources.gold -= loot.gold;
    applyCastleDefeat(defender, at, e.fromName);
    markResistance(defender, at); // package 57: Spirit of Resistance
    markCastleAftermath(nk, defender, at); // package 58: smoke and the shield timer on the map
    if (defender.activeBuffs && defender.activeBuffs.guardiansSealArmed) {
      defender.activeBuffs = { shieldUntil: Math.max(shieldUntil(defender), at + GUARDIAN_SHIELD_SEC), antiScoutUntil: defender.activeBuffs.antiScoutUntil, guardiansSealArmed: false };
    }
  }
  damageWall(defender, win ? 30 : 10, at);
  const bountyLine = win ? bountyAfterVictory(nk, c, sender, defender, at) : ''; // Bounty Warrant (45)
  const captureLine = win ? captureAfterVictory(sender, defender, at) : ''; // package 44
  const ground = terrainAt(defender.coords);
  const factors = { terrain: ground, targetId: defender.userId, targetName: dName, troops: e.troops, power: e.power, cond: m.cond || null, siegePercent: m.siegePercent || 0, defense: def, ratio: Math.round(ratio * 100) / 100, attackerWoundPercent: Math.round(atkFrac * 100), defenderWoundPercent: Math.round(defFrac * 100), victory: win, ambushCut: amb.cut, duel: duel, vengeance: vengeance };
  const replayId = saveReplay(nk, sender, defender, m.id, factors, at); // package 44
  updateMarch(sender, m.id, { status: 'returning', outcome: win ? 'victory' : 'defeat', wounded: atkWounded, loot: loot });
  if (win) acRecordLoot(nk, sender.userId, defender.userId, loot, def.total, at, m.id); // package 37: feeder castles
  // Nemesis (package 55): the attack is marked on the defender; a won Vengeance settles the score.
  const nowNemesis = recordFoeHit(defender, sender.userId, e.fromName, sender.coords, at);
  if (vengeance && win) settleVengeance(sender, defender.userId);
  const vengeanceLine = vengeance ? `Vengeance: ${dName} is your Nemesis, so your attack gained ${Math.round(VENGEANCE_BONUS * 100)}%.${win ? ' Vengeance served: the score is settled.' : ' They stay your Nemesis.'}` : '';
  const nemesisLine = nowNemesis ? `${e.fromName} has attacked you ${NEMESIS_HITS} times in ${NEMESIS_SEC / 3600} hours and is now your Nemesis. Strike back for +${Math.round(VENGEANCE_BONUS * 100)}%.` : '';
  const summary = `${amb.line ? amb.line + ' ' : ''}${duel && duel.line ? duel.line + ' ' : ''}${vengeanceLine ? vengeanceLine + ' ' : ''}${trapped ? `Oil Gate and Iron Spikes cut the attack from ${vengPower} to ${power}. ` : ''}Attack ${power} vs defense ${def.total} (garrison ${def.garrison}${def.wallPercent > 0 ? ` incl. Wall +${def.wallPercent}%` : ''}, reinforcements ${def.reinforcement}): ratio ${(Math.round(ratio * 100) / 100).toFixed(2)}. Fought on ${terrainNote(ground, '')}.`;
  addPvpReport(sender, {
    kind: 'attack', title: `${win ? 'Victory' : 'Defeat'} at ${dName}`,
    lines: [summary, `Your wounded: ${totalTroops(atkWounded)} (they come home with the march).`, `Defenders wounded: ${totalTroops(garrisonWounded)} garrison${reinLines.length ? ', ' + reinLines.join(', ') : ''}.`, win ? `Loot: ${loot.food} Food, ${loot.timber} Timber, ${loot.gold} Gold.` : 'No loot.'].concat(captureLine ? [captureLine] : [], bountyLine ? [bountyLine] : []),
    outcome: win ? 'victory' : 'defeat',
    factors: factors,
    replayId: replayId
  } as any, at);
  addPvpReport(defender, {
    kind: 'defense', title: `${win ? 'Defeat' : 'Victory'}: ${e.fromName} attacked your castle`,
    lines: (nemesisLine ? [nemesisLine] : []).concat([summary, `Your wounded: ${totalTroops(garrisonWounded)} (${totalTroops(dAdmit.hospital)} to the Hospital${totalTroops(dAdmit.overflow) ? `, ${totalTroops(dAdmit.overflow)} to the starter queue` : ''}${totalTroops(dAdmit.lost) ? `, ${totalTroops(dAdmit.lost)} lost` : ''}).`, reinLines.length ? `Reinforcements: ${reinLines.join(', ')}.` : 'No reinforcements.', win ? `Lost: ${loot.food} Food, ${loot.timber} Timber, ${loot.gold} Gold.` : 'Nothing was taken.'].concat(win && expansionOn(defender, 'rivalry') ? ['Spirit of Resistance: your home defense is 15% stronger for the next 24 hours.'] : [])),
    outcome: win ? 'defeat' : 'victory',
    replayId: replayId
  } as any, at);
  // War Heat-Map (package 54): the battle, any ambush and any duel mark the map for 24 hours.
  const realm = realmOfState(defender);
  const heat: HeatEvent = { x: defender.coords.x, y: defender.coords.y, at: at, kind: 'attack', a: e.fromName, d: dName, aId: sender.userId, dId: defender.userId, winner: '', ap: power, dp: def.total, aw: Math.round(atkFrac * 100), dw: Math.round(defFrac * 100), ah: heroNameOf(sender), dh: heroNameOf(defender), an: sender.nation || '', dn: defender.nation || '' }; // live clash HUD: package 58
  recordClash(nk, realm, shallowWith(heat, { kind: 'attack', winner: win ? 'attacker' : 'defender' }));
  if (amb.cut > 0) recordClash(nk, realm, shallowWith(heat, { kind: 'ambush', winner: 'defender' }));
  if (duel && duel.winner) recordClash(nk, realm, shallowWith(heat, { kind: 'duel', winner: duel.winner }));
  if (vengeance && win) recordClash(nk, realm, shallowWith(heat, { kind: 'vengeance', winner: 'attacker' }));
  if (captureLine) addPvpReport(defender, { kind: 'defense', title: `Your hero was captured by ${e.fromName}`, lines: [captureLine, 'Pay the ransom from Heroes → Captive, or wait.'], outcome: 'defeat' }, at);
}

// Resolves every due arrival at one castle. Writes everything it changed (including the caller).
// Returns true when something was resolved.
function settleCastle(nk: nkruntime.Nakama, caller: KingdomState, defenderId: string, now: number): boolean {
  const ib = readInbound(nk, defenderId);
  const due = ib.doc.entries.filter((e) => e.arriveAt <= now).sort((a, b) => a.arriveAt - b.arriveAt || a.seq - b.seq);
  if (due.length === 0) return false;
  const c: PvpCache = { caller: caller, kingdoms: {} };
  const defender = cached(nk, c, defenderId);
  if (!defender) return false;
  const doc: InboundDoc = { seq: ib.doc.seq, entries: ib.doc.entries.filter((e) => e.arriveAt > now), embassy: ib.doc.embassy.slice() };
  for (let i = 0; i < due.length; i++) resolveEntry(nk, c, defender, doc, due[i]);
  const ks: KingdomState[] = [caller];
  for (const id in c.kingdoms) ks.push(c.kingdoms[id]);
  commitPvp(nk, ks, [{ userId: defenderId, doc: doc, version: ib.version }]);
  return true;
}

// Brings returning PvP marches home (troops, wounds and loot). No storage access: runs in sync.
function settlePvpReturns(state: KingdomState, now: number): boolean {
  const list = state.pvpMarches || [];
  if (!list.some((m) => m.status === 'returning' && m.returnAt <= now)) return false;
  const keep: PvpMarch[] = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m.status !== 'returning' || m.returnAt > now) { keep.push(m); continue; }
    const w = m.wounded || emptyTroops();
    const back = subTroops(m.troops, m.kind === 'reinforce' ? emptyTroops() : w);
    setHomeTroops(state, addTroops(homeTroopsOf(state), back));
    if (m.kind !== 'reinforce' && totalTroops(w) > 0) admitWounded(state, w, m.returnAt, `Attack on ${m.targetName}`);
    if (m.loot) {
      state.resources.food += m.loot.food;
      state.resources.timber += m.loot.timber;
      state.resources.gold += m.loot.gold;
    }
  }
  state.pvpMarches = keep;
  return true;
}

// Settles the caller's castle and the castles their due marches are heading to.
function settlePvpFor(nk: nkruntime.Nakama, state: KingdomState, now: number): void {
  settleWarFor(nk, state, now);
  const targets: string[] = [state.userId];
  const list = state.pvpMarches || [];
  for (let i = 0; i < list.length; i++) if (list[i].kind !== 'wonder' && list[i].status === 'outbound' && list[i].arriveAt <= now && targets.indexOf(list[i].targetId) < 0) targets.push(list[i].targetId);
  for (let i = 0; i < targets.length; i++) settleCastle(nk, state, targets[i], now);
}

// ---------------------------------------------------------------------------
// Map lines
// ---------------------------------------------------------------------------
// PvP marches in the same shape as gathering marches (map_view `marches`), so the map draws and
// animates them from their timestamps: my own scouts, attacks, reinforcements and Wonder marches,
// and the attacks, scouts and reinforcements heading to my castle (named per Watchtower level).
const PVP_STATIONED_SEC = 10 * 365 * 86400;

function pvpLine(id: string, userId: string, ownerName: string, nation: string, kind: string, label: string, from: MapPoint, to: MapPoint, count: number,
  departAt: number, arriveAt: number, status: string, returnAt: number, travel: number, now: number): any {
  let gatherEnd = arriveAt;
  let returnStart = arriveAt;
  let progress = 1;
  let recalled = false;
  if (status === 'stationed') {
    gatherEnd = now + PVP_STATIONED_SEC;
    returnStart = gatherEnd;
    returnAt = gatherEnd + travel;
  } else if (status === 'returning') {
    const recallAt = Math.floor((returnAt + departAt) / 2);
    if (recallAt < arriveAt && returnAt - recallAt === recallAt - departAt) {
      recalled = true;
      progress = (recallAt - departAt) / Math.max(1, arriveAt - departAt);
      returnStart = recallAt;
      gatherEnd = recallAt;
    } else {
      returnStart = Math.max(arriveAt, returnAt - travel);
      gatherEnd = returnStart;
    }
  }
  const phase = now < arriveAt && !recalled ? 'outbound' : now < gatherEnd ? 'gathering' : now < returnAt ? 'returning' : 'done';
  return {
    id: id, userId: userId, ownerName: ownerName, nation: nation, tileId: '', tileLabel: label, resource: '', kind: kind,
    troops: emptyTroops(), troopCount: count, path: [{ x: from.x, y: from.y }, { x: to.x, y: to.y }], phase: phase, position: { x: to.x, y: to.y },
    departAt: departAt, arriveAt: recalled ? returnStart : arriveAt, gatherEndAt: gatherEnd, returnStartAt: returnStart, returnFromProgress: progress, returnAt: returnAt,
    amount: 0, recalled: recalled
  };
}

function pvpMapMarches(nk: nkruntime.Nakama, state: KingdomState, now: number): any[] {
  const out: any[] = [];
  const name = state.castleName || playerName(state);
  const ms = state.pvpMarches || [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    if (m.targetX === undefined || m.targetY === undefined) continue;
    const from = { x: m.fromX !== undefined ? m.fromX : state.coords.x, y: m.fromY !== undefined ? m.fromY : state.coords.y };
    const line = pvpLine(m.id, state.userId, name, state.nation || '', m.kind, m.targetName, from, { x: m.targetX, y: m.targetY }, totalTroops(m.troops), m.departAt, m.arriveAt, m.status, m.returnAt, m.travelSec, now);
    if (m.path) line.path = m.path;
    const lead = leadHero(state); // package 58: hero icon over your own attack
    line.heroId = lead ? lead.heroId : '';
    out.push(line);
  }
  const w = watchtowerLevel(state);
  const ib = readInbound(nk, state.userId).doc;
  for (let i = 0; i < ib.entries.length; i++) {
    const e = ib.entries[i];
    if (e.fromX === undefined || e.fromY === undefined || e.arriveAt <= now) continue;
    const named = w >= 2 || e.kind === 'reinforce';
    out.push(pvpLine(e.marchId, e.fromId, named ? e.fromName : 'Unknown', '', e.kind, name, { x: e.fromX, y: e.fromY }, state.coords, w >= 3 || e.kind === 'reinforce' ? totalTroops(e.troops) : 0, e.departAt, e.arriveAt, 'outbound', e.arriveAt + (e.arriveAt - e.departAt), e.arriveAt - e.departAt, now));
  }
  return out;
}

// Guild pins, the four Dark Citadels (and which one my Guild's rally targets) for the map.
function mapOverlays(nk: nkruntime.Nakama, state: KingdomState): any {
  const g = state.guildId ? loadGuild(nk, state.guildId) : null;
  const mine = g && memberOf(g, state.userId) ? g : null;
  const rally = mine ? citadelOf(mine).rally : null;
  return {
    pins: mine ? (mine.pins || []).map((p) => ({ id: p.id, x: p.x, y: p.y, label: p.label, by: p.by })) : [],
    citadels: CITADELS.map((c) => ({ id: c.id, x: c.x, y: c.y, label: c.label, level: c.level, rally: !!rally && rally.citadelId === c.id ? rally.status : '' })),
    tactics: tacticsOverlay(nk, state, nowSeconds()) // package 42
  };
}

// ---------------------------------------------------------------------------
// Views and RPCs
// ---------------------------------------------------------------------------
function pvpStatusView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const ib = readInbound(nk, state.userId).doc;
  const w = watchtowerLevel(state);
  let held = 0;
  for (let i = 0; i < ib.embassy.length; i++) held += totalTroops(ib.embassy[i].troops);
  return {
    marches: (state.pvpMarches || []).map((m) => shallowWith(m, { phase: m.status === 'outbound' ? 'outbound' : m.status })),
    // Incoming marches: Watchtower Lv.1 shows kind and arrival, Lv.2 the sender, Lv.3 the troop count.
    incoming: ib.entries.filter((e) => e.kind !== 'reinforce' || true).sort((a, b) => a.arriveAt - b.arriveAt).map((e) => ({
      kind: e.kind, arriveAt: e.arriveAt, fromName: w >= 2 || e.kind === 'reinforce' ? e.fromName : 'Unknown', troops: w >= 3 || e.kind === 'reinforce' ? totalTroops(e.troops) : -1
    })),
    embassy: ib.embassy.map((r) => ({ ownerId: r.ownerId, ownerName: r.ownerName, troops: r.troops, count: totalTroops(r.troops), arrivedAt: r.arrivedAt })),
    embassyUsed: held,
    embassyCapacity: embassyCapacity(state),
    watchtower: w,
    protection: protectionView(state, now),
    shieldUntil: shieldUntil(state),
    antiScoutUntil: state.activeBuffs ? state.activeBuffs.antiScoutUntil : 0,
    guardiansSealArmed: state.activeBuffs ? !!state.activeBuffs.guardiansSealArmed : false,
    wallHp: wallHpPercent(state, now),
    reports: state.pvpReports || [],
    slotsFree: marchSlots(state) - marchesInUse(state),
    now: now
  };
}

const rpcPvpStatus: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  const now = nowSeconds();
  settlePvpFor(nk, state, now);
  return respond(state, { pvp: pvpStatusView(nk, state, now) });
};

const rpcCastleView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const id = String(req.userId || '');
  if (id && id !== state.userId) settleCastle(nk, state, id, now);
  const t = id ? loadKingdom(nk, id) : null;
  if (!t || !t.nation) throw new Error('That castle is gone.');
  const g = t.guildId ? loadGuild(nk, t.guildId) : null;
  const guildmate = !!state.guildId && state.guildId === t.guildId && !!g && !!memberOf(g, t.userId);
  const prot = castleProtection(t, now);
  const dist = pathLength(routeBetween(state.coords, t.coords));
  const ib = readInbound(nk, t.userId).doc;
  let held = 0;
  for (let i = 0; i < ib.embassy.length; i++) held += totalTroops(ib.embassy[i].troops);
  return respond(state, {
    castle: {
      userId: t.userId, name: t.castleName || playerName(t), nation: shownNation(t.nation, (t as any).disguise ? shallowWith((t as any).disguise, { guildId: t.guildId || '' }) : null, t.userId, state, now), might: t.might, x: t.coords.x, y: t.coords.y,
      guildTag: g && memberOf(g, t.userId) ? g.tag : '', guildmate: guildmate, self: t.userId === state.userId,
      protected: !!prot, protection: prot, distance: Math.round(dist),
      scoutSec: Math.max(MIN_TRAVEL_SEC, Math.ceil(dist / SCOUT_SPEED)), scoutFood: PVP_SCOUT_FOOD,
      embassyUsed: guildmate ? held : -1, embassyCapacity: guildmate ? embassyCapacity(t) : -1,
      seaSec: routeChoices(nk, state, t.coords, TROOP_SPEED.infantry, now).seaSec, landSec: routeChoices(nk, state, t.coords, TROOP_SPEED.infantry, now).landSec, bountyGold: bountyOn(t, now) ? (bountyOn(t, now) as Bounty).gold : 0,
      attacksLeft: REPEAT_ATTACK_LIMIT - (state.pvpHistory || []).filter((h) => h.targetId === t.userId && h.at > now - REPEAT_ATTACK_WINDOW).length
    }
  });
};

const rpcPvpDispatch: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  if (!(ctx as any).devBot) requireMapUnlocked(state);
  const kind = String(req.kind || '') as PvpKind;
  if (['scout', 'attack', 'reinforce'].indexOf(kind) < 0 || kind === 'wonder') throw new Error('Choose scout, attack or reinforce.');
  const targetId = String(req.targetUserId || '');
  if (!targetId || targetId === state.userId) throw new Error('Choose another player\'s castle.');
  settleCastle(nk, state, targetId, now);
  const t = loadKingdom(nk, targetId);
  if (!t || !t.nation) throw new Error('That castle is gone.');
  if (realmOfState(t) !== realmOfState(state)) throw new Error('That castle is in another Kingdom.');
  if (kind === 'attack') { const lock = kvkUnityLock(nk, state, now); if (lock) throw new Error(lock); } // package 61
  const tName = t.castleName || playerName(t);
  if (marchesInUse(state) >= marchSlots(state)) throw new Error(`All ${marchSlots(state)} march slots are in use.`);
  const sameGuild = !!state.guildId && state.guildId === t.guildId && !!guildOf(nk, state) && !!memberOf(guildOf(nk, state) as Guild, targetId);
  let troops: MarchTroops = emptyTroops();
  if (kind === 'reinforce') {
    if (!sameGuild) throw new Error('You can only reinforce members of your Guild.');
    if ((state.pvpMarches || []).some((m) => m.kind === 'reinforce' && m.targetId === targetId && m.status !== 'returning')) throw new Error(`You already have troops with ${tName}.`);
  } else {
    if (sameGuild) throw new Error('You cannot attack or scout a member of your Guild.');
    const pact = ceasefireBetween(nk, state.guildId, t.guildId, now); // Royal Ceasefire Pact (package 45)
    if (pact) throw new Error(`A Royal Ceasefire Pact between [${pact.tagA}] and [${pact.tagB}] holds for ${formatDuration(pact.until - now)}.`);
    const prot = castleProtection(t, now);
    if (prot) throw new Error(`${tName} is under ${prot}.`);
    const mine = castleProtection(state, now);
    if (kind === 'attack' && mine && mine !== 'post-defeat protection') {
      // Attacking ends your own beginner protection and Peace Shield.
      if (!req.dropProtection) throw new Error(`Attacking ends your ${mine}. Send again with dropProtection to confirm.`);
      state.activeBuffs = { shieldUntil: 0, antiScoutUntil: state.activeBuffs.antiScoutUntil, guardiansSealArmed: state.activeBuffs.guardiansSealArmed };
      const p = protectionOf(state, now);
      if (p.beginnerUntil > now) state.protection = { beginnerUntil: now, beginnerEndedReason: 'You attacked another castle', postDefeatUntil: p.postDefeatUntil };
    }
  }
  if (kind === 'attack') {
    const recent = (state.pvpHistory || []).filter((h) => h.targetId === targetId && h.at > now - REPEAT_ATTACK_WINDOW);
    if (recent.length >= REPEAT_ATTACK_LIMIT) throw new Error(`Repeat-attack protection: you can attack ${tName} ${REPEAT_ATTACK_LIMIT} times an hour. Next in ${formatDuration(recent[0].at + REPEAT_ATTACK_WINDOW - now)}.`);
  }
  if (kind === 'scout') {
    if (state.resources.food < PVP_SCOUT_FOOD) throw new Error(`Scouting costs ${PVP_SCOUT_FOOD} Food.`);
    state.resources.food -= PVP_SCOUT_FOOD;
  } else {
    troops = parseTroops(req.troops);
    if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop.');
    const home = homeTroopsOf(state);
    if (troops.infantry > home.infantry || troops.ranged > home.ranged || troops.cavalry > home.cavalry) throw new Error('You do not have that many troops in the castle.');
  }
  const ib = readInbound(nk, targetId);
  if (kind === 'reinforce') {
    let held = 0;
    for (let i = 0; i < ib.doc.embassy.length; i++) held += totalTroops(ib.doc.embassy[i].troops);
    for (let i = 0; i < ib.doc.entries.length; i++) if (ib.doc.entries[i].kind === 'reinforce') held += totalTroops(ib.doc.entries[i].troops);
    if (held + totalTroops(troops) > embassyCapacity(t)) throw new Error(`${tName}'s Embassy is full: ${held}/${embassyCapacity(t)} with reinforcements on the way.`);
  }
  const path = routeFor(state.coords, t.coords, req.sea); // land or sea (package 42)
  const dist = pathLength(path);
  const travel = Math.max(MIN_TRAVEL_SEC, tacticalTravel(nk, state, path, Math.ceil(dist / (kind === 'scout' ? SCOUT_SPEED : marchSpeed(troops))), now).travelSec); // package 42
  const seq = ib.doc.seq + 1;
  const id = `pm_${state.userId.slice(0, 8)}_${targetId.slice(0, 8)}_${now}_${seq}`; // the target in the id: the seq counts per target, so two castles attacked in one second gave one id
  const ground = terrainAt(t.coords); // the battle is fought at the target castle (terrain.ts)
  const attackCond = withTerrain(huntConditions(state), ground);
  const power0 = kind === 'scout' ? 0
    : kind === 'attack' ? Math.round(powerWith(attackCond, troops) * (1 + siegeAttackPercent(state) / 100) * (itemEffectActive(state, 'battle_elixir', now) ? 1.15 : 1)) // Siege Engineers (package 22), Battle Elixir (45)
    : huntPower(state, troops);
  const squad = kind === 'attack' ? useTribeSquad(state, now) : null; // package 59: a hired tribe warband joins the attack
  const power = power0 + (squad ? squad.power : 0);
  const march: PvpMarch = { id: id, kind: kind, targetId: targetId, targetName: tName, troops: troops, power: power, departAt: now, arriveAt: now + travel, returnAt: now + 2 * travel, travelSec: travel, status: 'outbound', outcome: '', wounded: emptyTroops(), loot: { food: 0, timber: 0, gold: 0 }, fromX: state.coords.x, fromY: state.coords.y, targetX: t.coords.x, targetY: t.coords.y };
  if (req.sea) march.path = path;
  if (kind === 'attack') { march.cond = attackCond; march.siegePercent = siegeAttackPercent(state); if (req.duel) (march as any).duel = true; } // Champion Duel (package 54)
  if (squad) (march as any).squad = { name: squad.name, power: squad.power }; // package 59
  setHomeTroops(state, subTroops(homeTroopsOf(state), troops));
  const ms = (state.pvpMarches || []).slice();
  ms.push(march);
  state.pvpMarches = ms;
  if (kind === 'attack') {
    const hist = (state.pvpHistory || []).filter((h) => h.at > now - REPEAT_ATTACK_WINDOW);
    hist.push({ targetId: targetId, at: now });
    state.pvpHistory = hist;
  }
  const entries = ib.doc.entries.slice();
  entries.push({ marchId: id, seq: seq, kind: kind, fromId: state.userId, fromName: state.castleName || playerName(state), troops: troops, power: power, departAt: now, arriveAt: now + travel, fromX: state.coords.x, fromY: state.coords.y });
  const result = { march: march };
  logRequest(state, req.requestId, 'pvp_dispatch', result);
  commitPvp(nk, [state], [{ userId: targetId, doc: { seq: seq, entries: entries, embassy: ib.doc.embassy }, version: ib.version }]);
  if (kind === 'attack' || kind === 'scout') { // package 50: the defender hears about it even with the game closed
    pushNotifySafe(nk, _logger, ctx.env, targetId, 'attacks', kind === 'attack' ? 'attack' : 'scout', { name: state.castleName || playerName(state), min: Math.max(1, Math.round(travel / 60)) }, now);
  }
  return respond(state, result);
};

// Turns an outbound march back, or calls stationed reinforcements home.
const rpcPvpRecall: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  settlePvpFor(nk, state, now);
  const m = marchOf(state, String(req.marchId || ''));
  if (!m || m.status === 'returning') throw new Error('That march is already on its way home.');
  if (m.kind === 'wonder') throw new Error('Withdraw Wonder troops from the Throne War in the Event Hub.');
  const ib = readInbound(nk, m.targetId);
  const doc: InboundDoc = { seq: ib.doc.seq, entries: ib.doc.entries.filter((e) => e.marchId !== m.id), embassy: ib.doc.embassy.filter((r) => r.marchId !== m.id) };
  const back = m.status === 'outbound' ? now + (now - m.departAt) : now + m.travelSec;
  const stationed = doc.embassy.length !== ib.doc.embassy.length ? ib.doc.embassy.filter((r) => r.marchId === m.id)[0] : null;
  updateMarch(state, m.id, { status: 'returning', returnAt: back, outcome: 'recalled', troops: stationed ? stationed.troops : m.troops });
  commitPvp(nk, [state], [{ userId: m.targetId, doc: doc, version: ib.version }]);
  return respond(state, { pvp: pvpStatusView(nk, state, now) });
};

// ---------------------------------------------------------------------------
// Local development only.
// ---------------------------------------------------------------------------
const rpcDevSetBuilding: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const b = (state.buildings as any)[String(req.building || '')];
  if (!b) throw new Error('No such building.');
  b.level = Math.max(1, Math.min(cityMaxLevel(state), Math.floor(Number(req.level) || 1)));
  b.upgradeFinishAt = 0;
  saveKingdom(nk, state.userId, state);
  return respond(state, {});
};

// Makes every march heading to a castle arrive now (same second, dispatch order kept).
const rpcDevPvpArrive: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const targetId = String(req.targetUserId || state.userId);
  const ib = readInbound(nk, targetId);
  const c: PvpCache = { caller: state, kingdoms: {} };
  const entries = ib.doc.entries.map((e) => {
    const k = cached(nk, c, e.fromId);
    const shift = e.arriveAt - now;
    if (k) {
      const m = marchOf(k, e.marchId);
      if (m) updateMarch(k, m.id, { departAt: m.departAt - shift, arriveAt: now, returnAt: m.returnAt - shift });
    }
    return shallowWith(e, { departAt: e.departAt - shift, arriveAt: now });
  });
  const ks: KingdomState[] = [state];
  for (const id in c.kingdoms) ks.push(c.kingdoms[id]);
  commitPvp(nk, ks, [{ userId: targetId, doc: { seq: ib.doc.seq, entries: entries, embassy: ib.doc.embassy }, version: ib.version }]);
  return JSON.stringify({ arrived: entries.length });
};
