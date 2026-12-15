using System;
using System.Threading.Tasks;
using UnityEngine;
using Nakama;
using CrownOfDynasties.Core;
using CrownOfDynasties.Models;

namespace CrownOfDynasties.Networking
{
    public class CrownOfDynastiesClient : MonoBehaviour
    {
        [Header("Nakama Connection")]
        [SerializeField] private string scheme = "http";
        [SerializeField] private string host = "127.0.0.1";
        [SerializeField] private int port = 7350;
        [SerializeField] private string serverKey = "defaultkey";

        // When false, the owner (GameFlow) decides when to connect.
        public bool AutoConnect = true;

        public IClient Client { get; private set; }
        public ISession Session { get; private set; }
        public string UserId => Session != null ? Session.UserId : null;
        public KingdomState CurrentKingdom { get; private set; }
        public Objective CurrentObjective { get; private set; }

        public event Action<KingdomState> OnKingdomUpdated;
        public event Action OnNeedsNationSelect;

        private const string PrefHost = "cod.host";
        private const string PrefPort = "cod.port";
        private const string PrefDeviceId = "cod.deviceId";
        private const string PrefAuthToken = "cod.authToken";
        private const string PrefRefreshToken = "cod.refreshToken";

        public string Host => host;
        public int Port => port;
        public bool IsOnlineBuild { get; private set; } // made for the online server: HTTPS and a fixed address

        private const string PrefTokenServer = "cod.tokenServer";
        [Serializable] private class OnlineServer { public string host; public int port; public string key; }

        private async void Start()
        {
            if (AutoConnect) await ConnectAsync();
        }

        // The server address can be changed in the connect screen (a phone needs the dev machine's LAN IP).
        public void LoadSavedServer()
        {
            // AndroidBuild.BuildOnlineApk fills this file; in the project the host is empty (local server).
            var file = Resources.Load<TextAsset>("online-server");
            if (file != null && UseOnlineServer(file.text)) return;
            host = PlayerPrefs.GetString(PrefHost, host);
            port = PlayerPrefs.GetInt(PrefPort, port);
        }

        public bool UseOnlineServer(string json)
        {
            var online = JsonUtility.FromJson<OnlineServer>(json);
            if (online == null || string.IsNullOrEmpty(online.host)) return false;
            scheme = "https";
            host = online.host;
            port = online.port;
            serverKey = online.key;
            IsOnlineBuild = true;
            return true;
        }

        public void SetServer(string newHost, int newPort)
        {
            host = newHost.Trim();
            port = newPort;
            PlayerPrefs.SetString(PrefHost, host);
            PlayerPrefs.SetInt(PrefPort, port);
            PlayerPrefs.Save();
            Client = null;
            Session = null;
        }

        public static string DeviceId
        {
            get
            {
                string saved = PlayerPrefs.GetString(PrefDeviceId, "");
                if (!string.IsNullOrEmpty(saved)) return saved;
                string id = SystemInfo.deviceUniqueIdentifier;
                if (string.IsNullOrEmpty(id) || id == SystemInfo.unsupportedIdentifier || id.Length < 10)
                {
                    id = Guid.NewGuid().ToString();
                }
                PlayerPrefs.SetString(PrefDeviceId, id);
                PlayerPrefs.Save();
                return id;
            }
        }

        // Signs in with the device account, reusing a saved session when it is still valid
        // so reopening the app resumes the same account without a new login.
        public async Task SignInAsync()
        {
            if (Client == null)
            {
                Client = new Client(scheme, host, port, serverKey, UnityWebRequestAdapter.Instance);
                Client.Timeout = 10;
                // The server answers "no" (for example "Already claimed") with HTTP 500, and the SDK repeats every
                // 500 four times, so the player waited seconds for the message. CallWithRetryAsync decides instead.
                Client.GlobalRetryConfiguration = new RetryConfiguration(500, 0);
            }

            string auth = PlayerPrefs.GetString(PrefAuthToken, "");
            string refresh = PlayerPrefs.GetString(PrefRefreshToken, "");
            // A saved sign-in belongs to one server. After a change of server (a test phone that moves from the
            // Mac to the online server) the old one would be refused, so sign in again.
            string server = $"{host}:{port}";
            if (PlayerPrefs.GetString(PrefTokenServer, server) != server) auth = refresh = "";
            bool wasInBlitz = InBlitz;
            InBlitz = false; // the saved sign-in is always the main castle (package 44)
            BlitzEndAt = 0;
            if (wasInBlitz) Session = null;
            if (!string.IsNullOrEmpty(auth))
            {
                var restored = Nakama.Session.Restore(auth, refresh);
                if (restored != null && !restored.HasExpired(DateTime.UtcNow.AddMinutes(1)))
                {
                    Session = restored;
                }
                else if (restored != null && !string.IsNullOrEmpty(refresh) && !restored.HasRefreshExpired(DateTime.UtcNow.AddMinutes(1)))
                {
                    try { Session = await Client.SessionRefreshAsync(restored, retryConfiguration: new RetryConfiguration(500, 4)); }
                    catch (Exception e) { Debug.LogWarning($"[Nakama] Session refresh failed, signing in again: {e.Message}"); }
                }
            }
            if (Session == null)
            {
                Session = await Client.AuthenticateDeviceAsync(DeviceId, null, true, retryConfiguration: new RetryConfiguration(500, 4));
            }
            PlayerPrefs.SetString(PrefAuthToken, Session.AuthToken);
            PlayerPrefs.SetString(PrefRefreshToken, Session.RefreshToken ?? "");
            PlayerPrefs.SetString(PrefTokenServer, server);
            PlayerPrefs.Save();
            Debug.Log($"[Nakama] Signed in. UserId: {Session.UserId}");
            if (wasInBlitz) OnBlitzLeft?.Invoke();
        }

        // Test hook: forget the saved session so the next SignInAsync behaves like a fresh app launch.
        public void ForgetSession()
        {
            Session = null;
            PlayerPrefs.DeleteKey(PrefAuthToken);
            PlayerPrefs.DeleteKey(PrefRefreshToken);
        }

        public async Task ConnectAsync()
        {
            await SignInAsync();

            var kingdomRes = await GetKingdomAsync();
            if (!kingdomRes.initialized)
            {
                OnNeedsNationSelect?.Invoke();
            }
            else
            {
                TakeState(kingdomRes.kingdom, kingdomRes.objective);
            }
        }

        public async Task<GetKingdomResponse> GetKingdomAsync()
        {
            var rpc = await CallWithRetryAsync("get_kingdom", "{}");
            var res = JsonUtility.FromJson<GetKingdomResponse>(rpc);
            if (res.initialized)
            {
                TakeState(res.kingdom, res.objective);
            }
            return res;
        }

        public async Task<ChooseNationResponse> ChooseNationAsync(string nation, string castleName)
        {
            var payload = JsonUtility.ToJson(new ChooseNationRequest { nation = nation, castleName = castleName });
            var res = JsonUtility.FromJson<ChooseNationResponse>(await CallWithRetryAsync("choose_nation", payload));
            TakeState(res.kingdom, null);
            return res;
        }

        public async Task<ListHeroesResponse> ListHeroesAsync(string nationFilter = "")
        {
            var payload = string.IsNullOrEmpty(nationFilter)
                ? "{}"
                : JsonUtility.ToJson(new ListHeroesRequest { nation = nationFilter });
            return JsonUtility.FromJson<ListHeroesResponse>(await CallWithRetryAsync("list_heroes", payload));
        }

