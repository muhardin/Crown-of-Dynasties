// Milestone C package 18: Guild Operations Board.
// Lives in the Guild document (`g.board`), so it shares the Guild's single version: every change
// is one atomic write and every member sees the same notices, operations and cancellations after
// a reconnect. An operation pinned to a Dark Citadel rally takes its status from that rally, so the
// board can never say "scheduled" for a rally that was cancelled or has already returned.

const BOARD_NOTICES_MAX = 5;
const BOARD_OPS_MAX = 6;
const BOARD_RULES_MAX_LEN = 600;
const BOARD_NOTICE_MAX_LEN = 160;
const BOARD_OP_KEEP_DONE = 4;
const BOARD_RSVP = ['yes', 'maybe', 'no'];

interface BoardNotice { id: string; text: string; by: string; byId: string; at: number; }

interface BoardOp {
  id: string;
  kind: 'rally' | 'defense' | 'gather';
  title: string;
  rallyId: string;
  x: number;
  y: number;
  startAt: number;
  createdBy: string;
  createdAt: number;
  status: 'scheduled' | 'cancelled' | 'done';
  cancelReason: string;
  rsvps: { [userId: string]: string };
  supplyGoal: number; // Food
  contributions: { [userId: string]: number };
}

interface BoardState {
  rules: string;
  rulesBy: string;
  rulesAt: number;
  notices: BoardNotice[];
  ops: BoardOp[];
  seq: number;
}

function boardOf(g: Guild): BoardState {
  return g.board || { rules: '', rulesBy: '', rulesAt: 0, notices: [], ops: [], seq: 0 };
}

function nextBoardId(b: BoardState, prefix: string): { id: string; seq: number } {
  const seq = (b.seq || 0) + 1;
  return { id: `${prefix}_${seq}`, seq: seq };
}

// A pinned rally's status follows the rally itself.
function opStatus(g: Guild, op: BoardOp): { status: string; reason: string; rallyStatus: string } {
  if (op.status !== 'scheduled' || !op.rallyId) return { status: op.status, reason: op.cancelReason, rallyStatus: '' };
  const c = citadelOf(g);
  const r = c.rally && c.rally.id === op.rallyId ? c.rally : (c.history || []).filter((h) => h.id === op.rallyId)[0];
  if (!r) return { status: 'cancelled', reason: 'The rally is gone.', rallyStatus: '' };
  if (r.status === 'cancelled') return { status: 'cancelled', reason: r.cancelReason || 'The rally was cancelled.', rallyStatus: r.status };
  if (r.status === 'returned') return { status: 'done', reason: r.result && r.result.victory ? 'Victory.' : 'Defeat.', rallyStatus: r.status };
  return { status: 'scheduled', reason: '', rallyStatus: r.status };
}

function boardView(g: Guild, me: GuildMember, now: number): any {
  const b = boardOf(g);
  const names: { [id: string]: string } = {};
  for (let i = 0; i < g.members.length; i++) names[g.members[i].userId] = g.members[i].name;
  return {
    rules: b.rules, rulesBy: b.rulesBy, rulesAt: b.rulesAt,
    notices: b.notices,
    ops: b.ops.map((op) => {
      const st = opStatus(g, op);
      const rsvps: any[] = [];
      let yes = 0, maybe = 0, no = 0;
      for (const uid in op.rsvps) {
        if (!names[uid]) continue; // left the Guild
        const a = op.rsvps[uid];
        if (a === 'yes') yes++; else if (a === 'maybe') maybe++; else no++;
        rsvps.push({ userId: uid, name: names[uid], answer: a });
      }
      let supplied = 0;
      const contributors: any[] = [];
      for (const uid in op.contributions) {
        supplied += op.contributions[uid];
        contributors.push({ userId: uid, name: names[uid] || 'Former member', food: op.contributions[uid] });
      }
      contributors.sort((a, c) => c.food - a.food);
      return {
        id: op.id, kind: op.kind, title: op.title, rallyId: op.rallyId, x: op.x, y: op.y, startAt: op.startAt,
        createdBy: op.createdBy, createdAt: op.createdAt, status: st.status, cancelReason: st.reason, rallyStatus: st.rallyStatus,
        myRsvp: op.rsvps[me.userId] || '', yes: yes, maybe: maybe, no: no, rsvps: rsvps,
        supplyGoal: op.supplyGoal, supplied: supplied, myContribution: op.contributions[me.userId] || 0, contributors: contributors.slice(0, 5)
      };
    }),
    unanswered: b.ops.filter((op) => opStatus(g, op).status === 'scheduled' && !op.rsvps[me.userId]).length,
    canRules: can(me, 'edit_rules'), canNotice: can(me, 'post_notice'), canPin: can(me, 'pin_rally'), canCancel: can(me, 'cancel_rally'),
    now: now
  };
}

