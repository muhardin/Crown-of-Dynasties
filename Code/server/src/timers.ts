// Milestone B package 19: Timer breakdown.
// Every queue (construction, training, research, recovery) gets its time from one function, which
// lists the base time and each reduction. When a queue starts, that breakdown is saved with the
// kingdom, so later changes (a new talent, a higher building) never rewrite a running timer, and a
// reconnect shows the same numbers. Shortcuts taken afterwards (speedups, Guild Help) are added to
// the saved breakdown as they happen.

type TimerQueue = 'construction' | 'training' | 'research' | 'recovery';

const TIMER_REDUCTION_CAP_PERCENT = 75;
const CONSTRUCTION_TALENT_PERCENT = 3; // per Construction talent level
const TRAINING_BARRACKS_PERCENT = 5; // per Barracks level above 1
const RESEARCH_CASTLE_PERCENT = 10; // per Castle level above 1
const TRAINING_PREVIEW_AMOUNT = 100;

interface TimerReduction {
  source: string;
  label: string;
  percent: number;
  seconds: number;
}

interface TimerShortcut {
  source: string; // speedup | guild_help
  label: string;
  seconds: number; // seconds actually taken off (never more than was left)
  at: number;
}

interface TimerSnapshot {
  key: string;
  queue: TimerQueue;
  label: string;
  startAt: number;
  base: number;
  reductions: TimerReduction[];
  percent: number;
  capped: boolean;
  reducedSeconds: number;
  shortcuts: TimerShortcut[];
}

function timerBreakdown(state: KingdomState, queue: TimerQueue, base: number): { base: number; reductions: TimerReduction[]; percent: number; capped: boolean; reducedSeconds: number } {
  const parts: { source: string; label: string; percent: number }[] = [];
  if (queue === 'construction') {
    const t = state.talents ? state.talents.econ_construction || 0 : 0;
    if (t > 0) parts.push({ source: 'talent', label: `Construction talent Lv.${t}`, percent: CONSTRUCTION_TALENT_PERCENT * t });
    const m = researchLevel(state, 'eco_masonry');
    if (m > 0) parts.push({ source: 'research', label: `Masonry Lv.${m}`, percent: researchPercent(state, 'eco_masonry') });
    const g = leadGearPercent(state, 'construction');
    if (g > 0) parts.push({ source: 'gear', label: 'Builder gear', percent: g });
    const sp = supportSpeedPercent(state);
    if (sp > 0) parts.push({ source: 'specialists', label: 'Tacticians', percent: sp });
    const gv = governorPercent(state, 'construction_speed');
    if (gv > 0) parts.push({ source: 'hero', label: governorLabel(state), percent: gv });
  } else if (queue === 'training') {
    const b = state.buildings.barracks ? state.buildings.barracks.level : 0;
    if (b > 1) parts.push({ source: 'building', label: `Barracks Lv.${b}`, percent: TRAINING_BARRACKS_PERCENT * (b - 1) });
  } else if (queue === 'research') {
    const c = state.buildings.castle.level;
    if (c > 1) parts.push({ source: 'building', label: `Castle Lv.${c}`, percent: RESEARCH_CASTLE_PERCENT * (c - 1) });
    const a = academyResearchPercent(state);
    if (a > 0) parts.push({ source: 'building', label: `Academy Lv.${a / ACADEMY_RESEARCH_PERCENT}`, percent: a });
    const sc = researchLevel(state, 'eco_scholarship');
    if (sc > 0) parts.push({ source: 'research', label: `Scholarship Lv.${sc}`, percent: researchPercent(state, 'eco_scholarship') });
    const tr = talentLevel(state, 'econ_research');
    if (tr > 0) parts.push({ source: 'talent', label: `Research talent Lv.${tr}`, percent: talentPercent(state, 'econ_research') });
    const g = leadGearPercent(state, 'research');
    if (g > 0) parts.push({ source: 'gear', label: 'Research gear', percent: g });
    const sp = supportSpeedPercent(state);
    if (sp > 0) parts.push({ source: 'specialists', label: 'Tacticians', percent: sp });
    const gv = governorPercent(state, 'research_speed');
    if (gv > 0) parts.push({ source: 'hero', label: governorLabel(state), percent: gv });
    const bp = beastPercent(state, 'research'); // package 43
    if (bp > 0) parts.push({ source: 'beast', label: 'Azure Dragon', percent: bp });
    if (decreeActive(state, 'scholarly_era')) parts.push({ source: 'decree', label: 'Royal Decree: Scholarly Era', percent: 10 });
    if (shrineActive(state, 'shrine_wisdom')) parts.push({ source: 'shrine', label: 'Shrine of Wisdom', percent: 10 }); // package 42
  } else if (queue === 'recovery') {
    const h = Math.max(1, state.buildings.hospital ? state.buildings.hospital.level : 1);
    if (h > 1) parts.push({ source: 'building', label: `Hospital Lv.${h}`, percent: Math.round(100 * (1 - 1 / h)) });
    const gv = governorPercent(state, 'hospital_healing');
    if (gv > 0) parts.push({ source: 'hero', label: governorLabel(state), percent: gv });
  }
  if (queue === 'recovery' && lanternActive(state)) parts.push({ source: 'lantern', label: 'Festival Lantern', percent: LANTERN_PERCENT }); // items_final.ts
  if (queue === 'training' && hasRoyalMark(state, 'idle_captain')) parts.push({ source: 'mark', label: 'Royal Mark: Idle Captain', percent: -10 });
  const bl = blessingPercent(state, queue); // package 56: the King's Heritage Blessing
  if (bl > 0) parts.push({ source: 'blessing', label: blessingLabel(state), percent: bl });
  const gl = gloryPercent(state, queue); // package 60: Supreme Emperor, Global Festival, Royal Titles
  if (gl !== 0) parts.push({ source: 'glory', label: gloryLabel(state, queue), percent: gl });
  const royal = royalPercent(state, queue, nowSeconds()); // package 48: a royal post held this hour
  if (royal.percent > 0) parts.push({ source: 'royal', label: royal.label, percent: royal.percent });
  const gp = guildPerkPercent(state, queue); // package 41: Guild Fortress and Alliance Tech
  if (gp.percent > 0) parts.push({ source: 'guild', label: gp.label, percent: gp.percent });
  let percent = 0;
  for (let i = 0; i < parts.length; i++) percent += parts[i].percent;
  const capped = percent > TIMER_REDUCTION_CAP_PERCENT;
  if (capped) percent = TIMER_REDUCTION_CAP_PERCENT;
  const cut = Math.round((base * percent) / 100);
  const reducedSeconds = Math.max(1, base - cut);
  return {
    base: base,
    reductions: parts.map((p) => ({ source: p.source, label: p.label, percent: p.percent, seconds: Math.round((base * p.percent) / 100) })),
    percent: percent,
    capped: capped,
    reducedSeconds: reducedSeconds
  };
}

