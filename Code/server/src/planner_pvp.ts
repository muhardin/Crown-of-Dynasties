// Package 17 (finish): the Battle Planner for player combat.
//   battle_plan_castle  plan an attack on a castle from your latest scout report of it
//   battle_plan_rally   plan your part in a Dark Citadel rally (the one gathering, or a new one)
//   battle_explain / battle_replay with pvpReportId: explain a past castle attack from its
//   recorded factors, and replay it with another mix against the same defense.
// Every prediction uses the same formulas the server fights with (pvp.ts and citadel.ts).

const NEUTRAL_CONDITIONS: HuntConditions = { heroId: '', heroName: '', heroLevel: 1, heroPercent: 0, gearPercent: 0 };

function wantedMix(state: KingdomState, req: any): { wanted: MarchTroops; preset: MarchPreset | null } {
  if (req.presetId) {
    const preset = presetsOf(state).filter((p) => p.id === req.presetId)[0] || null;
    if (!preset) throw new Error('That preset no longer exists.');
    return { wanted: preset.troops, preset: preset };
  }
  if (req.troops) return { wanted: parseMix(req.troops), preset: null };
  const home = homeTroopsOf(state);
  return { wanted: { infantry: home.infantry, ranged: home.ranged, cavalry: home.cavalry }, preset: null };
}

function attackPowerOf(cond: HuntConditions, siegePercent: number, troops: MarchTroops): number {
  return Math.round(powerWith(cond, troops) * (1 + siegePercent / 100));
}

// Same split as a castle battle (pvp.ts resolveEntry).
function castleOutcome(power: number, defense: number) {
  const ratio = defense > 0 ? power / defense : 99;
  const win = ratio >= 1;
  return { ratio: Math.round(ratio * 100) / 100, victory: win, attackerWoundPercent: Math.round((win ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6) * 100), defenderWoundPercent: Math.round((win ? 0.5 : Math.max(0.05, Math.min(0.3, 0.3 * ratio))) * 100) };
}

// The latest scout report you have of a castle, and how far to trust it.
function castleIntel(state: KingdomState, target: KingdomState, now: number): any {
  const tName = target.castleName || playerName(target);
  const rep = (state.pvpReports || []).filter((r) => r.kind === 'scout' && r.intel && (r.intel.targetId === target.userId || (!r.intel.targetId && r.title === `Scout report: ${tName}`)))[0];
  if (!rep) return { status: 'none', fresh: false, flags: [], note: `No scout report on ${tName}. Scout first to see its defense.` };
  const intel = rep.intel;
  const age = now - rep.at;
  if (intel.hidden) return { status: 'hidden', fresh: false, flags: ['hidden'], reportId: rep.id, at: rep.at, age: age, note: 'Anti-Scout hid this castle: its defense is unknown.' };
  const flags: string[] = [];
  if (age > SCOUT_STALE_SEC) flags.push('old');
  const confidence = intel.defensePower !== undefined ? 'exact' : intel.troops ? 'estimate' : 'rough';
  if (confidence !== 'exact') flags.push(confidence);
  const notes: string[] = [];
  notes.push(age > SCOUT_STALE_SEC ? `Scouted ${Math.floor(age / 60)} minutes ago: troops may have moved.` : 'Fresh scout report.');
  notes.push(confidence === 'exact' ? 'Watchtower Lv.3 measured its full defense.' : confidence === 'estimate' ? 'Troops by type are known, but not its hero, research or reinforcements (Watchtower Lv.3 shows them).' : 'Only a rounded troop total is known (Watchtower Lv.2 shows troops by type).');
  return { status: age > SCOUT_STALE_SEC ? 'stale' : 'fresh', fresh: age <= SCOUT_STALE_SEC, flags: flags, confidence: confidence, reportId: rep.id, at: rep.at, age: age, intel: intel, note: notes.join(' ') };
}

