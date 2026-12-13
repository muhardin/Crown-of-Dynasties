// Package 45, second item set: Timekeeper's Hourglass (#19), Signal Flare (#22), Guild Muster
// Notice (#37) and Wonder Chronicle Seal (#40). Resets the Kingdom's map tactics at the end.
import assert from 'node:assert/strict';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [45b] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const use = (p, itemId, extra = {}) => call(p, 'item_use', { requestId: rid(), itemId, ...extra });

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 45b (signature items, second set) ===');
  const [A, B, C] = await Promise.all([player('p45ba', 'indonesia'), player('p45bb', 'malaysia'), player('p45bc', 'japan')]);
  try {
    const cat = await call(A, 'signature_items', {});
    for (const id of ['item_timekeepers_hourglass', 'item_signal_flare', 'item_guild_muster_notice', 'item_chronicle_seal']) {
      assert.ok(cat.items.some((x) => x.itemId === id && x.enabled), id);
    }
    pass(`catalog: ${cat.enabled}/${cat.total} items enabled, including the four new ones`);

    // --- #19 Timekeeper's Hourglass pauses Anti-Scout and Battle Elixir, boosts_resume restarts them.
    await call(A, 'dev_grant', { items: { item_timekeepers_hourglass: 2, item_anti_scout_8h: 1, item_battle_elixir: 1 } });
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_timekeepers_hourglass' }, /No Anti-Scout or Battle Elixir/);
    await use(A, 'item_anti_scout_8h');
    await use(A, 'item_battle_elixir');
    const p = await use(A, 'item_timekeepers_hourglass');
    assert.match(p.used.effect, /Paused: .*anti scout.*battle elixir/);
    let k = (await call(A, 'get_kingdom', {})).kingdom;
    const now = Math.floor(Date.now() / 1000);
    assert.ok(k.activeBuffs.antiScoutUntil <= now + 1, 'anti-scout stopped');
    assert.ok(!(k.itemEffects && k.itemEffects.battle_elixir > now + 1), 'elixir stopped');
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_timekeepers_hourglass' }, /already paused/);
    const r = await call(A, 'boosts_resume', {});
    assert.deepEqual(r.resumed.sort(), ['anti scout', 'battle elixir']);
    k = r.kingdom;
    assert.ok(k.activeBuffs.antiScoutUntil > now + 7 * 3600, 'anti-scout back with ~8h');
    assert.ok(k.itemEffects.battle_elixir > now + 3000, 'elixir back with ~1h');
    await refuse(A, 'boosts_resume', {}, /No boosts are paused/);
    pass("Timekeeper's Hourglass: paused Anti-Scout and Battle Elixir, then resumed them with their time left");

    // --- #22 Signal Flare: Guild-only map marker, 1 hour, 3 per Guild.
    await call(A, 'dev_tactics', { reset: true });
    await call(A, 'dev_grant', { items: { item_signal_flare: 5, item_guild_muster_notice: 1 } });
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_signal_flare', x: 300, y: 300 }, /Join a Guild/);
    const tag = randTag();
    const g = (await call(A, 'guild_create', { name: `Flare Watch ${Date.now().toString(36)}`, tag, joinPolicy: 'open' })).created;
    await call(B, 'guild_join', { guildId: g.id });
    await refuse(A, 'item_use', { requestId: rid(), itemId: 'item_signal_flare', x: 900, y: 10 }, /Choose a spot/);
    for (let i = 0; i < 4; i++) await use(A, 'item_signal_flare', { x: 250 + i, y: 260, label: `Rally ${i}` });
    const me = (await call(B, 'get_kingdom', {})).kingdom.coords;
    const seen = (await call(B, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics.flares;
    assert.equal(seen.length, 3, JSON.stringify(seen));
    assert.ok(!seen.some((f) => f.x === 250), 'the oldest flare burned out');
    const other = (await call(C, 'map_view', { x: me.x, y: me.y, radius: 10 })).overlays.tactics.flares;
    assert.equal(other.length, 0, 'other players do not see the flares');
    pass(`Signal Flare: Guildmates see ${seen.length} flares (the 4th replaced the oldest), others see none`);

    // --- #37 Guild Muster Notice: mails members who have not answered an operation.
    const startAt = Math.floor(Date.now() / 1000) + 3600;
    const opId = (await call(A, 'guild_op_pin', { requestId: rid(), kind: 'defense', title: 'Hold the river', startAt, x: 300, y: 280, supplyGoal: 0 })).opId;
    await refuse(B, 'guild_muster', { requestId: rid(), opId }, /Leader and Officers/);
    await refuse(A, 'guild_muster', { requestId: rid(), opId: 'nope' }, /still scheduled/);
    const m = await call(A, 'guild_muster', { requestId: rid(), opId });
    assert.equal(m.result ? m.result.mustered : m.mustered, 1, JSON.stringify(m.result || m));
    const mail = (await call(B, 'mail_list', {})).mail;
    assert.ok(mail.some((x) => x.title === 'Muster: Hold the river'), 'B got the muster mail');
    await refuse(A, 'guild_muster', { requestId: rid(), opId }, /no Guild Muster Notice/);
    pass('Guild Muster Notice: the member who had not answered got a mail; members cannot send it');

    // --- #40 Wonder Chronicle Seal: a personal Chronicle entry.
    await call(C, 'dev_grant', { items: { item_chronicle_seal: 1 } });
    const s = await use(C, 'item_chronicle_seal');
    assert.match(s.used.effect, /Written in your Chronicle: .* sealed their deeds: Castle Lv\.\d+, Might/);
    const v = await call(C, 'signature_items', {});
    assert.equal(v.chronicle.length, 1);
    pass(`Wonder Chronicle Seal: "${v.chronicle[0].text}"`);
  } finally {
    await call(A, 'dev_tactics', { reset: true }).catch(() => {});
  }
  console.log(`=== package 45b passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error('[FAIL]', e); process.exit(1); });
