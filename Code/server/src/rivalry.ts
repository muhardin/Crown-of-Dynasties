// Package 57: rivalry between Kingdoms (design "Making Each Kingdom Unique & Memorable", Tri-Realm War
// and "5 Signature War & Castle Twists"). Every effect is behind the GM switch `rivalry` (gm_expansion).
//   Spirit of Resistance  a lord whose castle falls gets +15% home defense for 24 hours.
//   Underdog Resistance   in a war-front event with 3 or more Kingdoms, a fort whose holder was struck by
//                         two different rivals within 10 minutes defends with +25%.
//   Kingdom Relics        each Kingdom keeps a Regional Relic (+5% Gold and gathering for its lords). Winning
//                         a KvK claims the loser's Relic for 14 days; a Kingdom holds at most 3 (15%).
//   Win-Streak Hall of Fame  KvK wins, losses and streaks per Kingdom.
//   Kings' Council        a private channel for the reigning Kings, with visible 4-hour Non-Aggression Pacts.
//                         Breaking a pact gives a 30-minute warning. While a pact stands, the two Kingdoms'
//                         troops do not strike each other's forts in war-front events.

const RIVALRY_KEY = 'kingdom_rivalry';
const COUNCIL_KEY = 'kings_council';
const RESISTANCE_SEC = 24 * 3600;
const RESISTANCE_PCT = 15;
const UNDERDOG_PCT = 25;
const UNDERDOG_WINDOW_SEC = 600;
const RELIC_SEC = 14 * 86400;
const RELIC_PCT = 5;
const RELIC_MAX = 3;
const PACT_SEC = 4 * 3600;
const PACT_WARNING_SEC = 30 * 60;
const PACT_OFFER_SEC = 3600;
const COUNCIL_KEEP = 50;
const COUNCIL_TEXT_MAX = 200;

const RELIC_NAMES = ['Kris of Majapahit', 'Golden Garuda', 'Jade Imperial Seal', 'Sacred Mirror', 'Iron Crown', 'Bronze Drum of Dong Son', 'Emerald Elephant', 'Sultan\'s Sword', 'Lion Shield'];

interface RelicHold { holder: number; until: number; since: number }
interface RealmStreak { streak: number; best: number; wins: number; losses: number; draws: number }
interface KvkResult { eventId: string; at: number; winner: number; loser: number; draw: boolean; relic: string }
interface RivalryDoc { relics: { [realm: string]: RelicHold }; streaks: { [realm: string]: RealmStreak }; results: KvkResult[] }
interface CouncilMessage { at: number; realm: number; name: string; text: string }
interface CouncilMember { kingId: string; name: string; at: number }
interface Pact { id: string; a: number; b: number; createdAt: number; startAt: number; endAt: number; breakAt: number; brokenBy: number; declined: boolean }
interface CouncilDoc { messages: CouncilMessage[]; pacts: Pact[]; members: { [realm: string]: CouncilMember } }

function relicName(realm: number): string {
  return RELIC_NAMES[(Math.max(1, realm) - 1) % RELIC_NAMES.length];
}

function rivalryOn(nk: nkruntime.Nakama): boolean {
  return !!readExpansionFlags(nk).rivalry;
}

function readRivalry(nk: nkruntime.Nakama): { doc: RivalryDoc; version: string } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: RIVALRY_KEY, userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { doc: { relics: v.relics || {}, streaks: v.streaks || {}, results: v.results || [] }, version: o[0] ? o[0].version : '*' };
}

function readCouncil(nk: nkruntime.Nakama): { doc: CouncilDoc; version: string } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: COUNCIL_KEY, userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return { doc: { messages: v.messages || [], pacts: v.pacts || [], members: v.members || {} }, version: o[0] ? o[0].version : '*' };
}

// ---------------------------------------------------------------- Spirit of Resistance

function markResistance(defender: KingdomState, at: number): void {
  (defender as any).resistanceUntil = at + RESISTANCE_SEC;
}

function resistanceActive(state: KingdomState, now: number): boolean {
  return expansionOn(state, 'rivalry') && Number((state as any).resistanceUntil || 0) > now;
}

function resistancePercent(state: KingdomState): number {
  return resistanceActive(state, nowSeconds()) ? RESISTANCE_PCT : 0;
}

// ---------------------------------------------------------------- Kingdom Relics and the Hall of Fame

function sideRealm(sideId: string): number {
  return sideId && sideId.indexOf('realm_') === 0 ? Math.floor(Number(sideId.slice(6))) || 0 : 0;
}

