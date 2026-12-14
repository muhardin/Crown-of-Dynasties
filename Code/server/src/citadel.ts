// Milestone C package 13: Dark Citadel.
// A shared PvE rally. An Officer (or the Leader) opens a rally on one of the Dark Citadels in the
// Guild Zones with a scheduled departure. Members join with troops, which are reserved at once
// (taken from the castle and holding a march slot). At departure an underfilled rally is cancelled
// and every reservation released; otherwise the combined march fights with the hunt formula and
// returns later: wounded go to each member's Hospital (or starter queue), the rest come home, and
// victory rewards arrive as claim-once mail. Everything is settled lazily, in one storage write of
// the guild and every participant, by whichever request first sees the time has passed — so
// departure, return and rewards reconcile on reconnect and are never applied twice.

const CITADEL_POWER = [0, 6000, 12000, 24000, 48000, 96000];
const CITADEL_TRAVEL_SEC = 30; // each way
const CITADEL_MIN_MEMBERS = 2;
const CITADEL_MAX_MEMBERS = 10;
const CITADEL_WAIT_CHOICES = [60, 300, 900];
const CITADEL_HISTORY_KEEP = 5;

interface CitadelDef {
  id: string;
  label: string;
  level: number;
  x: number;
  y: number;
}

// Four fixed citadels in the Guild Zones (ring 2), one per quarter.
const CITADELS: CitadelDef[] = [
  { id: 'citadel_n', label: 'Dark Citadel of the North', level: 1, x: 300, y: 165 },
  { id: 'citadel_e', label: 'Dark Citadel of the East', level: 2, x: 435, y: 300 },
  { id: 'citadel_s', label: 'Dark Citadel of the South', level: 2, x: 300, y: 435 },
  { id: 'citadel_w', label: 'Dark Citadel of the West', level: 3, x: 165, y: 300 },
  // Package 24: Dark Citadel progression. Each opens once the Guild has cleared the level below.
  { id: 'citadel_bastion', label: 'Shattered Bastion', level: 4, x: 390, y: 210 },
  { id: 'citadel_throne', label: 'Obsidian Throne Fort', level: 5, x: 210, y: 390 }
];

interface RallyParticipant {
  userId: string;
  name: string;
  troops: MarchTroops;
  power: number;
  joinedAt: number;
  wounded: MarchTroops | null;
}

interface Rally {
  id: string;
  citadelId: string;
  label: string;
  level: number;
  power: number;
  leaderId: string;
  leaderName: string;
  createdAt: number;
  departAt: number;
  arriveAt: number;
  returnAt: number;
  status: 'gathering' | 'marching' | 'returned' | 'cancelled';
  cancelReason: string;
  participants: RallyParticipant[];
  result: { victory: boolean; power: number; citadelPower: number; ratio: number; woundPercent: number; wounded: number; unitedDynasty?: boolean; nations?: string[]; bonusPercent?: number } | null;
  capacity?: number; // package 24: members this rally takes (Guild level and the opener's War Pavilion)
}

interface CitadelState {
  rally: Rally | null;
  history: Rally[];
  seq: number;
}

interface RallyReservation {
  guildId: string;
  rallyId: string;
  troops: MarchTroops;
}

function citadelById(id: string): CitadelDef | null {
  return CITADELS.filter((c) => c.id === id)[0] || null;
}

function citadelRewards(level: number): MailRewards {
  return { resources: { gold: 300 * level, food: 1000 * level }, items: { bronze_scrap: 5 * level, item_speedup_15m: 1 } };
}

function citadelOf(g: Guild): CitadelState {
  return g.citadel || { rally: null, history: [], seq: 0 };
}

// Free march slots, counting a rally reservation as one march.
function freeSlots(state: KingdomState): number {
  return marchSlots(state) - marchesInUse(state);
}

