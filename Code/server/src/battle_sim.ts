// Server copy of the client's battle simulation (client: Assets/Scripts/Core/BattleSimulation.cs).
// Dynasty Siege results are checked by replaying the player's recorded actions (hero positions,
// Start, towers, Ultimates and the step each happened on) with the session's seed.
//
// The C# code runs in single-precision floats with .NET's System.Random, so this copy rounds every
// float result to 32 bits (fround) and uses the same random number generator. Keep the two files
// in step: any rule change in BattleSimulation.cs must be made here too.
// Phones may fuse some float operations, so a replay can drift a little from the phone's battle.
// validateSiegeReplay (ftue.ts) allows for that with a small tolerance.

const SIM_F32 = new Float32Array(1);
const simFround: (x: number) => number = typeof (Math as any).fround === 'function'
  ? (Math as any).fround
  : function (x: number): number { SIM_F32[0] = x; return SIM_F32[0]; };
const f32 = simFround;

const SIM_FIXED_STEP = f32(0.05);
const SIM_GATE_REACH_X = f32(0.6);
const SIM_ALLY_REACH = f32(0.8);
const SIM_REPOSITION_LOCK = f32(1);
const SIM_EPSILON = f32(0.00001);
const SIM_F_01 = f32(0.1);
const SIM_F_03 = f32(0.3);
const SIM_F_06 = f32(0.6);
const SIM_F_0001 = f32(0.0001);
const SIM_MAX_FLOAT = 3.4028234663852886e38;
const SIM_MAX_INPUTS = 4000;

// .NET Framework / Mono System.Random(int seed): Knuth's subtractive generator.
class NetRandom {
  private seedArray: number[] = [];
  private inext = 0;
  private inextp = 21;

  constructor(seed: number) {
    const MBIG = 2147483647, MSEED = 161803398;
    seed = seed | 0;
    const subtraction = seed === -2147483648 ? 2147483647 : Math.abs(seed);
    let mj = (MSEED - subtraction) | 0; // C# int arithmetic wraps around: keep every step in 32 bits
    for (let i = 0; i < 56; i++) this.seedArray.push(0);
    this.seedArray[55] = mj;
    let mk = 1;
    for (let i = 1; i < 55; i++) {
      const ii = (21 * i) % 55;
      this.seedArray[ii] = mk;
      mk = (mj - mk) | 0;
      if (mk < 0) mk = (mk + MBIG) | 0;
      mj = this.seedArray[ii];
    }
    for (let k = 1; k < 5; k++) {
      for (let i = 1; i < 56; i++) {
        this.seedArray[i] = (this.seedArray[i] - this.seedArray[1 + (i + 30) % 55]) | 0;
        if (this.seedArray[i] < 0) this.seedArray[i] = (this.seedArray[i] + MBIG) | 0;
      }
    }
  }

  private internalSample(): number {
    const MBIG = 2147483647;
    let a = this.inext, b = this.inextp;
    if (++a >= 56) a = 1;
    if (++b >= 56) b = 1;
    let ret = (this.seedArray[a] - this.seedArray[b]) | 0;
    if (ret === MBIG) ret--;
    if (ret < 0) ret = (ret + MBIG) | 0;
    this.seedArray[a] = ret;
    this.inext = a;
    this.inextp = b;
    return ret;
  }

  nextDouble(): number { return this.internalSample() * (1.0 / 2147483647); }
  next(maxValue: number): number { return Math.floor(this.nextDouble() * maxValue); }
}

interface SimVec { x: number; y: number }
function sv(x: number, y: number): SimVec { return { x: f32(x), y: f32(y) }; }
function svSub(a: SimVec, b: SimVec): SimVec { return { x: f32(a.x - b.x), y: f32(a.y - b.y) }; }
function svAdd(a: SimVec, b: SimVec): SimVec { return { x: f32(a.x + b.x), y: f32(a.y + b.y) }; }
function svMul(a: SimVec, k: number): SimVec { return { x: f32(a.x * k), y: f32(a.y * k) }; }
function svSqr(a: SimVec): number { return f32(f32(a.x * a.x) + f32(a.y * a.y)); }
function svMag(a: SimVec): number { return f32(Math.sqrt(svSqr(a))); }
function svNorm(a: SimVec): SimVec { const m = svMag(a); return m > SIM_EPSILON ? { x: f32(a.x / m), y: f32(a.y / m) } : { x: 0, y: 0 }; }
function svDot(a: SimVec, b: SimVec): number { return f32(f32(a.x * b.x) + f32(a.y * b.y)); }

