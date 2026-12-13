using System;

namespace CrownOfDynasties.Models
{
    // Packages 27 + 38 — notification settings, quiet hours and account recovery.
    [Serializable] public class NotifyCategory { public string id; public bool on; }

    [Serializable]
    public class NotifySettingsInfo
    {
        public bool enabled, attacksDuringQuiet;
        public NotifyCategory[] categories;
        public int quietStart, quietEnd, tzOffsetMin;
    }

    // Times are server times; now = 0 means the answer carried no plan.
    [Serializable] public class PhonePlan { public long now; public int tzOffsetMin; public PhoneNotice[] items; }
    [Serializable] public class PhoneNotice { public string title; public long at; }
    [Serializable] public class NotifyDueItem { public string category, title; public long readyAt, deliverAt; public bool heldForQuiet, send; }
    [Serializable] public class NotifyDue { public bool enabled; public NotifyDueItem[] items; }
    [Serializable] public class NotifyResponse : FtueResponse { public NotifySettingsInfo notify; public NotifyDue due; }

    [Serializable] public class RecoveryInfo { public bool hasCode; public long createdAt; public int devices; }
    [Serializable] public class RecoveryResponse : FtueResponse { public RecoveryInfo recovery; public string code; }
}
