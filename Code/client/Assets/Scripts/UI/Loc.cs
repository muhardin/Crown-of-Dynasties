using System;
using System.Collections.Generic;
using UnityEngine;

namespace CrownOfDynasties.UI
{
    // Minimal UI localisation (EN and ID).
    //
    // UIKit passes every label it creates or relabels through T(). The English text is the key, so
    // code keeps writing English and a missing translation simply shows English. Multi-line labels are
    // translated line by line. Text with numbers or names inside it, and the messages the server sends,
    // go through the patterns in LocServer.cs (LocCompose.cs, Indonesian only).
    //
    // The Indonesian table is a first draft for the soft-launch test: it needs a native speaker's review.
    // Package 36 adds Malay, Vietnamese, Thai and Filipino drafts for the core screens (LocSea.cs); every
    // other label falls back to English. Text uses the device's own fonts, so no font is bundled.
    public static partial class Loc
    {
        public const string English = "en";
        public const string Indonesian = "id";
        public const string Malay = "ms";
        public const string Vietnamese = "vi";
        public const string Thai = "th";
        public const string Filipino = "fil";
        private const string PrefKey = "cod_language";

        private static string current;

        public static string Language
        {
            get
            {
                if (current == null) current = Known(PlayerPrefs.GetString(PrefKey, English));
                return current;
            }
        }

        public static void SetLanguage(string language)
        {
            current = Known(language);
            PlayerPrefs.SetString(PrefKey, current);
            PlayerPrefs.Save();
        }

        // For tests: switch without touching saved preferences.
        public static void OverrideForTests(string language) => current = language;

        public static string T(string english)
        {
            if (string.IsNullOrEmpty(english)) return english;
            var table = Language == English ? null : TableFor(Language);
            if (table == null) return StripRaw(english);
            if (Find(table, english, out var whole)) return whole;
            if (table == Id) return StripRaw(Compose(english));
            english = StripRaw(english);
            if (english.IndexOf('\n') < 0) return english;
            var lines = english.Split('\n');
            for (int i = 0; i < lines.Length; i++)
                if (Find(table, lines[i], out var line)) lines[i] = line;
            return string.Join("\n", lines);
        }

        // A label as it is, in bold tags, or with a count after it: "Daily (3)".
        private static bool Find(Dictionary<string, string> table, string english, out string found)
        {
            if (table.TryGetValue(english, out found)) return true;
            if (table == Id && (IdPages.TryGetValue(english, out found) || IdMore.TryGetValue(english, out found))) return true;
            if (english.StartsWith("<b>", StringComparison.Ordinal) && english.EndsWith("</b>", StringComparison.Ordinal) &&
                Find(table, english.Substring(3, english.Length - 7), out found))
            {
                found = "<b>" + found + "</b>";
                return true;
            }
            int at = english.LastIndexOf(" (", StringComparison.Ordinal);
            if (at > 0 && english[english.Length - 1] == ')' && int.TryParse(english.Substring(at + 2, english.Length - at - 3), out _) &&
                Find(table, english.Substring(0, at), out found))
            {
                found += english.Substring(at);
                return true;
            }
            found = null;
            return false;
        }

        public static bool Has(string english) => Id.ContainsKey(english) || IdPages.ContainsKey(english) || IdMore.ContainsKey(english);

        public static bool Has(string language, string english)
        {
            var table = TableFor(language);
            return table != null && table.ContainsKey(english);
        }

        private static Dictionary<string, string> TableFor(string language)
        {
            switch (language)
            {
                case Indonesian: return Id;
                case Malay: return Ms;
                case Vietnamese: return Vi;
                case Thai: return Th;
                case Filipino: return Fil;
                default: return null;
            }
        }

