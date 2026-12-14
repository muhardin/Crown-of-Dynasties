// Packages 27 + 38: mobile settings on the server.
//
//   * Account recovery: a one-time recovery code. Creating one links it to the account as a Nakama
//     custom ID ("cod-recovery-<code>"); the code itself is never stored by the game. On a new phone
//     the player signs in with the code (authenticate/custom, create=false), the client links the new
//     device, and creating a new code replaces the old one, so a used or leaked code can be retired.
//   * Notification settings: categories on/off, quiet hours in the player's local time, and
//     notify_due, which lists the timer notifications the player would get, each moved to the end of
//     quiet hours when it would land inside them. The phone's local notifications
//     schedule from this list; push.ts (package 50) uses the same settings for what other players do.

const RECOVERY_PREFIX = 'cod-recovery-';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const RECOVERY_GROUPS = 4;
const RECOVERY_COOLDOWN_SEC = 30;
const PROTECTION_WARNING_SEC = 1800;

const NOTIFY_CATEGORIES = ['construction', 'research', 'training', 'attacks', 'guild', 'events', 'marches'];

interface NotifySettings {
  enabled: boolean;
  categories: { [c: string]: boolean };
  quietStart: number; // minutes after local midnight
  quietEnd: number;
  tzOffsetMin: number; // local time = UTC + this
  attacksDuringQuiet: boolean;
}

function defaultNotify(): NotifySettings {
  const cats: { [c: string]: boolean } = {};
  for (let i = 0; i < NOTIFY_CATEGORIES.length; i++) cats[NOTIFY_CATEGORIES[i]] = true;
  return { enabled: true, categories: cats, quietStart: 22 * 60, quietEnd: 7 * 60, tzOffsetMin: 420, attacksDuringQuiet: true };
}

function notifyOf(state: KingdomState): NotifySettings {
  const cur = (state as any).notify as NotifySettings | undefined;
  const d = defaultNotify();
  if (!cur) return d;
  const cats: { [c: string]: boolean } = {};
  for (let i = 0; i < NOTIFY_CATEGORIES.length; i++) {
    const c = NOTIFY_CATEGORIES[i];
    cats[c] = cur.categories && typeof cur.categories[c] === 'boolean' ? cur.categories[c] : true;
  }
  return {
    enabled: cur.enabled !== false, categories: cats,
    quietStart: typeof cur.quietStart === 'number' ? cur.quietStart : d.quietStart,
    quietEnd: typeof cur.quietEnd === 'number' ? cur.quietEnd : d.quietEnd,
    tzOffsetMin: typeof cur.tzOffsetMin === 'number' ? cur.tzOffsetMin : d.tzOffsetMin,
    attacksDuringQuiet: cur.attacksDuringQuiet !== false
  };
}

// Seconds from `t` until quiet hours end, or 0 when `t` is outside them. Windows may wrap midnight;
// start == end means no quiet hours.
function quietDelay(n: NotifySettings, t: number): number {
  if (n.quietStart === n.quietEnd) return 0;
  const local = t + n.tzOffsetMin * 60;
  const secOfDay = ((local % 86400) + 86400) % 86400;
  const start = n.quietStart * 60;
  const end = n.quietEnd * 60;
  const inside = start < end ? secOfDay >= start && secOfDay < end : secOfDay >= start || secOfDay < end;
  if (!inside) return 0;
  return ((end - secOfDay) % 86400 + 86400) % 86400;
}