// Saves the breakdown for a queue that starts now and returns its duration.
function startTimer(state: KingdomState, key: string, queue: TimerQueue, label: string, base: number, now: number): number {
  const b = timerBreakdown(state, queue, base);
  if (isBlitz(state)) b.reducedSeconds = Math.max(1, Math.ceil(b.reducedSeconds / BLITZ_SPEED)); // package 44
  const map: { [key: string]: TimerSnapshot } = {};
  const cur = state.timers || {};
  for (const k in cur) map[k] = cur[k];
  map[key] = { key: key, queue: queue, label: label, startAt: now, base: b.base, reductions: b.reductions, percent: b.percent, capped: b.capped, reducedSeconds: b.reducedSeconds, shortcuts: [] };
  state.timers = map;
  frontPrepAdd(state, base, now, queue); // package 39: KvK preparation points (themed days: package 61)
  return b.reducedSeconds;
}

function recordShortcut(state: KingdomState, key: string, source: string, label: string, seconds: number, now: number): void {
  const snap = state.timers ? state.timers[key] : null;
  if (!snap || seconds <= 0) return;
  const map: { [key: string]: TimerSnapshot } = {};
  for (const k in state.timers!) map[k] = state.timers![k];
  const shortcuts = (snap.shortcuts || []).slice();
  shortcuts.push({ source: source, label: label, seconds: seconds, at: now });
  map[key] = { key: snap.key, queue: snap.queue, label: snap.label, startAt: snap.startAt, base: snap.base, reductions: snap.reductions, percent: snap.percent, capped: snap.capped, reducedSeconds: snap.reducedSeconds, shortcuts: shortcuts };
  state.timers = map;
}

// Test fast-forward (dev only): moves the start of every saved timer back with its queue.
function shiftTimers(state: KingdomState, sec: number): void {
  if (!state.timers || sec <= 0) return;
  const map: { [key: string]: TimerSnapshot } = {};
  for (const k in state.timers) {
    const s = state.timers[k];
    map[k] = { key: s.key, queue: s.queue, label: s.label, startAt: s.startAt - sec, base: s.base, reductions: s.reductions, percent: s.percent, capped: s.capped, reducedSeconds: s.reducedSeconds, shortcuts: (s.shortcuts || []).map((x) => ({ source: x.source, label: x.label, seconds: x.seconds, at: x.at - sec })) };
  }
  state.timers = map;
}

