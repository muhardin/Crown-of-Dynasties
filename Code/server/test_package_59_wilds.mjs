// Package 59: the wilds (wilds.ts): Kingdom Biomes, tribe warbands and tribe bidding in a Tri-Realm War,
// and the Behemoth Lairs with a summon in the Throne War. Run against a local Nakama started with
// COD_DEV_TOOLS=true. The suite turns the GM switches `biomes`, `mercenaries` and `behemoths` on and puts
// the switches back at the end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid, randTag } from './e2e_lib.mjs';
import { signIn, newPlayer, retrying } from './test_milestone_c_guilds.mjs';

void callRpc;
const pass = (msg) => console.log(`[PASS] [59] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => retrying((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const front = async (p, kind) => (await call(p, 'front_view', { kind })).front;

const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 59 (Biomes, tribe warbands, Behemoth Lairs) ===');
  const [A, B, C, P, Q, L, M, GM] = await Promise.all([
    player('w59a', 'indonesia'), player('w59b', 'malaysia'), player('w59c', 'china'), player('w59p', 'japan'),
    player('w59q', 'germany'), player('w59l', 'indonesia'), player('w59m', 'malaysia'), player('w59gm', 'japan')]);
  await call(GM, 'dev_make_moderator', {});
  const before = (await call(GM, 'gm_expansion', {})).flags;
  const setFlags = (on, why) => call(GM, 'gm_expansion', { flags: Object.assign({}, before, { biomes: on, mercenaries: on, behemoths: on }), reason: `package 59 suite: ${why}` });
  try {
    for (const m of ['tri_realm']) await call(GM, 'gm_war_mode_abort', { mode: m, reason: 'Suite reset before the run' }).catch(() => {});

    // --- Switches off: nothing changes.
    await setFlags(false, 'off');
    assert.equal((await call(P, 'field_view', {})).field.biome, null);
    assert.equal((await call(P, 'tribe_alliance', {})).alliance.on, false);
    await refuse(P, 'tribe_alliance', { requestId: rid(), hire: 'tribe_0' }, /open later/);
    assert.equal((await call(P, 'behemoth', {})).behemoth.on, false);
    assert.equal((await call(P, 'map_view', {})).lairs.length, 0);
    pass('with the switches off there is no biome, no warband and no Behemoth');
    await setFlags(true, 'on');

    // --- Biomes: one per Kingdom by its number, changing the weather mix and travel.
    assert.equal(mod.biomeIdOf(1), 'archipelago');
    assert.equal(mod.biomeIdOf(2), 'highland');
    assert.equal(mod.biomeIdOf(3), 'frontier');
    const doc = (biome) => ({ horns: [], outposts: {}, lures: [], boss: null, flares: [], shrines: {}, bridges: {}, harbours: {}, lanterns: {}, fireworks: [], biome });
    const mix = (biome) => {
      const n = { clear: 0, fog: 0, monsoon: 0 };
      for (let t = 0; t < 40; t++) for (let x = 50; x < 600; x += 100) for (let y = 50; y < 600; y += 100) n[mod.weatherAt(doc(biome), 7, { x, y }, t * 7200)] += 1;
      return n;
    };
    const plain = mix(''), arch = mix('archipelago'), high = mix('highland'), fron = mix('frontier');
    assert.equal(fron.monsoon, 0, 'no monsoon in the Frontier Oasis');
    assert.ok(arch.monsoon > plain.monsoon * 1.5, `Archipelago monsoon ${arch.monsoon} vs ${plain.monsoon}`);
    assert.ok(high.fog > plain.fog * 1.5 && high.monsoon < plain.monsoon, `Highland fog ${high.fog} vs ${plain.fog}`);
    const st = { userId: 'x', guildId: '', troops: {} };
    const land = [{ x: 120, y: 120 }, { x: 140, y: 120 }];
    const f0 = mod.marchTactics(doc(''), 7, st, land, 0);
    const fH = mod.marchTactics(doc('highland'), 7, st, land, 0);
    const fF = mod.marchTactics(doc('frontier'), 7, st, land, 0);
    assert.ok(Math.abs(fH.factor / f0.factor - 1.1) < 1e-9 && fH.notes.some((n) => /Highland snow passes/.test(n)), JSON.stringify(fH));
    assert.ok(Math.abs(fF.factor / f0.factor - 0.9) < 1e-9 && fF.notes.some((n) => /frontier valleys/.test(n)), JSON.stringify(fF));
    const realmP = mod.realmOfState(await kingdom(P));
    const fv = (await call(P, 'field_view', {})).field.biome;
    assert.equal(fv.id, mod.biomeIdOf(realmP));
    assert.ok(fv.rules.length === 2);
    pass(`biomes: Archipelago monsoon ${arch.monsoon} (normal ${plain.monsoon}), Highland fog ${high.fog} (${plain.fog}), Frontier no monsoon; land marches ×1.1 / ×0.9; Kingdom ${realmP} is ${fv.name}`);

    // --- Tribe warbands: find a tribe, hire its warband, it joins the next attack.
    await call(P, 'dev_grant', { gold: 40000, food: 5000, troops: 6000 });
    const tribes = (await call(P, 'dev_tactics', { revealTribes: true })).tribes;
    await refuse(P, 'tribe_alliance', { requestId: rid(), hire: tribes[0].id }, /not found that tribe/);
    await call(P, 'tribe_scout', { requestId: rid(), x: tribes[0].x, y: tribes[0].y });
    let al = (await call(P, 'tribe_alliance', {})).alliance;
    assert.equal(al.tribes.length, 1);
    const gold0 = (await kingdom(P)).resources.gold;
    const hired = await call(P, 'tribe_alliance', { requestId: rid(), hire: tribes[0].id });
    assert.equal(hired.kingdom.resources.gold, gold0 - 15000);
    const level = hired.kingdom.buildings.castle.level;
    assert.equal(hired.hired.power, level * 600);
    assert.match(hired.hired.name, /warband/);
    await refuse(P, 'tribe_alliance', { requestId: rid(), hire: tribes[0].id }, /today already/);
    await call(Q, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });
    const d1 = await call(P, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: Q.userId, troops: { infantry: 1000, ranged: 0, cavalry: 0 }, dropProtection: true });
    assert.equal(d1.march.squad.power, level * 600);
    const d2 = await call(P, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: Q.userId, troops: { infantry: 1000, ranged: 0, cavalry: 0 }, dropProtection: true });
    assert.equal(d2.march.squad, undefined, 'the warband joins one attack');
    assert.equal(d1.march.power - d2.march.power, level * 600);
    al = (await call(P, 'tribe_alliance', {})).alliance;
    assert.equal(al.squad, null);
    assert.equal(al.hiredToday, true);
    pass(`tribe warbands: the ${hired.hired.name} cost 15,000 Gold and added ${level * 600} power to one attack, once a day`);

    // --- Tribe bidding in a Tri-Realm War: last place counts double, the top bidder strikes +10%.
    const ra = 5900000 + Math.floor(Math.random() * 1e5) * 10, rb = ra + 3, rc = ra + 6;
    await call(A, 'dev_front', { realm: ra });
    await call(B, 'dev_front', { realm: rb });
    await call(C, 'dev_front', { realm: rc });
    for (const p of [A, B, C]) await call(p, 'dev_grant', { troops: 8000, gold: 60000 });
    await call(GM, 'gm_war_mode_start', { mode: 'tri_realm', realms: [ra, rb, rc], registerSec: 60, battleSec: 1800, travelSec: 0 });
    for (const p of [A, B, C]) await call(p, 'front_register', { kind: 'tri_realm' });
    await call(GM, 'dev_front', { kind: 'tri_realm', shift: 61 });
    await call(A, 'front_send', { kind: 'tri_realm', fortId: 'fort_crown', troops: { infantry: 2000 } });
    await call(GM, 'dev_front', { kind: 'tri_realm', shift: 120 });
    let fr = await front(B, 'tri_realm');
    assert.ok(fr.tribes, 'the War Front shows the tribes');
    await refuse(B, 'front_tribe_bid', { kind: 'tri_realm', requestId: rid(), gold: 10 }, /Bid between/);
    const bidReq = rid();
    const bA = await call(A, 'front_tribe_bid', { kind: 'tri_realm', requestId: rid(), gold: 20000 });
    assert.equal(bA.counted, 20000, 'the leading Kingdom counts once');
    fr = await front(B, 'tri_realm');
    assert.equal(fr.tribes.last, '', 'two Kingdoms share last place: nobody bids double');
    const bB = await call(B, 'front_tribe_bid', { kind: 'tri_realm', requestId: bidReq, gold: 12000 });
    const again = await call(B, 'front_tribe_bid', { kind: 'tri_realm', requestId: bidReq, gold: 12000 });
    assert.equal(again.already, true, 'a retried bid counts once');
    fr = await front(C, 'tri_realm');
    const sideB = fr.tribes.bids.find((x) => x.bid === bB.counted);
    assert.ok(sideB);
    // B and C have no points: there is no single last place, so B's bid counts once and A leads.
    assert.equal(bB.doubled, false);
    assert.equal(fr.tribes.holder, fr.sides.find((s) => s.score > 0).name, 'the top bidder holds the tribes');
    const bC = await call(C, 'front_tribe_bid', { kind: 'tri_realm', requestId: rid(), gold: 1000 });
    assert.equal(bC.counted, 1000);
    // B now takes a point lead over C by holding a fort: C is last and its Gold counts double.
    await call(B, 'front_send', { kind: 'tri_realm', fortId: 'fort_north', troops: { infantry: 2000 } });
    await call(GM, 'dev_front', { kind: 'tri_realm', shift: 120 });
    const bC2 = await call(C, 'front_tribe_bid', { kind: 'tri_realm', requestId: rid(), gold: 15000 });
    assert.equal(bC2.doubled, true, 'the Kingdom in last place bids double');
    assert.equal(bC2.counted, 30000);
    fr = await front(C, 'tri_realm');
    const mineC = fr.sides.find((s) => s.mine);
    assert.equal(fr.tribes.holder, mineC.name, 'the comeback bid wins the tribes');
    assert.ok(fr.log.some((l) => /The tribes now fight for/.test(l.text)));
    // The tribes' side strikes with +10%.
    const evStub = { sides: [{ id: 'realm_1' }, { id: 'realm_2' }, { id: 'realm_3' }], tribeBids: { realm_1: 5, realm_2: 9 } };
    assert.equal(mod.tribeHolder(evStub), 'realm_2');
    pass(`tribe bidding: ${fr.tribes.bids.map((b) => `${b.side} ${b.bid}`).join(', ')}; last place counts double; ${fr.tribes.holder} holds the tribes (+10% fort strikes)`);
    await call(GM, 'gm_war_mode_abort', { mode: 'tri_realm', reason: 'package 59 suite done' }).catch(() => {});

    // --- Behemoth Lairs: a 30-minute hunt, tamed only with 10 hunters, a reward, a summon in the Throne War.
    await Promise.all([L, M].map((p) => call(p, 'dev_grant', { gold: 2000, troops: 6000 })));
    const g = (await call(L, 'guild_create', { name: `Lair ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' })).created;
    await call(M, 'guild_join', { guildId: g.id });
    const mv = await call(L, 'map_view', {});
    assert.deepEqual(mv.lairs.map((x) => x.id), ['leviathan', 'volcanic_garuda']);
    await refuse(M, 'behemoth', { requestId: rid(), call: 'leviathan' }, /permission|cannot|officer|Only/i);
    await refuse(L, 'behemoth', { requestId: rid(), attack: 'leviathan', troops: { infantry: 100 } }, /No hunt is on/);
    const called = await call(L, 'behemoth', { requestId: rid(), call: 'leviathan' });
    let lv = called.behemoth.lairs.find((x) => x.id === 'leviathan');
    assert.ok(lv.huntUntil > 0 && lv.hp === lv.maxHp && lv.hp === 6000000);
    await refuse(L, 'behemoth', { requestId: rid(), call: 'leviathan' }, /already on/);
    await call(L, 'dev_behemoth', { lairId: 'leviathan', hp: 500 });
    const s1 = await call(M, 'behemoth', { requestId: rid(), attack: 'leviathan', troops: { infantry: 1000 } });
    assert.equal(s1.tamed, false);
    assert.match(s1.note, /holds on at the last breath: 1 of 10 hunters/);
    lv = s1.behemoth.lairs.find((x) => x.id === 'leviathan');
    assert.equal(lv.hp, 1);
    await call(L, 'dev_behemoth', { lairId: 'leviathan', addHunters: 9 });
    const s2 = await call(M, 'behemoth', { requestId: rid(), attack: 'leviathan', troops: { infantry: 1000 } });
    assert.equal(s2.tamed, true, JSON.stringify(s2));
    await refuse(M, 'behemoth', { requestId: rid(), attack: 'leviathan', troops: { infantry: 100 } }, /already tamed/);
    lv = s2.behemoth.lairs.find((x) => x.id === 'leviathan');
    assert.equal(lv.tamed, true);
    assert.match(lv.reward, /20,000 Gold and 30 Gems/);
    const gems0 = (await kingdom(M)).resources.gems;
    const cl = await call(M, 'behemoth', { requestId: rid(), claim: 'leviathan' });
    assert.equal(cl.kingdom.resources.gems, gems0 + 30);
    await refuse(M, 'behemoth', { requestId: rid(), claim: 'leviathan' }, /claimed this reward already/);
    await refuse(L, 'behemoth', { requestId: rid(), claim: 'leviathan' }, /did not hunt/);
    await refuse(L, 'behemoth', { requestId: rid(), call: 'leviathan' }, /Summon it in a Throne War first/);
    pass('Behemoth Lairs: an officer calls a 30-minute hunt; one hunter leaves the Leviathan at 1 HP; with 10 hunters it is tamed; hunters claim 20,000 Gold and 30 Gems once');

    // A hunt that runs out starts over from full health.
    await call(L, 'behemoth', { requestId: rid(), call: 'volcanic_garuda' });
    await call(L, 'dev_behemoth', { lairId: 'volcanic_garuda', hp: 900, endHunt: true });
    const gv = (await call(L, 'behemoth', {})).behemoth.lairs.find((x) => x.id === 'volcanic_garuda');
    assert.equal(gv.hp, gv.maxHp);
    assert.equal(gv.huntUntil, 0);
    pass('a hunt that runs out resets the Volcanic Garuda to full health');

    // Summon in the Throne War.
    const O = await player('w59o', 'china');
    await call(O, 'dev_grant', { gold: 2000, troops: 400 });
    await call(O, 'guild_create', { name: `Rival ${Date.now().toString(36)}`, tag: randTag(), joinPolicy: 'open' });
    await call(L, 'dev_throne_schedule', { startIn: 600, duration: 600, travelSec: 10 });
    await call(L, 'throne_register', { requestId: rid() });
    await call(O, 'throne_register', { requestId: rid() });
    await refuse(L, 'behemoth_summon', { requestId: rid(), lairId: 'leviathan' }, /while the Throne War battle is on/);
    await call(L, 'dev_throne_advance', { seconds: 600 });
    await refuse(L, 'behemoth_summon', { requestId: rid(), lairId: 'volcanic_garuda' }, /no tamed Volcanic Garuda/);
    const score0 = (await call(L, 'event_hub', {})).war.guilds.find((x) => x.guildId === g.id).score;
    const sm = await call(L, 'behemoth_summon', { requestId: rid(), lairId: 'leviathan' });
    assert.match(sm.text, /Tidal Surge/);
    const score1 = sm.war.guilds.find((x) => x.guildId === g.id).score;
    assert.ok(score1 - score0 >= 600 && score1 - score0 < 620, `${score0} -> ${score1}`);
    assert.ok(sm.war.log.some((l) => /summoned the Leviathan/.test(l.text)));
    await refuse(L, 'behemoth_summon', { requestId: rid(), lairId: 'leviathan' }, /no tamed Leviathan|summoned a Behemoth in this war/);
    const after = (await call(L, 'behemoth', {})).behemoth.lairs.find((x) => x.id === 'leviathan');
    assert.equal(after.tamed, false, 'the summon uses the tamed beast');
    pass(`the tamed Leviathan, summoned in the Throne War, gave +${score1 - score0} points once`);
    await call(L, 'dev_throne_schedule', { startIn: 86400, duration: 600 }).catch(() => {});
  } finally {
    await call(GM, 'gm_expansion', { flags: before, reason: 'package 59 suite cleanup' });
  }
  console.log(`=== ALL PACKAGE 59 CHECKS PASSED in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