function estimatedDefense(intel: any, ground?: TerrainId): { total: number; lines: string[] } {
  if (intel.defensePower !== undefined) return { total: intel.defensePower, lines: [`Defense ${intel.defensePower} (scouted with Watchtower Lv.3: garrison with its hero, research and Wall, plus ${intel.reinforcements} reinforcing troops).`] };
  const wallPercent = WALL_BONUS_PERCENT * Math.max(0, (intel.wallLevel || 1) - 1);
  if (intel.troops) {
    const base = powerWith(ground ? withTerrain(NEUTRAL_CONDITIONS, ground) : NEUTRAL_CONDITIONS, intel.troops);
    const total = Math.round(base * (1 + wallPercent / 100));
    return { total: total, lines: [`Defense about ${total}: ${intel.troops.infantry} Infantry, ${intel.troops.ranged} Ranged and ${intel.troops.cavalry} Cavalry at base power ${base}${wallPercent > 0 ? `, Wall Lv.${intel.wallLevel} +${wallPercent}%` : ''}. Its hero, research and reinforcements would add more.`] };
  }
  const per = perTroopPower(NEUTRAL_CONDITIONS, 'infantry');
  const total = Math.round(intel.troopsTotal * per);
  return { total: total, lines: [`Defense roughly ${total}: about ${intel.troopsTotal} troops counted as Infantry (${per} each). The real mix, Wall and hero are unknown.`] };
}

function castleExplainLines(power: number, troops: MarchTroops, cond: HuntConditions, siegePercent: number, defense: number, o: any): string[] {
  const lines: string[] = [];
  const parts = MARCH_TROOP_TYPES.filter((t) => (troops as any)[t] > 0).map((t) => `${(troops as any)[t]} ${TYPE_NAMES[t]} x ${perTroopPower(cond, t)}`);
  lines.push(`Your attack: ${parts.length ? parts.join(' + ') : 'no troops'}${cond.heroId ? `, led by ${cond.heroName} Lv.${cond.heroLevel}` : ''}${siegePercent > 0 ? `, Siege Engineers +${siegePercent}%` : ''} = ${power}.`);
  lines.push(`Attack ${power} against defense ${defense}: ratio ${o.ratio.toFixed(2)}. Ratio 1.00 or more wins.`);
  lines.push(o.victory
    ? `A win wounds 30% divided by the ratio of your troops (${o.attackerWoundPercent}% here, between 5% and 30%) and half of the defenders; you take 10% of the resources above its Vault, up to what your troops can carry.`
    : `A loss wounds 60% of your troops and ${o.defenderWoundPercent}% of the defenders. Nothing is taken.`);
  if (cond.terrain) lines.push(`Terrain at the castle: ${terrainNote(cond.terrain, cond.heroId)}. It counts for the defenders too, so pick the troops that suit it.`);
  lines.push('Castle battles have no troop-type weakness: only total power counts. Your wounded come home with the march to your Hospital.');
  return lines;
}