        public async Task UpgradeBuildingAsync(string buildingKey)
        {
            var payload = JsonUtility.ToJson(new BuildingRequest { building = buildingKey });
            await Client.RpcAsync(Session, "upgrade_building", payload);
            await GetKingdomAsync();
        }

        public async Task CompleteBuildingAsync(string buildingKey)
        {
            var payload = JsonUtility.ToJson(new BuildingRequest { building = buildingKey });
            await Client.RpcAsync(Session, "complete_building", payload);
            await GetKingdomAsync();
        }

        public async Task TrainTroopsAsync(string troopType, int amount)
        {
            var payload = JsonUtility.ToJson(new TrainTroopsRequest { troopType = troopType, amount = amount });
            await Client.RpcAsync(Session, "train_troops", payload);
            await GetKingdomAsync();
        }

        public async Task CompleteTrainingAsync()
        {
            await Client.RpcAsync(Session, "complete_training", "{}");
            await GetKingdomAsync();
        }

        public async Task<LevelUpHeroResponse> LevelUpHeroAsync(string heroId)
        {
            var payload = JsonUtility.ToJson(new HeroRequest { heroId = heroId });
            var rpc = await Client.RpcAsync(Session, "level_up_hero", payload);
            var res = JsonUtility.FromJson<LevelUpHeroResponse>(rpc.Payload);
            TakeState(res.kingdom, null);
            return res;
        }

        public async Task<WorldMapResponse> GetWorldMapAsync()
        {
            var rpc = await Client.RpcAsync(Session, "get_world_map", "{}");
            return JsonUtility.FromJson<WorldMapResponse>(rpc.Payload);
        }

        public async Task GuildHelpAsync(string targetUserId, string buildingKey)
        {
            var payload = JsonUtility.ToJson(new GuildHelpRequest { targetUserId = targetUserId, building = buildingKey });
            await Client.RpcAsync(Session, "guild_help", payload);
        }

        public async Task<string> MarchToTileAsync(string tileId)
        {
            var payload = JsonUtility.ToJson(new TileRequest { tileId = tileId });
            var rpc = await Client.RpcAsync(Session, "march_to_tile", payload);
            await GetKingdomAsync();
            return rpc.Payload;
        }

        public async Task<string> PlayDynastySiegeAsync(int stage)
        {
            var payload = JsonUtility.ToJson(new SiegeRequest { stage = stage });
            var rpc = await Client.RpcAsync(Session, "play_dynasty_siege", payload);
            await GetKingdomAsync();
            return rpc.Payload;
        }

        public async Task ForgeGearAsync(string gearId)
        {
            var payload = JsonUtility.ToJson(new GearRequest { gearId = gearId });
            await Client.RpcAsync(Session, "forge_gear", payload);
            await GetKingdomAsync();
        }

        public async Task EquipGearAsync(string gearId)
        {
            var payload = JsonUtility.ToJson(new GearRequest { gearId = gearId });
            await Client.RpcAsync(Session, "equip_gear", payload);
            await GetKingdomAsync();
        }

        public async Task UseItemAsync(string itemId, string targetBuilding = "farm")
        {
            var payload = JsonUtility.ToJson(new UseItemRequest { itemId = itemId, targetBuilding = targetBuilding });
            await Client.RpcAsync(Session, "use_item", payload);
            await GetKingdomAsync();
        }

        public async Task StartResearchAsync(string researchId)
        {
            var payload = JsonUtility.ToJson(new ResearchRequest { researchId = researchId });
            await Client.RpcAsync(Session, "start_research", payload);
            await GetKingdomAsync();
        }

        public async Task CompleteResearchAsync()
        {
            await Client.RpcAsync(Session, "complete_research", "{}");
            await GetKingdomAsync();
        }

        public async Task UpgradeTalentAsync(string talentKey)
        {
            var payload = JsonUtility.ToJson(new TalentRequest { talent = talentKey });
            await Client.RpcAsync(Session, "upgrade_talent", payload);
            await GetKingdomAsync();
        }

        public async Task DepositGemBankAsync(int amount, int durationSec = 5)
        {
            var payload = JsonUtility.ToJson(new GemBankRequest { amount = amount, durationSec = durationSec });
            await Client.RpcAsync(Session, "deposit_gem_bank", payload);
            await GetKingdomAsync();
        }

        public async Task ClaimGemBankAsync()
        {
            await Client.RpcAsync(Session, "claim_gem_bank", "{}");
            await GetKingdomAsync();
        }

        public async Task TriggerHuntingTrapAsync() => await Client.RpcAsync(Session, "trigger_hunting_trap", "{}");

        public async Task<string> RallyHuntingTrapAsync()
        {
            var rpc = await Client.RpcAsync(Session, "rally_hunting_trap", "{}");
            await GetKingdomAsync();
            return rpc.Payload;
        }

        public async Task<string> GetWonderStatusAsync()
        {
            var rpc = await Client.RpcAsync(Session, "get_wonder_status", "{}");
            return rpc.Payload;
        }

        public async Task<string> AttackWonderAsync()
        {
            var rpc = await Client.RpcAsync(Session, "attack_wonder", "{}");
            return rpc.Payload;
        }

        public async Task<string> GetKvkStatusAsync() => (await Client.RpcAsync(Session, "get_kvk_status", "{}")).Payload;
        public async Task<string> SubmitKvkPrepAsync(int points) => (await Client.RpcAsync(Session, "submit_kvk_prep", $"{{\"points\":{points}}}")).Payload;
        public async Task<string> KvkBattleClashAsync() { var r = await Client.RpcAsync(Session, "kvk_battle_clash", "{}"); await GetKingdomAsync(); return r.Payload; }
        public async Task<string> ReviveKvkTroopsAsync() { var r = await Client.RpcAsync(Session, "revive_kvk_troops", "{}"); await GetKingdomAsync(); return r.Payload; }
        public async Task<string> GetMailInboxAsync() => (await Client.RpcAsync(Session, "get_mail_inbox", "{}")).Payload;
        public async Task<string> ClaimDailyQuestAsync() { var r = await Client.RpcAsync(Session, "claim_daily_quest", "{}"); await GetKingdomAsync(); return r.Payload; }
        public async Task<string> PlayColosseumAsync() { var r = await Client.RpcAsync(Session, "play_colosseum", "{}"); await GetKingdomAsync(); return r.Payload; }
        public async Task<string> TradeCargoShipAsync() { var r = await Client.RpcAsync(Session, "trade_cargo_ship", "{}"); await GetKingdomAsync(); return r.Payload; }

        // ------------------------------------------------------------------
        // Milestone A — first playable. Mutating calls carry a requestId that is reused on
        // retries, so a lost response never charges or rewards twice.
        // ------------------------------------------------------------------

        public static string NewRequestId() => Guid.NewGuid().ToString();

        public async Task<string> CallWithRetryAsync(string rpcId, string payload, int attempts = 5)
        {
            Exception last = null;
            for (int i = 0; i < attempts; i++)
            {
                try
                {
                    if (Session == null || Session.HasExpired(DateTime.UtcNow.AddSeconds(30))) await SignInAsync();
                    var rpc = await Client.RpcAsync(Session, rpcId, payload);
                    return rpc.Payload;
                }
                catch (Exception raw)
                {
                    // The Nakama SDK wraps the server's answer when its own retries are used up
                    // (e.g. TaskCanceledException "Exceeded max retry attempts"); find the real one.
                    var api = ApiError(raw);
                    if (InBlitz && BlitzEnded(api, raw))
                    {
                        await SignInAsync(); // back to the main castle; OnBlitzLeft tells the screens
                        throw new Exception("This Blitz Kingdom has ended. You are back at your main castle; claim your reward on the Blitz page.");
                    }
                    if (api != null && !IsRetryable(api)) throw api; // the server said no: do not retry
                    last = (Exception)api ?? raw; // conflict, network error or timeout
                }
                if (i + 1 < attempts) await Task.Delay(400 * (i + 1));
            }
            throw last ?? new Exception($"{rpcId} failed");
        }