// Cuts `seconds` off a finish time without going past now; returns the seconds actually taken off.
function cutFinish(finishAt: number, seconds: number, now: number): { finishAt: number; taken: number } {
  const next = Math.max(now, finishAt - seconds);
  return { finishAt: next, taken: Math.max(0, finishAt - next) };
}

// Base seconds from `level` to the next. Levels 1-3 keep the quick opening times; from level 4 it is
// 5 minutes, growing by a third per level (26 hours to reach 25). Approved 2026-12-12.
function constructionBase(level: number): number {
  return level < 4 ? 10 * level : Math.round(300 * Math.pow(1.333, level - 4));
}

// 3 seconds per Tier 1 troop (approved 2026-12-12). The tutorial's first order has its own 5 seconds.
function trainingBase(amount: number): number {
  return Math.max(5, amount * 3);
}

function recoveryBase(troops: number): number {
  return troops * HEAL_SEC_PER_TROOP;
}

const BUILDING_NAMES: { [k: string]: string } = { castle: 'Castle', wall: 'Wall', barracks: 'Barracks', farm: 'Farm', lumberMill: 'Lumber Mill', hospital: 'Hospital', watchtower: 'Watchtower', embassy: 'Embassy', quarry: 'Quarry', vault: 'Vault', academy: 'Academy', oreMine: 'Ore Mine', forge: 'Forge', tavern: 'Tavern', market: 'Market', siegeWorkshop: 'Siege Workshop', warPavilion: 'War Pavilion', monument: 'Kingdom Monument' };

function runningView(state: KingdomState, key: string, finishAt: number, now: number, fallbackQueue: TimerQueue, fallbackLabel: string): any {
  const snap = state.timers ? state.timers[key] : null;
  // Queues started before timer snapshots existed show their remaining time only.
  const s: TimerSnapshot = snap || { key: key, queue: fallbackQueue, label: fallbackLabel, startAt: 0, base: 0, reductions: [], percent: 0, capped: false, reducedSeconds: 0, shortcuts: [] };
  let shortcutSeconds = 0;
  for (let i = 0; i < s.shortcuts.length; i++) shortcutSeconds += s.shortcuts[i].seconds;
  return {
    key: key,
    label: s.label,
    startAt: s.startAt,
    finishAt: finishAt,
    remaining: Math.max(0, finishAt - now),
    ready: finishAt <= now,
    base: s.base,
    reductions: s.reductions,
    percent: s.percent,
    capped: s.capped,
    reducedSeconds: s.reducedSeconds,
    shortcuts: s.shortcuts,
    shortcutSeconds: shortcutSeconds,
    snapshot: !!snap
  };
}

function previewView(state: KingdomState, queue: TimerQueue, label: string, base: number): any {
  const b = timerBreakdown(state, queue, base);
  return { label: label, base: b.base, reductions: b.reductions, percent: b.percent, capped: b.capped, reducedSeconds: b.reducedSeconds };
}

