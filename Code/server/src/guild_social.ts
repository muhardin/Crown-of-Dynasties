// Package 41: Guild and hero social systems.
//
//   Guild Fortress   The Leader or an Officer lays the foundation; every member adds Timber and
//                    Gold (100 resources = 1 build point). Levels 1–3 at 1,000 / 3,000 / 6,000
//                    points; each level makes every timer 1% faster for members.
//   Alliance Tech    The Leader or an Officer researches Masonry (construction), Drill (training)
//                    or Field Medicine (healing) with Gold from the Guild treasury, one at a time.
//   Chat translation A member translates a Guild chat message between English, Indonesian and
//                    Malay with the built-in phrasebook (words it does not know are left as they are).
//   Auto-join        A member saves a troop mix; when a Guild Dark Citadel rally opens, the mix
//                    joins it by itself (troops at home and a free march slot, up to N a day).
//   Hero lending     A member offers one hero; a Guildmate borrows it for 24 hours and can field it
//                    in the Hero Arena. Only Guildmates, one offer and one borrowed hero each.
//   Mentorship       A Castle 10+ member mentors up to three Guildmates whose accounts are under 14
//                    days old. When the mentee's Castle reaches 6, 8 and 10 both are paid, once each.
//   Hero bonds       Historical pairs fighting together in the Arena gain 10% Attack and Defense.
// The Fortress and Tech bonuses are copied onto each member's kingdom when they change and whenever
// a member opens the Guild's social view; they stop counting the moment the player leaves the Guild.

const FORTRESS_LEVELS = [1000, 3000, 6000];
const TECHS: { [id: string]: { name: string; queue: TimerQueue; perLevel: number; max: number } } = {
  masonry: { name: 'Masonry', queue: 'construction', perLevel: 2, max: 5 },
  drill: { name: 'Drill', queue: 'training', perLevel: 2, max: 5 },
  medicine: { name: 'Field Medicine', queue: 'recovery', perLevel: 3, max: 5 }
};
const LEND_SEC = 24 * 3600;
const MENTOR_MIN_CASTLE = 10;
const MENTEE_MAX_AGE_DAYS = 14;
const MENTOR_MAX = 3;
const MENTOR_MILESTONES = [6, 8, 10];
const MENTOR_REWARD: MailRewards = { resources: { gold: 1000 }, items: { item_speedup_15m: 3 } };
const AUTOJOIN_MAX_DAY = 5;

const HERO_BONDS: { id: string; name: string; heroes: string[]; note: string }[] = [
  { id: 'majapahit_oath', name: 'Majapahit Oath', heroes: ['id_raden_wijaya', 'id_gajah_mada'], note: 'The founder of Majapahit and the Mahapatih who swore to unite the archipelago.' },
  { id: 'melaka_court', name: 'Court of Melaka', heroes: ['my_tun_perak', 'my_hang_tuah'], note: 'The Bendahara and the Laksamana of 15th-century Melaka.' },
  { id: 'shu_han', name: 'Oath of Shu', heroes: ['cn_guan_yu', 'cn_zhuge_liang'], note: 'The general and the strategist of Shu Han.' },
  { id: 'unifiers', name: 'Unifiers of Japan', heroes: ['jp_oda_nobunaga', 'jp_hideyoshi'], note: 'Lord and successor in the unification of Japan.' },
  { id: 'imperial_crown', name: 'Imperial Crown', heroes: ['de_charlemagne', 'de_barbarossa'], note: 'Two emperors of the Holy Roman tradition.' },
  { id: 'malayan_resistance', name: 'Malayan Resistance', heroes: ['my_mat_kilau', 'my_tok_janggut'], note: 'Two leaders of the risings against British rule in Pahang and Kelantan.' },
  { id: 'against_the_dutch', name: 'Against the Dutch', heroes: ['id_cut_nyak_dien', 'id_pattimura'], note: 'Heroes of Aceh and Maluku who fought Dutch colonial rule.' }
];

