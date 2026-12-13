// Full End-to-End (E2E) test suite for Crown of Dynasties Nakama Server (All 24 RPCs)
// Run with: node test_e2e.mjs

import assert from 'node:assert/strict';

import { BASE_URL, authDevice, callRpc, completeOpening, randTag } from './e2e_lib.mjs';

async function main() {
  const runId = Date.now();
  console.log('=== Crown of Dynasties Full E2E Test Suite (24 RPCs) ===');

  // 1. Healthcheck
  const hc = await fetch(`${BASE_URL}/healthcheck`);
  assert.equal(hc.status, 200);
  console.log('[PASS] 1. Nakama /healthcheck -> 200 OK');

  // 2. Auth Indonesia & Malaysia players
  const idAuth = await authDevice(`e2e-id-${runId}`);
  const myAuth = await authDevice(`e2e-my-${runId}`);
  const idToken = idAuth.token;
  const myToken = myAuth.token;
  console.log('[PASS] 2. Authenticated Indonesia & Malaysia test players');

  // 3. Choose Nations
  const chosenId = await callRpc(idToken, 'choose_nation', { nation: 'indonesia', castleName: 'Majapahit E2E' });
  const chosenMy = await callRpc(myToken, 'choose_nation', { nation: 'malaysia', castleName: 'Melaka E2E' });
  assert.equal(chosenId.starterHero.id, 'id_pattimura');
  assert.equal(chosenMy.starterHero.id, 'my_parameswara');
  console.log('[PASS] 3. choose_nation -> ID (Pattimura) & MY (Parameswara)');

  // New accounts start the Milestone A guided opening. Finish it, then fund the
  // pre-existing systems with the local-only dev_grant RPC (COD_DEV_TOOLS=true).
  console.log('       Completing the guided opening for both players (~30s)...');
  await Promise.all([completeOpening(idToken), completeOpening(myToken)]);
  const grant = { food: 20000, timber: 20000, stone: 5000, ore: 5000, gold: 5000, troops: 100 };
  await callRpc(idToken, 'dev_grant', grant);
  await callRpc(myToken, 'dev_grant', grant);
  console.log('[PASS] 3b. Guided opening completed + dev_grant funding');

  // 4. World Map + Monster Hunt + Resource Gather
  const worldMap = await callRpc(idToken, 'get_world_map', {});
  assert.ok(worldMap.tileCount >= 8);
  const hunt = await callRpc(idToken, 'march_to_tile', { tileId: 'mon_1' });
  assert.equal(hunt.outcome, 'victory');
  console.log(`[PASS] 4. get_world_map (${worldMap.tileCount} tiles) & march_to_tile (Garuda Hunt)`);

  // 5. Dynasty Siege Stage 1 + Forge & Equip Gear
  const siege = await callRpc(idToken, 'play_dynasty_siege', { stage: 1 });
  assert.equal(siege.victory, true);
  await callRpc(idToken, 'forge_gear', { gearId: 'gear_keris_majapahit' });
  const equipped = await callRpc(idToken, 'equip_gear', { gearId: 'gear_keris_majapahit' });
  assert.equal(equipped.kingdom.equippedGear.weapon, 'gear_keris_majapahit');
  console.log('[PASS] 5. play_dynasty_siege + forge_gear + equip_gear (Keris Majapahit)');

  // 6. Hero Level Up + Talents
  await callRpc(idToken, 'level_up_hero', { heroId: 'id_pattimura' });
  const talent = await callRpc(idToken, 'upgrade_talent', { talent: 'war_attack' });
  assert.equal(talent.level, 1);
  console.log('[PASS] 6. level_up_hero (Lv.2) & upgrade_talent (war_attack Lv.1)');

  // 7. Use Protection Items + Speedup Farm
  await callRpc(idToken, 'use_item', { itemId: 'item_peace_shield_4h' });
  await callRpc(idToken, 'use_item', { itemId: 'item_anti_scout_8h' });
  await callRpc(idToken, 'use_item', { itemId: 'item_guardians_seal' });
  // Package 21: a building cannot rise above the Castle, so lift the Castle first (dev tool).
  await callRpc(idToken, 'dev_set_building', { building: 'castle', level: 2 });
  await callRpc(idToken, 'upgrade_building', { building: 'farm' });
  // Guild Help is between Guild members (package 12).
  await callRpc(idToken, 'dev_grant', { gold: 1000 });
  const e2eGuild = (await callRpc(idToken, 'guild_create', { name: `E2E ${Date.now()}`, tag: randTag(), joinPolicy: 'open' })).created;
  await callRpc(myToken, 'guild_join', { guildId: e2eGuild.id });
  await callRpc(myToken, 'guild_help', { targetUserId: chosenId.kingdom.userId, building: 'farm' });
  await callRpc(idToken, 'use_item', { itemId: 'item_speedup_15m', targetBuilding: 'farm' });
  const doneFarm = await callRpc(idToken, 'complete_building', { building: 'farm' });
  assert.equal(doneFarm.newLevel, 2);
  console.log('[PASS] 7. Items (Shield, Anti-Scout, Seal, Speedup) + Guild Help -> Farm Lv.2');

  // 8. Guild Hunting Trap (Bear Hunt)
  await callRpc(idToken, 'trigger_hunting_trap', {});
  const trapHit = await callRpc(idToken, 'rally_hunting_trap', {});
  assert.ok(trapHit.damageDealt > 0);
  console.log(`[PASS] 8. trigger_hunting_trap & rally_hunting_trap -> ${trapHit.damageDealt} dmg dealt`);

  // 9. Start Research + Gem Bank Deposit + Troop Training (timers of 4 to 6 seconds)
  await callRpc(idToken, 'start_research', { researchId: 'res_harvest' });
  await callRpc(idToken, 'deposit_gem_bank', { amount: 200, durationSec: 4 });
  await callRpc(idToken, 'train_troops', { troopType: 'infantry', amount: 2 });
  console.log('       Waiting 8s for Research, Gem Bank & Training timers...');
  await new Promise((r) => setTimeout(r, 8000));

  const resDone = await callRpc(idToken, 'complete_research', {});
  assert.equal(resDone.newLevel, 1);
  const bankDone = await callRpc(idToken, 'claim_gem_bank', {});
  assert.equal(bankDone.payoutGems, 260);
  const trainDone = await callRpc(idToken, 'complete_training', {});
  assert.equal(trainDone.kingdom.troops.infantry, 112); // 10 first batch + 100 granted + 2 trained
  console.log(`[PASS] 9. Research Lv.${resDone.newLevel}, Gem Bank Payout=${bankDone.payoutGems}, Infantry=${trainDone.kingdom.troops.infantry}`);

  // 10. Throne War — Challenge Central Wonder & Verify King's Heritage!
  const wonderBefore = await callRpc(idToken, 'get_wonder_status', {});
  assert.ok(wonderBefore.wonder, 'Expected wonder status');
  const wonderWin = await callRpc(idToken, 'attack_wonder', {});
  assert.equal(typeof wonderWin.captured, 'boolean');
  assert.ok(wonderWin.wonder.kingNation !== null);
  console.log(`[PASS] 10. Throne War (attack_wonder) -> Captured=${wonderWin.captured} | King=${wonderWin.wonder.kingCastleName} | Buff=${wonderWin.wonder.heritageBuff}`);

  // 11. KvK 2-Phase Clash + 85% Troop Revival + Mail Inbox
  const kvkBefore = await callRpc(idToken, 'get_kvk_status', {});
  assert.equal(kvkBefore.kvk.season, 1);
  const kvkPrep = await callRpc(idToken, 'submit_kvk_prep', { points: 500 });
  assert.ok(kvkPrep.kvk.prepScoreA >= 1500);
  const kvkClash = await callRpc(idToken, 'kvk_battle_clash', {});
  assert.equal(kvkClash.sentToRevivalPool, 17); // 85% of 20
  const revived = await callRpc(idToken, 'revive_kvk_troops', {});
  assert.equal(revived.revivedInfantry, 17);
  const mail = await callRpc(idToken, 'get_mail_inbox', {});
  assert.ok(mail.count >= 1);
  console.log(`[PASS] 11. KvK Prep, Battle Clash, 85% Revival (17 troops) & Mail Inbox (${mail.count} msg)`);

  // 12. Daily Quest, Colosseum 5v5 & Merchant Cargo Ship
  const daily = await callRpc(idToken, 'claim_daily_quest', {});
  assert.equal(daily.gemsEarned, 100);
  const colosseum = await callRpc(idToken, 'play_colosseum', {});
  assert.equal(colosseum.newRank, 450);
  const cargo = await callRpc(idToken, 'trade_cargo_ship', {});
  assert.equal(cargo.gemsEarned, 30);
  console.log(`[PASS] 12. Daily Quest (+100 Gems), Colosseum (Rank ${colosseum.newRank}), Cargo Ship (+30 Gems)`);

  console.log('=== ALL 12 E2E SCENARIOS (32 RPCs) PASSED ===');
  process.exit(0);
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