function timersView(state: KingdomState, now: number): any {
  const speedups = (state.inventory || {}).item_speedup_15m || 0;
  const rebuilt = isTutorialRebuildDone(state);
  const queues: any[] = [];

  // Construction: one running timer per upgrading building.
  const cItems: any[] = [];
  let cheapest = '';
  for (const k in state.buildings) {
    const b = (state.buildings as any)[k] as BuildingState;
    if (b.upgradeFinishAt > 0) {
      const v = runningView(state, `construction:${k}`, b.upgradeFinishAt, now, 'construction', `${BUILDING_NAMES[k] || k} to Lv.${b.level + 1}`);
      v.target = `construction:${k}`;
      v.guildHelps = (b.helpedBy || []).length;
      cItems.push(v);
    } else if (!cheapest && b.level >= 1) cheapest = k;
  }
  // Preview the Castle, or the first idle building while the Castle is upgrading.
  const nextKey = state.buildings.castle.upgradeFinishAt > 0 ? cheapest : 'castle';
  const nextB = nextKey ? (state.buildings as any)[nextKey] as BuildingState : null;
  queues.push({
    id: 'construction', name: 'Construction',
    status: !rebuilt ? 'locked' : cItems.length > 0 ? 'running' : 'idle',
    lockedReason: rebuilt ? '' : 'Finish the guided Castle rebuild first.',
    running: cItems,
    preview: nextB ? previewView(state, 'construction', `${BUILDING_NAMES[nextKey] || nextKey} to Lv.${nextB.level + 1}`, constructionBase(nextB.level)) : null,
    shortcuts: 'Speedups, Guild Help'
  });

  // Training.
  const tq = state.trainingQueue;
  const trainOpen = state.buildings.barracks.level >= 1 && !!(state.ftue && state.ftue.firstBatchDelivered);
  const tItems: any[] = [];
  if (tq) {
    const v = runningView(state, 'training', tq.finishAt, now, 'training', `${tq.amount} troops`);
    v.target = 'training';
    tItems.push(v);
  }
  queues.push({
    id: 'training', name: 'Training',
    status: tq ? 'running' : !trainOpen ? 'locked' : 'idle',
    lockedReason: trainOpen || tq ? '' : state.buildings.barracks.level < 1 ? 'Open the Barracks first.' : 'Finish the first Barracks order first.',
    running: tItems,
    preview: previewView(state, 'training', `${TRAINING_PREVIEW_AMOUNT} troops`, trainingBase(TRAINING_PREVIEW_AMOUNT)),
    shortcuts: 'Speedups'
  });

  // Research.
  const ar = state.activeResearch;
  const rItems: any[] = [];
  if (ar) {
    const def = researchNode(ar.researchId);
    const v = runningView(state, 'research', ar.finishAt, now, 'research', def ? def.name : ar.researchId);
    v.target = 'research';
    rItems.push(v);
  }
  const nextRes = RESEARCH_TREE.filter((r) => (state.research[r.id] || 0) < r.maxLevel && researchLevel(state, r.id) === 0 && r.gate(1).academy === 0)[0] || RESEARCH_TREE.filter((r) => (state.research[r.id] || 0) < r.maxLevel)[0];
  queues.push({
    id: 'research', name: 'Research',
    status: ar ? 'running' : !rebuilt ? 'locked' : 'idle',
    lockedReason: rebuilt || ar ? '' : 'Finish the guided Castle rebuild first.',
    running: rItems,
    preview: nextRes ? previewView(state, 'research', `${nextRes.name} Lv.${(state.research[nextRes.id] || 0) + 1}`, researchSeconds(nextRes, (state.research[nextRes.id] || 0) + 1)) : null,
    shortcuts: 'Speedups'
  });

  // Recovery: Hospital healing, plus the starter recovery queue (free, no reductions).
  const h = state.healing;
  const hItems: any[] = [];
  if (h) {
    const v = runningView(state, 'recovery', h.finishAt, now, 'recovery', `Healing ${totalTroops(h.troops)} troops`);
    v.target = 'healing';
    hItems.push(v);
  }
  const queue = state.overflow || [];
  for (let i = 0; i < queue.length; i++) {
    const e = queue[i];
    const prev = i === 0 ? e.addedAt : Math.max(e.addedAt, queue[i - 1].readyAt);
    hItems.push({
      key: e.id, label: `Starter recovery: ${totalTroops(e.troops)} troops`, startAt: prev, finishAt: e.readyAt,
      remaining: Math.max(0, e.readyAt - now), ready: e.readyAt <= now, base: totalTroops(e.troops) * OVERFLOW_SEC_PER_TROOP,
      reductions: [], percent: 0, capped: false, reducedSeconds: totalTroops(e.troops) * OVERFLOW_SEC_PER_TROOP, shortcuts: [], shortcutSeconds: 0,
      snapshot: true, target: '', note: 'Free; comes home after the group before it.'
    });
  }
  const wounded = totalTroops(woundedOf(state));
  queues.push({
    id: 'recovery', name: 'Recovery',
    status: hItems.length > 0 ? 'running' : 'idle',
    lockedReason: '',
    running: hItems,
    preview: previewView(state, 'recovery', wounded > 0 ? `Heal ${wounded} wounded` : 'Heal 10 wounded', recoveryBase(wounded > 0 ? wounded : 10)),
    shortcuts: 'Speedups'
  });

  return {
    queues: queues,
    speedups: { itemId: 'item_speedup_15m', count: speedups, seconds: 15 * 60 },
    rules: {
      capPercent: TIMER_REDUCTION_CAP_PERCENT,
      constructionTalentPercent: CONSTRUCTION_TALENT_PERCENT,
      trainingBarracksPercent: TRAINING_BARRACKS_PERCENT,
      researchCastlePercent: RESEARCH_CASTLE_PERCENT
    },
    now: now
  };
}

const rpcTimerBreakdown: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  const state = requireKingdom(ctx, nk);
  return respond(state, { timers: timersView(state, nowSeconds()) });
};
