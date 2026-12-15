// Package 61: KvK "Clash of Realms" (design, Week 2: External War). Behind the GM switch `clash`
// (gm_expansion), off by default:
//   Themed preparation days  each preparation day has a theme (Building and Research, Troop Training,
//                            Healing and Revival); timers of that theme score double preparation points.
//   War Buff                 the Kingdom that wins the preparation also strikes forts with +10% on Battle Day.
//   Unity Lock               while a KvK battle is on, lords of the two Kingdoms cannot attack castles in
//                            their own Kingdom: everyone fights the rival.
//   Cross-Realm Teleport     on Battle Day a member can teleport their castle to the rival Kingdom for
//                            free (`kvk_teleport`): it shows on the rival's map with a crimson [K#] nameplate,
//                            and marches to the forts take half the time. It goes home by itself when the
//                            battle ends, or with `kvk_teleport {home: true}`.
//   Farm alts score nothing  captures by castles under level 10 pay no KvK points.
//   14-day MVP titles        Top Prep Contributor, Top Rally Leader (most forts taken) and Top Garrison
//                            Defender (most attacks repelled while in a garrison), with 100 Gems each.
//   Seed brackets            KvK matchmaking pairs only Kingdoms of the same bracket (A, B, C or D by Might).

const KVK_THEMES: { id: string; name: string; queues: string[] }[] = [
  { id: 'construction', name: 'Building and Research', queues: ['construction', 'research'] },
  { id: 'training', name: 'Troop Training', queues: ['training'] },
  { id: 'healing', name: 'Healing and Revival', queues: ['recovery'] }
];
const KVK_WAR_BUFF_PCT = 10;
const KVK_MIN_CASTLE = 10;
const KVK_MVP_SEC = 14 * 86400;
const KVK_MVP_GEMS = 100;
const KVK_TELEPORT_FACTOR = 0.5;
const KVK_BRACKETS: { id: string; min: number }[] = [{ id: 'A', min: 20000000 }, { id: 'B', min: 5000000 }, { id: 'C', min: 1000000 }, { id: 'D', min: 0 }];

interface KvkInvader { name: string; home: number; target: number; x: number; y: number; level: number; nation: string; at: number }

function clashOn(nk: nkruntime.Nakama): boolean {
  return !!readExpansionFlags(nk).clash;
}

function kvkTheme(now: number): { id: string; name: string; queues: string[] } {
  return KVK_THEMES[dailyDayOf(now) % KVK_THEMES.length];
}

// Preparation points for a timer: double when its queue is today's theme.
function kvkThemeFactor(state: KingdomState, queue: string, now: number): number {
  if (!queue || !expansionOn(state, 'clash')) return 1;
  return kvkTheme(now).queues.indexOf(queue) >= 0 ? 2 : 1;
}

function kvkBracketOf(might: number): string {
  for (const b of KVK_BRACKETS) if (might >= b.min) return b.id;
  return 'D';
}

function kvkSideRealm(sideId: string): number {
  return sideId.indexOf('realm_') === 0 ? Math.floor(Number(sideId.slice(6)) || 0) : 0;
}

// Called when the preparation is fixed: the winner gets the War Buff.
function kvkWarBuffOnPrep(nk: nkruntime.Nakama, ev: FrontEvent, winner: string, at: number): void {
  if (!clashOn(nk)) return;
  (ev as any).warBuffSide = winner;
  frontLog(ev, at, `${(frontSide(ev, winner) || { name: winner }).name} carries the War Buff: +${KVK_WAR_BUFF_PCT}% on fort strikes for the battle.`);
}

function kvkWarBuffFactor(ev: FrontEvent, side: string): number {
  return ev.kind === 'kvk' && (ev as any).warBuffSide === side ? 1 + KVK_WAR_BUFF_PCT / 100 : 1;
}

// Farm alts: a capture by a castle under level 10 pays no KvK points.
function kvkLowCastle(nk: nkruntime.Nakama, ev: FrontEvent, atk: KingdomState | null): boolean {
  return ev.kind === 'kvk' && !!atk && atk.buildings.castle.level < KVK_MIN_CASTLE && clashOn(nk);
}