// A small phrasebook: English, Indonesian, Malay. Each row is one meaning.
const PHRASEBOOK: string[][] = [
  ['attack', 'serang', 'serang'], ['defend', 'bertahan', 'pertahan'], ['help', 'bantu', 'bantu'], ['rally', 'rali', 'rali'],
  ['now', 'sekarang', 'sekarang'], ['please', 'tolong', 'tolong'], ['thanks', 'terima kasih', 'terima kasih'], ['thank you', 'terima kasih', 'terima kasih'],
  ['join', 'gabung', 'sertai'], ['citadel', 'benteng', 'kubu'], ['fortress', 'benteng', 'kubu'], ['troops', 'pasukan', 'tentera'],
  ['shield', 'perisai', 'perisai'], ['enemy', 'musuh', 'musuh'], ['guild', 'guild', 'guild'], ['wait', 'tunggu', 'tunggu'],
  ['go', 'pergi', 'pergi'], ['come', 'datang', 'datang'], ['here', 'di sini', 'di sini'], ['tonight', 'malam ini', 'malam ini'],
  ['tomorrow', 'besok', 'esok'], ['today', 'hari ini', 'hari ini'], ['yes', 'ya', 'ya'], ['no', 'tidak', 'tidak'],
  ['good', 'bagus', 'bagus'], ['morning', 'pagi', 'pagi'], ['night', 'malam', 'malam'], ['friend', 'teman', 'kawan'],
  ['food', 'makanan', 'makanan'], ['gold', 'emas', 'emas'], ['wood', 'kayu', 'kayu'], ['timber', 'kayu', 'kayu'],
  ['hero', 'pahlawan', 'pahlawan'], ['war', 'perang', 'perang'], ['win', 'menang', 'menang'], ['lose', 'kalah', 'kalah'],
  ['ready', 'siap', 'sedia'], ['start', 'mulai', 'mula'], ['soon', 'segera', 'segera'], ['everyone', 'semua', 'semua'],
  ['we', 'kita', 'kita'], ['you', 'kamu', 'awak'], ['i', 'saya', 'saya'], ['need', 'perlu', 'perlu'],
  ['and', 'dan', 'dan'], ['the', '', ''], ['to', 'ke', 'ke'], ['in', 'dalam', 'dalam'], ['minutes', 'menit', 'minit'], ['hour', 'jam', 'jam']
];
const LANGS = ['en', 'id', 'ms'];

interface GuildSocial {
  fortress: { level: number; points: number; started: boolean; by: { [userId: string]: number } };
  tech: { levels: { [id: string]: number }; researching: { id: string; level: number; finishAt: number } | null };
  lends: { lenderId: string; lenderName: string; heroId: string; level: number; stars: number; borrowerId: string; until: number }[];
  mentors: { mentorId: string; mentorName: string; menteeId: string; menteeName: string; since: number; paid: number[]; ended: boolean; pendingAccept: boolean }[];
  translations: { [key: string]: string };
  perkVersion: number;
}

function socialOf(g: Guild): GuildSocial {
  const s = JSON.parse(JSON.stringify((g as any).social || {})) as GuildSocial;
  if (!s.fortress) s.fortress = { level: 0, points: 0, started: false, by: {} };
  if (!s.tech) s.tech = { levels: { masonry: 0, drill: 0, medicine: 0 }, researching: null };
  if (!s.lends) s.lends = [];
  if (!s.mentors) s.mentors = [];
  if (!s.translations) s.translations = {};
  if (!s.perkVersion) s.perkVersion = 0;
  return s;
}

function isOfficer(me: GuildMember): boolean {
  return me.role === 'leader' || me.role === 'officer';
}

function perksFor(g: Guild, s: GuildSocial): any {
  return { guildId: g.id, version: s.perkVersion, fortress: s.fortress.level, tech: { masonry: s.tech.levels.masonry || 0, drill: s.tech.levels.drill || 0, medicine: s.tech.levels.medicine || 0 } };
}

// Timer bonus from the player's Guild (0 once they have left it).
function guildPerkPercent(state: KingdomState, queue: TimerQueue): { percent: number; label: string } {
  const p = (state as any).guildPerks;
  if (!p || !state.guildId || p.guildId !== state.guildId) return { percent: 0, label: '' };
  let percent = p.fortress || 0;
  for (const id in TECHS) if (TECHS[id].queue === queue) percent += (p.tech[id] || 0) * TECHS[id].perLevel;
  return { percent: percent, label: 'Guild Fortress and Alliance Tech' };
}