function reserveTroops(state: KingdomState, troops: MarchTroops): void {
  if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop for the rally.');
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    if ((troops as any)[t] > (state.troops as any)[t]) throw new Error('You do not have that many troops in the castle.');
  }
  if (freeSlots(state) <= 0) throw new Error('All your march slots are busy. A rally needs one.');
  const left: any = {};
  for (const k in state.troops) left[k] = (state.troops as any)[k];
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) left[MARCH_TROOP_TYPES[i]] -= (troops as any)[MARCH_TROOP_TYPES[i]];
  state.troops = left;
}

function releaseTroops(state: KingdomState, troops: MarchTroops): void {
  const back: any = {};
  for (const k in state.troops) back[k] = (state.troops as any)[k];
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) back[MARCH_TROOP_TYPES[i]] += (troops as any)[MARCH_TROOP_TYPES[i]];
  state.troops = back;
  state.rally = null;
}

// Loads every participant once; the caller's own kingdom object is reused so it is written once.
function participantsKingdoms(nk: nkruntime.Nakama, caller: KingdomState, r: Rally): { [userId: string]: KingdomState } {
  const out: { [userId: string]: KingdomState } = {};
  for (let i = 0; i < r.participants.length; i++) {
    const p = r.participants[i];
    if (p.userId === caller.userId) out[p.userId] = caller;
    else {
      const k = loadKingdom(nk, p.userId);
      if (k) out[p.userId] = k;
    }
  }
  return out;
}

function finishRally(c: CitadelState, r: Rally): CitadelState {
  const history = (c.history || []).slice();
  history.unshift(r);
  while (history.length > CITADEL_HISTORY_KEEP) history.pop();
  return { rally: null, history: history, seq: c.seq };
}

