using System.Threading.Tasks;
using CrownOfDynasties.UI;

namespace CrownOfDynasties.Game
{
    // Package 44: Blitz Kingdoms. The Blitz castle is a separate server account with a short session;
    // the client switches to it and back. The main castle's saved sign-in is never replaced, so a
    // restart, the short session running out or the season ending always lands on the main castle.
    public partial class GameFlow
    {
        private void HookBlitz()
        {
            Net.OnBlitzLeft += () => { if (this != null) _ = ReturnFromBlitz(); };
        }

        public async Task EnterBlitz()
        {
            if (Net.InBlitz) return;
            bool ok = await Run(async () =>
            {
                await Net.BlitzEnterAsync();
                await Net.GetKingdomAsync();
            });
            if (ok) ShowKingdom();
            else if (Net.InBlitz) await Net.LeaveBlitzAsync(); // entered but could not load: go home
        }

        public async Task LeaveBlitz()
        {
            if (!Net.InBlitz) return;
            await Run(() => Net.LeaveBlitzAsync()); // OnBlitzLeft loads the main castle
        }

        private async Task ReturnFromBlitz()
        {
            UIKit.Clear(overlayRoot);
            bool ok = await Run(async () => await Net.GetKingdomAsync());
            if (this == null) return;
            if (ok) ShowKingdom();
            else ShowConnect();
        }
    }
}
