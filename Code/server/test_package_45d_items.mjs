// Package 45, fourth item set: KvK Revival Scroll (#5), Soul Link Stone (#10), Mercenary Contract
// (#31) and Heritage Dossier (#39). Resets map tactics (the world boss) at the end.
import assert from 'node:assert/strict';
import { authDevice, callRpc, expectRpcError, rid, sleep, completeOpening } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45d] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const use = (p, itemId, extra = {}) => call(p, 'item_use', { requestId: rid(), itemId, ...extra });

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45d (Revival Scroll, Soul Link Stone, Mercenary Contract, Heritage Dossier) ===');
  const [A, D1, D2] = await Promise.all([player('p45da', 'indonesia'), player('p45dd', 'japan'), player('p45de', 'china')]);
  try {
    const cat = await call(A, 'signature_items', {});
    for (const id of ['item_kvk_revival_scroll', 'item_soul_link_stone', 'item_mercenary_contract', 'item_heritage_dossier']) assert.ok(cat.items.some((x) => x.itemId === id && x.enabled), id);
    pass(`catalog: ${cat.enabled}/${cat.total} items enabled`);

    // --- #5 KvK Revival Scroll: the next clash revives 100% (20 of 20), then back to 85%.
    await call(A, 'dev_grant', { troops: 200, items: { item_kvk_revival_scroll: 2 } });
    await use(A, 'item_kvk_revival_scroll');
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_kvk_revival_scroll' }, /already waiting/);
    const c1 = await call(A, 'kvk_battle_clash', {});
    assert.equal(c1.sentToRevivalPool, 20);
    const c2 = await call(A, 'kvk_battle_clash', {});
    assert.equal(c2.sentToRevivalPool, 17);
    await call(A, 'revive_kvk_troops', {});
    pass('KvK Revival Scroll: one clash revived 20/20, the next 17/20 (85%)');

    // --- #10 Soul Link Stone: the lead hero strikes at the level of the highest hero.
    await call(A, 'dev_tactics', { reset: true });
    await call(A, 'dev_hero', { heroId: 'id_raden_wijaya', shards: 10 });
    await call(A, 'hero_recruit', { heroId: 'id_raden_wijaya' });
    await call(A, 'dev_hero', { heroId: 'id_raden_wijaya', level: 40 }); // not the lead hero
    const troops = { infantry: 100, ranged: 0, cavalry: 0 };
    const before = (await call(A, 'world_boss', { requestId: rid(), troops })).result.damage;
    await call(A, 'dev_grant', { items: { item_soul_link_stone: 1 }, troops: 100 });
    await use(A, 'item_soul_link_stone');
    const after = (await call(A, 'world_boss', { requestId: rid(), troops })).result.damage;
    assert.ok(after > before, `${after} vs ${before}`);
    pass(`Soul Link Stone: the same 100 Infantry hit the world boss for ${before.toLocaleString()} before and ${after.toLocaleString()} with the stone`);

    // --- #31 Mercenary Contract: 1,000 hired Infantry add to the garrison's power.
    for (const p of [A, D1, D2]) await call(p, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    await call(D1, 'dev_grant', { items: { item_mercenary_contract: 1 } });
    await use(D1, 'item_mercenary_contract');
    await call(A, 'dev_grant', { troops: 2000 });
    const garrisonOf = async (D, castle) => {
      await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 300, ranged: 0, cavalry: 0 }, dropProtection: true });
      await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
      let rep;
      for (let i = 0; i < 20 && !rep; i++) { // the battle resolves on the next read of either castle
        try {
          await call(D, 'get_kingdom', {});
          rep = (await call(A, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'attack' && r.factors && r.factors.targetName === castle);
        } catch (e) {
          if (!/another request/.test(e.message)) throw e; // the background settler saved it first: read again, as the client does
        }
        if (!rep) await sleep(500);
      }
      assert.ok(rep, `no report against ${castle}`);
      return Number(/garrison (\d+)/.exec(rep.lines[0])[1]);
    };
    const g1 = await garrisonOf(D1, 'JAPAN Citadel');
    const g2 = await garrisonOf(D2, 'CHINA Citadel');
    assert.ok(g1 > g2, `${g1} vs ${g2}`);
    const t1 = (await call(D1, 'get_kingdom', {})).kingdom.troops.infantry;
    assert.ok(t1 < 1000 + 10, 'the mercenaries never join the castle troops');
    pass(`Mercenary Contract: garrison power ${g1.toLocaleString()} with mercenaries vs ${g2.toLocaleString()} without`);

    // --- #39 Heritage Dossier: opens the Chapter 1 dossier for a player who cleared without it.
    const deviceId = `p45dh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const auth = await authDevice(deviceId);
    await callRpc(auth.token, 'choose_nation', { nation: 'malaysia' });
    await completeOpening(auth.token);
    await callRpc(auth.token, 'practice_complete', {});
    const H = await signIn(deviceId);
    await call(H, 'dev_grant', { items: { item_heritage_dossier: 1 } });
    await refuse(H, 'item_use', { requestId: rid(), itemId: 'item_heritage_dossier' }, /Clear your Nation's Chapter 1 stage first/);
    const st = await call(H, 'campaign_start', {});
    await sleep(st.config.minDurationSec * 1000 + 1200);
    const fin = await call(H, 'campaign_finish', { requestId: rid(), sessionId: st.session.sessionId, outcome: 'victory', gateHp: st.config.gateMaxHp > 0 ? Math.floor(st.config.gateMaxHp / 2) : 0, wavesCleared: st.config.waves.length, bossDefeated: true, requiredAllyAlive: true, guardAlive: false });
    assert.equal(fin.rewards.heritageDossier, false);
    const u = await use(H, 'item_heritage_dossier');
    assert.match(u.used.effect, /Heritage Dossier is open/);
    assert.ok(u.kingdom.ftue.heritageDossiers.includes(st.config.battleId));
    await call(A, 'dev_grant', { items: { item_heritage_dossier: 1 } });
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_heritage_dossier' }, /already hold/);
    pass('Heritage Dossier: refused before the stage is cleared and when already held; opens the dossier otherwise');
  } finally {
    await call(A, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== package 45d passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
