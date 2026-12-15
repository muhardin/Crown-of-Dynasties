// Package 60: the glory of the great wars (design "Tri-Realm War" and "Grand Emperor War").
// Two GM switches (gm_expansion), both off by default:
//   glory    War Report Cards   after every war-front event each member gets a stat card to share.
//            Rally Break        in a Tri-Realm or Grand Emperor War, a holder that repels a strong attack
//                               (at least half its garrison's power) takes 10% of the attacking side's
//                               points, at most once per attacking side every 10 minutes.
//            Golden Trophy      the Kingdom that wins a Tri-Realm War keeps the Golden Tri-Realm Trophy in
//                               its capital for 30 days (on the map).
//            Supreme Emperor    the winning Kingdom's King (or its top fighter, with no King) is Supreme
//                               Emperor for 30 days: a crown castle skin, and +5% gathering and training
//                               for every lord of the three Kingdoms that fought.
//            Truce badges       sides with a Kings' Council pact show a Truce badge and the betrayal
//                               countdown in the war-front view (the pacts themselves need `rivalry`).
//   emperor  Grand Emperor reign  the Grand Emperor (package 40) reigns 90 days: an emperor castle skin and
//                               a notice on every Kingdom's map, up to 5 Global Royal Titles a day (2
//                               of them debuffs) for any lord of any Kingdom, one Global Festival (24
//                               hours of +15% gathering and training for everyone), up to 10 Emperor
//                               Gift Chests a day, and the Hall of Emperors kept for good.

const GLORY_KEY = 'war_glory';
const TROPHY_SEC = 30 * 86400;
const SUPREME_SEC = 30 * 86400;
const SUPREME_PCT = 5;
const EMPEROR_SEC = 90 * 86400;
const FESTIVAL_SEC = 86400;
const FESTIVAL_PCT = 15;
const TITLE_SEC = 86400;
const TITLES_PER_DAY = 5;
const DEBUFFS_PER_DAY = 2;
const GIFTS_PER_DAY = 10;
const GIFT_GOLD = 5000;
const RALLY_STEAL_PCT = 10;
const RALLY_COOLDOWN_SEC = 600;
const WAR_CARDS_KEEP = 5;
const HALL_KEEP = 50;
const TROPHY_DX = 0;
const TROPHY_DY = 90;

const IMPERIAL_TITLES: { [id: string]: { name: string; kind: 'buff' | 'debuff' | 'fun'; effect: string; pct: { [k: string]: number } } } = {
  imperial_favour: { name: 'Imperial Favour', kind: 'buff', effect: '+10% gathering and training for 24 hours', pct: { gather: 10, training: 10 } },
  imperial_champion: { name: 'Imperial Champion', kind: 'buff', effect: '+15% training for 24 hours', pct: { training: 15 } },
  court_jester: { name: 'Court Jester', kind: 'debuff', effect: '-5% gathering for 24 hours, and the bells to match', pct: { gather: -5 } },
  goose_keeper: { name: 'Keeper of the Royal Geese', kind: 'fun', effect: 'no effect at all, only the honour', pct: {} }
};

interface GloryHallEntry { userId: string; name: string; realm: number; at: number; eventId: string; kind: 'grand' | 'supreme' }
interface GloryEmperor { userId: string; name: string; realm: number; since: number; until: number; eventId: string; festivalUntil: number; festivalUsed: boolean; day: number; titles: number; debuffs: number; gifts: number }
interface GlorySupreme { userId: string; name: string; realm: number; realms: number[]; until: number; eventId: string }
interface GloryDoc { trophies: { [realm: string]: { until: number; since: number; eventId: string } }; supreme: GlorySupreme | null; emperor: GloryEmperor | null; hall: GloryHallEntry[]; settled: string[] }

