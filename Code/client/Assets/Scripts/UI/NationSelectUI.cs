using UnityEngine;
using UnityEngine.UI;
using TMPro;
using CrownOfDynasties.Networking;

namespace CrownOfDynasties.UI
{
    public class NationSelectUI : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private CrownOfDynastiesClient nakamaClient;
        [SerializeField] private GameObject panelRoot;
        [SerializeField] private TMP_InputField castleNameInput;
        [SerializeField] private TextMeshProUGUI statusText;

        private void OnEnable()
        {
            if (nakamaClient != null)
            {
                nakamaClient.OnNeedsNationSelect += Show;
                nakamaClient.OnKingdomUpdated += _ => Hide();
            }
        }

        public void Show()
        {
            if (panelRoot != null) panelRoot.SetActive(true);
        }

        public void Hide()
        {
            if (panelRoot != null) panelRoot.SetActive(false);
        }

        // Hook these to your 5 Nation Buttons in Unity Inspector
        public void SelectIndonesia() => PickNation("indonesia");
        public void SelectMalaysia() => PickNation("malaysia");
        public void SelectChina() => PickNation("china");
        public void SelectJapan() => PickNation("japan");
        public void SelectGermany() => PickNation("germany");

        private async void PickNation(string nation)
        {
            if (statusText != null) statusText.text = $"Founding {nation.ToUpper()} Kingdom...";
            string customName = castleNameInput != null && !string.IsNullOrWhiteSpace(castleNameInput.text)
                ? castleNameInput.text.Trim()
                : $"{nation.ToUpper()} Citadel";

            var res = await nakamaClient.ChooseNationAsync(nation, customName);
            Debug.Log($"[UI] Nation chosen! Starter Hero: {res.starterHero.name}");
            Hide();
        }
    }
}