const rpcBattlePlanCastle: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const req = parsePayload(payload);
  const now = nowSeconds();
  const targetId = String(req.targetUserId || '');
  // Resolve due arrivals first (a scout that just arrived writes its report), then read fresh.
  const first = requireKingdom(ctx, nk);
  if (targetId && targetId !== first.userId) settleCastle(nk, first, targetId, now);
  settlePvpFor(nk, requireKingdom(ctx, nk), now);
  const state = requireKingdom(ctx, nk);
  if (!targetId || targetId === state.userId) throw new Error('Choose another player\'s castle.');
  const t = loadKingdom(nk, targetId);
  if (!t || !t.nation) throw new Error('That castle is gone.');
  const tName = t.castleName || playerName(t);
  if (state.guildId && state.guildId === t.guildId) throw new Error(`${tName} is in your Guild.`);
  const { wanted, preset } = wantedMix(state, req);
  const mix = applyMix(state, wanted);
  const ground = terrainAt(t.coords); // terrain.ts: the fight is at the target castle
  const cond = withTerrain(huntConditions(state), ground);
  const siege = siegeAttackPercent(state);
  const power = attackPowerOf(cond, siege, mix.applied);
  const intel = castleIntel(state, t, now);
  const hints: string[] = [];
  const flags: string[] = [];
  let prediction: any = null;
  let explanation: string[] = [];
  if (intel.intel) {
    const d = estimatedDefense(intel.intel, ground);
    const o = castleOutcome(power, d.total);
    const wounded = Math.round(totalTroops(mix.applied) * o.attackerWoundPercent / 100);
    const res = intel.intel.resources || { food: 0, timber: 0, gold: 0 };
    const cap = marchCapacity(mix.applied);
    const lootWant = Math.floor(res.food * 0.1) + Math.floor(res.timber * 0.1) + Math.floor(res.gold * 0.1);
    prediction = { victory: o.victory, power: power, defense: d.total, ratio: o.ratio, woundPercent: o.attackerWoundPercent, woundedTotal: wounded, lootUpTo: o.victory ? Math.min(cap, lootWant) : 0, confidence: intel.confidence };
    explanation = d.lines.concat(castleExplainLines(power, mix.applied, cond, siege, d.total, o));
    if (!o.victory && totalTroops(mix.applied) > 0) {
      const per = Math.round(perTroopPower(cond, 'cavalry') * (1 + siege / 100) * (1 + bonusPercentOf(cond, false) / 100));
      hints.push(`Short by ${d.total - power} power: about ${Math.ceil((d.total - power) / Math.max(1, per))} more Cavalry would win${intel.confidence !== 'exact' ? ' (if the estimate holds)' : ''}.`);
    } else if (o.victory && o.ratio < 1.2) hints.push(`Close fight (ratio ${o.ratio.toFixed(2)}): send more to cut your wounds below ${o.attackerWoundPercent}%.`);
    else if (o.victory) hints.push(`Comfortable win (ratio ${o.ratio.toFixed(2)}): ${o.attackerWoundPercent}% of your troops wounded.`);
    if (intel.confidence !== 'exact') hints.push('Upgrade your Watchtower to Lv.3 to scout its full defense, hero and reinforcements.');
    if (lootWant > cap && o.victory) hints.push(`Your march carries ${cap}; its exposed resources come to about ${lootWant}. Send more troops to carry more.`);
  } else {
    hints.push(intel.status === 'hidden' ? 'Its Anti-Scout is up: wait for it to end and scout again.' : `Scout ${tName} first (100 Food) to plan against its defense.`);
  }
  if (intel.status === 'stale') hints.push('The scout report is old: scout again before attacking.');
  const prot = castleProtection(t, now);
  if (prot) { flags.push('protected'); hints.unshift(`${tName} is under ${prot}: an attack would be refused now.`); }
  const mine = castleProtection(state, now);
  if (mine && mine !== 'post-defeat protection') { flags.push('ends_protection'); hints.push(`Attacking ends your own ${mine}.`); }
  const recent = (state.pvpHistory || []).filter((h) => h.targetId === targetId && h.at > now - REPEAT_ATTACK_WINDOW);
  const left = REPEAT_ATTACK_LIMIT - recent.length;
  if (left <= 0) { flags.push('repeat_limit'); hints.unshift(`Repeat-attack protection: no more attacks on ${tName} this hour.`); }
  if (prediction && prediction.woundedTotal > 0) {
    const free = Math.max(0, hospitalCapacity(state) - hospitalUsed(state));
    if (prediction.woundedTotal > free) hints.push(`${prediction.woundedTotal - free} of about ${prediction.woundedTotal} wounded would find no Hospital bed. Heal first or send fewer.`);
  }
  if (totalTroops(mix.applied) === 0) hints.unshift('Choose troops to see a prediction.');
  return respond(state, {
    plan: {
      kind: 'castle',
      target: { userId: targetId, name: tName, nation: t.nation, x: t.coords.x, y: t.coords.y, protection: prot, attacksLeft: Math.max(0, left), terrain: terrainView(ground, cond.heroId) },
      preset: preset, requested: wanted, applied: mix.applied, unavailable: mix.unavailable,
      prediction: prediction, explanation: explanation, hints: hints, flags: flags, intel: shallowWith(intel, { intel: undefined }),
      presets: presetsOf(state), home: homeTroopsOf(state)
    }
  });
};