// Advances the guild's rally to `now`. Returns the kingdoms it changed (write them with the guild),
// or null when nothing was due.
function settleCitadel(nk: nkruntime.Nakama, caller: KingdomState, g: Guild, now: number): KingdomState[] | null {
  let c = citadelOf(g);
  let r = c.rally;
  if (!r) return null;
  const touched: { [userId: string]: KingdomState } = {};
  let changed = false;
  if (r.status === 'gathering' && now >= r.departAt) {
    const ks = participantsKingdoms(nk, caller, r);
    if (r.participants.length < CITADEL_MIN_MEMBERS) {
      for (let i = 0; i < r.participants.length; i++) {
        const p = r.participants[i];
        const k = ks[p.userId];
        if (!k) continue;
        if (k.rally && k.rally.rallyId === r.id) releaseTroops(k, p.troops);
        addMail(k, { category: 'guild', title: `Rally cancelled: ${r.label}`, body: `Only ${r.participants.length} of the ${CITADEL_MIN_MEMBERS} members needed joined before departure. Your ${totalTroops(p.troops)} troops are back in the castle.` }, now);
        touched[p.userId] = k;
      }
      r = shallowWith(r, { status: 'cancelled', cancelReason: 'Not enough members joined before departure.' });
      c = finishRally(c, r);
      g.citadel = c;
      changed = true;
    } else {
      // Departure: the combined march fights with the hunt formula, each member with the hero and
      // gear recorded when they joined (their power).
      let power = 0;
      for (let i = 0; i < r.participants.length; i++) power += r.participants[i].power;
      // Package 24: United Dynasty — three or more rally-eligible nations in one rally.
      const ud = unitedDynastyStatus(nk);
      const nations = rallyNations(ks, ud.eligible);
      const united = ud.enabled && nations.length >= UNITED_DYNASTY_NATIONS;
      if (united) power = Math.round(power * (1 + UNITED_DYNASTY_BONUS / 100));
      // Fest points for marching (counted at departure, so joining and leaving earns nothing).
      for (let i = 0; i < r.participants.length; i++) {
        addFestPoints(g, r.participants[i].userId, FEST_POINTS.rally_join, now);
        awardGuildCredits(g, r.participants[i].userId, 'rally_join', `rally:${r.id}`, GC_RATES.rally_join, now); // package 47
      }
      const ratio = power / r.power;
      const victory = ratio >= 1;
      const frac = victory ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6;
      let woundedTotal = 0;
      const ps = r.participants.map((p) => {
        const w: MarchTroops = { infantry: 0, ranged: 0, cavalry: 0 };
        for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
          const t = MARCH_TROOP_TYPES[i];
          (w as any)[t] = Math.min((p.troops as any)[t], Math.round((p.troops as any)[t] * frac));
        }
        woundedTotal += totalTroops(w);
        return shallowWith(p, { wounded: w });
      });
      r = shallowWith(r, { status: 'marching', participants: ps, result: { victory: victory, power: power, citadelPower: r.power, ratio: Math.round(ratio * 100) / 100, woundPercent: Math.round(frac * 100), wounded: woundedTotal, unitedDynasty: united, nations: nations, bonusPercent: united ? UNITED_DYNASTY_BONUS : 0 } });
      c = { rally: r, history: c.history, seq: c.seq };
      g.citadel = c;
      changed = true;
    }
  }
  if (r && r.status === 'marching' && now >= r.returnAt) {
    const ks = participantsKingdoms(nk, caller, r);
    const res = r.result!;
    for (let i = 0; i < r.participants.length; i++) {
      const p = r.participants[i];
      const k = ks[p.userId];
      if (!k || !k.rally || k.rally.rallyId !== r.id) continue; // already settled for this member
      const w = p.wounded || emptyTroops();
      const home: MarchTroops = { infantry: p.troops.infantry - w.infantry, ranged: p.troops.ranged - w.ranged, cavalry: p.troops.cavalry - w.cavalry };
      releaseTroops(k, home);
      const admitted = admitWounded(k, w, now, 'Dark Citadel');
      const lostNote = totalTroops(admitted.lost) > 0 ? ` ${totalTroops(admitted.lost)} had no Hospital bed and were lost.` : totalTroops(admitted.overflow) > 0 ? ` ${totalTroops(admitted.overflow)} joined the starter recovery queue.` : '';
      const mail = addMail(k, {
        category: 'guild',
        title: `${res.victory ? 'Victory' : 'Defeat'}: ${r.label}`,
        body: `${r.participants.length} members, power ${res.power} against ${res.citadelPower} (ratio ${res.ratio.toFixed(2)}).${res.unitedDynasty ? ` United Dynasty: ${(res.nations || []).length} nations, +${res.bonusPercent}% power.` : ''} ${totalTroops(home)} of your troops came home; ${totalTroops(w)} were wounded.${lostNote}${res.victory ? ' Claim your share below.' : ''}`,
        rewards: res.victory ? citadelRewards(r.level) : undefined
      }, now);
      const onboarding = ftueOf(k);
      if (!onboarding.firstRallyMailId) onboarding.firstRallyMailId = mail.id;
      touched[p.userId] = k;
    }
    if (res.victory) {
      const t = g.treasury;
      g.treasury = { food: t.food, timber: t.timber, gold: t.gold + 500 * r.level };
      // Package 24: Guild XP, Fest points, Citadel progression and a Guild Gift for every member.
      addGuildXp(g, 250 * r.level, now);
      for (let i = 0; i < r.participants.length; i++) {
        addFestPoints(g, r.participants[i].userId, FEST_POINTS.citadel_win, now);
        awardGuildCredits(g, r.participants[i].userId, 'citadel_win', `citadel:${r.id}`, GC_RATES.citadel_win, now); // package 47
      }
      const prog = progressOf(g);
      const clears: { [k: string]: number } = {};
      for (const k in prog.citadelClears) clears[k] = prog.citadelClears[k];
      const firstClear = !clears[String(r.level)];
      clears[String(r.level)] = (clears[String(r.level)] || 0) + 1;
      prog.citadelClears = clears;
      saveProgress(g, prog);
      addGuildGift(g, 'citadel', `${r.label} cleared`, { resources: { gold: 200 * r.level }, items: { bronze_scrap: 2 * r.level } }, now);
      if (firstClear) {
        const next = CITADELS.filter((d) => d.level === r!.level + 1 && d.level >= CITADEL_UNLOCK_FROM)[0];
        if (next) addSystemChat(g, `${next.label} (Lv.${next.level}) is now open to the Guild.`, now);
        chronicleAdd(nk, Math.max(1, Number(g.realm) || 1), { key: `citadel_first_${r.level}`, kind: 'citadel', text: `[${g.tag}] ${g.name} were the first to clear a Lv.${r.level} Dark Citadel (${r.label}).`, guildId: g.id }, now);
      }
    }
    addGuildLog(g, { at: now, userId: r.leaderId, name: r.leaderName, kind: 'citadel', text: `${res.victory ? 'Cleared' : 'Failed'} ${r.label} with ${r.participants.length} members.`, points: 0 });
    addSystemChat(g, `Rally ${res.victory ? 'victory' : 'defeat'} at ${r.label}: ${r.participants.length} members, ${res.wounded} wounded.`, now);
    r = shallowWith(r, { status: 'returned' });
    c = finishRally(c, r);
    g.citadel = c;
    changed = true;
  }
  if (!changed) return null;
  const out: KingdomState[] = [];
  for (const id in touched) if (id !== caller.userId) out.push(touched[id]);
  return out;
}

