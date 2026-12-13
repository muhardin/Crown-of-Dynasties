// Package 33: the Hero Banner.
//
// One banner runs at a time and features one Legendary hero; a new banner starts every
// BANNER_DAYS days in schedule order (the release drip). A draw costs one Banner Scroll (Guild Shop,
// referrals) or BANNER_GEMS Gems. The odds are fixed and published in banner_view, and every draw
// counts towards pity: draw number BANNER_PITY without a Legendary is a Legendary. The pity counter
// and draw history are saved on the kingdom and carry over from one banner to the next.
//
// Fair play: each featured Legendary can also be earned without draws, through its shard in the
// Guild Shop (package 47), so a Legendary from the banner is never the only way to get one. The
// banner stays closed until the economy review approves the 'banner' category; recruiting a
// banner Legendary from shards opens with it.

const BANNER_DAYS = 14;
const BANNER_EPOCH = Date.UTC(2026, 11, 1) / 1000 - DAILY_TZ_OFFSET_SEC; // 1 Dec 2026, 00:00 UTC+7
const BANNER_PITY = 80;
const BANNER_GEMS = 150;
const BANNER_TEN_GEMS = 1350;
const BANNER_HISTORY_KEEP = 50;
// Per-draw odds in basis points (1/100 of a percent). They add up to 10,000.
const BANNER_ODDS = { legendary: 160, epic: 1300, rare: 8540 };
const BANNER_LEGENDARY_SHARDS = 10; // enough to recruit (HERO_RECRUIT_SHARDS)
const BANNER_EPIC_SHARDS = 3;
const BANNER_RARE_SHARDS = 2;

const BANNER_SCHEDULE: string[] = ['id_gajah_mada', 'my_hang_tuah', 'cn_zhuge_liang', 'jp_miyamoto_musashi', 'de_charlemagne', 'cn_lu_bu', 'jp_oda_nobunaga'];

interface BannerDraw { n: number; at: number; bannerId: string; tier: string; heroId: string; shards: number; pity: boolean }
interface BannerState { pity: number; total: number; legendaries: number; seq: number; history: BannerDraw[] }

function currentBanner(now: number): { id: string; index: number; featured: string; startsAt: number; endsAt: number; next: string } {
  const idx = Math.max(0, Math.floor((now - BANNER_EPOCH) / (BANNER_DAYS * 86400)));
  const featured = BANNER_SCHEDULE[idx % BANNER_SCHEDULE.length];
  const startsAt = BANNER_EPOCH + idx * BANNER_DAYS * 86400;
  return { id: `banner_${idx}`, index: idx, featured: featured, startsAt: startsAt, endsAt: startsAt + BANNER_DAYS * 86400, next: BANNER_SCHEDULE[(idx + 1) % BANNER_SCHEDULE.length] };
}

function bannerOpen(nk: nkruntime.Nakama): boolean {
  return categoryOpen(nk, 'banner');
}

// A banner Legendary may be recruited from shards once the banner (and its Guild Shop counter) is open.
function bannerHeroRecruitable(nk: nkruntime.Nakama, heroId: string): boolean {
  return BANNER_SCHEDULE.indexOf(heroId) >= 0 && bannerOpen(nk);
}

function bannerOf(state: KingdomState): BannerState {
  const b = (state as any).banner as BannerState | undefined;
  return b ? { pity: b.pity, total: b.total, legendaries: b.legendaries, seq: b.seq, history: b.history || [] } : { pity: 0, total: 0, legendaries: 0, seq: 0, history: [] };
}

function poolOf(rarity: string): string[] {
  return LAUNCH_HEROES.filter((h) => h.rarity === rarity && earnable(h)).map((h) => h.id);
}

function rollTier(b: BannerState): { tier: string; pity: boolean } {
  if (b.pity + 1 >= BANNER_PITY) return { tier: 'legendary', pity: true };
  const r = Math.floor(Math.random() * 10000);
  if (r < BANNER_ODDS.legendary) return { tier: 'legendary', pity: false };
  if (r < BANNER_ODDS.legendary + BANNER_ODDS.epic) return { tier: 'epic', pity: false };
  return { tier: 'rare', pity: false };
}

