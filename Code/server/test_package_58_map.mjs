// Package 58: a living map (map_life.ts): burning castles with shield timers, the hero and flag over
// marches, Guild territory in the Leader's nation colours, the territory timelapse in the Chronicle,
// the live clash HUD and the King's statue. Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [58] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => retrying((await fresh(p)).token, rpc, payload);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;

const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 58 (a living map) ===');
  const [L, M, N, P, Q, GM] = await Promise.all([player('m58l', 'indonesia'), player('m58m', 'japan'), player('m58n', 'china'), player('m58p', 'malaysia'), player('m58q', 'germany'), player('m58gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  const realm = 6000000 + Math.floor(Math.random() * 1e5) * 10;
  try {
    await call(GM, 'gm_expansion', { flags: Object.assign({}, before, { territory: false }), reason: 'package 58 suite: territory off' });
    for (const p of [L, M, N, P, Q]) await call(p, 'dev_front', { realm });

    // --- Guild territory in the Leader's nation colours.
    const g = (await call(L, 'guild_create', { name: `Border ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
    await call(M, 'guild_join', { guildId: g.id });
    const g2 = (await call(N, 'guild_create', { name: `Lone ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
    const mv0 = await call(L, 'map_view', {});
    const w = mv0.map.wonder;
    const cell = { x: Math.floor((w.x + 230) / 50) * 50, y: Math.floor(w.y / 50) * 50 };
    const at = (dx, dy) => ({ x: cell.x + 14 + dx, y: cell.y + 14 + dy });
    const pl = (await call(L, 'dev_territory', { placeAt: at(0, 0) })).coords;
    const pm = (await call(M, 'dev_territory', { placeAt: at(12, 12) })).coords;
    const pn = (await call(N, 'dev_territory', { placeAt: at(24, 0) })).coords;
    for (const c of [pl, pm, pn]) assert.deepEqual([Math.floor(c.x / 50) * 50, Math.floor(c.y / 50) * 50], [cell.x, cell.y], `castle ${JSON.stringify(c)} in cell ${JSON.stringify(cell)}`);
    const t = await call(L, 'dev_territory', { recompute: true });
    const mine = t.cells.find((c) => c.x === cell.x && c.y === cell.y);
    assert.ok(mine, JSON.stringify(t.cells));
    assert.equal(mine.tag, g.tag);
    assert.equal(mine.nation, 'indonesia', 'the Leader\'s nation, not the member\'s (Japan)');
    assert.equal(mine.castles, 2);
    assert.ok(!t.cells.some((c) => c.tag === g2.tag), 'a lone castle makes no territory');
    let mv = await call(M, 'map_view', { x: pm.x, y: pm.y, radius: 40 });
    const seen = mv.territory.cells.find((c) => c.x === cell.x && c.y === cell.y);
    assert.ok(seen && seen.mine === true && seen.nation === 'indonesia' && mv.territory.size === 50);
    assert.equal((await call(N, 'map_view', { x: pn.x, y: pn.y, radius: 40 })).territory.cells.find((c) => c.x === cell.x && c.y === cell.y).mine, false);
    assert.equal(mv.territory.bonus, '', 'no defense bonus with the switch off');
    pass(`[${g.tag}] holds the 50×50 area at ${cell.x},${cell.y} with 2 castles, in Indonesia colours (its Leader's nation); a lone Guild castle makes none`);

    // --- Territory defense with the GM switch.
    let mk = await kingdom(M);
    assert.ok(!mk.territory, 'switch off');
    await call(GM, 'gm_expansion', { flags: Object.assign({}, before, { territory: true }), reason: 'package 58 suite: territory on' });
    mk = await kingdom(M);
    assert.equal(mk.territory && mk.territory.pct, 5);
    assert.equal((await kingdom(N)).territory, null, 'outside its own Guild\'s territory');
    const dk = Object.assign({}, mk, { expansionFlags: { territory: true } });
    const inside = mod.defensePower(dk, []).garrison;
    const outside = mod.defensePower(Object.assign({}, dk, { territory: null }), []).garrison;
    assert.ok(inside > outside && inside / outside <= 1.06, `${outside} -> ${inside}`);
    mv = await call(M, 'map_view', { x: pm.x, y: pm.y, radius: 40 });
    assert.match(mv.territory.bonus, /\+5%/);
    pass(`with the territory switch a castle inside its Guild's territory defends with +5% (${outside} → ${inside})`);

    // --- Territory timelapse in the Chronicle: one frame a day.
    let ch = (await call(L, 'chronicle_view', {})).chronicle;
    assert.equal(ch.timelapse.size, 50);
    assert.ok(ch.timelapse.frames.length >= 1);
    await call(L, 'dev_territory', { shiftDays: 1 });
    ch = (await call(L, 'chronicle_view', {})).chronicle;
    assert.equal(ch.timelapse.frames.length, 2, 'yesterday\'s frame and today\'s');
    assert.ok(ch.timelapse.frames[0].day < ch.timelapse.frames[1].day);
    assert.ok(ch.timelapse.frames[1].cells.some((c) => c.tag === g.tag && c.nation === 'indonesia'));
    pass('the Chronicle carries one territory frame a day for the timelapse');

    // --- The King's statue.
    await call(L, 'dev_royal', { kingId: L.userId });
    mv = await call(M, 'map_view', { x: pl.x, y: pl.y, radius: 20 });
    assert.equal(mv.castles.find((c) => c.ownerUserId === L.userId).statue, 'king');
    assert.equal(mv.castles.find((c) => c.ownerUserId === M.userId).statue, '');
    pass('the reigning King\'s castle carries a statue on the map');

    // --- A castle attack: hero over the march, then smoke, a shield timer and a live clash.
    await call(P, 'dev_grant', { troops: 6000 });
    await call(Q, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    const qk = await kingdom(Q);
    await call(P, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: Q.userId, troops: { infantry: 5000, ranged: 0, cavalry: 0 }, dropProtection: true });
    mv = await call(P, 'map_view', {});
    const line = mv.marches.find((m) => m.kind === 'attack');
    assert.ok(line, 'the attack is on the map');
    assert.equal(typeof line.heroId, 'string');
    assert.equal(line.nation, 'malaysia');
    await call(P, 'dev_pvp_arrive', { targetUserId: Q.userId });
    await call(Q, 'pvp_status', {});
    mv = await call(P, 'map_view', { x: qk.coords.x, y: qk.coords.y, radius: 20 });
    const qc = mv.castles.find((c) => c.ownerUserId === Q.userId);
    const nowS = Math.floor(Date.now() / 1000);
    assert.ok(qc.burningUntil > nowS + 3500 && qc.burningUntil <= nowS + 3605, `burning ${qc.burningUntil}`);
    assert.ok(qc.shieldUntil > nowS + 3600, 'the post-defeat protection shows as a timer');
    const clash = mv.clashes.find((c) => c.x === qk.coords.x && c.y === qk.coords.y);
    assert.ok(clash, JSON.stringify(mv.clashes));
    assert.equal(clash.winner, 'attacker');
    assert.ok(clash.attackPower > 0 && clash.defensePower >= 0 && clash.attackerLossPercent > 0 && clash.defenderLossPercent > 0);
    assert.equal(clash.attackerNation, 'malaysia');
    assert.equal(clash.defenderNation, 'germany');
    pass(`the attack showed its hero and flag; the fallen castle smokes for an hour with its shield timer; the live clash shows ${clash.attackPower} vs ${clash.defensePower}`);
  } finally {
    await call(L, 'dev_royal', { clear: true }).catch(() => {});
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 58 suite cleanup' });
  }
  console.log(`=== package 58 passed in ${((Date.now() - started) / 1000).toFixed(1)}s ===`);
}

main().catch((e) => { console.error(e); process.exit(1); });
