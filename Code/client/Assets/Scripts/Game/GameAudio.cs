using System.Collections.Generic;
using UnityEngine;

namespace CrownOfDynasties.Game
{
    public sealed class GameAudio : MonoBehaviour
    {
        public enum Channel { Music, Effects, Voices }

        private AudioSource music;
        private AudioSource effects;
        private AudioSource voices;
        private AudioClip nextTrack;
        private float musicLevel;
        private float duck = 1f;
        private readonly Dictionary<string, AudioClip> clips = new();
        private readonly Dictionary<string, float> nextEffect = new();
        private readonly float[] volumes = { 1f, .8f, .9f };

        private void Awake()
        {
            if (FindAnyObjectByType<AudioListener>() == null)
                gameObject.AddComponent<AudioListener>();
            music = CreateSource(true);
            effects = CreateSource(false);
            voices = CreateSource(false);
            for (int i = 0; i < volumes.Length; i++)
                SetVolume((Channel)i, Mathf.Clamp01(PlayerPrefs.GetFloat(Key((Channel)i), volumes[i])), false);
        }

        private AudioSource CreateSource(bool loop)
        {
            var source = gameObject.AddComponent<AudioSource>();
            source.playOnAwake = false;
            source.loop = loop;
            source.spatialBlend = 0f;
            return source;
        }

        public float Volume(Channel channel) => volumes[(int)channel];

        private static string Key(Channel channel) => "cod.audio." + channel;

        public void SetVolume(Channel channel, float value, bool persist = true)
        {
            volumes[(int)channel] = Mathf.Clamp01(value);
            if (persist) PlayerPrefs.SetFloat(Key(channel), Volume(channel));
            effects.volume = Volume(Channel.Effects);
            voices.volume = Volume(Channel.Voices);
        }

        private AudioClip Clip(string name)
        {
            if (!clips.TryGetValue(name, out var clip))
            {
                clip = Resources.Load<AudioClip>("Audio/Gameplay/" + name);
                clips.Add(name, clip);
            }
            return clip;
        }

        public void Track(string name)
        {
            nextTrack = name == null ? null : Clip(name);
        }

        public void Silence()
        {
            Track(null);
            music.Stop();
            music.clip = null;
            musicLevel = 0;
        }

        private void Update()
        {
            float dt = Time.unscaledDeltaTime;
            bool switching = music.clip != nextTrack;
            musicLevel = Mathf.MoveTowards(musicLevel, switching || nextTrack == null ? 0f : 1f, dt * 2.2f);
            if (switching && musicLevel <= 0)
            {
                music.Stop();
                music.clip = nextTrack;
                if (nextTrack != null) music.Play();
            }

            float targetDuck = voices.isPlaying && Volume(Channel.Voices) > 0 ? .36f : 1f;
            duck = Mathf.MoveTowards(duck, targetDuck, dt * (targetDuck < duck ? 8f : 2.5f));
            music.volume = musicLevel * duck * Volume(Channel.Music) * .72f;
        }

        public void Effect(string name, float gain = 1f, float spacing = 0f)
        {
            float now = Time.unscaledTime;
            if (nextEffect.TryGetValue(name, out var next) && now < next) return;
            var clip = Clip(name);
            if (clip == null) return;
            nextEffect[name] = now + spacing;
            effects.PlayOneShot(clip, gain);
        }

        public void StopVoice() => voices.Stop();

        public float Speak(string key)
        {
            var clip = Clip(key);
            if (clip == null) return 2.5f;
            voices.clip = clip;
            voices.Play();
            return Mathf.Max(2.5f, clip.length + .15f);
        }
    }
}