// Garrison credit for the Top Garrison Defender: every owner in a garrison that repels an attack.
function kvkCreditDefenders(ev: FrontEvent, garrison: FrontUnit[]): void {
  if (ev.kind !== 'kvk') return;
  const seen: { [u: string]: boolean } = {};
  for (const g of garrison) {
    if (seen[g.ownerId]) continue;
    seen[g.ownerId] = true;
    const m = ev.members[g.ownerId] as any;
    if (m) m.defended = (m.defended || 0) + 1;
  }
}

// Unity Lock: the message that refuses a castle attack, or ''.
function kvkUnityLock(nk: nkruntime.Nakama, state: KingdomState, now: number): string {
  if (!expansionOn(state, 'clash')) return '';
  const realm = realmOfState(state);
  const ev = readFront(nk, 'kvk', '', now, realm).ev;
  if (!ev || ev.settled || now < ev.battleStartAt || now >= ev.battleEndAt) return '';
  if (!ev.sides.some((s) => kvkSideRealm(s.id) === realm)) return '';
  return 'Unity Lock: while the KvK battle is on, your Kingdom fights only the rival Kingdom. Castle attacks at home wait until it ends.';
}

function kvkInvaderOf(ev: FrontEvent, userId: string, now: number): KvkInvader | null {
  const inv = (((ev as any).invaders || {}) as { [u: string]: KvkInvader })[userId];
  return inv && !ev.settled && now < ev.battleEndAt ? inv : null;
}

// Marches from a teleported castle take half the time.
function kvkTravel(ev: FrontEvent, state: KingdomState, trip: { sec: number; from: string; notes: string[] }, now: number): { sec: number; from: string; notes: string[] } {
  if (ev.kind !== 'kvk' || !kvkInvaderOf(ev, state.userId, now)) return trip;
  return { sec: Math.max(0, Math.ceil(trip.sec * KVK_TELEPORT_FACTOR)), from: trip.from, notes: trip.notes.concat(['Teleported castle: half the march']) };
}

// MVP titles when the KvK battle ends.
function kvkMvpOnSettle(nk: nkruntime.Nakama, c: FrontCache, ev: FrontEvent, now: number): void {
  if (ev.kind !== 'kvk' || ev.aborted || !clashOn(nk)) return;
  const picks: { title: string; key: string }[] = [{ title: 'Top Prep Contributor', key: 'prep' }, { title: 'Top Rally Leader', key: 'captures' }, { title: 'Top Garrison Defender', key: 'defended' }];
  const mvps: { title: string; userId: string; name: string; value: number }[] = [];
  for (const p of picks) {
    let best: { userId: string; name: string; value: number } | null = null;
    for (const u in ev.members) {
      const v = Number((ev.members[u] as any)[p.key] || 0);
      if (v > 0 && (!best || v > best.value)) best = { userId: u, name: ev.members[u].name, value: v };
    }
    if (!best) continue;
    mvps.push({ title: p.title, userId: best.userId, name: best.name, value: best.value });
    const k = frontKingdom(nk, c, best.userId);
    if (!k) continue;
    const list = (((k as any).kvkMvp || []) as { title: string; until: number; eventId: string }[]).filter((x) => x.until > now && !(x.eventId === ev.id && x.title === p.title));
    (k as any).kvkMvp = list.concat([{ title: p.title, until: ev.battleEndAt + KVK_MVP_SEC, eventId: ev.id }]);
    addMail(k, { category: 'system', title: `KvK MVP: ${p.title}`, body: `You are ${p.title} of ${ev.name} for 14 days.`, rewards: { resources: { gems: KVK_MVP_GEMS } } }, ev.battleEndAt);
  }
  (ev as any).mvps = mvps;
  for (const m of mvps) frontLog(ev, ev.battleEndAt, `MVP: ${m.name} is ${m.title} (${m.value}).`);
}