function notifyDue(state: KingdomState, now: number) {
  const n = notifyOf(state);
  const raw: { category: string; title: string; at: number }[] = [];
  const b: any = state.buildings;
  for (const k in b) {
    if (b[k] && b[k].upgradeFinishAt > now) {
      const def = CITY_BUILDINGS.filter((x) => x.key === k)[0];
      raw.push({ category: 'construction', title: `${def ? def.name : k} Lv.${b[k].level + 1} is finished.`, at: b[k].upgradeFinishAt });
    }
  }
  if (state.activeResearch && state.activeResearch.finishAt > now) {
    const r = researchNode(state.activeResearch.researchId);
    raw.push({ category: 'research', title: `${r ? r.name : 'Research'} is complete.`, at: state.activeResearch.finishAt });
  }
  if (state.trainingQueue && state.trainingQueue.finishAt > now) {
    raw.push({ category: 'training', title: `${state.trainingQueue.amount} ${state.trainingQueue.troopType.charAt(0).toUpperCase() + state.trainingQueue.troopType.slice(1)} are trained.`, at: state.trainingQueue.finishAt });
  }
  const sq = (state as any).specialistQueue;
  if (sq && sq.finishAt > now) raw.push({ category: 'training', title: `${sq.amount} specialists are trained.`, at: sq.finishAt });
  const healing = (state as any).healing;
  if (healing && healing.finishAt > now) raw.push({ category: 'training', title: 'Your wounded troops are healed.', at: healing.finishAt });
  for (const m of state.marches || []) if (m.returnAt > now) raw.push({ category: 'marches', title: `Your troops are home from ${m.tileLabel}.`, at: m.returnAt });
  for (const m of state.pvpMarches || []) {
    if (m.status === 'returning' && m.returnAt > now) raw.push({ category: 'marches', title: `Your troops are home from ${m.targetName}.`, at: m.returnAt });
  }
  // Half an hour before the last protection ends there is still time to raise another shield.
  const p: any = state.protection || {};
  const safeUntil = Math.max(shieldUntil(state), p.beginnerUntil || 0, p.postDefeatUntil || 0);
  if (safeUntil - PROTECTION_WARNING_SEC > now) raw.push({ category: 'attacks', title: 'Your castle protection ends in 30 minutes.', at: safeUntil - PROTECTION_WARNING_SEC });
  raw.sort((a, c) => a.at - c.at);
  return {
    enabled: n.enabled,
    items: raw.map((x) => {
      const on = n.enabled && n.categories[x.category];
      const delay = x.category === 'attacks' && n.attacksDuringQuiet ? 0 : quietDelay(n, x.at);
      return { category: x.category, title: x.title, readyAt: x.at, deliverAt: x.at + delay, heldForQuiet: delay > 0, send: on };
    })
  };
}

// What the phone should show by itself while the game is closed. Every kingdom answer carries it
// (kingdomView), so the phone's plan is never older than the last answer. Notices held for quiet
// hours would all arrive in the same minute, so several of them become one.
function phoneNotices(state: KingdomState, now: number) {
  const items: { title: string; at: number }[] = [];
  const held: { title: string; at: number }[] = [];
  for (const x of notifyDue(state, now).items) if (x.send) (x.heldForQuiet ? held : items).push({ title: x.title, at: x.deliverAt });
  const mornings: { [at: string]: { title: string; at: number }[] } = {};
  for (const h of held) (mornings[String(h.at)] = mornings[String(h.at)] || []).push(h);
  for (const k in mornings) items.push(mornings[k].length === 1 ? mornings[k][0] : { title: `${mornings[k].length} things are ready in your kingdom.`, at: mornings[k][0].at });
  items.sort((a, b) => a.at - b.at);
  return { now: now, tzOffsetMin: notifyOf(state).tzOffsetMin, items: items };
}

function notifyView(state: KingdomState) {
  const n = notifyOf(state);
  return { enabled: n.enabled, categories: NOTIFY_CATEGORIES.map((c) => ({ id: c, on: n.categories[c] })), quietStart: n.quietStart, quietEnd: n.quietEnd, tzOffsetMin: n.tzOffsetMin, attacksDuringQuiet: n.attacksDuringQuiet };
}

// ---------------------------------------------------------------- RPCs

const rpcNotifyGet: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  return respond(state, { notify: notifyView(state), due: notifyDue(state, nowSeconds()) });
};

