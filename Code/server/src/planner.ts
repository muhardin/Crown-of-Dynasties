// Milestone B package 17: Battle Planner.
// March presets, a hunt plan with the same formula the server fights with, tactical hints,
// explanations of past fights from their recorded factors, replays of a past fight with another
// troop mix, and flags for troops that are not available and for stale or private scout intel.

const PRESET_LIMIT = 4;
const PRESET_NAME_MAX = 20;
const SCOUT_STALE_SEC = 10 * 60;
const TYPE_NAMES: { [t: string]: string } = { infantry: 'Infantry', ranged: 'Ranged', cavalry: 'Cavalry' };

interface MarchPreset {
  id: string;
  name: string;
  troops: MarchTroops;
}

function presetsOf(state: KingdomState): MarchPreset[] {
  return state.presets || [];
}

function parseMix(raw: any): MarchTroops {
  const t = raw || {};
  const n = (v: any) => Math.max(0, Math.floor(Number(v) || 0));
  return { infantry: n(t.infantry), ranged: n(t.ranged), cavalry: n(t.cavalry) };
}

// Why troops of a type are not at home: marching, wounded, healing or recovering.
function awayReasons(state: KingdomState, type: string): string {
  const parts: string[] = [];
  let marching = 0;
  const ms = state.marches || [];
  for (let i = 0; i < ms.length; i++) marching += (ms[i].troops as any)[type] || 0;
  const pm = state.pvpMarches || [];
  for (let i = 0; i < pm.length; i++) marching += (pm[i].troops as any)[type] || 0;
  if (marching > 0) parts.push(`${marching} marching`);
  const ral = state.rally ? (state.rally.troops as any)[type] || 0 : 0;
  if (ral > 0) parts.push(`${ral} in a Guild rally`);
  const w = (woundedOf(state) as any)[type] || 0;
  if (w > 0) parts.push(`${w} wounded`);
  const h = state.healing ? (state.healing.troops as any)[type] || 0 : 0;
  if (h > 0) parts.push(`${h} healing`);
  let o = 0;
  const q = state.overflow || [];
  for (let i = 0; i < q.length; i++) o += (q[i].troops as any)[type] || 0;
  if (o > 0) parts.push(`${o} in the recovery queue`);
  return parts.length > 0 ? parts.join(', ') : 'not trained';
}

// Clamps a wanted mix to the troops at home and says what is missing and why.
function applyMix(state: KingdomState, wanted: MarchTroops): { applied: MarchTroops; unavailable: any[] } {
  const applied: MarchTroops = { infantry: 0, ranged: 0, cavalry: 0 };
  const unavailable: any[] = [];
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    const want = (wanted as any)[t];
    const home = (state.troops as any)[t] || 0;
    (applied as any)[t] = Math.min(want, home);
    if (want > home) unavailable.push({ type: t, name: TYPE_NAMES[t], wanted: want, available: home, missing: want - home, reason: awayReasons(state, t) });
  }
  return { applied: applied, unavailable: unavailable };
}

function explainLines(f: HuntFactors, r: HuntResult): string[] {
  const lines: string[] = [];
  const parts: string[] = [];
  for (let i = 0; i < MARCH_TROOP_TYPES.length; i++) {
    const t = MARCH_TROOP_TYPES[i];
    const n = (f.troops as any)[t];
    if (n > 0) parts.push(`${n} ${TYPE_NAMES[t]} x ${perTroopPower(f, t)}${(f.tiers && (f.tiers as any)[t] > 1) ? ' (tier)' : (f.heroTypePercents && (f.heroTypePercents as any)[t] > 0) ? ' (hero)' : ''} = ${(f.troopPower as any)[t]}`);
  }
  lines.push(`Troop power: ${parts.length > 0 ? parts.join(' + ') : 'no troops'} = ${f.basePower}.`);
  lines.push(f.heroId ? `${f.heroName} Lv.${f.heroLevel}: +${f.heroPercent}% (2% per level above 1).` : 'No hero led the march.');
  lines.push(f.gearPercent > 0 ? `Gear: +${f.gearPercent}%.` : 'Gear: none worn (+0%).');
  const more: string[] = [];
  const hp: any = f.heroTypePercents || {};
  const typeNames: any = { infantry: 'Infantry', ranged: 'Ranged', cavalry: 'Cavalry' };
  const heroParts = ['infantry', 'ranged', 'cavalry'].filter((t) => hp[t] > 0).map((t) => `${typeNames[t]} +${hp[t]}%`);
  if (heroParts.length > 0) more.push(`hero passive ${heroParts.join(', ')}`);
  if (f.researchPercent) more.push(`Drill Yard research +${f.researchPercent}%`);
  if (f.talentPercent) more.push(`Warlord talent +${f.talentPercent}%`);
  if (f.supportPercent) more.push(`Tacticians +${f.supportPercent}%`);
  if (f.huntPercent) more.push(`monster research and talents +${f.huntPercent}%`);
  if (more.length > 0) lines.push(`Progression: ${more.join(', ')}.`);
  lines.push(`Power ${f.basePower} x ${100 + f.bonusPercent}% = ${f.power} against monster power ${f.monsterPower}: ratio ${f.ratio.toFixed(2)}.`);
  lines.push(r.victory
    ? `Ratio 1.00 or more wins. A win wounds 30% divided by the ratio, between 5% and 30% of each type: ${f.woundPercent}% here, ${totalTroops(r.wounded)} troops.`
    : `Below 1.00 loses. A loss wounds 60% of each troop type: ${totalTroops(r.wounded)} troops.`);
  if (f.terrain) lines.push(`Terrain: ${terrainNote(f.terrain, f.heroId)}.`);
  lines.push(f.terrain ? 'Monsters have no troop-type weakness: only total power counts, after terrain.' : 'Monsters have no troop-type weakness: only total power counts. Cavalry gives the most power per troop (35).');
  return lines;
}