// Finishes research whose time is up; returns true when the perks changed.
function settleSocial(s: GuildSocial, now: number): boolean {
  const r = s.tech.researching;
  if (r && r.finishAt <= now) {
    s.tech.levels[r.id] = r.level;
    s.tech.researching = null;
    s.perkVersion += 1;
    return true;
  }
  return false;
}

// Runs an action, then copies the perks to the caller (and to every member when they changed).
function withSocial(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: (state: KingdomState, g: Guild, me: GuildMember, s: GuildSocial, req: any, now: number) => { result?: any; kingdoms?: KingdomState[]; broadcast?: boolean }): string {
  const req = parsePayload(payload);
  for (let attempt = 0; attempt < 6; attempt++) {
    const now = nowSeconds();
    const state = requireKingdom(ctx, nk);
    const { g, me } = requireGuild(nk, state);
    const s = socialOf(g);
    const before = s.perkVersion;
    settleSocial(s, now);
    const out = act(state, g, me, s, req, now) || {};
    if (out.broadcast) s.perkVersion += 1;
    (g as any).social = s;
    const others: KingdomState[] = (out.kingdoms || []).filter((k) => k.userId !== state.userId);
    const perks = perksFor(g, s);
    (state as any).guildPerks = perks;
    if (s.perkVersion !== before) {
      for (const m of g.members) {
        if (m.userId === state.userId) continue;
        let k = others.filter((o) => o.userId === m.userId)[0];
        if (!k) { const loaded = loadKingdom(nk, m.userId); if (!loaded) continue; k = loaded; others.push(k); }
        (k as any).guildPerks = perks;
      }
    }
    try { commitGuild(nk, g, [state].concat(others)); } catch (e) { continue; }
    return respond(state, shallowWith(out.result || {}, { social: socialView(nk, g, me, s, state, now) }));
  }
  throw new Error('Your Guild is busy. Try again.');
}

function socialView(nk: nkruntime.Nakama, g: Guild, me: GuildMember, s: GuildSocial, state: KingdomState, now: number): any {
  const next = s.fortress.level < FORTRESS_LEVELS.length ? FORTRESS_LEVELS[s.fortress.level] : 0;
  const borrowed = (state as any).borrowedHero;
  return {
    canManage: isOfficer(me),
    fortress: { started: s.fortress.started, level: s.fortress.level, points: s.fortress.points, nextAt: next, maxLevel: FORTRESS_LEVELS.length, myPoints: s.fortress.by[state.userId] || 0, bonus: `${s.fortress.level}% faster timers` },
    tech: Object.keys(TECHS).map((id) => ({ id: id, name: TECHS[id].name, level: s.tech.levels[id] || 0, max: TECHS[id].max, bonus: `${(s.tech.levels[id] || 0) * TECHS[id].perLevel}% ${TECHS[id].queue}`, cost: techCost((s.tech.levels[id] || 0) + 1), researching: !!s.tech.researching && s.tech.researching.id === id, finishAt: s.tech.researching && s.tech.researching.id === id ? s.tech.researching.finishAt : 0 })),
    treasuryGold: g.treasury.gold,
    lends: s.lends.map((l) => ({ lenderId: l.lenderId, lenderName: l.lenderName, heroId: l.heroId, heroName: (heroDef(l.heroId) || { name: l.heroId }).name, level: l.level, stars: l.stars, borrowed: !!l.borrowerId && l.until > now, mine: l.lenderId === state.userId, byMe: l.borrowerId === state.userId && l.until > now, until: l.until })),
    borrowed: borrowed && borrowed.guildId === g.id && borrowed.until > now ? { heroId: borrowed.heroId, heroName: (heroDef(borrowed.heroId) || { name: borrowed.heroId }).name, lenderName: borrowed.lenderName, until: borrowed.until } : null,
    mentors: s.mentors.filter((m) => !m.ended && (m.mentorId === state.userId || m.menteeId === state.userId)).map((m) => ({ mentorName: m.mentorName, menteeName: m.menteeName, mentorId: m.mentorId, menteeId: m.menteeId, pendingAccept: m.pendingAccept, paid: m.paid, iAmMentor: m.mentorId === state.userId })),
    autoJoin: autoJoinOf(state, now),
    bonds: HERO_BONDS.map((b) => ({ id: b.id, name: b.name, heroes: b.heroes.map((h) => (heroDef(h) || { name: h }).name), note: b.note, owned: b.heroes.every((h) => state.unlockedHeroes.some((u) => u.heroId === h)) }))
  };
}