function gloryNum(n: number): string { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

function readGlory(nk: nkruntime.Nakama): { doc: GloryDoc; version: string } {
  const o = nk.storageRead([{ collection: EVENTS_COLLECTION, key: GLORY_KEY, userId: SYSTEM_USER_ID }]);
  const v = (o[0] ? o[0].value : {}) as any;
  return {
    doc: { trophies: v.trophies || {}, supreme: v.supreme || null, emperor: v.emperor || null, hall: v.hall || [], settled: v.settled || [] },
    version: o[0] ? o[0].version : '*'
  };
}

function gloryWrite(doc: GloryDoc, version: string): nkruntime.StorageWriteRequest {
  return { collection: EVENTS_COLLECTION, key: GLORY_KEY, userId: SYSTEM_USER_ID, value: doc, version: version, permissionRead: 0, permissionWrite: 0 };
}

function activeSupreme(doc: GloryDoc, now: number): GlorySupreme | null {
  return doc.supreme && doc.supreme.until > now ? doc.supreme : null;
}

function activeEmperor(doc: GloryDoc, now: number): GloryEmperor | null {
  return doc.emperor && doc.emperor.until > now ? doc.emperor : null;
}

// ---------------------------------------------------------------- war-front hooks

function frontSideRealm(sideId: string): number {
  return sideId.indexOf('realm_') === 0 ? Math.floor(Number(sideId.slice(6)) || 0) : 0;
}

// Rally Break: called when an attack on a fort is repelled. Returns the points taken.
function rallyBreak(nk: nkruntime.Nakama, ev: FrontEvent, holder: string, attacker: string, power: number, garrisonPower: number, at: number): number {
  if (ev.mode !== 'tri_realm' && ev.mode !== 'grand_emperor') return 0;
  if (!holder || holder === 'empire' || holder === attacker) return 0;
  if (power < garrisonPower * 0.5) return 0;
  const atk = frontSide(ev, attacker), hold = frontSide(ev, holder);
  if (!atk || !hold || atk.score <= 0) return 0;
  if (!readExpansionFlags(nk).glory) return 0;
  const last = ((ev as any).rallyBreaks || {}) as { [side: string]: number };
  if ((last[attacker] || 0) > at - RALLY_COOLDOWN_SEC) return 0;
  const stolen = Math.max(1, Math.floor(atk.score * RALLY_STEAL_PCT / 100));
  atk.score -= stolen;
  hold.score += stolen;
  last[attacker] = at;
  (ev as any).rallyBreaks = last;
  frontLog(ev, at, `${hold.name} broke ${atk.name}'s rally and took ${stolen} points (${RALLY_STEAL_PCT}%).`);
  return stolen;
}

function warCardTitle(rank: number, members: number, contrib: number): string {
  if (contrib <= 0) return 'Reserve';
  if (rank === 1) return 'War Hero';
  if (rank <= Math.max(1, Math.ceil(members / 10))) return 'Vanguard';
  return 'Soldier';
}

function placeWord(n: number): string {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

// Called once when a war-front battle ends (from settleFront), with the event's kingdom cache.
function gloryOnSettle(nk: nkruntime.Nakama, c: FrontCache, ev: FrontEvent, now: number): void {
  if (ev.aborted) return;
  const flags = readExpansionFlags(nk);
  if (!flags.glory && !flags.emperor) return;
  if (flags.glory) {
    const ranked: string[] = [];
    for (const u in ev.members) ranked.push(u);
    ranked.sort((a, b) => ev.members[b].contrib - ev.members[a].contrib);
    const sides = ev.sides.slice().sort((a, b) => b.score - a.score);
    for (let i = 0; i < ranked.length; i++) {
      const u = ranked[i];
      const m = ev.members[u];
      const k = frontKingdom(nk, c, u);
      if (!k) continue;
      const side = frontSide(ev, m.side);
      const place = sides.map((s) => s.id).indexOf(m.side) + 1;
      const won = !!ev.winner && ev.winner === m.side;
      const title = warCardTitle(i + 1, ranked.length, m.contrib);
      const card = {
        eventId: ev.id, name: ev.name, mode: ev.mode || ev.kind, at: ev.battleEndAt,
        side: side ? side.name : '', place: place, sides: sides.length, won: won, draw: !ev.winner,
        sideScore: side ? side.score : 0, contrib: m.contrib, captures: m.captures, sent: m.sent,
        wounded: totalTroops(ev.wounded[u] || emptyTroops()), rank: i + 1, members: ranked.length, title: title,
        share: `Crown of Dynasties, ${ev.name}: ${side ? side.name : 'my side'} finished ${placeWord(place)} of ${sides.length}${won ? ' and won' : ''}. I scored ${gloryNum(m.contrib)} points, took ${m.captures} forts and sent ${gloryNum(m.sent)} troops. ${title}, #${i + 1} of ${ranked.length}.`
      };
      const list = (((k as any).warCards || []) as any[]).filter((x) => x.eventId !== ev.id);
      (k as any).warCards = [card].concat(list).slice(0, WAR_CARDS_KEEP);
    }
  }
  const tri = flags.glory && ev.mode === 'tri_realm' && !!ev.winner;
  const grand = flags.emperor && ev.mode === 'grand_emperor' ? grandEmperorOf(ev) : null;
  if (!tri && !grand) return;
  for (let attempt = 0; attempt < 8; attempt++) {
    const { doc, version } = readGlory(nk);
    if (doc.settled.indexOf(ev.id) >= 0) return;
    const chron: { realm: number; text: string }[] = [];
    if (tri) {
      const realm = frontSideRealm(ev.winner);
      const realms = ev.sides.map((s) => frontSideRealm(s.id)).filter((r) => r > 0);
      if (realm) {
        doc.trophies[String(realm)] = { until: ev.battleEndAt + TROPHY_SEC, since: ev.battleEndAt, eventId: ev.id };
        const king = kingOf(nk, realm, now);
        let who: { userId: string; name: string } | null = king ? { userId: king.kingId, name: king.kingName } : null;
        if (!who) {
          let best: { userId: string; name: string; contrib: number } | null = null;
          for (const u in ev.members) { const m = ev.members[u]; if (m.side === ev.winner && (!best || m.contrib > best.contrib)) best = { userId: u, name: m.name, contrib: m.contrib }; }
          who = best ? { userId: best.userId, name: best.name } : null;
        }
        if (who) {
          doc.supreme = { userId: who.userId, name: who.name, realm: realm, realms: realms, until: ev.battleEndAt + SUPREME_SEC, eventId: ev.id };
          doc.hall = ([] as GloryHallEntry[]).concat([{ userId: who.userId, name: who.name, realm: realm, at: ev.battleEndAt, eventId: ev.id, kind: 'supreme' }], doc.hall).slice(0, HALL_KEEP);
        }
        for (const r of realms) {
          chron.push({ realm: r, text: r === realm
            ? `Kingdom ${realm} won the Tri-Realm War. The Golden Tri-Realm Trophy stands in our capital for 30 days${who ? `, and ${who.name} is Supreme Emperor` : ''}.`
            : `Kingdom ${realm} won the Tri-Realm War${who ? `; ${who.name} is Supreme Emperor for 30 days and blesses all three Kingdoms (+${SUPREME_PCT}% gathering and training)` : ''}.` });
        }
      }
    }
    if (grand) {
      const realm = frontSideRealm(ev.winner);
      doc.emperor = { userId: grand.userId, name: grand.name, realm: realm, since: ev.battleEndAt, until: ev.battleEndAt + EMPEROR_SEC, eventId: ev.id, festivalUntil: 0, festivalUsed: false, day: 0, titles: 0, debuffs: 0, gifts: 0 };
      doc.hall = ([] as GloryHallEntry[]).concat([{ userId: grand.userId, name: grand.name, realm: realm, at: ev.battleEndAt, eventId: ev.id, kind: 'grand' }], doc.hall).slice(0, HALL_KEEP);
      for (const s of ev.sides) { const r = frontSideRealm(s.id); if (r) chron.push({ realm: r, text: `${grand.name} of Kingdom ${realm} was crowned Grand Emperor and reigns over every Kingdom for 90 days.` }); }
    }
    doc.settled = [ev.id].concat(doc.settled).slice(0, 30);
    try { nk.storageWrite([gloryWrite(doc, version)]); } catch (_e) { continue; }
    for (const x of chron) chronicleAdd(nk, x.realm, { key: `glory_${ev.id}`, kind: 'kingdom', text: x.text }, now);
    return;
  }
}

// Truce badges for the war-front view: the side's pact with mine, if any.
function truceBadge(nk: nkruntime.Nakama | undefined, mySide: string, side: string, now: number): { truce: string; truceEndsAt: number } {
  if (!nk || !mySide || mySide === side) return { truce: '', truceEndsAt: 0 };
  const p = pactBlocksSides(nk, mySide, side, now);
  if (!p) return { truce: '', truceEndsAt: 0 };
  return { truce: pactStatus(p, now), truceEndsAt: pactEnds(p) };
}

// ---------------------------------------------------------------- bonuses on the castle

// Copied onto the castle when it loads (with the expansion switches).
function syncGlory(nk: nkruntime.Nakama, state: KingdomState): void {
  const glory = expansionOn(state, 'glory'), emperor = expansionOn(state, 'emperor');
  if (!glory && !emperor) { (state as any).glory = null; return; }
  const now = nowSeconds();
  const doc = readGlory(nk).doc;
  const parts: { label: string; pct: { [k: string]: number } }[] = [];
  const sup = glory ? activeSupreme(doc, now) : null;
  if (sup && sup.realms.indexOf(realmOfState(state)) >= 0) parts.push({ label: `Supreme Emperor ${sup.name}'s blessing`, pct: { gather: SUPREME_PCT, training: SUPREME_PCT } });
  const emp = emperor ? activeEmperor(doc, now) : null;
  if (emp && emp.festivalUntil > now) parts.push({ label: 'Global Festival', pct: { gather: FESTIVAL_PCT, training: FESTIVAL_PCT } });
  const t = (state as any).imperialTitle as { id: string; until: number } | undefined;
  if (emperor && t && t.until > now && IMPERIAL_TITLES[t.id]) parts.push({ label: `Royal Title: ${IMPERIAL_TITLES[t.id].name}`, pct: IMPERIAL_TITLES[t.id].pct });
  (state as any).glory = { parts: parts };
}

function gloryPercent(state: KingdomState, key: string): number {
  const g = (state as any).glory as { parts: { pct: { [k: string]: number } }[] } | null;
  if (!g) return 0;
  let p = 0;
  for (const x of g.parts) p += x.pct[key] || 0;
  return p;
}

function gloryLabel(state: KingdomState, key: string): string {
  const g = (state as any).glory as { parts: { label: string; pct: { [k: string]: number } }[] } | null;
  return g ? g.parts.filter((x) => !!x.pct[key]).map((x) => x.label).join(', ') : '';
}

// ---------------------------------------------------------------- the map

function gloryMapView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const glory = expansionOn(state, 'glory'), emperor = expansionOn(state, 'emperor');
  if (!glory && !emperor) return { trophy: null, notice: '', skins: {} };
  const doc = readGlory(nk).doc;
  const realm = realmOfState(state);
  const tr = glory ? doc.trophies[String(realm)] : null;
  const sup = glory ? activeSupreme(doc, now) : null;
  const emp = emperor ? activeEmperor(doc, now) : null;
  const skins: { [userId: string]: string } = {};
  if (sup) skins[sup.userId] = 'supreme';
  if (emp) skins[emp.userId] = 'emperor';
  const notice = emp ? `Grand Emperor ${emp.name} of Kingdom ${emp.realm} reigns over every Kingdom${emp.festivalUntil > now ? ' · Global Festival: +15% gathering and training' : ''}` : sup && sup.realms.indexOf(realm) >= 0 ? `Supreme Emperor ${sup.name} of Kingdom ${sup.realm} blesses this Kingdom (+${SUPREME_PCT}% gathering and training)` : '';
  return {
    trophy: tr && tr.until > now ? { name: 'Golden Tri-Realm Trophy', x: MAP_CENTER + TROPHY_DX, y: MAP_CENTER + TROPHY_DY, until: tr.until } : null,
    notice: notice,
    skins: skins
  };
}

// ---------------------------------------------------------------- RPCs

// war_report_card {}: the War Report Cards of your last five war-front events.
const rpcWarReportCard: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  void payload;
  const state = requireKingdom(ctx, nk);
  return respond(state, { on: expansionOn(state, 'glory'), cards: ((state as any).warCards || []) as any[] });
};

