using System;

namespace CrownOfDynasties.Models
{
    // Package 46: Kingdoms (realms) and the Border Charter. Field names match the server JSON.

    [Serializable]
    public class KingdomRealmRow
    {
        public int realm, castles;
        public long openedAt;
        public bool mine, open, canMove;
        public string reason;
    }

    [Serializable] public class MigrationRulesInfo { public long maxMight; public int minDaysInKingdom, cooldownDays; }

    [Serializable]
    public class KingdomRealmsResponse : FtueResponse
    {
        public int realm, open, charters;
        public long lastMigratedAt;
        public KingdomRealmRow[] kingdoms;
        public MigrationRulesInfo rules;
    }

    [Serializable] public class KingdomMoveInfo { public int from, to; }
    [Serializable] public class KingdomMigrateResponse : FtueResponse { public KingdomMoveInfo moved; }

    [Serializable]
    public class AccountLinksResponse
    {
        public int devices;
        public bool recoveryCode, steam, google, apple, email;
        public string[] platforms;
    }
}