function techCost(level: number): number {
  return level * 20000;
}

const rpcGuildSocialView: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (state, g, me, s, _req, now) => {
    // Mentorship milestones are settled here, for whichever side looks first.
    const paidTo: KingdomState[] = [];
    for (const m of s.mentors) {
      if (m.ended || m.pendingAccept) continue;
      const mentee = m.menteeId === state.userId ? state : loadKingdom(nk, m.menteeId);
      if (!mentee || mentee.guildId !== g.id) { m.ended = true; continue; }
      const lvl = castleLevelOf(mentee);
      for (const ms of MENTOR_MILESTONES) {
        if (lvl < ms || m.paid.indexOf(ms) >= 0) continue;
        const mentor = m.mentorId === state.userId ? state : (paidTo.filter((k) => k.userId === m.mentorId)[0] || loadKingdom(nk, m.mentorId));
        if (mentor) {
          addMail(mentor, { category: 'system', title: 'Mentor reward', body: `${m.menteeName} reached Castle level ${ms}.`, rewards: MENTOR_REWARD }, now);
          if (mentor !== state && paidTo.indexOf(mentor) < 0) paidTo.push(mentor);
        }
        addMail(mentee, { category: 'system', title: 'Mentee reward', body: `You reached Castle level ${ms} with ${m.mentorName} as your mentor.`, rewards: MENTOR_REWARD }, now);
        if (mentee !== state && paidTo.indexOf(mentee) < 0) paidTo.push(mentee);
        m.paid = m.paid.concat([ms]);
      }
      if (m.paid.length === MENTOR_MILESTONES.length) m.ended = true;
    }
    return { kingdoms: paidTo };
  });
};

// ---------------------------------------------------------------- Guild Fortress and Alliance Tech
const rpcGuildFortress: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (state, g, me, s, req) => {
    if (req.action === 'start') {
      if (!isOfficer(me)) throw new Error('Only the Leader and Officers can lay the Fortress foundation.');
      if (s.fortress.started) return { result: { already: true } };
      s.fortress.started = true;
      return { result: { started: true } };
    }
    if (!s.fortress.started) throw new Error('The Leader or an Officer lays the foundation first.');
    if (s.fortress.level >= FORTRESS_LEVELS.length) throw new Error('The Guild Fortress is at its highest level.');
    const timber = Math.max(0, Math.floor(Number(req.timber || 0)));
    const gold = Math.max(0, Math.floor(Number(req.gold || 0)));
    if (timber + gold < 100) throw new Error('Give at least 100 Timber or Gold.');
    if (timber > state.resources.timber || gold > state.resources.gold) throw new Error('You do not have that much.');
    state.resources.timber -= timber;
    state.resources.gold -= gold;
    const pts = Math.floor((timber + gold) / 100);
    s.fortress.points += pts;
    s.fortress.by[state.userId] = (s.fortress.by[state.userId] || 0) + pts;
    let levelled = false;
    while (s.fortress.level < FORTRESS_LEVELS.length && s.fortress.points >= FORTRESS_LEVELS[s.fortress.level]) { s.fortress.level += 1; levelled = true; }
    return { result: { added: pts, levelled: levelled }, broadcast: levelled };
  });
};

const rpcGuildTech: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (_state, g, me, s, req, now) => {
    if (!isOfficer(me)) throw new Error('Only the Leader and Officers can research Alliance Tech.');
    const id = String(req.techId || '');
    const t = TECHS[id];
    if (!t) throw new Error('Choose an Alliance Tech.');
    if (s.tech.researching) throw new Error('Your Guild is already researching.');
    const level = (s.tech.levels[id] || 0) + 1;
    if (level > t.max) throw new Error(`${t.name} is at its highest level.`);
    const cost = techCost(level);
    if (g.treasury.gold < cost) throw new Error(`${t.name} Lv.${level} needs ${cost} Gold in the Guild treasury.`);
    g.treasury = shallowWith(g.treasury, { gold: g.treasury.gold - cost });
    s.tech.researching = { id: id, level: level, finishAt: now + level * 3600 };
    return { result: { researching: id, finishAt: now + level * 3600 } };
  });
};

