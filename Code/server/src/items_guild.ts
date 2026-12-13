// Package 45, third item set: Royal Ceasefire Pact (#12) and Supply Drop Beacon (#32).
//   Ceasefire: a Guild leader holding the Pact proposes it to another Guild of the same Kingdom;
//   when that Guild's leader accepts, members of the two Guilds cannot send attacks or scouts at
//   each other for 24 hours (checked when a march is sent; marches already out keep going).
//   Supply Drop: a member drops a crate for the Guild; up to 5 members each claim one share once.

const CEASEFIRE_COLLECTION = 'guild_ceasefires';
const CEASEFIRE_SEC = 24 * 3600;
const CEASEFIRE_OFFER_SEC = 24 * 3600;
const SUPPLY_COLLECTION = 'guild_supply_drops';
const SUPPLY_SEC = 24 * 3600;
const SUPPLY_SHARES = 5;
const SUPPLY_SHARE: { [k: string]: number } = { food: 5000, timber: 5000, stone: 1000 };

interface Ceasefire { a: string; b: string; tagA: string; tagB: string; proposedBy: string; proposedAt: number; status: 'pending' | 'active'; until: number }

function ceasefireKey(g1: string, g2: string): string {
  return g1 < g2 ? `${g1}_${g2}` : `${g2}_${g1}`;
}

function readCeasefire(nk: nkruntime.Nakama, g1: string, g2: string): { doc: Ceasefire | null; version: string } {
  const o = nk.storageRead([{ collection: CEASEFIRE_COLLECTION, key: ceasefireKey(g1, g2), userId: SYSTEM_USER_ID }]);
  return o.length ? { doc: o[0].value as Ceasefire, version: o[0].version } : { doc: null, version: '*' };
}

// Called by pvp_dispatch for attacks and scouts.
function ceasefireBetween(nk: nkruntime.Nakama, g1: string | null | undefined, g2: string | null | undefined, now: number): Ceasefire | null {
  if (!g1 || !g2 || g1 === g2) return null;
  const c = readCeasefire(nk, g1, g2).doc;
  return c && c.status === 'active' && c.until > now ? c : null;
}

function guildCeasefires(nk: nkruntime.Nakama, guildId: string, now: number): any[] {
  const rows = nk.sqlQuery('SELECT value::text AS value FROM storage WHERE collection = $1 AND user_id = $2 AND key LIKE $3 LIMIT 50', [CEASEFIRE_COLLECTION, SYSTEM_USER_ID, `%${guildId}%`]);
  return rows.map((r: any) => sqlJson(r.value) as Ceasefire)
    .filter((c) => (c.a === guildId || c.b === guildId) && (c.status === 'active' ? c.until > now : c.proposedAt + CEASEFIRE_OFFER_SEC > now))
    .map((c) => ({ guildId: c.a === guildId ? c.b : c.a, tag: c.a === guildId ? c.tagB : c.tagA, status: c.status, until: c.until, theyProposed: c.proposedBy !== guildId }));
}

const rpcCeasefire: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  const { g } = requireGuild(nk, state);
  if (!req.action) return respond(state, { ceasefires: guildCeasefires(nk, g.id, now) });
  if (g.leaderId !== state.userId) throw new Error('Only the Guild Leader makes a Royal Ceasefire Pact.');
  const other = loadGuild(nk, String(req.guildId || ''));
  if (!other || other.id === g.id) throw new Error('Choose another Guild.');
  if ((other.realm || 1) !== (g.realm || 1)) throw new Error('That Guild is in another Kingdom.');
  const cur = readCeasefire(nk, g.id, other.id);
  const write = (doc: Ceasefire) => {
    try {
      nk.storageWrite([{ collection: CEASEFIRE_COLLECTION, key: ceasefireKey(g.id, other.id), userId: SYSTEM_USER_ID, value: doc, version: cur.version, permissionRead: 0, permissionWrite: 0 }]);
    } catch (e) {
      throw new Error('The pact changed while you were answering. Try again.');
    }
  };
  if (req.action === 'propose') {
    if (cur.doc && cur.doc.status === 'active' && cur.doc.until > now) throw new Error(`A ceasefire with [${other.tag}] already holds.`);
    if (cur.doc && cur.doc.status === 'pending' && cur.doc.proposedAt + CEASEFIRE_OFFER_SEC > now) throw new Error(`A pact with [${other.tag}] is already waiting for an answer.`);
    if (((state.inventory || {})['item_ceasefire_pact'] || 0) < 1) throw new Error('You have no Royal Ceasefire Pact.');
    const a = g.id < other.id ? g : other, b = a === g ? other : g;
    write({ a: a.id, b: b.id, tagA: a.tag, tagB: b.tag, proposedBy: g.id, proposedAt: now, status: 'pending', until: 0 });
    addItems(state, { item_ceasefire_pact: -1 });
    const leader = loadKingdom(nk, other.leaderId);
    if (leader) {
      addMail(leader, { category: 'system', title: `Ceasefire offered by [${g.tag}]`, body: `[${g.tag}] ${g.name} offers a 24-hour Royal Ceasefire Pact: no attacks or scouts between your Guilds. Answer from Field → Court within 24 hours.` }, now);
      commitGuild(nk, null, [state, leader]);
    } else saveKingdom(nk, state.userId, state);
    return respond(state, { proposed: other.tag, ceasefires: guildCeasefires(nk, g.id, now) });
  }
  if (req.action === 'accept' || req.action === 'decline') {
    if (!cur.doc || cur.doc.status !== 'pending' || cur.doc.proposedAt + CEASEFIRE_OFFER_SEC <= now || cur.doc.proposedBy === g.id) throw new Error('No pact from that Guild is waiting for you.');
    if (req.action === 'decline') {
      nk.storageDelete([{ collection: CEASEFIRE_COLLECTION, key: ceasefireKey(g.id, other.id), userId: SYSTEM_USER_ID, version: cur.version }]);
      return respond(state, { declined: other.tag, ceasefires: guildCeasefires(nk, g.id, now) });
    }
    write(shallowWith(cur.doc, { status: 'active', until: now + CEASEFIRE_SEC }) as Ceasefire);
    chronicleAdd(nk, realmOfState(state), { key: `ceasefire_${ceasefireKey(g.id, other.id)}_${now}`, kind: 'kingdom', text: `[${other.tag}] and [${g.tag}] sealed a Royal Ceasefire Pact for 24 hours.` }, now);
    return respond(state, { accepted: other.tag, ceasefires: guildCeasefires(nk, g.id, now) });
  }
  throw new Error('Choose propose, accept or decline.');
};