function plannerHints(state: KingdomState, cond: HuntConditions, r: HuntResult, applied: MarchTroops, now: number, pastFight?: boolean): string[] {
  const hints: string[] = [];
  const f = r.factors as HuntFactors;
  if (totalTroops(applied) === 0) {
    hints.push('Choose troops to see a prediction.');
    return hints;
  }
  if (!r.victory) {
    const gap = f.monsterPower - f.power;
    const per = Math.round(perTroopPower(f, 'cavalry') * (1 + f.bonusPercent / 100));
    const needCav = Math.ceil(gap / per);
    const spareCav = Math.max(0, state.troops.cavalry - applied.cavalry);
    const spareAll = Math.max(0, state.troops.infantry - applied.infantry) + Math.max(0, state.troops.ranged - applied.ranged) + spareCav;
    hints.push(`Short by ${gap} power: about ${needCav} more Cavalry would win.`);
    if (spareAll === 0) hints.push('Every troop at home is already in this mix. Heal wounded troops, wait for marches or train more.');
    else if (spareCav < needCav) hints.push(`You have ${spareAll} more troops at home; add them all or pick a weaker monster.`);
  } else if (f.ratio < 1.2) {
    hints.push(`Close fight (ratio ${f.ratio.toFixed(2)}): ${f.woundPercent}% of each type will be wounded. More troops mean fewer wounds.`);
  } else {
    hints.push(`Comfortable win (ratio ${f.ratio.toFixed(2)}): ${f.woundPercent}% wounded.`);
  }
  const wounded = totalTroops(r.wounded);
  const free = Math.max(0, hospitalCapacity(state) - hospitalUsed(state));
  if (!pastFight && wounded > free) {
    hints.push(isStarter(state, now)
      ? `${wounded - free} of the ${wounded} wounded will have no Hospital bed and join the starter recovery queue.`
      : `${wounded - free} of the ${wounded} wounded will have no Hospital bed and be lost. Heal first or send fewer troops.`);
  }
  if (cond.heroId && cond.gearPercent === 0) {
    const owned = (state.gearItems || []).filter((g) => !g.heroId).length;
    if (owned > 0) hints.push(`Equip your Bronze Bracer on ${cond.heroName} for +5% power.`);
  }
  if (applied.cavalry < state.troops.cavalry && (applied.infantry > 0 || applied.ranged > 0) && !r.victory) {
    hints.push('Swap Infantry or Ranged for Cavalry: same march size, more power.');
  }
  return hints;
}