// ---------------------------------------------------------------- chat translation
function translateText(text: string, from: number, to: number): { text: string; unknown: number } {
  const words = text.split(/(\s+|[.,!?;:])/);
  let unknown = 0;
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w || /^\s+$/.test(w) || /^[.,!?;:]$/.test(w)) { out.push(w); continue; }
    // Two-word phrases first ("thank you", "terima kasih", "di sini", "malam ini", "hari ini").
    const next = words[i + 2];
    if (next && !/^\s+$/.test(next)) {
      const two = (w + ' ' + next).toLowerCase();
      const row2 = PHRASEBOOK.filter((r) => r[from] === two)[0];
      if (row2) { out.push(row2[to]); i += 2; continue; }
    }
    const row = PHRASEBOOK.filter((r) => r[from] === w.toLowerCase())[0];
    if (row) out.push(row[to]); else { out.push(w); if (!/^\d+$/.test(w)) unknown += 1; }
  }
  return { text: out.join('').replace(/\s+/g, ' ').trim(), unknown: unknown };
}

function guessLang(text: string): number {
  const words = text.toLowerCase().split(/[^a-z]+/).filter((w) => !!w);
  const score = [0, 0, 0];
  for (const w of words) for (const r of PHRASEBOOK) for (let l = 0; l < 3; l++) if (r[l] === w && !(r[0] === r[1] && r[1] === r[2])) score[l] += 1;
  return score[1] >= score[0] && score[1] >= score[2] && score[1] > 0 ? 1 : score[2] > score[0] && score[2] > score[1] ? 2 : 0;
}

const rpcGuildChatTranslate: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (_state, g, _me, s, req) => {
    const msg = g.chat.filter((c) => c.id === String(req.messageId || ''))[0];
    if (!msg || msg.hidden) throw new Error('That message is not available.');
    const to = LANGS.indexOf(String(req.to || 'en'));
    if (to < 0) throw new Error('Translate to English, Indonesian or Malay.');
    const from = req.from ? LANGS.indexOf(String(req.from)) : guessLang(msg.text);
    const key = `${msg.id}:${LANGS[from]}:${LANGS[to]}`;
    if (s.translations[key]) return { result: { translation: { text: s.translations[key], from: LANGS[from], to: LANGS[to], cached: true, method: 'phrasebook' } } };
    const t = from === to ? { text: msg.text, unknown: 0 } : translateText(msg.text, from, to);
    s.translations[key] = t.text;
    const keys = Object.keys(s.translations);
    if (keys.length > 200) delete s.translations[keys[0]];
    return { result: { translation: { text: t.text, from: LANGS[from], to: LANGS[to], untranslatedWords: t.unknown, cached: false, method: 'phrasebook' } } };
  });
};

// ---------------------------------------------------------------- auto-join rallies
function autoJoinOf(state: KingdomState, now: number): any {
  const a = (state as any).autoJoin || { on: false, troops: emptyTroops(), perDay: 3, day: 0, used: 0 };
  const day = dailyDayOf(now);
  return { on: !!a.on, troops: a.troops, perDay: a.perDay, usedToday: a.day === day ? a.used : 0 };
}

const rpcGuildAutoJoin: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (state, _g, _me, _s, req, now) => {
    const t = req.troops || {};
    const troops: MarchTroops = { infantry: Math.max(0, Math.floor(Number(t.infantry || 0))), ranged: Math.max(0, Math.floor(Number(t.ranged || 0))), cavalry: Math.max(0, Math.floor(Number(t.cavalry || 0))) };
    if (req.on && totalTroops(troops) <= 0) throw new Error('Choose the troops that join for you.');
    const perDay = Math.max(1, Math.min(AUTOJOIN_MAX_DAY, Math.floor(Number(req.perDay || 3))));
    const cur = autoJoinOf(state, now);
    (state as any).autoJoin = { on: !!req.on, troops: troops, perDay: perDay, day: dailyDayOf(now), used: cur.usedToday };
    return {};
  });
};

