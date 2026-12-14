// Golden siege replays for the Unity EditMode cross-check (BattleReplayCrossCheckTests).
// The server's battle_sim.ts plays each siege fixture with the autoplay bots; Unity replays the
// same inputs in BattleSimulation.cs and must land on the same result, so the two simulations
// stay in step. Run after export_battle_fixtures.mjs and npm run build: node export_replay_fixtures.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../client/Assets/Tests/EditMode/Fixtures/', import.meta.url);
const ctx = vm.createContext({ console });
vm.runInContext(readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), ctx);

const replays = [];
for (const fixture of ['siege_indonesia', 'siege_malaysia']) {
  const config = JSON.parse(readFileSync(new URL(fixture + '.json', dir), 'utf8'));
  for (const [bot, seed] of [['smart', 3], ['builder', 7], ['idle', 11], ['smart', 2024]]) {
    const sim = ctx.autoplaySiege(config, seed, bot);
    const r = sim.report();
    replays.push({ fixture, bot, seed, inputs: sim.inputs, outcome: r.outcome, gateHp: r.gateHp, wavesCleared: r.wavesCleared, steps: r.steps, ultimatesUsed: r.ultimatesUsed, guardAlive: r.guardAlive, bossDefeated: r.bossDefeated });
  }
}
writeFileSync(new URL('siege_replays.json', dir), JSON.stringify({ replays }, null, 2));
console.log(replays.map((r) => `${r.fixture} ${r.bot}#${r.seed}: ${r.outcome} gate ${r.gateHp} waves ${r.wavesCleared} steps ${r.steps} inputs ${r.inputs.length}`).join('\n'));