const rpcNotifySet: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  const state = requireKingdom(ctx, nk);
  const req: any = parsePayload(payload);
  const n = notifyOf(state);
  const mins = (v: any, name: string): number => {
    const m = Math.floor(Number(v));
    if (!isFinite(m) || m < 0 || m >= 1440) throw new Error(`${name} must be a time of day (0-1439 minutes).`);
    return m;
  };
  if (typeof req.enabled === 'boolean') n.enabled = req.enabled;
  if (req.categories && typeof req.categories === 'object') {
    for (const c in req.categories) {
      if (NOTIFY_CATEGORIES.indexOf(c) < 0) throw new Error(`Unknown notification type: ${c}.`);
      n.categories[c] = !!req.categories[c];
    }
  }
  if (req.quietStart !== undefined) n.quietStart = mins(req.quietStart, 'Quiet hours start');
  if (req.quietEnd !== undefined) n.quietEnd = mins(req.quietEnd, 'Quiet hours end');
  if (req.tzOffsetMin !== undefined) {
    const tz = Math.floor(Number(req.tzOffsetMin));
    if (!isFinite(tz) || tz < -720 || tz > 840) throw new Error('Time zone offset out of range.');
    n.tzOffsetMin = tz;
  }
  if (typeof req.attacksDuringQuiet === 'boolean') n.attacksDuringQuiet = req.attacksDuringQuiet;
  (state as any).notify = { enabled: n.enabled, categories: n.categories, quietStart: n.quietStart, quietEnd: n.quietEnd, tzOffsetMin: n.tzOffsetMin, attacksDuringQuiet: n.attacksDuringQuiet };
  saveKingdom(nk, ctx.userId as string, state);
  pushSyncPrefs(nk, state); // package 50: push notices follow the same settings
  return respond(state, { notify: notifyView(state), due: notifyDue(state, nowSeconds()) });
};

function newRecoveryCode(nk: nkruntime.Nakama): string {
  const hex = (nk.uuidv4() + nk.uuidv4()).replace(/-/g, '');
  let code = '';
  for (let i = 0; i < RECOVERY_GROUPS * 4; i++) {
    code += RECOVERY_ALPHABET[parseInt(hex.substr(i * 2, 2), 16) % RECOVERY_ALPHABET.length];
    if (i % 4 === 3 && i < RECOVERY_GROUPS * 4 - 1) code += '-';
  }
  return code;
}

// Same rule as the client: ignore spaces and dashes, any case.
function recoveryCustomId(code: string): string {
  return RECOVERY_PREFIX + String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const rpcRecoveryStatus: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const acc = nk.accountGetId(ctx.userId as string);
  const has = !!(acc.customId && acc.customId.indexOf(RECOVERY_PREFIX) === 0);
  const rec = (state as any).recovery || {};
  return respond(state, { recovery: { hasCode: has, createdAt: has ? rec.createdAt || 0 : 0, devices: (acc.devices || []).length } });
};

// Shows the code once. A new code replaces (and retires) the previous one.
const rpcRecoveryCreate: nkruntime.RpcFunction = function (ctx, logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  refuseBlitz(state, 'The recovery code');
  const now = nowSeconds();
  const rec = (state as any).recovery || {};
  if (rec.createdAt && now - rec.createdAt < RECOVERY_COOLDOWN_SEC) throw new Error('A code was just made. Wait a moment before making another.');
  const acc = nk.accountGetId(ctx.userId as string);
  if (acc.customId && acc.customId.indexOf(RECOVERY_PREFIX) === 0) nk.unlinkCustom(ctx.userId as string, acc.customId);
  const code = newRecoveryCode(nk);
  nk.linkCustom(ctx.userId as string, recoveryCustomId(code));
  (state as any).recovery = { createdAt: now };
  saveKingdom(nk, ctx.userId as string, state);
  logger.info(`recovery_code_create ${ctx.userId}`);
  return respond(state, { code: code, recovery: { hasCode: true, createdAt: now, devices: (acc.devices || []).length } });
};

const rpcRecoveryRevoke: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload) {
  const state = requireKingdom(ctx, nk);
  const acc = nk.accountGetId(ctx.userId as string);
  if (!(acc.customId && acc.customId.indexOf(RECOVERY_PREFIX) === 0)) throw new Error('There is no recovery code to remove.');
  nk.unlinkCustom(ctx.userId as string, acc.customId);
  (state as any).recovery = {};
  saveKingdom(nk, ctx.userId as string, state);
  return respond(state, { recovery: { hasCode: false, createdAt: 0, devices: (acc.devices || []).length } });
};