const rpcBattlePlanRally: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const g = guildOf(nk, state);
  if (!g) throw new Error('Join a Guild to plan a Citadel rally.');
  const c = g.citadel || { rally: null, history: [], seq: 0 };
  const gathering: Rally | null = c.rally && c.rally.status === 'gathering' ? c.rally as Rally : null;
  const citadelId = gathering ? gathering.citadelId : String(req.citadelId || '');
  const def = CITADELS.filter((d) => d.id === citadelId)[0];
  if (!def) throw new Error('Choose a Dark Citadel.');
  const { wanted, preset } = wantedMix(state, req);
  const mix = applyMix(state, wanted);
  const myPower = huntPower(state, mix.applied);
  const others = gathering ? gathering.participants.filter((p) => p.userId !== state.userId) : [];
  const joined = gathering ? gathering.participants.some((p) => p.userId === state.userId) : false;
  let othersPower = 0;
  for (let i = 0; i < others.length; i++) othersPower += others[i].power;
  const citadelPower = gathering ? gathering.power : CITADEL_POWER[def.level];
  const capacity = gathering && gathering.capacity ? gathering.capacity : rallyCapacity(g, state);
  const members = others.length + 1;
  // United Dynasty, from the nations in the rally plus yours.
  const ud = unitedDynastyStatus(nk);
  const nations: string[] = [];
  const all = others.map((p) => p.userId).concat([state.userId]);
  for (let i = 0; i < all.length; i++) {
    const k = all[i] === state.userId ? state : loadKingdom(nk, all[i]);
    const n = k ? String(k.nation) : '';
    if (n && ud.eligible.indexOf(n) >= 0 && nations.indexOf(n) < 0) nations.push(n);
  }
  const united = ud.enabled && nations.length >= UNITED_DYNASTY_NATIONS;
  const total = Math.round((othersPower + myPower) * (united ? 1 + UNITED_DYNASTY_BONUS / 100 : 1));
  const ratio = total / citadelPower;
  const victory = ratio >= 1;
  const woundPercent = Math.round((victory ? Math.max(0.05, Math.min(0.3, 0.3 / ratio)) : 0.6) * 100);
  const hints: string[] = [];
  const flags: string[] = [];
  if (!citadelUnlocked(g, def.level)) { flags.push('locked'); hints.push(`Locked: clear a Lv.${def.level - 1} Dark Citadel first.`); }
  if (members < CITADEL_MIN_MEMBERS) hints.push(`A rally needs ${CITADEL_MIN_MEMBERS} members or it is cancelled at departure: ${CITADEL_MIN_MEMBERS - members} more must join.`);
  if (members > capacity) { flags.push('full'); hints.push(`The rally is full (${capacity} members).`); }
  if (!victory) {
    const per = Math.round(perTroopPower(huntConditions(state), 'cavalry') * (1 + bonusPercentOf(huntConditions(state), false) / 100));
    hints.push(`Short by ${citadelPower - total} power: about ${Math.ceil((citadelPower - total) / Math.max(1, per))} more Cavalry across the rally would win.`);
  } else hints.push(`Rally wins at ratio ${ratio.toFixed(2)}: ${woundPercent}% of every member's troops wounded.`);
  if (ud.enabled && !united) hints.push(`United Dynasty: ${UNITED_DYNASTY_NATIONS - nations.length} more nation(s) would add +${UNITED_DYNASTY_BONUS}% power.`);
  if (joined) hints.push('You are already in this rally: this plans a replacement for your march.');
  const explanation = [
    `${others.length} other member(s): ${othersPower} power${gathering ? '' : ' (no rally gathering yet)'}. Your march: ${myPower}.`,
    united ? `United Dynasty: ${nations.length} nations, +${UNITED_DYNASTY_BONUS}%.` : 'No United Dynasty bonus.',
    `Rally ${total} against ${def.label} Lv.${def.level} power ${citadelPower}: ratio ${ratio.toFixed(2)}.`,
    victory ? `A win wounds 30% divided by the ratio of every member's troops (${woundPercent}% here).` : 'A loss wounds 60% of every member\'s troops.'
  ];
  return respond(state, {
    plan: {
      kind: 'rally',
      target: { citadelId: def.id, label: def.label, level: def.level, power: citadelPower, x: def.x, y: def.y, gathering: !!gathering, departAt: gathering ? gathering.departAt : 0, members: members, capacity: capacity },
      preset: preset, requested: wanted, applied: mix.applied, unavailable: mix.unavailable,
      prediction: { victory: victory, power: total, defense: citadelPower, ratio: Math.round(ratio * 100) / 100, woundPercent: woundPercent, woundedTotal: Math.round(totalTroops(mix.applied) * woundPercent / 100), confidence: 'exact' },
      explanation: explanation, hints: hints, flags: flags, presets: presetsOf(state), home: homeTroopsOf(state)
    }
  });
};

