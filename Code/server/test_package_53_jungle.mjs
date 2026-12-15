// Package 53: Ambush Camps in the forest, day and night, castle banners (ambush.ts).
// Run against a local Nakama started with COD_DEV_TOOLS=true.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { callRpc, expectRpcError, rid } from './e2e_lib.mjs';
import { signIn, newPlayer } from './test_milestone_c_guilds.mjs';

const pass = (msg) => console.log(`[PASS] [53] ${msg}`);
const fresh = async (p) => Object.assign(p, await signIn(p.deviceId));
const call = async (p, rpc, payload) => callRpc((await fresh(p)).token, rpc, payload);
const refuse = async (p, rpc, payload, re) => expectRpcError((await fresh(p)).token, rpc, payload, re);
const player = async (tag, nation) => signIn(await newPlayer(tag, nation));
const kingdom = async (p) => (await call(p, 'get_kingdom', {})).kingdom;
const sum = (t) => t.infantry + t.ranged + t.cavalry;

// The server's own terrain and clock rules, loaded from the built module.
const mod = {};
vm.createContext(mod);
vm.runInContext(fs.readFileSync(new URL('./data/modules/index.js', import.meta.url), 'utf8'), mod);

async function attackThroughCamp(A, D, onRoute) {
  const a = (await kingdom(A)).coords;
  const d = (await kingdom(D)).coords;
  const len = Math.hypot(a.x - d.x, a.y - d.y);
  const ux = (a.x - d.x) / len;
  const uy = (a.y - d.y) / len;
  const k = onRoute ? 20 : -20; // on the route, or on the far side of the castle
  await call(D, 'dev_ambush', { moveCamp: { x: Math.round((d.x + ux * k) * 10) / 10, y: Math.round((d.y + uy * k) * 10) / 10 } });
  await call(A, 'pvp_dispatch', { requestId: rid(), kind: 'attack', targetUserId: D.userId, troops: { infantry: 1000, ranged: 0, cavalry: 0 }, dropProtection: true });
  await call(A, 'dev_pvp_arrive', { targetUserId: D.userId });
  await call(D, 'pvp_status', {});
  const reps = (await call(A, 'pvp_status', {})).pvp.reports;
  return reps.find((r) => r.kind === 'attack');
}