function rallyView(r: Rally, me: string, now: number, capacity?: number): any {
  const mine = r.participants.filter((p) => p.userId === me)[0];
  let power = 0;
  for (let i = 0; i < r.participants.length; i++) power += r.participants[i].power;
  return {
    id: r.id, citadelId: r.citadelId, label: r.label, level: r.level, citadelPower: r.power, leaderId: r.leaderId, leaderName: r.leaderName,
    createdAt: r.createdAt, departAt: r.departAt, arriveAt: r.arriveAt, returnAt: r.returnAt, status: r.status, cancelReason: r.cancelReason,
    participants: r.participants.map((p) => ({ userId: p.userId, name: p.name, troops: p.troops, power: p.power, wounded: p.wounded })),
    power: power, minMembers: CITADEL_MIN_MEMBERS, maxMembers: r.capacity || capacity || CITADEL_MAX_MEMBERS, joined: !!mine, result: r.result,
    phase: r.status === 'gathering' ? 'gathering' : r.status === 'marching' ? (now < r.arriveAt ? 'marching' : 'returning') : r.status,
    rewards: citadelRewards(r.level), rewardsText: rewardsText(citadelRewards(r.level))
  };
}

function citadelView(nk: nkruntime.Nakama, g: Guild, state: KingdomState, now: number): any {
  const c = citadelOf(g);
  const me = memberOf(g, state.userId) as GuildMember;
  return {
    citadels: CITADELS.map((d) => ({ id: d.id, label: d.label, level: d.level, power: CITADEL_POWER[d.level], x: d.x, y: d.y, rewardsText: rewardsText(citadelRewards(d.level)), unlocked: citadelUnlocked(g, d.level), lockReason: citadelUnlocked(g, d.level) ? '' : `Clear a Lv.${d.level - 1} Dark Citadel first.` })),
    rally: c.rally ? rallyView(c.rally, state.userId, now, rallyCapacity(g, state)) : null,
    rallyCapacity: rallyCapacity(g, state),
    guildLevel: guildLevel(g),
    unitedDynasty: unitedDynastyStatus(nk),
    history: (c.history || []).map((r) => rallyView(r, state.userId, now)),
    canStart: can(me, 'start_citadel'),
    canCancel: can(me, 'cancel_rally'),
    waitChoices: CITADEL_WAIT_CHOICES,
    freeSlots: freeSlots(state),
    home: state.troops,
    myPower: 0
  };
}