// Scout intel for the planner: fresh, stale (old, or the monster changed since), private, or none.
function scoutIntel(nk: nkruntime.Nakama, state: KingdomState, tileId: string, req: any, now: number, alive: boolean): any {
  const ownerId = req.scoutOwnerId ? String(req.scoutOwnerId) : state.userId;
  let report: ScoutReport | null = null;
  if (ownerId !== state.userId) {
    const owner = loadKingdom(nk, ownerId);
    report = owner ? (owner.scoutReports || []).filter((r) => r.id === String(req.scoutReportId || ''))[0] || null : null;
    if (!report || !report.shared) return { status: 'private', fresh: false, flags: ['private'], note: 'That scout report is private. Ask its owner to share it.' };
  } else if (req.scoutReportId) {
    report = (state.scoutReports || []).filter((r) => r.id === String(req.scoutReportId))[0] || null;
  } else {
    report = (state.scoutReports || []).filter((r) => r.tileId === tileId)[0] || null;
  }
  if (!report) return { status: 'none', fresh: false, flags: [], note: 'No scout report on this monster. Its power is shown on the map; scouting adds your odds.' };
  if (report.tileId !== tileId) return { status: 'none', fresh: false, flags: ['other_target'], note: 'That scout report is about another tile.' };
  const flags: string[] = [];
  const age = now - report.at;
  if (age > SCOUT_STALE_SEC) flags.push('old');
  const wasAlive = report.remaining > 0 || report.occupied;
  if (wasAlive !== alive) flags.push('changed');
  const guest = ownerId !== state.userId;
  if (guest) flags.push('private');
  const stale = flags.indexOf('old') >= 0 || flags.indexOf('changed') >= 0;
  const notes: string[] = [];
  if (flags.indexOf('old') >= 0) notes.push(`Scouted ${Math.floor(age / 60)} minutes ago.`);
  if (flags.indexOf('changed') >= 0) notes.push(alive ? 'The monster has returned since this scout.' : 'The monster was slain since this scout.');
  if (guest) notes.push('Shared by another player: their odds and verdict stay private.');
  return {
    status: stale ? 'stale' : guest ? 'private' : 'fresh',
    fresh: !stale,
    flags: flags,
    reportId: report.id,
    ownerId: ownerId,
    at: report.at,
    age: age,
    monsterPower: report.monsterPower,
    verdict: guest ? '' : report.verdict,
    note: notes.length > 0 ? notes.join(' ') : 'Fresh scout report.'
  };
}

function predictionView(r: HuntResult): any {
  return { victory: r.victory, power: r.power, monsterPower: r.monsterPower, ratio: r.factors!.ratio, wounded: r.wounded, woundedTotal: totalTroops(r.wounded), woundPercent: r.factors!.woundPercent, loot: r.loot };
}

// ---------------------------------------------------------------------------
// RPCs
// ---------------------------------------------------------------------------
const rpcPresetList: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { presets: presetsOf(state), limit: PRESET_LIMIT });
};

const rpcPresetSave: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const name = String(req.name || '').trim();
  if (name.length < 1 || name.length > PRESET_NAME_MAX) throw new Error(`Give the preset a name of 1 to ${PRESET_NAME_MAX} letters.`);
  const troops = parseMix(req.troops);
  if (totalTroops(troops) <= 0) throw new Error('A preset needs at least one troop.');
  const list = presetsOf(state).slice();
  const existing = req.presetId ? list.filter((p) => p.id === req.presetId)[0] : null;
  if (req.presetId && !existing) throw new Error('That preset no longer exists.');
  let saved: MarchPreset;
  if (existing) {
    saved = { id: existing.id, name: name, troops: troops };
    for (let i = 0; i < list.length; i++) if (list[i].id === existing.id) list[i] = saved;
  } else {
    if (list.length >= PRESET_LIMIT) throw new Error(`You can keep ${PRESET_LIMIT} presets. Delete one first.`);
    const seq = (state.presetSeq || 0) + 1;
    state.presetSeq = seq;
    saved = { id: `ps_${seq}`, name: name, troops: troops };
    list.push(saved);
  }
  state.presets = list;
  saveKingdom(nk, state.userId, state);
  return respond(state, { preset: saved, presets: list, limit: PRESET_LIMIT });
};

const rpcPresetDelete: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const list = presetsOf(state);
  if (!list.some((p) => p.id === req.presetId)) throw new Error('That preset no longer exists.');
  state.presets = list.filter((p) => p.id !== req.presetId);
  saveKingdom(nk, state.userId, state);
  return respond(state, { presets: state.presets, limit: PRESET_LIMIT });
};

