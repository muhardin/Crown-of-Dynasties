// Package 45, sixth item: Mentor Summon Token (#6). The hero borrowed from a Guildmate fights in one
// Daily Siege run.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, sleep, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45f] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45f (Mentor Summon Token) ===');
  const [L, B] = await Promise.all([player('p45fl', 'japan'), player('p45fb', 'germany')]);
  const cat = await call(B, 'signature_items', {});
  assert.ok(cat.items.some((x) => x.itemId === 'item_mentor_summon_token' && x.enabled));
  pass(`catalog: ${cat.enabled}/${cat.total} items enabled`);

  await call(B, 'dev_grant', { items: { item_mentor_summon_token: 1 } });
  await refuse(B, 'item_use', { requestId: rid(), itemId: 'item_mentor_summon_token' }, /With mentor/);
  await refuse(B, 'daily_siege_start', { mentor: true }, /Borrow a Guildmate/);

  let g;
  for (let i = 0; !g; i++) {
    try { g = (await call(L, 'guild_create', { name: `Mentor ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created; }
    catch (e) { if (i >= 5 || !/tag is taken/.test(String(e))) throw e; }
  }
  await call(B, 'guild_join', { guildId: g.id });
  const lead = (await call(L, 'get_kingdom', {})).kingdom.unlockedHeroes[0].heroId;
  await call(L, 'hero_lend', { action: 'offer', heroId: lead });
  await call(B, 'hero_lend', { action: 'borrow', lenderId: L.userId });
  const modes = (await call(B, 'siege_modes', {})).modes;
  assert.equal(modes.daily.mentorTokens, 1);
  assert.ok(modes.daily.mentorHero, 'the card names the borrowed hero');

  const st = await call(B, 'daily_siege_start', { mentor: true });
  assert.equal(st.config.heroes.length, 2);
  const mentor = st.config.heroes[1];
  assert.equal(mentor.heroId, lead);
  assert.equal(mentor.trial, true);
  assert.ok(!st.kingdom.inventory || !st.kingdom.inventory.item_mentor_summon_token, 'the token is used');
  await sleep(st.config.minDurationSec * 1000 + 800);
  const fin = await call(B, 'daily_siege_finish', { requestId: rid(), sessionId: st.session.sessionId, outcome: 'victory', gateHp: Math.floor(st.config.gateMaxHp * 0.8), wavesCleared: st.config.waves.length, bossDefeated: true, guardAlive: true });
  assert.equal(fin.victory, true);
  const again = await call(B, 'daily_siege_start', {});
  assert.equal(again.config.heroes.length, 1, 'one run only');
  await refuse(B, 'daily_siege_start', { mentor: true }, /no Mentor Summon Token/);
  pass(`Mentor Summon Token: ${mentor.name} (lent by a Guildmate) fought beside the castle's hero in one Daily Siege, then left`);
  console.log(`=== package 45f passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