// Where every Relic is now. A Relic whose 14 days have passed is home again.
function relicHolder(doc: RivalryDoc, realm: number, now: number): RelicHold | null {
  const h = doc.relics[String(realm)];
  return h && h.until > now && h.holder !== realm ? h : null;
}

function relicsHeldBy(doc: RivalryDoc, realm: number, now: number): { realm: number; name: string; until: number }[] {
  const out: { realm: number; name: string; until: number }[] = [];
  if (!relicHolder(doc, realm, now)) out.push({ realm: realm, name: relicName(realm), until: 0 });
  for (const r in doc.relics) {
    const h = doc.relics[r];
    if (Number(r) !== realm && h.holder === realm && h.until > now) out.push({ realm: Number(r), name: relicName(Number(r)), until: h.until });
  }
  return out;
}

// Called when a KvK settles. Safe to call twice: an event is counted once.
function noteKvkResult(nk: nkruntime.Nakama, ev: FrontEvent, now: number): void {
  if (ev.kind !== 'kvk' || ev.aborted || ev.sides.length !== 2) return;
  const ra = sideRealm(ev.sides[0].id), rb = sideRealm(ev.sides[1].id);
  if (!ra || !rb) return;
  const draw = !ev.winner;
  const winner = draw ? 0 : sideRealm(ev.winner);
  const loser = draw ? 0 : (winner === ra ? rb : ra);
  for (let attempt = 0; attempt < 8; attempt++) {
    const { doc, version } = readRivalry(nk);
    if (doc.results.some((x) => x.eventId === ev.id)) return;
    const streaks: { [realm: string]: RealmStreak } = {};
    for (const k in doc.streaks) streaks[k] = doc.streaks[k];
    const st = (r: number): RealmStreak => { const s = streaks[String(r)]; return s ? { streak: s.streak, best: s.best, wins: s.wins, losses: s.losses, draws: s.draws } : { streak: 0, best: 0, wins: 0, losses: 0, draws: 0 }; };
    const relics: { [realm: string]: RelicHold } = {};
    for (const k in doc.relics) relics[k] = doc.relics[k];
    let relic = '';
    if (draw) {
      const sa = st(ra), sb = st(rb);
      sa.draws += 1; sa.streak = 0; sb.draws += 1; sb.streak = 0;
      streaks[String(ra)] = sa; streaks[String(rb)] = sb;
    } else {
      const w = st(winner), l = st(loser);
      w.wins += 1; w.streak += 1; w.best = Math.max(w.best, w.streak);
      l.losses += 1; l.streak = 0;
      streaks[String(winner)] = w; streaks[String(loser)] = l;
      relics[String(loser)] = { holder: winner, until: ev.battleEndAt + RELIC_SEC, since: ev.battleEndAt };
      relic = relicName(loser);
    }
    const result: KvkResult = { eventId: ev.id, at: ev.battleEndAt, winner: winner, loser: loser, draw: draw, relic: relic };
    const next: RivalryDoc = { relics: relics, streaks: streaks, results: [result].concat(doc.results).slice(0, 30) };
    try {
      nk.storageWrite([{ collection: EVENTS_COLLECTION, key: RIVALRY_KEY, userId: SYSTEM_USER_ID, value: next, version: version, permissionRead: 0, permissionWrite: 0 }]);
    } catch (_e) { continue; }
    if (draw) {
      for (const r of [ra, rb]) chronicleAdd(nk, r, { key: `kvk_${ev.id}`, kind: 'kingdom', text: `The KvK between Kingdom ${ra} and Kingdom ${rb} ended in a draw. No Relic changed hands.` }, now);
    } else {
      const s = streaks[String(winner)];
      chronicleAdd(nk, winner, { key: `kvk_${ev.id}`, kind: 'kingdom', text: `Kingdom ${winner} won the KvK against Kingdom ${loser} and claimed the ${relic} for 14 days.${s.streak >= 2 ? ` That is ${s.streak} KvK wins in a row.` : ''}` }, now);
      chronicleAdd(nk, loser, { key: `kvk_${ev.id}`, kind: 'kingdom', text: `Kingdom ${winner} won the KvK and carried off our ${relic} for 14 days. Win the next KvK against them to bring it home.` }, now);
    }
    return;
  }
}

// Copied onto the castle when it loads (from syncExpansionFlags), so production can read it.
function syncRivalry(nk: nkruntime.Nakama, state: KingdomState): void {
  if (!expansionOn(state, 'rivalry')) { (state as any).relics = null; return; }
  const now = nowSeconds();
  const held = relicsHeldBy(readRivalry(nk).doc, realmOfState(state), now);
  (state as any).relics = { held: held, pct: Math.min(RELIC_MAX, held.length) * RELIC_PCT };
}