function bannerView(nk: nkruntime.Nakama, state: KingdomState, now: number): any {
  const c = currentBanner(now);
  const b = bannerOf(state);
  const def = heroDef(c.featured);
  const nextDef = heroDef(c.next);
  return {
    open: bannerOpen(nk), closedReason: bannerOpen(nk) ? '' : 'The Hero Banner opens after the economy and fair-play review approves it.',
    id: c.id, featured: c.featured, featuredName: def ? def.name : c.featured, featuredTitle: def ? def.title : '',
    startsAt: c.startsAt, endsAt: c.endsAt, next: c.next, nextName: nextDef ? nextDef.name : c.next,
    scrolls: (state.inventory || {})['item_banner_scroll'] || 0, gems: state.resources.gems, gemPrice: BANNER_GEMS, tenGemPrice: BANNER_TEN_GEMS,
    pity: b.pity, pityCap: BANNER_PITY, untilGuaranteed: BANNER_PITY - b.pity, total: b.total, legendaries: b.legendaries,
    odds: [
      { tier: 'legendary', percent: BANNER_ODDS.legendary / 100, gives: `${BANNER_LEGENDARY_SHARDS} ${def ? def.name : 'featured'} shards (a full recruit)` },
      { tier: 'epic', percent: BANNER_ODDS.epic / 100, gives: `${BANNER_EPIC_SHARDS} shards of an Epic hero, equal chance each: ${poolOf('epic').map((id) => heroDef(id)!.name).join(', ')}` },
      { tier: 'rare', percent: BANNER_ODDS.rare / 100, gives: `${BANNER_RARE_SHARDS} shards of a Rare hero, equal chance each: ${poolOf('rare').map((id) => heroDef(id)!.name).join(', ')}` }
    ],
    rules: [
      `Draw ${BANNER_PITY} is always a Legendary if none came before it. The count carries over to the next banner and restarts after each Legendary.`,
      `A new banner every ${BANNER_DAYS} days. Next: ${nextDef ? nextDef.name : c.next}.`,
      `${def ? def.name : 'The featured hero'} can also be earned without draws: buy their shard in the Guild Shop with Guild Credits.`,
      'Shards only: draws give no combat power that cannot be earned in play.'
    ],
    history: b.history.slice(0, 20)
  };
}

const rpcBannerView: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { banner: bannerView(nk, state, nowSeconds()) });
};

// Draws 1 or 10. Pays with scrolls first when `pay` is 'scroll', with Gems when 'gems'.
const rpcBannerDraw: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) {
    const r = JSON.parse(logged.result);
    return respond(state, shallowWith(r, { replayed: true, banner: bannerView(nk, state, now) }));
  }
  if (!req.requestId) throw new Error('Missing requestId.');
  if (!bannerOpen(nk)) throw new Error('The Hero Banner is closed until the economy review approves it.');
  const count = Number(req.count) === 10 ? 10 : 1;
  const pay = req.pay === 'gems' ? 'gems' : 'scroll';
  const c = currentBanner(now);
  if (req.bannerId && req.bannerId !== c.id) throw new Error('That banner has ended. Look at the new one first.');
  if (pay === 'scroll') {
    const have = (state.inventory || {})['item_banner_scroll'] || 0;
    if (have < count) throw new Error(`You need ${count} Banner Scroll${count > 1 ? 's' : ''}; you have ${have}.`);
    addItems(state, { item_banner_scroll: -count });
  } else {
    const price = count === 10 ? BANNER_TEN_GEMS : BANNER_GEMS;
    const e = econOf(state);
    if (e.debt > 0) throw new Error(`A refunded purchase left ${e.debt} Gems owing. Gem draws reopen once it is repaid.`);
    if (state.resources.gems < price) throw new Error(`You need ${price} Gems (you have ${state.resources.gems}).`);
    state.resources.gems -= price;
    econLog(state, 'gems', -price, `banner:${c.id}`, now);
  }
  const b = bannerOf(state);
  const draws: BannerDraw[] = [];
  const grant: { [id: string]: number } = {};
  for (let i = 0; i < count; i++) {
    const roll = rollTier(b);
    let heroId = c.featured;
    let shards = BANNER_LEGENDARY_SHARDS;
    if (roll.tier === 'epic') { const p = poolOf('epic'); heroId = p[Math.floor(Math.random() * p.length)]; shards = BANNER_EPIC_SHARDS; }
    if (roll.tier === 'rare') { const p = poolOf('rare'); heroId = p[Math.floor(Math.random() * p.length)]; shards = BANNER_RARE_SHARDS; }
    b.seq += 1;
    b.total += 1;
    if (roll.tier === 'legendary') { b.pity = 0; b.legendaries += 1; } else b.pity += 1;
    const d: BannerDraw = { n: b.seq, at: now, bannerId: c.id, tier: roll.tier, heroId: heroId, shards: shards, pity: roll.pity };
    draws.push(d);
    grant[shardKey(heroId)] = (grant[shardKey(heroId)] || 0) + shards;
  }
  addItems(state, grant);
  b.history = draws.slice().reverse().concat(b.history).slice(0, BANNER_HISTORY_KEEP);
  (state as any).banner = b;
  const result = { draws: draws.map((d) => shallowWith(d, { heroName: heroDef(d.heroId) ? heroDef(d.heroId)!.name : d.heroId })), paid: pay, count: count };
  logRequest(state, req.requestId, 'banner_draw', result);
  saveKingdom(nk, state.userId, state);
  return respond(state, shallowWith(result, { banner: bannerView(nk, state, now) }));
};

// Dev only: set the pity counter (to test the guarantee) or clear the banner record.
const rpcDevBanner: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const b = req.reset ? bannerOf({} as KingdomState) : bannerOf(state);
  if (req.pity !== undefined) b.pity = Math.max(0, Math.min(BANNER_PITY - 1, Math.floor(Number(req.pity))));
  (state as any).banner = b;
  if (req.scrolls) addItems(state, { item_banner_scroll: Math.floor(Number(req.scrolls)) });
  saveKingdom(nk, state.userId, state);
  return respond(state, { banner: bannerView(nk, state, nowSeconds()) });
};