// One recorded player action. s = how many simulation steps had run when it happened.
// k: place (h, p) | start | build (p, t) | upgrade (p) | cast (h, x, y in hundredths of a unit).
interface BattleInput { s: number; k: string; h?: number; p?: string; t?: string; x?: number; y?: number }

interface SimUlt { shape: string; damageMultiplier: number; radius: number; length: number; castRange: number; cooldownSec: number; initialChargeSec: number; stunSec: number; attackBuffPercent: number; buffSec: number }
interface SimHeroDef { heroId: string; attack: number; attackSpeed: number; range: number; ultimate: SimUlt }
interface SimSpawn { count: number; hp: number; speed: number; damage: number; targetsAllies: boolean; isBoss: boolean; gold: number }
interface SimAllyDef { name: string; hp: number; x: number; y: number; required: boolean; attack: number; blockRadius: number }
interface SimTowerDef { id: string; cost: number[]; damage: number[]; attackSpeed: number; range: number; splash: number }
interface SimPoint { id: string; x: number; y: number }
interface SimConfig {
  winCondition: string; gateMaxHp: number; laneLength: number; timeLimitSec: number;
  points: SimPoint[]; heroes: SimHeroDef[]; allies: SimAllyDef[];
  waves: { startAtSec: number; spawnIntervalSec: number; spawns: SimSpawn[] }[];
  paths: SimVec[][]; towers: SimTowerDef[]; startGold: number; goldPerSec: number;
}

// The client reads the config with JsonUtility: float fields become 32-bit floats, int fields ints.
function simConfigOf(c: any): SimConfig {
  const num = (v: any) => f32(Number(v) || 0);
  const int = (v: any) => { const n = Number(v) || 0; return n < 0 ? Math.ceil(n) : Math.floor(n); };
  const ultOf = (u: any): SimUlt => ({
    shape: String((u || {}).shape || ''), damageMultiplier: num((u || {}).damageMultiplier), radius: num((u || {}).radius), length: num((u || {}).length),
    castRange: num((u || {}).castRange), cooldownSec: num((u || {}).cooldownSec), initialChargeSec: num((u || {}).initialChargeSec),
    stunSec: num((u || {}).stunSec), attackBuffPercent: num((u || {}).attackBuffPercent), buffSec: num((u || {}).buffSec)
  });
  return {
    winCondition: String(c.winCondition || ''), gateMaxHp: num(c.gateMaxHp), laneLength: num(c.laneLength), timeLimitSec: num(c.timeLimitSec),
    points: (c.defensePoints || []).map((p: any) => ({ id: String(p.id), x: num(p.x), y: num(p.y) })),
    heroes: (c.heroes || []).map((h: any) => ({ heroId: String(h.heroId), attack: num(h.attack), attackSpeed: num(h.attackSpeed), range: num(h.range), ultimate: ultOf(h.ultimate) })),
    allies: (c.allies || []).map((a: any) => ({ name: String(a.name || ''), hp: num(a.hp), x: num(a.x), y: num(a.y), required: !!a.required, attack: num(a.attack), blockRadius: num(a.blockRadius) })),
    waves: (c.waves || []).map((w: any) => ({
      startAtSec: num(w.startAtSec), spawnIntervalSec: num(w.spawnIntervalSec),
      spawns: (w.spawns || []).map((s: any) => ({ count: int(s.count), hp: num(s.hp), speed: num(s.speed), damage: num(s.damage), targetsAllies: !!s.targetsAllies, isBoss: !!s.isBoss, gold: int(s.gold) }))
    })),
    paths: (c.paths || []).map((p: any) => (p.points || []).map((q: any) => sv(Number(q.x) || 0, Number(q.y) || 0))),
    towers: (c.towers || []).map((t: any) => ({ id: String(t.id), cost: (t.cost || []).map(int), damage: (t.damage || []).map(num), attackSpeed: num(t.attackSpeed), range: num(t.range), splash: num(t.splash) })),
    startGold: int(c.startGold), goldPerSec: num(c.goldPerSec)
  };
}