function withBoard(ctx: nkruntime.Context, nk: nkruntime.Nakama, payload: string, act: (state: KingdomState, g: Guild, me: GuildMember, b: BoardState, req: any, now: number) => { kingdoms?: KingdomState[]; result?: any }): string {
  const state = requireKingdom(ctx, nk);
  const req = parsePayload(payload);
  const logged = findLoggedRequest(state, req.requestId);
  if (logged) return replayResponse(state, logged);
  const now = nowSeconds();
  const { g, me } = requireGuild(nk, state);
  const b = boardOf(g);
  const out = act(state, g, me, { rules: b.rules, rulesBy: b.rulesBy, rulesAt: b.rulesAt, notices: b.notices.slice(), ops: b.ops.slice(), seq: b.seq }, req, now);
  const result = out.result || {};
  const kingdoms = out.kingdoms || [];
  if (req.requestId) {
    logRequest(state, req.requestId, 'guild_board', result);
    if (kingdoms.indexOf(state) < 0) kingdoms.push(state);
  }
  commitGuild(nk, g, kingdoms);
  return guildRespond(state, g, now, result);
}

function setBoard(g: Guild, b: BoardState): void {
  // Finished operations beyond the last few drop off.
  const live = b.ops.filter((op) => opStatus(g, op).status === 'scheduled');
  const ended = b.ops.filter((op) => opStatus(g, op).status !== 'scheduled').slice(-BOARD_OP_KEEP_DONE);
  g.board = { rules: b.rules, rulesBy: b.rulesBy, rulesAt: b.rulesAt, notices: b.notices, ops: live.concat(ended).sort((a, c) => a.startAt - c.startAt), seq: b.seq };
}

const rpcGuildRulesSet: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (_state, g, me, b, req, now) => {
    requirePerm(me, 'edit_rules', 'edit the Guild rules');
    const raw = String(req.rules || '').trim();
    b.rules = raw ? filterWords(String(raw).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').slice(0, BOARD_RULES_MAX_LEN)) : '';
    b.rulesBy = me.name;
    b.rulesAt = now;
    setBoard(g, b);
    addGuildLog(g, { at: now, userId: me.userId, name: me.name, kind: 'board', text: `${me.name} updated the Guild rules.`, points: 0 });
    return {};
  });
};

const rpcGuildNoticePost: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (_state, g, me, b, req, now) => {
    requirePerm(me, 'post_notice', 'post notices');
    const text = filterWords(cleanText(req.text, BOARD_NOTICE_MAX_LEN, 'notice'));
    const n = nextBoardId(b, 'n');
    b.seq = n.seq;
    b.notices = [{ id: n.id, text: text, by: me.name, byId: me.userId, at: now }].concat(b.notices).slice(0, BOARD_NOTICES_MAX);
    setBoard(g, b);
    addSystemChat(g, `Notice from ${me.name}: ${text}`, now);
    return { result: { noticeId: n.id } };
  });
};

const rpcGuildNoticeRemove: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (_state, g, me, b, req) => {
    requirePerm(me, 'post_notice', 'remove notices');
    b.notices = b.notices.filter((n) => n.id !== req.noticeId);
    setBoard(g, b);
    return {};
  });
};

const rpcGuildOpPin: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (_state, g, me, b, req, now) => {
    requirePerm(me, 'pin_rally', 'pin operations');
    if (b.ops.filter((op) => opStatus(g, op).status === 'scheduled').length >= BOARD_OPS_MAX) throw new Error(`The board holds ${BOARD_OPS_MAX} open operations. Cancel one first.`);
    let kind = String(req.kind || 'rally') as BoardOp['kind'];
    if (['rally', 'defense', 'gather'].indexOf(kind) < 0) kind = 'rally';
    let rallyId = '';
    let title = '';
    let x = Math.round(clampCoord(req.x, 300));
    let y = Math.round(clampCoord(req.y, 300));
    let startAt = Math.floor(Number(req.startAt) || 0);
    if (kind === 'rally' && req.rallyId) {
      const r = citadelOf(g).rally;
      if (!r || r.id !== req.rallyId || r.status !== 'gathering') throw new Error('That rally has already left or was cancelled.');
      if (b.ops.some((op) => op.rallyId === r.id)) throw new Error('That rally is already on the board.');
      const def = CITADELS.filter((c) => c.id === r.citadelId)[0];
      rallyId = r.id;
      title = `Rally: ${r.label} Lv.${r.level}`;
      startAt = r.departAt;
      if (def) { x = def.x; y = def.y; }
    } else {
      title = filterWords(cleanText(req.title, 40, 'operation name'));
      if (startAt < now + 60 || startAt > now + 7 * 86400) throw new Error('Set a start time between 1 minute and 7 days from now.');
    }
    const n = nextBoardId(b, 'op');
    b.seq = n.seq;
    const rsvps: { [u: string]: string } = {};
    rsvps[me.userId] = 'yes';
    b.ops = b.ops.concat([{ id: n.id, kind: kind, title: title, rallyId: rallyId, x: x, y: y, startAt: startAt, createdBy: me.name, createdAt: now, status: 'scheduled', cancelReason: '', rsvps: rsvps, supplyGoal: Math.max(0, Math.min(1000000, Math.floor(Number(req.supplyGoal) || 0))), contributions: {} }]);
    setBoard(g, b);
    addSystemChat(g, `${me.name} pinned "${title}" to the board. RSVP on the Board tab.`, now);
    return { result: { opId: n.id } };
  });
};

