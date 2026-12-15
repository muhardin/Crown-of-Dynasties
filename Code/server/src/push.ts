// Package 50: push notifications while the game is closed, for what other players and the calendar do.
//
//   * Timers the player starts (buildings, research, troops, marches) are planned on the phone itself
//     (phoneNotices in device_settings.ts). This file covers what the phone cannot know: an attack or a
//     scout on the castle, a Guild rally or Guild mail, and the start of the day's event.
//   * One sender: Firebase Cloud Messaging (HTTP v1). FCM also reaches iPhones once the APNs key is
//     uploaded in the Firebase console, so the server needs no Apple key of its own.
//   * The server signs in to FCM with a service account set in the runtime environment:
//     COD_FCM_PROJECT_ID, COD_FCM_CLIENT_EMAIL and COD_FCM_PRIVATE_KEY (the PEM key; "\n" may be
//     written as the two characters backslash and n). Without them nothing is sent, and every notice
//     is still decided and logged (push_log), so the rules can be tested before the account exists.
//   * The player's own notification settings decide (device_settings.ts): types on or off, and quiet
//     hours, which hold a notice until they end. Attacks come through quiet hours unless the player
//     turned that off. Several notices held for one morning arrive as one.
//   * Texts are written in the phone's language as it was when the device registered (en, id, ms;
//     other languages get English), because the game is not running to translate them.

const PUSH_DEVICES = 'push_devices'; // per player, key 'devices'
const PUSH_OUTBOX = 'push_outbox'; // system user, key 'queue': notices held for quiet hours
const PUSH_SYSTEM = 'push_system'; // system user: 'fcm_auth' (access token), 'event_day'
const PUSH_LOG = 'push_log'; // per player, key 'log': the last notices decided, for support and tests
const PUSH_MAX_DEVICES = 5;
const PUSH_LOG_KEEP = 20;
const PUSH_OUTBOX_MAX = 5000;
const PUSH_FLUSH_LIMIT = 300;
const PUSH_GUILD_COOLDOWN_SEC = 600; // at most one Guild mail push per player in 10 minutes
const PUSH_PLATFORMS = ['android', 'ios'];
const PUSH_LANGS = ['en', 'id', 'ms'];
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const FCM_TOKEN_URL = 'https://oauth2.googleapis.com/token';

interface PushPrefs { enabled: boolean; categories: { [c: string]: boolean }; quietStart: number; quietEnd: number; tzOffsetMin: number; attacksDuringQuiet: boolean }
interface PushDevice { token: string; platform: string; at: number }
interface PushDoc { devices: PushDevice[]; lang: string; prefs: PushPrefs | null; lastGuildAt?: number }
interface PushNotice { userId: string; category: string; title: string; body: string; deliverAt: number; id: string }
interface PushLogEntry { at: number; category: string; title: string; body: string; result: string; deliverAt: number }

// --------------------------------------------------------------------------- texts

type PushTextKey = 'attack' | 'scout' | 'rally' | 'guild_mail' | 'event' | 'held_many' | 'meteor_lost';
const PUSH_TEXTS: { [lang: string]: { [k: string]: [string, string] } } = {
  en: {
    attack: ['Your castle is under attack', '{name} is marching on your castle and arrives in {min} min.'],
    scout: ['Scouts at your castle', '{name} sent scouts to your castle. They arrive in {min} min.'],
    rally: ['Guild rally', '{name} opened a rally on {target}. Departure in {min} min.'],
    guild_mail: ['Guild mail', '{name}: {title}'],
    event: ['Today\'s event', '{event} has started. {detail}'],
    held_many: ['Crown of Dynasties', '{count} things happened while you were away.'],
    meteor_lost: ['Gold Rush', '{name} took the meteor from you. Strike back before it burns out.']
  },
  id: {
    attack: ['Kastilmu diserang', '{name} sedang bergerak menyerang kastilmu dan tiba dalam {min} menit.'],
    scout: ['Pengintai di kastilmu', '{name} mengirim pengintai ke kastilmu. Tiba dalam {min} menit.'],
    rally: ['Rally Guild', '{name} membuka rally ke {target}. Berangkat dalam {min} menit.'],
    guild_mail: ['Surat Guild', '{name}: {title}'],
    event: ['Event hari ini', '{event} sudah dimulai. {detail}'],
    held_many: ['Crown of Dynasties', '{count} hal terjadi selama kamu pergi.'],
    meteor_lost: ['Gold Rush', '{name} merebut meteor darimu. Rebut kembali sebelum padam.']
  },
  ms: {
    attack: ['Istana anda diserang', '{name} sedang mara ke istana anda dan tiba dalam {min} minit.'],
    scout: ['Pengintip di istana anda', '{name} menghantar pengintip ke istana anda. Tiba dalam {min} minit.'],
    rally: ['Rali Guild', '{name} membuka rali ke {target}. Bertolak dalam {min} minit.'],
    guild_mail: ['Surat Guild', '{name}: {title}'],
    event: ['Acara hari ini', '{event} telah bermula. {detail}'],
    held_many: ['Crown of Dynasties', '{count} perkara berlaku semasa anda tiada.'],
    meteor_lost: ['Gold Rush', '{name} merampas meteor daripada anda. Rampas semula sebelum ia padam.']
  }
};