function relicPercent(state: KingdomState): number {
  const r = (state as any).relics as { pct: number } | null;
  return r ? r.pct : 0;
}

function hallOfFame(doc: RivalryDoc, now: number): any[] {
  const rows: any[] = [];
  for (const r in doc.streaks) {
    const s = doc.streaks[r];
    rows.push({ realm: Number(r), streak: s.streak, best: s.best, wins: s.wins, losses: s.losses, draws: s.draws, relics: relicsHeldBy(doc, Number(r), now).length });
  }
  rows.sort((a, b) => b.best - a.best || b.wins - a.wins || a.realm - b.realm);
  return rows.slice(0, 10);
}

// ---------------------------------------------------------------- Kings' Council and pacts

function pactStatus(p: Pact, now: number): string {
  if (p.declined) return 'ended';
  if (!p.startAt) return now < p.createdAt + PACT_OFFER_SEC ? 'proposed' : 'ended';
  if (p.breakAt) return now < Math.min(p.breakAt, p.endAt) ? 'breaking' : 'ended';
  return now < p.endAt ? 'active' : 'ended';
}

function pactEnds(p: Pact): number {
  return p.breakAt ? Math.min(p.breakAt, p.endAt) : p.endAt;
}

function pactBetween(doc: CouncilDoc, a: number, b: number, now: number): Pact | null {
  const list = doc.pacts.filter((p) => ((p.a === a && p.b === b) || (p.a === b && p.b === a)) && (pactStatus(p, now) === 'active' || pactStatus(p, now) === 'breaking'));
  return list[0] || null;
}

// War-front hook: do these two sides have a truce right now?
function pactBlocksSides(nk: nkruntime.Nakama, sideA: string, sideB: string, now: number): Pact | null {
  const a = sideRealm(sideA), b = sideRealm(sideB);
  if (!a || !b || a === b) return null;
  if (!rivalryOn(nk)) return null;
  return pactBetween(readCouncil(nk).doc, a, b, now);
}

// Underdog Resistance: a fort whose holder was struck by two different rivals within 10 minutes.
function underdogFactor(nk: nkruntime.Nakama, ev: FrontEvent, holder: string, attacker: string, at: number): number {
  if (!holder || holder === attacker || ev.sides.length < 3 || !sideRealm(holder)) return 1;
  if (!rivalryOn(nk)) return 1;
  const all = (ev as any).underdogHits || {};
  const prev = all[holder] || {};
  const hits: { [side: string]: number } = {};
  for (const k in prev) if (prev[k] >= at - UNDERDOG_WINDOW_SEC) hits[k] = prev[k];
  hits[attacker] = at;
  const next: any = {};
  for (const k in all) next[k] = all[k];
  next[holder] = hits;
  (ev as any).underdogHits = next;
  let n = 0;
  for (const k in hits) if (k !== holder) n += 1;
  return n >= 2 ? 1 + UNDERDOG_PCT / 100 : 1;
}

function kingOf(nk: nkruntime.Nakama, realm: number, now: number): { kingId: string; kingName: string; guildTag: string } | null {
  const r = reignFromWar(nk, now, realm);
  return r && r.kingId ? r : null;
}