const rpcGuildOpRsvp: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (_state, g, me, b, req) => {
    const answer = String(req.answer || '');
    if (BOARD_RSVP.indexOf(answer) < 0) throw new Error('Answer yes, maybe or no.');
    const op = b.ops.filter((o) => o.id === req.opId)[0];
    if (!op) throw new Error('That operation is no longer on the board.');
    const st = opStatus(g, op);
    if (st.status !== 'scheduled') throw new Error(st.status === 'cancelled' ? `That operation was cancelled. ${st.reason}` : 'That operation is over.');
    const rsvps: { [u: string]: string } = {};
    for (const k in op.rsvps) rsvps[k] = op.rsvps[k];
    rsvps[me.userId] = answer;
    b.ops = b.ops.map((o) => (o.id === op.id ? shallowWith(o, { rsvps: rsvps }) : o));
    setBoard(g, b);
    return {};
  });
};

const rpcGuildOpContribute: nkruntime.RpcFunction = function (ctx, _logger, nk, payload): string {
  return withBoard(ctx, nk, payload, (state, g, me, b, req, now) => {
    const op = b.ops.filter((o) => o.id === req.opId)[0];
    if (!op || opStatus(g, op).status !== 'scheduled') throw new Error('That operation is no longer open.');
    if (op.supplyGoal <= 0) throw new Error('That operation asks for no supplies.');
    let supplied = 0;
    for (const k in op.contributions) supplied += op.contributions[k];
    const want = Math.floor(Number(req.food) || 0);
    if (want <= 0) throw new Error('Choose how much Food to send.');
    const food = Math.min(want, op.supplyGoal - supplied);
    if (food <= 0) throw new Error('The supply goal is already met.');
    if (state.resources.food < food) throw new Error(`You have ${Math.floor(state.resources.food)} Food.`);
    state.resources.food -= food;
    const contributions: { [u: string]: number } = {};
    for (const k in op.contributions) contributions[k] = op.contributions[k];
    contributions[me.userId] = (contributions[me.userId] || 0) + food;
    b.ops = b.ops.map((o) => (o.id === op.id ? shallowWith(o, { contributions: contributions }) : o));
    setBoard(g, b);
    g.treasury = { food: g.treasury.food + food, timber: g.treasury.timber, gold: g.treasury.gold };
    const points = Math.floor(food / 100);
    g.members = g.members.map((m) => (m.userId === me.userId ? shallowWith(m, { donated: m.donated + food, points: m.points + points }) : m));
    addGuildLog(g, { at: now, userId: me.userId, name: me.name, kind: 'supply', text: `${me.name} sent ${food} Food for "${op.title}".`, points: points });
    return { kingdoms: [state], result: { contributed: food } };
  });
};

// Cancelling a pinned rally also cancels the rally itself (troops return), so the two never disagree.
const rpcGuildOpCancel: nkruntime.RpcFunction = function (ctx, logger, nk, payload): string {
  const req = parsePayload(payload);
  const state0 = requireKingdom(ctx, nk);
  const { g: g0, me: me0 } = requireGuild(nk, state0);
  requirePerm(me0, 'cancel_rally', 'cancel operations');
  const op0 = boardOf(g0).ops.filter((o) => o.id === req.opId)[0];
  if (op0 && op0.rallyId && opStatus(g0, op0).rallyStatus === 'gathering') {
    rpcRallyCancel(ctx, logger, nk, JSON.stringify({ requestId: req.requestId ? `${req.requestId}_rally` : undefined, rallyId: op0.rallyId }));
  }
  return withBoard(ctx, nk, payload, (_state, g, me, b, rq, now) => {
    requirePerm(me, 'cancel_rally', 'cancel operations');
    const op = b.ops.filter((o) => o.id === rq.opId)[0];
    if (!op) throw new Error('That operation is no longer on the board.');
    const st = opStatus(g, op);
    if (st.status === 'done') throw new Error('That operation is already over.');
    const reason = rq.reason ? filterWords(cleanText(rq.reason, 80, 'reason')) : '';
    b.ops = b.ops.map((o) => (o.id === op.id ? shallowWith(o, { status: 'cancelled', cancelReason: `Cancelled by ${me.name}${reason ? ': ' + reason : '.'}` }) : o));
    setBoard(g, b);
    addSystemChat(g, `${me.name} cancelled "${op.title}"${reason ? ': ' + reason : '.'}`, now);
    return {};
  });
};