function pushText(lang: string, key: PushTextKey, vars: { [k: string]: string | number }): { title: string; body: string } {
  const t = (PUSH_TEXTS[lang] || PUSH_TEXTS.en)[key] || PUSH_TEXTS.en[key];
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_m, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
  return { title: fill(t[0]), body: fill(t[1]).trim() };
}

// --------------------------------------------------------------------------- storage

function readPushDoc(nk: nkruntime.Nakama, userId: string): PushDoc {
  const objs = nk.storageRead([{ collection: PUSH_DEVICES, key: 'devices', userId: userId }]);
  const v: any = objs.length ? objs[0].value : null;
  return { devices: v && v.devices ? v.devices : [], lang: v && v.lang ? v.lang : 'en', prefs: v && v.prefs ? v.prefs : null, lastGuildAt: v ? v.lastGuildAt || 0 : 0 };
}

function writePushDoc(nk: nkruntime.Nakama, userId: string, doc: PushDoc): void {
  nk.storageWrite([{ collection: PUSH_DEVICES, key: 'devices', userId: userId, value: doc as any, permissionRead: 0, permissionWrite: 0 }]);
}

function prefsFromState(state: KingdomState): PushPrefs {
  const n = notifyOf(state);
  return { enabled: n.enabled, categories: n.categories, quietStart: n.quietStart, quietEnd: n.quietEnd, tzOffsetMin: n.tzOffsetMin, attacksDuringQuiet: n.attacksDuringQuiet };
}

// Called whenever the player changes their notification settings, so the sender needs no kingdom load.
function pushSyncPrefs(nk: nkruntime.Nakama, state: KingdomState): void {
  const doc = readPushDoc(nk, state.userId);
  if (!doc.devices.length) return;
  doc.prefs = prefsFromState(state);
  writePushDoc(nk, state.userId, doc);
}

function pushLog(nk: nkruntime.Nakama, userId: string, entry: PushLogEntry): void {
  const objs = nk.storageRead([{ collection: PUSH_LOG, key: 'log', userId: userId }]);
  const list: PushLogEntry[] = objs.length && (objs[0].value as any).entries ? (objs[0].value as any).entries : [];
  list.unshift(entry);
  while (list.length > PUSH_LOG_KEEP) list.pop();
  nk.storageWrite([{ collection: PUSH_LOG, key: 'log', userId: userId, value: { entries: list }, permissionRead: 0, permissionWrite: 0 }]);
}

function readOutbox(nk: nkruntime.Nakama): { items: PushNotice[]; version: string } {
  const objs = nk.storageRead([{ collection: PUSH_OUTBOX, key: 'queue', userId: SYSTEM_USER_ID }]);
  return objs.length ? { items: (objs[0].value as any).items || [], version: objs[0].version } : { items: [], version: '*' };
}

function writeOutbox(nk: nkruntime.Nakama, items: PushNotice[], version: string): void {
  while (items.length > PUSH_OUTBOX_MAX) items.shift(); // the oldest held notices go first
  nk.storageWrite([{ collection: PUSH_OUTBOX, key: 'queue', userId: SYSTEM_USER_ID, value: { items: items }, version: version, permissionRead: 0, permissionWrite: 0 }]);
}