interface SimHero { def: SimHeroDef; pointId: string; pos: SimVec; attackCooldown: number; charge: number; lock: number }
interface SimEnemy { id: number; def: SimSpawn; wave: number; pos: SimVec; hp: number; stun: number; path: number; waypoint: number; offset: SimVec; rewarded: boolean }
interface SimAlly { def: SimAllyDef; pos: SimVec; hp: number; attackCooldown: number }
interface SimTower { def: SimTowerDef; pointId: string; pos: SimVec; level: number; cooldown: number }
interface SimSlot { at: number; wave: number; def: SimSpawn; seq: number }

class SiegeSim {
  readonly cfg: SimConfig;
  heroes: SimHero[] = [];
  enemies: SimEnemy[] = [];
  allies: SimAlly[] = [];
  towers: SimTower[] = [];
  queue: SimSlot[] = [];
  inputs: BattleInput[] = [];
  gold = 0;
  goldCarry = 0;
  time = 0;
  gateHp = 0;
  started = false;
  outcome: 'in_progress' | 'victory' | 'defeat' = 'in_progress';
  defeatReason = '';
  ultimatesUsed = 0;
  buffTimer = 0;
  buffPercent = 0;
  steps = 0;
  private rng: NetRandom;
  private nextId = 0;

  constructor(config: any, seed: number) {
    this.cfg = simConfigOf(config);
    this.rng = new NetRandom(seed);
    this.gateHp = this.cfg.gateMaxHp;
    this.gold = Math.max(0, this.cfg.startGold);
    const pts = this.cfg.points;
    this.cfg.heroes.forEach((def, i) => {
      const p = pts[Math.min(i, pts.length - 1)];
      this.heroes.push({ def: def, pointId: p.id, pos: { x: p.x, y: p.y }, attackCooldown: 0, charge: def.ultimate.initialChargeSec, lock: 0 });
    });
    this.cfg.allies.forEach((a) => this.allies.push({ def: a, pos: { x: a.x, y: a.y }, hp: a.hp, attackCooldown: f32(0.5) }));
    let seq = 0;
    this.cfg.waves.forEach((w, wi) => {
      let t = w.startAtSec;
      w.spawns.forEach((s) => {
        for (let n = 0; n < s.count; n++) { this.queue.push({ at: t, wave: wi, def: s, seq: seq++ }); t = f32(t + w.spawnIntervalSec); }
      });
    });
    this.queue.sort((a, b) => (a.at - b.at) || (a.seq - b.seq)); // the client sorts the same way (stable on ties)
  }

  get attackMult(): number { return this.buffTimer > 0 ? f32(1 + f32(this.buffPercent / 100)) : 1; }
  private point(id: string): SimPoint | null { return this.cfg.points.filter((p) => p.id === id)[0] || null; }
  occupied(id: string, except = -1): boolean { for (let i = 0; i < this.heroes.length; i++) if (i !== except && this.heroes[i].pointId === id) return true; return false; }
  towerAt(id: string): SimTower | null { return this.towers.filter((t) => t.pointId === id)[0] || null; }

  placeHero(h: number, pointId: string): boolean {
    if (this.outcome !== 'in_progress' || h < 0 || h >= this.heroes.length) return false;
    const p = this.point(pointId);
    if (!p || this.occupied(pointId, h) || this.towerAt(pointId)) return false;
    const hero = this.heroes[h];
    this.inputs.push({ s: this.steps, k: 'place', h: h, p: pointId });
    if (hero.pointId === pointId) return true;
    hero.pointId = pointId;
    hero.pos = { x: p.x, y: p.y };
    if (this.started) hero.lock = SIM_REPOSITION_LOCK;
    return true;
  }

  start(): void {
    if (!this.started) this.inputs.push({ s: this.steps, k: 'start' });
    this.started = true;
  }

  buildTower(pointId: string, towerId: string): boolean {
    if (this.outcome !== 'in_progress') return false;
    const def = this.cfg.towers.filter((t) => t.id === towerId)[0];
    if (!def || !def.cost.length) return false;
    const p = this.point(pointId);
    if (!p || this.occupied(pointId) || this.towerAt(pointId) || this.gold < def.cost[0]) return false;
    this.gold -= def.cost[0];
    this.towers.push({ def: def, pointId: pointId, pos: { x: p.x, y: p.y }, level: 1, cooldown: SIM_F_03 });
    this.inputs.push({ s: this.steps, k: 'build', p: pointId, t: towerId });
    return true;
  }

  nextCost(t: SimTower): number { return t.level < t.def.cost.length && t.level < t.def.damage.length ? t.def.cost[t.level] : -1; }
  towerDamage(t: SimTower): number { return t.def.damage[Math.min(Math.max(t.level - 1, 0), t.def.damage.length - 1)]; }