        // How the server words "two changes met, nothing was saved, send it again".
        private static readonly string[] Clashes =
        {
            "another request", "with the same requestId", "changed while", "changed meanwhile",
            "is busy", "at the same moment", "Could not place your castle", "Could not make a referral code"
        };

        // -1 is the Unity adapter's code for "no connection".
        public static bool IsRetryable(ApiResponseException e)
        {
            if (e.StatusCode >= 500 && e.Message != null)
                foreach (var clash in Clashes)
                    if (e.Message.IndexOf(clash, StringComparison.OrdinalIgnoreCase) >= 0) return true;
            return e.StatusCode <= 0 || e.StatusCode == 408 || e.StatusCode == 502 || e.StatusCode == 503 || e.StatusCode == 504;
        }

        public static ApiResponseException ApiError(Exception e)
        {
            for (var x = e; x != null; x = x.InnerException)
            {
                if (x is ApiResponseException api) return api;
                if (x is AggregateException agg && agg.InnerExceptions.Count > 0) return ApiError(agg.InnerExceptions[0]);
            }
            return null;
        }

        // Server error text for the player: the runtime error message without the JSON wrapper,
        // the "Error: " prefix or the script location.
        public static string Describe(Exception e)
        {
            var api = ApiError(e);
            if (api != null && !string.IsNullOrEmpty(api.Message)) return CleanServerMessage(api.Message);
            return "Could not reach the server. Check your connection and try again.";
        }

        public static string CleanServerMessage(string raw)
        {
            string msg = raw;
            int key = msg.IndexOf("\"message\":\"", StringComparison.Ordinal);
            if (msg.TrimStart().StartsWith("{") && key >= 0)
            {
                int start = key + 11;
                int end = msg.IndexOf('"', start);
                while (end > 0 && msg[end - 1] == '\\') end = msg.IndexOf('"', end + 1);
                if (end > start) msg = msg.Substring(start, end - start).Replace("\\\"", "\"");
            }
            if (msg.StartsWith("Error: ")) msg = msg.Substring(7);
            int at = msg.IndexOf(" at rpc", StringComparison.Ordinal);
            if (at < 0) at = msg.IndexOf(" at ", StringComparison.Ordinal) > 0 && msg.Contains("index.js") ? msg.IndexOf(" at ", StringComparison.Ordinal) : -1;
            if (at > 0) msg = msg.Substring(0, at);
            return msg.Trim();
        }

        private T Apply<T>(string json) where T : FtueResponse
        {
            var res = JsonUtility.FromJson<T>(json);
            TakeState(res.kingdom, res.objective);
            return res;
        }

        // Two requests can cross: the answer to the older one may arrive last. Showing it would put back
        // old resources and an old goal, so an answer with a lower rev for the same player is dropped.
        public bool TakeState(KingdomState kingdom, Objective objective)
        {
            if (kingdom != null && CurrentKingdom != null && kingdom.rev > 0
                && kingdom.userId == CurrentKingdom.userId && kingdom.rev < CurrentKingdom.rev) return false;
            if (objective != null) CurrentObjective = objective;
            if (kingdom != null)
            {
                CurrentKingdom = kingdom;
                OnKingdomUpdated?.Invoke(CurrentKingdom);
            }
            return true;
        }

        public async Task MarkIntroSeenAsync()
        {
            await CallWithRetryAsync("ftue_intro_seen", "{}");
        }

        public async Task<FtueResponse> GetObjectiveAsync() => Apply<FtueResponse>(await CallWithRetryAsync("get_objective", "{}"));

        public async Task<BattleStartResponse> StartSiegeAsync() => Apply<BattleStartResponse>(await CallWithRetryAsync("siege_start", "{}"));

        // Packages 29 + 30: Daily / Endless Siege and Quick Play.
        public SiegeModesInfo LastSiegeModes { get; private set; }

        public async Task<SiegeModesResponse> SiegeModesAsync()
        {
            var r = Apply<SiegeModesResponse>(await CallWithRetryAsync("siege_modes", "{}"));
            LastSiegeModes = r.modes;
            return r;
        }

        public async Task<BattleStartResponse> StartDailySiegeAsync(bool mentor = false) => Apply<BattleStartResponse>(await CallWithRetryAsync("daily_siege_start", mentor ? "{\"mentor\":true}" : "{}"));

        public async Task<DailySiegeFinishResponse> FinishDailySiegeAsync(BattleReport report)
            => Apply<DailySiegeFinishResponse>(await CallWithRetryAsync("daily_siege_finish", JsonUtility.ToJson(report)));

        public async Task<BattleStartResponse> StartSiegePracticeAsync() => Apply<BattleStartResponse>(await CallWithRetryAsync("siege_practice_start", "{}"));

        public async Task<DailySiegeFinishResponse> FinishSiegePracticeAsync(BattleReport report)
            => Apply<DailySiegeFinishResponse>(await CallWithRetryAsync("siege_practice_finish", JsonUtility.ToJson(report)));

        public async Task<BattleStartResponse> StartEndlessSiegeAsync() => Apply<BattleStartResponse>(await CallWithRetryAsync("endless_siege_start", "{}"));

        public async Task<EndlessSiegeFinishResponse> FinishEndlessSiegeAsync(BattleReport report)
            => Apply<EndlessSiegeFinishResponse>(await CallWithRetryAsync("endless_siege_finish", JsonUtility.ToJson(report)));

        // Packages 27 + 38 — notifications, quiet hours, account recovery.
        public async Task<NotifyResponse> NotifyGetAsync() => Apply<NotifyResponse>(await CallWithRetryAsync("notify_get", "{}"));
        public async Task<NotifyResponse> NotifySetAsync(string json) => Apply<NotifyResponse>(await CallWithRetryAsync("notify_set", json));
        // Package 50 — push notifications: the phone's Firebase token, and the language the server writes in.
        public async Task<PushResponse> PushRegisterAsync(string token, string platform, string lang)
            => JsonUtility.FromJson<PushResponse>(await CallWithRetryAsync("push_register", Json("token", token, "platform", platform, "lang", lang)));
        public async Task<PushResponse> PushUnregisterAsync(string token)
            => JsonUtility.FromJson<PushResponse>(await CallWithRetryAsync("push_unregister", Json("token", token ?? "")));
        public async Task<RecoveryResponse> RecoveryStatusAsync() => Apply<RecoveryResponse>(await CallWithRetryAsync("recovery_status", "{}"));
        public async Task<RecoveryResponse> CreateRecoveryCodeAsync() => Apply<RecoveryResponse>(await CallWithRetryAsync("recovery_code_create", "{}"));
        public async Task<RecoveryResponse> RevokeRecoveryCodeAsync() => Apply<RecoveryResponse>(await CallWithRetryAsync("recovery_code_revoke", "{}"));

        // Ignores spaces, dashes and case, like the server.
        public static string RecoveryCustomId(string code)
        {
            var sb = new System.Text.StringBuilder("cod-recovery-");
            foreach (char c in (code ?? "").ToUpperInvariant()) if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) sb.Append(c);
            return sb.ToString();
        }