// Plan a hunt: troops from a preset or a mix, clamped to what is at home, predicted with the
// server's own fight formula.
const rpcBattlePlan: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const def = tileById(String(req.tileId || ''));
  if (!def || def.kind !== 'monster') throw new Error('The Battle Planner plans monster hunts. Choose a monster.');
  let wanted: MarchTroops;
  let preset: MarchPreset | null = null;
  if (req.presetId) {
    preset = presetsOf(state).filter((p) => p.id === req.presetId)[0] || null;
    if (!preset) throw new Error('That preset no longer exists.');
    wanted = preset.troops;
  } else if (req.troops) {
    wanted = parseMix(req.troops);
  } else {
    wanted = { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry };
  }
  const mix = applyMix(state, wanted);
  const s = effectiveTile(def, (readTileStates(nk, [def.id], realmOfState(state))[def.id] || { doc: undefined }).doc, now);
  const alive = s.remaining > 0 || !!s.occupant;
  const cond = withTerrain(huntConditions(state), terrainAt(def)); // the fight's terrain (terrain.ts)
  const r = simulateHunt(cond, def.level, def.label, mix.applied);
  return respond(state, {
    plan: {
      target: { tileId: def.id, label: def.label, level: def.level, monsterPower: monsterPower(def.level), alive: alive, x: def.x, y: def.y },
      preset: preset,
      requested: wanted,
      applied: mix.applied,
      unavailable: mix.unavailable,
      prediction: predictionView(r),
      factors: r.factors,
      explanation: totalTroops(mix.applied) > 0 ? explainLines(r.factors!, r) : [],
      hints: plannerHints(state, cond, r, mix.applied, now),
      intel: scoutIntel(nk, state, def.id, req, now, alive),
      presets: presetsOf(state),
      home: { infantry: state.troops.infantry, ranged: state.troops.ranged, cavalry: state.troops.cavalry }
    }
  });
};

function ownCombatReport(state: KingdomState, reportId: string): MarchReport {
  const r = (state.marchReports || []).filter((x) => x.marchId === reportId)[0];
  if (!r || r.kind !== 'hunt') throw new Error('Choose one of your combat reports.');
  if (r.recalled) throw new Error('That march was recalled before the fight.');
  if (!r.factors) throw new Error('This report was made before battle details were recorded.');
  return r;
}

function conditionsOf(f: HuntFactors): HuntConditions {
  return {
    heroId: f.heroId, heroName: f.heroName, heroLevel: f.heroLevel, heroPercent: f.heroPercent, gearPercent: f.gearPercent,
    heroTypePercents: f.heroTypePercents, tiers: f.tiers, researchPercent: f.researchPercent, talentPercent: f.talentPercent, supportPercent: f.supportPercent,
    huntPercent: f.huntPercent, lootPercent: f.lootPercent, medicPercent: f.medicPercent,
    terrain: f.terrain, terrainPercents: f.terrainPercents
  };
}

const rpcBattleExplain: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.pvpReportId) return respond(state, { explain: explainPvp(state, req) }); // castle attacks (planner_pvp.ts)
  const rep = ownCombatReport(state, String(req.reportId || ''));
  const f = rep.factors!;
  const r = simulateHunt(conditionsOf(f), rep.level || 1, rep.tileLabel, f.troops);
  return respond(state, {
    explain: {
      reportId: rep.marchId,
      title: `${r.victory ? 'Victory' : 'Defeat'}: ${rep.tileLabel}`,
      factors: f,
      victory: !!rep.victory,
      lines: explainLines(f, r),
      hints: plannerHints(state, conditionsOf(f), r, f.troops, nowSeconds(), true)
    }
  });
};

// Replays a past fight under its recorded conditions (same monster, hero and gear) with another
// mix. Nothing changes in the kingdom; troops not at home now are flagged but still replayed.
const rpcBattleReplay: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  if (req.pvpReportId) return respond(state, { replay: replayPvp(state, req) }); // castle attacks (planner_pvp.ts)
  const rep = ownCombatReport(state, String(req.reportId || ''));
  const f = rep.factors!;
  const troops = req.presetId
    ? ((presetsOf(state).filter((p) => p.id === req.presetId)[0] || { troops: null }).troops as MarchTroops)
    : parseMix(req.troops);
  if (!troops) throw new Error('That preset no longer exists.');
  if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop to replay with.');
  const cond = conditionsOf(f);
  const original = simulateHunt(cond, rep.level || 1, rep.tileLabel, f.troops);
  const replay = simulateHunt(cond, rep.level || 1, rep.tileLabel, troops);
  const mix = applyMix(state, troops);
  const outcome = replay.victory === original.victory
    ? (replay.victory ? 'Still a victory' : 'Still a defeat')
    : (replay.victory ? 'This mix would have won' : 'This mix would have lost');
  return respond(state, {
    replay: {
      reportId: rep.marchId,
      original: { troops: f.troops, ...predictionView(original) },
      replay: { troops: troops, ...predictionView(replay) },
      powerChange: replay.power - original.power,
      woundedChange: totalTroops(replay.wounded) - totalTroops(original.wounded),
      outcome: outcome,
      explanation: explainLines(replay.factors!, replay),
      unavailableNow: mix.unavailable
    }
  });
};
