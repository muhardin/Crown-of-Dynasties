// Package 31: share cards and referrals.
//
// Share cards: a player who has agreed to sharing can turn a result into a card: a banner draw, a
// castle attack, an Arena match, or their Dynasty Siege best. A card names only the player's own
// castle (other players are "a rival castle"), and comes with the text, link and hand-off for
// WhatsApp (a wa.me link), TikTok (the phone's share sheet aimed at the TikTok app) and Discord
// (copied to paste; Discord has no share link). The share link is a placeholder domain until the
// real one is set up.
//
// Referrals: every player has a code. A new account (at most REFERRAL_MAX_AGE_DAYS old) may enter
// one code, once, and gets a welcome gift by mail. When the invitee raises their Castle to
// REFERRAL_QUALIFY_LEVEL, both sides get a reward by mail, once each: the record of each invitee is
// written with a version check, so a reward cannot be paid twice. A referrer is paid for at most
// REFERRAL_CAP invitees; more are recorded but not paid. Many codes redeemed in a day raise an
// anti-cheat alert (package 37).

const REFERRAL_CODES = 'referral_codes';   // system: key = code → { userId }
const REFERRALS = 'referrals';             // system: key = invitee userId → ReferralDoc
const REFERRERS = 'referrers';             // system: key = referrer userId → { invitees, paid }
const REFERRAL_MAX_AGE_DAYS = 7;
const REFERRAL_QUALIFY_LEVEL = 5;
const REFERRAL_CAP = 10;
const REFERRAL_FARM_DAY = 5;
const SHARE_BASE_URL = 'https://crownofdynasties.example/r/';
const REFERRAL_WELCOME: MailRewards = { resources: { food: 2000, timber: 2000 }, items: { item_banner_scroll: 1, item_speedup_15m: 5 } };
const REFERRAL_INVITEE_REWARD: MailRewards = { items: { item_banner_scroll: 2, item_speedup_15m: 5 } };
const REFERRAL_REFERRER_REWARD: MailRewards = { resources: { gems: 50 }, items: { item_banner_scroll: 2 } };

interface ReferralDoc { inviteeId: string; inviteeName: string; referrerId: string; code: string; at: number; qualified: boolean; inviteePaid: boolean; referrerPaid: boolean; overCap: boolean }

function shareEncode(s: string): string {
  return encodeURIComponent(s).replace(/'/g, '%27');
}

// ---------------------------------------------------------------- share cards
function shareCard(nk: nkruntime.Nakama, state: KingdomState, kind: string, ref: string): any {
  const me = state.castleName || playerName(state);
  if (kind === 'banner') {
    const b = bannerOf(state);
    const d = ref ? b.history.filter((x) => String(x.n) === ref)[0] : (b.history.filter((x) => x.tier === 'legendary')[0] || b.history[0]);
    if (!d) throw new Error('Draw on the Hero Banner first.');
    const def = heroDef(d.heroId);
    return { kind: kind, title: `${def ? def.name : d.heroId} joins ${me}!`, lines: [`${d.tier.charAt(0).toUpperCase() + d.tier.slice(1)} draw: ${d.shards} shards${d.pity ? ' (pity guarantee)' : ''}.`, def ? def.title : ''], art: d.heroId, tier: d.tier };
  }
  if (kind === 'pvp') {
    const r = (state.pvpReports || []).filter((x: any) => x.id === ref && x.kind === 'attack' && x.factors)[0] as any;
    if (!r) throw new Error('Choose one of your own castle attacks.');
    const f = r.factors;
    return { kind: kind, title: `${f.victory ? 'Victory' : 'Defeat'} for ${me}`, lines: [`Power ${f.power} against a rival castle's defense ${f.defense.total}.`, `${totalTroops(f.troops)} troops marched; ratio ${f.ratio}.`], art: 'war_report', tier: f.victory ? 'win' : 'loss' };
  }
  if (kind === 'arena') {
    const l = arenaOf(state, nowSeconds()).last;
    if (!l) throw new Error('Fight an Arena match first.');
    return { kind: kind, title: `${me} ${l.outcome === 'win' ? 'wins' : l.outcome === 'loss' ? 'falls' : 'draws'} in the Hero Arena`, lines: [`Against ${l.opponent && l.opponent.bot ? 'the Arena sparring team' : 'a rival'} in ${l.rounds} rounds.`, `Rating ${l.ratingBefore} → ${l.ratingAfter}.`], art: 'arena', tier: l.outcome };
  }
  if (kind === 'siege') {
    const s = (state as any).siegeMode as SiegeModeState | undefined;
    if (!s || (!s.endlessBest && !s.dailyClears)) throw new Error('Play a Dynasty Siege first.');
    return { kind: kind, title: `${me} holds the walls`, lines: [`Endless Siege best: wave ${s.endlessBest}.`, `Daily Sieges cleared: ${s.dailyClears}.`], art: 'siege', tier: 'siege' };
  }
  throw new Error('Share a banner draw, a castle attack, an Arena match or a Siege.');
}

function shareHandoff(text: string, url: string): any[] {
  const full = `${text} ${url}`;
  return [
    { id: 'whatsapp', label: 'WhatsApp', mode: 'url', url: `https://wa.me/?text=${shareEncode(full)}` },
    { id: 'tiktok', label: 'TikTok', mode: 'share_sheet', androidPackage: 'com.zhiliaoapp.musically', text: full },
    { id: 'discord', label: 'Discord', mode: 'copy', text: full }
  ];
}

const rpcShareConsent: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  (state as any).shareConsent = { agreed: !!req.agree, at: nowSeconds() };
  saveKingdom(nk, state.userId, state);
  return respond(state, { shareConsent: (state as any).shareConsent });
};