        // Signs this phone in to the account the code belongs to (never creating one), links this phone
        // to it under a fresh device ID and keeps that session, so the next launch opens the same account.
        public async Task RecoverWithCodeAsync(string code)
        {
            if (Client == null) await SignInAsync();
            string id = RecoveryCustomId(code);
            if (id.Length < "cod-recovery-".Length + 16) throw new Exception("Enter the whole 16-character recovery code.");
            ISession recovered;
            try { recovered = await Client.AuthenticateCustomAsync(id, null, false); }
            catch (ApiResponseException) { throw new Exception("That recovery code does not match an account."); }
            string phone = Guid.NewGuid().ToString();
            await Client.LinkDeviceAsync(recovered, phone);
            Session = recovered;
            PlayerPrefs.SetString(PrefDeviceId, phone);
            PlayerPrefs.SetString(PrefAuthToken, recovered.AuthToken);
            PlayerPrefs.SetString(PrefRefreshToken, recovered.RefreshToken ?? "");
            PlayerPrefs.Save();
        }

        // Packages 42–44 — Adventure: beasts, the Trial of Ages, relics, festivals, the world boss, news.
        public async Task<BeastResponse> BeastAsync(string action = null, int times = 1)
            => Apply<BeastResponse>(await CallWithRetryAsync("beast", action == null ? "{}" : Json("action", action, "times", times)));

        public async Task<TrialResponse> TrialAsync(bool challenge)
            => Apply<TrialResponse>(await CallWithRetryAsync("trial_of_ages", challenge ? Json("challenge", true, "requestId", Guid.NewGuid().ToString()) : "{}"));

        public async Task<RelicsResponse> RelicsAsync(string action = null)
            => Apply<RelicsResponse>(await CallWithRetryAsync("relics", action == null ? "{}" : Json("action", action, "requestId", Guid.NewGuid().ToString())));

        public async Task<FestivalResponse> FestivalAsync(string claim = null)
            => Apply<FestivalResponse>(await CallWithRetryAsync("festival", claim == null ? "{}" : Json("claim", claim)));

        public async Task<BossResponse> WorldBossAsync(int infantry = 0, int ranged = 0, int cavalry = 0)
            => Apply<BossResponse>(await CallWithRetryAsync("world_boss", infantry + ranged + cavalry <= 0 ? "{}"
                : Json("troops", new RawJson(Json("infantry", infantry, "ranged", ranged, "cavalry", cavalry)), "requestId", Guid.NewGuid().ToString())));

        public async Task<GazetteResponse> GazetteAsync() => Apply<GazetteResponse>(await CallWithRetryAsync("kingdom_gazette", "{}"));

        public async Task<ComebackResponse> ComebackAsync(int day = 0)
            => Apply<ComebackResponse>(await CallWithRetryAsync("comeback", day <= 0 ? "{}" : Json("day", day)));

        // Field panel — decrees, awakening and ransom, signature items, creator codes, map tactics, replays.
        public async Task<DecreeResponse> DecreeAsync(string decree = null)
            => Apply<DecreeResponse>(await CallWithRetryAsync("royal_decree", decree == null ? "{}" : Json("decree", decree)));

        public Task<HeroRosterResponse> AwakenHeroAsync(string heroId) => RosterCall("hero_awaken", Json("heroId", heroId));

        public async Task<RansomResponse> RansomAsync(bool pay = false)
            => Apply<RansomResponse>(await CallWithRetryAsync("hero_ransom", pay ? Json("pay", true) : "{}"));

        public async Task<RansomResponse> RansomClaimAsync() => Apply<RansomResponse>(await CallWithRetryAsync("ransom_claim", "{}"));

        public async Task<SharedReplayResponse> ReplayAsync(string id)
            => JsonUtility.FromJson<SharedReplayResponse>(await CallWithRetryAsync("replay_view", Json("id", id)));

        public async Task<SignatureResponse> SignatureItemsAsync()
            => JsonUtility.FromJson<SignatureResponse>(await CallWithRetryAsync("signature_items", "{}"));

        public async Task<CreatorResponse> CreatorCodeAsync(string code = null)
            => Apply<CreatorResponse>(await CallWithRetryAsync("creator_code", code == null ? "{}" : Json("code", code)));

        public async Task<CeasefireResponse> CeasefireAsync(string action = null, string guildId = null)
            => Apply<CeasefireResponse>(await CallWithRetryAsync("ceasefire", action == null ? "{}" : Json("action", action, "guildId", guildId)));

        public async Task<SupplyDropResponse> SupplyDropAsync(string claim = null)
            => Apply<SupplyDropResponse>(await CallWithRetryAsync("supply_drop", claim == null ? "{}" : Json("claim", claim)));

        public async Task<ShrineResponse> ShrineAsync(string shrineId = null, int infantry = 0)
            => Apply<ShrineResponse>(await CallWithRetryAsync("shrine", shrineId == null ? "{}" : Json("shrineId", shrineId, "troops", new RawJson("{\"infantry\":" + infantry + ",\"ranged\":0,\"cavalry\":0}"), "requestId", NewRequestId())));

        public async Task<TribeResponse> TribeScoutAsync(int x = -1, int y = -1)
            => Apply<TribeResponse>(await CallWithRetryAsync("tribe_scout", x < 0 ? "{}" : Json("x", x, "y", y, "requestId", NewRequestId())));

        public async Task<FieldResponse> FieldViewAsync() => Apply<FieldResponse>(await CallWithRetryAsync("field_view", "{}"));

        // Package 52 — map events. forecastX/Y: the 24-hour forecast for any point (default: your castle).
        public async Task<MapEventsResponse> MapEventsAsync(int forecastX = -1, int forecastY = -1)
            => Apply<MapEventsResponse>(await CallWithRetryAsync("map_events", forecastX < 0 ? "{}" : Json("forecastAt", new RawJson(Json("x", forecastX, "y", forecastY)))));

        // Strike the Gold Rush meteor with Infantry (3 strikes per meteor).
        public async Task<MapEventsResponse> GoldRushStrikeAsync(int infantry, int ranged = 0, int cavalry = 0)
            => Apply<MapEventsResponse>(await CallWithRetryAsync("gold_rush", Json("troops", new RawJson(Json("infantry", infantry, "ranged", ranged, "cavalry", cavalry)), "requestId", NewRequestId())));

        // Collect the Gold (and, for the last holder, the Speedups) from the meteor that burnt out.
        public async Task<MapEventsResponse> GoldRushCollectAsync()
            => Apply<MapEventsResponse>(await CallWithRetryAsync("gold_rush", Json("collect", true, "requestId", NewRequestId())));

        public async Task<MapEventsResponse> MerchantBuyAsync(string offerId)
            => Apply<MapEventsResponse>(await CallWithRetryAsync("merchant_buy", Json("offerId", offerId, "requestId", NewRequestId())));

        // Package 53 — Ambush Camp in a forest near your castle, and castle banners.
        public async Task<AmbushResponse> AmbushViewAsync() => Apply<AmbushResponse>(await CallWithRetryAsync("ambush_camp", "{}"));

        public async Task<AmbushResponse> AmbushCampAsync(float x, float y, int infantry, int ranged, int cavalry)
            => Apply<AmbushResponse>(await CallWithRetryAsync("ambush_camp", Json("x", x, "y", y, "troops", new RawJson(Json("infantry", infantry, "ranged", ranged, "cavalry", cavalry)), "requestId", NewRequestId())));

        public async Task<AmbushResponse> AmbushDismissAsync()
            => Apply<AmbushResponse>(await CallWithRetryAsync("ambush_camp", Json("dismiss", true, "requestId", NewRequestId())));