// Called by rally_start: members with auto-join on join the new rally (in the same Guild write).
function autoJoinRally(nk: nkruntime.Nakama, g: Guild, r: Rally, starter: KingdomState, now: number): KingdomState[] {
  const joined: KingdomState[] = [];
  const cap = r.capacity || CITADEL_MAX_MEMBERS;
  const day = dailyDayOf(now);
  for (const m of g.members) {
    if (r.participants.length >= cap) break;
    if (m.userId === starter.userId) continue;
    const k = loadKingdom(nk, m.userId);
    if (!k || k.guildId !== g.id || k.rally) continue;
    const a = (k as any).autoJoin;
    if (!a || !a.on) continue;
    const used = a.day === day ? a.used : 0;
    if (used >= a.perDay) continue;
    try { reserveTroops(k, a.troops); } catch (e) { continue; }
    r.participants = r.participants.concat([{ userId: m.userId, name: m.name, troops: a.troops, power: huntPower(k, a.troops), joinedAt: now, wounded: null }]);
    k.rally = { guildId: g.id, rallyId: r.id, troops: a.troops };
    (k as any).autoJoin = shallowWith(a, { day: day, used: used + 1 });
    joined.push(k);
  }
  if (joined.length) addSystemChat(g, `${joined.length} member${joined.length > 1 ? 's' : ''} joined the rally automatically.`, now);
  return joined;
}

// ---------------------------------------------------------------- hero lending
const rpcHeroLend: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (state, g, me, s, req, now) => {
    const action = String(req.action || '');
    if (action === 'offer') {
      const id = String(req.heroId || '');
      const h = state.unlockedHeroes.filter((x) => x.heroId === id)[0];
      if (!h) throw new Error('You can lend a hero you own.');
      if (s.lends.some((l) => l.lenderId === state.userId)) throw new Error('You already have a hero on offer. Take it back first.');
      s.lends = s.lends.concat([{ lenderId: state.userId, lenderName: me.name, heroId: id, level: h.level || 1, stars: h.stars || 1, borrowerId: '', until: 0 }]);
      return { result: { offered: id } };
    }
    if (action === 'withdraw') {
      const l = s.lends.filter((x) => x.lenderId === state.userId)[0];
      if (!l) throw new Error('You have no hero on offer.');
      if (l.borrowerId && l.until > now) throw new Error('Your hero is out on loan until it comes back.');
      s.lends = s.lends.filter((x) => x.lenderId !== state.userId);
      return { result: { withdrawn: true } };
    }
    if (action === 'borrow') {
      const l = s.lends.filter((x) => x.lenderId === String(req.lenderId || ''))[0];
      if (!l) throw new Error('That hero is no longer on offer.');
      if (l.lenderId === state.userId) throw new Error('You cannot borrow your own hero.');
      if (l.borrowerId && l.until > now) throw new Error('Someone else is borrowing that hero.');
      const cur = (state as any).borrowedHero;
      if (cur && cur.until > now && cur.guildId === g.id) throw new Error('You are already borrowing a hero.');
      if (!memberOf(g, l.lenderId)) throw new Error('The lender has left the Guild.');
      s.lends = s.lends.map((x) => (x.lenderId === l.lenderId ? shallowWith(x, { borrowerId: state.userId, until: now + LEND_SEC }) : x));
      (state as any).borrowedHero = { heroId: l.heroId, level: l.level, stars: l.stars, lenderId: l.lenderId, lenderName: l.lenderName, guildId: g.id, until: now + LEND_SEC };
      return { result: { borrowed: l.heroId, until: now + LEND_SEC } };
    }
    if (action === 'return') {
      const cur = (state as any).borrowedHero;
      if (!cur || cur.until <= now) throw new Error('You are not borrowing a hero.');
      s.lends = s.lends.map((x) => (x.lenderId === cur.lenderId && x.borrowerId === state.userId ? shallowWith(x, { borrowerId: '', until: 0 }) : x));
      delete (state as any).borrowedHero;
      const a = (state as any).arena;
      if (a && a.team) a.team = a.team.filter((id: string) => state.unlockedHeroes.some((h) => h.heroId === id));
      return { result: { returned: cur.heroId } };
    }
    throw new Error('Offer, withdraw, borrow or return.');
  });
};