function enqueuePush(nk: nkruntime.Nakama, n: PushNotice): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ob = readOutbox(nk);
    const items = ob.items.slice();
    items.push(n);
    try { writeOutbox(nk, items, ob.version); return; } catch (_e) { /* another writer won; read again */ }
  }
  throw new Error('The notification queue is busy.');
}

// --------------------------------------------------------------------------- sending

interface FcmConfig { projectId: string; clientEmail: string; privateKey: string }

function fcmConfig(env: { [k: string]: string } | undefined): FcmConfig | null {
  if (!env || !env['COD_FCM_PROJECT_ID'] || !env['COD_FCM_CLIENT_EMAIL'] || !env['COD_FCM_PRIVATE_KEY']) return null;
  return { projectId: env['COD_FCM_PROJECT_ID'], clientEmail: env['COD_FCM_CLIENT_EMAIL'], privateKey: env['COD_FCM_PRIVATE_KEY'].replace(/\\n/g, '\n') };
}

// An OAuth access token for FCM, kept until five minutes before it ends.
function fcmAccessToken(nk: nkruntime.Nakama, cfg: FcmConfig, now: number): string {
  const objs = nk.storageRead([{ collection: PUSH_SYSTEM, key: 'fcm_auth', userId: SYSTEM_USER_ID }]);
  const cached: any = objs.length ? objs[0].value : null;
  if (cached && cached.token && cached.exp > now + 300 && cached.email === cfg.clientEmail) return cached.token;
  const jwt = nk.jwtGenerate('RS256', cfg.privateKey, { iss: cfg.clientEmail, scope: FCM_SCOPE, aud: FCM_TOKEN_URL, iat: now, exp: now + 3600 });
  const res = nk.httpRequest(FCM_TOKEN_URL, 'post', { 'Content-Type': 'application/x-www-form-urlencoded' },
    'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(jwt), 10000);
  if (res.code !== 200) throw new Error(`FCM sign-in failed (${res.code}).`);
  const body = JSON.parse(res.body);
  nk.storageWrite([{ collection: PUSH_SYSTEM, key: 'fcm_auth', userId: SYSTEM_USER_ID, value: { token: body.access_token, exp: now + Number(body.expires_in || 3600), email: cfg.clientEmail }, permissionRead: 0, permissionWrite: 0 }]);
  return body.access_token;
}

// The FCM v1 message for one phone. Attacks are sent with high priority so Android wakes the phone.
function fcmMessage(token: string, category: string, title: string, body: string): any {
  return {
    message: {
      token: token,
      notification: { title: title, body: body },
      data: { category: category },
      android: { priority: category === 'attacks' ? 'high' : 'normal', notification: { channel_id: 'cod_alerts' } },
      apns: { headers: { 'apns-priority': category === 'attacks' ? '10' : '5' }, payload: { aps: { sound: 'default' } } }
    }
  };
}

// Sends now to every registered phone of the player. Returns what happened, for the log.
function deliverPush(nk: nkruntime.Nakama, logger: nkruntime.Logger, env: { [k: string]: string } | undefined, userId: string, category: string, title: string, body: string, now: number): string {
  const doc = readPushDoc(nk, userId);
  if (!doc.devices.length) return 'no_device';
  const cfg = fcmConfig(env);
  if (!cfg) return 'no_provider';
  let access = '';
  try { access = fcmAccessToken(nk, cfg, now); } catch (e) { logger.error('push: %s', String(e)); return 'provider_error'; }
  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/messages:send`;
  let sent = 0;
  const keep: PushDevice[] = [];
  for (let i = 0; i < doc.devices.length; i++) {
    const d = doc.devices[i];
    let res: nkruntime.HttpResponse | null = null;
    try {
      res = nk.httpRequest(url, 'post', { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access }, JSON.stringify(fcmMessage(d.token, category, title, body)), 10000);
    } catch (e) { logger.warn('push: send failed: %s', String(e)); }
    if (res && res.code === 200) sent++;
    // FCM answers 404 (UNREGISTERED) or 400 (INVALID_ARGUMENT) for a token that no longer works.
    const gone = !!res && (res.code === 404 || (res.code === 400 && res.body.indexOf('registration token') >= 0));
    if (!gone) keep.push(d);
  }
  if (keep.length !== doc.devices.length) { doc.devices = keep; writePushDoc(nk, userId, doc); }
  return sent > 0 ? `sent_${sent}` : 'provider_error';
}

// Decides one notice for one player: off, held for quiet hours, or sent now.
function pushNotify(nk: nkruntime.Nakama, logger: nkruntime.Logger, env: { [k: string]: string } | undefined, userId: string, category: string, key: PushTextKey, vars: { [k: string]: string | number }, now: number): string {
  if (NOTIFY_CATEGORIES.indexOf(category) < 0) throw new Error('Unknown notification type: ' + category);
  const doc = readPushDoc(nk, userId);
  if (!doc.devices.length) return 'no_device';
  const prefs = doc.prefs || defaultNotify();
  const text = pushText(doc.lang, key, vars);
  const log = (result: string, deliverAt: number) => { pushLog(nk, userId, { at: now, category: category, title: text.title, body: text.body, result: result, deliverAt: deliverAt }); return result; };
  if (!prefs.enabled || prefs.categories[category] === false) return log('off', 0);
  if (key === 'guild_mail') {
    if (now - (doc.lastGuildAt || 0) < PUSH_GUILD_COOLDOWN_SEC) return log('cooldown', 0);
    doc.lastGuildAt = now;
    writePushDoc(nk, userId, doc);
  }
  const delay = category === 'attacks' && prefs.attacksDuringQuiet ? 0 : quietDelay(prefs as any, now);
  if (delay > 0) {
    enqueuePush(nk, { userId: userId, category: category, title: text.title, body: text.body, deliverAt: now + delay, id: nk.uuidv4() });
    return log('held', now + delay);
  }
  return log(deliverPush(nk, logger, env, userId, category, text.title, text.body, now), now);
}

// Never lets a notice break the action that caused it.
function pushNotifySafe(nk: nkruntime.Nakama, logger: nkruntime.Logger, env: { [k: string]: string } | undefined, userId: string, category: string, key: PushTextKey, vars: { [k: string]: string | number }, now: number): void {
  try { pushNotify(nk, logger, env, userId, category, key, vars, now); } catch (e) { logger.warn('push: %s', String(e)); }
}

// Sends held notices whose quiet hours are over. Several for one player become one.
function flushPushOutbox(nk: nkruntime.Nakama, logger: nkruntime.Logger, env: { [k: string]: string } | undefined, now: number): number {
  const ob = readOutbox(nk);
  if (!ob.items.length) return 0;
  const due: { [uid: string]: PushNotice[] } = {};
  const rest: PushNotice[] = [];
  let taken = 0;
  for (let i = 0; i < ob.items.length; i++) {
    const n = ob.items[i];
    if (n.deliverAt <= now && taken < PUSH_FLUSH_LIMIT) { (due[n.userId] = due[n.userId] || []).push(n); taken++; } else rest.push(n);
  }
  if (!taken) return 0;
  try { writeOutbox(nk, rest, ob.version); } catch (_e) { return 0; } // another sweep took them
  let users = 0;
  for (const uid in due) {
    const list = due[uid];
    const doc = readPushDoc(nk, uid);
    const one = list.length === 1 ? list[0] : null;
    const text = one ? { title: one.title, body: one.body } : pushText(doc.lang, 'held_many', { count: list.length });
    const category = one ? one.category : 'events';
    const result = deliverPush(nk, logger, env, uid, category, text.title, text.body, now);
    pushLog(nk, uid, { at: now, category: category, title: text.title, body: text.body, result: 'flushed_' + result, deliverAt: now });
    users++;
  }
  return users;
}

// Once per game day, every registered phone hears about the day's event (held through quiet hours).
function announceEventDay(nk: nkruntime.Nakama, logger: nkruntime.Logger, env: { [k: string]: string } | undefined, now: number): number {
  const day = dailyDayOf(now);
  const objs = nk.storageRead([{ collection: PUSH_SYSTEM, key: 'event_day', userId: SYSTEM_USER_ID }]);
  const last = objs.length ? Number((objs[0].value as any).day) || 0 : 0;
  if (last >= day) return 0;
  try {
    nk.storageWrite([{ collection: PUSH_SYSTEM, key: 'event_day', userId: SYSTEM_USER_ID, value: { day: day }, version: objs.length ? objs[0].version : '*', permissionRead: 0, permissionWrite: 0 }]);
  } catch (_e) { return 0; } // another sweep announced it
  if (last === 0) return 0; // the first sweep after install only marks the day
  const ev = eventOfDay(eventCalendar(nk), day);
  let count = 0;
  let cursor: string | undefined = undefined;
  for (let page = 0; page < 50; page++) {
    const res: nkruntime.StorageObjectList = nk.storageList(undefined as any, PUSH_DEVICES, 100, cursor);
    const list = res.objects || [];
    for (let i = 0; i < list.length; i++) {
      pushNotifySafe(nk, logger, env, list[i].userId, 'events', 'event', { event: ev.name, detail: ev.description }, now);
      count++;
    }
    if (!res.cursor) break;
    cursor = res.cursor;
  }
  return count;
}

// Called by the settler (settler.ts) on its sweeps.
function pushSweep(nk: nkruntime.Nakama, logger: nkruntime.Logger, env: { [k: string]: string } | undefined, now: number): { flushed: number; announced: number } {
  let flushed = 0, announced = 0;
  try { announced = announceEventDay(nk, logger, env, now); } catch (e) { logger.error('push event day: %s', String(e)); }
  try { flushed = flushPushOutbox(nk, logger, env, now); } catch (e) { logger.error('push flush: %s', String(e)); }
  return { flushed: flushed, announced: announced };
}

// --------------------------------------------------------------------------- RPCs

// The phone sends its FCM token after the player allows notifications (and again when it changes).
const rpcPushRegister: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req: any = parsePayload(payload);
  const token = String(req.token || '').trim();
  if (token.length < 20 || token.length > 4096 || /\s/.test(token)) throw new Error('That is not a notification token.');
  const platform = String(req.platform || '');
  if (PUSH_PLATFORMS.indexOf(platform) < 0) throw new Error('platform must be android or ios.');
  const lang = PUSH_LANGS.indexOf(String(req.lang || '')) >= 0 ? String(req.lang) : 'en';
  const now = nowSeconds();
  const doc = readPushDoc(nk, state.userId);
  const devices = doc.devices.filter((d) => d.token !== token);
  devices.push({ token: token, platform: platform, at: now });
  while (devices.length > PUSH_MAX_DEVICES) devices.shift(); // the phone not seen the longest goes
  doc.devices = devices;
  doc.lang = lang;
  doc.prefs = prefsFromState(state);
  writePushDoc(nk, state.userId, doc);
  return JSON.stringify({ push: { devices: devices.length, provider: !!fcmConfig(ctx.env) } });
};

const rpcPushUnregister: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  const req: any = parsePayload(payload);
  const doc = readPushDoc(nk, ctx.userId);
  const token = String(req.token || '');
  doc.devices = token ? doc.devices.filter((d) => d.token !== token) : [];
  writePushDoc(nk, ctx.userId, doc);
  return JSON.stringify({ push: { devices: doc.devices.length, provider: !!fcmConfig(ctx.env) } });
};

// Dev: what the server decided for the caller's notices, and a sweep on demand.
const rpcDevPush: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  if (!ctx.env || ctx.env['COD_DEV_TOOLS'] !== 'true') throw new Error('Not available.');
  if (!ctx.userId) throw new Error('Unauthorized');
  const req: any = parsePayload(payload);
  const now = nowSeconds() + Math.max(0, Math.floor(Number(req.advanceSec) || 0));
  let sweep = null;
  if (req.sweep) sweep = { flushed: flushPushOutbox(nk, logger, ctx.env, now) };
  const objs = nk.storageRead([{ collection: PUSH_LOG, key: 'log', userId: ctx.userId }]);
  const held = readOutbox(nk).items.filter((n) => n.userId === ctx.userId).length;
  return JSON.stringify({ log: objs.length ? (objs[0].value as any).entries || [] : [], held: held, sweep: sweep, devices: readPushDoc(nk, ctx.userId).devices.length });
};