        // Package 54: the free tiles a march on its way can turn to, then the turn itself.
        public async Task<RedirectOptionsResponse> MarchRedirectOptionsAsync(string marchId)
            => JsonUtility.FromJson<RedirectOptionsResponse>(await CallWithRetryAsync("march_redirect", Json("marchId", marchId)));

        public async Task<RedirectResponse> MarchRedirectAsync(string marchId, string tileId, string requestId)
            => Apply<RedirectResponse>(await CallWithRetryAsync("march_redirect", Json("marchId", marchId, "tileId", tileId, "requestId", requestId)));

        // The War Heat-Map, the latest clashes and your Champion Duel record.
        public async Task<WarFrontResponse> WarFrontAsync()
            => JsonUtility.FromJson<WarFrontResponse>(await CallWithRetryAsync("war_front", "{}"));

        // Package 55 — Gather Orders: list (and send the ready ones), put one on a gathering march, or cancel one.
        public async Task<GatherOrdersResponse> GatherOrdersAsync()
            => Apply<GatherOrdersResponse>(await CallWithRetryAsync("gather_order", "{}"));

        public async Task<GatherOrdersResponse> GatherOrderAsync(string marchId, int runs)
            => Apply<GatherOrdersResponse>(await CallWithRetryAsync("gather_order", Json("marchId", marchId, "runs", runs, "requestId", NewRequestId())));

        public async Task<GatherOrdersResponse> GatherOrderCancelAsync(string orderId)
            => Apply<GatherOrdersResponse>(await CallWithRetryAsync("gather_order", Json("cancel", orderId, "requestId", NewRequestId())));

        // Battlefield Gem Mines: strike one with Infantry (3 strikes each), or collect the Gems once it closes.
        public async Task<WarSpoilsResponse> GemMineStrikeAsync(string mineId, int infantry)
            => Apply<WarSpoilsResponse>(await CallWithRetryAsync("war_spoils", Json("mineId", mineId, "troops", new RawJson(Json("infantry", infantry, "ranged", 0, "cavalry", 0)), "requestId", NewRequestId())));

        public async Task<WarSpoilsResponse> GemMineCollectAsync(string mineId)
            => Apply<WarSpoilsResponse>(await CallWithRetryAsync("war_spoils", Json("mineId", mineId, "collect", true, "requestId", NewRequestId())));

        // kind: recruiting, peace, war, trade, hunting, celebrate; "" lowers the banner.
        public async Task<BannerResponse> CastleBannerAsync(string kind)
            => Apply<BannerResponse>(await CallWithRetryAsync("castle_banner", Json("kind", kind ?? "")));

        // Weather Horn, Outpost Banner, Monster Lure and caravans answer with the castle; the panel re-reads field_view.
        public async Task<FtueResponse> FieldActionAsync(string rpc, params object[] fields)
            => Apply<FtueResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        // Package 42 (third set) — bridges, harbours and sea routes.
        public async Task<WaterResponse> WaterViewAsync() => Apply<WaterResponse>(await CallWithRetryAsync("water_view", "{}"));

        // action: "sabotage" (sends `infantry` against the bridge guard) or "repair" (Timber and Stone).
        public async Task<WaterResponse> BridgeAsync(string bridgeId, string action, int infantry = 0)
            => Apply<WaterResponse>(await CallWithRetryAsync("bridge", Json("bridgeId", bridgeId, "action", action,
                "troops", action == "sabotage" ? new RawJson(Json("infantry", infantry, "ranged", 0, "cavalry", 0)) : (object)null, "requestId", NewRequestId())));

        public async Task<WaterResponse> HarbourAsync(string harbourId, int infantry)
            => Apply<WaterResponse>(await CallWithRetryAsync("harbour", Json("harbourId", harbourId, "troops", new RawJson(Json("infantry", infantry, "ranged", 0, "cavalry", 0)), "requestId", NewRequestId())));

        // Package 43 — the Living Throne Room. userId null: your own room; a Guildmate's id: visit theirs.
        public async Task<ThroneRoomResponse> ThroneRoomAsync(string userId = null)
            => Apply<ThroneRoomResponse>(await CallWithRetryAsync("throne_room", userId == null ? "{}" : Json("userId", userId)));

        // Chooses the heroes (up to 5) and relics (up to 3) shown in your own room.
        public async Task<ThroneRoomResponse> ThroneArrangeAsync(string[] heroes, string[] relics)
            => Apply<ThroneRoomResponse>(await CallWithRetryAsync("throne_room", Json("heroes", new RawJson(JsonArray(heroes)), "relics", new RawJson(JsonArray(relics)))));

        public async Task<ThroneRoomResponse> ThroneRespectAsync(string userId)
            => Apply<ThroneRoomResponse>(await CallWithRetryAsync("throne_respect", Json("userId", userId)));

        // Package 45 (last set) — bounties, Festival Lanterns, Triumph Fireworks and Royal Marks.
        public async Task<BountiesResponse> BountiesAsync() => Apply<BountiesResponse>(await CallWithRetryAsync("bounties", "{}"));

        public async Task<GiftResponse> LanternGiftAsync() => Apply<GiftResponse>(await CallWithRetryAsync("lantern_gift", "{}"));

        public async Task<GiftResponse> FireworksGiftAsync(string id) => Apply<GiftResponse>(await CallWithRetryAsync("fireworks_gift", Json("id", id)));

        // Package 44 — Blitz Kingdoms. The Blitz castle is a separate server account: blitz_enter hands
        // this account a short session for it. That session is never saved, so closing the app, the
        // session running out or the season ending always brings the player back to the main castle.
        public bool InBlitz { get; private set; }
        public long BlitzEndAt { get; private set; }
        public event Action OnBlitzLeft;

        public async Task<BlitzResponse> BlitzViewAsync() => Apply<BlitzResponse>(await CallWithRetryAsync("blitz_view", "{}"));

        public async Task<BlitzResponse> BlitzClaimAsync(int season)
            => Apply<BlitzResponse>(await CallWithRetryAsync("blitz_claim", Json("season", season, "requestId", NewRequestId())));

        // Switches this client to the Blitz castle. Call GetKingdomAsync afterwards to load it.
        public async Task<BlitzEnterResponse> BlitzEnterAsync()
        {
            if (InBlitz) throw new Exception("You are already in the Blitz Kingdom.");
            var res = JsonUtility.FromJson<BlitzEnterResponse>(await CallWithRetryAsync("blitz_enter", "{}"));
            var blitz = Nakama.Session.Restore(res.token);
            if (blitz == null) throw new Exception("Could not open the Blitz Kingdom. Please try again.");
            Session = blitz;
            InBlitz = true;
            BlitzEndAt = res.endAt;
            return res;
        }

        // Back to the main castle (its saved sign-in). Call GetKingdomAsync afterwards, or GameFlow.Boot.
        public async Task LeaveBlitzAsync()
        {
            if (!InBlitz) return;
            await SignInAsync();
        }

        private static bool BlitzEnded(ApiResponseException api, Exception raw)
        {
            string msg = api != null ? api.Message : raw.Message;
            if (msg != null && msg.Contains("Blitz Kingdom has ended")) return true;
            return api != null && api.StatusCode == 401; // the short Blitz session ran out
        }

        private static string JsonArray(string[] items)
        {
            var sb = new System.Text.StringBuilder("[");
            for (int i = 0; i < (items ?? new string[0]).Length; i++)
            {
                if (i > 0) sb.Append(',');
                sb.Append('"').Append(Escape(items[i] ?? "")).Append('"');
            }
            return sb.Append(']').ToString();
        }