// The borrowed hero, while the loan runs and the player is still in the lender's Guild.
function borrowedHeroOf(state: KingdomState, now: number): any {
  const b = (state as any).borrowedHero;
  return b && b.until > now && b.guildId === state.guildId ? b : null;
}

// Hero bonds: +10% Attack and Defense to both heroes of a pair fielded together.
function applyBonds(units: ArenaUnit[]): string[] {
  const ids = units.map((u) => u.heroId);
  const active: string[] = [];
  for (const b of HERO_BONDS) {
    if (!b.heroes.every((h) => ids.indexOf(h) >= 0)) continue;
    active.push(b.name);
    for (const u of units) if (b.heroes.indexOf(u.heroId) >= 0) { u.atk = Math.round(u.atk * 1.1); u.def = Math.round(u.def * 1.1); }
  }
  return active;
}

// ---------------------------------------------------------------- mentorship
const rpcGuildMentor: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withSocial(ctx, nk, payload, (state, g, me, s, req, now) => {
    const action = String(req.action || '');
    if (action === 'offer') {
      if (castleLevelOf(state) < MENTOR_MIN_CASTLE) throw new Error(`Mentors need Castle level ${MENTOR_MIN_CASTLE}.`);
      const menteeId = String(req.menteeId || '');
      const mm = memberOf(g, menteeId);
      if (!mm || menteeId === state.userId) throw new Error('Choose a member of your Guild.');
      if (s.mentors.filter((m) => !m.ended && m.mentorId === state.userId).length >= MENTOR_MAX) throw new Error(`A mentor guides at most ${MENTOR_MAX} players.`);
      if (s.mentors.some((m) => !m.ended && m.menteeId === menteeId)) throw new Error('That player already has a mentor.');
      const mentee = loadKingdom(nk, menteeId);
      if (!mentee) throw new Error('That player was not found.');
      if (accountAgeDays(ctx, nk, mentee, now) > MENTEE_MAX_AGE_DAYS) throw new Error(`Mentees are players in their first ${MENTEE_MAX_AGE_DAYS} days.`);
      if (castleLevelOf(mentee) >= MENTOR_MILESTONES[MENTOR_MILESTONES.length - 1]) throw new Error('That player has already reached Castle level 10.');
      s.mentors = s.mentors.concat([{ mentorId: state.userId, mentorName: me.name, menteeId: menteeId, menteeName: mm.name, since: now, paid: [], ended: false, pendingAccept: true }]);
      return { result: { offered: menteeId } };
    }
    if (action === 'accept' || action === 'decline') {
      const m = s.mentors.filter((x) => !x.ended && x.pendingAccept && x.menteeId === state.userId && x.mentorId === String(req.mentorId || ''))[0];
      if (!m) throw new Error('No mentor offer from that player.');
      s.mentors = s.mentors.map((x) => (x.mentorId === m.mentorId && x.menteeId === m.menteeId && !x.ended ? shallowWith(x, action === 'accept' ? { pendingAccept: false, since: now } : { ended: true }) : x));
      return { result: { [action === 'accept' ? 'accepted' : 'declined']: m.mentorId } };
    }
    if (action === 'end') {
      const before = s.mentors.filter((x) => !x.ended && (x.mentorId === state.userId || x.menteeId === state.userId)).length;
      s.mentors = s.mentors.map((x) => (!x.ended && (x.mentorId === state.userId || x.menteeId === state.userId) && (x.mentorId === String(req.userId || '') || x.menteeId === String(req.userId || '')) ? shallowWith(x, { ended: true }) : x));
      if (s.mentors.filter((x) => !x.ended && (x.mentorId === state.userId || x.menteeId === state.userId)).length === before) throw new Error('No mentorship with that player.');
      return { result: { ended: true } };
    }
    throw new Error('Offer, accept, decline or end.');
  });
};

// Dev only: finish the running Alliance Tech research now.
const rpcDevGuildSocial: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  return withSocial(ctx, nk, payload, (_state, g, _me, s, req, now) => {
    if (req.finishTech && s.tech.researching) { s.tech.researching.finishAt = now; settleSocial(s, now); }
    if (req.treasuryGold) g.treasury = shallowWith(g.treasury, { gold: g.treasury.gold + Number(req.treasuryGold) });
    return {};
  });
};
