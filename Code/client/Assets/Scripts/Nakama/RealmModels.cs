using System;

namespace CrownOfDynasties.Models
{
    // Package 56: the King's Heritage Blessing and Royal Reward Chests (royal_realm).
    [Serializable] public class RealmKing { public string name; public string guildTag; public bool me; public bool Present => !string.IsNullOrEmpty(name); }
    [Serializable] public class BlessingActive { public string nation; public string name; public string effect; public string guildTag; public bool Present => !string.IsNullOrEmpty(name); }
    [Serializable] public class BlessingInfo { public string nation; public string name; public string effect; }
    [Serializable] public class RealmBlessing { public bool on; public BlessingActive active; public BlessingInfo[] all; }
    [Serializable] public class ChestContents { public int gold; public int food; public int timber; public int gems; }
    [Serializable] public class ChestGiven { public string name; public long at; }
    [Serializable] public class ChestCandidate { public string userId; public string name; public bool given; }
    [Serializable] public class RealmChests { public int left; public int max; public ChestContents contents; public ChestGiven[] given; public ChestCandidate[] candidates; }
    [Serializable] public class ChestGift { public string name; public ChestContents contents; }
    [Serializable] public class RoyalRealmResponse : FtueResponse { public RealmKing king; public RealmBlessing blessing; public RealmChests chests; public ChestGift gave; }
}