        private static readonly Dictionary<string, string> Id = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            // UI Kit Standard v1 (§22): HUD, tools, nation select
            ["Might"] = "Kekuatan",
            ["Guild Chat"] = "Obrolan Guild",
            ["Join a Guild to chat with allies."] = "Gabung Guild untuk mengobrol dengan sekutu.",
            ["Tap to open Guild Chat."] = "Ketuk untuk membuka Obrolan Guild.",
            ["Message your Guild"] = "Tulis pesan ke Guild",
            ["No messages yet. Say hello to your Guild."] = "Belum ada pesan. Sapa Guild-mu.",
            ["Resume"] = "Lanjutkan",
            ["Keep the gate above 70% and both guards alive for 3 stars."] = "Jaga gerbang di atas 70% dan kedua penjaga tetap hidup untuk 3 bintang.",
            ["Keep the allied guard alive to earn a Heritage Dossier."] = "Jaga penjaga sekutu tetap hidup untuk mendapat Berkas Warisan.",
            ["Loading…"] = "Memuat…",
            ["Build"] = "Bangun",
            ["Overview"] = "Ringkasan",
            ["Production"] = "Produksi",
            ["Academy"] = "Akademi",
            ["Military"] = "Militer",
            ["More"] = "Lainnya",
            ["Less"] = "Tutup",
            ["Quests"] = "Misi",
            ["Marches"] = "Pasukan Berbaris",
            ["Settings"] = "Pengaturan",
            ["Sieges"] = "Pengepungan",
            ["Research"] = "Riset",
            ["QUICK PLAY"] = "MAIN CEPAT",
            ["about 1-3 min"] = "sekitar 1-3 mnt",
            ["Copy"] = "Salin",
            ["in a rally or PvP"] = "dalam rally atau PvP",
            ["Tap a tile to gather or a monster to hunt."] = "Ketuk petak untuk mengumpulkan atau monster untuk diburu.",
            ["Coming soon"] = "Segera hadir",
            ["Selected"] = "Dipilih",
            ["Choose your nation"] = "Pilih bangsamu",
            ["Rally the islands under the Sun of Majapahit."] = "Satukan Nusantara di bawah Surya Majapahit.",
            ["Guard the straits and turn trade winds into a dynasty."] = "Jaga selat dan jadikan angin dagang sebuah dinasti.",
            ["Raise the Great Wall and unite the warring states."] = "Dirikan Tembok Besar dan satukan negeri yang berperang.",
            ["Unify the clans, castle by castle."] = "Satukan para klan, kastil demi kastil.",
            ["Hold the Rhine with steel and oath."] = "Pertahankan Rhein dengan baja dan sumpah.",
            ["Raise golden spires from the river kingdom of Sukhothai."] = "Dirikan menara emas dari kerajaan sungai Sukhothai.",
            ["Return the sword to the lake and drive out every invader."] = "Kembalikan pedang ke danau dan usir setiap penjajah.",
            ["Found a house that will rule three continents."] = "Dirikan wangsa yang akan memerintah tiga benua.",
            ["Gather a fellowship of knights around the Round Table."] = "Kumpulkan para ksatria di sekeliling Meja Bundar.",
            ["King of Sukhothai"] = "Raja Sukhothai",
            ["King of the Returned Sword"] = "Raja Pedang yang Kembali",
            ["Founder of a House"] = "Pendiri Wangsa",
            ["King of Camelot"] = "Raja Camelot",
            ["Defender of Maluku"] = "Pembela Maluku",
            ["Founder of Melaka"] = "Pendiri Melaka",
            ["First Emperor"] = "Kaisar Pertama",
            ["The Great Unifier"] = "Sang Pemersatu Agung",
            ["The Dragon Slayer"] = "Sang Pembunuh Naga",
            ["I have read and agree to the"] = "Saya telah membaca dan menyetujui",
            ["Accept policies to continue"] = "Setujui kebijakan untuk lanjut",
            ["Development preview"] = "Pratinjau pengembangan",
            ["Unavailable"] = "Tidak tersedia",

            // Navigation and HUD
            ["Campaign"] = "Kampanye",
            ["Heroes"] = "Pahlawan",
            ["Bag"] = "Tas",
            ["Guild"] = "Guild",
            ["Shop"] = "Toko",
            ["City"] = "Kota",
            ["World Map"] = "Peta Dunia",
            ["Search"] = "Cari",
            ["Bookmarks"] = "Penanda",
            ["Go to"] = "Pergi ke",
            ["Home"] = "Rumah",
            ["Kingdom"] = "Kerajaan",
            ["Troops"] = "Pasukan",
            ["Timers"] = "Waktu",
            ["Pass"] = "Pass",
            ["VIP"] = "VIP",
            ["Kingdoms"] = "Kerajaan",
            ["Move here"] = "Pindah ke sini",
            ["Adventure"] = "Petualangan",
            ["Beast"] = "Hewan Suci",
            ["Trial"] = "Ujian",
            ["Relics"] = "Relik",
            ["Festivals"] = "Festival",
            ["Boss"] = "Bos",
            ["News"] = "Berita",
            ["Field"] = "Medan",
            ["Court"] = "Istana",
            ["Items"] = "Item",
            ["Tactics"] = "Taktik",
            ["Replays"] = "Rekaman",
            ["World"] = "Dunia",
            ["Full"] = "Penuh",
            ["Season Pass"] = "Pass Musim",
            ["Free"] = "Gratis",
            ["Premium"] = "Premium",
            ["Claim"] = "Klaim",
            ["Daily VIP chest"] = "Peti VIP harian",
            ["Events"] = "Acara",
            ["Mail"] = "Surat",
            ["Objectives"] = "Tujuan",
            ["System"] = "Sistem",
            ["Reports"] = "Laporan",
            ["Close"] = "Tutup",
            ["Loading…"] = "Memuat…",
            ["Language"] = "Bahasa",
            ["WORLD"] = "DUNIA",
            ["SEARCH"] = "CARI",
            ["Guild Chat — opens with Guilds"] = "Obrolan Guild — buka setelah bergabung Guild",
            ["Guild Chat — tap to open"] = "Obrolan Guild — ketuk untuk membuka",
            ["Upgrade ready"] = "Peningkatan siap",
            ["Troops ready"] = "Pasukan siap",
            ["The Kingdom — tap to jump"] = "Kerajaan — ketuk untuk melompat",