function emperorDay(emp: GloryEmperor, now: number): void {
  const day = dailyDayOf(now);
  if (emp.day !== day) { emp.day = day; emp.titles = 0; emp.debuffs = 0; emp.gifts = 0; }
}

function emperorView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const on = expansionOn(state, 'emperor');
  const doc = readGlory(nk).doc;
  const emp = on ? activeEmperor(doc, now) : null;
  const sup = expansionOn(state, 'glory') ? activeSupreme(doc, now) : null;
  const mine = !!emp && emp.userId === state.userId;
  const day = dailyDayOf(now);
  const used = emp && emp.day === day ? emp : null;
  const t = (state as any).imperialTitle as { id: string; until: number; by: string } | undefined;
  return {
    on: on,
    emperor: emp ? { userId: emp.userId, name: emp.name, realm: emp.realm, since: emp.since, until: emp.until, festivalUntil: emp.festivalUntil > now ? emp.festivalUntil : 0, festivalUsed: emp.festivalUsed } : null,
    supreme: sup ? { userId: sup.userId, name: sup.name, realm: sup.realm, realms: sup.realms, until: sup.until } : null,
    mine: mine,
    left: mine ? { titles: TITLES_PER_DAY - (used ? used.titles : 0), debuffs: DEBUFFS_PER_DAY - (used ? used.debuffs : 0), gifts: GIFTS_PER_DAY - (used ? used.gifts : 0) } : null,
    titles: Object.keys(IMPERIAL_TITLES).map((id) => ({ id: id, name: IMPERIAL_TITLES[id].name, kind: IMPERIAL_TITLES[id].kind, effect: IMPERIAL_TITLES[id].effect })),
    myTitle: t && t.until > now && IMPERIAL_TITLES[t.id] ? { id: t.id, name: IMPERIAL_TITLES[t.id].name, effect: IMPERIAL_TITLES[t.id].effect, until: t.until, by: t.by } : null,
    hall: doc.hall.slice(0, 20),
    rules: [
      'The Grand Emperor reigns over every Kingdom for 90 days after the Grand Emperor War.',
      `Each day the Grand Emperor can give ${TITLES_PER_DAY} Royal Titles (${DEBUFFS_PER_DAY} of them may be debuffs) and ${GIFTS_PER_DAY} Gift Chests (${gloryNum(GIFT_GOLD)} Gold and two 15-minute speed-ups each) to any lord of any Kingdom.`,
      `Once in a reign the Grand Emperor can call a Global Festival: ${FESTIVAL_PCT}% faster gathering and training for every lord for 24 hours.`,
      `The Supreme Emperor (winner of a Tri-Realm War) blesses the three Kingdoms that fought with +${SUPREME_PCT}% gathering and training for 30 days.`
    ]
  };
}

