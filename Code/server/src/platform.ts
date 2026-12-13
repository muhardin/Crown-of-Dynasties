// Package 46: one account on several platforms (cross-save). Phones sign in with a device id; a
// recovery code (package 38) moves the account to another phone or to PC; a Steam PC links its
// Steam user to the same account (client: LinkSteamAsync / SignInWithSteamAsync). Every platform
// talks to the same Nakama server and Kingdoms, so cross-play needs no extra server code.
// Steam sign-in needs the server config `social.steam.app_id` and `social.steam.publisher_key`.
const rpcAccountLinks: nkruntime.RpcFunction = function (ctx, _logger, nk, _payload): string {
  if (!ctx.userId) throw new Error('Unauthorized');
  const acc = nk.accountGetId(ctx.userId);
  const u: any = acc.user || {};
  const devices = (acc.devices || []).length;
  const recovery = !!acc.customId && String(acc.customId).indexOf('cod-recovery-') === 0;
  const out = {
    devices: devices,
    recoveryCode: recovery,
    steam: !!u.steamId,
    google: !!u.googleId,
    apple: !!u.appleId,
    email: !!acc.email,
    platforms: [] as string[]
  };
  if (devices > 0) out.platforms.push('phone');
  if (out.steam) out.platforms.push('steam');
  if (out.google) out.platforms.push('google');
  if (out.apple) out.platforms.push('apple');
  return JSON.stringify(out);
};