function councilView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const realm = realmOfState(state);
  const on = expansionOn(state, 'rivalry');
  const riv = readRivalry(nk).doc;
  const myKing = kingOf(nk, realm, now);
  const amKing = !!myKing && myKing.kingId === state.userId;
  const { doc } = readCouncil(nk);
  const kings: any[] = [];
  for (const r in doc.members) {
    const m = doc.members[r];
    const k = kingOf(nk, Number(r), now);
    if (!k || k.kingId !== m.kingId) continue; // that King's reign is over
    kings.push({ realm: Number(r), name: k.kingName, guildTag: k.guildTag || '', me: k.kingId === state.userId });
  }
  kings.sort((a, b) => a.realm - b.realm);
  const pacts = doc.pacts.filter((p) => pactStatus(p, now) !== 'ended').map((p) => ({
    id: p.id, a: p.a, b: p.b, status: pactStatus(p, now), endAt: p.startAt ? pactEnds(p) : 0, breakAt: p.breakAt, brokenBy: p.brokenBy,
    offerEndsAt: p.startAt ? 0 : p.createdAt + PACT_OFFER_SEC, mine: p.a === realm || p.b === realm,
    canAccept: amKing && !p.startAt && p.b === realm, canBreak: amKing && !!p.startAt && !p.breakAt && (p.a === realm || p.b === realm)
  }));
  const res = relicsHeldBy(riv, realm, now);
  const stolen = relicHolder(riv, realm, now);
  return {
    council: {
      on: on,
      rule: `Kings sign 4-hour Non-Aggression Pacts here. Breaking one gives the other Kingdom a 30-minute warning. While a pact stands, the two Kingdoms do not strike each other's forts in war-front events.`,
      realm: realm,
      king: myKing ? { name: myKing.kingName, guildTag: myKing.guildTag || '', me: amKing } : null,
      kings: kings,
      messages: amKing ? doc.messages.slice(0, 30) : [],
      readNote: amKing ? '' : 'Only the reigning Kings read the Council. Pacts are public.',
      pacts: pacts
    },
    rivalry: {
      on: on,
      resistance: { active: resistanceActive(state, now), until: Number((state as any).resistanceUntil || 0), pct: RESISTANCE_PCT, rule: `When your castle falls, your home defense is ${RESISTANCE_PCT}% stronger for 24 hours.` },
      relics: { own: relicName(realm), stolenBy: stolen ? stolen.holder : 0, stolenUntil: stolen ? stolen.until : 0, held: res, pct: Math.min(RELIC_MAX, res.length) * RELIC_PCT, rule: `Each Relic your Kingdom holds gives its lords +${RELIC_PCT}% Gold and gathering (up to ${RELIC_MAX}). Win a KvK to claim the other Kingdom's Relic for 14 days.` },
      hallOfFame: hallOfFame(riv, now),
      recent: riv.results.slice(0, 8)
    }
  };
}

function writeCouncil(nk: nkruntime.Nakama, mutate: (doc: CouncilDoc) => void): void {
  for (let attempt = 0; attempt < 8; attempt++) {
    const { doc, version } = readCouncil(nk);
    const next: CouncilDoc = { messages: doc.messages.slice(), pacts: doc.pacts.map((p) => shallowWith(p, {}) as Pact), members: shallowWith(doc.members, {}) as any };
    mutate(next);
    next.pacts = next.pacts.filter((p) => pactStatus(p, nowSeconds()) !== 'ended' || p.createdAt > nowSeconds() - 7 * 86400).slice(-60);
    try {
      nk.storageWrite([{ collection: EVENTS_COLLECTION, key: COUNCIL_KEY, userId: SYSTEM_USER_ID, value: next, version: version, permissionRead: 0, permissionWrite: 0 }]);
      return;
    } catch (_e) { /* someone else wrote; try again */ }
  }
  throw new Error('The Council is busy. Try again.');
}