  upgradeTower(pointId: string): boolean {
    if (this.outcome !== 'in_progress') return false;
    const t = this.towerAt(pointId);
    if (!t) return false;
    const cost = this.nextCost(t);
    if (cost < 0 || this.gold < cost) return false;
    this.gold -= cost;
    t.level++;
    this.inputs.push({ s: this.steps, k: 'upgrade', p: pointId });
    return true;
  }

  clampCast(h: number, target: SimVec): SimVec {
    const hero = this.heroes[h];
    let off = svSub(target, hero.pos);
    const max = hero.def.ultimate.castRange;
    if (svMag(off) > max) off = svMul(svNorm(off), max);
    return svAdd(hero.pos, off);
  }

  static inArea(from: SimVec, target: SimVec, u: SimUlt, p: SimVec): boolean {
    if (u.shape === 'line') {
      let dir = svSub(target, from);
      if (svSqr(dir) < SIM_F_0001) dir = { x: 1, y: 0 };
      dir = svNorm(dir);
      const rel = svSub(p, from);
      const along = svDot(rel, dir);
      if (along < 0 || along > u.length) return false;
      return Math.abs(f32(f32(rel.x * dir.y) - f32(rel.y * dir.x))) <= u.radius;
    }
    return svSqr(svSub(p, target)) <= f32(u.radius * u.radius);
  }

  // qx, qy: the aim point in hundredths of a unit, exactly as the client records it.
  castUltimate(h: number, qx: number, qy: number): boolean {
    if (!this.started || this.outcome !== 'in_progress' || h < 0 || h >= this.heroes.length) return false;
    const hero = this.heroes[h];
    if (hero.charge > 0) return false;
    qx = Math.round(qx); qy = Math.round(qy);
    this.inputs.push({ s: this.steps, k: 'cast', h: h, x: qx, y: qy });
    const u = hero.def.ultimate;
    const target = this.clampCast(h, { x: f32(qx / 100), y: f32(qy / 100) });
    const dmg = f32(f32(hero.def.attack * u.damageMultiplier) * this.attackMult);
    for (const e of this.enemies) {
      if (e.hp <= 0 || !SiegeSim.inArea(hero.pos, target, u, e.pos)) continue;
      this.damage(e, dmg);
      if (u.stunSec > 0) e.stun = Math.max(e.stun, u.stunSec);
    }
    if (u.attackBuffPercent > 0) { this.buffPercent = u.attackBuffPercent; this.buffTimer = u.buffSec; }
    hero.charge = u.cooldownSec;
    this.ultimatesUsed++;
    this.checkOutcome();
    return true;
  }

  private damage(e: SimEnemy, amount: number): void {
    if (e.hp <= 0 || amount <= 0) return;
    e.hp = f32(e.hp - amount);
    if (e.hp <= 0 && !e.rewarded) { e.rewarded = true; this.gold += e.def.gold; }
  }

