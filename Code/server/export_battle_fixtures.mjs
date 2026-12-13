// Saves the server's battle configs as Unity EditMode test fixtures, so client tests run
// against the exact contract the server sends. Run: node export_battle_fixtures.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { authDevice, callRpc, completeOpening, completeFirstPlayable } from './e2e_lib.mjs';

const out = new URL('../client/Assets/Tests/EditMode/Fixtures/', import.meta.url);
mkdirSync(out, { recursive: true });

async function exportFor(nation) {
  const token = (await authDevice(`fixtures-${nation}-${Date.now()}`)).token;
  await callRpc(token, 'choose_nation', { nation });
  const siege = await callRpc(token, 'siege_start', {});
  writeFileSync(new URL(`siege_${nation}.json`, out), JSON.stringify(siege.config, null, 2));
  await completeOpening(token);
  await callRpc(token, 'practice_complete', {});
  const campaign = await callRpc(token, 'campaign_start', {});
  writeFileSync(new URL(`campaign_${nation}.json`, out), JSON.stringify(campaign.config, null, 2));
  console.log(`exported ${nation}: ${siege.config.battleId}, ${campaign.config.battleId}`);
}

// Chapter 2 stages: the server unlocks them in order, so dev-mark each first clear by playing it.
async function exportChapter2(nation) {
  const device = `fixtures-c2-${nation}-${Date.now()}`;
  let token = (await authDevice(device)).token;
  await callRpc(token, 'choose_nation', { nation });
  await completeFirstPlayable(token);
  token = (await authDevice(device)).token;
  const list = (await callRpc(token, 'campaign_list', {})).stages.filter((s) => s.chapter === 2);
  for (const stage of list) {
    token = (await authDevice(device)).token;
    const start = await callRpc(token, 'campaign_start', { stageId: stage.id });
    writeFileSync(new URL(`${stage.id}.json`, out), JSON.stringify(start.config, null, 2));
    await new Promise((r) => setTimeout(r, start.config.minDurationSec * 1000 + 1200));
    await callRpc(token, 'campaign_finish', {
      sessionId: start.session.sessionId, outcome: 'victory', gateHp: start.config.gateMaxHp,
      wavesCleared: start.config.waves.length, bossDefeated: true, guardAlive: true,
    });
  }
  console.log(`exported ${nation} chapter 2: ${list.map((s) => s.id).join(', ')}`);
}

await Promise.all([exportFor('indonesia'), exportFor('malaysia'), exportChapter2('indonesia'), exportChapter2('malaysia')]);