        // Package 46 — Kingdoms, the Border Charter, and accounts on more than one platform.
        public async Task<KingdomRealmsResponse> KingdomInfoAsync() => Apply<KingdomRealmsResponse>(await CallWithRetryAsync("kingdom_info", "{}"));

        public async Task<KingdomMigrateResponse> KingdomMigrateAsync(int realm)
            => Apply<KingdomMigrateResponse>(await CallWithRetryAsync("kingdom_migrate", Json("realm", realm, "requestId", Guid.NewGuid().ToString())));

        public async Task<AccountLinksResponse> AccountLinksAsync()
        {
            var rpc = await CallWithRetryAsync("account_links", "{}");
            return JsonUtility.FromJson<AccountLinksResponse>(rpc);
        }

        // Steam (PC): the same account on phone and PC (cross-save). `ticket` is the hex session
        // ticket from Steamworks (SteamUser.GetAuthSessionTicket), which only the PC build has.
        public async Task LinkSteamAsync(string ticket)
        {
            if (Client == null || Session == null) await SignInAsync();
            await Client.LinkSteamAsync(Session, ticket, false);
        }

        // Signs a PC in to the account linked to this Steam user (never creating one: link on the
        // phone first, or play on PC and link the phone with a recovery code).
        public async Task SignInWithSteamAsync(string ticket)
        {
            if (Client == null) await SignInAsync();
            ISession s;
            try { s = await Client.AuthenticateSteamAsync(ticket, null, false); }
            catch (ApiResponseException) { throw new Exception("No account is linked to this Steam user yet."); }
            Session = s;
            PlayerPrefs.SetString(PrefAuthToken, s.AuthToken);
            PlayerPrefs.SetString(PrefRefreshToken, s.RefreshToken ?? "");
            PlayerPrefs.Save();
        }

        // Package 20 — hero roster.
        public HeroRosterInfo LastRoster { get; private set; }

        private async Task<HeroRosterResponse> RosterCall(string rpc, string json)
        {
            var res = Apply<HeroRosterResponse>(await CallWithRetryAsync(rpc, json));
            if (res.roster != null) LastRoster = res.roster;
            return res;
        }

        public Task<HeroRosterResponse> HeroRosterAsync() => RosterCall("hero_roster", "{}");
        public Task<HeroRosterResponse> RecruitHeroAsync(string heroId) => RosterCall("hero_recruit", JsonUtility.ToJson(new HeroIdRequest { heroId = heroId }));
        public Task<HeroRosterResponse> StarUpHeroAsync(string heroId) => RosterCall("hero_star_up", JsonUtility.ToJson(new HeroIdRequest { heroId = heroId }));
        public Task<HeroRosterResponse> RosterLevelUpAsync(string heroId) => RosterCall("hero_level_up", JsonUtility.ToJson(new HeroIdRequest { heroId = heroId }));
        public Task<HeroRosterResponse> AssignHeroAsync(string heroId, string slot) => RosterCall("hero_assign", JsonUtility.ToJson(new HeroAssignRequest { heroId = heroId, slot = slot }));
        public Task<HeroRosterResponse> SetCampaignTargetAsync(string heroId) => RosterCall("hero_campaign_target", JsonUtility.ToJson(new HeroIdRequest { heroId = heroId }));
        public Task<HeroRosterResponse> TavernExchangeAsync(string heroId, string mode, int shards = 1)
            => RosterCall("tavern_exchange", JsonUtility.ToJson(new TavernRequest { heroId = heroId, mode = mode, shards = shards, requestId = Guid.NewGuid().ToString() }));

        // Package 22 — research, talents, specialists, gear.
        public ProgressionInfo LastProgression { get; private set; }

        private ProgressionResponse KeepProgression(ProgressionResponse res)
        {
            if (res.progression != null) LastProgression = res.progression;
            return res;
        }

        public async Task<ProgressionResponse> ProgressionAsync()
            => KeepProgression(Apply<ProgressionResponse>(await CallWithRetryAsync("progression_view", "{}")));

        public async Task<ProgressionResponse> StartResearchNodeAsync(string researchId)
            => KeepProgression(Apply<ProgressionResponse>(await CallWithRetryAsync("research_start",
                JsonUtility.ToJson(new ResearchStartRequest { researchId = researchId, requestId = Guid.NewGuid().ToString() }))));

        public async Task<TalentsResponse> UpgradeLordTalentAsync(string talent)
            => Apply<TalentsResponse>(await CallWithRetryAsync("talent_upgrade", JsonUtility.ToJson(new TalentRequest { talent = talent })));

        public async Task<TalentsResponse> ResetLordTalentsAsync() => Apply<TalentsResponse>(await CallWithRetryAsync("talent_reset", "{}"));

        public async Task<ProgressionResponse> TrainSpecialistsAsync(string kind, int amount)
            => KeepProgression(Apply<ProgressionResponse>(await CallWithRetryAsync("specialist_train",
                JsonUtility.ToJson(new SpecialistRequest { kind = kind, amount = amount, requestId = Guid.NewGuid().ToString() }))));

        public async Task<GearResponse> CombineGearAsync(string[] uids)
            => Apply<GearResponse>(await CallWithRetryAsync("gear_combine",
                JsonUtility.ToJson(new GearCombineRequest { uids = uids, requestId = Guid.NewGuid().ToString() })));

        public async Task<GearResponse> SaveGearPresetAsync(string name)
            => Apply<GearResponse>(await CallWithRetryAsync("gear_preset_save", JsonUtility.ToJson(new GearPresetRequest { name = name })));

        public async Task<GearResponse> ApplyGearPresetAsync(string name)
            => Apply<GearResponse>(await CallWithRetryAsync("gear_preset_apply", JsonUtility.ToJson(new GearPresetRequest { name = name })));

        public async Task<QuickPlayResponse> QuickPlayAsync() => Apply<QuickPlayResponse>(await CallWithRetryAsync("quick_play", "{}"));

        public async Task<SiegeFinishResponse> FinishSiegeAsync(BattleReport report)
            => Apply<SiegeFinishResponse>(await CallWithRetryAsync("siege_finish", JsonUtility.ToJson(report)));

        public async Task<RebuildResponse> RebuildStepAsync(string step, string requestId)
            => Apply<RebuildResponse>(await CallWithRetryAsync("rebuild_step", JsonUtility.ToJson(new RebuildRequest { step = step, requestId = requestId })));

        public async Task<TrainFirstBatchResponse> TrainFirstBatchAsync(string requestId)
            => Apply<TrainFirstBatchResponse>(await CallWithRetryAsync("train_first_batch", JsonUtility.ToJson(new RequestOnly { requestId = requestId })));

        public async Task<FtueResponse> CompletePracticeAsync() => Apply<FtueResponse>(await CallWithRetryAsync("practice_complete", "{}"));

        public async Task<BattleStartResponse> StartCampaignAsync(string stageId = null)
            => Apply<BattleStartResponse>(await CallWithRetryAsync("campaign_start", string.IsNullOrEmpty(stageId) ? "{}" : Json("stageId", stageId)));

        // Package 23: campaign chapters, daily quests, achievements, the Royal Treasury and events.
        public async Task<CampaignListResponse> CampaignListAsync() => Apply<CampaignListResponse>(await CallWithRetryAsync("campaign_list", "{}"));

        public DailyView LastDaily { get; private set; }

        // Package 21: the whole city with costs, gates and effects; finished constructions complete here.
        public CityInfo LastCity { get; private set; }