  step(): void {
    const dt = SIM_FIXED_STEP;
    const cfg = this.cfg;
    this.steps++;
    this.time = f32(this.time + dt);
    if (this.buffTimer > 0) this.buffTimer = f32(this.buffTimer - dt);
    if (cfg.goldPerSec > 0) {
      this.goldCarry = f32(this.goldCarry + f32(cfg.goldPerSec * dt));
      const whole = Math.floor(this.goldCarry);
      if (whole > 0) { this.gold += whole; this.goldCarry = f32(this.goldCarry - whole); }
    }

    while (this.queue.length && this.queue[0].at <= this.time) {
      const slot = this.queue.shift() as SimSlot;
      if (cfg.paths.length) {
        const path = slot.def.isBoss ? Math.floor(cfg.paths.length / 2) : this.rng.next(cfg.paths.length);
        const first = cfg.paths[path][0];
        const offset: SimVec = { x: 0, y: f32(this.rng.nextDouble() * 0.5 - 0.25) };
        this.enemies.push({ id: this.nextId++, def: slot.def, wave: slot.wave, pos: svAdd(first, offset), hp: slot.def.hp, stun: 0, path: path, waypoint: 1, offset: offset, rewarded: false });
        continue;
      }
      const laneY = slot.def.isBoss ? 0 : f32(this.rng.nextDouble() * 5.0 - 2.5);
      this.enemies.push({ id: this.nextId++, def: slot.def, wave: slot.wave, pos: { x: cfg.laneLength, y: laneY }, hp: slot.def.hp, stun: 0, path: -1, waypoint: 0, offset: { x: 0, y: 0 }, rewarded: false });
    }

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (e.stun > 0) { e.stun = f32(e.stun - dt); continue; }
      const ally = e.def.targetsAllies ? this.nearestAlly(e.pos) : null;
      if (ally) {
        const to = svSub(ally.pos, e.pos);
        const mag = svMag(to);
        if (mag <= SIM_ALLY_REACH) ally.hp = f32(ally.hp - f32(e.def.damage * dt));
        else e.pos = svAdd(e.pos, svMul(svNorm(to), Math.min(f32(e.def.speed * dt), mag)));
        continue;
      }
      const blocker = this.blockingAlly(e.pos);
      if (blocker) { blocker.hp = f32(blocker.hp - f32(e.def.damage * dt)); continue; }
      if (e.path >= 0) {
        const pts = cfg.paths[e.path];
        if (e.waypoint < pts.length) {
          const last = e.waypoint === pts.length - 1;
          const goal = last ? { x: pts[e.waypoint].x, y: pts[e.waypoint].y } : svAdd(pts[e.waypoint], e.offset);
          const to = svSub(goal, e.pos);
          const stepLen = f32(e.def.speed * dt);
          if (svMag(to) <= stepLen) { e.pos = goal; e.waypoint++; }
          else e.pos = svAdd(e.pos, svMul(svNorm(to), stepLen));
        } else if (cfg.gateMaxHp > 0) {
          this.gateHp = Math.max(0, f32(this.gateHp - f32(e.def.damage * dt)));
        }
        continue;
      }
      if (e.pos.x > SIM_GATE_REACH_X) e.pos = { x: Math.max(SIM_GATE_REACH_X, f32(e.pos.x - f32(e.def.speed * dt))), y: e.pos.y };
      else if (cfg.gateMaxHp > 0) this.gateHp = Math.max(0, f32(this.gateHp - f32(e.def.damage * dt)));
    }