async function main() {
  const started = Date.now();
  console.log('=== Crown of Dynasties — package 53 (Ambush Camps, day and night, castle banners) ===');
  const [D, A, B, C] = await Promise.all([player('p53d', 'indonesia'), player('p53a', 'malaysia'), player('p53b', 'china'), player('p53c', 'japan')]);
  await call(D, 'dev_grant', { troops: 20000 });
  for (const p of [A, B, C]) await call(p, 'dev_grant', { troops: 3000 });
  await call(D, 'dev_castle_defeat', { endBeginner: true, onlyEndBeginner: true });

  // --- Day and night on Western Indonesia Time.
  const now = Math.floor(Date.now() / 1000);
  const day = (await call(D, 'map_view', { radius: 10 })).overlays.tactics.daylight;
  assert.equal(day.night, mod.isNight(now));
  assert.equal(day.ambushBonusPercent, day.night ? 50 : 0);
  const hour = (h) => Math.floor(((now + 7 * 3600) % 86400) / 3600) === h;
  assert.ok(day.changesAt > now && day.changesAt - now <= 12 * 3600);
  assert.ok([6, 18].includes(Math.floor(((day.changesAt + 7 * 3600) % 86400) / 3600)), 'day and night change at 06:00 and 18:00 WIB');
  assert.equal(mod.isNight(Date.UTC(2026, 11, 15, 12, 0) / 1000), true, '19:00 WIB is night');
  assert.equal(mod.isNight(Date.UTC(2026, 11, 15, 3, 0) / 1000), false, '10:00 WIB is day');
  void hour;
  pass(`it is ${day.night ? 'night' : 'day'} in the realm until ${new Date(day.changesAt * 1000).toISOString()}; night ambushes hit 50% harder`);

  // --- Setting up camp: forest only, near the castle, troops from home.
  const view = (await call(D, 'ambush_camp', {})).ambush;
  assert.equal(view.camp, null);
  assert.ok(view.forestSpots.length >= 1, 'forest near the castle');
  for (const s of view.forestSpots) assert.equal(mod.terrainAt(s), 'forest');
  const dc = (await kingdom(D)).coords;
  let plains = null;
  for (let dx = -50; dx <= 50 && !plains; dx += 5) for (let dy = -50; dy <= 50 && !plains; dy += 5) {
    const pt = { x: dc.x + dx, y: dc.y + dy };
    if (Math.hypot(dx, dy) <= 55 && mod.terrainAt(pt) !== 'forest') plains = pt;
  }
  const spot = view.forestSpots[0];
  const troops = { infantry: 3000, ranged: 2000, cavalry: 0 };
  if (plains) await refuse(D, 'ambush_camp', { requestId: rid(), x: plains.x, y: plains.y, troops }, /only in forest/);
  await refuse(D, 'ambush_camp', { requestId: rid(), x: dc.x + 200, y: dc.y, troops }, /within 60/);
  await refuse(D, 'ambush_camp', { requestId: rid(), x: spot.x, y: spot.y, troops: { infantry: 50, ranged: 0, cavalry: 0 } }, /at least 100/);
  await refuse(D, 'ambush_camp', { requestId: rid(), x: spot.x, y: spot.y, troops: { infantry: 999999, ranged: 0, cavalry: 0 } }, /do not have those troops/);
  const before = await call(D, 'troop_status', {});
  const campId = rid();
  const camped = await call(D, 'ambush_camp', { requestId: campId, x: spot.x, y: spot.y, troops });
  assert.equal(camped.result.camped, true);
  assert.equal(camped.ambush.camp.strikesLeft, 3);
  assert.ok(camped.ambush.camp.power > 0);
  const after = await call(D, 'troop_status', {});
  assert.equal(after.status.home.infantry, before.status.home.infantry - 3000);
  assert.equal(after.status.totalCount, before.status.totalCount, 'camp troops still count as yours');
  assert.equal(sum(after.status.ambush), 5000);
  const again = await call(D, 'ambush_camp', { requestId: campId, x: spot.x, y: spot.y, troops });
  assert.equal(again.result.camped, true, 'the same requestId does not camp twice');
  assert.equal((await call(D, 'troop_status', {})).status.home.infantry, after.status.home.infantry);
  await refuse(D, 'ambush_camp', { requestId: rid(), x: spot.x, y: spot.y, troops }, /already have an Ambush Camp/);
  const ov = (await call(D, 'map_view', { radius: 10 })).overlays.tactics.ambush;
  assert.equal(ov.x, spot.x);
  assert.equal((await call(A, 'map_view', { x: spot.x, y: spot.y, radius: 10 })).overlays.tactics.ambush, null, 'others do not see the camp');
  pass(`camp of 5,000 in the forest at (${spot.x},${spot.y}), ${camped.ambush.camp.power.toLocaleString()} power; plains, far spots, too few or missing troops are refused; hidden from others`);

  // --- An attack off the route is not ambushed.
  const miss = await attackThroughCamp(A, D, false);
  assert.ok(!/ambush/i.test(miss.lines[0]), miss.lines[0]);
  assert.equal(miss.factors.ambushCut, 0);
  pass('an attack from the other side passes the camp unharmed');

  // --- Attacks on the route are ambushed; the third strike sends the camp home.
  const night = mod.isNight(Math.floor(Date.now() / 1000));
  const hit1 = await attackThroughCamp(B, D, true);
  assert.match(hit1.lines[0], night ? /A night ambush from the forest/ : /An ambush from the forest/);
  assert.ok(hit1.factors.ambushCut > 0 && hit1.factors.ambushCut <= Math.round(hit1.factors.power * (night ? 0.35 : 0.25)));
  const defRep = (await call(D, 'pvp_status', {})).pvp.reports.find((r) => r.kind === 'defense');
  assert.match(defRep.lines[0], /ambush/i);
  let camp = (await call(D, 'ambush_camp', {})).ambush.camp;
  assert.equal(camp.strikesLeft, 2);
  assert.equal(sum(camp.troops), 4500, '10% of the camp is wounded');
  assert.equal(camp.struck.length, 1);
  await attackThroughCamp(C, D, true);
  const home0 = (await call(D, 'troop_status', {})).status.home;
  const hit3 = await attackThroughCamp(A, D, true);
  assert.match(hit3.lines[0], /last blow/);
  assert.equal((await call(D, 'ambush_camp', {})).ambush.camp, null);
  const home1 = (await call(D, 'troop_status', {})).status.home;
  assert.ok(home1.infantry > home0.infantry - 2000, 'the camp came home after its third ambush');
  pass(`attacks on the route lose ${hit1.factors.ambushCut.toLocaleString()} of ${hit1.factors.power.toLocaleString()} power${night ? ' (night)' : ''}; 10% of the camp is wounded each time; after 3 ambushes it goes home`);

  // --- Dismiss and expiry bring the troops home.
  const spot2 = view.forestSpots[view.forestSpots.length - 1];
  const h0 = (await call(D, 'troop_status', {})).status.home;
  await call(D, 'ambush_camp', { requestId: rid(), x: spot2.x, y: spot2.y, troops: { infantry: 500, ranged: 0, cavalry: 0 } });
  const dis = await call(D, 'ambush_camp', { requestId: rid(), dismiss: true });
  assert.equal(dis.result.troops.infantry, 500);
  assert.equal((await call(D, 'troop_status', {})).status.home.infantry, h0.infantry);
  await refuse(D, 'ambush_camp', { requestId: rid(), dismiss: true }, /no Ambush Camp/);
  await call(D, 'ambush_camp', { requestId: rid(), x: spot2.x, y: spot2.y, troops: { infantry: 400, ranged: 0, cavalry: 0 } });
  await call(D, 'dev_ambush', { endIn: 0 });
  const k = await kingdom(D);
  assert.equal(k.troops.infantry, h0.infantry, 'an ended camp comes home on the next visit');
  pass('Call home returns the troops at once; a camp that ran its 6 hours comes home by itself');

  // --- Castle banners.
  await refuse(D, 'castle_banner', { kind: 'pirates' }, /castle banners/);
  await refuse(D, 'castle_banner', { kind: 'recruiting' }, /Join or found a Guild/);
  const raised = await call(D, 'castle_banner', { kind: 'war' });
  assert.equal(raised.banner.text, 'Ready for war');
  assert.equal(raised.kinds.length, 6);
  const seen = (await call(A, 'map_view', { x: dc.x, y: dc.y, radius: 5 })).castles.find((c) => c.ownerUserId === D.userId);
  assert.equal(seen.banner, 'war');
  await refuse(D, 'castle_banner', { kind: 'trade' }, /change your banner again in/);
  await call(D, 'dev_ambush', { bannerCooldown: false });
  await call(D, 'castle_banner', { kind: 'trade' });
  assert.equal((await call(A, 'map_view', { x: dc.x, y: dc.y, radius: 5 })).castles.find((c) => c.ownerUserId === D.userId).banner, 'trade');
  await call(D, 'castle_banner', { kind: '' });
  assert.equal((await call(A, 'map_view', { x: dc.x, y: dc.y, radius: 5 })).castles.find((c) => c.ownerUserId === D.userId).banner, '');
  pass('banners show over the castle for everyone; one change per 10 minutes; Recruiting! needs a Guild; lowering is always allowed');

  console.log(`=== package 53 passed in ${Math.round((Date.now() - started) / 1000)}s ===`);
}

main().catch((e) => { console.error(e); process.exit(1); });
