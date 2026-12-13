using System;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;

namespace CrownOfDynasties.UI
{
    // Translates text that is put together while playing: "Wave 2/5", "Needs Castle Lv.3 · 40s".
    // The text is cut at colour tags, " · " and double spaces; every piece is looked up as a whole or
    // through a pattern from LocServer.cs. A piece nobody translated stays English.
    public static partial class Loc
    {
        private const char RawStart = '\uE000', RawEnd = '\uE001';

        private sealed class Pattern
        {
            public string[] Literals; // text around the changing parts; one more than there are parts
            public int[] Parts;
            public string Target;
            public int Length;
        }

        private static readonly Regex Cut = new Regex("(\uE000[^\uE001]*\uE001|<[^<>]+>|\\s+·\\s+|\\s{2,}|\n)", RegexOptions.CultureInvariant);
        private static readonly Regex Slot = new Regex("\\{(\\d)\\}", RegexOptions.CultureInvariant);
        private static readonly Dictionary<string, string> composed = new Dictionary<string, string>(StringComparer.Ordinal);
        private static List<Pattern> patterns;

        // Text a player wrote (chat, notices, mail) is shown exactly as written.
        public static string Raw(string playerText) => string.IsNullOrEmpty(playerText) ? playerText : RawStart + playerText + RawEnd;

        private static string StripRaw(string text) =>
            text.IndexOf(RawStart) < 0 ? text : text.Replace(RawStart.ToString(), "").Replace(RawEnd.ToString(), "");

        private static string Compose(string english)
        {
            if (composed.TryGetValue(english, out var known)) return known;
            var sb = new StringBuilder();
            // A whole line first ("Monument · Locked"), then its pieces. Player text may hold line breaks.
            var lines = english.IndexOf(RawStart) < 0 ? english.Split('\n') : new[] { english };
            for (int i = 0; i < lines.Length; i++)
            {
                if (i > 0) sb.Append('\n');
                if (Find(Id, lines[i], out var line)) { sb.Append(line); continue; }
                foreach (var piece in Cut.Split(lines[i]))
                {
                    if (piece.Length == 0) continue;
                    char c = piece[0];
                    sb.Append(c == RawStart || c == '<' || string.IsNullOrWhiteSpace(piece) ? piece : Piece(piece, 0));
                }
            }
            if (composed.Count > 3000) composed.Clear(); // timers make a new text every second
            return composed[english] = sb.ToString();
        }

        private static string Piece(string piece, int depth)
        {
            string text = piece.Trim();
            if (text.Length < 2 || !HasLetter(text)) return piece;
            if (!Whole(text, depth, out var found))
            {
                // ": Wave 2", "Gold," — punctuation left over from the cut.
                int a = 0, b = text.Length;
                while (a < b && (text[a] == ',' || text[a] == ':' || text[a] == ' ')) a++;
                while (b > a && (text[b - 1] == ',' || text[b - 1] == ':' || text[b - 1] == '.' || text[b - 1] == ' ')) b--;
                if ((a == 0 && b == text.Length) || b - a < 2 || !Whole(text.Substring(a, b - a), depth, out var core)) return piece;
                found = text.Substring(0, a) + core + text.Substring(b);
            }
            int at = piece.IndexOf(text, StringComparison.Ordinal);
            return piece.Substring(0, at) + found + piece.Substring(at + text.Length);
        }

        private static bool Whole(string text, int depth, out string found)
        {
            if (Find(Id, text, out found)) return true;
            if (depth > 2) return false;
            foreach (var p in Patterns())
            {
                var parts = Match(p, text);
                if (parts == null) continue;
                var translated = new string[10];
                for (int i = 0; i < parts.Length; i++) translated[p.Parts[i]] = Piece(parts[i], depth + 1);
                found = Slot.Replace(p.Target, m => translated[m.Groups[1].Value[0] - '0'] ?? "");
                return true;
            }
            return false;
        }

        private static string[] Match(Pattern p, string text)
        {
            var lit = p.Literals;
            string last = lit[lit.Length - 1];
            if (text.Length < p.Length + p.Parts.Length || !text.StartsWith(lit[0], StringComparison.Ordinal) || !text.EndsWith(last, StringComparison.Ordinal)) return null;
            var parts = new string[p.Parts.Length];
            int at = lit[0].Length, end = text.Length - last.Length;
            for (int i = 0; i < parts.Length; i++)
            {
                int next = i == parts.Length - 1 ? end : text.IndexOf(lit[i + 1], at + 1, StringComparison.Ordinal);
                if (next <= at || next > end) return null;
                parts[i] = text.Substring(at, next - at);
                // A short pattern ("Open {0}") must not swallow the rest of a sentence nobody translated.
                if (p.Length < 14 && Words(parts[i]) > 4 && !Find(Id, parts[i], out _)) return null;
                at = next + lit[i + 1].Length;
            }
            return parts;
        }

        private static int Words(string s)
        {
            int n = 1;
            foreach (char c in s) if (c == ' ') n++;
            return n;
        }

        private static bool HasLetter(string s)
        {
            foreach (char c in s) if (char.IsLetter(c)) return true;
            return false;
        }

        // The most specific pattern (most fixed text) is tried first.
        private static List<Pattern> Patterns()
        {
            if (patterns != null) return patterns;
            var list = new List<Pattern>();
            for (int i = 0; i < IdPatterns.GetLength(0); i++)
            {
                var slots = Slot.Matches(IdPatterns[i, 0]);
                var p = new Pattern { Literals = new string[slots.Count + 1], Parts = new int[slots.Count], Target = IdPatterns[i, 1] };
                int at = 0;
                for (int s = 0; s < slots.Count; s++)
                {
                    p.Literals[s] = IdPatterns[i, 0].Substring(at, slots[s].Index - at);
                    p.Parts[s] = slots[s].Groups[1].Value[0] - '0';
                    at = slots[s].Index + slots[s].Length;
                }
                p.Literals[slots.Count] = IdPatterns[i, 0].Substring(at);
                foreach (var l in p.Literals) p.Length += l.Length;
                list.Add(p);
            }
            list.Sort((a, b) => b.Length.CompareTo(a.Length));
            return patterns = list;
        }
    }
}