// Loads the caller's guild, settles its rally, and runs `act` (which may change the guild and
// return more kingdoms to write). All of it is written at once.
function withCitadel(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: ((state: KingdomState, g: Guild, me: GuildMember, req: any, now: number) => { kingdoms?: KingdomState[]; result?: any; noWrite?: boolean }) | null): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const settled = settleCitadel(nk, state, g, now);
  let others: KingdomState[] = settled || [];
  let result: any = {};
  let write = !!settled;
  if (act) {
    const out = act(state, g, me, req, now);
    if (out.kingdoms) others = others.concat(out.kingdoms.filter((k) => k.userId !== state.userId && others.every((o) => o.userId !== k.userId)));
    result = out.result || {};
    if (!out.noWrite) write = true;
  }
  if (write) {
    logRequest(state, req.requestId, 'citadel', result);
    commitGuild(nk, g, [state].concat(others));
  }
  result.citadel = citadelView(nk, g, state, now);
  return respond(state, result);
}

const rpcCitadelView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCitadel(ctx, nk, payload, null);
};

const rpcRallyStart: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCitadel(ctx, nk, payload, (state, g, me, req, now) => {
    requirePerm(me, 'start_citadel', 'open a Dark Citadel rally');
    const c = citadelOf(g);
    if (c.rally) throw new Error('Your Guild already has a rally under way.');
    const def = citadelById(String(req.citadelId || ''));
    if (!def) throw new Error('Choose one of the Dark Citadels.');
    if (!citadelUnlocked(g, def.level)) throw new Error(`${def.label} opens once your Guild clears a Lv.${def.level - 1} Dark Citadel.`);
    let wait = Math.floor(Number(req.waitSec));
    if (CITADEL_WAIT_CHOICES.indexOf(wait) < 0) throw new Error('Departure is in 1, 5 or 15 minutes.');
    if ((state as any).warDrumArmed) { wait = Math.floor(wait / 2); (state as any).warDrumArmed = false; } // War Drum (package 45)
    if (state.rally) throw new Error('Your troops are already in a rally.');
    const troops = parseMix(req.troops);
    reserveTroops(state, troops);
    const seq = c.seq + 1;
    const r: Rally = {
      id: `rally_${g.id.slice(0, 8)}_${seq}`, citadelId: def.id, label: def.label, level: def.level, power: CITADEL_POWER[def.level],
      leaderId: me.userId, leaderName: me.name, createdAt: now, departAt: now + wait, arriveAt: now + wait + CITADEL_TRAVEL_SEC, returnAt: now + wait + 2 * CITADEL_TRAVEL_SEC,
      status: 'gathering', cancelReason: '', participants: [{ userId: me.userId, name: me.name, troops: troops, power: huntPower(state, troops), joinedAt: now, wounded: null }], result: null,
      capacity: rallyCapacity(g, state)
    };
    state.rally = { guildId: g.id, rallyId: r.id, troops: troops };
    addSystemChat(g, `${me.name} opened a rally on ${def.label} (Lv.${def.level}). Departure at ${new Date((now + wait) * 1000).toISOString().slice(11, 16)} UTC. Join from the Citadel tab.`, now);
    const auto = autoJoinRally(nk, g, r, state, now); // package 41
    g.citadel = { rally: r, history: c.history || [], seq: seq };
    for (let i = 0; i < g.members.length; i++) { // package 50: Guildmates hear about it with the game closed
      const uid = g.members[i].userId;
      if (uid !== me.userId && !r.participants.some((p) => p.userId === uid)) pushNotifySafe(nk, _logger, ctx.env, uid, 'guild', 'rally', { name: me.name, target: `${def.label} (Lv.${def.level})`, min: Math.max(1, Math.round(wait / 60)) }, now);
    }
    return { kingdoms: auto, result: { started: r.id, autoJoined: auto.length } };
  });
};

