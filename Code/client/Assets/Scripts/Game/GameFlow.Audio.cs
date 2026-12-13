using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Game
{
    public partial class GameFlow
    {
        private GameAudio Audio { get; set; }
        private AudioSource introEffects;

        private void PlayIntroFracture(AudioClip clip)
        {
            if (introEffects == null)
            {
                introEffects = introAudio.gameObject.AddComponent<AudioSource>();
                introEffects.playOnAwake = false;
            }

            introEffects.volume = Audio.Volume(GameAudio.Channel.Effects);
            introEffects.PlayOneShot(clip, .62f);
        }

        private Button AddAudioButton(Transform parent)
        {
            var button = UIKit.Button(parent, "Audio", ShowAudioSettings, Color.white, 23);
            HudArt.DressButton(button);
            return button;
        }

        private void ShowAudioSettings()
        {
            UIKit.Clear(overlayRoot);
            var dim = UIKit.Box(overlayRoot, "AudioSettings", new Color(0, 0, 0, .7f));
            UIKit.Stretch(dim.rectTransform);
            var panel = UIKit.Box(dim.transform, "AudioSettingsPanel", Color.white);
            HudArt.DressCourtPanel(panel);
            UIKit.Place(panel.rectTransform, Vector2.zero, new Vector2(660, 480));

            var title = Serif(panel.transform, "Audio settings", 38, SerifGold);
            UIKit.Place(title.rectTransform, new Vector2(0, 175), new Vector2(540, 58));

            var channels = new[] { GameAudio.Channel.Music, GameAudio.Channel.Effects, GameAudio.Channel.Voices };
            for (int i = 0; i < channels.Length; i++)
                AddAudioSlider(panel.transform, channels[i], 95 - i * 71);

            var done = UIKit.Button(panel.transform, "Done", () =>
            {
                PlayerPrefs.Save();
                Destroy(dim.gameObject);
            });
            HudArt.DressButton(done, true);
            UIKit.Place((RectTransform)done.transform, new Vector2(0, -168), new Vector2(240, 96));
        }

        private void AddAudioSlider(Transform panel, GameAudio.Channel channel, float y)
        {
            var label = UIKit.Label(panel, channel.ToString(), 29, UIKit.Parchment, TextAnchor.MiddleLeft);
            UIKit.Place(label.rectTransform, new Vector2(-203, y), new Vector2(143, 52));

            var root = UIKit.Box(panel, channel + "Volume", Color.clear);
            UIKit.Place(root.rectTransform, new Vector2(10, y), new Vector2(280, 60));
            var track = UIKit.Box(root.transform, "SliderTrack", new Color(.30f, .35f, .43f));
            UIKit.Stretch(track.rectTransform, 0, 24, 0, 24);
            track.raycastTarget = false;
            var travel = UIKit.Rect(root.transform, "HandleTravel");
            UIKit.Anchor(travel, new Vector2(0, .5f), new Vector2(1, .5f),
                new Vector2(16, -15), new Vector2(-16, 15));
            var handle = UIKit.Dot(travel, "Handle", HudArt.GoldRim, 30);
            // Slider drives the handle's vertical anchors to the travel area's edges.
            handle.rectTransform.sizeDelta = new Vector2(30, 0);
            var slider = root.gameObject.AddComponent<Slider>();
            slider.targetGraphic = handle;
            slider.handleRect = handle.rectTransform;
            slider.SetValueWithoutNotify(Audio.Volume(channel));

            var readout = UIKit.Label(panel, "", 26, UIKit.Parchment);
            UIKit.Place(readout.rectTransform, new Vector2(221, y), new Vector2(94, 50));
            void UpdateVolume(float value)
            {
                Audio.SetVolume(channel, value);
                readout.text = $"{Mathf.RoundToInt(value * 100)}%";
            }
            UpdateVolume(slider.value);
            slider.onValueChanged.AddListener(UpdateVolume);
        }
    }
}