const rpcKingsCouncil: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const realm = realmOfState(state);
  const wantsWrite = req.text !== undefined || req.propose !== undefined || req.accept || req.decline || req.breakPact;
  if (!wantsWrite) {
    // A reigning King joins the Council the first time they open it.
    const k = kingOf(nk, realm, now);
    if (expansionOn(state, 'rivalry') && k && k.kingId === state.userId) {
      const cur = readCouncil(nk).doc.members[String(realm)];
      if (!cur || cur.kingId !== state.userId) writeCouncil(nk, (d) => { d.members[String(realm)] = { kingId: state.userId, name: playerName(state), at: now }; });
    }
    return respond(state, councilView(nk, state, now));
  }
  if (!expansionOn(state, 'rivalry')) throw new Error('The Kings\' Council opens later.');
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const mine = kingOf(nk, realm, now);
  if (!mine || mine.kingId !== state.userId) throw new Error('Only a reigning King sits in the Kings\' Council.');
  let done: any = null;
  if (req.text !== undefined) {
    const text = String(req.text || '').replace(/\s+/g, ' ').trim();
    if (!text) throw new Error('Write a message first.');
    if (text.length > COUNCIL_TEXT_MAX) throw new Error(`Keep it to ${COUNCIL_TEXT_MAX} characters.`);
    writeCouncil(nk, (d) => {
      d.members[String(realm)] = { kingId: state.userId, name: playerName(state), at: now };
      d.messages = [{ at: now, realm: realm, name: playerName(state), text: text }].concat(d.messages).slice(0, COUNCIL_KEEP);
    });
    done = { posted: true };
  } else if (req.propose !== undefined) {
    const other = Math.floor(Number(req.propose) || 0);
    if (!other || other === realm) throw new Error('Choose another Kingdom.');
    const theirs = kingOf(nk, other, now);
    if (!theirs) throw new Error(`Kingdom ${other} has no King right now.`);
    const id = `pact_${realm}_${other}_${now}`;
    writeCouncil(nk, (d) => {
      const open = d.pacts.filter((p) => ((p.a === realm && p.b === other) || (p.a === other && p.b === realm)) && pactStatus(p, now) !== 'ended');
      if (open.length) throw new Error(`There is already a pact or an offer with Kingdom ${other}.`);
      d.members[String(realm)] = { kingId: state.userId, name: playerName(state), at: now };
      d.pacts.push({ id: id, a: realm, b: other, createdAt: now, startAt: 0, endAt: 0, breakAt: 0, brokenBy: 0, declined: false });
      d.messages = [{ at: now, realm: realm, name: playerName(state), text: `offers Kingdom ${other} a 4-hour Non-Aggression Pact.` }].concat(d.messages).slice(0, COUNCIL_KEEP);
    });
    done = { proposed: id };
  } else {
    const id = String(req.accept || req.decline || req.breakPact);
    let text = '';
    writeCouncil(nk, (d) => {
      const p = d.pacts.filter((x) => x.id === id)[0];
      if (!p || pactStatus(p, now) === 'ended') throw new Error('That pact is over.');
      if (p.a !== realm && p.b !== realm) throw new Error('That pact is between other Kingdoms.');
      if (req.accept || req.decline) {
        if (p.startAt) throw new Error('That pact is already signed.');
        if (p.b !== realm) throw new Error('The other King answers your offer.');
        if (req.accept) { p.startAt = now; p.endAt = now + PACT_SEC; text = `signed the Non-Aggression Pact with Kingdom ${p.a} for 4 hours.`; }
        else { p.declined = true; text = `declined Kingdom ${p.a}'s pact.`; }
      } else {
        if (!p.startAt) throw new Error('Only a signed pact can be broken.');
        if (p.breakAt) throw new Error('The pact is already breaking.');
        p.breakAt = Math.min(p.endAt, now + PACT_WARNING_SEC);
        p.brokenBy = realm;
        text = `will break the pact with Kingdom ${p.a === realm ? p.b : p.a} in 30 minutes.`;
      }
      d.messages = [{ at: now, realm: realm, name: playerName(state), text: text }].concat(d.messages).slice(0, COUNCIL_KEEP);
    });
    const p = readCouncil(nk).doc.pacts.filter((x) => x.id === id)[0];
    if (p && req.accept) for (const r of [p.a, p.b]) chronicleAdd(nk, r, { key: `pact_${p.id}`, kind: 'kingdom', text: `Kingdom ${p.a} and Kingdom ${p.b} signed a 4-hour Non-Aggression Pact in the Kings' Council.` }, now);
    if (p && req.breakPact) for (const r of [p.a, p.b]) chronicleAdd(nk, r, { key: `pactbreak_${p.id}`, kind: 'kingdom', text: `Kingdom ${realm} gave 30 minutes' warning that it will break the pact with Kingdom ${p.a === realm ? p.b : p.a}.` }, now);
    done = req.accept ? { accepted: id } : req.decline ? { declined: id } : { breaking: id };
  }
  logRequest(state, req.requestId, 'kings_council', done);
  nk.storageWrite([kingdomWrite(state)]);
  const view = councilView(nk, state, now);
  view.done = done;
  return respond(state, view);
};

// Dev only: set or clear Kingdom Relics and streaks, and age pacts.
const rpcDevRivalry: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  if (req.clearCouncil) nk.storageDelete([{ collection: EVENTS_COLLECTION, key: COUNCIL_KEY, userId: SYSTEM_USER_ID }]);
  if (req.pactShift) writeCouncil(nk, (d) => { d.pacts = d.pacts.map((p) => { const s = Number(req.pactShift); const q = shallowWith(p, {}) as Pact; q.createdAt -= s; if (q.startAt) { q.startAt -= s; q.endAt -= s; } if (q.breakAt) q.breakAt -= s; return q; }); });
  if (req.resistanceAgeSec && ctx.userId) {
    const state = requireKingdom(ctx, nk);
    if ((state as any).resistanceUntil) (state as any).resistanceUntil -= Number(req.resistanceAgeSec);
    saveKingdom(nk, state.userId, state);
  }
  if (req.relicAgeSec) {
    const { doc, version } = readRivalry(nk);
    const relics: { [r: string]: RelicHold } = {};
    for (const k in doc.relics) relics[k] = { holder: doc.relics[k].holder, until: doc.relics[k].until - Number(req.relicAgeSec), since: doc.relics[k].since };
    nk.storageWrite([{ collection: EVENTS_COLLECTION, key: RIVALRY_KEY, userId: SYSTEM_USER_ID, value: { relics: relics, streaks: doc.streaks, results: doc.results }, version: version, permissionRead: 0, permissionWrite: 0 }]);
  }
  return JSON.stringify({ ok: true });
};