    for (const a of this.allies) {
      if (a.hp <= 0 || a.def.attack <= 0) continue;
      if (a.attackCooldown > 0) a.attackCooldown = f32(a.attackCooldown - dt);
      let foe: SimEnemy | null = null;
      const r = f32(a.def.blockRadius + SIM_F_03);
      let best = f32(r * r);
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const d = svSqr(svSub(e.pos, a.pos));
        if (d <= best) { best = d; foe = e; }
      }
      if (!foe || a.attackCooldown > 0) continue;
      this.damage(foe, a.def.attack);
      a.attackCooldown = 1;
    }

    for (const t of this.towers) {
      if (t.cooldown > 0) t.cooldown = f32(t.cooldown - dt);
      if (t.cooldown > 0) continue;
      let target: SimEnemy | null = null;
      let bestX = SIM_MAX_FLOAT;
      const rangeSq = f32(t.def.range * t.def.range);
      for (const e of this.enemies) {
        if (e.hp <= 0 || svSqr(svSub(e.pos, t.pos)) > rangeSq) continue;
        if (e.pos.x < bestX) { bestX = e.pos.x; target = e; }
      }
      if (!target) continue;
      const dmg = f32(this.towerDamage(t) * this.attackMult);
      const at = target.pos;
      this.damage(target, dmg);
      if (t.def.splash > 0) {
        const r2 = f32(t.def.splash * t.def.splash);
        for (const e of this.enemies) if (e !== target && e.hp > 0 && svSqr(svSub(e.pos, at)) <= r2) this.damage(e, f32(dmg * SIM_F_06));
      }
      t.cooldown = f32(1 / Math.max(SIM_F_01, t.def.attackSpeed));
    }

    const mult = this.attackMult;
    for (const h of this.heroes) {
      if (h.charge > 0) h.charge = Math.max(0, f32(h.charge - dt));
      if (h.lock > 0) { h.lock = f32(h.lock - dt); continue; }
      h.attackCooldown = f32(h.attackCooldown - dt);
      if (h.attackCooldown > 0) continue;
      let target: SimEnemy | null = null;
      let bestX = SIM_MAX_FLOAT;
      const rangeSq = f32(h.def.range * h.def.range);
      for (const e of this.enemies) {
        if (e.hp <= 0 || svSqr(svSub(e.pos, h.pos)) > rangeSq) continue;
        if (e.pos.x < bestX) { bestX = e.pos.x; target = e; }
      }
      if (!target) continue;
      this.damage(target, f32(h.def.attack * mult));
      h.attackCooldown = f32(1 / Math.max(SIM_F_01, h.def.attackSpeed));
    }

    this.checkOutcome();
  }

  private blockingAlly(at: SimVec): SimAlly | null {
    for (const a of this.allies) {
      if (a.hp <= 0 || a.def.blockRadius <= 0) continue;
      if (svSqr(svSub(a.pos, at)) <= f32(a.def.blockRadius * a.def.blockRadius)) return a;
    }
    return null;
  }

  private nearestAlly(from: SimVec): SimAlly | null {
    let best: SimAlly | null = null;
    let bestD = SIM_MAX_FLOAT;
    for (const a of this.allies) {
      if (a.hp <= 0) continue;
      const d = svSqr(svSub(a.pos, from));
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  waveCleared(w: number): boolean {
    if (this.queue.some((s) => s.wave === w)) return false;
    let any = false;
    for (const e of this.enemies) { if (e.wave !== w) continue; any = true; if (e.hp > 0) return false; }
    return any;
  }

  get wavesCleared(): number { let n = 0; for (let w = 0; w < this.cfg.waves.length; w++) { if (this.waveCleared(w)) n++; else break; } return n; }

  get bossDefeated(): boolean {
    if (this.queue.some((s) => s.def.isBoss)) return false;
    let any = false;
    for (const e of this.enemies) { if (!e.def.isBoss) continue; any = true; if (e.hp > 0) return false; }
    return any;
  }

  get requiredAlliesAlive(): boolean { return this.allies.every((a) => !a.def.required || a.hp > 0); }
  get guardAlive(): boolean { const g = this.allies.filter((a) => !a.def.required); return g.length > 0 && g.every((a) => a.hp > 0); }

  // Share of enemy HP still standing (alive or not yet arrived), for the whole battle or one wave.
  remainingShare(wave?: number): number {
    let total = 0, left = 0;
    this.cfg.waves.forEach((w, wi) => {
      if (wave !== undefined && wi !== wave) return;
      w.spawns.forEach((s) => { total += s.hp * s.count; });
    });
    this.queue.forEach((q) => { if (wave === undefined || q.wave === wave) left += q.def.hp; });
    this.enemies.forEach((e) => { if ((wave === undefined || e.wave === wave) && e.hp > 0) left += e.hp; });
    return total > 0 ? left / total : 0;
  }

  private checkOutcome(): void {
    if (this.outcome !== 'in_progress') return;
    const cfg = this.cfg;
    if (cfg.gateMaxHp > 0 && this.gateHp <= 0) { this.lose('The gate has fallen.'); return; }
    for (const a of this.allies) if (a.def.required && a.hp <= 0) { this.lose(`${a.def.name} has fallen.`); return; }
    let won = false;
    const gateOk = cfg.gateMaxHp <= 0 || this.gateHp > 0;
    if (cfg.winCondition === 'boss_defeated_gate_standing') won = this.bossDefeated && gateOk;
    else if (cfg.winCondition === 'commander_defeated_ally_alive') won = this.bossDefeated && this.requiredAlliesAlive;
    else if (cfg.winCondition === 'final_wave_gate_standing') won = !this.queue.length && this.enemies.every((e) => e.hp <= 0) && gateOk;
    if (won) { this.outcome = 'victory'; return; }
    if (this.time >= cfg.timeLimitSec) this.lose('Time ran out.');
  }

  private lose(reason: string): void { this.outcome = 'defeat'; this.defeatReason = reason; }

  // The aim point that hits the most enemies now (the tests' Smart bot, also used by dev autoplay).
  bestUltimateTarget(h: number): { x: number; y: number; hits: number } {
    const hero = this.heroes[h];
    let best = { x: f32(hero.pos.x + 4), y: hero.pos.y };
    let bestHits = 0, bestScore = -1;
    for (const c of this.enemies) {
      if (c.hp <= 0) continue;
      const target = this.clampCast(h, c.pos);
      let hits = 0, score = 0;
      for (const e of this.enemies) {
        if (e.hp <= 0 || !SiegeSim.inArea(hero.pos, target, hero.def.ultimate, e.pos)) continue;
        hits++;
        score = f32(score + f32(f32(1 + (e.def.isBoss ? 3 : 0)) + f32(Math.max(0, f32(10 - e.pos.x)) * SIM_F_01)));
      }
      if (score > bestScore) { bestScore = score; best = target; bestHits = hits; }
    }
    return { x: best.x, y: best.y, hits: bestHits };
  }

  report(): { outcome: string; gateHp: number; wavesCleared: number; bossDefeated: boolean; requiredAllyAlive: boolean; guardAlive: boolean; ultimatesUsed: number; steps: number } {
    return {
      outcome: this.outcome === 'victory' ? 'victory' : 'defeat', gateHp: Math.floor(this.gateHp), wavesCleared: this.wavesCleared,
      bossDefeated: this.bossDefeated, requiredAllyAlive: this.requiredAlliesAlive, guardAlive: this.guardAlive, ultimatesUsed: this.ultimatesUsed, steps: this.steps
    };
  }
}

// Replays recorded inputs. Stops when the battle ends, at maxSteps (the steps the client says it
// ran), or at the time limit.
function replaySiege(config: any, seed: number, inputs: BattleInput[], maxSteps: number): SiegeSim {
  if (!Array.isArray(inputs) || inputs.length > SIM_MAX_INPUTS) throw new Error('The battle record is not valid.');
  const sim = new SiegeSim(config, seed);
  const cap = Math.min(Math.max(0, Math.floor(maxSteps || 0)) || Infinity, Math.ceil(sim.cfg.timeLimitSec / SIM_FIXED_STEP) + 40);
  let i = 0, lastStep = 0;
  for (;;) {
    while (i < inputs.length) {
      const inp = inputs[i] || ({} as BattleInput);
      const s = Math.floor(Number(inp.s) || 0);
      if (s < lastStep) throw new Error('The battle record is not valid.');
      if (s > sim.steps) break;
      lastStep = s;
      i++;
      const k = String(inp.k || '');
      if (k === 'place') sim.placeHero(Math.floor(Number(inp.h) || 0), String(inp.p || ''));
      else if (k === 'start') sim.start();
      else if (k === 'build') sim.buildTower(String(inp.p || ''), String(inp.t || ''));
      else if (k === 'upgrade') sim.upgradeTower(String(inp.p || ''));
      else if (k === 'cast') sim.castUltimate(Math.floor(Number(inp.h) || 0), Number(inp.x) || 0, Number(inp.y) || 0);
    }
    if (!sim.started || sim.outcome !== 'in_progress' || sim.steps >= cap) break;
    sim.step();
  }
  return sim;
}

// Dev tools: plays the battle with the client tests' bots and returns the record a client would send.
// bot: smart (Ultimates at the densest group), builder (also builds and upgrades towers), idle.
function autoplaySiege(config: any, seed: number, bot: string, stopAtStep?: number, untilWaves?: number): SiegeSim {
  const sim = new SiegeSim(config, seed);
  sim.start();
  const kinds = ['archer', 'cannon', 'archer'];
  const cap = Math.ceil(sim.cfg.timeLimitSec / SIM_FIXED_STEP) + 40;
  while (sim.outcome === 'in_progress' && sim.steps < cap && !(stopAtStep && sim.steps >= stopAtStep) && !(untilWaves && sim.wavesCleared >= untilWaves)) {
    sim.step();
    if (sim.steps % 2 !== 0) continue; // the bots act every 0.1 s, like the EditMode tests
    if (bot === 'builder') {
      let built = 0, did = false;
      for (const p of sim.cfg.points) {
        if (sim.occupied(p.id)) continue;
        if (sim.towerAt(p.id)) { built++; continue; }
        sim.buildTower(p.id, kinds[Math.min(built, kinds.length - 1)]);
        did = true;
        break;
      }
      if (!did) {
        let low: SimTower | null = null;
        for (const t of sim.towers) if (!low || t.level < low.level) low = t;
        if (low) sim.upgradeTower(low.pointId);
      }
    }
    if (bot === 'idle') continue;
    for (let h = 0; h < sim.heroes.length; h++) {
      if (sim.heroes[h].charge > 0) continue;
      const t = sim.bestUltimateTarget(h);
      const boss = sim.enemies.some((e) => e.hp > 0 && e.def.isBoss);
      if (t.hits >= 2 || (boss && t.hits >= 1)) sim.castUltimate(h, Math.round(t.x * 100), Math.round(t.y * 100));
    }
  }
  return sim;
}