        public async Task<CityResponse> GetCityAsync()
        {
            var res = Apply<CityResponse>(await CallWithRetryAsync("get_city", "{}"));
            if (res.city != null) LastCity = res.city;
            return res;
        }

        // Package 26: VIP (view, daily streak claim). Package 32: Battle Pass and weekly chapters.
        public async Task<VipResponse> VipAsync(string rpc, params object[] fields)
            => Apply<VipResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        public async Task<PassResponse> PassAsync(string rpc, params object[] fields)
            => Apply<PassResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        public async Task<DailyResponse> DailyAsync(string rpc, params object[] fields)
        {
            var res = Apply<DailyResponse>(await CallWithRetryAsync(rpc, Json(fields)));
            if (res.daily != null) LastDaily = res.daily;
            return res;
        }

        public async Task<CampaignFinishResponse> FinishCampaignAsync(BattleReport report)
            => Apply<CampaignFinishResponse>(await CallWithRetryAsync("campaign_finish", JsonUtility.ToJson(report)));

        // ------------------------------------------------------------------ Milestone B: Kingdom map

        public async Task<MapViewResponse> MapViewAsync(float x, float y, float radius)
            => Apply<MapViewResponse>(await CallWithRetryAsync("map_view", JsonUtility.ToJson(new MapViewRequest { x = x, y = y, radius = radius })));

        public async Task<MapSearchResponse> MapSearchAsync(string kind, int minLevel, float x, float y, int maxLevel = 99)
            => JsonUtility.FromJson<MapSearchResponse>(await CallWithRetryAsync("map_search", JsonUtility.ToJson(new MapSearchRequest { kind = kind, minLevel = minLevel, maxLevel = maxLevel, x = x, y = y })));

        // Package 10: Forge, gear and Hospital.
        public async Task<ArmoryResponse> ArmoryAsync()
            => Apply<ArmoryResponse>(await CallWithRetryAsync("armory", "{}"));

        public async Task<ArmoryResponse> ForgeCraftAsync(string recipeId, string requestId)
            => Apply<ArmoryResponse>(await CallWithRetryAsync("forge_craft", JsonUtility.ToJson(new ForgeRequest { recipeId = recipeId, requestId = requestId })));

        public async Task<ArmoryResponse> GearEquipAsync(string uid, string heroId)
            => Apply<ArmoryResponse>(await CallWithRetryAsync("gear_equip", JsonUtility.ToJson(new GearOwnerRequest { uid = uid, heroId = heroId })));

        public async Task<ArmoryResponse> GearUnequipAsync(string uid)
            => Apply<ArmoryResponse>(await CallWithRetryAsync("gear_unequip", JsonUtility.ToJson(new GearOwnerRequest { uid = uid })));

        // Package 11: Inventory.
        public async Task<InventoryResponse> InventoryAsync()
            => Apply<InventoryResponse>(await CallWithRetryAsync("inventory", "{}"));

        // target (package 19): which queue a speedup shortens: training, healing, research or construction:<building>.
        // Items that need a choice (Nation, hero, map spot): extra fields go with the use.
        public async Task<InventoryResponse> ItemUseWithAsync(string itemId, string requestId, params object[] extra)
        {
            var fields = new System.Collections.Generic.List<object> { "itemId", itemId, "quantity", 1, "requestId", requestId };
            fields.AddRange(extra);
            return Apply<InventoryResponse>(await CallWithRetryAsync("item_use", Json(fields.ToArray())));
        }

        public async Task<InventoryResponse> ItemUseAsync(string itemId, int quantity, string marchId, string requestId, string target = null)
            => Apply<InventoryResponse>(await CallWithRetryAsync("item_use", JsonUtility.ToJson(new ItemUseRequest { itemId = itemId, quantity = quantity, marchId = marchId, requestId = requestId, target = target })));

        // Milestone C package 12: Guilds. Payloads are built with Json(...) so only the fields
        // given are sent (JsonUtility would send every field with its default).
        public async Task<GuildResponse> GuildAsync(string rpc, params object[] fields)
            => Apply<GuildResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        public async Task<CitadelResponse> CitadelAsync(string rpc, params object[] fields)
            => Apply<CitadelResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        public async Task<EventHubResponse> EventAsync(string rpc, params object[] fields)
            => Apply<EventHubResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        // Packages 24–28: Guild progression, Chronicle, leaderboards, shop, live events and support.
        public async Task<T> LiveOpsAsync<T>(string rpc, params object[] fields) where T : FtueResponse
            => Apply<T>(await CallWithRetryAsync(rpc, Json(fields)));

        // Crash and error reports: best effort, never throws.
        public async Task ReportTelemetryAsync(string eventsJson)
        {
            try { if (Session != null) await Client.RpcAsync(Session, "telemetry_report", "{\"events\":" + eventsJson + "}"); }
            catch (Exception) { }
        }

        public async Task<PvpResponse> PvpAsync(string rpc, params object[] fields)
            => Apply<PvpResponse>(await CallWithRetryAsync(rpc, Json(fields)));

        public static RawJson TroopsJson(MarchTroops t) => new RawJson(JsonUtility.ToJson(t));

        public async Task<GuildListResponse> GuildListAsync(string query)
            => Apply<GuildListResponse>(await CallWithRetryAsync("guild_list", Json("query", query ?? "")));

        public readonly struct RawJson { public readonly string Text; public RawJson(string text) { Text = text; } }