function kvkClashView(ev: FrontEvent, state: KingdomState, now: number): any {
  if (ev.kind !== 'kvk' || !expansionOn(state, 'clash')) return null;
  const theme = kvkTheme(now);
  const buff = (ev as any).warBuffSide as string | undefined;
  const invaders = ((ev as any).invaders || {}) as { [u: string]: KvkInvader };
  return {
    theme: now < ev.battleStartAt ? { id: theme.id, name: theme.name } : null,
    warBuff: buff ? (frontSide(ev, buff) || { name: '' }).name : '',
    warBuffPercent: KVK_WAR_BUFF_PCT,
    teleported: !!kvkInvaderOf(ev, state.userId, now),
    invaders: ev.settled || now >= ev.battleEndAt ? 0 : Object.keys(invaders).length,
    mvps: (((ev as any).mvps || []) as any[]).map((m) => ({ title: m.title, name: m.name, value: m.value })),
    rules: [
      `Each preparation day has a theme: timers of that theme score double points. Today: ${theme.name}.`,
      `The Kingdom that wins the preparation strikes forts with +${KVK_WAR_BUFF_PCT}% on Battle Day.`,
      'Unity Lock: during the battle, castles of the same Kingdom cannot attack each other.',
      'On Battle Day you can teleport your castle to the rival Kingdom for free: marches to the forts take half the time, and it comes home when the battle ends.',
      `Castles under level ${KVK_MIN_CASTLE} score no capture points. MVP titles last 14 days and pay ${KVK_MVP_GEMS} Gems.`
    ]
  };
}

// Teleported castles of the rival Kingdom on this Kingdom's map, with crimson [K#] nameplates.
function kvkInvadersMapView(nk: nkruntime.Nakama, state: KingdomState, now: number): any[] {
  if (!expansionOn(state, 'clash')) return [];
  const realm = realmOfState(state);
  const ev = readFront(nk, 'kvk', '', now, realm).ev;
  if (!ev || ev.settled || now >= ev.battleEndAt) return [];
  const invaders = ((ev as any).invaders || {}) as { [u: string]: KvkInvader };
  const out: any[] = [];
  for (const u in invaders) {
    const i = invaders[u];
    if (i.target !== realm) continue;
    out.push({ id: 'invader_' + u, x: i.x, y: i.y, label: i.name, level: i.level, nation: i.nation, ownerUserId: '', might: 0, mine: u === state.userId, banner: 'war', enemyTag: `K${i.home}`, burningUntil: 0, shieldUntil: 0, statue: '', skin: '' });
  }
  return out;
}

// kvk_teleport {} moves your castle to the rival Kingdom for the battle; {home: true} brings it back.
const rpcKvkTeleport: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const req = parsePayload(payload);
  return withFront(ctx, nk, JSON.stringify(shallowWith(req, { kind: 'kvk' })), (state, ev, r, now) => {
    if (!expansionOn(state, 'clash')) throw new Error('Cross-Realm Teleports open later.');
    const m = ev.members[state.userId];
    if (!m) throw new Error('Join the KvK first.');
    if (ev.settled || now < ev.battleStartAt || now >= ev.battleEndAt) throw new Error('Teleports work only while the KvK battle is on.');
    const invaders = ((ev as any).invaders || {}) as { [u: string]: KvkInvader };
    if (r.home) {
      if (!invaders[state.userId]) throw new Error('Your castle is at home.');
      delete invaders[state.userId];
      (ev as any).invaders = invaders;
      frontLog(ev, now, `${m.name}'s castle went home.`);
      return { teleport: null };
    }
    if (invaders[state.userId]) return { already: true, teleport: invaders[state.userId] };
    const home = realmOfState(state);
    const rival = ev.sides.map((s) => kvkSideRealm(s.id)).filter((x) => x && x !== home)[0];
    if (!rival) throw new Error('No rival Kingdom to teleport to.');
    let h = 0;
    for (let i = 0; i < state.userId.length; i++) h = (h * 31 + state.userId.charCodeAt(i)) % 3600;
    const angle = (h / 10) * Math.PI / 180;
    const inv: KvkInvader = { name: playerName(state), home: home, target: rival, x: Math.round(MAP_CENTER + Math.cos(angle) * 300), y: Math.round(MAP_CENTER + Math.sin(angle) * 300), level: state.buildings.castle.level, nation: state.nation || "", at: now };
    invaders[state.userId] = inv;
    (ev as any).invaders = invaders;
    frontLog(ev, now, `${m.name} teleported into Kingdom ${rival}.`);
    return { teleport: inv };
  });
};