            // Troops
            ["Infantry"] = "Infanteri",
            ["Ranged"] = "Pemanah",
            ["Cavalry"] = "Kavaleri",
            ["All"] = "Semua",

            // City buildings
            ["Palace"] = "Istana",
            ["Wall & Gate"] = "Tembok & Gerbang",
            ["Lumber Mill"] = "Penggergajian",
            ["Farm"] = "Ladang",
            ["Barracks"] = "Barak",
            ["Forge"] = "Tempa",
            ["Hospital"] = "Rumah Sakit",
            ["Watchtower"] = "Menara Pengawas",
            ["Embassy"] = "Kedutaan",
            ["Monument · Locked"] = "Monumen · Terkunci",
            ["Start upgrade"] = "Mulai tingkatkan",
            ["Complete upgrade"] = "Selesaikan peningkatan",
            ["Upgrade ready to complete."] = "Peningkatan siap diselesaikan.",
            ["Upgrade options"] = "Pilihan peningkatan",
            ["City details"] = "Detail kota",
            ["This building is still locked."] = "Bangunan ini masih terkunci.",
            ["Maximum level reached."] = "Level maksimum tercapai.",
            ["Collect troops"] = "Ambil pasukan",

            // PvP (package 14)
            ["Scout"] = "Intai",
            ["Attack"] = "Serang",
            ["Attack anyway"] = "Tetap serang",
            ["Reinforce"] = "Bantu",
            ["Bookmark"] = "Tandai",
            ["Defense"] = "Pertahanan",
            ["Recall"] = "Tarik pulang",
            ["Call home"] = "Panggil pulang",
            ["Nothing is marching on your castle."] = "Tidak ada pasukan yang menuju kastilmu.",
            ["No scouts, attacks or reinforcements out."] = "Tidak ada pengintai, serangan, atau bala bantuan yang keluar.",
            ["No PvP reports yet."] = "Belum ada laporan PvP.",
            ["No Guild reinforcements stationed. Guildmates send them from your castle on the map."] = "Belum ada bala bantuan Guild. Rekan Guild mengirimnya dari kastilmu di peta.",
            ["Reinforcements wait in their Embassy and defend if they are attacked. They stay yours: wounds go to your Hospital, and you can call them home at any time."] = "Bala bantuan menunggu di Kedutaan dan ikut bertahan jika diserang. Pasukan tetap milikmu: yang terluka masuk Rumah Sakitmu, dan kamu bisa memanggilnya pulang kapan saja.",
            ["Your troops are marching home."] = "Pasukanmu sedang pulang.",

