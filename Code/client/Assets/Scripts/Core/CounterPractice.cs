namespace CrownOfDynasties.Core
{
    // Practice encounter with loaned squads (§14 step 4). Teaches the triangle:
    // Infantry beats Ranged, Ranged beats Cavalry, Cavalry beats Infantry.
    // Uses no city resources and never touches the garrison.
    public static class CounterPractice
    {
        public static readonly string[] Types = { "infantry", "ranged", "cavalry" };

        // The enemy squad shown in each practice round.
        public static readonly string[] Rounds = { "ranged", "cavalry", "infantry" };

        public static string CounterOf(string enemyType)
        {
            switch (enemyType)
            {
                case "ranged": return "infantry";
                case "cavalry": return "ranged";
                case "infantry": return "cavalry";
                default: return null;
            }
        }

        // 1 = player wins, 0 = draw, -1 = player loses.
        public static int Resolve(string playerType, string enemyType)
        {
            if (playerType == enemyType) return 0;
            return CounterOf(enemyType) == playerType ? 1 : -1;
        }

        public static string Explain(string playerType, string enemyType)
        {
            int r = Resolve(playerType, enemyType);
            if (r > 0) return $"{Title(playerType)} beats {Title(enemyType)}.";
            if (r == 0) return $"{Title(playerType)} against {Title(enemyType)} is an even fight.";
            return $"{Title(enemyType)} beats {Title(playerType)}. Try {Title(CounterOf(enemyType))}.";
        }

        public static string Title(string type)
        {
            if (string.IsNullOrEmpty(type)) return "";
            return char.ToUpperInvariant(type[0]) + type.Substring(1);
        }
    }
}