const rpcShareCard: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const consent = (state as any).shareConsent;
  if (!consent || !consent.agreed) throw new Error('Agree to sharing first: a card shows your castle name and links to the game.');
  const card = shareCard(nk, state, String(req.kind || ''), String(req.ref || ''));
  const code = referralCodeOf(nk, state.userId);
  const url = SHARE_BASE_URL + code;
  const text = `${card.title} ${card.lines.filter((l: string) => !!l).join(' ')} Join me in Crown of Dynasties with code ${code}.`;
  return respond(state, { card: shallowWith(card, { code: code, url: url, text: text, platforms: shareHandoff(text, url), clip: { available: false, note: 'Video clips are not made yet; the card is shared as an image.' } }) });
};

// ---------------------------------------------------------------- referrals
function referralCodeOf(nk: nkruntime.Nakama, userId: string): string {
  const own = nk.storageRead([{ collection: REFERRERS, key: userId, userId: SYSTEM_USER_ID }]);
  if (own.length && (own[0].value as any).code) return (own[0].value as any).code;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let salt = 0; salt < 20; salt++) {
    let h = Math.abs(hashString(`${userId}|${salt}`));
    let code = '';
    for (let i = 0; i < 7; i++) { code += alphabet.charAt(h % alphabet.length); h = Math.floor(h / alphabet.length) || hashString(code + salt); h = Math.abs(h); }
    try {
      nk.storageWrite([
        { collection: REFERRAL_CODES, key: code, userId: SYSTEM_USER_ID, value: { userId: userId }, version: '*', permissionRead: 0, permissionWrite: 0 },
        { collection: REFERRERS, key: userId, userId: SYSTEM_USER_ID, value: { code: code, invitees: [], paid: 0 }, version: own.length ? own[0].version : '*', permissionRead: 0, permissionWrite: 0 }
      ]);
      return code;
    } catch (e) {
      const again = nk.storageRead([{ collection: REFERRERS, key: userId, userId: SYSTEM_USER_ID }]);
      if (again.length && (again[0].value as any).code) return (again[0].value as any).code;
      // the code belongs to someone else: try the next salt
    }
  }
  throw new Error('Could not make a referral code. Try again.');
}

function accountAgeDays(ctx: nkruntime.Context, nk: nkruntime.Nakama, state: KingdomState, now: number): number {
  const dev = (state as any).devAccountAgeDays;
  if (ctx.env && ctx.env['COD_DEV_TOOLS'] === 'true' && typeof dev === 'number') return dev;
  try { return (now - Number(nk.accountGetId(state.userId).user.createTime)) / 86400; } catch (e) { return 0; }
}