            // Guild (package 12)
            ["Guilds"] = "Guild",
            ["Hero Arena"] = "Arena Pahlawan",
            ["War Front"] = "Garis Perang",
            ["Hero Banner"] = "Panji Pahlawan",
            ["Rankings"] = "Peringkat",
            ["Royal Court"] = "Istana Raja",
            ["Invite friends"] = "Undang teman",
            ["Members"] = "Anggota",
            ["Chat"] = "Obrolan",
            ["Help"] = "Bantuan",
            ["Board"] = "Papan",
            ["Citadel"] = "Benteng",
            ["Info"] = "Info",
            ["Join"] = "Gabung",
            ["Apply"] = "Ajukan",
            ["Applied"] = "Diajukan",
            ["Accept"] = "Terima",
            ["Reject"] = "Tolak",
            ["Send"] = "Kirim",
            ["Send mail"] = "Kirim surat",
            ["Report"] = "Laporkan",
            ["Hide"] = "Sembunyikan",
            ["Unhide"] = "Tampilkan",
            ["Mute 10m"] = "Bisukan 10m",
            ["Unmute"] = "Batal bisu",
            ["Make Leader"] = "Jadikan Pemimpin",
            ["Make Officer"] = "Jadikan Perwira",
            ["Make Member"] = "Jadikan Anggota",
            ["Leave Guild"] = "Keluar Guild",
            ["Found Guild"] = "Dirikan Guild",
            ["Open to all"] = "Terbuka untuk semua",
            ["Anyone can join"] = "Siapa pun bisa bergabung",
            ["Joins need approval"] = "Bergabung perlu persetujuan",
            ["Require approval"] = "Perlu persetujuan",
            ["Approval"] = "Persetujuan",
            ["Guild name (3-24)"] = "Nama Guild (3-24)",
            ["Tag (2-4)"] = "Tag (2-4)",
            ["Search by name or tag"] = "Cari nama atau tag",
            ["Message your Guild"] = "Pesan untuk Guild",
            ["Guild mail to every member"] = "Surat Guild untuk semua anggota",
            ["Attach map spot"] = "Lampirkan titik peta",
            ["Spot: on"] = "Titik: aktif",
            ["Pin the map centre"] = "Sematkan tengah peta",
            ["Pin"] = "Sematkan",
            ["Remove"] = "Hapus",
            ["No Guilds found. Found the first one below."] = "Belum ada Guild. Dirikan yang pertama di bawah.",
            ["No messages yet. Say hello to your Guild."] = "Belum ada pesan. Sapa Guild-mu.",
            ["No open Help requests."] = "Tidak ada permintaan Bantuan.",
            ["Nothing left to Help."] = "Tidak ada lagi yang perlu dibantu.",
            ["Nothing of yours is building, training, researching or healing."] = "Tidak ada bangunan, latihan, riset, atau penyembuhan yang berjalan.",
            ["Guild founded. Invite your friends!"] = "Guild didirikan. Ajak teman-temanmu!",
            ["Application sent. An Officer will answer."] = "Pengajuan terkirim. Perwira akan menjawab.",
            ["You left the Guild."] = "Kamu keluar dari Guild.",
            ["Guild mail sent."] = "Surat Guild terkirim.",
            ["Pinned for your Guild."] = "Disematkan untuk Guild-mu.",
            ["Reported. Moderators review reports; 3 reports hide a message."] = "Dilaporkan. Moderator meninjau laporan; 3 laporan menyembunyikan pesan.",

            // Board (package 18)
            ["Rules"] = "Aturan",
            ["by"] = "oleh",
            ["<b>Notices</b>"] = "<b>Pengumuman</b>",
            ["<b>Operations</b>"] = "<b>Operasi</b>",
            ["<b>Guilds</b>"] = "<b>Guild</b>",
            ["Guild rules"] = "Aturan Guild",
            ["Save rules"] = "Simpan aturan",
            ["Rules saved."] = "Aturan disimpan.",
            ["Notice"] = "Pengumuman",
            ["Guild notice"] = "Pengumuman Guild",
            ["Notice for every member"] = "Pengumuman untuk semua anggota",
            ["Post"] = "Pasang",
            ["Notice posted."] = "Pengumuman dipasang.",
            ["No notices."] = "Belum ada pengumuman.",
            ["Defense call"] = "Seruan pertahanan",
            ["Defense call name (starts in 1 hour, asks 1,000 Food)"] = "Nama seruan pertahanan (mulai 1 jam lagi, minta 1.000 Makanan)",
            ["Going"] = "Ikut",
            ["Maybe"] = "Mungkin",
            ["No"] = "Tidak",
            ["You're going."] = "Kamu ikut.",
            ["Marked as maybe."] = "Ditandai mungkin.",
            ["Marked as not going."] = "Ditandai tidak ikut.",
            ["Send 100 Food"] = "Kirim 100 Makanan",
            ["Food sent to the operation."] = "Makanan dikirim ke operasi.",
            ["Cancel"] = "Batal",
            ["Operation cancelled."] = "Operasi dibatalkan.",
            ["Operation pinned. Members are asked to RSVP."] = "Operasi disematkan. Anggota diminta konfirmasi.",
            ["Rally pinned to the board."] = "Rally disematkan ke papan.",
            ["Nothing scheduled."] = "Belum ada jadwal.",
            ["Nothing scheduled. Pin a rally, or write a defense or gathering call below."] = "Belum ada jadwal. Sematkan rally, atau tulis seruan pertahanan atau pengumpulan di bawah.",

            // Events and Throne War (package 16)
            ["Event Hub"] = "Pusat Acara",
            ["Register my Guild"] = "Daftarkan Guild-ku",
            ["Go to Wonder"] = "Pergi ke Wonder",
            ["Withdraw"] = "Mundur",
            ["Claim rewards"] = "Klaim hadiah",
            ["No Guild has registered yet."] = "Belum ada Guild yang mendaftar.",
            ["Your Guild is registered for the Throne War."] = "Guild-mu terdaftar untuk Perang Takhta.",
            ["Your troops are leaving the Wonder."] = "Pasukanmu meninggalkan Wonder.",
            ["Throne War rewards claimed."] = "Hadiah Perang Takhta diklaim.",
            ["Throne War"] = "Perang Takhta",
            ["Central Wonder"] = "Wonder Pusat",
        };
    }
}