function findLord(nk: nkruntime.Nakama, req: any): KingdomState | null {
  let id = String(req.userId || '');
  if (!id && req.name) {
    const users = nk.usersGetUsername([String(req.name)]);
    id = users && users.length ? users[0].userId : '';
  }
  return id ? loadKingdom(nk, id) : null;
}

// grand_emperor {} shows the reign; the Grand Emperor can also send
//   {title: id, userId | name, requestId}   a Global Royal Title for 24 hours
//   {gift: true, userId | name, requestId}  an Emperor Gift Chest
//   {festival: true, requestId}             the Global Festival (once a reign)
const rpcGrandEmperor: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const req = parsePayload(payload);
  for (let attempt = 0; attempt < 8; attempt++) {
    const state = requireKingdom(ctx, nk);
    const logged = findLoggedRequest(state, req.requestId);
    if (logged) return replayResponse(state, logged);
    const now = nowSeconds();
    if (!req.title && !req.gift && !req.festival) return respond(state, { reign: emperorView(nk, state, now) });
    if (!expansionOn(state, 'emperor')) throw new Error('The Grand Emperor\'s reign opens later.');
    const { doc, version } = readGlory(nk);
    const emp = activeEmperor(doc, now);
    if (!emp || emp.userId !== state.userId) throw new Error('Only the reigning Grand Emperor can do that.');
    emperorDay(emp, now);
    const writes: nkruntime.StorageWriteRequest[] = [];
    let result: any;
    if (req.festival) {
      if (emp.festivalUsed) throw new Error('The Global Festival was held already in this reign.');
      emp.festivalUsed = true;
      emp.festivalUntil = now + FESTIVAL_SEC;
      result = { festival: { until: emp.festivalUntil, percent: FESTIVAL_PCT } };
    } else {
      const target = findLord(nk, req);
      if (!target) throw new Error('No lord goes by that name.');
      if (target.userId === state.userId) throw new Error('The Grand Emperor gives titles and gifts to other lords only.');
      if (req.title) {
        const def = IMPERIAL_TITLES[String(req.title)];
        if (!def) throw new Error('Choose a Royal Title.');
        if (emp.titles >= TITLES_PER_DAY) throw new Error(`You gave ${TITLES_PER_DAY} Royal Titles today already.`);
        if (def.kind === 'debuff' && emp.debuffs >= DEBUFFS_PER_DAY) throw new Error(`You gave ${DEBUFFS_PER_DAY} debuff titles today already.`);
        emp.titles += 1;
        if (def.kind === 'debuff') emp.debuffs += 1;
        (target as any).imperialTitle = { id: String(req.title), until: now + TITLE_SEC, by: emp.name };
        addMail(target, { category: 'system', title: `Royal Title: ${def.name}`, body: `Grand Emperor ${emp.name} named you ${def.name}: ${def.effect}.` }, now);
        result = { granted: { title: def.name, to: playerName(target), until: now + TITLE_SEC } };
      } else {
        if (emp.gifts >= GIFTS_PER_DAY) throw new Error(`You sent ${GIFTS_PER_DAY} Gift Chests today already.`);
        emp.gifts += 1;
        addMail(target, { category: 'system', title: 'Emperor Gift Chest', body: `A gift from Grand Emperor ${emp.name}.`, rewards: { resources: { gold: GIFT_GOLD }, items: { item_speedup_15m: 2 } } }, now);
        result = { gift: { to: playerName(target), gold: GIFT_GOLD } };
      }
      writes.push(kingdomWrite(target));
    }
    result.reign = null;
    logRequest(state, req.requestId, 'grand_emperor', result);
    writes.push(gloryWrite(doc, version));
    writes.push(kingdomWrite(state));
    try { nk.storageWrite(writes); } catch (_e) { continue; }
    if (req.festival) opsAudit(nk, 'game', state.userId, 'global_festival', { until: emp.festivalUntil }, now);
    return respond(state, shallowWith(result, { reign: emperorView(nk, state, now) }));
  }
  throw new Error('The court is busy. Try again.');
};

// dev_glory {clear | titleAgeSec | festivalAgeSec}
const rpcDevGlory: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const req = parsePayload(payload);
  if (req.clear) nk.storageDelete([{ collection: EVENTS_COLLECTION, key: GLORY_KEY, userId: SYSTEM_USER_ID }]);
  if (req.festivalAgeSec !== undefined) {
    const { doc, version } = readGlory(nk);
    if (doc.emperor) { doc.emperor.festivalUntil -= Number(req.festivalAgeSec); nk.storageWrite([gloryWrite(doc, version)]); }
  }
  if (req.titleAgeSec !== undefined) {
    const state = requireKingdom(ctx, nk);
    const t = (state as any).imperialTitle;
    if (t) { t.until -= Number(req.titleAgeSec); saveKingdom(nk, state.userId, state); }
  }
  return JSON.stringify({ glory: readGlory(nk).doc });
};