// Pays whatever is due on one invitee's record, once. `who` is the side being settled now.
function settleReferral(nk: nkruntime.Nakama, inviteeId: string, now: number): void {
  for (let attempt = 0; attempt < 4; attempt++) {
    const objs = nk.storageRead([{ collection: REFERRALS, key: inviteeId, userId: SYSTEM_USER_ID }]);
    if (!objs.length) return;
    const d = objs[0].value as ReferralDoc;
    if (d.inviteePaid && (d.referrerPaid || d.overCap)) return;
    const invitee = loadKingdom(nk, inviteeId);
    if (!invitee || castleLevelOf(invitee) < REFERRAL_QUALIFY_LEVEL) return;
    const refObjs = nk.storageRead([{ collection: REFERRERS, key: d.referrerId, userId: SYSTEM_USER_ID }]);
    const rdoc = refObjs.length ? (refObjs[0].value as any) : { invitees: [], paid: 0 };
    const writes: nkruntime.StorageWriteRequest[] = [];
    const next: ReferralDoc = shallowWith(d, { qualified: true });
    if (!d.inviteePaid) {
      addMail(invitee, { category: 'system', title: 'Referral reward', body: `Your Castle reached level ${REFERRAL_QUALIFY_LEVEL}. Here is the reward for joining with a friend's code.`, rewards: REFERRAL_INVITEE_REWARD }, now);
      next.inviteePaid = true;
      writes.push(kingdomWrite(invitee));
    }
    if (!d.referrerPaid && !d.overCap) {
      if (rdoc.paid >= REFERRAL_CAP) next.overCap = true;
      else {
        const referrer = loadKingdom(nk, d.referrerId);
        if (referrer) {
          addMail(referrer, { category: 'system', title: 'Referral reward', body: `${d.inviteeName}, who joined with your code, reached Castle level ${REFERRAL_QUALIFY_LEVEL}. (${rdoc.paid + 1} of ${REFERRAL_CAP} rewarded invitations.)`, rewards: REFERRAL_REFERRER_REWARD }, now);
          writes.push(kingdomWrite(referrer));
        }
        next.referrerPaid = true;
        writes.push({ collection: REFERRERS, key: d.referrerId, userId: SYSTEM_USER_ID, value: shallowWith(rdoc, { paid: rdoc.paid + 1 }), version: refObjs.length ? refObjs[0].version : '*', permissionRead: 0, permissionWrite: 0 });
      }
    }
    writes.push({ collection: REFERRALS, key: inviteeId, userId: SYSTEM_USER_ID, value: next, version: objs[0].version, permissionRead: 0, permissionWrite: 0 });
    try { nk.storageWrite(writes); return; } catch (e) { /* another request settled first: read again */ }
  }
}

function referralView(ctx: nkruntime.Context, nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const code = referralCodeOf(nk, state.userId);
  const mine = nk.storageRead([{ collection: REFERRALS, key: state.userId, userId: SYSTEM_USER_ID }]);
  const r = nk.storageRead([{ collection: REFERRERS, key: state.userId, userId: SYSTEM_USER_ID }]);
  const rdoc = r.length ? (r[0].value as any) : { invitees: [], paid: 0 };
  const ids: string[] = rdoc.invitees || [];
  const docs = ids.length ? nk.storageRead(ids.map((id) => ({ collection: REFERRALS, key: id, userId: SYSTEM_USER_ID }))).map((o) => o.value as ReferralDoc) : [];
  const age = accountAgeDays(ctx, nk, state, now);
  const used = mine.length ? (mine[0].value as ReferralDoc) : null;
  return {
    code: code, url: SHARE_BASE_URL + code,
    canRedeem: !used && age <= REFERRAL_MAX_AGE_DAYS,
    redeemNote: used ? `You joined with code ${used.code}.` : age > REFERRAL_MAX_AGE_DAYS ? `Codes can be entered in an account's first ${REFERRAL_MAX_AGE_DAYS} days.` : `Enter a friend's code within ${REFERRAL_MAX_AGE_DAYS} days of starting.`,
    joinedWith: used ? used.code : '', myRewardPaid: used ? used.inviteePaid : false,
    invitees: docs.map((d) => ({ name: d.inviteeName, at: d.at, qualified: d.qualified, rewarded: d.referrerPaid, overCap: d.overCap })),
    paid: rdoc.paid, cap: REFERRAL_CAP, qualifyLevel: REFERRAL_QUALIFY_LEVEL,
    rewards: { welcome: rewardsText(REFERRAL_WELCOME), invitee: rewardsText(REFERRAL_INVITEE_REWARD), referrer: rewardsText(REFERRAL_REFERRER_REWARD) },
    shareConsent: !!((state as any).shareConsent && (state as any).shareConsent.agreed)
  };
}