const rpcRallyJoin: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCitadel(ctx, nk, payload, (state, g, me, req, now) => {
    const c = citadelOf(g);
    const r = c.rally;
    if (!r || r.id !== req.rallyId) throw new Error('That rally is no longer open.');
    if (r.status !== 'gathering') throw new Error('That rally has already left.');
    if (r.participants.some((p) => p.userId === me.userId)) return { result: { joined: true, already: true }, noWrite: true };
    const cap = r.capacity || CITADEL_MAX_MEMBERS;
    if (r.participants.length >= cap) throw new Error(`This rally takes ${cap} members.`);
    if (state.rally) throw new Error('Your troops are already in a rally.');
    const troops = parseMix(req.troops);
    reserveTroops(state, troops);
    const ps = r.participants.slice();
    ps.push({ userId: me.userId, name: me.name, troops: troops, power: huntPower(state, troops), joinedAt: now, wounded: null });
    state.rally = { guildId: g.id, rallyId: r.id, troops: troops };
    g.citadel = { rally: shallowWith(r, { participants: ps }), history: c.history, seq: c.seq };
    return { result: { joined: true } };
  });
};

// A member withdraws before departure; the rally's opener withdrawing cancels it.
const rpcRallyLeave: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCitadel(ctx, nk, payload, (state, g, me, req, now) => {
    const c = citadelOf(g);
    const r = c.rally;
    if (!r || r.id !== req.rallyId || r.status !== 'gathering') throw new Error('You can only withdraw before departure.');
    const p = r.participants.filter((x) => x.userId === me.userId)[0];
    if (!p) throw new Error('You are not in that rally.');
    if (r.leaderId === me.userId) return cancelRally(nk, state, g, r, `${me.name} withdrew and cancelled the rally.`, now);
    releaseTroops(state, p.troops);
    g.citadel = { rally: shallowWith(r, { participants: r.participants.filter((x) => x.userId !== me.userId) }), history: c.history, seq: c.seq };
    return { result: { left: true } };
  });
};

function cancelRally(nk: nkruntime.Nakama, state: KingdomState, g: Guild, r: Rally, reason: string, now: number): { kingdoms: KingdomState[]; result: any } {
  const ks = participantsKingdoms(nk, state, r);
  const out: KingdomState[] = [];
  for (let i = 0; i < r.participants.length; i++) {
    const p = r.participants[i];
    const k = ks[p.userId];
    if (!k) continue;
    if (k.rally && k.rally.rallyId === r.id) releaseTroops(k, p.troops);
    addMail(k, { category: 'guild', title: `Rally cancelled: ${r.label}`, body: `${reason} Your ${totalTroops(p.troops)} troops are back in the castle.` }, now);
    out.push(k);
  }
  g.citadel = finishRally(citadelOf(g), shallowWith(r, { status: 'cancelled', cancelReason: reason }));
  addSystemChat(g, `Rally on ${r.label} cancelled. ${reason}`, now);
  return { kingdoms: out, result: { cancelled: true } };
}

const rpcRallyCancel: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withCitadel(ctx, nk, payload, (state, g, me, req, now) => {
    const r = citadelOf(g).rally;
    if (!r || r.id !== req.rallyId || r.status !== 'gathering') throw new Error('Only a rally that has not left can be cancelled.');
    if (r.leaderId !== me.userId) requirePerm(me, 'cancel_rally', 'cancel a rally');
    return cancelRally(nk, state, g, r, `Cancelled by ${me.name}.`, now);
  });
};

// Local development only: moves the caller's Guild rally (and board items) `seconds` into the past.
const rpcDevGuildAdvance: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const sec = Math.max(0, Math.floor(Number(req.seconds) || 0));
  const { g } = requireGuild(nk, state);
  const c = citadelOf(g);
  if (c.rally) {
    const r = c.rally;
    g.citadel = { rally: shallowWith(r, { createdAt: r.createdAt - sec, departAt: r.departAt - sec, arriveAt: r.arriveAt - sec, returnAt: r.returnAt - sec }), history: c.history, seq: c.seq };
  }
  if (g.board) g.board = shallowWith(g.board, { ops: (g.board.ops || []).map((op: any) => shallowWith(op, { startAt: op.startAt - sec })) });
  commitGuild(nk, g, []);
  return JSON.stringify({ shifted: sec });
};