// ---------------------------------------------------------------- Supply Drop Beacon

interface SupplyDrop { id: string; guildId: string; by: string; at: number; until: number; claims: { [userId: string]: number } }

// item_use: drop a crate for your Guild.
function dropSupplyCrate(nk: nkruntime.Nakama, state: KingdomState, now: number): string {
  if (!state.guildId) throw new Error('Join a Guild to call a Supply Drop.');
  const id = `drop_${state.guildId.slice(0, 8)}_${now}_${state.userId.slice(0, 4)}`;
  const doc: SupplyDrop = { id: id, guildId: state.guildId, by: playerName(state), at: now, until: now + SUPPLY_SEC, claims: {} };
  nk.storageWrite([{ collection: SUPPLY_COLLECTION, key: id, userId: SYSTEM_USER_ID, value: doc, version: '*', permissionRead: 0, permissionWrite: 0 }]);
  return `A supply crate landed for your Guild: ${SUPPLY_SHARES} members can each claim a share within 24 hours.`;
}

function guildDrops(nk: nkruntime.Nakama, guildId: string, now: number): { doc: SupplyDrop; version: string }[] {
  const rows = nk.sqlQuery('SELECT key, value::text AS value, version FROM storage WHERE collection = $1 AND user_id = $2 AND key LIKE $3 ORDER BY key LIMIT 20', [SUPPLY_COLLECTION, SYSTEM_USER_ID, `drop_${guildId.slice(0, 8)}_%`]);
  return rows.map((r: any) => ({ doc: sqlJson(r.value) as SupplyDrop, version: String(r.version) })).filter((x) => x.doc.guildId === guildId && x.doc.until > now);
}

const rpcSupplyDrop: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const now = nowSeconds();
  if (!state.guildId) throw new Error('Join a Guild first.');
  const view = () => guildDrops(nk, state.guildId as string, now).map((x) => ({ id: x.doc.id, by: x.doc.by, until: x.doc.until, left: SUPPLY_SHARES - Object.keys(x.doc.claims).length, claimed: !!x.doc.claims[state.userId], share: SUPPLY_SHARE }));
  if (!req.claim) return respond(state, { drops: view() });
  const d = guildDrops(nk, state.guildId, now).filter((x) => x.doc.id === String(req.claim))[0];
  if (!d) throw new Error('That crate is gone.');
  if (d.doc.claims[state.userId]) throw new Error('You already took your share of this crate.');
  if (Object.keys(d.doc.claims).length >= SUPPLY_SHARES) throw new Error('Every share of this crate was taken.');
  d.doc.claims[state.userId] = now;
  for (const k in SUPPLY_SHARE) (state.resources as any)[k] += SUPPLY_SHARE[k];
  // The crate and the castle are written together: a race for the last share fails cleanly.
  const kVersion = state._version ? state._version : '*';
  delete state._version;
  bumpRev(state);
  try {
    nk.storageWrite([
      { collection: SUPPLY_COLLECTION, key: d.doc.id, userId: SYSTEM_USER_ID, value: d.doc, version: d.version, permissionRead: 0, permissionWrite: 0 },
      { collection: KINGDOM_COLLECTION, key: KINGDOM_KEY, userId: state.userId, value: state, version: kVersion, permissionRead: 1, permissionWrite: 0 }
    ]);
  } catch (e) {
    throw new Error('Another member claimed at the same moment. Try again.');
  }
  return respond(state, { claimed: SUPPLY_SHARE, drops: view() });
};