const rpcReferralView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const now = nowSeconds();
  const first = requireKingdom(ctx, nk);
  refuseBlitz(first, 'The referral program');
  // Settle what is due on both sides: my own record as an invitee, and my invitees.
  settleReferral(nk, first.userId, now);
  const r = nk.storageRead([{ collection: REFERRERS, key: first.userId, userId: SYSTEM_USER_ID }]);
  const ids: string[] = r.length ? ((r[0].value as any).invitees || []) : [];
  for (let i = 0; i < ids.length && i < 50; i++) settleReferral(nk, ids[i], now);
  const state = requireKingdom(ctx, nk);
  return respond(state, { referral: referralView(ctx, nk, state, now) });
};

const rpcReferralRedeem: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The referral program');
  const req = parsePayload(payload);
  const now = nowSeconds();
  const code = String(req.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 7) throw new Error('A referral code has 7 letters and numbers.');
  if (accountAgeDays(ctx, nk, state, now) > REFERRAL_MAX_AGE_DAYS) throw new Error(`Codes can be entered in an account's first ${REFERRAL_MAX_AGE_DAYS} days.`);
  const c = nk.storageRead([{ collection: REFERRAL_CODES, key: code, userId: SYSTEM_USER_ID }]);
  if (!c.length) throw new Error('No player has that code.');
  const referrerId = (c[0].value as any).userId as string;
  if (referrerId === state.userId) throw new Error('That is your own code.');
  const r = nk.storageRead([{ collection: REFERRERS, key: referrerId, userId: SYSTEM_USER_ID }]);
  const rdoc = r.length ? (r[0].value as any) : { code: code, invitees: [], paid: 0 };
  const doc: ReferralDoc = { inviteeId: state.userId, inviteeName: playerName(state), referrerId: referrerId, code: code, at: now, qualified: false, inviteePaid: false, referrerPaid: false, overCap: false };
  addMail(state, { category: 'system', title: 'Welcome, friend', body: `You joined with code ${code}. Reach Castle level ${REFERRAL_QUALIFY_LEVEL} and you and your friend both get a reward.`, rewards: REFERRAL_WELCOME }, now);
  const recent: number[] = (rdoc.recent || []).filter((t: number) => t > now - 86400).concat([now]);
  try {
    nk.storageWrite([
      { collection: REFERRALS, key: state.userId, userId: SYSTEM_USER_ID, value: doc, version: '*', permissionRead: 0, permissionWrite: 0 },
      { collection: REFERRERS, key: referrerId, userId: SYSTEM_USER_ID, value: shallowWith(rdoc, { invitees: (rdoc.invitees || []).concat([state.userId]), recent: recent }), version: r.length ? r[0].version : '*', permissionRead: 0, permissionWrite: 0 },
      kingdomWrite(state)
    ]);
  } catch (e) {
    const again = nk.storageRead([{ collection: REFERRALS, key: state.userId, userId: SYSTEM_USER_ID }]);
    if (again.length) throw new Error('You already joined with a code.');
    throw new Error('Your friend\'s code is busy. Try again in a moment.');
  }
  if (recent.length > REFERRAL_FARM_DAY) {
    raiseAlert(nk, 'referral_farm', referrerId, [`${recent.length} new accounts entered this player's referral code in 24 hours.`], now, (rdoc.invitees || []).slice(-10).concat([state.userId]));
  }
  settleReferral(nk, state.userId, now);
  const fresh = requireKingdom(ctx, nk);
  return respond(fresh, { joined: code, referral: referralView(ctx, nk, fresh, now) });
};

// Dev only: pretend the account is N days old (to test the redeem window).
const rpcDevReferral: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.ageDays === null) delete (state as any).devAccountAgeDays;
  else (state as any).devAccountAgeDays = Number(req.ageDays);
  saveKingdom(nk, state.userId, state);
  return JSON.stringify({ ok: true });
};
