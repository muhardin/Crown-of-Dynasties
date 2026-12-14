// Package 44: Blitz Kingdoms, the Living Throne Room, and the roster toward 90 heroes / nine nations.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [44b] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc(p.blitz || (await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError(p.blitz || (await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const reason = 'automated test of package 44';

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 44b (Blitz, Throne Room, 90 heroes) ===');
  const [A, B, GM] = await Promise.all([player('p44a', 'germany'), player('p44b', 'japan'), player('p44gm', 'china')]);
  await call(GM, 'dev_make_moderator', {});
  const flagsBefore = (await call(GM, 'gm_expansion', {})).flags;
  try {
    // --- Blitz
    await refuse(A, 'gm_blitz', { start: true, reason }, /GM|moderator|allowed/i);
    if ((await call(GM, 'gm_blitz', {})).live) await call(GM, 'gm_blitz', { end: true, reason });
    await refuse(A, 'blitz_enter', {}, /No Blitz Kingdom is open/);
    const season = (await call(GM, 'gm_blitz', { start: true, reason })).season;
    assert.equal(season.endAt - season.startAt, 7 * 86400);
    await refuse(GM, 'gm_blitz', { start: true, reason }, /still open/);
    await call(A, 'dev_set_building', { building: 'castle', level: 4 });
    await refuse(A, 'blitz_enter', {}, /Castle Lv\.5/);
    for (const p of [A, B]) await call(p, 'dev_set_building', { building: 'castle', level: 8 });
    await call(A, 'dev_grant', { gems: 5000, gold: 50000, troops: 3000 });
    const mainBefore = (await call(A, 'get_kingdom', {})).kingdom;
    const ea = await call(A, 'blitz_enter', {});
    const again = await call(A, 'blitz_enter', {});
    assert.equal(again.season, ea.season);
    assert.ok(!JSON.stringify(ea).includes('blitz-'), 'the secret sign-in id never leaves the server');
    const eb = await call(B, 'blitz_enter', {});
    const a = { blitz: ea.token }; const b = { blitz: eb.token };
    const ka = (await call(a, 'get_kingdom', {})).kingdom;
    const ka2 = (await call({ blitz: again.token }, 'get_kingdom', {})).kingdom;
    const kb = (await call(b, 'get_kingdom', {})).kingdom;
    assert.notEqual(ka.userId, mainBefore.userId);
    assert.equal(ka.userId, ka2.userId, 'entering again opens the same castle');
    assert.equal(ka.realm, 9000 + season.n);
    assert.equal(ka.buildings.castle.level, 1);
    assert.deepEqual(ka.troops, kb.troops, 'everyone starts equal');
    assert.equal(ka.resources.gems, kb.resources.gems);
    assert.equal(ka.production.food, 5 * 5 * 3600);
    pass(`Season ${season.n}: both players start at Castle Lv.1 with the same kit in their own Kingdom, earning 5x`);

    // 5x timers and marches
    const up = await call(a, 'upgrade_building', { building: 'castle' });
    const q = (await call(a, 'get_kingdom', {})).kingdom;
    const t = q.timers && q.timers['construction:castle'];
    if (up && t) assert.equal(t.reducedSeconds, Math.max(1, Math.ceil((t.base * (100 - t.percent)) / 100 / 5)), JSON.stringify(t));
    assert.ok(up && t, 'the Castle upgrade started');
    const food = (await call(a, 'map_search', { kind: 'food' })).results[0];
    const troops = { infantry: 10, ranged: 0, cavalry: 0 };
    const p = await call(a, 'march_preview', { tileId: food.id, troops });
    const bm = await call(b, 'map_search', { kind: 'food' });
    assert.ok(bm.results.length > 0 && p.travelSec >= 1);
    await call(a, 'march_dispatch', { requestId: rid(), tileId: food.id, troops });
    pass(`Building takes ${t.reducedSeconds}s instead of ${t.base}s; the map and marches work at once (${p.travelSec}s)`);

    // Closed there
    await refuse(a, 'shop_purchase', { offerId: 'x', receipt: 'x' }, /not part of a Blitz/);
    await refuse(a, 'arena_view', {}, /not part of a Blitz/);
    await refuse(a, 'recovery_code_create', {}, /not part of a Blitz/);
    await refuse(a, 'blitz_enter', {}, /not part of a Blitz/);
    await refuse(a, 'blitz_claim', { requestId: rid(), season: season.n }, /not part of a Blitz/);
    const info = (await call(B, 'kingdom_info', {})).kingdoms;
    assert.ok(info.every((k) => k.realm < 9000), 'nobody can move a main castle there');
    const v = (await call(A, 'blitz_view', {})).blitz;
    assert.ok(v.live && v.joined && v.top.some((r) => r.mine), JSON.stringify(v));
    await refuse(A, 'blitz_claim', { requestId: rid(), season: season.n }, /when the season ends/);
    pass('The store, Arena, recovery codes and moving are closed in the Blitz Kingdom; the main castle sees the ranking');

    // The end
    await call(a, 'dev_grant', { troops: 600 });
    await call(a, 'dev_set_building', { building: 'farm', level: 5 });
    await call(a, 'get_kingdom', {});
    await call(GM, 'gm_blitz', { end: true, reason });
    await refuse(a, 'get_kingdom', {}, /has ended/);
    const due = (await call(A, 'blitz_view', {})).blitz.due.find((d) => d.season === season.n);
    assert.ok(due, 'a reward line is shown');
    if (due.reward) {
      const gems = (await call(A, 'get_kingdom', {})).kingdom.resources.gems;
      const id = rid();
      const c = await call(A, 'blitz_claim', { requestId: id, season: season.n });
      await call(A, 'blitz_claim', { requestId: id, season: season.n });
      assert.equal((await call(A, 'get_kingdom', {})).kingdom.resources.gems, gems + c.claimed.gems, 'paid once');
      await refuse(A, 'blitz_claim', { requestId: rid(), season: season.n }, /already claimed/);
    } else assert.fail(`no reward at ${due.might} Might`);
    const mainAfter = (await call(A, 'get_kingdom', {})).kingdom;
    assert.equal(mainAfter.buildings.castle.level, 8);
    assert.deepEqual(mainAfter.coords, mainBefore.coords);
    assert.deepEqual(mainAfter.troops, mainBefore.troops, 'the main castle was never touched');
    await refuse(A, 'blitz_enter', {}, /No Blitz Kingdom is open/);
    pass(`The season ended: rank ${due.rank} paid ${due.reward.gems} Gems once to the main castle, which was never touched`);

    // --- Throne Room
    let room = (await call(A, 'throne_room', {})).room;
    assert.equal(room.heroes.length, 1);
    await refuse(A, 'throne_room', { heroes: ['cn_lu_bu'] }, /heroes you own/);
    await refuse(A, 'throne_room', { relics: ['relic_jade_seal'] }, /relics you own/);
    room = (await call(A, 'throne_room', { heroes: ['de_siegfried'] })).room;
    assert.equal(room.heroes[0].id, 'de_siegfried');
    await refuse(B, 'throne_room', { userId: A.userId }, /Join a Guild/);
    const g = (await call(A, 'guild_create', { name: `Round Table ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
    await call(B, 'guild_join', { guildId: g.id });
    const visit = (await call(B, 'throne_room', { userId: A.userId })).room;
    assert.ok(!visit.mine && visit.canRespect && visit.allHeroes.length === 0);
    const r1 = await call(B, 'throne_respect', { userId: A.userId });
    assert.equal(r1.gold, 500);
    assert.equal(r1.room.respectsTotal, 1);
    await refuse(B, 'throne_respect', { userId: A.userId }, /already paid/);
    await refuse(GM, 'throne_room', { userId: A.userId }, /Guild/);
    pass('Throne Room: the owner arranges heroes and relics they own; a Guildmate visits and pays respects once a day');

    // --- 90 heroes and nine nations
    await call(GM, 'gm_expansion', { flags: { roster50: false, nations4: false }, reason });
    assert.equal((await call(A, 'hero_roster', {})).roster.total, 25);
    await refuse(A, 'tavern_exchange', { requestId: rid(), heroId: 'de_goetz', mode: 'merit' }, /Unknown hero/);
    const lone = await signIn(`dev-p44-th-${Date.now()}`);
    await expectRpcError(lone.token, 'choose_nation', { nation: 'thailand' }, /Invalid nation/);
    await call(GM, 'gm_expansion', { flags: { roster50: true, nations4: true }, reason });
    const ros = (await call(A, 'hero_roster', {})).roster;
    assert.equal(ros.total, 90);
    assert.equal(ros.nations.length, 9);
    assert.ok(ros.nations.every((n) => n.heroes.length === 10), ros.nations.map((n) => `${n.id}:${n.heroes.length}`).join(' '));
    const ids = ros.nations.flatMap((n) => n.heroes.map((h) => h.id));
    assert.equal(new Set(ids).size, 90);
    assert.equal(ros.nations.flatMap((n) => n.heroes).filter((h) => h.premium).length, 7, 'no new paid heroes');
    const listed = await call(A, 'list_heroes', {});
    assert.equal(listed.count, 90);
    for (const h of listed.heroes) assert.ok(h.lore.chapter3 && h.quote && h.skills.ultimateDesc && h.stats.hp > 1000, h.id);
    await call(A, 'dev_hero', { heroId: 'de_goetz', shards: 10 });
    await call(A, 'hero_recruit', { heroId: 'de_goetz' });
    await call(A, 'hero_assign', { heroId: 'de_goetz', slot: 'lead' });
    const run = await call(A, 'campaign_start', {});
    assert.equal(run.config.heroes[0].heroId, 'de_goetz');
    assert.equal(run.config.heroes[0].ultimate.name, 'Iron Fist');
    await call(GM, 'gm_expansion', { flags: { roster50: false }, reason });
    const kept = (await call(A, 'hero_roster', {})).roster;
    assert.ok(kept.nations.flatMap((n) => n.heroes).some((h) => h.id === 'de_goetz' && h.owned), 'a recruited hero stays when the switch is turned off');
    for (const n of ['thailand', 'vietnam', 'turkey', 'britain']) {
      const p4 = await signIn(`dev-p44-${n}-${Date.now()}`);
      const k = await callRpc(p4.token, 'choose_nation', { nation: n, castleName: `Keep ${randTag()}` });
      assert.equal(k.kingdom.unlockedHeroes.length, 1, n);
      const s = await callRpc(p4.token, 'siege_start', {});
      assert.equal(s.config.heroes[0].heroId, k.kingdom.unlockedHeroes[0].heroId);
    }
    pass('90 heroes in nine nations behind the GM switches; a new hero leads a campaign battle; all four new nations can start');
  } finally {
    await call(GM, 'gm_expansion', { flags: flagsBefore, reason }).catch(() => {});
    if ((await call(GM, 'gm_blitz', {})).live) await call(GM, 'gm_blitz', { end: true, reason });
  }
  console.log(`=== package 44b passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