        // Json("name", "Majapahit", "open", true, "link", new RawJson("{...}")) -> {"name":"Majapahit","open":true,...}
        public static string Json(params object[] fields)
        {
            var sb = new System.Text.StringBuilder("{");
            for (int i = 0; i + 1 < fields.Length; i += 2)
            {
                var v = fields[i + 1];
                if (v == null) continue;
                if (sb.Length > 1) sb.Append(',');
                sb.Append('"').Append(fields[i]).Append("\":");
                switch (v)
                {
                    case string s: sb.Append('"').Append(Escape(s)).Append('"'); break;
                    case bool b: sb.Append(b ? "true" : "false"); break;
                    case float f: sb.Append(f.ToString(System.Globalization.CultureInfo.InvariantCulture)); break;
                    case double d: sb.Append(d.ToString(System.Globalization.CultureInfo.InvariantCulture)); break;
                    case RawJson r: sb.Append(r.Text); break;
                    default: sb.Append(Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture)); break;
                }
            }
            return sb.Append('}').ToString();
        }

        private static string Escape(string s)
        {
            var sb = new System.Text.StringBuilder();
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') sb.Append('\\').Append(c);
                else if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4"));
                else sb.Append(c);
            }
            return sb.ToString();
        }

        // Package 17: Battle Planner.
        public async Task<PresetListResponse> PresetListAsync()
            => Apply<PresetListResponse>(await CallWithRetryAsync("preset_list", "{}"));

        public async Task<PresetListResponse> PresetSaveAsync(string presetId, string name, MarchTroops troops)
            => Apply<PresetListResponse>(await CallWithRetryAsync("preset_save", JsonUtility.ToJson(new PresetRequest { presetId = presetId, name = name, troops = troops })));

        public async Task<PresetListResponse> PresetDeleteAsync(string presetId)
            => Apply<PresetListResponse>(await CallWithRetryAsync("preset_delete", JsonUtility.ToJson(new PresetRequest { presetId = presetId })));

        // troops null and presetId empty: plan with every troop at home.
        public async Task<BattlePlanResponse> BattlePlanAsync(string tileId, MarchTroops troops, string presetId, string scoutReportId = null, string scoutOwnerId = null)
        {
            string json = JsonUtility.ToJson(new PlanRequest { tileId = tileId, presetId = presetId, scoutReportId = scoutReportId, scoutOwnerId = scoutOwnerId });
            if (troops != null) json = json.TrimEnd('}') + ",\"troops\":" + JsonUtility.ToJson(troops) + "}";
            return Apply<BattlePlanResponse>(await CallWithRetryAsync("battle_plan", json));
        }

        public async Task<BattleExplainResponse> BattleExplainAsync(string reportId)
            => Apply<BattleExplainResponse>(await CallWithRetryAsync("battle_explain", JsonUtility.ToJson(new ReportRequest { reportId = reportId })));

        public async Task<BattleReplayResponse> BattleReplayAsync(string reportId, MarchTroops troops)
            => Apply<BattleReplayResponse>(await CallWithRetryAsync("battle_replay", JsonUtility.ToJson(new ReplayRequest { reportId = reportId, troops = troops })));

        public async Task<TimerBreakdownResponse> TimerBreakdownAsync()
            => Apply<TimerBreakdownResponse>(await CallWithRetryAsync("timer_breakdown", "{}"));

        // Package 15: Recovery and reports.
        public async Task<TroopStatusResponse> TroopStatusAsync()
            => Apply<TroopStatusResponse>(await CallWithRetryAsync("troop_status", "{}"));

        public async Task<MailResponse> MailListAsync()
            => Apply<MailResponse>(await CallWithRetryAsync("mail_list", "{}"));

        public async Task<MailResponse> MailReadAsync(string mailId, bool all)
            => Apply<MailResponse>(await CallWithRetryAsync("mail_read", JsonUtility.ToJson(new MailRequest { mailId = mailId, all = all })));

        public async Task<MailResponse> MailClaimAsync(string mailId, bool all, string requestId)
            => Apply<MailResponse>(await CallWithRetryAsync("mail_claim", JsonUtility.ToJson(new MailRequest { mailId = mailId, all = all, requestId = requestId })));

        public async Task<MailResponse> MailDeleteAsync(string mailId)
            => Apply<MailResponse>(await CallWithRetryAsync("mail_delete", JsonUtility.ToJson(new MailRequest { mailId = mailId })));

        public async Task<ReportListResponse> ReportListAsync()
            => Apply<ReportListResponse>(await CallWithRetryAsync("report_list", "{}"));

        // A guest view (ownerId of another player) has no kingdom in the answer.
        public async Task<ReportInfo> ReportViewAsync(string reportId, string ownerId)
            => JsonUtility.FromJson<ReportResponse>(await CallWithRetryAsync("report_view", JsonUtility.ToJson(new ReportRequest { reportId = reportId, ownerId = ownerId }))).report;

        public async Task<ReportShareResponse> ReportShareAsync(string reportId)
            => Apply<ReportShareResponse>(await CallWithRetryAsync("report_share", JsonUtility.ToJson(new ReportRequest { reportId = reportId })));

        public async Task<ReportResponse> ScoutTileAsync(string tileId, string requestId)
            => Apply<ReportResponse>(await CallWithRetryAsync("scout_tile", JsonUtility.ToJson(new ScoutRequest { tileId = tileId, requestId = requestId })));

        public async Task<HealResponse> HospitalHealAsync(string requestId)
            => Apply<HealResponse>(await CallWithRetryAsync("hospital_heal", JsonUtility.ToJson(new RequestOnly { requestId = requestId })));

        // sea (package 42): ride to a harbour and sail round the coast instead of marching overland.
        public async Task<MarchPreviewResponse> MarchPreviewAsync(string tileId, MarchTroops troops, bool sea = false)
            => JsonUtility.FromJson<MarchPreviewResponse>(await CallWithRetryAsync("march_preview", JsonUtility.ToJson(new MarchRequest { tileId = tileId, troops = troops, sea = sea })));

        public async Task<MarchResponse> MarchDispatchAsync(string tileId, MarchTroops troops, string requestId, bool sea = false)
            => Apply<MarchResponse>(await CallWithRetryAsync("march_dispatch", JsonUtility.ToJson(new MarchRequest { tileId = tileId, troops = troops, requestId = requestId, sea = sea })));

        public async Task<MarchResponse> MarchRecallAsync(string marchId, string requestId)
            => Apply<MarchResponse>(await CallWithRetryAsync("march_recall", JsonUtility.ToJson(new RecallRequest { marchId = marchId, requestId = requestId })));

        public async Task<BookmarksResponse> BookmarkSaveAsync(float x, float y, string label)
            => JsonUtility.FromJson<BookmarksResponse>(await CallWithRetryAsync("bookmark_save", JsonUtility.ToJson(new BookmarkRequest { x = x, y = y, label = label })));

        public async Task<BookmarksResponse> BookmarkDeleteAsync(string id)
            => JsonUtility.FromJson<BookmarksResponse>(await CallWithRetryAsync("bookmark_delete", JsonUtility.ToJson(new BookmarkRequest { id = id })));

        // Local dev server only (COD_DEV_TOOLS): moves this player's marches forward in time.
        public async Task DevAdvanceMarchesAsync(int seconds)
            => await CallWithRetryAsync("dev_advance_marches", "{\"seconds\":" + seconds + "}");

        [Serializable] private class MapViewRequest { public float x; public float y; public float radius; }
        [Serializable] private class MapSearchRequest { public string kind; public int minLevel; public int maxLevel; public float x; public float y; }
        [Serializable] private class ForgeRequest { public string recipeId; public string requestId; }
        [Serializable] private class GearOwnerRequest { public string uid; public string heroId; }
        [Serializable] private class PresetRequest { public string presetId; public string name; public MarchTroops troops; }
        [Serializable] private class PlanRequest { public string tileId; public string presetId; public string scoutReportId; public string scoutOwnerId; }
        [Serializable] private class ReplayRequest { public string reportId; public MarchTroops troops; }
        [Serializable] private class MailRequest { public string mailId; public bool all; public string requestId; }
        [Serializable] private class ReportRequest { public string reportId; public string ownerId; }
        [Serializable] private class ScoutRequest { public string tileId; public string requestId; }
        [Serializable] private class ItemUseRequest { public string itemId; public int quantity; public string marchId; public string requestId; public string target; }
        [Serializable] private class MarchRequest { public string tileId; public MarchTroops troops; public string requestId; public bool sea; }
        [Serializable] private class RecallRequest { public string marchId; public string requestId; }
        [Serializable] private class BookmarkRequest { public string id; public float x; public float y; public string label; }

        [Serializable] private class RebuildRequest { public string step; public string requestId; }
        [Serializable] private class RequestOnly { public string requestId; }
        [Serializable] private class ChooseNationRequest { public string nation; public string castleName; }
        [Serializable] private class ListHeroesRequest { public string nation; }
        [Serializable] private class BuildingRequest { public string building; }
        [Serializable] private class TrainTroopsRequest { public string troopType; public int amount; }
        [Serializable] private class HeroRequest { public string heroId; }
        [Serializable] private class GuildHelpRequest { public string targetUserId; public string building; }
        [Serializable] private class TileRequest { public string tileId; }
        [Serializable] private class SiegeRequest { public int stage; }
        [Serializable] private class GearRequest { public string gearId; }
        [Serializable] private class UseItemRequest { public string itemId; public string targetBuilding; }
        [Serializable] private class ResearchRequest { public string researchId; }
        [Serializable] private class TalentRequest { public string talent; }
        [Serializable] private class GemBankRequest { public int amount; public int durationSec; }
    }
}