// ------------------------------------------------------------------ past castle attacks
function ownPvpAttack(state: KingdomState, id: string): PvpReport {
  const r = (state.pvpReports || []).filter((x) => x.id === id)[0];
  if (!r || r.kind !== 'attack') throw new Error('Choose one of your castle attack reports.');
  if (!r.factors || !r.factors.cond) throw new Error(r.factors ? 'This attack was made before its conditions were recorded.' : 'That attack did not come to a battle.');
  return r;
}

function explainPvp(state: KingdomState, req: any): any {
  const r = ownPvpAttack(state, String(req.pvpReportId));
  const f = r.factors;
  const o = castleOutcome(f.power, f.defense.total);
  return {
    reportId: r.id,
    title: `${f.victory ? 'Victory' : 'Defeat'} at ${f.targetName}`,
    victory: f.victory,
    lines: [`Defense ${f.defense.total}: garrison ${f.defense.garrison}${f.defense.wallPercent > 0 ? ` (Wall +${f.defense.wallPercent}%)` : ''} and reinforcements ${f.defense.reinforcement}.`].concat(castleExplainLines(f.power, f.troops, f.cond, f.siegePercent, f.defense.total, o)),
    hints: f.victory ? [] : [`It needed ${f.defense.total - f.power} more power.`]
  };
}

function replayPvp(state: KingdomState, req: any): any {
  const r = ownPvpAttack(state, String(req.pvpReportId));
  const f = r.factors;
  const troops = req.presetId ? ((presetsOf(state).filter((p) => p.id === req.presetId)[0] || { troops: null }).troops as MarchTroops) : parseMix(req.troops);
  if (!troops) throw new Error('That preset no longer exists.');
  if (totalTroops(troops) <= 0) throw new Error('Choose at least one troop to replay with.');
  const power = attackPowerOf(f.cond, f.siegePercent, troops);
  const o = castleOutcome(power, f.defense.total);
  const orig = castleOutcome(f.power, f.defense.total);
  const wounded = (t: MarchTroops, pct: number) => Math.round(totalTroops(t) * pct / 100);
  return {
    reportId: r.id,
    original: { troops: f.troops, victory: orig.victory, power: f.power, monsterPower: f.defense.total, ratio: orig.ratio, woundPercent: orig.attackerWoundPercent, woundedTotal: wounded(f.troops, orig.attackerWoundPercent) },
    replay: { troops: troops, victory: o.victory, power: power, monsterPower: f.defense.total, ratio: o.ratio, woundPercent: o.attackerWoundPercent, woundedTotal: wounded(troops, o.attackerWoundPercent) },
    powerChange: power - f.power,
    woundedChange: wounded(troops, o.attackerWoundPercent) - wounded(f.troops, orig.attackerWoundPercent),
    outcome: o.victory === orig.victory ? (o.victory ? 'Still a victory' : 'Still a defeat') : (o.victory ? 'This mix would have won' : 'This mix would have lost'),
    explanation: castleExplainLines(power, troops, f.cond, f.siegePercent, f.defense.total, o),
    unavailableNow: applyMix(state, troops).unavailable
  };
}
